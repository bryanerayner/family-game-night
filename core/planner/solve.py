"""Deterministic show solver.

No network and no model calls. It searches prop-block orders, drops games
until the time budget fits, and keeps the schedule with the best score.

A prop block is set up once. Later games in that block pay explain, play,
and reset only. A non-physical interlude is placed before every later block
and stretched so it covers that block's setup.
"""

from __future__ import annotations

from itertools import permutations

from core.planner.order import game_duration_s, pick_span

MAX_EXHAUSTIVE_BLOCKS = 8


def stars_of(game: dict) -> int:
    """IN counts as 5. A missing star rating counts as 0."""
    stars = game["userRating"]["stars"]
    if stars is None:
        return 5 if game["userRating"]["mark"] == "IN" else 0
    return int(stars["value"])


def default_constraints(catalog: dict) -> dict:
    planner = catalog["planner"]
    heat = catalog["event"]["contestantsPerHeat"]
    locked = list(planner.get("lockedGameIds") or [])
    return {
        "totalTimeS": int(planner["defaultTimeBudgetS"]["value"]),
        "pace": planner.get("pace") or "midpoint",
        "playersMin": int(heat["min"]),
        "playersMax": int(heat["max"]),
        "lockedIds": locked,
        "lockFirstId": locked[0] if locked else None,
        "excludedIds": [],
        "excludeStatuses": list(planner.get("excludeStatuses") or ["on_hold"]),
        "minRating": 0,
        "finaleId": catalog["finale"]["id"],
        "countFinaleInBudget": False,
        "label": catalog["meta"]["title"],
    }


def _eligible(game: dict, constraints: dict) -> bool:
    if game["id"] in set(constraints["excludedIds"]):
        return False
    if game["status"] in set(constraints["excludeStatuses"]):
        return False
    locked = set(constraints["lockedIds"])
    if constraints.get("lockFirstId"):
        locked.add(constraints["lockFirstId"])
    if game["id"] in locked:
        return True
    if stars_of(game) < int(constraints["minRating"]):
        return False
    low = game["people"]["minPlayers"]["value"]
    high = game["people"]["maxPlayers"]["value"]
    if high < constraints["playersMin"] or low > constraints["playersMax"]:
        return False
    return True


def _play_s(game: dict, pace: str) -> int:
    time = game["time"]
    return (
        pick_span(time["explainS"], pace)
        + pick_span(time["playHeatS"], pace)
        + pick_span(time["resetS"], pace)
    )


def _setup_s(game: dict, pace: str) -> int:
    return pick_span(game["time"]["setupS"], pace)


def _block_defs(catalog: dict, games: list[dict]) -> list[dict]:
    """Prop groups in catalog order, plus any eligible game the blocks list missed."""
    by_id = {block["id"]: block for block in catalog["blocks"]}
    grouped: dict[str, list[dict]] = {block["id"]: [] for block in catalog["blocks"]}
    extras: dict[str, list[dict]] = {}
    for game in games:
        block_id = game.get("blockId")
        if block_id in grouped:
            grouped[block_id].append(game)
        else:
            key = game.get("propGroup") or game["id"]
            extras.setdefault(key, []).append(game)
    ordered = []
    for block in sorted(catalog["blocks"], key=lambda item: item["order"]):
        members = sorted(grouped[block["id"]], key=lambda game: (game["orderInBlock"] or 0, game["catalogOrder"] or 0))
        if members:
            ordered.append({
                "id": block["id"],
                "name": block["name"],
                "order": block["order"],
                "interludeAfter": block.get("interludeAfter"),
                "games": members,
            })
    for key in sorted(extras):
        members = sorted(extras[key], key=lambda game: game["catalogOrder"] or 0)
        ordered.append({
            "id": key,
            "name": key,
            "order": 1000 + len(ordered),
            "interludeAfter": None,
            "games": members,
        })
    return ordered


def _sequences(block_ids: list[str], first_id: str | None) -> list[list[str]]:
    if len(block_ids) > MAX_EXHAUSTIVE_BLOCKS:
        return [list(block_ids)]
    if first_id is None:
        sequences = []
        for mask in range(1, 1 << len(block_ids)):
            chosen = [block_ids[index] for index in range(len(block_ids)) if mask & (1 << index)]
            sequences.extend(list(perm) for perm in permutations(chosen))
        return sequences
    others = [block_id for block_id in block_ids if block_id != first_id]
    sequences = []
    for mask in range(1 << len(others)):
        chosen = [others[index] for index in range(len(others)) if mask & (1 << index)]
        for perm in permutations(chosen):
            sequences.append([first_id] + list(perm))
    return sequences


def _flatten(sequence: list[str], blocks: dict[str, dict]) -> list[dict]:
    games = []
    for block_id in sequence:
        games.extend(blocks[block_id]["games"])
    return games


def _insert(games: list[dict], extra: dict) -> list[dict]:
    """Put a game back with the rest of its prop block, keeping block order."""
    if any(game["id"] == extra["id"] for game in games):
        return list(games)
    block_id = extra.get("blockId")
    if any(game.get("blockId") == block_id for game in games):
        members = [game for game in games if game.get("blockId") == block_id] + [extra]
        members.sort(key=lambda game: (game["orderInBlock"] or 0, game["catalogOrder"] or 0))
        result = []
        inserted = False
        for game in games:
            if game.get("blockId") == block_id:
                if not inserted:
                    result.extend(members)
                    inserted = True
            else:
                result.append(game)
        return result
    return list(games) + [extra]


def _lead_with(games: list[dict], lock_first_id: str | None) -> list[dict]:
    if not lock_first_id:
        return list(games)
    head = [game for game in games if game["id"] == lock_first_id]
    if not head:
        return list(games)
    rest = [game for game in games if game["id"] != lock_first_id]
    return head + rest


def build_schedule(games: list[dict], catalog: dict, constraints: dict) -> dict:
    """Turn an ordered game list into setup, play, interlude, and finale rows."""
    pace = constraints["pace"]
    blocks = {block["id"]: block for block in catalog["blocks"]}
    interludes = {item["id"]: item for item in catalog["interludes"]}
    rows = []
    cursor = 0
    used_interludes: set[str] = set()
    previous_block = None

    def add(row: dict) -> None:
        nonlocal cursor
        cursor += row["durationS"]
        row["cumulativeS"] = cursor
        rows.append(row)

    grouped: list[list[dict]] = []
    for game in games:
        if not grouped or grouped[-1][0]["blockId"] != game["blockId"]:
            grouped.append([game])
        else:
            grouped[-1].append(game)

    for index, group in enumerate(grouped):
        setup = max(_setup_s(game, pace) for game in group)
        block_id = group[0].get("blockId")
        block_name = blocks.get(block_id, {}).get("name", group[0].get("propGroup") or "")
        if index == 0:
            add({
                "kind": "setup",
                "id": f"setup-{block_id}",
                "title": f"Set out {block_name}",
                "blockId": block_id,
                "blockName": block_name,
                "durationS": setup,
                "coversSetupS": setup,
                "format": None,
                "energy": None,
            })
        else:
            chosen, duration = _choose_interlude(
                previous_block, used_interludes, setup, blocks, interludes, pace
            )
            if chosen is None:
                add({
                    "kind": "interlude",
                    "id": f"reset-{block_id}",
                    "title": f"Reset for {block_name}",
                    "blockId": block_id,
                    "blockName": block_name,
                    "durationS": duration,
                    "coversSetupS": setup,
                    "format": None,
                    "energy": None,
                })
            else:
                used_interludes.add(chosen["id"])
                add({
                    "kind": "interlude",
                    "id": chosen["id"],
                    "title": chosen["name"],
                    "blockId": block_id,
                    "blockName": block_name,
                    "durationS": duration,
                    "coversSetupS": setup,
                    "questionCount": pick_span(chosen["questionCount"], pace),
                    "songCount": pick_span(chosen["songCount"], pace),
                    "format": None,
                    "energy": None,
                })
        for game in group:
            add({
                "kind": "game",
                "id": game["id"],
                "title": game["christmasName"],
                "blockId": block_id,
                "blockName": block_name,
                "durationS": _play_s(game, pace),
                "coversSetupS": 0,
                "format": game["format"],
                "energy": game["load"]["energy"]["value"],
                "physicalDemand": game["load"]["physicalDemand"]["value"],
                "fun": game["load"]["fun"]["value"],
                "wholeRoom": game["wholeRoom"],
                "userRating": stars_of(game),
                "propGroup": game.get("propGroup"),
            })
        previous_block = block_id

    games_duration = cursor
    finale_id = constraints.get("finaleId")
    if finale_id and finale_id == catalog["finale"]["id"]:
        finale = catalog["finale"]
        add({
            "kind": "finale",
            "id": finale["id"],
            "title": finale["name"],
            "blockId": None,
            "blockName": "Finale",
            "durationS": game_duration_s(finale, pace),
            "coversSetupS": 0,
            "format": finale["format"],
            "energy": finale["load"]["energy"]["value"],
        })
    return {"rows": rows, "gamesDurationS": games_duration, "showDurationS": cursor}


def _choose_interlude(previous_block, used, setup_s, blocks, interludes, pace):
    pool = [item for item in interludes.values() if item["id"] not in used]
    preferred_id = blocks.get(previous_block, {}).get("interludeAfter") if previous_block else None
    chosen = None
    if preferred_id and preferred_id in interludes and preferred_id not in used:
        chosen = interludes[preferred_id]
    elif pool:
        def sort_key(item):
            natural = pick_span(item["durationS"], pace)
            short = 0 if item["durationS"]["max"] >= setup_s or natural >= setup_s else 1
            return (short, abs(natural - setup_s), item["id"])

        chosen = sorted(pool, key=sort_key)[0]
    if chosen is None:
        return None, setup_s
    natural = pick_span(chosen["durationS"], pace)
    return chosen, max(natural, setup_s)


def score_schedule(schedule: dict, games: list[dict], constraints: dict) -> dict:
    """Rate any schedule. Higher is better. The parts are all integers."""
    rows = schedule["rows"]
    game_rows = [row for row in rows if row["kind"] == "game"]
    parts: dict[str, int] = {}
    parts["games"] = 40 * len(game_rows)
    parts["ratings"] = 30 * sum(int(row["userRating"]) for row in game_rows)
    if game_rows:
        parts["openStrong"] = 8 * int(game_rows[0]["energy"]) + 8 * int(game_rows[0]["fun"])
        last = game_rows[-1]
        parts["buildEnding"] = 10 * int(last["energy"]) + 10 * int(last["fun"])
    else:
        parts["openStrong"] = 0
        parts["buildEnding"] = 0

    def chunk_avg(start: int, end: int) -> float:
        chunk = game_rows[start:end]
        if not chunk:
            return 0
        return sum(int(row["energy"]) for row in chunk) / len(chunk)

    third = max(1, len(game_rows) // 3)
    parts["energyRise"] = 25 if game_rows and chunk_avg(len(game_rows) - third, len(game_rows)) >= chunk_avg(0, third) else 0

    prop_pairs = 0
    format_repeats = 0
    energy_variation = 0
    for left, right in zip(game_rows, game_rows[1:]):
        if left.get("propGroup") and left.get("propGroup") == right.get("propGroup"):
            prop_pairs += 1
        if left.get("format") == right.get("format"):
            format_repeats += 1
        energy_variation += min(2, abs(int(left["energy"]) - int(right["energy"])))
    parts["propGroups"] = 20 * prop_pairs
    parts["formatRepeats"] = -12 * format_repeats
    parts["energyVariation"] = 3 * energy_variation

    heavy = 0
    demands = [int(row["physicalDemand"]) for row in game_rows]
    for start in range(0, max(0, len(demands) - 2)):
        if all(demand >= 4 for demand in demands[start:start + 3]):
            heavy += 1
    parts["heavyRuns"] = -15 * heavy

    covered = 0
    short = 0
    for row in rows:
        if row["kind"] in ("interlude", "setup"):
            if row["durationS"] >= row.get("coversSetupS", 0):
                covered += 1
            else:
                short += 1
    parts["interludeCovers"] = 10 * covered - 40 * short

    formats = {row["format"] for row in game_rows}
    parts["formatMix"] = 10 * len(formats)
    parts["wholeRoom"] = 50 if any(row.get("wholeRoom") for row in game_rows) else 0

    finale_rows = [row for row in rows if row["kind"] == "finale"]
    if constraints.get("finaleId"):
        parts["finale"] = 80 if finale_rows and finale_rows[-1]["id"] == constraints["finaleId"] and rows[-1]["kind"] == "finale" else -200
    else:
        parts["finale"] = 0

    lock_first = constraints.get("lockFirstId")
    if lock_first:
        parts["lockFirst"] = 100 if game_rows and game_rows[0]["id"] == lock_first else -5000
    else:
        parts["lockFirst"] = 0
    present = {row["id"] for row in game_rows}
    missing = [game_id for game_id in constraints["lockedIds"] if game_id not in present]
    if lock_first and lock_first not in present and lock_first not in missing:
        missing.append(lock_first)
    parts["lockedMissing"] = -5000 * len(missing)

    over = max(0, schedule["gamesDurationS"] - int(constraints["totalTimeS"]))
    parts["overBudget"] = -over

    bad = 0
    excluded = set(constraints["excludedIds"])
    for game in games:
        if game["id"] in excluded or game["status"] in set(constraints["excludeStatuses"]):
            bad += 1
    parts["excluded"] = -5000 * bad

    total = sum(parts.values())
    return {
        "total": total,
        "parts": parts,
        "gameCount": len(game_rows),
        "durationS": schedule["gamesDurationS"],
        "ids": [row["id"] for row in game_rows],
    }


def _better(left: dict, right: dict | None) -> bool:
    if right is None:
        return True
    if left["total"] != right["total"]:
        return left["total"] > right["total"]
    if left["gameCount"] != right["gameCount"]:
        return left["gameCount"] > right["gameCount"]
    if left["durationS"] != right["durationS"]:
        return left["durationS"] < right["durationS"]
    return tuple(left["ids"]) < tuple(right["ids"])


def _density(game: dict, pace: str) -> float:
    seconds = max(1, _play_s(game, pace))
    return (stars_of(game) * 20 + game["load"]["fun"]["value"] * 4 + game["load"]["energy"]["value"] * 2) / seconds


def _shrink(games: list[dict], catalog: dict, constraints: dict) -> list[dict]:
    locked = set(constraints["lockedIds"])
    if constraints.get("lockFirstId"):
        locked.add(constraints["lockFirstId"])
    current = _lead_with(games, constraints.get("lockFirstId"))
    pace = constraints["pace"]
    while current:
        schedule = build_schedule(current, catalog, constraints)
        if schedule["gamesDurationS"] <= constraints["totalTimeS"]:
            return current
        droppable = [game for game in current if game["id"] not in locked]
        if not droppable:
            return current
        droppable.sort(key=lambda game: (_density(game, pace), -(game["catalogOrder"] or 0)))
        victim = droppable[0]["id"]
        current = [game for game in current if game["id"] != victim]
    return current


def _pull_list(games: list[dict], catalog: dict, include_finale: bool) -> dict:
    shop = {item["id"]: item for item in catalog["shoppingList"]["items"]}
    blocks = {block["id"]: block for block in catalog["blocks"]}
    grouped: list[tuple[str, list[dict]]] = []
    for game in games:
        block_id = game.get("blockId") or game.get("propGroup")
        if not grouped or grouped[-1][0] != block_id:
            grouped.append((block_id, [game]))
        else:
            grouped[-1][1].append(game)

    block_rows = []
    used_ids: set[str] = set()
    for block_id, members in grouped:
        quantities: dict[str, dict] = {}
        for game in members:
            for item in game["materials"]:
                used_ids.add(item["id"])
                current = quantities.get(item["id"])
                amount = item["perStation"]["value"]
                if current is None or amount > current["quantity"]:
                    quantities[item["id"]] = {
                        "id": item["id"],
                        "name": item["name"],
                        "quantity": amount,
                        "unit": item["perStation"]["unit"],
                    }
        block_rows.append({
            "blockId": block_id,
            "name": blocks.get(block_id, {}).get("name", block_id),
            "gameIds": [game["id"] for game in members],
            "setOut": [quantities[key] for key in sorted(quantities)],
        })

    if include_finale:
        for item in catalog["finale"]["materials"]:
            used_ids.add(item["id"])
        block_rows.append({
            "blockId": "finale",
            "name": catalog["finale"]["name"],
            "gameIds": [catalog["finale"]["id"]],
            "setOut": [{
                "id": item["id"],
                "name": item["name"],
                "quantity": item["perStation"]["value"],
                "unit": item["perStation"]["unit"],
            } for item in catalog["finale"]["materials"]],
        })

    buy = []
    for item_id in sorted(used_ids):
        source = shop.get(item_id)
        if source is None:
            continue
        buy.append({
            "id": item_id,
            "name": source["name"],
            "quantity": source["total"]["value"],
            "unit": source["total"]["unit"],
            "lineCostUsd": source["lineCostUsd"]["value"],
            "category": source["category"],
        })
    return {"blocks": block_rows, "buy": buy}


def solve_show(catalog: dict, constraints: dict | None = None) -> dict:
    """Search prop-block orders and return the highest-scoring schedule."""
    constraints = dict(default_constraints(catalog) if constraints is None else constraints)
    pace = constraints["pace"]
    eligible = [game for game in catalog["games"] if _eligible(game, constraints)]
    eligible.sort(key=lambda game: game["catalogOrder"] if game["catalogOrder"] is not None else 10**6)
    block_list = _block_defs(catalog, eligible)
    by_id = {block["id"]: block for block in block_list}
    first_id = None
    lock_first = constraints.get("lockFirstId")
    if lock_first:
        owner = next((block["id"] for block in block_list if any(game["id"] == lock_first for game in block["games"])), None)
        first_id = owner

    best_score = None
    best_games: list[dict] = []
    block_ids = [block["id"] for block in block_list]
    if first_id not in block_ids:
        first_id = None
    for sequence in _sequences(block_ids, first_id):
        chosen = _shrink(_flatten(sequence, by_id), catalog, constraints)
        if lock_first and not any(game["id"] == lock_first for game in chosen):
            continue
        schedule = build_schedule(chosen, catalog, constraints)
        scored = score_schedule(schedule, chosen, constraints)
        if _better(scored, best_score):
            best_score = scored
            best_games = chosen

    best_games = _improve(best_games, eligible, catalog, constraints, best_score)
    schedule = build_schedule(best_games, catalog, constraints)
    scored = score_schedule(schedule, best_games, constraints)
    for index, row in enumerate(schedule["rows"], start=1):
        row["index"] = index
        row["durationMin"] = round(row["durationS"] / 60, 1)
        row["cumulativeMin"] = round(row["cumulativeS"] / 60, 1)
    pull = _pull_list(best_games, catalog, bool(constraints.get("finaleId")))
    game_ids = [row["id"] for row in schedule["rows"] if row["kind"] == "game"]
    return {
        "label": constraints["label"],
        "constraints": constraints,
        "score": scored["total"],
        "scoreBreakdown": scored["parts"],
        "runOfShow": schedule["rows"],
        "pullList": pull,
        "totals": {
            "gamesDurationS": schedule["gamesDurationS"],
            "showDurationS": schedule["showDurationS"],
            "gameCount": len(game_ids),
            "interludeCount": sum(1 for row in schedule["rows"] if row["kind"] == "interlude"),
            "finaleDurationS": next((row["durationS"] for row in schedule["rows"] if row["kind"] == "finale"), 0),
            "gameIds": game_ids,
        },
    }


def _improve(games, eligible, catalog, constraints, best_score):
    """One deterministic pass that tries putting a left-out game back in."""
    current = list(games)
    current_ids = {game["id"] for game in current}
    for extra in eligible:
        if extra["id"] in current_ids:
            continue
        trial = _shrink(_insert(current, extra), catalog, constraints)
        schedule = build_schedule(trial, catalog, constraints)
        scored = score_schedule(schedule, trial, constraints)
        if _better(scored, best_score):
            best_score = scored
            current = trial
            current_ids = {game["id"] for game in current}
    return _lead_with(current, constraints.get("lockFirstId"))


def render_markdown(plan: dict) -> str:
    constraints = plan["constraints"]
    totals = plan["totals"]
    lines = [
        f"# {plan['label']}",
        "",
        "Generated by `python3 -m core.planner plan`. No clock was assigned; times are durations.",
        "",
        f"- Game budget: {constraints['totalTimeS'] // 60} minutes ({constraints['totalTimeS']} seconds), pace `{constraints['pace']}`.",
        f"- Players per round: {constraints['playersMin']}–{constraints['playersMax']}.",
        f"- Minimum rating: {constraints['minRating']} (an IN game still qualifies).",
        f"- Locked first: {constraints.get('lockFirstId') or 'none'}.",
        f"- Excluded statuses: {', '.join(constraints['excludeStatuses']) or 'none'}.",
        f"- Score: {plan['score']}.",
        f"- Games: {totals['gameCount']} in {totals['gamesDurationS'] / 60:.1f} minutes, then {totals['finaleDurationS'] / 60:.1f} minutes for the finale.",
        "",
        "## Run of show",
        "",
        "| # | Kind | Segment | Props for | Minutes | Cumulative |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    cursor = 0
    for row in plan["runOfShow"]:
        cursor = row["cumulativeS"]
        block = row.get("blockName") or ""
        lines.append(
            f"| {row['index']} | {row['kind']} | {row['title']} | {block} | "
            f"{row['durationS'] / 60:.1f} | {cursor / 60:.1f} |"
        )
    lines.extend(["", "## Pull list", ""])
    lines.append("Buy these once. The block lists are what to set out, and they reuse the same pool.")
    lines.append("")
    lines.append("| Item | Buy | Est. cost |")
    lines.append("| --- | --- | --- |")
    cost = 0.0
    for item in plan["pullList"]["buy"]:
        if item["category"] == "borrow":
            continue
        cost += item["lineCostUsd"]
        lines.append(f"| {item['name']} | {item['quantity']:g} {item['unit']} | ${item['lineCostUsd']:.2f} |")
    lines.append(f"| **Listed cost** |  | **${cost:.2f}** |")
    lines.append("")
    for block in plan["pullList"]["blocks"]:
        games = ", ".join(block["gameIds"])
        lines.append(f"### {block['name']}")
        lines.append("")
        lines.append(f"Games: {games}.")
        lines.append("")
        for item in block["setOut"]:
            lines.append(f"- {item['name']}: set out {item['quantity']:g} {item['unit']}")
        lines.append("")
    lines.append("## Score breakdown")
    lines.append("")
    for key, value in plan["scoreBreakdown"].items():
        lines.append(f"- {key}: {value}")
    lines.append("")
    return "\n".join(lines)


def render_json(plan: dict) -> str:
    import json
    return json.dumps(plan, indent=2, ensure_ascii=False) + "\n"

"""Order approved games inside a time budget.

Prop blocks stay in catalog order. The planner drops games from the end
until the budget fits, and it never drops a locked game. It does not
assign wall-clock times.

plan_order() returns plain JSON-ready dicts. Key order is part of the
contract and is documented in the README.
"""

from __future__ import annotations

import json

PACES = ("midpoint", "max")

_GAME_TIME_KEYS = ("explainS", "setupS", "playHeatS", "resetS")


def pick_span(span: dict, pace: str) -> int:
    if pace not in PACES:
        raise ValueError(f"pace must be one of {PACES}")
    if pace == "max":
        return int(round(span["max"]))
    return int(round((span["min"] + span["max"]) / 2))


def game_duration_s(game: dict, pace: str = "midpoint") -> int:
    """Seconds for one game: explain + setup + playHeat + reset, at the given pace."""
    time = game["time"]
    return sum(pick_span(time[key], pace) for key in _GAME_TIME_KEYS)


def list_games(catalog: dict, pace: str = "midpoint") -> list[dict]:
    """Small stable rows for every game, including on-hold games."""
    rows = []
    for game in catalog["games"]:
        stars = game["userRating"]["stars"]
        rows.append({
            "id": game["id"],
            "christmasName": game["christmasName"],
            "status": game["status"],
            "catalogOrder": game["catalogOrder"],
            "blockId": game["blockId"],
            "propGroup": game["propGroup"],
            "format": game["format"],
            "wholeRoom": game["wholeRoom"],
            "approvalMark": game["userRating"]["mark"],
            "userRating": None if stars is None else stars["value"],
            "energy": game["load"]["energy"]["value"],
            "physicalDemand": game["load"]["physicalDemand"]["value"],
            "requiresStanding": game["load"]["requiresStanding"],
            "requiresBending": game["load"]["requiresBending"],
            "mess": game["load"]["mess"]["value"],
            "safety": game["load"]["safety"]["value"],
            "durationS": game_duration_s(game, pace),
        })
    return rows


def _block_map(catalog: dict) -> dict:
    return {block["id"]: block for block in catalog["blocks"]}


def _interlude_map(catalog: dict) -> dict:
    return {item["id"]: item for item in catalog["interludes"]}


def _sequence_duration(games: list[dict], catalog: dict, pace: str) -> int:
    blocks = _block_map(catalog)
    interludes = _interlude_map(catalog)
    total = 0
    previous = None
    for game in games:
        block_id = game["blockId"]
        if previous is not None and block_id != previous:
            after = blocks[previous].get("interludeAfter")
            if after:
                total += pick_span(interludes[after]["durationS"], pace)
        total += game_duration_s(game, pace)
        previous = block_id
    return total


def _fit_budget(approved: list[dict], catalog: dict, budget_s: int, pace: str, locked: set[str]) -> list[dict]:
    selected = list(approved)
    while selected and _sequence_duration(selected, catalog, pace) > budget_s:
        if selected[-1]["id"] not in locked:
            selected.pop()
            continue
        removed = False
        for index in range(len(selected) - 1, -1, -1):
            if selected[index]["id"] not in locked:
                del selected[index]
                removed = True
                break
        if not removed:
            break
    return selected


def _high_energy_extra(energies: list[int], high_at: int, max_run: int) -> int:
    run = 0
    extra = 0
    for energy in energies:
        if energy >= high_at:
            run += 1
            if run > max_run:
                extra += 1
        else:
            run = 0
    return extra


def _mobility_violations(demands: list[int], window: int, low_at: int) -> int:
    if len(demands) < window:
        return 0
    violations = 0
    for start in range(0, len(demands) - window + 1):
        chunk = demands[start:start + window]
        if not any(demand <= low_at for demand in chunk):
            violations += 1
    return violations


def _blocks_kept(selected: list[dict], catalog: dict) -> bool:
    if not selected:
        return True
    by_block: dict[str, list[dict]] = {}
    block_order = []
    for game in selected:
        block_id = game["blockId"]
        if block_id not in by_block:
            block_order.append(block_id)
            by_block[block_id] = []
        by_block[block_id].append(game)
    orders = [_block_map(catalog)[block_id]["order"] for block_id in block_order]
    if orders != sorted(orders) or len(orders) != len(set(orders)):
        return False
    full = {block["id"]: block["gameIds"] for block in catalog["blocks"]}
    for index, block_id in enumerate(block_order):
        chosen = [game["id"] for game in by_block[block_id]]
        expected = full[block_id]
        if chosen != expected[:len(chosen)]:
            return False
        if index != len(block_order) - 1 and chosen != expected:
            return False
    return True


def _prop_cost_usd(selected: list[dict], catalog: dict) -> float:
    used = set()
    for game in selected:
        for item in game["materials"]:
            used.add(item["id"])
    total_cents = 0
    for item in catalog["shoppingList"]["items"]:
        if item["id"] in used and item["category"] in ("prop", "added"):
            total_cents += int(round(item["lineCostUsd"]["value"] * 100))
    return round(total_cents / 100, 2)


def _score(game_count, rating_sum, energy_extra, mobility_extra, over_budget_s) -> int:
    return (
        100 * game_count
        + rating_sum
        - 10 * energy_extra
        - 10 * mobility_extra
        - over_budget_s
    )


def plan_order(catalog: dict, budget_s: int | None = None, pace: str | None = None) -> dict:
    """Return a JSON-ready plan. See the README for the key contract."""
    planner = catalog["planner"]
    if budget_s is None:
        budget_s = int(planner["defaultTimeBudgetS"]["value"])
    if pace is None:
        pace = planner["pace"]
    if pace not in PACES:
        raise ValueError(f"pace must be one of {PACES}")
    if budget_s < 0:
        raise ValueError("budget_s must be >= 0")

    approved = [game for game in catalog["games"] if game["status"] == "approved"]
    approved.sort(key=lambda game: game["catalogOrder"])
    locked = set(planner["lockedGameIds"])
    selected = _fit_budget(approved, catalog, budget_s, pace, locked)

    blocks = _block_map(catalog)
    interludes = _interlude_map(catalog)
    order = []
    previous = None
    for game in selected:
        block_id = game["blockId"]
        if previous is not None and block_id != previous:
            after = blocks[previous].get("interludeAfter")
            if after:
                interlude = interludes[after]
                order.append({
                    "kind": "interlude",
                    "id": interlude["id"],
                    "name": interlude["name"],
                    "afterBlockId": interlude["afterBlockId"],
                    "durationS": pick_span(interlude["durationS"], pace),
                    "questionCount": pick_span(interlude["questionCount"], pace),
                    "songCount": pick_span(interlude["songCount"], pace),
                    "teamPointsPerCorrect": interlude["teamPointsPerCorrect"]["value"],
                })
        stars = game["userRating"]["stars"]
        order.append({
            "kind": "game",
            "id": game["id"],
            "christmasName": game["christmasName"],
            "blockId": block_id,
            "blockOrder": blocks[block_id]["order"],
            "catalogOrder": game["catalogOrder"],
            "propGroup": game["propGroup"],
            "format": game["format"],
            "wholeRoom": game["wholeRoom"],
            "durationS": game_duration_s(game, pace),
            "energy": game["load"]["energy"]["value"],
            "physicalDemand": game["load"]["physicalDemand"]["value"],
            "requiresStanding": game["load"]["requiresStanding"],
            "requiresBending": game["load"]["requiresBending"],
            "mess": game["load"]["mess"]["value"],
            "safety": game["load"]["safety"]["value"],
            "userRating": None if stars is None else stars["value"],
        })
        previous = block_id

    game_rows = [row for row in order if row["kind"] == "game"]
    energies = [row["energy"] for row in game_rows]
    demands = [row["physicalDemand"] for row in game_rows]
    high_at = planner["highEnergyAtLeast"]["value"]
    max_run = planner["maxConsecutiveHighEnergy"]["value"]
    window = planner["mobilityWindowGames"]["value"]
    low_at = planner["lowDemandAtMost"]["value"]
    energy_extra = _high_energy_extra(energies, high_at, max_run)
    mobility_extra = _mobility_violations(demands, window, low_at)
    duration = _sequence_duration(selected, catalog, pace)
    mess_cap = catalog["event"]["carpet"]["maxMessScore"]["value"]
    selected_ids = {game["id"] for game in selected}
    rating_sum = 0
    for game in selected:
        stars = game["userRating"]["stars"]
        rating_sum += 5 if stars is None else stars["value"]

    finale = catalog["finale"]
    finale_row = {
        "id": finale["id"],
        "name": finale["name"],
        "durationS": game_duration_s(finale, pace),
        "outsideGameHourBudget": True,
        "teamPointsLump": finale["scoring"]["teamPoints"]["first"]["value"],
    }
    over = max(0, duration - budget_s)
    target = catalog["planner"]["targetGameCount"]
    return {
        "budgetS": budget_s,
        "pace": pace,
        "order": order,
        "finale": finale_row,
        "droppedGameIds": [game["id"] for game in approved if game["id"] not in selected_ids],
        "totals": {
            "durationS": duration,
            "gameCount": len(game_rows),
            "interludeCount": sum(1 for row in order if row["kind"] == "interlude"),
            "blockIds": list(dict.fromkeys(row["blockId"] for row in game_rows)),
            "propCostUsd": _prop_cost_usd(selected, catalog),
            "energySequence": energies,
            "lowMobilityCount": sum(1 for demand in demands if demand <= low_at),
            "highEnergyRunMax": _max_run(energies, high_at),
            "score": _score(len(game_rows), rating_sum, energy_extra, mobility_extra, over),
        },
        "constraints": {
            "withinBudget": duration <= budget_s,
            "lockedGamesIncluded": locked <= selected_ids,
            "blocksKeptTogether": _blocks_kept(selected, catalog),
            "energyCurveOk": energy_extra == 0,
            "mobilityMixOk": mobility_extra == 0,
            "onHoldExcluded": all(game["status"] != "on_hold" for game in selected),
            "messWithinCap": all(game["load"]["mess"]["value"] <= mess_cap for game in selected),
            "targetCountMet": target["min"] <= len(game_rows) <= target["max"],
        },
    }


def _max_run(energies: list[int], high_at: int) -> int:
    run = 0
    best = 0
    for energy in energies:
        if energy >= high_at:
            run += 1
            best = max(best, run)
        else:
            run = 0
    return best


def plan_to_json(plan: dict) -> str:
    """Stable pretty JSON. Keys stay in insertion order. Do not sort them."""
    return json.dumps(plan, indent=2, ensure_ascii=False) + "\n"


def format_plan(plan: dict) -> str:
    lines = [
        f"Budget {plan['budgetS']}s at pace {plan['pace']}.",
        f"Games {plan['totals']['gameCount']} in {plan['totals']['durationS']}s. "
        f"Prop cost ${plan['totals']['propCostUsd']:.2f}. Score {plan['totals']['score']}.",
    ]
    for row in plan["order"]:
        if row["kind"] == "interlude":
            lines.append(f"  interlude  {row['id']}  {row['durationS']}s")
        else:
            lines.append(
                f"  {row['catalogOrder']:2}  {row['id']}  block {row['blockOrder']}  "
                f"{row['durationS']}s  energy {row['energy']}  demand {row['physicalDemand']}"
            )
    finale = plan["finale"]
    lines.append(
        f"Finale outside the budget: {finale['id']} {finale['durationS']}s, "
        f"{finale['teamPointsLump']} team points once."
    )
    if plan["droppedGameIds"]:
        lines.append("Dropped: " + ", ".join(plan["droppedGameIds"]))
    flags = plan["constraints"]
    lines.append(
        "Constraints: "
        + ", ".join(f"{name}={str(value).lower()}" for name, value in flags.items())
    )
    return "\n".join(lines) + "\n"

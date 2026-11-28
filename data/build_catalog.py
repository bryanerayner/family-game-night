#!/usr/bin/env python3
"""Build data/reindeer-games.json from the quantified game definitions.

Run from the repo root: python3 data/build_catalog.py
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data.measures import (  # noqa: E402
    count,
    measure,
    pct,
    points,
    rating,
    score,
    seconds,
    split_setup_reset,
    usd_cents,
)
from data.shop import load_shop  # noqa: E402

LENGTH_RANGE = {
    "hook-poles": (18, 24),
    "waist-ribbons": (36, 48),
    "long-ribbons": (96, 144),
    "lasso-ropes": (96, 120),
}
LENGTH_SOURCE = {"bubble-sheets", "rulers"}

PROP_COST = {"prop", "added", "interlude", "scoring"}


def _dim(item_id, axis, value):
    if item_id in LENGTH_SOURCE and axis == "length":
        return measure(value, "in", "source")
    if item_id == "bubble-sheets" and axis == "width":
        return measure(value, "in", "source")
    if item_id in LENGTH_RANGE and axis == "length":
        low, high = LENGTH_RANGE[item_id]
        return measure(value, "in", "estimated", low, high)
    return measure(value, "in", "estimated")


def blank_points(confidence):
    return {
        "first": points(0, confidence),
        "nonLast": points(0, confidence),
        "middle": points(0, confidence),
        "last": points(0, confidence),
        "middleApplies": False,
    }


def point_block(first, non_last, middle, last, middle_applies, confidence):
    return {
        "first": points(first, confidence),
        "nonLast": points(non_last, confidence),
        "middle": points(middle, confidence),
        "last": points(last, confidence),
        "middleApplies": middle_applies,
    }


def scoring_for(kind, ties):
    """Each player matches exactly one bucket. Do not add the buckets together.

    finale teamPoints.first is 20 points once for the winning team, not per player.
    """
    if kind == "solo":
        team = point_block(1, 1, 0, 0, False, "source")
        individual = point_block(1, 1, 0, 0, False, "estimated")
        family = point_block(1, 1, 0, 0, False, "estimated")
    elif kind == "candy":
        team = point_block(2, 0, 1, 0, True, "source")
        individual = point_block(2, 0, 1, 0, True, "estimated")
        family = point_block(1, 0, 1, 0, True, "estimated")
    elif kind == "pair":
        team = point_block(2, 2, 0, 0, False, "source")
        individual = point_block(2, 2, 0, 0, False, "estimated")
        family = point_block(1, 1, 0, 0, False, "estimated")
    elif kind == "line":
        team = point_block(2, 0, 1, 0, True, "source")
        individual = point_block(2, 0, 1, 0, True, "estimated")
        family = point_block(1, 0, 1, 0, True, "estimated")
    elif kind == "teams2":
        team = point_block(2, 0, 0, 0, False, "source")
        individual = point_block(2, 0, 0, 0, False, "estimated")
        family = point_block(1, 0, 0, 0, False, "estimated")
    elif kind == "finale":
        team = point_block(20, 0, 0, 0, False, "source")
        individual = point_block(0, 0, 0, 0, False, "estimated")
        family = point_block(1, 0, 0, 0, False, "estimated")
    elif kind == "hold":
        team = blank_points("estimated")
        individual = blank_points("estimated")
        family = blank_points("estimated")
    else:
        raise KeyError(kind)
    return {
        "individualPoints": individual,
        "familyPoints": family,
        "teamPoints": team,
        "tieBreakers": ties,
    }


def tie(order, metric, better, value, unit, confidence, source_min=None, source_max=None):
    return {
        "order": order,
        "metric": metric,
        "better": better,
        "value": measure(value, unit, confidence, source_min, source_max),
    }


def material(shop, item_id, per_player, per_station, pp_conf="source", ps_conf="source"):
    spec = shop[item_id]
    return {
        "id": item_id,
        "name": spec["name"],
        "perPlayer": count(per_player, pp_conf),
        "perStation": count(per_station, ps_conf),
        "total": count(spec["buy"], spec["count_conf"], spec["smin"], spec["smax"]),
        "lengthIn": _dim(item_id, "length", spec["length"]),
        "widthIn": _dim(item_id, "width", spec["width"]),
        "heightIn": _dim(item_id, "height", spec["height"]),
        "weightOz": measure(spec["oz"], "oz", "estimated"),
        "reusable": spec["reusable"],
        "consumable": spec["consumable"],
        "reusedByGameIds": [],
        "unitCostUsd": usd_cents(spec["unit_cents"], spec["cost_conf"]),
        "lineCostUsd": usd_cents(spec["unit_cents"] * spec["buy"], spec["cost_conf"]),
    }


def success_block(rates):
    keys = ("under8", "age8to12", "teens", "adults", "seniors65")
    return {key: pct(value) for key, value in zip(keys, rates)}


def _ties(rows):
    built = []
    for index, row in enumerate(rows, start=1):
        metric, better, value, unit, confidence = row[:5]
        source_min = row[5] if len(row) > 5 else None
        source_max = row[6] if len(row) > 6 else None
        built.append(tie(index, metric, better, value, unit, confidence, source_min, source_max))
    return built


def build_game(raw, shop):
    setup_s, reset_s = split_setup_reset(*raw["setup_reset"])
    start = raw["start"]
    if isinstance(start, tuple):
        start_m = measure(start[0], "ft", start[3], start[1], start[2])
    else:
        start_m = measure(start, "ft", raw.get("start_conf", "source"))
    tables = raw["tables"]
    table_conf = "source" if tables == 0 else raw.get("table_conf", "estimated")
    return {
        "id": raw["id"],
        "catalogOrder": raw["order"],
        "status": raw.get("status", "approved"),
        "lockedIn": raw.get("locked", False),
        "blockId": raw["block"],
        "orderInBlock": raw["n"],
        "propGroup": raw["prop"],
        "christmasName": raw["name"],
        "format": raw["format"],
        "wholeRoom": raw["whole"],
        "userRating": {
            "mark": raw["mark"],
            "stars": None if raw["stars"] is None else rating(raw["stars"], "source"),
        },
        "people": {
            "minPlayers": count(raw["pmin"], raw.get("p_conf", "source")),
            "maxPlayers": count(raw["pmax"], raw.get("pmax_conf", "source"), raw.get("pmax_min"), raw.get("pmax_max")),
            "idealPlayers": count(raw["pideal"], "source"),
            "helpers": count(raw["helpers"], raw.get("help_conf", "source")),
            "judges": count(1, "source"),
            "spectatorFriendly": rating(raw["spectator"]),
        },
        "space": {
            "footprintSqFt": measure(raw["foot"], "sq_ft", "estimated"),
            "footprintAtMaxSqFt": measure(raw["foot_max"], "sq_ft", "estimated"),
            "startLineDistanceFt": start_m,
            "tableCount": count(tables, table_conf),
            "tableLengthFt": measure(6 if tables else 0, "ft", "estimated" if tables else "source"),
            "tableWidthFt": measure(2.5 if tables else 0, "ft", "estimated" if tables else "source"),
            "clearanceFromChairsFt": measure(raw["clearance"], "ft", raw.get("clear_conf", "estimated")),
        },
        "time": {
            "explainS": seconds(*raw["explain"]),
            "setupS": setup_s,
            "playPerRoundS": seconds(*raw["per_round"]),
            "rounds": seconds(*raw["rounds"]) if False else {
                "min": raw["rounds"][0],
                "max": raw["rounds"][1],
                "unit": "count",
                "confidence": raw["rounds"][2],
            },
            "playHeatS": seconds(*raw["play"]),
            "resetS": reset_s,
            "attemptLimitS": seconds(*raw["attempt"]),
        },
        "target": {
            "name": raw["target_name"],
            "threshold": measure(raw["threshold"], raw["thresh_unit"], raw["thresh_conf"], raw.get("thresh_min"), raw.get("thresh_max")),
            "holdS": measure(raw["hold"], "s", raw["hold_conf"]),
            "difficulty": rating(raw["difficulty"]),
            "successPercent": success_block(raw["success"]),
        },
        "load": {
            "physicalDemand": rating(raw["physical"]),
            "requiresStanding": raw["standing"],
            "requiresBending": raw["bending"],
            "walkingDistanceFt": measure(raw["walk"], "ft", raw.get("walk_conf", "estimated")),
            "noise": rating(raw["noise"]),
            "mess": score(raw["mess"]),
            "safety": score(raw["safety"]),
            "energy": rating(raw["energy"]),
            "fun": rating(raw["fun"]),
        },
        "scoring": scoring_for(raw["score"], _ties(raw["ties"])),
        "ageAdjustments": {
            "under8Threshold": measure(raw["kid_target"], raw["thresh_unit"], raw.get("kid_conf", "source")),
            "seniorThreshold": measure(raw["senior_target"], raw["thresh_unit"], raw.get("senior_conf", "source")),
            "under8StartLineFt": measure(raw["kid_line"], "ft", raw.get("kid_line_conf", "estimated")),
            "seniorStartLineFt": measure(raw["senior_line"], "ft", raw.get("senior_line_conf", "estimated")),
            "seniorMaySit": True,
        },
        "materials": [
            material(shop, item_id, per_player, per_station, pp_conf, ps_conf)
            for item_id, per_player, per_station, pp_conf, ps_conf in raw["mats"]
        ],
        "setupSteps": raw["setup"],
        "resetSteps": raw["reset"],
        "hostScript": raw["script"],
        "rules": raw["rules"],
        "winCondition": raw["win"],
        "carpetAndSafety": raw["carpet"],
        "interludeSuggestions": [{"id": ident, "why": why} for ident, why in raw["suggest"]],
        "original": raw["original"],
        "holdNote": raw.get("hold_note"),
    }


def stamp_reuse(games, finale):
    users = defaultdict(list)
    for game in games:
        for item in game["materials"]:
            users[item["id"]].append(game["id"])
    for item in finale["materials"]:
        users[item["id"]].append(finale["id"])
    for game in games:
        for item in game["materials"]:
            item["reusedByGameIds"] = list(users[item["id"]])
    for item in finale["materials"]:
        item["reusedByGameIds"] = list(users[item["id"]])
    return users


def shopping_list(shop, users):
    lines = []
    for spec in shop.values():
        lines.append({
            "id": spec["id"],
            "name": spec["name"],
            "category": spec["category"],
            "total": count(spec["buy"], spec["count_conf"], spec["smin"], spec["smax"]),
            "unitCostUsd": usd_cents(spec["unit_cents"], spec["cost_conf"]),
            "lineCostUsd": usd_cents(spec["unit_cents"] * spec["buy"], spec["cost_conf"]),
            "reusable": spec["reusable"],
            "consumable": spec["consumable"],
            "usedBy": list(users.get(spec["id"], [])),
        })

    def cents(category_set):
        return sum(spec["unit_cents"] * spec["buy"] for spec in shop.values() if spec["category"] in category_set)

    prop = cents(PROP_COST)
    finale = cents({"finale"})
    hospitality = cents({"hospitality"})
    grand = sum(spec["unit_cents"] * spec["buy"] for spec in shop.values())
    return {
        "quantityBasisPlayers": count(6, "source"),
        "items": lines,
        "propCostUsd": usd_cents(prop, "estimated"),
        "finaleCostUsd": usd_cents(finale, "estimated"),
        "hospitalityCostUsd": usd_cents(hospitality, "estimated"),
        "grandTotalUsd": usd_cents(grand, "estimated"),
    }


def build():
    from data.blocks_1_3 import GAMES as G1
    from data.blocks_4_6 import GAMES as G2
    from data.finale_and_interludes import FINALE, INTERLUDES, ASSUMPTIONS

    shop = load_shop()
    games = [build_game(raw, shop) for raw in G1 + G2]
    finale = FINALE(shop, material, scoring_for, tie)
    users = stamp_reuse(games, finale)
    approved = [game for game in games if game["status"] == "approved"]
    held = [game for game in games if game["status"] == "on_hold"]
    blocks = [
        {"id": "block-1", "order": 1, "name": "Candy canes, hooks, and ornaments", "gameIds": ["candy-cane-grab", "hook-the-ornaments", "squat-a-duck"], "interludeAfter": "interlude-a-trivia"},
        {"id": "block-2", "order": 2, "name": "Oven mitts", "gameIds": ["jingle-bell-sort", "oven-mitt-unwrap"], "interludeAfter": "interlude-b-name-that-tune"},
        {"id": "block-3", "order": 3, "name": "Gift boxes, ribbon, and rope", "gameIds": ["bottom-up-gift-tower", "present-curling", "reel-in-the-gift", "lasso-the-gift"], "interludeAfter": "interlude-c-mingle-answers"},
        {"id": "block-4", "order": 4, "name": "Team passing", "gameIds": ["pass-the-snowballs", "snow-sponge-pass"], "interludeAfter": "interlude-d-singalong"},
        {"id": "block-5", "order": 5, "name": "Cups, balloons, and stacking", "gameIds": ["balloon-cup-carry", "no-mean-feet", "cocoa-can-tower"], "interludeAfter": "interlude-e-trivia"},
        {"id": "block-6", "order": 6, "name": "Plates, wrap, lights, and dunk", "gameIds": ["christmas-domino-run", "snowball-on-a-plate", "spaced-out-snowflakes", "pop-the-wrap", "let-there-be-light", "stocking-dunk"], "interludeAfter": None},
    ]
    catalog = {
        "$schema": "./reindeer-games.schema.json",
        "meta": {
            "title": "The Reindeer Games approved menu",
            "kind": "menu",
            "primarySource": "Christmas Family Fun Night game list (six prop blocks). Picks: IN plus ratings 4 and 5, Pizza Stack on hold.",
            "gapSources": [
                "99 to Beat full game breakdown for original show name, episode, and show rule",
                "PLAN.md and slides for teams colors, finale layers, hospitality, and the 20-point finale",
            ],
            "hasClockSchedule": False,
            "baselinePlayers": count(6, "source"),
            "gameCount": {"approved": len(approved), "onHold": len(held)},
            "notes": "Quantities use a 6-player heat unless a game says otherwise. playHeatS is the duration the planner adds. Setup and reset are an estimated split of the game list's single setup/reset figure, and those two spans add back to that figure.",
        },
        "event": {
            "name": "The Reindeer Games",
            "setting": "Church sanctuary, chairs in one circle",
            "host": "Bryan announces and does not play",
            "indoorsOnly": True,
            "ages": "Young children through grandparents, including ages about 3 to 6",
            "contestantsPerHeat": {"min": 5, "max": 8, "unit": "count", "confidence": "source"},
            "playCircleDiameterFt": measure(20, "ft", "estimated"),
            "carpet": {"mustStayClean": True, "maxMessScore": score(2, "estimated")},
            "throwingAtPeople": False,
            "foodAndDrink": ["hot chocolate", "coffee", "cookies"],
            "sitOutWithoutPenalty": True,
        },
        "planner": {
            "defaultTimeBudgetS": measure(3600, "s", "source"),
            "targetGameCount": {"min": 12, "max": 16, "unit": "count", "confidence": "source"},
            "pace": "midpoint",
            "maxConsecutiveHighEnergy": count(2, "estimated"),
            "highEnergyAtLeast": rating(4, "estimated"),
            "mobilityWindowGames": count(3, "estimated"),
            "lowDemandAtMost": rating(2, "estimated"),
            "keepBlocksTogether": True,
            "lockedGameIds": ["candy-cane-grab"],
            "excludeStatuses": ["on_hold"],
        },
        "scoringModel": {
            "team": "Solo: every player except last scores 1 team point. Pairs: each person on the first two pairs scores 2, last pair scores 0. Lines and two-team games: each person on the winning side scores 2. A third line scores 1 each. Last scores 0. Candy Cane Grab: winner's team 2, runner-up's team 1, everyone already out 0. Finale: add 20 once to the winning team, not once per player.",
            "individual": "Same buckets as team points, except the finale awards no individual points (the parcel prize is the individual reward). Confidence is estimated because the game list states team points.",
            "family": "1 family star for each player whose team-point bucket is greater than 0. The finale also gives 1 star per player on the winning side. Confidence is estimated from the family-star poster in PLAN.md.",
            "sitOut": "Anyone who sits out a physical game scores 0 for that game and is not last place. There is no penalty.",
        },
        "teams": [
            {"id": "reindeer", "name": "Reindeer", "nameTagColor": "red", "roomSide": "one side of the circle"},
            {"id": "snow-leopards", "name": "Snow Leopards", "nameTagColor": "blue", "roomSide": "the other side of the circle"},
        ],
        "nameTags": {
            "fields": ["name", "family", "team"],
            "fieldCount": count(3, "source"),
        },
        "mingle": {
            "questionCount": count(4, "source"),
            "sameAnswerRequired": True,
            "questions": [
                {"id": "song", "prompt": "What is your favorite Christmas song?"},
                {"id": "movie", "prompt": "What is your favorite Christmas movie?"},
                {"id": "food", "prompt": "What is your favorite Christmas food?"},
                {"id": "gift", "prompt": "What is the best gift you ever got for Christmas?"},
            ],
        },
        "blocks": blocks,
        "games": games,
        "interludes": INTERLUDES,
        "finale": finale,
        "shoppingList": shopping_list(shop, users),
        "assumptions": ASSUMPTIONS,
    }
    return catalog


def main():
    catalog = build()
    dest = Path(__file__).resolve().parent / "reindeer-games.json"
    dest.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {dest} games={catalog['meta']['gameCount']} grand={catalog['shoppingList']['grandTotalUsd']['value']}")


if __name__ == "__main__":
    main()

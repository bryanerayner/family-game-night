"""Load the quantified catalog and check its internal totals.

The JSON file is the contract the GUI should read. This module does not
build a screen.
"""

from __future__ import annotations

import json
from pathlib import Path

CATALOG_FILENAME = "reindeer-games.json"
SCHEMA_FILENAME = "reindeer-games.schema.json"


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def catalog_path() -> Path:
    return repo_root() / "data" / CATALOG_FILENAME


def schema_path() -> Path:
    return repo_root() / "data" / SCHEMA_FILENAME


def load_catalog(path: str | Path | None = None) -> dict:
    """Return the catalog dict. `path` overrides data/reindeer-games.json."""
    source = Path(path) if path is not None else catalog_path()
    with source.open(encoding="utf-8") as handle:
        return json.load(handle)


def _cents(measure: dict) -> int:
    return int(round(measure["value"] * 100))


def check_catalog(catalog: dict) -> list[str]:
    """Return human-readable problems. An empty list means the totals agree."""
    problems: list[str] = []
    if catalog.get("meta", {}).get("hasClockSchedule") is not False:
        problems.append("meta.hasClockSchedule must be false")
    if "schedule" in catalog:
        problems.append("catalog must not contain a clock schedule")

    games = catalog.get("games", [])
    ids = [game["id"] for game in games]
    if len(ids) != len(set(ids)):
        problems.append("duplicate game id")
    approved = [game for game in games if game["status"] == "approved"]
    held = [game for game in games if game["status"] == "on_hold"]
    orders = [game["catalogOrder"] for game in approved]
    if orders != list(range(1, len(approved) + 1)):
        problems.append("approved catalogOrder is not 1..n in list order")
    counts = catalog.get("meta", {}).get("gameCount", {})
    if counts.get("approved") != len(approved) or counts.get("onHold") != len(held):
        problems.append("meta.gameCount does not match the games array")

    block_ids = []
    for block in catalog.get("blocks", []):
        block_ids.append(block["id"])
        for game_id in block["gameIds"]:
            match = next((game for game in games if game["id"] == game_id), None)
            if match is None:
                problems.append(f"{block['id']} names missing game {game_id}")
            elif match.get("blockId") != block["id"]:
                problems.append(f"{game_id} blockId does not match {block['id']}")
            elif match.get("status") != "approved":
                problems.append(f"{game_id} is listed in a block but is not approved")
    if block_ids != [block["id"] for block in sorted(catalog.get("blocks", []), key=lambda item: item["order"])]:
        problems.append("blocks are not stored in order")

    interlude_ids = {item["id"] for item in catalog.get("interludes", [])}
    for block in catalog.get("blocks", []):
        after = block.get("interludeAfter")
        if after is not None and after not in interlude_ids:
            problems.append(f"{block['id']} interludeAfter {after} is missing")

    shopping = catalog.get("shoppingList", {})
    items = shopping.get("items", [])
    line_sum = sum(_cents(item["lineCostUsd"]) for item in items)
    if line_sum != _cents(shopping.get("grandTotalUsd", {"value": -1})):
        problems.append("grandTotalUsd does not equal the sum of line costs")
    buckets = (
        _cents(shopping.get("propCostUsd", {"value": 0}))
        + _cents(shopping.get("finaleCostUsd", {"value": 0}))
        + _cents(shopping.get("hospitalityCostUsd", {"value": 0}))
    )
    if buckets != line_sum:
        problems.append("prop + finale + hospitality does not equal grandTotalUsd")
    for item in items:
        expect = int(round(item["unitCostUsd"]["value"] * item["total"]["value"] * 100))
        if abs(expect - _cents(item["lineCostUsd"])) > 1:
            problems.append(f"{item['id']} line cost does not match unit times total")

    def walk(node, trail):
        if isinstance(node, dict):
            if "min" in node and "max" in node and "unit" in node and "confidence" in node:
                if node["min"] > node["max"]:
                    problems.append(f"span min > max at {trail}")
                if node["confidence"] not in ("source", "estimated"):
                    problems.append(f"bad confidence at {trail}")
            if "value" in node and "unit" in node:
                if node["confidence"] not in ("source", "estimated"):
                    problems.append(f"bad confidence at {trail}")
            for key, value in node.items():
                walk(value, f"{trail}.{key}")
        elif isinstance(node, list):
            for index, value in enumerate(node):
                walk(value, f"{trail}[{index}]")

    walk(catalog, "catalog")
    return problems

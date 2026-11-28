"""API tests for the catalog and the planner. No GUI."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

import jsonschema

from core.planner import (
    check_catalog,
    game_duration_s,
    list_games,
    load_catalog,
    plan_order,
    plan_to_json,
    schema_path,
)


class CatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()

    def test_schema(self):
        schema = json.loads(Path(schema_path()).read_text(encoding="utf-8"))
        jsonschema.Draft202012Validator(schema).validate(self.catalog)

    def test_internal_checks(self):
        self.assertEqual(check_catalog(self.catalog), [])

    def test_counts_and_order(self):
        approved = [game for game in self.catalog["games"] if game["status"] == "approved"]
        held = [game for game in self.catalog["games"] if game["status"] == "on_hold"]
        self.assertEqual(len(approved), 20)
        self.assertEqual([game["id"] for game in held], ["pizza-stack"])
        self.assertEqual(approved[0]["id"], "candy-cane-grab")
        self.assertTrue(approved[0]["lockedIn"])
        self.assertIsNone(approved[0]["userRating"]["stars"])
        self.assertEqual(held[0]["holdNote"][:5], "Rules")

    def test_measures_have_units(self):
        def walk(node):
            if isinstance(node, dict) and "value" in node and "unit" in node:
                self.assertIn(node["confidence"], ("source", "estimated"))
                self.assertIsInstance(node["value"], (int, float))
                self.assertNotIsInstance(node["value"], bool)
            elif isinstance(node, dict) and "min" in node and "unit" in node:
                self.assertLessEqual(node["min"], node["max"])
            if isinstance(node, dict):
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)

        walk(self.catalog)

    def test_no_clock_schedule(self):
        self.assertNotIn("schedule", self.catalog)
        self.assertFalse(self.catalog["meta"]["hasClockSchedule"])


class PlannerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()

    def test_default_plan_fits_and_starts_locked(self):
        plan = plan_order(self.catalog)
        self.assertLessEqual(plan["totals"]["durationS"], plan["budgetS"])
        games = [row for row in plan["order"] if row["kind"] == "game"]
        self.assertEqual(games[0]["id"], "candy-cane-grab")
        self.assertNotIn("pizza-stack", plan["droppedGameIds"])
        self.assertTrue(all(row["id"] != "pizza-stack" for row in plan["order"]))
        self.assertTrue(plan["constraints"]["lockedGamesIncluded"])
        self.assertTrue(plan["constraints"]["blocksKeptTogether"])
        self.assertTrue(plan["constraints"]["onHoldExcluded"])
        self.assertTrue(plan["constraints"]["withinBudget"])
        self.assertTrue(plan["constraints"]["messWithinCap"])
        self.assertTrue(plan["finale"]["outsideGameHourBudget"])
        self.assertEqual(plan["finale"]["teamPointsLump"], 20)

    def test_json_is_stable(self):
        first = plan_to_json(plan_order(self.catalog, budget_s=3600, pace="midpoint"))
        second = plan_to_json(plan_order(self.catalog, budget_s=3600, pace="midpoint"))
        self.assertEqual(first, second)
        parsed = json.loads(first)
        self.assertEqual(list(parsed.keys()), [
            "budgetS", "pace", "order", "finale", "droppedGameIds", "totals", "constraints",
        ])

    def test_tiny_budget_keeps_only_the_locked_game_or_reports_over(self):
        plan = plan_order(self.catalog, budget_s=1, pace="max")
        games = [row for row in plan["order"] if row["kind"] == "game"]
        self.assertEqual([row["id"] for row in games], ["candy-cane-grab"])
        self.assertFalse(plan["constraints"]["withinBudget"])
        self.assertTrue(plan["constraints"]["lockedGamesIncluded"])

    def test_list_games_covers_catalog(self):
        rows = list_games(self.catalog)
        self.assertEqual(len(rows), len(self.catalog["games"]))
        self.assertEqual(rows[0]["durationS"], game_duration_s(self.catalog["games"][0]))

    def test_blocks_do_not_reorder(self):
        plan = plan_order(self.catalog, budget_s=5000, pace="midpoint")
        orders = [row["blockOrder"] for row in plan["order"] if row["kind"] == "game"]
        self.assertEqual(orders, sorted(orders))
        self.assertTrue(plan["constraints"]["blocksKeptTogether"])


if __name__ == "__main__":
    unittest.main()

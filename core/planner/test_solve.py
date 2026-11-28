"""Solver tests. Deterministic, no network."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from core.planner import default_constraints, load_catalog, solve_show
from core.planner.__main__ import main
from core.planner.solve import build_schedule, score_schedule


def _this_year(catalog):
    constraints = default_constraints(catalog)
    constraints["totalTimeS"] = 3600
    constraints["minRating"] = 4
    constraints["playersMin"] = 5
    constraints["playersMax"] = 8
    constraints["label"] = "2026 Christmas family fun night"
    return constraints


class SolverTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()
        cls.plan = solve_show(cls.catalog, _this_year(cls.catalog))

    def test_is_deterministic(self):
        again = solve_show(self.catalog, _this_year(self.catalog))
        self.assertEqual(again["score"], self.plan["score"])
        self.assertEqual(again["totals"]["gameIds"], self.plan["totals"]["gameIds"])

    def test_opens_with_candy_cane_and_ends_with_finale(self):
        games = [row for row in self.plan["runOfShow"] if row["kind"] == "game"]
        self.assertEqual(games[0]["id"], "candy-cane-grab")
        self.assertEqual(self.plan["runOfShow"][-1]["kind"], "finale")
        self.assertEqual(self.plan["runOfShow"][-1]["id"], "pass-the-present")
        self.assertNotIn("pizza-stack", self.plan["totals"]["gameIds"])

    def test_game_budget_and_setup_coverage(self):
        self.assertLessEqual(self.plan["totals"]["gamesDurationS"], 3600)
        self.assertGreater(self.plan["totals"]["finaleDurationS"], 0)
        for row in self.plan["runOfShow"]:
            if row["kind"] in ("setup", "interlude"):
                self.assertGreaterEqual(row["durationS"], row["coversSetupS"])

    def test_prop_groups_stay_together(self):
        props = [row["propGroup"] for row in self.plan["runOfShow"] if row["kind"] == "game"]
        seen = set()
        previous = None
        for prop in props:
            if prop != previous:
                self.assertNotIn(prop, seen)
                seen.add(prop)
            previous = prop

    def test_interlude_between_prop_groups(self):
        rows = self.plan["runOfShow"]
        previous_prop = None
        for index, row in enumerate(rows):
            if row["kind"] != "game":
                continue
            if previous_prop is not None and row["propGroup"] != previous_prop:
                self.assertEqual(rows[index - 1]["kind"], "interlude")
            previous_prop = row["propGroup"]

    def test_min_rating_drops_fours(self):
        constraints = _this_year(self.catalog)
        constraints["minRating"] = 5
        plan = solve_show(self.catalog, constraints)
        by_id = {game["id"]: game for game in self.catalog["games"]}
        for game_id in plan["totals"]["gameIds"]:
            game = by_id[game_id]
            stars = game["userRating"]["stars"]
            if stars is not None:
                self.assertGreaterEqual(stars["value"], 5)

    def test_score_penalizes_a_bad_order(self):
        constraints = _this_year(self.catalog)
        games = [game for game in self.catalog["games"] if game["id"] != "candy-cane-grab" and game["status"] == "approved"][:4]
        schedule = build_schedule(games, self.catalog, constraints)
        scored = score_schedule(schedule, games, constraints)
        self.assertLess(scored["total"], self.plan["score"])
        self.assertLess(scored["parts"]["lockFirst"], 0)

    def test_cli_writes_markdown_and_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            stem = str(Path(tmp) / "show")
            code = main(["plan", "--minutes", "60", "--min-rating", "4", "--out", stem])
            self.assertEqual(code, 0)
            markdown = Path(stem + ".md").read_text(encoding="utf-8")
            payload = json.loads(Path(stem + ".json").read_text(encoding="utf-8"))
        self.assertIn("Candy Cane Grab", markdown)
        self.assertIn("Pass the Present", markdown)
        self.assertIn("Pull list", markdown)
        self.assertEqual(payload["totals"]["gameIds"][0], "candy-cane-grab")
        self.assertEqual(payload["runOfShow"][-1]["id"], "pass-the-present")


if __name__ == "__main__":
    unittest.main()

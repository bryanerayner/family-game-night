"""Tests for the local planner bridge. Run: python3 host/test_serve.py"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from core.planner import default_constraints, load_catalog, solve_show  # noqa: E402


def load_serve():
    import importlib.util

    spec = importlib.util.spec_from_file_location("host_serve", ROOT / "host" / "serve.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


SERVE = load_serve()
plan_from_payload = SERVE.plan_from_payload
resolve_under_root = SERVE.resolve_under_root


class ServeTests(unittest.TestCase):
    def test_files_stay_inside_the_repo(self):
        page = resolve_under_root("/host/index.html")
        self.assertTrue(page.is_file())
        self.assertEqual(resolve_under_root("/"), (ROOT / "host" / "index.html").resolve())
        self.assertIsNone(resolve_under_root("/../etc/passwd"))
        self.assertIsNone(resolve_under_root("/.git/config"))

    def test_plan_matches_the_library(self):
        catalog = load_catalog()
        constraints = default_constraints(catalog)
        constraints["minRating"] = 4
        plan = plan_from_payload({"constraints": constraints})
        self.assertEqual(plan, solve_show(catalog, constraints))
        self.assertEqual(plan["totals"]["gameIds"][0], "candy-cane-grab")
        self.assertIn("runOfShow", plan)
        self.assertIn("pullList", plan)

    def test_checked_games_are_the_only_pool(self):
        catalog = load_catalog()
        constraints = default_constraints(catalog)
        constraints["minRating"] = 0
        constraints["excludedIds"] = [
            game["id"] for game in catalog["games"]
            if game["status"] == "approved" and game["id"] != "candy-cane-grab"
        ]
        constraints["lockedIds"] = ["candy-cane-grab"]
        constraints["lockFirstId"] = "candy-cane-grab"
        plan = plan_from_payload({"constraints": constraints})
        self.assertEqual(plan["totals"]["gameIds"], ["candy-cane-grab"])

    def test_bad_pace(self):
        constraints = default_constraints(load_catalog())
        constraints["pace"] = "fast"
        with self.assertRaises(ValueError):
            plan_from_payload({"constraints": constraints})


if __name__ == "__main__":
    unittest.main()

"""CLI: python -m core.planner [--budget-s N] [--pace midpoint|max] [--json]

Text output is for a human. --json is the stable payload the GUI should use.
"""

from __future__ import annotations

import argparse
import sys

from core.planner.catalog import load_catalog
from core.planner.order import PACES, format_plan, plan_order, plan_to_json


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m core.planner")
    parser.add_argument("--budget-s", type=int, default=None, help="Time budget in seconds. Default is the catalog's 3600.")
    parser.add_argument("--pace", choices=PACES, default=None, help="midpoint or max. Default is the catalog pace.")
    parser.add_argument("--catalog", default=None, help="Path to reindeer-games.json.")
    parser.add_argument("--json", action="store_true", help="Print the stable plan JSON.")
    args = parser.parse_args(argv)
    catalog = load_catalog(args.catalog)
    plan = plan_order(catalog, budget_s=args.budget_s, pace=args.pace)
    sys.stdout.write(plan_to_json(plan) if args.json else format_plan(plan))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""CLI for the catalog planner.

    python -m core.planner                         # greedy prefix, text or --json
    python -m core.planner plan --out plans/2026-christmas
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from core.planner.catalog import load_catalog
from core.planner.order import PACES, format_plan, plan_order, plan_to_json
from core.planner.solve import default_constraints, render_json, render_markdown, solve_show


def _plan_main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="python -m core.planner plan")
    parser.add_argument("--catalog", default=None)
    parser.add_argument("--minutes", type=float, default=60, help="Game-and-interlude budget. The finale is extra.")
    parser.add_argument("--pace", choices=PACES, default=None)
    parser.add_argument("--players-min", type=int, default=None)
    parser.add_argument("--players-max", type=int, default=None)
    parser.add_argument("--min-rating", type=int, default=4)
    parser.add_argument("--lock", action="append", default=None, help="Game id that must be included. Repeatable.")
    parser.add_argument("--lock-first", default=None, help="Game id that must open the show. Default: first locked id.")
    parser.add_argument("--exclude", action="append", default=None)
    parser.add_argument("--exclude-status", action="append", default=None)
    parser.add_argument("--finale", default=None, help="Finale id. Default: the catalog finale.")
    parser.add_argument("--no-finale", action="store_true")
    parser.add_argument("--label", default="2026 Christmas family fun night")
    parser.add_argument("--out", default=None, help="Path stem. Writes STEM.md and STEM.json.")
    parser.add_argument("--json", action="store_true", help="Also print JSON to stdout.")
    args = parser.parse_args(argv)
    catalog = load_catalog(args.catalog)
    constraints = default_constraints(catalog)
    constraints["totalTimeS"] = int(round(args.minutes * 60))
    constraints["minRating"] = args.min_rating
    constraints["label"] = args.label
    if args.pace:
        constraints["pace"] = args.pace
    if args.players_min is not None:
        constraints["playersMin"] = args.players_min
    if args.players_max is not None:
        constraints["playersMax"] = args.players_max
    if args.lock:
        constraints["lockedIds"] = list(args.lock)
    if args.lock_first:
        constraints["lockFirstId"] = args.lock_first
    elif constraints["lockedIds"]:
        constraints["lockFirstId"] = constraints["lockedIds"][0]
    if args.exclude:
        constraints["excludedIds"] = list(args.exclude)
    if args.exclude_status:
        constraints["excludeStatuses"] = list(args.exclude_status)
    if args.no_finale:
        constraints["finaleId"] = None
    elif args.finale:
        constraints["finaleId"] = args.finale
    plan = solve_show(catalog, constraints)
    if args.out:
        stem = Path(args.out)
        stem.parent.mkdir(parents=True, exist_ok=True)
        stem.with_suffix(".md").write_text(render_markdown(plan), encoding="utf-8")
        stem.with_suffix(".json").write_text(render_json(plan), encoding="utf-8")
        print(f"wrote {stem.with_suffix('.md')} and {stem.with_suffix('.json')}", file=sys.stderr)
    if args.json or not args.out:
        sys.stdout.write(render_json(plan) if args.json else render_markdown(plan))
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] == "plan":
        return _plan_main(argv[1:])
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

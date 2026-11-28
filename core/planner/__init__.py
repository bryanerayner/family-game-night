"""Planning library for the Reindeer Games catalog.

Import from here. The GUI should call these functions and read the JSON
they return. Nothing in this package draws a screen.

    from core.planner import load_catalog, plan_order, plan_to_json

    catalog = load_catalog()
    plan = plan_order(catalog, budget_s=3600, pace="midpoint")
    text = plan_to_json(plan)
"""

from core.planner.catalog import (
    catalog_path,
    check_catalog,
    load_catalog,
    schema_path,
)
from core.planner.order import (
    format_plan,
    game_duration_s,
    list_games,
    pick_span,
    plan_order,
    plan_to_json,
)
from core.planner.solve import (
    default_constraints,
    render_json,
    render_markdown,
    score_schedule,
    solve_show,
    stars_of,
)

__all__ = [
    "catalog_path",
    "check_catalog",
    "default_constraints",
    "format_plan",
    "game_duration_s",
    "list_games",
    "load_catalog",
    "pick_span",
    "plan_order",
    "plan_to_json",
    "render_json",
    "render_markdown",
    "schema_path",
    "score_schedule",
    "solve_show",
    "stars_of",
]

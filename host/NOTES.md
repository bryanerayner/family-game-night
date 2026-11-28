# Host app notes for the catalog and planner

Checked before this app was added: the only open pull request was #1 (`cursor/approved-games-data-d6df`), the quantified catalog and `core.planner`. Branches on the remote were `main`, `claude/sweet-mayer-kidix1`, and that catalog branch. There was no GUI branch and no Sonnet host-app pull request to build on. The older `slides/` deck is the nine-game run of show and is left alone.

This app does not edit `data/` or `core/`.

## What the page calls

`POST /api/plan` in `host/serve.py` loads `data/reindeer-games.json` and calls `solve_show(catalog, constraints)`. The browser sends the constraint dict only. It does not reimplement the search.

Unchecked games become `excludedIds`. Kept games become `lockedIds`. The opener is `lockFirstId`. On-hold games stay in `excludeStatuses` and are not forced into the pool. The host can still append one by hand after the plan comes back.

`solve_show` does not merge a partial constraint dict with `default_constraints`. The page always sends the full set of keys: `totalTimeS`, `pace`, `playersMin`, `playersMax`, `lockedIds`, `lockFirstId`, `excludedIds`, `excludeStatuses`, `minRating`, `finaleId`, `countFinaleInBudget`, and `label`.

A saved `plan_order` JSON file (the `order` / `finale` shape) can still be imported. The live button uses `solve_show` only.

Dragging a row does not call the solver again. It reorders the rows `solve_show` already returned, including setup and interlude rows. Time totals are the sum of those `durationS` values. The finale stays outside the game-hour total.

## Duration display

Rows from the solver keep the `durationS` the library computed (a block is set up once; later setups are covered by an interlude). Adding a game by hand uses `segmentDurationS` in `host/js/catalog.js`, which matches `game_duration_s`: explain + setup + playHeat + reset, with Python round-half-even. If that formula changes in `core/planner/order.py`, update the helper and `host/test/host.test.js`.

Finale team points are applied once, not once per player. The scoreboard does not add `first` and `nonLast` together. The solver’s `score` is shown as a fit score, not as team points.

## Static use

The page can be opened from any static file server. Run planner needs `python3 host/serve.py` because the library is Python. Importing `python3 -m core.planner plan --json` still works; that command uses the solver’s own defaults rather than the checkboxes on screen.

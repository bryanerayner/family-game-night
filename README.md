# Family Game Night: The Reindeer Games

**Live host app:** https://bryanerayner.github.io/family-game-night/ (open it once with wifi; after that it runs offline).

A Christmas family game night at church: Reindeer vs. Snow Leopards.

- **[PLAN.md](PLAN.md)**: the full plan. It covers the run of show, the rules for all 9 games, scoring, roles, the shopping list and checklists.
- **[slides/](slides/)**: the slide deck projected on the night. There's one HTML file per slide in `slides/slides/`, shared styles are in `slides/deck.css`, and slide order is set in `slides/deck.json`. The host script is in each slide's `<aside>` speaker notes.
- **[notes/](notes/)**: the planning voice memo (Nov 28), cleaned up and organized by topic.
- **[docs/OPTIONS.md](docs/OPTIONS.md)**: every built option to choose from: prize plans, score pad, looks, bonus trivia, other shows.
- **[docs/narrative-2026-christmas.md](docs/narrative-2026-christmas.md)**: a fly-on-the-wall screenplay of the 2026 night, in the order from [plans/2026-christmas.md](plans/2026-christmas.md). Placeholder families. The host is Bryan.
- Live deck (present, edit, export to PowerPoint/PDF): https://claude.ai/artifact/Q6T4KHekKryMkgwEU646Xm

## Quantified game catalog

`data/reindeer-games.json` is the approved *99 to Beat* menu (the IN game, every pick rated 4 or 5, and Pizza Stack on hold). `data/reindeer-games.schema.json` is the JSON Schema. There is no clock-time schedule in the file. `PLAN.md` is the earlier nine-game run of show and uses a different point scale (10 / 2 / 20). The catalog is the one to import.

Regenerate the JSON from the Python sources with `python3 data/build_catalog.py`.

### Top-level keys

`meta`, `event`, `planner`, `scoringModel`, `teams`, `nameTags`, `mingle`, `blocks`, `games`, `interludes`, `finale`, `shoppingList`, `assumptions`.

Games are in prop-block order. Blocks 1–6 share materials. `interludes` sit between blocks. `finale` is Pass the Present and is outside the one-hour game budget.

### Numbers

Every quantity is either a measure or a span.

- Measure: `{"value": 6, "unit": "count", "confidence": "source"}`. Optional `sourceMin` and `sourceMax` when `value` is a chosen number inside a published range.
- Span: `{"min": 180, "max": 240, "unit": "s", "confidence": "source"}`.

`confidence` is `source` (taken from the game list, the show breakdown, or PLAN.md) or `estimated` (a planning number). Units are `count`, `in`, `ft`, `sq_ft`, `s`, `usd`, `oz`, `lb`, `percent`, `point`, `rating` (integer 1–5), and `score` (integer 0–5).

On each game, read `people`, `space`, `time`, `target`, `load`, `scoring`, `ageAdjustments`, and `materials`. `time.playHeatS` is the play duration to add. `time.setupS` and `time.resetS` are an estimated split of one published setup/reset figure, and they add back to that figure. Do not also multiply `playPerRoundS` by `rounds` unless you are inspecting the inner attempts.

### Scoring buckets

Each player matches exactly one of `first`, `nonLast`, `middle`, and `last`. Do not add the buckets together.

- Solo: `first` and `nonLast` are 1 team point, `last` is 0.
- Candy Cane Grab: `first` 2, `middle` 1 (the runner-up; `middleApplies` is true), `last` 0.
- Pairs: `first` and `nonLast` are 2 (the first two pairs), `last` is 0. `middleApplies` is false.
- Lines: `first` is 2 per person on the winning line, `middle` is 1 per person on a third line, `last` is 0.
- Two-team games: `first` is 2 per person on the winning team, `last` is 0.
- Family stars: 1 for a player whose team-point bucket is greater than 0. That mapping is estimated.
- Finale: `teamPoints.first` is 20 once for the winning team, not 20 per player. A tie splits it into 10 and 10.

`assumptions` lists every place a number was filled in. Pizza Stack is `status: "on_hold"` and is not in a block.

### Shopping

Add money only from `shoppingList.items`. A material's `lineCostUsd` on a game repeats the shared buy cost. `grandTotalUsd` is `propCostUsd` + `finaleCostUsd` + `hospitalityCostUsd`. Costs are estimated shelf prices. The current grand total is $389.10 for a 6-player heat plus hospitality for a planning headcount of 40.

## Planner library

No UI code. Import it from the repo root (or put the repo root on `PYTHONPATH`).

```python
from core.planner import load_catalog, list_games, plan_order, plan_to_json, check_catalog

catalog = load_catalog()                 # data/reindeer-games.json
problems = check_catalog(catalog)        # [] when totals agree
rows = list_games(catalog, pace="midpoint")
plan = plan_order(catalog, budget_s=3600, pace="midpoint")
payload = plan_to_json(plan)             # stable pretty JSON, keys not sorted
```

CLI, from the repo root:

```bash
python3 -m core.planner
python3 -m core.planner --budget-s 3600 --pace midpoint --json
```

`pace` is `midpoint` or `max`. The default budget is 3600 seconds. The planner keeps whole prop blocks in catalog order, drops games from the end until the budget fits, and never drops Candy Cane Grab. Interludes are inserted only between two selected blocks. Pass the Present is returned on `finale` and is not part of `totals.durationS`.

`plan_order` keys, in this order: `budgetS`, `pace`, `order`, `finale`, `droppedGameIds`, `totals`, `constraints`.

Each `order` row has `kind` of `game` or `interlude`.

- Game: `id`, `christmasName`, `blockId`, `blockOrder`, `catalogOrder`, `propGroup`, `format`, `wholeRoom`, `durationS`, `energy`, `physicalDemand`, `requiresStanding`, `requiresBending`, `mess`, `safety`, `userRating` (null for the IN game).
- Interlude: `id`, `name`, `afterBlockId`, `durationS`, `questionCount`, `songCount`, `teamPointsPerCorrect`.

`finale`: `id`, `name`, `durationS`, `outsideGameHourBudget`, `teamPointsLump`.

`totals`: `durationS`, `gameCount`, `interludeCount`, `blockIds`, `propCostUsd`, `energySequence`, `lowMobilityCount`, `highEnergyRunMax`, `score`. `score` is a planner preference (100 per game, plus star ratings, minus energy and mobility violations, minus seconds over budget). It is not a team score.

`constraints` booleans: `withinBudget`, `lockedGamesIncluded`, `blocksKeptTogether`, `energyCurveOk`, `mobilityMixOk`, `onHoldExcluded`, `messWithinCap`, `targetCountMet`.

A 3600-second midpoint call to `plan_order` keeps the first three blocks (9 games, 3547 seconds). That helper does not search. The solver below does.

Tests: `python3 -m unittest core.planner.test_api core.planner.test_solve`.

Schema tests need `pip install -r requirements.txt` (`jsonschema`). The planner command itself is the Python standard library only. Run it from the repo root with Python 3.11 or newer. No install step is required for the CLI.

## Planning command

`solve_show` searches prop-block orders, drops lower-value games until the time budget fits, and scores every candidate. Games that share a prop block stay together and are set up once. A non-physical interlude is inserted before each later block and stretched so it covers that block's setup. Candy Cane Grab opens when it is locked first. Pass the Present is appended after the game budget, so the hour of games still ends with the finale.

```bash
python3 -m core.planner plan --out plans/2026-christmas
```

That writes `plans/2026-christmas.md` and `plans/2026-christmas.json` for this year: 60 minutes of games, players 5–8, minimum rating 4, on-hold games excluded, Candy Cane Grab first, finale last.

```python
from core.planner import default_constraints, load_catalog, solve_show

catalog = load_catalog()
constraints = default_constraints(catalog)
constraints["totalTimeS"] = 60 * 60
constraints["minRating"] = 4
plan = solve_show(catalog, constraints)
```

Useful flags: `--minutes`, `--players-min`, `--players-max`, `--min-rating`, `--lock`, `--lock-first`, `--exclude`, `--exclude-status`, `--finale`, `--no-finale`, `--pace`, `--catalog`, `--label`, `--out`, `--json`.

An IN game passes any minimum rating. Locked games are kept even when the player window would filter them out. With 8 or fewer prop groups the search is exhaustive over block order, then a deterministic drop-and-repair pass. More groups fall back to catalog order.

The markdown run of show has minutes and a cumulative clock. The JSON has the same rows in `runOfShow`, plus `pullList` (what to buy once, and what to set out per block) and `scoreBreakdown`. `score` is the solver's preference, not team points.

## Host app

`host/` is the laptop app for the night: plan the hour, run it on a projector, and keep score. It reads `data/reindeer-games.json` and calls `core.planner.solve_show`. It does not carry its own game list or its own planner. State (the run of show, names, and scores) stays in the browser on that computer.

From the repo root:

```bash
python3 host/serve.py
```

Open http://127.0.0.1:8787/host/

The page is static HTML, CSS, and JavaScript. No install and no network after that. `serve.py` is a small local file server so the Plan button can call `solve_show`. Any other static server can open the same page (`python3 -m http.server 8787`, then http://127.0.0.1:8787/host/), but Run planner will not be available there. In that case, generate a plan and import the file:

```bash
python3 -m core.planner plan --minutes 60 --json > plan.json
```

Checkboxes, the player window, the rating floor, and who opens the night are honored only through `serve.py`. The command above uses the solver defaults.

On the night, use two windows on the same laptop. The host window is Plan, Live, and Scores. **Open projector** puts the current game, the read-aloud script, and the timer on the sanctuary screen. Answers stay off that screen until you reveal them. Scores and the run of show sync through the browser’s local storage.

Print the host sheet from Plan. It includes the order, the time total, the props for each block, and the scripts.

`host/NOTES.md` records how the page calls the planner and what it does not change in `core/` or `data/`.

Checks: `node --test host/test/host.test.js` and `python3 host/test_serve.py`.

- **[app/](app/)**: the host app (React, static build for GitHub Pages): runs the night from the catalog and keeps score. See [app/README.md](app/README.md).

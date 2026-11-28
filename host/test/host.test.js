import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { constraintsForSolver, defaultConstraints, pickSpan, segmentDurationS, sequenceDurationS } from "../js/catalog.js";
import { moveBy, moveItem, runTotals } from "../js/run.js";
import { parseRosterLines } from "../js/roster.js";
import { awardBucket, awardFinale, placementChoices, undoLast } from "../js/scoring.js";
import { formatClock, pyRound } from "../js/util.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const catalog = JSON.parse(readFileSync(new URL("../../data/reindeer-games.json", import.meta.url), "utf8"));

test("python-style rounding matches the half-even cases in the catalog", () => {
  assert.equal(pyRound(22.5), 22);
  assert.equal(pyRound(7.5), 8);
  assert.equal(pyRound(12.5), 12);
  assert.equal(pyRound(18.5), 18);
  assert.equal(pyRound(4.5), 4);
  assert.equal(pyRound(13.5), 14);
  assert.equal(pyRound(60), 60);
});

test("segment durations match game_duration_s", () => {
  const python = spawnSync("python3", ["-c", `
import json
from core.planner import load_catalog, game_duration_s
catalog = load_catalog()
rows = []
for pace in ("midpoint", "max"):
    for game in catalog["games"]:
        rows.append([pace, game["id"], game_duration_s(game, pace)])
    rows.append([pace, catalog["finale"]["id"], game_duration_s(catalog["finale"], pace)])
print(json.dumps(rows))
`], { cwd: root, encoding: "utf8" });
  assert.equal(python.status, 0, python.stderr);
  const rows = JSON.parse(python.stdout);
  const games = new Map(catalog.games.map((game) => [game.id, game]));
  games.set(catalog.finale.id, catalog.finale);
  for (const [pace, id, expected] of rows) {
    assert.equal(segmentDurationS(games.get(id), pace), expected, `${id} ${pace}`);
  }
});

test("solver constraints exclude unchecked games and keep the opener", () => {
  const ui = defaultConstraints(catalog);
  ui.selectedIds = ["candy-cane-grab", "hook-the-ornaments"];
  ui.lockedIds = ["candy-cane-grab"];
  ui.lockFirstId = "candy-cane-grab";
  ui.includeFinale = true;
  const constraints = constraintsForSolver(catalog, ui);
  assert.equal(constraints.totalTimeS, 3600);
  assert.equal(constraints.lockFirstId, "candy-cane-grab");
  assert.deepEqual(constraints.lockedIds, ["candy-cane-grab"]);
  assert.equal(constraints.excludedIds.includes("candy-cane-grab"), false);
  assert.equal(constraints.excludedIds.includes("hook-the-ornaments"), false);
  assert.equal(constraints.excludedIds.includes("squat-a-duck"), true);
  assert.equal(constraints.finaleId, catalog.finale.id);
  assert.equal(constraints.excludeStatuses.includes("on_hold"), true);
});

test("sequence duration matches the planner total for the games it kept", () => {
  const python = spawnSync("python3", ["-c", `
import json
from core.planner import load_catalog, plan_order
plan = plan_order(load_catalog(), budget_s=5400, pace="max")
ids = [row["id"] for row in plan["order"] if row["kind"] == "game"]
print(json.dumps({"ids": ids, "seconds": plan["totals"]["durationS"], "pace": "max"}))
`], { cwd: root, encoding: "utf8" });
  assert.equal(python.status, 0, python.stderr);
  const result = JSON.parse(python.stdout);
  const games = result.ids.map((id) => catalog.games.find((game) => game.id === id));
  assert.equal(sequenceDurationS(games, catalog, "max"), result.seconds);
});

test("turning the finale off clears finaleId", () => {
  const ui = defaultConstraints(catalog);
  ui.includeFinale = false;
  assert.equal(constraintsForSolver(catalog, ui).finaleId, null);
});

test("drag reorder and time totals", () => {
  const items = [
    { uid: "a", kind: "game", durationS: 100, outsideBudget: false },
    { uid: "b", kind: "interlude", durationS: 40, outsideBudget: false },
    { uid: "c", kind: "finale", durationS: 80, outsideBudget: true },
  ];
  const moved = moveItem(items, "c", "a");
  assert.deepEqual(moved.map((item) => item.uid), ["c", "a", "b"]);
  assert.deepEqual(moveBy(items, "a", 1).map((item) => item.uid), ["b", "a", "c"]);
  assert.deepEqual(runTotals(items), { gameHour: 140, finale: 80, games: 1, interludes: 1 });
});

test("roster lines and finale lump sum", () => {
  const teams = [{ id: "reindeer", name: "Reindeer" }, { id: "snow-leopards", name: "Snow Leopards" }];
  const rows = parseRosterLines("Ava, Nguyen, Reindeer\nbad line\nBen, Garcia, leopards", teams);
  assert.equal(rows[0].teamId, "reindeer");
  assert.equal(rows[1].error.includes("Need name"), true);
  assert.equal(rows[2].teamId, "snow-leopards");

  const scoring = {
    teamPoints: { first: { value: 1 }, nonLast: { value: 1 }, middle: { value: 0 }, last: { value: 0 }, middleApplies: false },
    individualPoints: { first: { value: 1 }, nonLast: { value: 1 }, middle: { value: 0 }, last: { value: 0 } },
    familyPoints: { first: { value: 1 }, nonLast: { value: 1 }, middle: { value: 0 }, last: { value: 0 } },
  };
  assert.equal(placementChoices(scoring).map((choice) => choice.id).join(","), "nonLast,last");
  const people = [{ id: "p1", name: "Ava", teamId: "reindeer", familyId: "fam" }];
  const awarded = awardBucket({
    people,
    bucket: "nonLast",
    scoring,
    teams,
    families: [{ id: "fam", name: "Nguyen" }],
    note: "Hook",
  });
  assert.equal(awarded.length, 3);
  assert.equal(undoLast(awarded).length, 0);
  const finale = awardFinale({
    team: teams[0],
    points: 20,
    people: [{ id: "p1", familyId: "fam", familyName: "Nguyen" }],
    familyPoint: 1,
    note: "Pass the Present",
  });
  assert.deepEqual(finale.map((row) => [row.scope, row.points]), [["team", 20], ["family", 1]]);
});

test("countdown clock rounds upward until it hits zero", () => {
  assert.equal(formatClock(180000), "3:00");
  assert.equal(formatClock(1000), "0:01");
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(-1000), "−0:01");
  assert.equal(pickSpan({ min: 180, max: 240 }, "midpoint"), 210);
});

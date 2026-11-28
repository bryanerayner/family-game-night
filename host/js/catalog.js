/**
 * Read the quantified catalog and prepare the dict core.planner.plan_order expects.
 * Duration math matches core/planner/order.py (pick_span + game_duration_s), including
 * Python's round-half-to-even. The planner still decides the order.
 */

import { pyRound } from "./util.js";

const SEGMENT_KEYS = ["explainS", "setupS", "playHeatS", "resetS"];

export function pickSpan(span, pace) {
  if (!span) return 0;
  if (pace === "max") return pyRound(span.max);
  return pyRound((Number(span.min) + Number(span.max)) / 2);
}

/** explain + setup + one heat + reset. Same keys as game_duration_s. */
export function segmentDurationS(entry, pace) {
  if (!entry?.time) return 0;
  return SEGMENT_KEYS.reduce((sum, key) => sum + pickSpan(entry.time[key], pace), 0);
}

/**
 * Sum game segments, plus an interlude when the block changes.
 * Same structure as core.planner.order._sequence_duration.
 */
export function sequenceDurationS(games, raw, pace) {
  const blocks = new Map((raw.blocks || []).map((block) => [block.id, block]));
  const interludes = new Map((raw.interludes || []).map((item) => [item.id, item]));
  let total = 0;
  let previous = null;
  for (const game of games) {
    const blockId = game.blockId;
    if (previous !== null && blockId !== previous) {
      const after = blocks.get(previous)?.interludeAfter;
      const interlude = after ? interludes.get(after) : null;
      if (interlude) total += pickSpan(interlude.durationS, pace);
    }
    total += segmentDurationS(game, pace);
    previous = blockId;
  }
  return total;
}

export function indexCatalog(raw) {
  const games = raw.games.slice().sort((a, b) => (a.catalogOrder ?? 999) - (b.catalogOrder ?? 999));
  return {
    raw,
    games,
    blocks: raw.blocks.slice().sort((a, b) => a.order - b.order),
    interludes: raw.interludes.slice(),
    finale: raw.finale,
    gamesById: new Map(raw.games.map((game) => [game.id, game])),
    blocksById: new Map(raw.blocks.map((block) => [block.id, block])),
    interludesById: new Map(raw.interludes.map((item) => [item.id, item])),
  };
}

export async function loadCatalog(href = "../data/reindeer-games.json") {
  const url = new URL(href, window.location.href);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load the game catalog (${response.status}).`);
  }
  const raw = await response.json();
  if (!raw?.games || !raw?.blocks || !raw?.planner || !raw?.finale) {
    throw new Error("That file is not the reindeer-games catalog.");
  }
  return indexCatalog(raw);
}

export function defaultConstraints(raw) {
  const planner = raw.planner;
  const heat = raw.event.contestantsPerHeat;
  const locked = planner.lockedGameIds.slice();
  return {
    budgetMin: Math.round(planner.defaultTimeBudgetS.value / 60),
    pace: planner.pace === "max" ? "max" : "midpoint",
    playersMin: heat.min,
    playersMax: heat.max,
    minRating: 4,
    includeFinale: true,
    selectedIds: raw.games.filter((game) => game.status === "approved").map((game) => game.id),
    lockedIds: locked,
    lockFirstId: locked[0] || "",
  };
}

/** The dict solve_show expects. Unchecked games are excluded. The catalog file is not edited. */
export function constraintsForSolver(raw, ui) {
  let playersMin = Number(ui.playersMin);
  let playersMax = Number(ui.playersMax);
  if (playersMin > playersMax) {
    const swap = playersMin;
    playersMin = playersMax;
    playersMax = swap;
  }
  const selected = new Set(ui.selectedIds || []);
  const excludedIds = raw.games
    .filter((game) => game.status === "approved" && !selected.has(game.id))
    .map((game) => game.id);
  const lockedIds = (ui.lockedIds || []).filter((id) => selected.has(id));
  let lockFirstId = ui.lockFirstId || null;
  if (lockFirstId && !lockedIds.includes(lockFirstId)) lockFirstId = lockedIds[0] || null;
  return {
    totalTimeS: Math.round(Number(ui.budgetMin) * 60),
    pace: normalizePace(ui.pace),
    playersMin,
    playersMax,
    lockedIds,
    lockFirstId,
    excludedIds,
    excludeStatuses: ["on_hold"],
    minRating: Number(ui.minRating),
    finaleId: ui.includeFinale === false ? null : raw.finale.id,
    countFinaleInBudget: false,
    label: raw.meta?.title || "The Reindeer Games",
  };
}

export function normalizePace(pace) {
  return pace === "max" ? "max" : "midpoint";
}

export function propsForGames(games) {
  const byId = new Map();
  for (const game of games) {
    for (const material of game.materials || []) {
      const previous = byId.get(material.id);
      const total = Number(material.total?.value ?? 0);
      const previousTotal = Number(previous?.total?.value ?? -1);
      if (!previous || total > previousTotal) byId.set(material.id, material);
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function teamsFromCatalog(raw) {
  const named = {
    red: "#B8323A",
    blue: "#2C6496",
    green: "#1F7A4D",
    gold: "#C8962E",
    white: "#F4EFE4",
    orange: "#D4652F",
    purple: "#6A4C93",
  };
  return raw.teams.map((team, index) => ({
    id: team.id,
    name: team.name,
    color: named[String(team.nameTagColor).toLowerCase()] || ["#B8323A", "#2C6496", "#1F7A4D", "#C8962E"][index % 4],
  }));
}

export function measureValue(measure) {
  const n = Number(measure?.value);
  return Number.isFinite(n) ? n : 0;
}

/** Turn a plan_order payload into the host's ordered list. Does not choose games. */

import { pickSpan, segmentDurationS } from "./catalog.js";
import { freshTimer, uid } from "./util.js";

export function itemFromGame(game, pace) {
  return {
    uid: uid(),
    kind: "game",
    refId: game.id,
    title: game.christmasName,
    durationS: segmentDurationS(game, pace),
    playS: pickSpan(game.time.playHeatS, pace),
    explainS: pickSpan(game.time.explainS, pace),
    blockId: game.blockId,
    format: game.format,
    outsideBudget: false,
  };
}

export function itemFromInterlude(interlude, pace) {
  const durationS = pickSpan(interlude.durationS, pace);
  return {
    uid: uid(),
    kind: "interlude",
    refId: interlude.id,
    title: interlude.name,
    durationS,
    playS: durationS,
    explainS: 0,
    blockId: null,
    afterBlockId: interlude.afterBlockId,
    outsideBudget: false,
  };
}

export function itemFromFinale(finale, pace, row) {
  return {
    uid: uid(),
    kind: "finale",
    refId: finale.id,
    title: row?.name || finale.name,
    durationS: row?.durationS ?? segmentDurationS(finale, pace),
    playS: pickSpan(finale.time.playHeatS, pace),
    explainS: pickSpan(finale.time.explainS, pace),
    blockId: null,
    outsideBudget: true,
  };
}

export function itemsFromPlan(plan, raw, pace) {
  const games = new Map(raw.games.map((game) => [game.id, game]));
  const interludes = new Map(raw.interludes.map((item) => [item.id, item]));
  const items = [];
  for (const row of plan.order || []) {
    if (row.kind === "interlude") {
      const source = interludes.get(row.id);
      items.push(source ? itemFromInterlude(source, pace) : {
        uid: uid(),
        kind: "interlude",
        refId: row.id,
        title: row.name || row.id,
        durationS: row.durationS,
        playS: row.durationS,
        explainS: 0,
        outsideBudget: false,
      });
      continue;
    }
    const source = games.get(row.id);
    if (source) {
      const item = itemFromGame(source, pace);
      item.durationS = row.durationS;
      items.push(item);
    } else {
      items.push({
        uid: uid(),
        kind: "game",
        refId: row.id,
        title: row.christmasName || row.id,
        durationS: row.durationS,
        playS: row.durationS,
        explainS: 0,
        blockId: row.blockId || null,
        format: row.format || "",
        outsideBudget: false,
      });
    }
  }
  if (plan.finale && raw.finale) {
    items.push(itemFromFinale(raw.finale, pace, plan.finale));
  }
  return items;
}

export function runFromPlan(plan, raw) {
  const pace = plan.pace === "max" ? "max" : "midpoint";
  const items = itemsFromPlan(plan, raw, pace);
  return {
    ready: true,
    pace,
    budgetS: plan.budgetS,
    plannerDurationS: plan.totals?.durationS ?? 0,
    items,
    droppedIds: plan.droppedGameIds || [],
    constraints: plan.constraints || null,
    totals: plan.totals || null,
    score: null,
    scoreBreakdown: null,
    pullList: null,
    handEdited: false,
    label: "",
  };
}

export function runTotals(items) {
  let gameHour = 0;
  let finale = 0;
  let games = 0;
  let interludes = 0;
  for (const item of items) {
    if (item.kind === "finale" || item.outsideBudget) finale += item.durationS;
    else gameHour += item.durationS;
    if (item.kind === "game") games += 1;
    if (item.kind === "interlude") interludes += 1;
  }
  return { gameHour, finale, games, interludes };
}

export function moveItem(items, fromUid, toUid) {
  const next = items.slice();
  const from = next.findIndex((item) => item.uid === fromUid);
  const to = next.findIndex((item) => item.uid === toUid);
  if (from < 0 || to < 0 || from === to) return items;
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return next;
}

export function moveBy(items, uid, delta) {
  const from = items.findIndex((item) => item.uid === uid);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return items;
  return moveItem(items, uid, items[to].uid);
}

export function removeItem(items, uid) {
  return items.filter((item) => item.uid !== uid);
}

export function isPlanPayload(value) {
  return Boolean(value && Array.isArray(value.order) && value.totals && value.finale);
}

export function isSolvePayload(value) {
  return Boolean(value && Array.isArray(value.runOfShow) && value.totals);
}

export function runFromSolve(plan, raw) {
  const pace = plan.constraints?.pace === "max" ? "max" : "midpoint";
  const setOut = new Map((plan.pullList?.blocks || []).map((block) => [block.blockId, block.setOut || []]));
  const items = (plan.runOfShow || []).map((row) => ({
    uid: uid(),
    kind: row.kind,
    refId: row.id,
    title: row.title || row.id,
    durationS: row.durationS,
    playS: row.durationS,
    explainS: 0,
    blockId: row.blockId || null,
    blockName: row.blockName || "",
    format: row.format || "",
    outsideBudget: row.kind === "finale",
    setOut: row.kind === "setup" ? (setOut.get(row.blockId) || []) : [],
  }));
  const kept = new Set(plan.totals?.gameIds || items.filter((item) => item.kind === "game").map((item) => item.refId));
  const droppedIds = raw.games
    .filter((game) => game.status === "approved" && !kept.has(game.id))
    .map((game) => game.id);
  return {
    ready: true,
    pace,
    budgetS: plan.constraints?.totalTimeS ?? 0,
    plannerDurationS: plan.totals?.gamesDurationS ?? 0,
    items,
    droppedIds,
    constraints: null,
    totals: plan.totals || null,
    score: plan.score ?? null,
    scoreBreakdown: plan.scoreBreakdown || null,
    pullList: plan.pullList || null,
    handEdited: false,
    label: plan.label || "",
  };
}

export function blankTimerFor(items) {
  return freshTimer(items[0]?.playS);
}

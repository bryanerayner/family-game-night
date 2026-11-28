/** Night state in localStorage. The catalog JSON stays a file, not a copy here. */

const KEY = "reindeer-host-v1";

export function blankState() {
  return {
    version: 1,
    seeded: false,
    constraints: {
      budgetMin: 60,
      pace: "midpoint",
      playersMin: 5,
      playersMax: 8,
      minRating: 4,
      includeFinale: true,
      selectedIds: [],
      lockedIds: [],
      lockFirstId: "",
    },
    run: {
      ready: false,
      pace: "midpoint",
      budgetS: 3600,
      plannerDurationS: 0,
      items: [],
      droppedIds: [],
      constraints: null,
      totals: null,
    },
    live: {
      index: 0,
      checks: {},
      promptIndex: 0,
      promptRevealed: false,
      cueNote: "",
      musicOn: false,
      parcels: {},
      stageMode: "run",
      timer: {
        mode: "countdown",
        running: false,
        startedAt: null,
        accumulatedMs: 0,
        durationMs: 180000,
      },
    },
    roster: {
      customized: false,
      teams: [
        { id: "reindeer", name: "Reindeer", color: "#B8323A" },
        { id: "snow-leopards", name: "Snow Leopards", color: "#2C6496" },
      ],
      families: [],
      people: [],
    },
    scores: {
      entries: [],
      heatIds: [],
    },
    ui: {
      error: "",
      busy: false,
    },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.run || !parsed.roster) return blankState();
    return parsed;
  } catch {
    return blankState();
  }
}

let state = load();
const listeners = new Set();

export function getState() {
  return state;
}

function write() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function commit(next) {
  state = next;
  write();
  listeners.forEach((fn) => fn(state));
}

export function update(mutator) {
  const draft = structuredClone(state);
  mutator(draft);
  commit(draft);
}

/** Write without redrawing this window. Other windows still see the storage event. */
export function quiet(mutator) {
  mutator(state);
  write();
}

export function replaceState(next) {
  if (!next || next.version !== 1 || !Array.isArray(next.run?.items)) {
    throw new Error("That backup is not a host-app save.");
  }
  commit(next);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

window.addEventListener("storage", (event) => {
  if (event.key !== KEY || !event.newValue) return;
  try {
    const parsed = JSON.parse(event.newValue);
    if (!parsed || parsed.version !== 1) return;
    state = parsed;
    listeners.forEach((fn) => fn(state));
  } catch {
    /* ignore a torn write */
  }
});

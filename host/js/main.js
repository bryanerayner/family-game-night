import { constraintsForSolver, defaultConstraints, loadCatalog, teamsFromCatalog } from "./catalog.js";
import { familyIdFor, parseRosterLines } from "./roster.js";
import { renderPlan } from "./render-plan.js";
import { renderScores, renderStandings, currentSource } from "./render-score.js";
import { renderSheet } from "./render-sheet.js";
import { renderLive, renderStage } from "./render-show.js";
import { blankTimerFor, isPlanPayload, isSolvePayload, itemFromGame, moveBy, moveItem, removeItem, runFromPlan, runFromSolve } from "./run.js";
import { awardBucket, awardFinale, awardTeam, undoLast } from "./scoring.js";
import { getState, quiet, replaceState, subscribe, update } from "./store.js";
import { clamp, esc, formatClock, freshTimer, timerSnapshot, uid } from "./util.js";

const app = document.querySelector("#app");
let catalog = null;
let catalogError = "";
let plannerOnline = false;
let personFilter = "";
let lastRemaining = null;
let dragUid = null;

function route() {
  const name = (location.hash.replace(/^#\/?/, "") || "plan").split("?")[0];
  return ["plan", "live", "scores", "standings", "stage"].includes(name) ? name : "plan";
}

function draw() {
  const saved = [...document.querySelectorAll("[data-keep-scroll]")].map((node) => [node.dataset.keepScroll, node.scrollTop]);
  const focusField = document.activeElement?.dataset?.field;
  const caret = document.activeElement?.selectionStart;
  const state = getState();
  const name = route();
  document.body.classList.toggle("is-stage", name === "stage");
  document.body.classList.toggle("is-standings", name === "standings");
  let view = "";
  if (name === "live") view = renderLive(state, catalog);
  else if (name === "stage") view = renderStage(state, catalog);
  else if (name === "scores") view = renderScores(state, catalog);
  else if (name === "standings") view = renderStandings(state);
  else view = renderPlan(state, catalog, plannerOnline);
  const shell = name === "stage"
    ? view
    : `${header(name, state)}${catalogError ? `<p class="note bad banner">${esc(catalogError)}</p>` : ""}${name !== "plan" && state.ui.error ? `<p class="note bad banner">${esc(state.ui.error)}</p>` : ""}<main class="screen" data-view="${name}">${view}</main>`;
  app.innerHTML = `${shell}${renderSheet(state, catalog)}`;
  for (const [id, top] of saved) {
    const node = document.querySelector(`[data-keep-scroll="${id}"]`);
    if (node) node.scrollTop = top;
  }
  const filter = document.querySelector("[data-field=person-filter]");
  if (filter) filter.value = personFilter;
  applyPersonFilter();
  if (focusField) {
    const field = document.querySelector(`[data-field="${focusField}"]`);
    if (field) {
      field.focus();
      if (caret != null && field.setSelectionRange) field.setSelectionRange(caret, caret);
    }
  }
}

function header(name, state) {
  const event = catalog?.raw.event;
  const links = [
    ["plan", "Plan"],
    ["live", "Live"],
    ["scores", "Scores"],
    ["standings", "Standings"],
  ];
  return `<header class="app-head">
    <div>
      <p class="kicker">Family Christmas game night</p>
      <h1>${esc(event?.name || "The Reindeer Games")}</h1>
      <p class="host-line">${esc(event ? `${event.setting}. ${event.host}.` : "Host laptop")}</p>
    </div>
    <nav>
      ${links.map(([id, label]) => `<a href="#/${id}" class="${name === id ? "on" : ""}">${label}</a>`).join("")}
      <button type="button" data-action="print">Print</button>
    </nav>
  </header>`;
}

function applyPersonFilter() {
  const needle = personFilter.trim().toLowerCase();
  document.querySelectorAll("[data-person-name]").forEach((node) => {
    node.hidden = Boolean(needle) && !node.dataset.personName.includes(needle);
  });
}

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || el.matches("input, select, textarea")) return;
  const action = el.dataset.action;
  if (action === "plan") {
    runPlan();
    return;
  }
  if (action === "print") {
    window.print();
    return;
  }
  if (action === "open-stage") {
    const url = new URL("index.html#/stage", window.location.href);
    window.open(url.href, "reindeer-stage");
    return;
  }
  if (action === "go-live") {
    location.hash = "#/live";
    return;
  }
  handle(action, el);
});

document.addEventListener("change", (event) => {
  const el = event.target;
  if (el.dataset.file) {
    readFile(el);
    return;
  }
  if (el.dataset.constraint) {
    update((state) => setConstraint(state, el));
    return;
  }
  if (el.dataset.action) handle(el.dataset.action, el);
});

document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.dataset.field === "person-filter") {
    personFilter = el.value;
    applyPersonFilter();
    return;
  }
  if (el.dataset.field === "cue-note") {
    quiet((state) => {
      state.live.cueNote = el.value;
    });
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  submitForm(form.dataset.form, data);
  form.reset();
});

document.addEventListener("dragstart", (event) => {
  const handle = event.target.closest("[draggable=true]");
  if (!handle) return;
  dragUid = handle.dataset.dragUid;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", dragUid);
});

document.addEventListener("dragover", (event) => {
  if (!dragUid || !event.target.closest(".run-row")) return;
  event.preventDefault();
});

document.addEventListener("drop", (event) => {
  const row = event.target.closest(".run-row");
  if (!row || !dragUid) return;
  event.preventDefault();
  const toUid = row.dataset.dragUid;
  const fromUid = dragUid;
  dragUid = null;
  update((state) => {
    state.run.items = moveItem(state.run.items, fromUid, toUid);
    state.run.handEdited = true;
    parkTimer(state);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea, select")) return;
  const name = route();
  if (name !== "live" && name !== "stage") return;
  if (event.key === "s" || event.key === "S") {
    event.preventDefault();
    handle("timer-toggle");
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    handle("go", { dataset: { dir: "1" } });
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    handle("go", { dataset: { dir: "-1" } });
  } else if (event.key === "a" || event.key === "A") {
    handle("reveal");
  }
});

window.addEventListener("hashchange", draw);
subscribe(draw);

function handle(action, el = { dataset: {} }) {
  const id = el.dataset.id;
  const actions = {
    budget: () => update((state) => {
      state.constraints.budgetMin = Number(el.dataset.min);
    }),
    "reset-checks": () => update((state) => {
      state.constraints.selectedIds = catalog.games.filter((game) => game.status === "approved").map((game) => game.id);
    }),
    "toggle-game": () => update((state) => setGame(state, id, el.checked)),
    "toggle-lock": () => update((state) => setLock(state, id, el.checked)),
    "toggle-block": () => update((state) => setBlock(state, id, el.checked)),
    nudge: () => update((state) => {
      state.run.items = moveBy(state.run.items, el.dataset.uid, Number(el.dataset.dir));
      state.run.handEdited = true;
      parkTimer(state);
    }),
    "remove-item": () => {
      if (!confirm("Remove this segment from the run?")) return;
      update((state) => {
        state.run.items = removeItem(state.run.items, el.dataset.uid);
        state.run.handEdited = true;
        clampIndex(state);
        parkTimer(state);
      });
    },
    "add-game": () => update((state) => addGame(state, id)),
    go: () => update((state) => shift(state, Number(el.dataset.dir))),
    "timer-toggle": () => update((state) => toggleTimer(state)),
    "timer-reset": () => update((state) => {
      const play = state.run.items[state.live.index]?.playS;
      state.live.timer = freshTimer(play);
    }),
    "timer-mode": () => update((state) => {
      state.live.timer.mode = state.live.timer.mode === "countup" ? "countdown" : "countup";
    }),
    "timer-load": () => update((state) => {
      state.live.timer = freshTimer(state.run.items[state.live.index]?.playS);
    }),
    music: () => update((state) => {
      state.live.musicOn = !state.live.musicOn;
    }),
    parcel: () => update((state) => {
      state.live.parcels[id] = (state.live.parcels[id] || 0) + 1;
    }),
    reveal: () => update((state) => {
      state.live.promptRevealed = !state.live.promptRevealed;
    }),
    prompt: () => update((state) => movePrompt(state, Number(el.dataset.dir))),
    check: () => update((state) => {
      const bag = { ...(state.live.checks[el.dataset.uid] || {}) };
      bag[el.dataset.step] = el.checked;
      state.live.checks[el.dataset.uid] = bag;
    }),
    "toggle-person": () => update((state) => {
      const ids = new Set(state.scores.heatIds);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      state.scores.heatIds = [...ids];
    }),
    "delete-person": () => update((state) => {
      state.roster.people = state.roster.people.filter((person) => person.id !== id);
      state.scores.heatIds = state.scores.heatIds.filter((personId) => personId !== id);
      state.roster.customized = true;
    }),
    "delete-team": () => update((state) => deleteTeam(state, id)),
    "award-bucket": () => awardPlacement(el.dataset.bucket),
    "award-team": () => giveTeam(id, Number(el.dataset.points)),
    "finale-win": () => giveFinale(id, Number(el.dataset.points)),
    undo: () => update((state) => {
      state.scores.entries = undoLast(state.scores.entries);
    }),
    "stage-mode": () => update((state) => {
      state.live.stageMode = el.dataset.mode === "standings" ? "standings" : "run";
    }),
    "export-state": () => download("reindeer-host-backup.json", getState()),
    fresh: () => freshNight(),
  };
  const fn = actions[action];
  if (fn) fn();
}

function setConstraint(state, el) {
  const key = el.dataset.constraint;
  if (el.type === "checkbox") {
    state.constraints[key] = el.checked;
    return;
  }
  if (el.type === "number") {
    let value = Number(el.value);
    if (!Number.isFinite(value)) return;
    if (key === "budgetMin") value = clamp(value, 5, 240);
    if (key === "minRating") value = clamp(value, 0, 5);
    state.constraints[key] = value;
    return;
  }
  state.constraints[key] = el.value;
}

function setGame(state, id, on) {
  const ids = new Set(state.constraints.selectedIds);
  if (on) ids.add(id);
  else ids.delete(id);
  state.constraints.selectedIds = catalog.games.map((game) => game.id).filter((gameId) => ids.has(gameId));
  if (!on) state.constraints.lockedIds = state.constraints.lockedIds.filter((gameId) => gameId !== id);
}

function setLock(state, id, on) {
  const ids = new Set(state.constraints.lockedIds);
  if (on) {
    ids.add(id);
    if (!state.constraints.selectedIds.includes(id)) state.constraints.selectedIds.push(id);
  } else ids.delete(id);
  state.constraints.lockedIds = [...ids];
}

function setBlock(state, blockId, on) {
  const block = catalog.blocksById.get(blockId);
  if (!block) return;
  const ids = new Set(state.constraints.selectedIds);
  for (const gameId of block.gameIds) {
    if (on) ids.add(gameId);
    else ids.delete(gameId);
  }
  state.constraints.selectedIds = catalog.games.map((game) => game.id).filter((gameId) => ids.has(gameId));
  if (!on) {
    const drop = new Set(block.gameIds);
    state.constraints.lockedIds = state.constraints.lockedIds.filter((gameId) => !drop.has(gameId));
  }
}

function addGame(state, id) {
  const game = catalog.gamesById.get(id);
  if (!game) return;
  const pace = state.run.ready ? state.run.pace : (state.constraints.pace === "max" ? "max" : "midpoint");
  const item = itemFromGame(game, pace);
  if (!state.run.ready) {
    state.run.ready = true;
    state.run.pace = pace;
    state.run.budgetS = Math.round(state.constraints.budgetMin * 60);
    state.run.plannerDurationS = 0;
    state.run.items = [];
    state.run.droppedIds = [];
  }
  if (state.run.items.some((row) => row.refId === id && row.kind === "game")) return;
  const finaleAt = state.run.items.findIndex((row) => row.kind === "finale");
  if (finaleAt === -1) state.run.items.push(item);
  else state.run.items.splice(finaleAt, 0, item);
  state.run.droppedIds = state.run.droppedIds.filter((gameId) => gameId !== id);
  state.run.handEdited = true;
  parkTimer(state);
}

function parkTimer(state) {
  if (state.live.timer.running) return;
  const item = state.run.items[state.live.index];
  state.live.timer = freshTimer(item?.playS);
}

function shift(state, dir) {
  if (!state.run.items.length) return;
  const next = clamp(state.live.index + dir, 0, state.run.items.length - 1);
  state.live.index = next;
  state.live.promptIndex = 0;
  state.live.promptRevealed = false;
  state.live.cueNote = "";
  state.live.musicOn = false;
  state.live.timer = freshTimer(state.run.items[next]?.playS);
}

function movePrompt(state, dir) {
  const item = state.run.items[state.live.index];
  const source = item?.kind === "interlude" ? catalog.interludesById.get(item.refId) : null;
  const count = Math.max(source?.sampleQuestions?.length || 0, source?.songTitles?.length || 0, 1);
  state.live.promptIndex = clamp(state.live.promptIndex + dir, 0, count - 1);
  state.live.promptRevealed = false;
  state.live.cueNote = "";
}

function toggleTimer(state) {
  const timer = state.live.timer;
  if (timer.running) {
    timer.accumulatedMs += Date.now() - timer.startedAt;
    timer.startedAt = null;
    timer.running = false;
  } else {
    timer.startedAt = Date.now();
    timer.running = true;
  }
}

function clampIndex(state) {
  if (state.live.index >= state.run.items.length) {
    state.live.index = Math.max(0, state.run.items.length - 1);
  }
}

function selectedPeople(state) {
  const ids = new Set(state.scores.heatIds);
  return state.roster.people.filter((person) => ids.has(person.id)).map((person) => ({
    ...person,
    familyName: state.roster.families.find((family) => family.id === person.familyId)?.name || "",
  }));
}

function awardPlacement(bucket) {
  const state = getState();
  const ctx = currentSource(state, catalog);
  if (!ctx?.scoring) return;
  const people = selectedPeople(state);
  const rows = awardBucket({
    people,
    bucket,
    scoring: ctx.scoring,
    teams: state.roster.teams,
    families: state.roster.families,
    note: `${ctx.title} · ${bucket}`,
  });
  update((draft) => {
    if (!rows.length) draft.ui.error = "Last place scores 0, so the board stays as it is.";
    else {
      draft.ui.error = "";
      draft.scores.entries.push(...rows);
      draft.scores.heatIds = [];
    }
  });
}

function giveTeam(teamId, points) {
  const state = getState();
  const team = state.roster.teams.find((item) => item.id === teamId);
  if (!team || !points) return;
  const ctx = currentSource(state, catalog);
  const rows = awardTeam(team, points, ctx?.title || "Team points");
  update((draft) => {
    draft.ui.error = "";
    draft.scores.entries.push(...rows);
  });
}

function giveFinale(teamId, points) {
  const state = getState();
  const team = state.roster.teams.find((item) => item.id === teamId);
  const ctx = currentSource(state, catalog);
  if (!team) return;
  const rows = awardFinale({
    team,
    points,
    people: selectedPeople(state),
    familyPoint: ctx?.familyPoint || 0,
    note: "Pass the Present",
  });
  update((draft) => {
    draft.ui.error = "";
    draft.scores.entries.push(...rows);
    draft.scores.heatIds = [];
  });
}

function deleteTeam(state, teamId) {
  if (state.roster.teams.length < 2) {
    state.ui.error = "Keep at least two teams.";
    return;
  }
  const fallback = state.roster.teams.find((team) => team.id !== teamId);
  state.roster.teams = state.roster.teams.filter((team) => team.id !== teamId);
  for (const person of state.roster.people) {
    if (person.teamId === teamId) person.teamId = fallback.id;
  }
  state.roster.customized = true;
  state.ui.error = "";
}

function submitForm(name, data) {
  if (name === "add-team") {
    update((state) => {
      const teamName = String(data.name || "").trim();
      if (!teamName) return;
      state.roster.teams.push({ id: uid(), name: teamName, color: data.color || "#1F7A4D" });
      state.roster.customized = true;
    });
    return;
  }
  if (name === "add-person") {
    update((state) => addPerson(state, data.name, data.family, data.teamId));
    return;
  }
  if (name === "bulk-roster") {
    const rows = parseRosterLines(data.lines, getState().roster.teams);
    update((state) => {
      const errors = [];
      for (const row of rows) {
        if (row.error) errors.push(row.error);
        else addPerson(state, row.name, row.familyName, row.teamId);
      }
      state.ui.error = errors.join(" ");
    });
    return;
  }
  if (name === "custom-score") {
    const [scope, key] = String(data.who || "").split(":");
    const points = Number(data.points);
    if (!scope || !key || !Number.isFinite(points) || points === 0) return;
    update((state) => {
      const label = labelFor(state, scope, key);
      state.scores.entries.push({
        id: uid(),
        groupId: uid(),
        at: Date.now(),
        scope,
        key,
        label,
        points,
        note: "Custom",
      });
      state.ui.error = "";
    });
  }
}

function addPerson(state, name, family, teamId) {
  const personName = String(name || "").trim();
  const familyName = String(family || "").trim();
  if (!personName || !familyName || !teamId) return;
  const made = familyIdFor(state.roster.families, familyName, uid);
  state.roster.families = made.families;
  state.roster.people.push({ id: uid(), name: personName, familyId: made.id, teamId });
  state.roster.customized = true;
  state.ui.error = "";
}

function labelFor(state, scope, key) {
  if (scope === "team") return state.roster.teams.find((team) => team.id === key)?.name || key;
  if (scope === "family") return state.roster.families.find((family) => family.id === key)?.name || key;
  return state.roster.people.find((person) => person.id === key)?.name || key;
}

async function runPlan() {
  if (!catalog) return;
  const current = getState();
  if (!current.constraints.selectedIds.length) {
    update((state) => {
      state.ui.error = "Check at least one game.";
    });
    return;
  }
  if (current.run.ready && !confirm("Replace the current run of show? The live page goes back to the first segment.")) return;
  update((state) => {
    state.ui.busy = true;
    state.ui.error = "";
  });
  try {
    const constraints = constraintsForSolver(catalog.raw, getState().constraints);
    const response = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ constraints }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Planner failed (${response.status}).`);
    if (!isSolvePayload(body)) throw new Error("The planner returned an unexpected shape.");
    update((state) => {
      state.run = runFromSolve(body, catalog.raw);
      state.live.index = 0;
      state.live.promptIndex = 0;
      state.live.promptRevealed = false;
      state.live.cueNote = "";
      state.live.checks = {};
      state.live.musicOn = false;
      state.live.stageMode = "run";
      state.live.timer = freshTimer(state.run.items[0]?.playS);
      state.ui.busy = false;
      state.ui.error = "";
    });
  } catch (error) {
    update((state) => {
      state.ui.busy = false;
      state.ui.error = `${error.message} Start with python3 host/serve.py, or import JSON from: python3 -m core.planner plan --minutes 60 --json`;
    });
  }
}

function freshNight() {
  if (!confirm("Clear the run of show, the names, and the scores on this computer?")) return;
  update((state) => {
    const constraints = state.constraints;
    const teams = state.roster.teams;
    const next = {
      ...blankShape(),
      seeded: true,
      constraints,
      roster: { customized: true, teams, families: [], people: [] },
    };
    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, next);
  });
}

function blankShape() {
  const fresh = {
    version: 1,
    seeded: true,
    constraints: getState().constraints,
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
      timer: freshTimer(180),
    },
    roster: getState().roster,
    scores: { entries: [], heatIds: [] },
    ui: { error: "", busy: false },
  };
  return fresh;
}

async function readFile(input) {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (input.dataset.file === "plan") {
      if (!catalog) throw new Error("Load the catalog before importing a plan.");
      if (isSolvePayload(data)) {
        update((state) => {
          state.run = runFromSolve(data, catalog.raw);
          state.live.index = 0;
          state.live.timer = blankTimerFor(state.run.items);
          state.ui.error = "";
        });
        return;
      }
      if (!isPlanPayload(data)) throw new Error("That file is not a planner result.");
      update((state) => {
        state.run = runFromPlan(data, catalog.raw);
        state.live.index = 0;
        state.live.timer = blankTimerFor(state.run.items);
        state.ui.error = "";
      });
      return;
    }
    replaceState(data);
  } catch (error) {
    update((state) => {
      state.ui.error = error.message;
    });
  }
}

function download(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function beep() {
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 880;
  oscillator.connect(gain);
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.36);
}

function tick() {
  const timer = getState().live.timer;
  const snap = timerSnapshot(timer);
  const node = document.querySelector("[data-timer]");
  if (node) {
    const display = timer.mode === "countup" ? snap.elapsed : snap.remaining;
    const text = formatClock(display);
    if (node.textContent !== text) node.textContent = text;
    node.classList.toggle("over", timer.mode === "countdown" && snap.remaining < 0);
    node.classList.toggle("hit", timer.mode === "countup" && snap.elapsed >= timer.durationMs);
  }
  if (!document.body.classList.contains("is-stage") && timer.mode === "countdown" && timer.running && lastRemaining > 0 && snap.remaining <= 0) {
    beep();
  }
  lastRemaining = snap.remaining;
  requestAnimationFrame(tick);
}

async function boot() {
  try {
    catalog = await loadCatalog();
    if (!getState().seeded) {
      update((state) => {
        state.constraints = defaultConstraints(catalog.raw);
        if (!state.roster.customized) state.roster.teams = teamsFromCatalog(catalog.raw);
        state.seeded = true;
      });
    }
  } catch (error) {
    catalogError = error.message;
  }
  try {
    const response = await fetch("/api/health");
    plannerOnline = response.ok;
  } catch {
    plannerOnline = false;
  }
  draw();
  requestAnimationFrame(tick);
}

boot();

import { formatLabel } from "./labels.js";
import { currentSource, renderAward } from "./render-score.js";
import { sumScope } from "./scoring.js";
import { esc, formatClock, formatMinutes, timerSnapshot } from "./util.js";

export function renderLive(state, catalog) {
  if (!catalog) return `<section class="panel"><h2>Catalog not loaded</h2></section>`;
  if (!state.run.ready || !state.run.items.length) {
    return `<section class="panel"><h2>No run of show yet</h2><p><a href="#/plan">Plan the night</a>, then come back. The scoreboard works from the Scores tab whenever you want it.</p></section>`;
  }
  const item = state.run.items[state.live.index];
  const source = lookup(catalog, item);
  const next = state.run.items[state.live.index + 1] || null;
  const setup = setupTarget(state, catalog);
  const ctx = currentSource(state, catalog);
  return `<div class="live-grid">
    <section class="panel live-main">
      ${progress(state)}
      <p class="kicker">${esc(kicker(item, source, state))}</p>
      <h2 class="live-title">${esc(item.title)}</h2>
      ${metaLine(item, source)}
      ${timerBlock(state, item)}
      <div class="script" data-keep-scroll="script">${scriptBody(item, source)}</div>
      ${rulesBlock(source)}
      ${promptBlock(state, source, item, false)}
      <div class="row-actions">
        <button type="button" data-action="go" data-dir="-1" ${state.live.index === 0 ? "disabled" : ""}>Previous</button>
        <button type="button" class="primary" data-action="go" data-dir="1" ${state.live.index >= state.run.items.length - 1 ? "disabled" : ""}>Next</button>
        <button type="button" data-action="open-stage">Open projector</button>
        <button type="button" data-action="stage-mode" data-mode="${state.live.stageMode === "standings" ? "run" : "standings"}">${state.live.stageMode === "standings" ? "Projector: show the game" : "Projector: standings"}</button>
      </div>
      <p class="meta">Keys: S starts the timer, arrows change segment, A reveals an answer. The projector hides answers until you reveal them.</p>
    </section>
    <aside class="side-stack">
      <section class="panel">${checklist(state, next, setup)}</section>
      <section class="panel">${renderAward(state, catalog, ctx, { showHeat: true, chips: true })}</section>
    </aside>
  </div>`;
}

export function renderStage(state, catalog) {
  if (!catalog || !state.run.ready) {
    return `<section class="stage-screen"><h1>The Reindeer Games</h1><p class="lede">The run of show is not ready yet.</p></section>`;
  }
  if (state.live.stageMode === "standings") {
    return `<section class="stage-screen stage-standings">${stageStandings(state)}<p class="stage-foot"><a href="#/live">Host</a></p></section>`;
  }
  const item = state.run.items[state.live.index];
  if (!item) return `<section class="stage-screen"><h1>That is the night.</h1></section>`;
  const source = lookup(catalog, item);
  const snap = timerSnapshot(state.live.timer);
  const display = state.live.timer.mode === "countup" ? snap.elapsed : snap.remaining;
  const hit = state.live.timer.mode === "countup" && snap.elapsed >= state.live.timer.durationMs;
  const over = state.live.timer.mode === "countdown" && snap.remaining < 0;
  return `<section class="stage-screen">
    <p class="kicker">${esc(kicker(item, source, state))}</p>
    <h1>${esc(item.title)}</h1>
    <p class="timer-xl ${hit ? "hit" : ""} ${over ? "over" : ""}" data-timer role="timer">${esc(formatClock(display))}</p>
    ${state.live.timer.mode === "countup" ? `<p class="target-line">Target ${esc(formatClock(state.live.timer.durationMs))}</p>` : ""}
    ${item.kind === "finale" ? `<p class="music ${state.live.musicOn ? "on" : ""}">${state.live.musicOn ? "Music playing" : "Music stopped"}</p>` : ""}
    ${winLine(source)}
    <div class="stage-script" data-keep-scroll="stage-script">${stageBody(state, source, item)}</div>
    ${scoreStrip(state)}
  </section>`;
}

function stageStandings(state) {
  const totals = sumScope(state.scores.entries, "team");
  const rows = state.roster.teams
    .map((team) => ({ team, points: totals.get(team.id) || 0 }))
    .sort((a, b) => b.points - a.points || a.team.name.localeCompare(b.team.name));
  return `<p class="kicker">Standings</p><ol class="stage-teams">${rows.map((row) => `<li style="--team:${esc(row.team.color)}"><span>${esc(row.team.name)}</span><strong>${row.points}</strong></li>`).join("")}</ol>`;
}

function scriptBody(item, source) {
  if (item.kind === "setup") {
    const lines = (item.setOut || []).map((row) => `${row.name} × ${row.quantity}`);
    return `<p>${esc(lines.join("\n") || "Set this block out before the next game.")}</p>`;
  }
  return `<p>${esc(source?.hostScript || "No script in the catalog for this one.")}</p>`;
}

function stageBody(state, source, item) {
  if (item.kind === "setup") return scriptBody(item, source);
  if (item.kind === "interlude") return promptBlock(state, source, item, true);
  const script = source?.hostScript || "";
  const rules = (source?.rules || []).slice(0, 4);
  return `<p class="script">${esc(script)}</p>${rules.length ? `<ul class="rules">${rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ul>` : ""}`;
}

function lookup(catalog, item) {
  if (!item) return null;
  if (item.kind === "game") return catalog.gamesById.get(item.refId) || null;
  if (item.kind === "interlude") return catalog.interludesById.get(item.refId) || null;
  if (item.kind === "finale") return catalog.finale;
  return null;
}

function kicker(item, source, state) {
  const place = `${state.live.index + 1} of ${state.run.items.length}`;
  if (item.kind === "finale") return `Finale · ${place}`;
  if (item.kind === "setup") return `Setup · ${place}`;
  if (item.kind === "interlude") return `Interlude ${source?.letter || ""} · ${place}`.replace(/\s+/g, " ").trim();
  const format = formatLabel(item.format || source?.format);
  const players = source?.people?.idealPlayers?.value;
  return [place, format, players ? `${players} at a time` : ""].filter(Boolean).join(" · ");
}

function metaLine(item, source) {
  const bits = [];
  if (source?.winCondition) bits.push(source.winCondition);
  if (source?.wholeRoom || item.wholeRoom) bits.push("The whole room can play.");
  if (source?.load?.requiresBending) bits.push("This one bends or squats. A chair is fine.");
  return bits.length ? `<p class="win">${esc(bits.join(" "))}</p>` : "";
}

function winLine(source) {
  return source?.winCondition ? `<p class="win">${esc(source.winCondition)}</p>` : "";
}

function timerBlock(state, item) {
  const timer = state.live.timer;
  const snap = timerSnapshot(timer);
  const display = timer.mode === "countup" ? snap.elapsed : snap.remaining;
  const over = timer.mode === "countdown" && snap.remaining < 0;
  const hit = timer.mode === "countup" && snap.elapsed >= timer.durationMs;
  return `<div class="timer-card">
    <p class="timer-xl ${over ? "over" : ""} ${hit ? "hit" : ""}" data-timer role="timer">${esc(formatClock(display))}</p>
    <p class="meta">${timer.mode === "countup" ? "Counting up to" : "Countdown"} ${esc(formatClock(timer.durationMs))} · play window ${esc(formatMinutes(item.playS || 0))}</p>
    <div class="row-actions">
      <button type="button" class="primary" data-action="timer-toggle">${timer.running ? "Pause" : "Start"}</button>
      <button type="button" data-action="timer-reset">Reset</button>
      <button type="button" data-action="timer-mode">${timer.mode === "countup" ? "Switch to countdown" : "Switch to count-up"}</button>
      <button type="button" data-action="timer-load">Load this play time</button>
      ${item.kind === "finale" ? `<button type="button" data-action="music">${state.live.musicOn ? "Music off" : "Music on"}</button>` : ""}
    </div>
    ${item.kind === "finale" ? parcelRow(state) : ""}
  </div>`;
}

function parcelRow(state) {
  const buttons = state.roster.teams.map((team) => {
    const count = state.live.parcels[team.id] || 0;
    return `<button type="button" data-action="parcel" data-id="${esc(team.id)}">${esc(team.name)} layers: ${count}</button>`;
  }).join("");
  return `<div class="row-actions">${buttons}</div>`;
}

function rulesBlock(source) {
  const rules = source?.rules || [];
  if (!rules.length) return "";
  return `<ol class="rules">${rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ol>`;
}

function promptBlock(state, source, item, stage) {
  if (item.kind !== "interlude" || !source) return "";
  const questions = source.sampleQuestions || [];
  const songs = source.songTitles || [];
  const kind = source.kind;
  if (kind === "karaoke-or-singalong") {
    return `<div class="prompts"><p class="script">${esc(source.hostScript || "")}</p><ol class="songs">${songs.map((song) => `<li>${esc(song)}</li>`).join("")}</ol></div>`;
  }
  if (kind === "name-that-tune" && songs.length) {
    const index = Math.min(state.live.promptIndex, songs.length - 1);
    const title = songs[index];
    const shown = !stage || state.live.promptRevealed;
    return `<div class="prompts">
      <p class="q-count">Song ${index + 1} of ${songs.length}</p>
      <p class="question">${shown ? esc(title) : "Listen…"}</p>
      ${stage ? "" : `<p class="answer">Host list: ${esc(songs.join(" · "))}</p>`}
      ${navPrompts(questions.length || songs.length, state, "song")}
    </div>`;
  }
  if (!questions.length) {
    return `<div class="prompts"><p class="script">${esc(source.hostScript || "")}</p></div>`;
  }
  const index = Math.min(state.live.promptIndex, questions.length - 1);
  const question = questions[index];
  const showAnswer = !stage || state.live.promptRevealed;
  const cue = state.live.cueNote?.trim();
  return `<div class="prompts">
    <p class="q-count">Question ${index + 1} of ${questions.length}</p>
    <p class="question">${esc(question.prompt)}</p>
    ${showAnswer ? `<p class="answer">${esc(cue || question.answer)}</p>` : `<p class="answer waiting">Answer hidden</p>`}
    ${stage ? "" : `<label class="field">Read this instead (the projector shows it when you reveal)<input data-field="cue-note" value="${esc(state.live.cueNote || "")}"></label>`}
    ${navPrompts(questions.length, state, "question")}
  </div>`;
}

function navPrompts(count, state, noun) {
  if (count < 2 && noun === "question") return revealButton(state);
  return `<div class="row-actions">
    <button type="button" data-action="prompt" data-dir="-1">Previous ${noun}</button>
    <button type="button" data-action="prompt" data-dir="1">Next ${noun}</button>
    ${revealButton(state)}
  </div>`;
}

function revealButton(state) {
  return `<button type="button" class="primary" data-action="reveal">${state.live.promptRevealed ? "Hide on projector" : "Reveal on projector"}</button>`;
}

function progress(state) {
  const items = state.run.items;
  const before = items.slice(0, state.live.index).reduce((sum, item) => sum + (item.outsideBudget ? 0 : item.durationS), 0);
  const pct = Math.max(0, Math.min(100, (state.live.index / Math.max(1, items.length - 1)) * 100));
  return `<div class="progress-wrap"><div class="progress" aria-hidden="true"><span style="width:${pct}%"></span></div><p class="meta">About ${esc(formatMinutes(before))} of the game hour is behind you.</p></div>`;
}

function setupTarget(state, catalog) {
  const items = state.run.items;
  for (let i = state.live.index + 1; i < items.length; i += 1) {
    if (items[i].kind === "game" || items[i].kind === "finale") {
      return { item: items[i], source: lookup(catalog, items[i]), soon: i === state.live.index + 1 };
    }
  }
  return null;
}

function checklist(state, next, setup) {
  if (!next) return `<h3>Next up</h3><p>This is the last segment. Awards, then goodnight.</p>`;
  const target = setup?.source;
  const steps = target?.setupSteps || [];
  const checks = state.live.checks[setup?.item.uid] || {};
  const list = steps.map((step, index) => `<li><label><input type="checkbox" data-action="check" data-uid="${esc(setup.item.uid)}" data-step="${index}" ${checks[index] ? "checked" : ""}> ${esc(step)}</label></li>`).join("");
  const heading = next.kind === "interlude"
    ? `Next: ${next.title}. Set up ${setup ? setup.item.title : "the next game"} while it runs.`
    : `Next: ${next.title}`;
  return `<h3>Setup</h3><p>${esc(heading)}</p>${list ? `<ul class="checks">${list}</ul>` : `<p class="meta">No setup steps on this one.</p>`}`;
}

function scoreStrip(state) {
  const totals = sumScope(state.scores.entries, "team");
  const bits = state.roster.teams.map((team) => `<span style="--team:${esc(team.color)}">${esc(team.name)} <strong>${totals.get(team.id) || 0}</strong></span>`).join("");
  return `<div class="score-strip">${bits}<a class="stage-host" href="#/live">Host</a></div>`;
}

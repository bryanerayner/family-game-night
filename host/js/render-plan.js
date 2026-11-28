import { propsForGames, segmentDurationS } from "./catalog.js";
import { flagList, formatLabel } from "./labels.js";
import { runTotals } from "./run.js";
import { esc, formatMinutes, formatQty } from "./util.js";

function field(key, label, value, extra = "") {
  return `<label class="field">${esc(label)}<input type="number" data-constraint="${key}" value="${esc(value)}" ${extra}></label>`;
}

export function renderPlan(state, catalog, plannerOnline) {
  if (!catalog) {
    return `<section class="panel"><h2>Waiting for the game catalog</h2><p>The host app reads <code>data/reindeer-games.json</code>. Start it from the repo with <code>python3 host/serve.py</code>.</p></section>`;
  }
  const { constraints, run } = state;
  const pace = constraints.pace === "max" ? "max" : "midpoint";
  const budgetS = Math.round(Number(constraints.budgetMin) * 60);
  return `<div class="plan-grid">
    <section class="panel">
      <h2>Choose the menu</h2>
      <p class="lede">Check the games that are allowed tonight. The planner searches prop-block order, sets each block up once, covers the next setup with an interlude, and drops games until the time budget fits. A kept game stays in. The opener you pick goes first.</p>
      <div class="constraint-grid">
        ${field("budgetMin", "Game-hour budget (minutes)", constraints.budgetMin, 'min="5" max="240" step="5"')}
        <label class="field">Pace
          <select data-constraint="pace">
            <option value="midpoint" ${pace === "midpoint" ? "selected" : ""}>Midpoint times</option>
            <option value="max" ${pace === "max" ? "selected" : ""}>Long end of each range</option>
          </select>
        </label>
        ${field("playersMin", "Players, at least", constraints.playersMin, 'min="1" max="20"')}
        ${field("playersMax", "Players, at most", constraints.playersMax, 'min="1" max="40"')}
        ${field("minRating", "Minimum rating (IN still plays)", constraints.minRating, 'min="0" max="5"')}
        <label class="field">Open the night with
          <select data-constraint="lockFirstId">
            <option value="" ${constraints.lockFirstId ? "" : "selected"}>No required opener</option>
            ${catalog.games.filter((game) => constraints.lockedIds.includes(game.id)).map((game) => `<option value="${esc(game.id)}" ${constraints.lockFirstId === game.id ? "selected" : ""}>${esc(game.christmasName)}</option>`).join("")}
          </select>
        </label>
      </div>
      <div class="presets">
        <span>Budget presets</span>
        ${[60, 75, 90, 115].map((min) => `<button type="button" data-action="budget" data-min="${min}">${min} min</button>`).join("")}
      </div>
      <label class="checkline"><input type="checkbox" data-constraint="includeFinale" ${constraints.includeFinale ? "checked" : ""}> End with Pass the Present, outside the game hour</label>
      <p class="note">Budget on the form is ${esc(formatMinutes(budgetS))}. The finale is extra. Raise the minutes if you want more than the early blocks.</p>
      ${renderPicker(catalog, constraints, pace)}
      <div class="row-actions">
        <button type="button" class="primary" data-action="plan" ${state.ui.busy ? "disabled" : ""}>${state.ui.busy ? "Planning…" : "Run planner"}</button>
        <button type="button" data-action="reset-checks">Check every approved game</button>
      </div>
      <p class="status-line">${plannerOnline ? "Planner library is connected." : "Run planner needs python3 host/serve.py. A plain static server can still import a plan file."}</p>
      ${state.ui.error ? `<p class="note bad">${esc(state.ui.error)}</p>` : ""}
      <div class="row-actions">
        <label class="file-button">Import planner JSON<input type="file" accept="application/json,.json" data-file="plan" hidden></label>
        <button type="button" data-action="export-state">Download backup</button>
        <button type="button" data-action="fresh">Start a fresh night</button>
        <label class="file-button">Restore backup<input type="file" accept="application/json,.json" data-file="state" hidden></label>
      </div>
    </section>
    <section class="panel run-panel">
      ${renderRun(state, catalog, run)}
    </section>
  </div>`;
}

function renderPicker(catalog, constraints, pace) {
  const selected = new Set(constraints.selectedIds);
  const locked = new Set(constraints.lockedIds);
  const blocks = catalog.blocks.map((block) => {
    const games = block.gameIds.map((id) => catalog.gamesById.get(id)).filter(Boolean);
    const allOn = games.every((game) => selected.has(game.id));
    const interlude = block.interludeAfter ? catalog.interludesById.get(block.interludeAfter) : null;
    const rows = games.map((game) => {
      const minutes = formatMinutes(segmentDurationS(game, pace));
      return `<li class="game-row">
        <label><input type="checkbox" data-action="toggle-game" data-id="${esc(game.id)}" ${selected.has(game.id) ? "checked" : ""}> <strong>${esc(game.christmasName)}</strong></label>
        <label class="lock"><input type="checkbox" data-action="toggle-lock" data-id="${esc(game.id)}" ${locked.has(game.id) ? "checked" : ""}> Keep</label>
        <span class="meta">${esc(formatLabel(game.format))} · ${esc(minutes)} · energy ${esc(game.load.energy.value)}</span>
      </li>`;
    }).join("");
    const cover = interlude
      ? `<p class="interlude-hint">Then ${esc(interlude.name)} · about ${esc(formatMinutes((interlude.durationS.min + interlude.durationS.max) / 2))}, while the next props go out.</p>`
      : "";
    return `<section class="block-pick">
      <header>
        <label><input type="checkbox" data-action="toggle-block" data-id="${esc(block.id)}" ${allOn ? "checked" : ""}> <strong>Block ${esc(block.order)} · ${esc(block.name)}</strong></label>
      </header>
      <ul class="game-list">${rows}</ul>
      ${cover}
    </section>`;
  }).join("");
  const held = catalog.games.filter((game) => game.status === "on_hold");
  const heldHtml = held.map((game) => `<li class="game-row held"><span><strong>${esc(game.christmasName)}</strong> is on hold. The planner will not schedule it.</span><button type="button" data-action="add-game" data-id="${esc(game.id)}">Add by hand</button></li>`).join("");
  return `<div class="picker">${blocks}<section class="block-pick"><header><strong>On hold</strong></header><ul class="game-list">${heldHtml}</ul></section></div>`;
}

function renderRun(state, catalog, run) {
  if (!run.ready) {
    return `<h2>Run of show</h2><p>Nothing planned yet. Check the games, set the budget, and run the planner. You can drag the list after that.</p>`;
  }
  const totals = runTotals(run.items);
  const budget = formatMinutes(run.budgetS);
  const hour = formatMinutes(totals.gameHour);
  const over = totals.gameHour > run.budgetS;
  const drifted = Math.abs(totals.gameHour - run.plannerDurationS) > 1;
  const groups = groupItems(run.items, catalog);
  return `<h2>Run of show</h2>
    <p class="totals ${over ? "over" : ""}"><strong>${totals.games} games</strong> · ${esc(hour)} in the game hour · budget ${esc(budget)} · finale ${esc(formatMinutes(totals.finale))} extra</p>
    ${drifted ? `<p class="note">The planner’s hour was ${esc(formatMinutes(run.plannerDurationS))}. Adding or removing segments changed this list.</p>` : ""}
    ${run.score != null ? `<p class="meta">Planner fit score ${esc(run.score)}. That number is not team points.</p>` : ""}
    ${run.constraints ? `<ul class="flags">${flagList(run.constraints)}</ul>` : ""}
    ${run.totals && run.budgetS && run.totals.gamesDurationS > run.budgetS ? `<p class="note bad">Locked games do not fit in the time budget. The planner kept them anyway.</p>` : ""}
    ${run.handEdited ? `<p class="note">You reordered this list by hand. Run the planner again if you want setups and interludes rebuilt.</p>` : ""}
    <ol class="run-list" data-keep-scroll="run">${groups}</ol>
    ${renderDropped(run, catalog)}
    ${renderProps(run, catalog)}
    <div class="row-actions">
      <button type="button" class="primary" data-action="print">Print host sheet</button>
      <button type="button" data-action="go-live">Open the live show</button>
    </div>`;
}

function groupItems(items, catalog) {
  let html = "";
  let lastKey = "";
  items.forEach((item, index) => {
    const key = sectionKey(item, catalog);
    if (key !== lastKey) {
      html += `<li class="run-head">${esc(sectionTitle(item, catalog))}</li>`;
      lastKey = key;
    }
    html += renderRunRow(item, index, items.length);
  });
  return html;
}

function sectionKey(item, catalog) {
  if (item.kind === "finale") return "finale";
  if (item.kind === "interlude") return `interlude:${item.refId}`;
  return `block:${item.blockId || "none"}`;
}

function sectionTitle(item, catalog) {
  if (item.kind === "finale") return "Finale, outside the game hour";
  if (item.kind === "interlude") return "Interlude";
  const block = item.blockId ? catalog.blocksById.get(item.blockId) : null;
  return block ? `Block ${block.order} · ${block.name}` : "Games";
}

function renderRunRow(item, index, count) {
  return `<li class="run-row" data-drag-uid="${esc(item.uid)}">
    <button type="button" class="grip" draggable="true" data-drag-uid="${esc(item.uid)}" aria-label="Drag ${esc(item.title)}">↕</button>
    <span class="ord">${index + 1}</span>
    <span class="run-title"><strong>${esc(item.title)}</strong><span class="meta">${esc(item.kind)} · ${esc(formatMinutes(item.durationS))}</span></span>
    <span class="nudge">
      <button type="button" data-action="nudge" data-uid="${esc(item.uid)}" data-dir="-1" ${index === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
      <button type="button" data-action="nudge" data-uid="${esc(item.uid)}" data-dir="1" ${index === count - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
      <button type="button" data-action="remove-item" data-uid="${esc(item.uid)}" aria-label="Remove ${esc(item.title)}">✕</button>
    </span>
  </li>`;
}

function renderDropped(run, catalog) {
  if (!run.droppedIds.length) return "";
  const rows = run.droppedIds.map((id) => {
    const game = catalog.gamesById.get(id);
    const name = game ? game.christmasName : id;
    return `<li><span>${esc(name)}</span><button type="button" data-action="add-game" data-id="${esc(id)}">Add</button></li>`;
  }).join("");
  return `<details class="dropped"><summary>${run.droppedIds.length} games dropped to fit the budget</summary><ul class="add-list">${rows}</ul></details>`;
}

function renderProps(run, catalog) {
  if (run.pullList && !run.handEdited) {
    const blocks = (run.pullList.blocks || []).map((block) => {
      const lines = (block.setOut || []).map((item) => `<li>${esc(item.name)} × ${esc(item.quantity)}</li>`).join("");
      return `<section><h3>${esc(block.name)}</h3><ul>${lines || "<li>Nothing extra</li>"}</ul></section>`;
    }).join("");
    const buy = (run.pullList.buy || []).map((item) => `<li>${esc(item.name)} × ${esc(item.quantity)}</li>`).join("");
    return `<div class="props"><h3>Props per block</h3><p class="meta">Set out once for that block. Shared pieces are not repeated.</p>${blocks}${buy ? `<h3>Buy once</h3><ul>${buy}</ul>` : ""}</div>`;
  }
  const seen = new Set();
  const blocks = [];
  for (const item of run.items) {
    if (item.kind !== "game" || !item.blockId || seen.has(item.blockId)) continue;
    seen.add(item.blockId);
    const block = catalog.blocksById.get(item.blockId);
    const games = run.items
      .filter((row) => row.kind === "game" && row.blockId === item.blockId)
      .map((row) => catalog.gamesById.get(row.refId))
      .filter(Boolean);
    const props = propsForGames(games);
    const lines = props.map((material) => `<li>${esc(material.name)} × ${esc(formatQty(material.total) || formatQty(material.perPlayer) || "1")}</li>`).join("");
    blocks.push(`<section><h3>${esc(block ? block.name : item.blockId)}</h3><ul>${lines}</ul></section>`);
  }
  if (!blocks.length) return "";
  return `<div class="props"><h3>Props per block</h3><p class="meta">Counts are for one heat, from the catalog. Shared items are listed once, at the larger count.</p>${blocks.join("")}</div>`;
}

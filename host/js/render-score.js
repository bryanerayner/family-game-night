import { measureValue } from "./catalog.js";
import { placementChoices } from "./scoring.js";
import { sumScope } from "./scoring.js";
import { esc } from "./util.js";

export function renderScores(state, catalog) {
  return `<div class="plan-grid">
    <section class="panel">
      <h2>Who is here</h2>
      <p>Name tags are name, family, and team. Points for a person also land on their family and their named team.</p>
      ${renderTeamEditor(state)}
      ${renderAddPerson(state)}
      ${renderPeople(state)}
    </section>
    <section class="panel">
      <h2>Score</h2>
      ${renderScoringRules(catalog)}
      ${renderAward(state, catalog, currentSource(state, catalog), { showHeat: true })}
      ${renderLog(state)}
      <div class="row-actions">
        <button type="button" class="primary" data-action="stage-mode" data-mode="standings">Put standings on the projector</button>
        <a class="button" href="#/standings">Open a big standings page</a>
      </div>
    </section>
  </div>`;
}

export function renderStandings(state, { embedded = false } = {}) {
  const teams = standingsTeams(state);
  const families = standingsFamilies(state);
  const people = standingsPeople(state);
  return `<section class="${embedded ? "standings embedded" : "standings"}">
    ${embedded ? "" : `<p class="kicker">Standings</p>`}
    <div class="stand-grid">
      ${column("Teams", teams, true)}
      ${column("Families", families, false)}
      ${column("Individuals", people, false)}
    </div>
    ${embedded ? "" : `<p class="back-link"><a href="#/scores">Back to scoring</a></p>`}
  </section>`;
}

function column(title, rows, big) {
  const body = rows.length
    ? rows.map((row, index) => `<li class="${big ? "team-score" : ""}" style="${row.color ? `--team:${row.color}` : ""}">
        <span class="place">${index + 1}</span>
        <span class="who">${esc(row.label)}${row.detail ? `<small>${esc(row.detail)}</small>` : ""}</span>
        <span class="pts">${esc(row.points)}</span>
      </li>`).join("")
    : `<li class="empty">Nothing yet</li>`;
  return `<section><h2>${esc(title)}</h2><ol>${body}</ol></section>`;
}

function standingsTeams(state) {
  const totals = sumScope(state.scores.entries, "team");
  return state.roster.teams
    .map((team) => ({ label: team.name, points: totals.get(team.id) || 0, color: team.color }))
    .sort(byPoints);
}

function standingsFamilies(state) {
  const totals = sumScope(state.scores.entries, "family");
  return state.roster.families
    .map((family) => ({ label: family.name, points: totals.get(family.id) || 0 }))
    .sort(byPoints);
}

function standingsPeople(state) {
  const totals = sumScope(state.scores.entries, "individual");
  const teams = new Map(state.roster.teams.map((team) => [team.id, team.name]));
  const families = new Map(state.roster.families.map((family) => [family.id, family.name]));
  const rows = state.roster.people.map((person) => ({
    label: person.name,
    detail: [families.get(person.familyId), teams.get(person.teamId)].filter(Boolean).join(" · "),
    points: totals.get(person.id) || 0,
  }));
  const known = new Set(state.roster.people.map((person) => person.id));
  for (const [key, points] of totals) {
    if (known.has(key)) continue;
    const sample = state.scores.entries.find((row) => row.scope === "individual" && row.key === key);
    rows.push({ label: sample?.label || key, detail: "Removed from the roster", points });
  }
  return rows.sort(byPoints);
}

function byPoints(a, b) {
  return b.points - a.points || a.label.localeCompare(b.label);
}

function renderTeamEditor(state) {
  const chips = state.roster.teams.map((team) => `<li style="--team:${esc(team.color)}"><span>${esc(team.name)}</span><button type="button" data-action="delete-team" data-id="${esc(team.id)}" aria-label="Remove ${esc(team.name)}">✕</button></li>`).join("");
  return `<form data-form="add-team" class="inline-form">
    <input name="name" required placeholder="New team name" maxlength="40">
    <select name="color">
      <option value="#1F7A4D">Green</option>
      <option value="#C8962E">Gold</option>
      <option value="#6A4C93">Purple</option>
      <option value="#D4652F">Orange</option>
      <option value="#B8323A">Red</option>
      <option value="#2C6496">Blue</option>
    </select>
    <button type="submit">Add team</button>
  </form>
  <ul class="team-chips">${chips}</ul>`;
}

function renderAddPerson(state) {
  const options = state.roster.teams.map((team) => `<option value="${esc(team.id)}">${esc(team.name)}</option>`).join("");
  const families = [...new Set(state.roster.families.map((family) => family.name))].map((name) => `<option value="${esc(name)}">`).join("");
  return `<form data-form="add-person" class="stack-form">
    <div class="constraint-grid">
      <label class="field">Name<input name="name" required maxlength="60"></label>
      <label class="field">Family<input name="family" required maxlength="60" list="families"></label>
      <label class="field">Team<select name="teamId">${options}</select></label>
    </div>
    <datalist id="families">${families}</datalist>
    <button type="submit">Add person</button>
  </form>
  <form data-form="bulk-roster" class="stack-form">
    <label class="field">Or paste several, one per line: Name, Family, Team
      <textarea name="lines" rows="4" placeholder="Ava, Nguyen, Reindeer"></textarea>
    </label>
    <button type="submit">Add the list</button>
  </form>`;
}

function renderPeople(state) {
  if (!state.roster.people.length) return `<p class="meta">No names yet. Team points still work without them.</p>`;
  const teams = new Map(state.roster.teams.map((team) => [team.id, team]));
  const families = new Map(state.roster.families.map((family) => [family.id, family.name]));
  const heat = new Set(state.scores.heatIds);
  const rows = state.roster.people.map((person) => {
    const team = teams.get(person.teamId);
    return `<li class="person ${heat.has(person.id) ? "on" : ""}" data-person-name="${esc(person.name.toLowerCase())} ${esc((families.get(person.familyId) || "").toLowerCase())}">
      <button type="button" class="person-main" data-action="toggle-person" data-id="${esc(person.id)}">
        <span class="dot" style="background:${esc(team?.color || "#999")}"></span>
        <span>${esc(person.name)}</span>
        <small>${esc(families.get(person.familyId) || "")} · ${esc(team?.name || "")}</small>
      </button>
      <button type="button" data-action="delete-person" data-id="${esc(person.id)}">Remove</button>
    </li>`;
  }).join("");
  return `<label class="field">Find someone<input data-field="person-filter" placeholder="Name or family"></label>
    <ul class="people" data-keep-scroll="people">${rows}</ul>
    <p class="meta">Selected names are who just played. Then pick a result.</p>`;
}

export function renderAward(state, catalog, ctx, { showHeat = true, chips = false } = {}) {
  const quick = renderQuickTeams(state, ctx);
  if (!showHeat || !state.roster.people.length) {
    return `${quick}${renderCustom(state)}`;
  }
  const heat = heatPanel(state, ctx, chips);
  return `${heat}<details><summary>Team points without picking names</summary>${quick}${renderCustom(state)}</details>`;
}

function heatPanel(state, ctx, chips) {
  if (!ctx) return `<p class="meta">Plan a game before recording a heat.</p>`;
  if (ctx.kind === "finale") return renderFinale(state, ctx, chips);
  if (ctx.kind === "interlude") return renderInterlude(state, ctx);
  if (!ctx.scoring) return "";
  return renderHeat(state, ctx, chips);
}

function renderHeat(state, ctx, chips) {
  const selected = state.scores.heatIds.length;
  const buttons = placementChoices(ctx.scoring).map((choice) => `<button type="button" class="primary" data-action="award-bucket" data-bucket="${esc(choice.id)}" ${selected ? "" : "disabled"}>${esc(choice.label)} <small>${esc(choice.hint)}</small></button>`).join("");
  return `<div class="award">
    <p><strong>${esc(ctx.title)}</strong>. Select who played, then the result. Last place adds nothing.</p>
    ${chips ? renderMiniPeople(state) : ""}
    <div class="row-actions">${buttons}</div>
    <p class="meta">${selected ? `${selected} selected.` : "Select the players, then a result."}</p>
  </div>`;
}

function renderMiniPeople(state) {
  if (!state.roster.people.length) return "";
  const heat = new Set(state.scores.heatIds);
  const teams = new Map(state.roster.teams.map((team) => [team.id, team]));
  const buttons = state.roster.people.map((person) => {
    const team = teams.get(person.teamId);
    return `<button type="button" class="chip ${heat.has(person.id) ? "on" : ""}" data-action="toggle-person" data-id="${esc(person.id)}" data-person-name="${esc(person.name.toLowerCase())}" style="--team:${esc(team?.color || "#999")}">${esc(person.name)}</button>`;
  }).join("");
  return `<div class="chips">${buttons}</div>`;
}

function renderInterlude(state, ctx) {
  const point = ctx.teamPoint;
  const label = point > 0 ? `+${point} correct` : "+1 chorus (optional)";
  const value = point > 0 ? point : 1;
  const buttons = state.roster.teams.map((team) => `<button type="button" class="team-btn" style="--team:${esc(team.color)}" data-action="award-team" data-id="${esc(team.id)}" data-points="${value}">${esc(team.name)} ${esc(label)}</button>`).join("");
  return `<div class="award"><p><strong>${esc(ctx.title)}</strong>. First correct team.</p><div class="team-btns">${buttons}</div></div>`;
}

function renderFinale(state, ctx, chips) {
  const lump = ctx.lump;
  const split = Math.floor(lump / 2);
  const buttons = state.roster.teams.map((team) => `<span class="finale-team">
      <button type="button" class="team-btn" style="--team:${esc(team.color)}" data-action="finale-win" data-id="${esc(team.id)}" data-points="${lump}">${esc(team.name)} +${lump}</button>
      <button type="button" data-action="finale-win" data-id="${esc(team.id)}" data-points="${split}">Split +${split}</button>
    </span>`).join("");
  return `<div class="award">
    <p><strong>Pass the Present.</strong> Add ${lump} once to the winning team, not once per person. Selected players on that side also get a family star.</p>
    <div class="team-btns">${buttons}</div>
    ${chips ? renderMiniPeople(state) : ""}
  </div>`;
}

function renderQuickTeams(state, ctx) {
  const buttons = state.roster.teams.map((team) => {
    const total = sumScope(state.scores.entries, "team").get(team.id) || 0;
    return `<div class="quick-team" style="--team:${esc(team.color)}">
      <strong>${esc(team.name)}</strong>
      <span class="pts">${total}</span>
      <button type="button" data-action="award-team" data-id="${esc(team.id)}" data-points="1">+1</button>
      <button type="button" data-action="award-team" data-id="${esc(team.id)}" data-points="2">+2</button>
    </div>`;
  }).join("");
  const hint = ctx?.kind === "game" ? "Use this only when you are not recording names." : "Quick team points.";
  return `<div class="quick">${buttons}<p class="meta">${hint}</p></div>`;
}

function renderCustom(state) {
  const teams = state.roster.teams.map((team) => `<option value="team:${esc(team.id)}">${esc(team.name)}</option>`).join("");
  const families = state.roster.families.map((family) => `<option value="family:${esc(family.id)}">${esc(family.name)}</option>`).join("");
  const people = state.roster.people.map((person) => `<option value="individual:${esc(person.id)}">${esc(person.name)}</option>`).join("");
  return `<form data-form="custom-score" class="inline-form">
    <select name="who">${teams}${families}${people}</select>
    <input name="points" type="number" value="1" step="1">
    <button type="submit">Add points</button>
  </form>`;
}

function renderLog(state) {
  const recent = state.scores.entries.slice(-6).reverse();
  if (!recent.length) return "";
  const rows = recent.map((row) => `<li>${esc(row.label)} ${row.points > 0 ? "+" : ""}${esc(row.points)} <small>${esc(row.note || row.scope)}</small></li>`).join("");
  return `<div class="log"><h3>Latest</h3><ul>${rows}</ul><button type="button" data-action="undo">Undo last award</button></div>`;
}

function renderScoringRules(catalog) {
  if (!catalog) return "";
  const model = catalog.raw.scoringModel;
  return `<details><summary>How points work tonight</summary><p>${esc(model.team)}</p><p>${esc(model.family)}</p><p>${esc(model.sitOut)}</p></details>`;
}

export function currentSource(state, catalog) {
  if (!catalog) return null;
  const item = state.run.items[state.live.index];
  if (!item) return null;
  if (item.kind === "interlude") {
    const source = catalog.interludesById.get(item.refId);
    return {
      kind: "interlude",
      title: item.title,
      teamPoint: source ? measureValue(source.teamPointsPerCorrect) : 1,
      refId: item.refId,
    };
  }
  if (item.kind === "finale") {
    const source = catalog.finale;
    return {
      kind: "finale",
      title: item.title,
      lump: measureValue(source.scoring.teamPoints.first) || 20,
      familyPoint: measureValue(source.scoring.familyPoints.first),
      refId: item.refId,
    };
  }
  const source = catalog.gamesById.get(item.refId);
  if (!source) return { kind: "game", title: item.title, scoring: null, refId: item.refId };
  return { kind: "game", title: source.christmasName, scoring: source.scoring, refId: item.refId };
}

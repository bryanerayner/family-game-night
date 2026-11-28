import { propsForGames } from "./catalog.js";
import { flagList, formatLabel, kindLabel } from "./labels.js";
import { runTotals } from "./run.js";
import { esc, formatMinutes, formatQty } from "./util.js";

export function renderSheet(state, catalog) {
  if (!catalog || !state.run.ready) {
    return `<article class="sheet" aria-hidden="true"><h1>Host sheet</h1><p>Plan the night first, then print.</p></article>`;
  }
  const { run } = state;
  const totals = runTotals(run.items);
  const event = catalog.raw.event;
  let lastKey = "";
  const body = run.items.map((item, index) => {
    const source = sourceFor(catalog, item);
    const key = item.kind === "game" ? item.blockId : item.kind + item.refId;
    let head = "";
    if (key !== lastKey) {
      head = sectionHead(item, catalog, run);
      lastKey = key;
    }
    return head + gameBlock(item, source, index);
  }).join("");
  return `<article class="sheet" aria-hidden="true">
    <p class="sheet-kicker">${esc(event.name)} · ${esc(event.setting)}</p>
    <h1>Host sheet</h1>
    <p>${esc(event.host)}. Call up ${esc(event.contestantsPerHeat.min)}–${esc(event.contestantsPerHeat.max)} people. Sitting out has no penalty. ${totals.games} games, ${esc(formatMinutes(totals.gameHour))} in the game hour (budget ${esc(formatMinutes(run.budgetS))}), then ${esc(formatMinutes(totals.finale))} for the finale.</p>
    ${run.constraints ? `<ul class="flags">${flagList(run.constraints)}</ul>` : ""}
    ${body}
  </article>`;
}

function sourceFor(catalog, item) {
  if (item.kind === "game") return catalog.gamesById.get(item.refId);
  if (item.kind === "interlude") return catalog.interludesById.get(item.refId);
  if (item.kind === "finale") return catalog.finale;
  return null;
}

function sectionHead(item, catalog, run) {
  if (item.kind !== "game" || !item.blockId) return "";
  const block = catalog.blocksById.get(item.blockId);
  const title = block ? `Block ${block.order} · ${block.name}` : "Games";
  const setup = run.items.find((row) => row.kind === "setup" && row.blockId === item.blockId && row.setOut?.length);
  if (setup) return `<h2>${esc(title)}</h2>`;
  const games = run.items
    .filter((row) => row.kind === "game" && row.blockId === item.blockId)
    .map((row) => catalog.gamesById.get(row.refId))
    .filter(Boolean);
  const props = propsForGames(games).map((material) => `${material.name} × ${formatQty(material.total) || "1"}`).join("; ");
  return `<h2>${esc(title)}</h2><p><strong>Props:</strong> ${esc(props)}</p>`;
}

function gameBlock(item, source, index) {
  if (item.kind === "setup") {
    const lines = (item.setOut || []).map((row) => `<li>${esc(row.name)} × ${esc(row.quantity)}</li>`).join("");
    return `<section class="sheet-game"><h3>${index + 1}. ${esc(item.title)}</h3><p class="meta">${esc(formatMinutes(item.durationS))} to set the block out.</p><ul>${lines}</ul></section>`;
  }
  const title = source?.christmasName || source?.name || item.title;
  const script = source?.hostScript || "";
  const rules = source?.rules || [];
  const setup = source?.setupSteps || [];
  const safety = source?.carpetAndSafety || [];
  const questions = source?.sampleQuestions || [];
  const songs = source?.songTitles || [];
  return `<section class="sheet-game">
    <h3>${index + 1}. ${esc(title)}</h3>
    <p class="meta">${esc(kindLabel(item.kind))}${item.format ? ` · ${esc(formatLabel(item.format))}` : ""} · ${esc(formatMinutes(item.durationS))}${item.outsideBudget ? " · outside the game hour" : ""}</p>
    ${script ? `<p class="script">${esc(script)}</p>` : ""}
    ${rules.length ? `<ol>${rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ol>` : ""}
    ${setup.length ? `<p><strong>Setup.</strong></p><ul>${setup.map((step) => `<li>${esc(step)}</li>`).join("")}</ul>` : ""}
    ${questions.length ? `<p><strong>Prompts.</strong></p><ol>${questions.map((q) => `<li>${esc(q.prompt)} <em>(${esc(q.answer)})</em></li>`).join("")}</ol>` : ""}
    ${songs.length ? `<p><strong>Songs.</strong> ${esc(songs.join(", "))}</p>` : ""}
    ${safety.length ? `<p><strong>Carpet.</strong> ${esc(safety.join(" "))}</p>` : ""}
  </section>`;
}

import { esc } from "./util.js";

export const FORMAT_LABEL = {
  solo: "Solo",
  pair: "Pairs",
  team: "Team lines",
  "head-to-head": "Head to head",
};

export function formatLabel(format) {
  return FORMAT_LABEL[format] || format || "";
}

export function kindLabel(kind) {
  if (kind === "interlude") return "Interlude";
  if (kind === "finale") return "Finale";
  return "Game";
}

const FLAG_COPY = [
  ["withinBudget", "Fits the time budget", false],
  ["lockedGamesIncluded", "Locked games kept", false],
  ["blocksKeptTogether", "Blocks kept in catalog order", false],
  ["onHoldExcluded", "On-hold games left out", false],
  ["messWithinCap", "Mess stays inside the carpet limit", false],
  ["energyCurveOk", "High-energy games are not stacked too long", true],
  ["mobilityMixOk", "An easier game shows up often enough", true],
  ["targetCountMet", "Game count is inside the target range", true],
];

export function flagList(flags) {
  if (!flags) return "";
  return FLAG_COPY.map(([key, label, soft]) => {
    const ok = Boolean(flags[key]);
    const tone = ok ? "good" : soft ? "warn" : "bad";
    return `<li class="flag ${tone}"><span>${ok ? "Yes" : "No"}</span> ${esc(label)}</li>`;
  }).join("");
}

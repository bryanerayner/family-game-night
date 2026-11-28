/** Parse "Name, Family, Team" lines. Matching is exact, then unique partial. */

export function matchTeam(teams, text) {
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return { error: "Add a team name." };
  const exact = teams.find((team) => team.name.toLowerCase() === needle || team.id.toLowerCase() === needle);
  if (exact) return { team: exact };
  const partial = teams.filter((team) => team.name.toLowerCase().includes(needle) || needle.includes(team.name.toLowerCase()));
  if (partial.length === 1) return { team: partial[0] };
  if (partial.length > 1) return { error: `"${text}" matches more than one team.` };
  return { error: `No team named "${text}".` };
}

export function parseRosterLines(text, teams) {
  const rows = [];
  for (const line of String(text || "").split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/[,|\t]/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 3) {
      rows.push({ error: `Need name, family, and team: ${trimmed}` });
      continue;
    }
    const [name, familyName, teamName] = parts;
    const matched = matchTeam(teams, teamName);
    if (matched.error) {
      rows.push({ error: matched.error });
      continue;
    }
    rows.push({ name, familyName, teamId: matched.team.id });
  }
  return rows;
}

export function familyIdFor(families, familyName, makeId) {
  const needle = familyName.trim().toLowerCase();
  const existing = families.find((family) => family.name.toLowerCase() === needle);
  if (existing) return { families, id: existing.id };
  const id = makeId();
  return { families: families.concat([{ id, name: familyName.trim() }]), id };
}

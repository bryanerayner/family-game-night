/** Point rows for the scoreboard. Buckets come from the catalog; they are not added together. */

import { uid } from "./util.js";

export function bucketPoints(scoring, bucket) {
  return {
    team: Number(scoring.teamPoints[bucket]?.value || 0),
    individual: Number(scoring.individualPoints[bucket]?.value || 0),
    family: Number(scoring.familyPoints[bucket]?.value || 0),
  };
}

function entry(groupId, scope, key, label, points, note) {
  return { id: uid(), groupId, at: Date.now(), scope, key, label, points, note };
}

export function awardBucket({ people, bucket, scoring, teams, families, note, groupId = uid() }) {
  const points = bucketPoints(scoring, bucket);
  const rows = [];
  for (const person of people) {
    const team = teams.find((item) => item.id === person.teamId);
    const family = families.find((item) => item.id === person.familyId);
    if (points.team && team) rows.push(entry(groupId, "team", team.id, team.name, points.team, note));
    if (points.individual) rows.push(entry(groupId, "individual", person.id, person.name, points.individual, note));
    if (points.family && family) rows.push(entry(groupId, "family", family.id, family.name, points.family, note));
  }
  return rows;
}

/** Finale team points are a lump sum, once, not once per player. */
export function awardFinale({ team, points, people = [], familyPoint = 0, note, groupId = uid() }) {
  const rows = [entry(groupId, "team", team.id, team.name, points, note)];
  if (familyPoint) {
    for (const person of people) {
      if (!person.familyId || !person.familyName) continue;
      rows.push(entry(groupId, "family", person.familyId, person.familyName, familyPoint, note));
    }
  }
  return rows;
}

export function awardTeam(team, points, note, groupId = uid()) {
  return [entry(groupId, "team", team.id, team.name, points, note)];
}

export function undoLast(entries) {
  if (!entries.length) return entries;
  const groupId = entries[entries.length - 1].groupId;
  return entries.filter((row) => row.groupId !== groupId);
}

export function sumScope(entries, scope) {
  const totals = new Map();
  for (const row of entries) {
    if (row.scope !== scope) continue;
    totals.set(row.key, (totals.get(row.key) || 0) + row.points);
  }
  return totals;
}

export function placementChoices(scoring) {
  const team = scoring.teamPoints;
  if (team.middleApplies) {
    return [
      { id: "first", label: "Winner", hint: teamPointLabel(team.first.value) },
      { id: "middle", label: "Middle", hint: teamPointLabel(team.middle.value) },
      { id: "last", label: "Last", hint: "0" },
    ];
  }
  return [
    { id: "nonLast", label: "Not last", hint: teamPointLabel(team.nonLast.value) },
    { id: "last", label: "Last", hint: "0" },
  ];
}

function teamPointLabel(value) {
  return value ? `+${value} team` : "0";
}

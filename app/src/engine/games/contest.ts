import type { HeatScene, HostAction } from '../../contract'
import type { ContestDef } from '../schema'
import type { Ctx, GameFx, GameModule } from '../types'
import { familyOf, nextAction, primary, teamOfFamily } from '../types'

/**
 * Any on-your-feet game: rules -> (optional) who's playing -> GO -> pick the winner.
 * The WINNER's TEAM wins the game: every family on that team gets `teamWinPoints`.
 * Names are optional; with no names the host just presses the winning team.
 */
export interface Entry { name: string; team: string; members: string[] }
export interface ContestState {
  phase: 'rules' | 'setup' | 'ready' | 'live' | 'pick' | 'result'
  revealed: number
  entries: Entry[]
  endsAt?: number
  winner?: { team: string; entry?: number }
  heat: number
}

const splitPair = (s: string) => s.split(/\s*(?:&|\+|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean)
function resolveTeam(token: string, c: Ctx): string | undefined {
  const t = token.trim().toLowerCase(); if (!t) return undefined
  return c.teams.find((x) => x.id.toLowerCase() === t || x.name.toLowerCase() === t)?.id
    ?? c.teams.find((x) => [x.id, ...x.name.split(/\s+/)].some((w) => w.toLowerCase().startsWith(t)))?.id
}
/** Team for a person: their family's team, else roster team. */
export function teamOfPerson(name: string, c: Ctx): string | undefined {
  return teamOfFamily(c, familyOf(c, name)) ?? teamOfFamily(c, familyByPrefix(c, name)) ?? c.roster.find((p) => p.name.toLowerCase().startsWith(name.toLowerCase()))?.team
}
/** A cut-off or partial name ("Wal") matches tonight's people when only one family fits. */
function familyByPrefix(c: Ctx, name: string): string | undefined {
  const n = name.trim().toLowerCase(); if (n.length < 2) return undefined
  const fams = new Set(c.people.filter((p) => p.name.toLowerCase().startsWith(n)).map((p) => p.family))
  return fams.size === 1 ? [...fams][0] : undefined
}
/** Names in a typed line-up whose team had to be guessed (not in any family, no :R/:S). */
export function guessedNames(text: string, d: Pick<ContestDef, 'format'>, c: Ctx): string[] {
  if (d.format === 'team' || !c.people.length) return []
  return text.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8).flatMap((tok) => {
    const m = tok.match(/^(.*?)(?:\s*:\s*([^:]+))?$/); const name = (m?.[1] ?? tok).trim()
    if (!name || /^\d+$/.test(name) || (m?.[2] && resolveTeam(m[2], c))) return []
    const first = d.format === 'pair' ? splitPair(name)[0] : name
    return teamOfPerson(first, c) ? [] : [name]
  })
}

/** "Ava, Ben, Cal:R" | "Ana & Ben, Cy & Di" -> entries. Team from the family roster unless given. Never throws. */
export function parseEntries(text: string, d: Pick<ContestDef, 'format'>, c: Ctx): Entry[] {
  if (d.format === 'team') return c.teams.map((t) => ({ name: t.name, team: t.id, members: [] }))
  const out: Entry[] = []
  text.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8).forEach((tok, i) => {
    const m = tok.match(/^(.*?)(?:\s*:\s*([^:]+))?$/)
    const name = (m?.[1] ?? tok).trim(); if (!name || /^\d+$/.test(name)) return
    const members = d.format === 'pair' ? splitPair(name) : [name]
    const team = (m?.[2] && resolveTeam(m[2], c)) || teamOfPerson(members[0], c) || c.teams[i % c.teams.length].id
    out.push({ name, team, members })
  })
  return out
}

const teamName = (c: Ctx, id: string) => { const t = c.teams.find((x) => x.id === id); return t ? `${t.emoji} ${t.name}` : id }

export const contest: GameModule<ContestDef, ContestState> = {
  type: 'contest',
  init: (d, c) => ({ phase: 'rules', revealed: 0, entries: d.format === 'team' ? parseEntries('', d, c) : [], heat: 1 }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    switch (st.phase) {
      case 'rules':
        out.push(st.revealed < d.rules.length ? primary('rule', `Show rule ${st.revealed + 1} of ${d.rules.length} ▶`) : primary('toSetup', d.format === 'team' ? 'Line up! ▶' : 'Who’s playing? ▶'))
        out.push({ id: 'skipRules', label: 'Skip rules', keys: ['k'], tone: 'neutral' })
        break
      case 'setup':
        out.push(primary('ready', st.entries.length || d.format === 'team' ? 'Ready… set… ▶' : 'Ready… set… (no names) ▶'))
        if (d.format !== 'team') out.push({ id: 'players', label: st.entries.length ? '👥 Change players' : '👥 Add player names (optional)', keys: ['n'], tone: 'neutral', prompt: { title: d.format === 'pair' ? 'Pairs playing? (Ana & Ben, Cy & Di)' : `Who’s playing? (names, comma separated · not in a family? add :${c.teams[0].name[0]} or :${c.teams[1]?.name[0] ?? ''})`, placeholder: 'Ava, Ben, Cal…', suggestions: [...new Set([...c.recent, ...c.people.map((p) => p.name)])], optional: true } })
        break
      case 'ready': out.push(primary('go', '🏁 GO! ▶')); break
      case 'live': case 'pick':
        // From GO, the winner's key works straight away (stops the clock and scores in one press).
        if (st.phase === 'live') out.push(primary('stop', '🏆 Who won? ▶'))
        if (st.entries.length && d.format !== 'team') st.entries.slice(0, 9).forEach((e, i) => out.push({ id: 'win', label: `🏆 ${e.name}`, keys: [String(i + 1)], tone: 'team', team: e.team, arg: i, big: false }))
        c.teams.forEach((t, i) => out.push({ id: 'winTeam', label: `🏆 ${t.emoji} ${t.name} won`, keys: st.entries.length && d.format !== 'team' ? [] : [String(i + 1)], tone: 'team', team: t.id, arg: t.id, big: !st.entries.length || d.format === 'team' }))
        break
      case 'result':
        out.push(nextAction('See the standings ▶'))
        out.push({ id: 'again', label: '🔁 Run another heat', keys: ['a'], tone: 'neutral' })
        break
    }
    return out
  },

  reduce: (st, a, d, c) => {
    const finish = (team: string, entry?: number) => {
      const e = entry === undefined ? undefined : st.entries[entry]
      const fx: GameFx[] = [{ t: 'teamWin', team, points: d.teamWinPoints, reason: `${d.title}${st.heat > 1 ? ` (heat ${st.heat})` : ''}` }, { t: 'confetti', team }, { t: 'sfx', name: 'win' }]
      const played = st.entries.flatMap((x) => x.members)
      // winner first, so Remember Me suggests the person who just won
      const names = e ? [...e.members, ...played.filter((p) => !e.members.includes(p))] : played
      if (names.length) fx.push({ t: 'played', names })
      return { state: { ...st, phase: 'result' as const, winner: { team, entry }, endsAt: undefined }, fx }
    }
    switch (a.id) {
      case 'rule': if (st.phase === 'rules' && st.revealed < d.rules.length) return { state: { ...st, revealed: st.revealed + 1 }, fx: [{ t: 'sfx', name: 'pop' }] }; break
      case 'toSetup': case 'skipRules': if (st.phase === 'rules') return { state: { ...st, phase: 'setup', revealed: d.rules.length }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'players': {
        if (st.phase !== 'setup' || d.format === 'team') break
        const guessed = guessedNames(a.text ?? '', d, c)
        const fx: GameFx[] = [{ t: 'sfx', name: 'pop' }]
        if (guessed.length) fx.push({ t: 'toast', text: `Not on tonight’s family list, so I guessed a team for: ${guessed.join(', ')}. Wrong? Press N and type e.g. “${guessed[0]}:${c.teams[0].name[0]}”`, host: true })
        return { state: { ...st, entries: parseEntries(a.text ?? '', d, c) }, fx }
      }
      case 'ready': if (st.phase === 'setup') return { state: { ...st, phase: 'ready' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'go': if (st.phase === 'ready') return { state: { ...st, phase: 'live', endsAt: d.timerSeconds ? c.now + d.timerSeconds * 1000 : undefined }, fx: [{ t: 'sfx', name: 'horn' }] }; break
      case 'stop': if (st.phase === 'live') return { state: { ...st, phase: 'pick', endsAt: undefined }, fx: [{ t: 'sfx', name: 'buzz' }] }; break
      case 'win': {
        const i = Number(a.arg)
        if ((st.phase !== 'pick' && st.phase !== 'live') || !Number.isInteger(i) || !st.entries[i]) break
        return finish(st.entries[i].team, i)
      }
      case 'winTeam': {
        const t = String(a.arg)
        if ((st.phase !== 'pick' && st.phase !== 'live') || !c.teams.some((x) => x.id === t)) break
        return finish(t, d.format === 'team' ? st.entries.findIndex((e) => e.team === t) : undefined)
      }
      case 'again': if (st.phase === 'result') return { state: { ...st, phase: 'setup', winner: undefined, entries: d.format === 'team' ? st.entries : [], heat: st.heat + 1 } }; break
    }
    return { state: st }
  },

  scene: (st, d, c): HeatScene => {
    // No roster tonight (each team is one stand-in family): the team win IS the news, no family count.
    const famCount = st.winner ? c.families.filter((f) => f.team === st.winner!.team && !f.pseudo).length : 0
    const banner =
      st.phase === 'setup' ? (d.format === 'team' ? 'Teams, line up!' : 'Who’s playing?') :
      st.phase === 'ready' ? 'Ready… set…' :
      st.phase === 'live' ? 'GO GO GO! 🏃' :
      st.phase === 'pick' ? 'And the winner is… 🥁' :
      st.phase === 'result' && st.winner ? `🏆 ${st.winner.entry !== undefined && d.format !== 'team' ? `${st.entries[st.winner.entry].members.map((m) => m.split(/\s+/)[0]).join(' & ')} ${st.entries[st.winner.entry].members.length > 1 ? 'win' : 'wins'} it for ` : ''}${teamName(c, st.winner.team)}!${famCount ? ` +${d.teamWinPoints} to ${famCount === 1 ? 'their family' : famCount === 2 ? 'both families' : `all ${famCount} families`}` : ''}` : undefined
    return {
      type: 'heat', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, round: st.heat > 1 ? `Heat ${st.heat}` : undefined,
      phase: st.phase, rules: d.rules, revealed: st.revealed, endsAt: st.endsAt, banner,
      contestants: (d.format === 'team' || st.entries.length ? st.entries : []).map((e, i) => ({
        name: e.name, team: e.team, size: e.members.length || undefined,
        rank: st.phase === 'result' && st.winner && (st.winner.entry === i || (st.winner.entry === undefined && false)) ? 1 : undefined,
        points: st.phase === 'result' && st.winner && st.winner.team === e.team && (d.format === 'team' || st.winner.entry === undefined || st.winner.entry === i) ? d.teamWinPoints : undefined,
      })),
      winner: st.winner?.entry,
    }
  },

  done: (st) => st.phase === 'result',
  hint: (st, d) => {
    if (st.phase === 'setup') return d.format === 'team' ? 'Space when both teams are lined up' : 'Names are optional (N). Space to start without them.'
    if (st.phase === 'live') return 'Press the winner’s number the moment it’s decided (it stops the clock), or Space to stop the clock first'
    if (st.phase === 'pick') return d.format === 'team' ? 'Press 1 or 2 for the winning team: every family on it gets a point.' : 'Press the winner. Their TEAM wins: every family on it gets a point.'
    return undefined
  },
}

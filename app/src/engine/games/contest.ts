import type { HeatScene, HostAction } from '../../contract'
import type { ContestDef } from '../schema'
import type { Ctx, GameFx, GameModule } from '../types'
import { primary, nextAction } from '../types'

export interface Entry { name: string; team: string; size: number; members: string[] }
export interface ContestState {
  phase: 'rules' | 'setup' | 'ready' | 'live' | 'pick' | 'result'
  revealed: number
  entries: Entry[]
  endsAt?: number
  picks: number[]
  /** Per-person points by entry, filled on commit. */
  points?: number[]
  heat: number
}

const GENERIC = /^(Player|Pair|Team) \d+$/
const splitPair = (s: string) => s.split(/\s*(?:&|\+|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean)

function resolveTeam(token: string, c: Ctx): string | undefined {
  const t = token.trim().toLowerCase(); if (!t) return undefined
  return c.teams.find((x) => x.id.toLowerCase() === t || x.name.toLowerCase() === t)?.id
    ?? c.teams.find((x) => [x.id, ...x.name.split(/\s+/)].some((w) => w.toLowerCase().startsWith(t)))?.id
}

/** "6" | "Ava:R, Ben:L, Cal" | "Ana & Ben:R, Cy & Di:L" -> entries. Never throws. */
export function parseEntries(text: string, d: Pick<ContestDef, 'format' | 'defaultSideSize'>, c: Ctx): Entry[] {
  const raw = text.trim()
  if (d.format === 'team') {
    const n = Math.max(1, Math.min(40, parseInt(raw, 10) || d.defaultSideSize))
    return c.teams.map((t) => ({ name: t.name, team: t.id, size: n, members: [] }))
  }
  const size = d.format === 'pair' ? 2 : 1
  if (/^\d+$/.test(raw)) {
    const n = Math.max(2, Math.min(24, parseInt(raw, 10)))
    return Array.from({ length: n }, (_, i) => ({ name: `${size === 2 ? 'Pair' : 'Player'} ${i + 1}`, team: c.teams[i % c.teams.length].id, size, members: [] }))
  }
  const out: Entry[] = []
  raw.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 24).forEach((tok, i) => {
    const m = tok.match(/^(.*?)(?:\s*:\s*([^:]+))?$/)
    const name = (m?.[1] ?? tok).trim() || `Player ${i + 1}`
    const members = size === 2 ? splitPair(name) : [name]
    const rosterTeam = c.roster.find((p) => p.name.toLowerCase().startsWith(members[0].toLowerCase()))?.team
    const team = (m?.[2] && resolveTeam(m[2], c)) || rosterTeam || c.teams[i % c.teams.length].id
    out.push({ name, team, size, members })
  })
  return out
}

/** Per-person team points for each entry. */
export function computePoints(n: number, picks: number[], scoring: ContestDef['scoring']): number[] {
  const pts = Array<number>(n).fill(0)
  if (scoring.mode === 'last') {
    const last = picks[0]
    for (let i = 0; i < n; i++) pts[i] = i === last ? 0 : scoring.others
  } else {
    picks.slice(0, scoring.ranks.length).forEach((idx, k) => { if (idx >= 0 && idx < n) pts[idx] = scoring.ranks[k] })
  }
  return pts
}

const picksNeeded = (d: ContestDef, n: number) => (d.scoring.mode === 'last' ? 1 : Math.min(d.scoring.ranks.length, n))
const ordinal = (n: number) => ['1st', '2nd', '3rd'][n] ?? `${n + 1}th`

export const contest: GameModule<ContestDef, ContestState> = {
  type: 'contest',
  init: (d, c) => ({ phase: 'rules', revealed: 0, entries: d.format === 'team' ? parseEntries('', d, c) : [], picks: [], heat: 1 }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const needed = picksNeeded(d, st.entries.length)
    switch (st.phase) {
      case 'rules':
        out.push(st.revealed < d.rules.length ? primary('rule', `Show rule ${st.revealed + 1} of ${d.rules.length} ▶`) : primary('toSetup', 'Who’s playing? ▶'))
        out.push({ id: 'skipRules', label: 'Skip rules', keys: ['k'], tone: 'neutral' })
        break
      case 'setup': {
        const ask = d.format === 'team' ? 'How many per side?' : 'Who’s playing? (names, or a number)'
        const who = { id: 'players', label: d.format === 'team' ? '👥 People per side' : '👥 Who’s playing?', keys: ['n'], prompt: { title: ask, placeholder: d.format === 'team' ? '4' : 'Ava:R, Ben:L, Cal…  or  6', suggestions: d.format === 'team' ? ['3', '4', '5', '6', '8'] : ['4', '5', '6', '8', ...c.recent], optional: false } }
        if (!st.entries.length) out.push({ ...who, tone: 'primary', primary: true, big: true })
        else { out.push(primary('ready', 'Ready… set… ▶')); out.push({ ...who, tone: 'neutral' }) }
        break
      }
      case 'ready': out.push(primary('go', '🏁 GO! ▶')); break
      case 'live': out.push(primary('stop', 'Time! Pick results ▶')); break
      case 'pick':
        out.push(primary('commit', 'Score it ▶', { disabled: st.picks.length < needed }))
        st.entries.forEach((e, i) => { if (!st.picks.includes(i)) out.push({ id: 'pick', label: `${i + 1}. ${e.name}`, keys: i < 9 ? [String(i + 1)] : [], tone: 'team', team: e.team, arg: i }) })
        break
      case 'result':
        out.push(nextAction())
        out.push({ id: 'again', label: '🔁 Run another heat', keys: ['a'], tone: 'neutral' })
        break
    }
    return out
  },

  reduce: (st, a, d, c) => {
    switch (a.id) {
      case 'rule': if (st.phase === 'rules' && st.revealed < d.rules.length) return { state: { ...st, revealed: st.revealed + 1 }, fx: [{ t: 'sfx', name: 'pop' }] }; break
      case 'toSetup': if (st.phase === 'rules') return { state: { ...st, phase: 'setup', revealed: d.rules.length }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'skipRules': if (st.phase === 'rules') return { state: { ...st, phase: 'setup', revealed: d.rules.length } }; break
      case 'players': {
        if (st.phase !== 'setup' || !a.text?.trim()) break
        const entries = parseEntries(a.text, d, c)
        if (entries.length < (d.format === 'team' ? 2 : 2)) return { state: st, fx: [{ t: 'toast', text: 'Need at least 2 players' }] }
        return { state: { ...st, entries }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
      case 'ready': if (st.phase === 'setup' && st.entries.length >= 2) return { state: { ...st, phase: 'ready' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'go': if (st.phase === 'ready') return { state: { ...st, phase: 'live', endsAt: d.timerSeconds ? c.now + d.timerSeconds * 1000 : undefined }, fx: [{ t: 'sfx', name: 'horn' }] }; break
      case 'stop': if (st.phase === 'live') return { state: { ...st, phase: 'pick', endsAt: undefined, picks: [] }, fx: [{ t: 'sfx', name: 'buzz' }] }; break
      case 'pick': {
        const i = Number(a.arg)
        if (st.phase !== 'pick' || !Number.isInteger(i) || i < 0 || i >= st.entries.length || st.picks.includes(i)) break
        if (st.picks.length >= picksNeeded(d, st.entries.length)) break
        return { state: { ...st, picks: [...st.picks, i] }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
      case 'commit': {
        if (st.phase !== 'pick' || st.picks.length < picksNeeded(d, st.entries.length)) break
        const points = computePoints(st.entries.length, st.picks, d.scoring)
        const fx: GameFx[] = []
        const byTeam: Record<string, number> = {}
        st.entries.forEach((e, i) => {
          const per = points[i]; if (per <= 0) return
          byTeam[e.team] = (byTeam[e.team] ?? 0) + per * (d.perPerson ? e.size : 1)
          for (const m of e.members) if (!GENERIC.test(m)) fx.push({ t: 'player', name: m, points: per })
        })
        const played = st.entries.flatMap((e) => e.members).filter((m) => !GENERIC.test(m))
        for (const [team, pts] of Object.entries(byTeam)) fx.push({ t: 'score', team, points: pts, reason: `${d.title}${st.heat > 1 ? ` (heat ${st.heat})` : ''}` })
        const top = Object.entries(byTeam).sort((x, y) => y[1] - x[1])[0]
        if (top) fx.push({ t: 'confetti', team: top[0] }, { t: 'sfx', name: 'win' })
        else fx.push({ t: 'sfx', name: 'ding' })
        if (played.length) fx.push({ t: 'played', names: played })
        return { state: { ...st, phase: 'result', points }, fx }
      }
      case 'again': if (st.phase === 'result') return { state: { ...st, phase: 'setup', picks: [], points: undefined, entries: d.format === 'team' ? st.entries : [], heat: st.heat + 1 } }; break
    }
    return { state: st }
  },

  scene: (st, d, c): HeatScene => {
    const needed = picksNeeded(d, st.entries.length)
    const banner =
      st.phase === 'ready' ? 'Ready… set…' :
      st.phase === 'live' ? 'GO GO GO! 🏃' :
      st.phase === 'pick' ? (d.scoring.mode === 'last' ? 'Who was LAST to finish? 👇' : `Who finished ${ordinal(st.picks.length)}? 👇`) :
      st.phase === 'result' ? (() => { const t: Record<string, number> = {}; st.entries.forEach((e, i) => { const p = (st.points?.[i] ?? 0) * (d.perPerson ? e.size : 1); if (p) t[e.team] = (t[e.team] ?? 0) + p }); return Object.entries(t).map(([id, p]) => `${c.teams.find((x) => x.id === id)?.emoji ?? ''} +${p}`).join('   ') || 'No points this round' })() :
      st.phase === 'setup' ? 'Who’s playing?' : undefined
    void needed
    return {
      type: 'heat', eyebrow: d.eyebrow ?? (d.who ? `${d.who}` : undefined), title: d.heading ?? d.title, round: st.heat > 1 ? `Heat ${st.heat}` : undefined,
      phase: st.phase, rules: d.rules, revealed: st.revealed, endsAt: st.endsAt, banner,
      contestants: st.entries.map((e, i) => {
        const k = st.picks.indexOf(i)
        const rank: number | 'last' | undefined = k < 0 ? undefined : d.scoring.mode === 'last' ? 'last' : k + 1
        return { name: e.name, team: e.team, size: e.size, rank, points: st.points?.[i] }
      }),
    }
  },

  done: (st) => st.phase === 'result',
  hint: (st, d) => {
    if (st.phase === 'setup') return d.format === 'team' ? 'Press N to change people per side, or Space to continue' : 'Type names (Ava:R, Ben:L) or just a number. Team is optional.'
    if (st.phase === 'pick') return d.scoring.mode === 'last' ? 'Press the number of the LAST finisher, then Space' : `Press numbers in finishing order (${st.picks.length}/${picksNeeded(d, st.entries.length)}), then Space`
    return undefined
  },
}

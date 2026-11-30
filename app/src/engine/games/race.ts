import type { HostAction, Scene } from '../../contract'
import type { RaceDef } from '../schema'
import type { Ctx, GameFx, GameModule } from '../types'
import { nextAction, primary } from '../types'

/** Pass the Present: first team to the center wins; every family on that team gets `points`. */
export interface RaceState { phase: 'rules' | 'play' | 'done'; revealed: number; peeled: Record<string, number>; winner?: string; split?: boolean; wonAt?: number }

export const race: GameModule<RaceDef, RaceState> = {
  type: 'race',
  init: (d, c) => ({ phase: d.rules?.length ? 'rules' : 'play', revealed: 0, peeled: Object.fromEntries(c.teams.map((t) => [t.id, 0])) }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    if (st.phase === 'rules') {
      const n = d.rules?.length ?? 0
      out.push(st.revealed < n ? primary('rule', `Show rule ${st.revealed + 1} of ${n} ▶`) : primary('toPlay', 'Start the music! ▶'))
    }
    if (st.phase === 'play') {
      c.teams.forEach((t, i) => out.push({ id: 'peel', label: `${t.emoji} ${t.name} tore a layer`, keys: [String(i + 1)], tone: 'team', team: t.id, arg: t.id, big: true }))
      c.teams.forEach((t, i) => out.push({ id: 'unpeel', label: `↩ ${t.emoji} put one back`, keys: [`shift+${i + 1}`], tone: 'neutral', arg: t.id }))
      out.push({ id: 'split', label: '🤝 Both reached the center: both win', keys: ['shift+v'], tone: 'neutral' })
    }
    if (st.phase === 'done') out.push(nextAction('See the standings ▶'))
    // Both teams reached the center on the same stop: the other team's key, pressed right after, makes it a tie.
    if (lateTie(st, d, c)) c.teams.forEach((t, i) => { if (t.id !== st.winner && (st.peeled[t.id] ?? 0) === d.layers - 1) out.push({ id: 'peel', label: `🤝 ${t.emoji} ${t.name} tore their last layer too: both win`, keys: [String(i + 1)], tone: 'team', team: t.id, arg: t.id }) })
    return out
  },

  reduce: (st, a, d, c) => {
    const known = (t: unknown) => c.teams.some((x) => x.id === t)
    switch (a.id) {
      case 'rule': if (st.phase === 'rules' && st.revealed < (d.rules?.length ?? 0)) return { state: { ...st, revealed: st.revealed + 1 }, fx: [{ t: 'sfx', name: 'pop' }] }; break
      case 'toPlay': if (st.phase === 'rules') return { state: { ...st, phase: 'play' }, fx: [{ t: 'sfx', name: 'jingle' }] }; break
      case 'peel': {
        const team = String(a.arg)
        if (lateTie(st, d, c) && known(team) && team !== st.winner && (st.peeled[team] ?? 0) === d.layers - 1) {
          return { state: { ...st, split: true, peeled: { ...st.peeled, [team]: d.layers } }, fx: [{ t: 'teamWin', team, points: d.points, reason: `${d.title} (tie)` }, { t: 'confetti' }, { t: 'sfx', name: 'win' }] }
        }
        if (st.phase !== 'play' || !known(team)) break
        const n = Math.min(d.layers, (st.peeled[team] ?? 0) + 1)
        const peeled = { ...st.peeled, [team]: n }
        const fx: GameFx[] = [{ t: 'sfx', name: 'pop' }]
        if (d.treats.includes(n)) fx.push({ t: 'toast', text: '🍫 Chocolate! Keep it!' })
        if (n >= d.layers) {
          fx.push({ t: 'teamWin', team, points: d.points, reason: `${d.title} (finale)` }, { t: 'confetti', team }, { t: 'sfx', name: 'win' })
          return { state: { ...st, peeled, phase: 'done', winner: team, wonAt: c.now }, fx }
        }
        return { state: { ...st, peeled }, fx }
      }
      case 'unpeel': { const team = String(a.arg); if (st.phase === 'play' && known(team)) return { state: { ...st, peeled: { ...st.peeled, [team]: Math.max(0, (st.peeled[team] ?? 0) - 1) } } }; break }
      case 'split': {
        if (st.phase !== 'play') break
        const fx: GameFx[] = c.teams.map((t) => ({ t: 'teamWin' as const, team: t.id, points: d.points, reason: `${d.title} (tie)` }))
        fx.push({ t: 'confetti' }, { t: 'sfx', name: 'win' })
        return { state: { ...st, phase: 'done', split: true, peeled: Object.fromEntries(c.teams.map((t) => [t.id, d.layers])) }, fx }
      }
    }
    return { state: st }
  },

  scene: (st, d): Scene => {
    if (st.phase === 'rules') return { type: 'steps', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, steps: d.rules ?? [], revealed: st.revealed }
    return { type: 'race', eyebrow: d.eyebrow ?? `+${d.points} for every family on the winning team`, title: d.heading ?? d.title, layers: d.layers, peeled: st.peeled, treats: d.treats, prize: d.prize, winner: st.winner, split: st.split, points: d.points }
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'play' ? 'Press 1 or 2 each time that team tears a layer · Shift+1/2 puts one back · both reach the center on the same stop? press the other team too (or Shift+V)' : undefined),
}

/** A few seconds after a win, while the other team is one layer from the center. */
function lateTie(st: RaceState, d: RaceDef, c: Ctx): boolean {
  return st.phase === 'done' && !st.split && !!st.winner && st.wonAt !== undefined && c.now - st.wonAt < 5000 && c.teams.some((t) => t.id !== st.winner && (st.peeled[t.id] ?? 0) === d.layers - 1)
}

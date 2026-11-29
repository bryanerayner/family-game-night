import type { AwardsScene } from '../../contract'
import type { AwardsDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { nextAction, primary } from '../types'

export interface AwardsState { step: number }

export function familyTotals(c: Pick<Ctx, 'families' | 'log'>): Record<string, number> {
  const t: Record<string, number> = Object.fromEntries(c.families.map((f) => [f.name, 0]))
  for (const l of c.log) if (l.kind === 'family') t[l.family] = (t[l.family] ?? 0) + l.points
  return t
}

/** Pure: who wins what. Exported for tests. */
export function standings(c: Ctx) {
  const [a, b] = c.teams
  const wa = c.scores[a.id] ?? 0, wb = c.scores[b.id] ?? 0
  const team = wa === wb ? { tie: true as const } : { winner: wa > wb ? a.id : b.id }
  const tot = familyTotals(c)
  const ranked = Object.entries(tot).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
  const top = ranked.length && ranked[0][1] > 0 ? ranked.filter((r) => r[1] === ranked[0][1]) : []
  const rest = ranked.filter((r) => !top.includes(r))
  const second = rest.length && rest[0][1] > 0 ? rest.filter((r) => r[1] === rest[0][1]) : []
  return { team, first: top.length ? { names: top.map((r) => r[0]), points: top[0][1] } : undefined, second: second.length ? { names: second.map((r) => r[0]), points: second[0][1] } : undefined }
}

const LABELS = ['Reveal the winning team ▶', 'Reveal second place family ▶', 'Reveal the Family of the Night ▶']
export const awards: GameModule<AwardsDef, AwardsState> = {
  type: 'awards',
  init: () => ({ step: 0 }),
  actions: (st) => [st.step < 3 ? primary('reveal', LABELS[st.step]) : nextAction('Goodnight ▶')],
  reduce: (st, a, _d, c) => {
    if (a.id !== 'reveal' || st.step >= 3) return { state: st }
    const s = standings(c)
    return { state: { step: st.step + 1 }, fx: [{ t: 'sfx', name: 'win' }, { t: 'confetti', team: st.step === 0 && 'winner' in s.team ? s.team.winner : undefined }] }
  },
  scene: (st, d, c): AwardsScene => {
    const s = standings(c)
    return {
      type: 'awards', step: st.step,
      team: st.step >= 1 ? { ...s.team, prize: d.teamPrize } : undefined,
      bestMemory: st.step >= 2 ? { name: s.second ? s.second.names.join(' & ') : '—', count: s.second?.points ?? 0 } : undefined,
      family: st.step >= 3 ? { name: s.first ? s.first.names.join(' & ') : 'Everyone!', stars: s.first?.points ?? 0, prize: d.familyPrize } : undefined,
    }
  },
  done: (st) => st.step >= 3,
}

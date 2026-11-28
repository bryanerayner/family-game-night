import type { AwardsScene } from '../../contract'
import type { AwardsDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { nextAction, primary } from '../types'

export interface AwardsState { step: number }

/** Pure: who wins what, from the saved scores. Exported for tests. */
export function standings(c: Ctx) {
  const [a, b] = c.teams
  const sa = c.scores[a.id] ?? 0, sb = c.scores[b.id] ?? 0
  const team = sa === sb ? { tie: true as const } : { winner: sa > sb ? a.id : b.id }
  const top = (rec: Record<string, number>) => {
    const max = Math.max(0, ...Object.values(rec))
    return max > 0 ? { names: Object.keys(rec).filter((k) => rec[k] === max).sort(), count: max } : undefined
  }
  const fam = top(c.stars)
  const mem: Record<string, number> = {}
  for (const l of c.log) if (l.reason === 'Remember Me' && l.who) mem[l.who] = (mem[l.who] ?? 0) + 1
  return { team, family: fam, memory: top(mem) }
}

const LABELS = ['Reveal the team champions ▶', 'Reveal the family of the night ▶', 'Reveal the best memory ▶']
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
      family: st.step >= 2 ? { name: s.family ? s.family.names.join(' & ') : 'No stars yet', stars: s.family?.count ?? 0, prize: d.familyPrize } : undefined,
      bestMemory: st.step >= 3 ? { name: s.memory ? s.memory.names.join(' & ') : 'Everyone!', count: s.memory?.count ?? 0 } : undefined,
    }
  },
  done: (st) => st.step >= 3,
}

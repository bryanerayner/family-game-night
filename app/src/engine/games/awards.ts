import type { AwardsScene } from '../../contract'
import type { AwardsDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { nextAction, primary } from '../types'
import { earned, familyStats, rankFamilies } from '../prizes'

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
  // Same ranking + stated tiebreak as the prize ceremony, so the two never disagree.
  const ranked = rankFamilies(familyStats(c.families, c.log)).filter((f) => f.points > 0)
  const group = (i: number) => { const f = ranked[i]; return f ? ranked.filter((x) => x.points === f.points && earned(x) === earned(f)) : [] }
  const topG = group(0)
  const top = topG.map((f) => [f.name, f.points] as [string, number])
  const tiebreakWon = topG.length === 1 && ranked.length > 1 && ranked[1].points === ranked[0].points
  const secG = group(topG.length)
  const second = secG.map((f) => [f.name, f.points] as [string, number])
  return { team, tiebreakWon, first: top.length ? { names: top.map((r) => r[0]), points: top[0][1] } : undefined, second: second.length ? { names: second.map((r) => r[0]), points: second[0][1] } : undefined }
}

const LABELS = ['Reveal the winning team ▶', 'Reveal second place family ▶', 'Reveal the Family of the Night ▶']
export const awards: GameModule<AwardsDef, AwardsState> = {
  type: 'awards',
  init: () => ({ step: 0 }),
  actions: (st, d) => [st.step < (d.teamOnly ? 1 : 3) ? primary('reveal', LABELS[st.step]) : nextAction()],
  reduce: (st, a, d, c) => {
    if (a.id !== 'reveal' || st.step >= (d.teamOnly ? 1 : 3)) return { state: st }
    const s = standings(c)
    return { state: { step: st.step + 1 }, fx: [{ t: 'sfx', name: 'win' }, { t: 'confetti', team: st.step === 0 && 'winner' in s.team ? s.team.winner : undefined }] }
  },
  scene: (st, d, c): AwardsScene => {
    const s = standings(c)
    return {
      type: 'awards', step: st.step, teamOnly: d.teamOnly,
      team: st.step >= 1 ? { ...s.team, prize: d.teamPrize } : undefined,
      bestMemory: st.step >= 2 ? (s.first && s.first.names.length > 1 && !s.second ? { name: '🤝 Tied at the top!', count: s.first.points } : { name: s.second ? s.second.names.join(' & ') : '—', count: s.second?.points ?? 0 }) : undefined,
      family: st.step >= 3 ? { name: s.first ? s.first.names.join(' & ') : 'Everyone!', stars: s.first?.points ?? 0, prize: s.first && s.first.names.length > 1 ? 'Dead even! Sudden death at the prize ceremony…' : s.tiebreakWon ? `Won the tiebreak on trivia + memory · ${d.familyPrize}` : d.familyPrize } : undefined,
    }
  },
  done: (st, d) => st.step >= (d.teamOnly ? 1 : 3),
}

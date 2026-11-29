import type { HostAction, PrizeCard, PrizesScene } from '../../contract'
import { envelopeList, familyStats, planPrizes, revealOrder, STRATEGIES, type Award, type PrizeStrategy } from '../prizes'
import type { CeremonyDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { nextAction, primary } from '../types'

/**
 * Gift-card ceremony. Space reveals one card at a time, smallest to biggest.
 * The plan is frozen at the first reveal so it can't shift mid-ceremony.
 * Before the first reveal, J cycles the prize plan (Everybody Wins / Podium / Spotlight).
 */
export interface CeremonyState { step: number; strategy: PrizeStrategy; plan?: Award[]; picks: Record<number, string> }

const livePlan = (st: CeremonyState, d: CeremonyDef, c: Ctx) => st.plan ?? revealOrder(planPrizes(familyStats(c.families, c.log), d.prizes, st.strategy))
const decorate = (a: Award, c: Ctx, who?: string): PrizeCard => {
  const f = c.families.find((x) => x.name === a.family)
  return { ...a, emoji: f?.emoji, team: f?.team, who }
}
const planName = (s: PrizeStrategy) => STRATEGIES.find((x) => x.id === s)?.name ?? s

export const ceremony: GameModule<CeremonyDef, CeremonyState> = {
  type: 'ceremony',
  init: (d) => ({ step: 0, strategy: d.strategy, picks: {} }),

  actions: (st, d, c) => {
    const plan = livePlan(st, d, c)
    const out: HostAction[] = []
    if (st.step === 0) {
      out.push(primary('reveal', `🎁 Reveal the first prize (${plan.length} cards) ▶`))
      out.push({ id: 'strategy', label: `Prize plan: ${planName(st.strategy)} (tap to change)`, keys: ['j'], tone: 'neutral' })
    } else if (st.step <= plan.length) {
      const cur = plan[st.step - 1]
      if (cur.hostPick) {
        out.push({
          id: 'pick', label: st.picks[st.step] ? `✍️ ${cur.title}: ${st.picks[st.step]} (change)` : `✍️ Who gets “${cur.title}”?`, keys: ['n'], tone: 'good', big: !st.picks[st.step],
          prompt: { title: `Who gets the $${cur.amount} “${cur.title}” card?`, suggestions: [...new Set([...c.recent, ...c.people.map((p) => p.name)])], optional: true },
        })
      }
      out.push(primary('reveal', st.step < plan.length ? `Next prize ▶ ($${plan[st.step].amount})` : 'Finish ▶'))
    } else out.push(nextAction('Goodnight ▶'))
    return out
  },

  reduce: (st, a, d, c) => {
    if (a.id === 'strategy' && st.step === 0) {
      const i = STRATEGIES.findIndex((s) => s.id === st.strategy)
      return { state: { ...st, strategy: STRATEGIES[(i + 1) % STRATEGIES.length].id }, fx: [{ t: 'sfx', name: 'pop' }] }
    }
    if (a.id === 'pick' && st.step >= 1) return { state: { ...st, picks: { ...st.picks, [st.step]: (a.text ?? '').trim() } }, fx: [{ t: 'sfx', name: 'pop' }] }
    if (a.id === 'reveal') {
      const plan = livePlan(st, d, c)
      if (st.step > plan.length) return { state: st }
      const step = st.step + 1
      const card = plan[step - 1]
      const fam = c.families.find((f) => f.name === card?.family)
      const biggest = Math.max(...plan.map((p) => p.amount))
      return {
        state: { ...st, step, plan },
        fx: card ? [{ t: 'sfx', name: card.amount >= biggest ? 'win' : 'ding' }, { t: 'confetti', team: fam?.team }] : [{ t: 'sfx', name: 'jingle' }],
      }
    }
    return { state: st }
  },

  scene: (st, d, c): PrizesScene => {
    const plan = livePlan(st, d, c)
    const finished = st.step > plan.length
    const shown = Math.min(st.step, plan.length)
    return {
      type: 'prizes', title: d.heading ?? d.title, eyebrow: d.eyebrow ?? 'Thank you for playing!',
      plan: planName(st.strategy),
      step: st.step, total: plan.length, totalValue: plan.reduce((n, p) => n + p.amount, 0),
      current: !finished && shown >= 1 ? decorate(plan[shown - 1], c, st.picks[shown]) : undefined,
      given: plan.slice(0, finished ? plan.length : Math.max(0, shown - 1)).map((p, i) => decorate(p, c, st.picks[i + 1])),
    }
  },

  done: (st) => !!st.plan && st.step > st.plan.length,
  hint: (st, d, c) => `ENVELOPES (${planName(st.strategy)}):\n${envelopeList(livePlan(st, d, c))}`,
}

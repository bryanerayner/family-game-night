import type { HostAction, PrizeCard, PrizesScene } from '../../contract'
import { envelopeList, familyStats, moneyTies, planPrizes, revealOrder, STRATEGIES, TIEBREAK_RULE, type Award, type PrizeStrategy } from '../prizes'
import type { CeremonyDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { nextAction, primary } from '../types'

/**
 * Gift-card ceremony. Space reveals one card at a time, smallest to biggest.
 * The plan is frozen at the first reveal so it can't shift mid-ceremony.
 * Before the first reveal, J cycles the prize plan (Everybody Wins / Podium / Spotlight).
 */
export interface CeremonyState { step: number; strategy: PrizeStrategy; plan?: Award[]; picks: Record<number, string>; order?: string[]; settled?: string; settledSub?: string; settling?: boolean }

const livePlan = (st: CeremonyState, d: CeremonyDef, c: Ctx) => st.plan ?? revealOrder(planPrizes(familyStats(c.families, c.log), d.prizes, st.strategy, st.order ?? []))
/** Dead-even families that would get different cards: must be settled before the first reveal. */
const ties = (st: CeremonyState, d: CeremonyDef, c: Ctx) => (st.plan ? [] : moneyTies(familyStats(c.families, c.log), d.prizes, st.strategy, st.order ?? []))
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
    if (st.step === 0 && st.settling) return [primary('ack', ties(st, d, c).length ? 'Next tie ▶' : `🎁 On to the prizes ▶`)]
    const tie = st.step === 0 ? ties(st, d, c)[0] : undefined
    if (tie) {
      // No primary: Space shows "choose" and the big numbered chips (one per tied family) are the choices.
      // Each family keeps its all-night number (the same one used for steals and Remember Me).
      tie.names.forEach((n) => {
        const idx = c.families.findIndex((x) => x.name === n); const f = c.families[idx]
        if (idx >= 0 && idx < 9) out.push({ id: 'tiebreak', label: `${f?.emoji ?? ''} ${n}`, keys: [String(idx + 1)], tone: 'team', team: f?.team, arg: n, big: true })
      })
      out.push({ id: 'coin', label: '🪙 Flip a coin', keys: ['c'], tone: 'neutral' })
      out.push({ id: 'strategy', label: `Prize plan: ${planName(st.strategy)} (tap to change)`, keys: ['j'], tone: 'neutral' })
    } else if (st.step === 0) {
      out.push(primary('reveal', `🎁 Reveal the first prize (${plan.length} cards) ▶`))
      out.push({ id: 'strategy', label: `Prize plan: ${planName(st.strategy)} (tap to change)`, keys: ['j'], tone: 'neutral' })
    } else if (st.step <= plan.length) {
      const cur = plan[st.step - 1]
      const named = !cur.hostPick || !!st.picks[st.step]
      if (cur.hostPick) {
        out.push({
          id: 'pick', label: named ? `✍️ ${cur.title}: ${st.picks[st.step]} (change)` : `✍️ Who gets “${cur.title}”? Type a name ▶`,
          keys: named ? ['n'] : [' ', 'enter', 'arrowright', 'pagedown', 'n'], tone: 'good', big: !named, primary: !named,
          prompt: { title: `Who gets the $${cur.amount} “${cur.title}” card?`, suggestions: [...new Set(c.people.map((p) => p.name))], sub: Object.fromEntries(c.people.map((p) => [p.name, `${c.families.find((f) => f.name === p.family)?.emoji ?? ''} ${p.family}`])), grid: true },
        })
      }
      if (named) out.push(primary('reveal', st.step < plan.length ? `Next prize ▶ ($${plan[st.step].amount})` : 'Finish ▶'))
    } else out.push(nextAction('Goodnight ▶'))
    return out
  },

  reduce: (st, a, d, c) => {
    if (a.id === 'strategy' && st.step === 0) {
      const i = STRATEGIES.findIndex((s) => s.id === st.strategy)
      return { state: { ...st, strategy: STRATEGIES[(i + 1) % STRATEGIES.length].id }, fx: [{ t: 'sfx', name: 'pop' }] }
    }
    if ((a.id === 'tiebreak' || a.id === 'coin') && st.step === 0 && !st.settling) {
      const tie = ties(st, d, c)[0]; if (!tie) return { state: st }
      const typed = String(a.arg ?? a.text ?? '').trim().toLowerCase()
      const who = a.id === 'coin' ? tie.names[Math.floor(c.rand * tie.names.length) % tie.names.length] : tie.names.find((n) => n.toLowerCase() === typed) ?? tie.names.find((n) => typed && n.toLowerCase().startsWith(typed))
      if (!who) return { state: st }
      const the = `The ${who}${who.endsWith('s') ? '' : 's'}`
      const settled = `${a.id === 'coin' ? '🪙 The coin picks' : '⚡'} ${the} ${a.id === 'coin' ? '' : 'win the sudden death!'}`.replace(/\s+/g, ' ').trim()
      const settledSub = `They move ahead for the $${tie.high} card`
      return { state: { ...st, order: [...(st.order ?? []), tie.ask === 'win' ? who : `!${who}`], settled, settledSub, settling: true }, fx: [{ t: 'sfx', name: 'win' }] }
    }
    if (a.id === 'ack' && st.settling) return { state: { ...st, settling: false } }
    if (a.id === 'pick' && st.step >= 1 && !(a.text ?? '').trim()) return { state: st }
    if (a.id === 'pick' && st.step >= 1) return { state: { ...st, picks: { ...st.picks, [st.step]: (a.text ?? '').trim() } }, fx: [{ t: 'sfx', name: 'pop' }] }
    if (a.id === 'reveal') {
      if (st.step === 0 && (st.settling || ties(st, d, c).length)) return { state: st }
      const plan = livePlan(st, d, c)
      if (st.step >= 1 && plan[st.step - 1]?.hostPick && !st.picks[st.step]) return { state: st }
      if (st.step > plan.length) return { state: st }
      const step = st.step + 1
      const card = plan[step - 1]
      const biggest = Math.max(...plan.map((p) => p.amount))
      return {
        state: { ...st, step, plan },
        fx: card ? [{ t: 'sfx', name: card.amount >= biggest ? 'drumrollLong' : 'drumroll' }] : [{ t: 'sfx', name: 'jingle' }, { t: 'confetti' }],
      }
    }
    return { state: st }
  },

  scene: (st, d, c): PrizesScene => {
    const plan = livePlan(st, d, c)
    const finished = st.step > plan.length
    const shown = Math.min(st.step, plan.length)
    return {
      type: 'prizes', title: d.heading ?? d.title, tie: st.step === 0 && !st.settling ? ties(st, d, c)[0]?.names : undefined, tieNums: st.step === 0 && !st.settling ? ties(st, d, c)[0]?.names.map((n) => c.families.findIndex((x) => x.name === n) + 1) : undefined, tieStakes: st.step === 0 && ties(st, d, c)[0] ? `for the $${ties(st, d, c)[0].high} card` : undefined, tieQuestion: st.step === 0 && !st.settling && ties(st, d, c)[0] ? d.suddenDeath[(st.order ?? []).length % Math.max(1, d.suddenDeath.length)]?.q : undefined, settled: st.step === 0 && st.settling ? st.settled : undefined, settledSub: st.step === 0 && st.settling ? st.settledSub : undefined, settling: st.step === 0 && !!st.settling, closing: d.closing, eyebrow: d.eyebrow ?? 'Thank you for playing!',
      plan: planName(st.strategy),
      step: st.step, total: plan.length, totalValue: plan.reduce((n, p) => n + p.amount, 0),
      current: !finished && shown >= 1 ? decorate(plan[shown - 1], c, st.picks[shown]) : undefined,
      given: plan.slice(0, finished ? plan.length : Math.max(0, shown - 1)).map((p, i) => decorate(p, c, st.picks[i + 1])),
    }
  },

  done: (st) => !!st.plan && st.step > st.plan.length,
  hint: (st, d, c) => {
    const t = ties(st, d, c)
    const sd = d.suddenDeath[(st.order ?? []).length % Math.max(1, d.suddenDeath.length)]
    const tieLine = t.length ? `⚖️ SUDDEN DEATH: ${t[0].names.map((n) => `${c.families.findIndex((x) => x.name === n) + 1} = ${n}`).join(' · ')}. Read the question on screen (answer: ${sd?.a ?? '—'}). First family right → press its number. C = coin flip.\n${TIEBREAK_RULE} (already applied).\n\n` : ''
    return `${tieLine}ENVELOPES (${planName(st.strategy)}):\n${envelopeList(livePlan(st, d, c))}`
  },
}

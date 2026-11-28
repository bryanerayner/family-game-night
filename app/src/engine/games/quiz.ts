import type { HostAction, QuestionScene } from '../../contract'
import type { QuizDef } from '../schema'
import type { Ctx, GameFx, GameModule } from '../types'
import { nextAction, primary, teamKey } from '../types'

export interface QuizState {
  /** Flat index across all rounds. */
  i: number
  phase: 'card' | 'ask' | 'locked' | 'revealed' | 'finished'
  buzz?: string
  tried: string[]
  winner?: string
  tally: Record<string, number>
}

export const flatten = (d: QuizDef) => d.rounds.flatMap((r, ri) => r.questions.map((q, qi) => ({ ...q, round: r.label, intro: r.intro, firstOfRound: qi === 0, ri })))

const startPhase = (d: QuizDef, i: number): QuizState['phase'] => { const q = flatten(d)[i]; return q.firstOfRound && (q.intro || q.round) && d.rounds.length > 1 ? 'card' : 'ask' }

function finish(st: QuizState, d: QuizDef, c: Ctx): { state: QuizState; fx: GameFx[] } {
  const [a, b] = c.teams
  const fx: GameFx[] = []
  const lead = st.tally[a.id] === st.tally[b.id] ? undefined : st.tally[a.id] > st.tally[b.id] ? a : b
  if (lead && d.winBonus > 0) fx.push({ t: 'score', team: lead.id, points: d.winBonus, reason: `${d.title}: most correct` }, { t: 'confetti', team: lead.id }, { t: 'sfx', name: 'win' })
  else fx.push({ t: 'sfx', name: 'ding' })
  return { state: { ...st, phase: 'finished' }, fx }
}

export const quiz: GameModule<QuizDef, QuizState> = {
  type: 'quiz',
  init: (d, c) => ({ i: 0, phase: startPhase(d, 0), tried: [], tally: Object.fromEntries(c.teams.map((t) => [t.id, 0])) }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const teamLabel = (verb: string) => (t: { emoji: string; name: string }) => `${t.emoji} ${t.name} ${verb}`
    if (st.phase === 'card') out.push(primary('start', 'Start round ▶'))
    if (st.phase === 'ask') {
      const buzzer = d.mode !== 'trivia'
      out.push(primary('reveal', 'Show answer ▶'))
      c.teams.forEach((t, i) => { if (!st.tried.includes(t.id)) out.push(teamKey(c, i, 'team', teamLabel(buzzer ? 'buzzed' : 'got it'))) })
    }
    if (st.phase === 'locked') {
      out.push(primary('correct', '✅ Correct ▶', { keys: [' ', 'enter', 'arrowright', 'pagedown', 'y'] }))
      out.push({ id: 'wrong', label: '❌ Wrong', keys: ['n', 'x'], tone: 'bad' })
    }
    if (st.phase === 'revealed') out.push(primary('next', st.i + 1 < flatten(d).length ? 'Next question ▶' : 'Finish ▶'))
    if (st.phase === 'finished') out.push(nextAction())
    return out
  },

  reduce: (st, a, d, c) => {
    const flat = flatten(d)
    const fx: GameFx[] = []
    const award = (team: string): QuizState => {
      const tally = { ...st.tally, [team]: (st.tally[team] ?? 0) + 1 }
      if (d.perCorrect > 0) fx.push({ t: 'score', team, points: d.perCorrect, reason: `${d.title}: correct answer` })
      fx.push({ t: 'sfx', name: 'ding' })
      return { ...st, phase: 'revealed', winner: team, tally, buzz: undefined }
    }
    switch (a.id) {
      case 'start': if (st.phase === 'card') return { state: { ...st, phase: 'ask' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'reveal': if (st.phase === 'ask') return { state: { ...st, phase: 'revealed', winner: undefined }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'team': {
        const team = String(a.arg)
        if (st.phase !== 'ask' || !c.teams.some((t) => t.id === team) || st.tried.includes(team)) break
        if (d.mode === 'trivia') { const s = award(team); return { state: s, fx } }
        return { state: { ...st, phase: 'locked', buzz: team }, fx: [{ t: 'sfx', name: 'buzz' }] }
      }
      case 'correct': if (st.phase === 'locked' && st.buzz) { const s = award(st.buzz); return { state: s, fx } } break
      case 'wrong': {
        if (st.phase !== 'locked' || !st.buzz) break
        const tried = [...st.tried, st.buzz]
        if (tried.length >= c.teams.length) return { state: { ...st, phase: 'revealed', tried, buzz: undefined, winner: undefined }, fx: [{ t: 'sfx', name: 'wrong' }, { t: 'shake' }] }
        return { state: { ...st, phase: 'ask', tried, buzz: undefined }, fx: [{ t: 'sfx', name: 'wrong' }, { t: 'shake' }, { t: 'toast', text: 'Other team can steal! 👀' }] }
      }
      case 'next': {
        if (st.phase !== 'revealed') break
        if (st.i + 1 >= flat.length) return finish(st, d, c)
        const i = st.i + 1
        return { state: { ...st, i, phase: startPhase(d, i), tried: [], buzz: undefined, winner: undefined }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
    }
    return { state: st }
  },

  scene: (st, d, c): QuestionScene => {
    const flat = flatten(d); const q = flat[Math.min(st.i, flat.length - 1)]
    const base = { type: 'question' as const, eyebrow: d.eyebrow ?? d.title, round: q.round, index: st.i, total: flat.length, tally: st.tally }
    if (st.phase === 'card') return { ...base, question: '', answerRevealed: false, interstitial: { title: q.round ?? 'Next round', text: q.intro } }
    if (st.phase === 'finished') {
      const [a, b] = c.teams
      const msg = st.tally[a.id] === st.tally[b.id] ? 'It’s a tie! 🤝' : `${(st.tally[a.id] > st.tally[b.id] ? a : b).emoji} ${(st.tally[a.id] > st.tally[b.id] ? a : b).name} win${d.winBonus ? ` +${d.winBonus}` : ''}!`
      return { ...base, question: '', answerRevealed: false, interstitial: { title: msg, text: `${a.name} ${st.tally[a.id]} · ${b.name} ${st.tally[b.id]}` } }
    }
    const revealed = st.phase === 'revealed'
    return { ...base, question: q.q, answer: revealed ? q.a : undefined, answerRevealed: revealed, buzzed: st.buzz, lockedOut: st.tried, winner: st.winner, verdict: revealed && st.winner ? 'correct' : undefined }
  },

  done: (st) => st.phase === 'finished',
  hint: (st, d) => {
    if (st.phase === 'ask') return d.mode === 'trivia' ? 'Press 1/2 for the team that answered, or Space to just show the answer' : 'Press 1/2 for whoever buzzed first'
    if (st.phase === 'locked') return 'Space = correct · N = wrong (other team may steal)'
    return undefined
  },
}

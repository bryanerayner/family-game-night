import type { HostAction, QuestionScene, VideoClip } from '../../contract'
import { youtubeId, type QuizDef } from '../schema'
import type { Ctx, GameFx, GameModule } from '../types'
import { familyChips, familyKeys, nextAction, nextTurn, primary } from '../types'

/**
 * Family trivia. In 'rotate' mode the app calls one family at a time, always the
 * family with the fewest turns tonight, so every family gets the same shots.
 * Right answer: +perCorrect for that family. Wrong: anyone else may steal.
 * Questions may carry a YouTube clip that plays up to the "finish it!" moment.
 */
export interface QuizState {
  i: number
  phase: 'card' | 'ask' | 'steal' | 'revealed' | 'finished'
  turn?: string
  answeredBy?: string
  vid: { mode: 'idle' | 'clip' | 'answer'; n: number }
}

export const flatten = (d: QuizDef) => d.rounds.flatMap((r, ri) => r.questions.map((q, qi) => ({ ...q, round: r.label, intro: r.intro, firstOfRound: qi === 0, ri })))
const rotating = (d: QuizDef) => d.mode !== 'open'
const startPhase = (d: QuizDef, i: number): QuizState['phase'] => { const q = flatten(d)[i]; return q.firstOfRound && (q.intro || q.round) ? 'card' : 'ask' }
const fam = (c: Ctx, name?: string) => c.families.find((f) => f.name === name)

export function clipFor(d: QuizDef, i: number, c: Ctx, st: QuizState): VideoClip | undefined {
  const q = flatten(d)[i]; const key = `${c.segId}:${i}`
  const o = c.clips[key] ?? {}
  const id = o.id ?? (q.video ? youtubeId(q.video.youtube) : null)
  if (!id) return undefined
  const start = o.start ?? q.video?.start ?? 0
  const stop = o.stop ?? q.video?.stop ?? start + 10
  return { id, start, stop, end: o.end ?? q.video?.end, mode: st.vid.mode, nonce: st.vid.n, key, tuned: o.stop !== undefined || !!q.video?.tuned }
}

export const quiz: GameModule<QuizDef, QuizState> = {
  type: 'quiz',
  init: (d, c) => ({ i: 0, phase: startPhase(d, 0), turn: rotating(d) ? nextTurn(c) : undefined, vid: { mode: 'idle', n: 0 } }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const hasClip = !!clipFor(d, Math.min(st.i, flatten(d).length - 1), c, st)
    const clipBtn: HostAction = { id: 'play', label: '▶ Play the clip', keys: ['v'], tone: 'neutral' }
    if (st.phase === 'card') out.push(primary('start', 'Start round ▶'))
    if (st.phase === 'ask') {
      if (rotating(d) && st.turn) {
        out.push(primary('correct', `✅ ${st.turn} got it!`, { keys: [' ', 'enter', 'arrowright', 'pagedown', 'y'], tone: 'good' }))
        out.push({ id: 'wrong', label: '❌ Wrong: open to steal', keys: ['n', 'x'], tone: 'bad' })
      } else {
        out.push(primary('reveal', 'Show answer ▶'))
        out.push(...familyKeys(c, 'family', (f) => `${f.emoji} ${f.name} got it`))
      }
      if (hasClip) out.push(clipBtn)
      out.push({ id: 'skip', label: 'Skip this question', keys: ['k'], tone: 'neutral' })
    }
    if (st.phase === 'steal') {
      out.push(primary('reveal', 'Nobody: show answer ▶'))
      out.push(...familyKeys(c, 'family', (f) => `${f.emoji} ${f.name} stole it`, st.turn))
      if (hasClip) out.push(clipBtn)
    }
    if (st.phase === 'revealed') {
      out.push(primary('next', st.i + 1 < flatten(d).length ? 'Next question ▶' : 'Finish round ▶'))
      if (hasClip) out.push({ ...clipBtn, label: '▶ Play the answer again' })
    }
    if (st.phase === 'finished') out.push(nextAction())
    return out
  },

  reduce: (st, a, d, c) => {
    const flat = flatten(d)
    const award = (family: string, fx: GameFx[]): QuizState => {
      const f = fam(c, family)
      fx.push({ t: 'family', family, points: d.perCorrect, reason: `${d.title}: right answer` }, { t: 'sfx', name: 'ding' }, { t: 'confetti', team: f?.team })
      return { ...st, phase: 'revealed', answeredBy: family, vid: clipFor(d, st.i, c, st) ? { mode: 'answer', n: st.vid.n + 1 } : st.vid }
    }
    switch (a.id) {
      case 'start': if (st.phase === 'card') return { state: { ...st, phase: 'ask' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'play': if (st.phase !== 'card' && st.phase !== 'finished') return { state: { ...st, vid: { mode: st.phase === 'revealed' ? 'answer' : 'clip', n: st.vid.n + 1 } } }; break
      case 'correct': {
        if (st.phase !== 'ask' || !st.turn) break
        const fx: GameFx[] = [{ t: 'turn', family: st.turn }]
        return { state: award(st.turn, fx), fx }
      }
      case 'wrong': {
        if (st.phase !== 'ask' || !st.turn) break
        return { state: { ...st, phase: 'steal' }, fx: [{ t: 'turn', family: st.turn }, { t: 'sfx', name: 'wrong' }, { t: 'shake' }, { t: 'toast', text: 'STEAL! Anyone else know it? 👀' }] }
      }
      case 'family': {
        const f = String(a.arg)
        if ((st.phase !== 'ask' && st.phase !== 'steal') || !fam(c, f)) break
        if (st.phase === 'steal' && f === st.turn) break
        const fx: GameFx[] = []
        return { state: award(f, fx), fx }
      }
      case 'reveal':
        if (st.phase !== 'ask' && st.phase !== 'steal') break
        return { state: { ...st, phase: 'revealed', answeredBy: undefined, vid: clipFor(d, st.i, c, st) ? { mode: 'answer', n: st.vid.n + 1 } : st.vid }, fx: [{ t: 'sfx', name: 'whoosh' }] }
      case 'skip':
      case 'next': {
        if (a.id === 'next' && st.phase !== 'revealed') break
        if (a.id === 'skip' && st.phase !== 'ask') break
        if (st.i + 1 >= flat.length) return { state: { ...st, phase: 'finished' }, fx: [{ t: 'sfx', name: 'win' }] }
        const i = st.i + 1
        return { state: { i, phase: startPhase(d, i), turn: rotating(d) ? nextTurn(c) : undefined, answeredBy: undefined, vid: { mode: 'idle', n: st.vid.n + 1 } }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
    }
    return { state: st }
  },

  scene: (st, d, c): QuestionScene => {
    const flat = flatten(d); const i = Math.min(st.i, flat.length - 1); const q = flat[i]
    const base = { type: 'question' as const, eyebrow: d.eyebrow ?? d.title, round: q.round, index: i, total: flat.length }
    if (st.phase === 'card') return { ...base, question: '', answerRevealed: false, interstitial: { title: q.round ?? d.title, text: q.intro } }
    if (st.phase === 'finished') return { ...base, question: '', answerRevealed: false, interstitial: { title: 'Round over! 🎉', text: 'Let’s see the standings…' } }
    const t = fam(c, st.turn); const by = fam(c, st.answeredBy)
    const revealed = st.phase === 'revealed'
    return {
      ...base, question: q.q, answer: revealed ? q.a : undefined, answerRevealed: revealed,
      turn: rotating(d) && t && !revealed ? { family: t.name, emoji: t.emoji, team: t.team } : undefined,
      steal: st.phase === 'steal',
      chips: st.phase === 'steal' && rotating(d) ? familyChips(c, st.turn) : undefined,
      answeredBy: by ? { family: by.name, emoji: by.emoji, team: by.team } : undefined,
      verdict: revealed && by ? 'correct' : undefined,
      video: clipFor(d, i, c, st),
    }
  },

  done: (st) => st.phase === 'finished',
  hint: (st, d) => {
    if (st.phase === 'ask') return rotating(d) ? `It’s the ${st.turn ?? '?'} family’s turn. Space = right · N = wrong (opens a steal)${'' }` : 'Press the number of the family that got it, or Space to show the answer'
    if (st.phase === 'steal') return 'Steal! Press the number of the family that got it, or Space for nobody'
    return undefined
  },
}

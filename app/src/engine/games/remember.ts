import type { HostAction, RememberScene } from '../../contract'
import type { RememberDef } from '../schema'
import type { GameModule } from '../types'
import { familyChips, familyKeys, familyOf, nextAction, primary } from '../types'

/** Remember Me: call out a person, the app picks one of the 4 mingle questions.
 *  First family (not the person's own) with the right answer gets `points`. */
export interface RememberState { phase: 'pick' | 'asking' | 'done'; who?: string; cat?: number; spunAt?: number; winner?: string; answeredBy?: string }

export const remember: GameModule<RememberDef, RememberState> = {
  type: 'remember',
  init: () => ({ phase: 'pick' }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const names = [...new Set([...c.recent, ...c.people.map((p) => p.name), ...c.roster.map((p) => p.name)])]
    if (st.phase === 'pick') out.push(primary('who', '🎲 Who are we asking about?', { prompt: { title: 'Who are we asking about? 🎲 (Enter on empty = pick someone at random)', initial: c.recent[0], suggestions: names, optional: true } }))
    if (st.phase === 'asking') {
      const own = familyOf(c, st.who)
      out.push(...familyKeys(c, 'award', (f) => `${f.emoji} ${f.name} remembered! +${d.points}`, own).map((a) => ({ ...a, big: true })))
      out.push({ id: 'nobody', label: 'Nobody knew', keys: ['x'], tone: 'neutral' })
      out.push({ id: 'reroll', label: '🎲 Different question', keys: ['e'], tone: 'neutral' })
    }
    if (st.phase === 'done') out.push(nextAction('See the standings ▶'), { id: 'again', label: '🎲 Ask about someone else', keys: ['a'], tone: 'neutral' })
    return out
  },

  reduce: (st, a, d, c) => {
    switch (a.id) {
      case 'who': {
        // Empty = let the dice pick someone from tonight's roster.
        const pool = c.people.map((p) => p.name)
        const who = (a.text ?? '').trim() || (pool.length ? pool[Math.floor(c.rand * pool.length) % pool.length] : '')
        if (st.phase !== 'pick' || !who) break
        return { state: { phase: 'asking', who, cat: Math.floor(c.rand * c.mingle.length) % c.mingle.length, spunAt: c.now }, fx: [{ t: 'sfx', name: 'whoosh' }] }
      }
      case 'reroll': {
        if (st.phase !== 'asking') break
        const n = c.mingle.length
        const cat = n > 1 ? ((st.cat ?? 0) + 1 + Math.floor(c.rand * (n - 1))) % n : 0
        return { state: { ...st, cat, spunAt: c.now }, fx: [{ t: 'sfx', name: 'whoosh' }] }
      }
      case 'award': {
        const fam = String(a.arg)
        const f = c.families.find((x) => x.name === fam)
        if (st.phase !== 'asking' || !f || fam === familyOf(c, st.who)) break
        return { state: { ...st, phase: 'done', winner: f.team, answeredBy: fam }, fx: [{ t: 'family', family: fam, points: d.points, reason: 'Remember Me', who: st.who }, { t: 'confetti', team: f.team }, { t: 'sfx', name: 'ding' }] }
      }
      case 'nobody': if (st.phase === 'asking') return { state: { ...st, phase: 'done' }, fx: [{ t: 'sfx', name: 'wrong' }, { t: 'toast', text: 'Nobody remembered! 😅' }] }; break
      case 'again': if (st.phase === 'done') return { state: { phase: 'pick' } }; break
    }
    return { state: st }
  },

  scene: (st, d, c): RememberScene => {
    const cats = c.mingle.map((m) => ({ id: m.id, label: m.label, emoji: m.emoji }))
    return {
      type: 'remember', phase: st.phase === 'pick' ? 'pick' : st.phase === 'done' ? 'done' : 'spinning',
      who: st.who, category: st.cat === undefined ? undefined : cats[st.cat], categories: cats, points: d.points, spunAt: st.spunAt, winner: st.winner,
      answeredBy: st.answeredBy, familyOf: familyOf(c, st.who),
      chips: st.phase === 'asking' ? familyChips(c, familyOf(c, st.who)) : undefined,
    }
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'asking' ? 'Their own family can’t answer (their button is hidden)' : undefined),
}

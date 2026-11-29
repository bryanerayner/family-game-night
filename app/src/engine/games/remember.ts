import type { HostAction, RememberScene } from '../../contract'
import type { RememberDef } from '../schema'
import type { Ctx, GameModule } from '../types'
import { familyChips, familyKeys, familyOf, nextAction, primary } from '../types'

/** Remember Me: call out a person, the app picks one of the 4 mingle questions.
 *  First family (not the person's own) with the right answer gets `points`. */
export interface RememberState { phase: 'pick' | 'asking' | 'done'; who?: string; cat?: number; spunAt?: number; winner?: string; answeredBy?: string; answeredPerson?: string }

export const remember: GameModule<RememberDef, RememberState> = {
  type: 'remember',
  init: () => ({ phase: 'pick' }),

  actions: (st, _d, c) => {
    const out: HostAction[] = []
    const everyone = people(c)
    if (st.phase === 'pick') out.push(primary('who', '🎲 Who’s in the spotlight? ▶', { prompt: { title: 'Who are we asking about? Type, or arrows + Enter (empty Enter = random)', suggestions: everyone, sub: subs(c), preselect: c.recent[0], grid: true, optional: true } }))
    if (st.phase === 'asking') {
      const own = familyOf(c, st.who)
      const can = everyone.filter((n) => !own || familyOf(c, n) !== own)
      out.push(primary('answer', '✋ Who got it? Pick their name ▶', { prompt: { title: `Who remembered ${st.who}’s ${c.mingle[st.cat ?? 0]?.label ?? 'answer'}? Type, or arrows + Enter`, suggestions: can, sub: subs(c), grid: true } }))
      out.push(...familyKeys(c, 'award', (f) => `${f.emoji} ${f.name} family knew it`, own))
      out.push({ id: 'nobody', label: 'Nobody knew', keys: ['x'], tone: 'neutral' })
      out.push({ id: 'reroll', label: '🎲 Different question', keys: ['e'], tone: 'neutral' })
    }
    if (st.phase === 'done') out.push(nextAction(), { id: 'again', label: '🎲 Ask about someone else', keys: ['a'], tone: 'neutral' })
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
      case 'answer': {
        const typed = (a.text ?? '').trim().toLowerCase(); if (!typed || st.phase !== 'asking') break
        const name = people(c).find((n) => n.toLowerCase() === typed) ?? people(c).find((n) => n.toLowerCase().startsWith(typed))
        const fam = name && familyOf(c, name)
        const f = fam && c.families.find((x) => x.name === fam)
        if (!name || !f || fam === familyOf(c, st.who)) break
        return { state: { ...st, phase: 'done', winner: f.team, answeredBy: f.name, answeredPerson: name }, fx: [{ t: 'family', family: f.name, points: d.points, reason: 'Remember Me', who: name }, { t: 'played', names: [name] }, { t: 'confetti', team: f.team }, { t: 'sfx', name: 'ding' }] }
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
      answeredBy: st.answeredBy, answeredPerson: st.answeredPerson, familyOf: familyOf(c, st.who),
      chips: st.phase === 'asking' ? familyChips(c, familyOf(c, st.who)) : undefined,
    }
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'asking' ? 'Hands up! When someone shouts the right answer: Space, type 2–3 letters of THEIR name (or arrows), Enter. Their own family can’t answer. X = nobody · E = different question' : st.phase === 'pick' ? 'Space, then type the person’s name (or arrows / click), Enter. Empty Enter = random.' : undefined),
}

/** Everyone on tonight's roster, recent winners first. */
function people(c: Ctx): string[] { return [...new Set([...c.recent, ...c.people.map((p) => p.name), ...c.roster.map((p) => p.name)])].filter((n) => c.people.some((p) => p.name === n) || c.roster.some((p) => p.name === n)) }
function subs(c: Ctx): Record<string, string> {
  return Object.fromEntries(c.people.map((p) => { const f = c.families.find((x) => x.name === p.family); const t = c.teams.find((x) => x.id === f?.team); return [p.name, `${f?.emoji ?? ''} ${p.family}${t ? ` · ${t.name}` : ''}`] }))
}

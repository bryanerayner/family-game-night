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
    if (st.phase === 'pick') out.push(primary('who', '🎲 Who’s in the spotlight? ▶', { prompt: { title: 'Who are we asking about? Type, or arrows + Enter (empty Enter = random)', suggestions: everyone, sub: subs(c), grid: true, optional: true, digits: digits(c) } }))
    if (st.phase === 'asking') {
      const own = familyOf(c, st.who)
      const can = everyone.filter((n) => !own || familyOf(c, n) !== own)
      out.push(primary('answer', '✋ Who got it? Their family’s number, or Space for names ▶', { prompt: { title: `Who remembered ${st.who}’s ${c.mingle[st.cat ?? 0]?.label ?? 'answer'}? Type, or arrows + Enter`, suggestions: can, sub: subs(c), grid: true, digits: digits(c), digitSubmits: true, blocked: own ? { family: own, names: everyone.filter((n) => familyOf(c, n) === own) } : undefined } }))
      out.push(...familyKeys(c, 'award', (f) => `${f.emoji} ${f.name} family knew it`, own))
      const ownIdx = own ? c.families.findIndex((f) => f.name === own) : -1
      if (ownIdx >= 0 && ownIdx < 9) out.push({ id: 'own', label: `(${own}: can’t answer for their own)`, keys: [String(ownIdx + 1)], tone: 'neutral', disabled: false })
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
        // Random picks skip anyone already in tonight's spotlight (falls back to everyone once all have had a turn).
        const all = c.people.map((p) => p.name)
        const asked = new Set(c.log.filter((l) => l.kind === 'family' && l.reason.startsWith('Remember Me') && l.spot).map((l) => (l.kind === 'family' ? l.spot : '')))
        const fresh = all.filter((n) => !asked.has(n)); const pool = fresh.length ? fresh : all
        const who = (a.text ?? '').trim() || (pool.length ? pool[Math.floor(c.rand * pool.length) % pool.length] : '')
        if (st.phase !== 'pick' || !who) break
        // The question gets its own draw (not tied to which person was picked).
        const r2 = (c.rand * 7919) % 1
        return { state: { phase: 'asking', who, cat: Math.floor(r2 * c.mingle.length) % c.mingle.length, spunAt: c.now }, fx: [{ t: 'sfx', name: 'whoosh' }] }
      }
      case 'reroll': {
        if (st.phase !== 'asking') break
        const n = c.mingle.length
        const cat = n > 1 ? ((st.cat ?? 0) + 1 + Math.floor(c.rand * (n - 1))) % n : 0
        return { state: { ...st, cat, spunAt: c.now - SPIN_NAME_MS }, fx: [{ t: 'sfx', name: 'whoosh' }] }
      }
      case 'answer': {
        const raw = (a.text ?? '').trim()
        if (raw.startsWith('#')) return remember.reduce(st, { id: 'award', arg: raw.slice(1) }, d, c) // a family number typed in the picker
        const typed = raw.toLowerCase(); if (!typed || st.phase !== 'asking') break
        const name = people(c).find((n) => n.toLowerCase() === typed) ?? people(c).find((n) => n.toLowerCase().startsWith(typed))
        const fam = name && familyOf(c, name)
        const f = fam && c.families.find((x) => x.name === fam)
        if (!name || !f || fam === familyOf(c, st.who)) break
        return { state: { ...st, phase: 'done', winner: f.team, answeredBy: f.name, answeredPerson: name }, fx: [{ t: 'family', family: f.name, points: d.points, reason: 'Remember Me', who: name, spot: st.who }, { t: 'played', names: [name] }, { t: 'confetti', team: f.team }, { t: 'sfx', name: 'ding' }] }
      }
      case 'award': {
        const fam = String(a.arg)
        const f = c.families.find((x) => x.name === fam)
        if (st.phase !== 'asking' || !f || fam === familyOf(c, st.who)) break
        if (spinning(st, c)) return { state: st, fx: [{ t: 'toast', text: 'Wait for the question to land…', host: true }] }
        return { state: { ...st, phase: 'done', winner: f.team, answeredBy: fam }, fx: [{ t: 'family', family: fam, points: d.points, reason: 'Remember Me', who: st.who, spot: st.who }, { t: 'confetti', team: f.team }, { t: 'sfx', name: 'ding' }] }
      }
      case 'own': return { state: st, fx: [{ t: 'toast', text: `The ${familyOf(c, st.who)}s can’t answer for their own family`, host: true }] }
      case 'nobody': if (st.phase === 'asking' && spinning(st, c)) return { state: st, fx: [{ t: 'toast', text: 'Wait for the question to land…', host: true }] }
        if (st.phase === 'asking') return { state: { ...st, phase: 'done' }, fx: [{ t: 'sfx', name: 'wrong' }, { t: 'toast', text: 'Nobody remembered! 😅' }] }; break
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
  hint: (st) => (st.phase === 'asking' ? 'Hands up! Someone shouts it right → press THEIR FAMILY’S NUMBER (on screen), done. Or Space → 2–3 letters of their name → Enter. X = nobody · E = different question' : st.phase === 'pick' ? 'Space, then type the person’s name (or arrows / click), Enter. Empty Enter = random.' : undefined),
}

/** Matches the stage's name + question reels (NAME_MS + CAT_MS in scenes/games.tsx). */
const SPIN_NAME_MS = 1500, SPIN_MS = 2800
const spinning = (st: RememberState, c: Ctx) => !!st.spunAt && c.now - st.spunAt < SPIN_MS

/** Everyone on tonight's roster, recent winners first. */
/** Everyone on tonight's roster in a STABLE order, grouped by family (cards never shuffle between rounds). */
function people(c: Ctx): string[] {
  const fam = (n: string) => { const f = c.people.find((p) => p.name === n)?.family; const i = c.families.findIndex((x) => x.name === f); return i < 0 ? 99 : i }
  // Families' people only: a pasted roster's raw names (e.g. a plain "Ava" before it became "Ava M.") never show up twice.
  const names = c.people.length ? c.people.map((p) => p.name) : c.roster.map((p) => p.name)
  return [...new Set(names)].sort((a, b) => fam(a) - fam(b))
}
function subs(c: Ctx): Record<string, string> {
  return Object.fromEntries(c.people.map((p) => { const f = c.families.find((x) => x.name === p.family); const t = c.teams.find((x) => x.id === f?.team); return [p.name, `${f?.emoji ?? ''} ${p.family}${t ? ` · ${t.name}` : ''}`] }))
}
/** Family number → its members, so typing a digit in the grid jumps to that family. */
function digits(c: Ctx): Record<string, string> { return Object.fromEntries(c.families.filter((f) => !f.pseudo).slice(0, 9).map((f, i) => [String(i + 1), f.name])) }

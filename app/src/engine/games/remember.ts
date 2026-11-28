import type { HostAction, RememberScene } from '../../contract'
import type { RememberDef } from '../schema'
import type { GameModule } from '../types'
import { nextAction, primary } from '../types'

export interface RememberState { phase: 'pick' | 'asking' | 'done'; who?: string; cat?: number; spunAt?: number; winner?: string }

export const remember: GameModule<RememberDef, RememberState> = {
  type: 'remember',
  init: () => ({ phase: 'pick' }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const names = [...new Set([...c.recent, ...c.roster.map((p) => p.name)])]
    if (st.phase === 'pick') out.push(primary('who', '🎲 Who just played?', { prompt: { title: 'Who just played? 🎲', initial: c.recent[0], suggestions: names } }))
    if (st.phase === 'asking') {
      c.teams.forEach((t, i) => out.push({ id: 'award', label: `${t.emoji} ${t.name} got it +${d.points}`, keys: [String(i + 1)], tone: 'team', team: t.id, arg: t.id, big: true, prompt: { title: `Who answered for ${t.name}? (optional)`, suggestions: names, optional: true } }))
      out.push({ id: 'nobody', label: 'Nobody knew', keys: ['x'], tone: 'neutral' })
      out.push({ id: 'reroll', label: '🎲 Different question', keys: ['e'], tone: 'neutral' })
    }
    if (st.phase === 'done') out.push(nextAction())
    return out
  },

  reduce: (st, a, d, c) => {
    switch (a.id) {
      case 'who': {
        const who = (a.text ?? '').trim()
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
        const team = String(a.arg)
        if (st.phase !== 'asking' || !c.teams.some((t) => t.id === team)) break
        const who = a.text?.trim() || undefined
        return { state: { ...st, phase: 'done', winner: team }, fx: [{ t: 'score', team, points: d.points, reason: 'Remember Me', who }, { t: 'confetti', team }, { t: 'sfx', name: 'ding' }] }
      }
      case 'nobody': if (st.phase === 'asking') return { state: { ...st, phase: 'done' }, fx: [{ t: 'sfx', name: 'wrong' }, { t: 'toast', text: 'Nobody remembered! 😅' }] }; break
    }
    return { state: st }
  },

  scene: (st, d, c): RememberScene => {
    const cats = c.mingle.map((m) => ({ id: m.id, label: m.label, emoji: m.emoji }))
    return {
      type: 'remember', phase: st.phase === 'pick' ? 'pick' : st.phase === 'done' ? 'done' : 'spinning',
      who: st.who, category: st.cat === undefined ? undefined : cats[st.cat], categories: cats, points: d.points, spunAt: st.spunAt, winner: st.winner,
    }
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'asking' ? 'Players can’t answer about themselves or their own family' : undefined),
}

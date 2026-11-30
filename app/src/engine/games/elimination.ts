import type { EliminationScene, HostAction, Scene } from '../../contract'
import type { EliminationDef } from '../schema'
import type { GameFx, GameModule } from '../types'
import { familyOf, nextAction, primary, teamKey, teamOfFamily } from '../types'

/** Candy Cane Grab: down to one. The last player's TEAM wins the game. */
export interface ElimState {
  phase: 'rules' | 'setup' | 'music' | 'grab' | 'done'
  revealed: number
  players: number
  start: number
  round: number
  heat: number
  winner?: string
  winnerName?: string
}

const PLAYERS_PROMPT = { title: 'How many players?', placeholder: 'number of players (Enter = keep)', optional: true, suggestions: ['4', '5', '6', '7', '8'] }

export const elimination: GameModule<EliminationDef, ElimState> = {
  type: 'elimination',
  init: (d) => ({ phase: d.rules?.length ? 'rules' : 'setup', revealed: 0, players: d.defaultPlayers, start: d.defaultPlayers, round: 1, heat: 1 }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const fix: HostAction = { id: 'players', label: '👥 Set player count', keys: ['n'], prompt: PLAYERS_PROMPT }
    switch (st.phase) {
      case 'rules': {
        const n = d.rules?.length ?? 0
        out.push(st.revealed < n ? primary('rule', `Show rule ${st.revealed + 1} of ${n} ▶`) : primary('toSetup', 'Set up players ▶'))
        out.push({ id: 'toSetup', label: 'Skip rules', keys: ['k'], tone: 'neutral' })
        break
      }
      case 'setup': out.push(primary('start', '🎵 Start the music ▶'), fix); break
      case 'music': out.push(primary('stop', '🛑 Stop the music'), fix); break
      case 'grab':
        if (st.players > 2) out.push(primary('out', `Someone’s out (${st.players - 1} left) ▶`), fix)
        else out.push(...c.teams.map((_, i) => teamKey(c, i, 'win', (t) => `🍬 ${t.emoji} ${t.name} took the last cane`, { big: true })), fix)
        break
      case 'done':
        out.push(nextAction('See the standings ▶'))
        out.push({ id: 'name', label: '✍️ Winner’s name (for Remember Me)', keys: ['g'], tone: 'neutral', prompt: { title: 'Who won Candy Cane Grab?', suggestions: [...new Set([...c.recent, ...c.people.map((p) => p.name)])].filter((n) => !st.winner || !c.people.some((p) => p.name === n) || teamOfFamily(c, familyOf(c, n)) === st.winner), optional: true } })
        out.push({ id: 'again', label: '🔁 Another heat', keys: ['a'], tone: 'neutral' })
        break
    }
    return out
  },

  reduce: (st, a, d, c) => {
    switch (a.id) {
      case 'rule': if (st.phase === 'rules' && st.revealed < (d.rules?.length ?? 0)) return { state: { ...st, revealed: st.revealed + 1 }, fx: [{ t: 'sfx', name: 'pop' }] }; break
      case 'toSetup': if (st.phase === 'rules') return { state: { ...st, phase: 'setup' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'players': {
        if (!(a.text ?? '').trim()) return { state: st }
        const n = parseInt(a.text ?? '', 10)
        if (st.phase === 'done' || st.phase === 'rules' || !Number.isFinite(n) || n < 2 || n > 40) return { state: st, fx: [{ t: 'toast', text: 'Enter a number from 2 to 40', host: true }] }
        return { state: { ...st, players: n, start: st.phase === 'setup' ? n : Math.max(st.start, n) }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
      case 'start': if (st.phase === 'setup') return { state: { ...st, phase: 'music', start: st.players, round: 1 }, fx: [{ t: 'sfx', name: 'jingle' }] }; break
      case 'stop': if (st.phase === 'music') return { state: { ...st, phase: 'grab' }, fx: [{ t: 'sfx', name: 'horn' }, { t: 'shake' }] }; break
      case 'out': if (st.phase === 'grab' && st.players > 2) return { state: { ...st, players: st.players - 1, round: st.round + 1, phase: 'music' }, fx: [{ t: 'sfx', name: 'wrong' }] }; break
      case 'win': {
        const team = String(a.arg)
        if (st.phase !== 'grab' || st.players > 2 || !c.teams.some((t) => t.id === team)) break
        const fx: GameFx[] = [{ t: 'teamWin', team, points: d.teamWinPoints, reason: `${d.title}${st.heat > 1 ? ` (heat ${st.heat})` : ''}` }, { t: 'confetti', team }, { t: 'sfx', name: 'win' }]
        return { state: { ...st, phase: 'done', winner: team }, fx }
      }
      case 'name': { const n = a.text?.trim(); if (st.phase === 'done' && n) return { state: { ...st, winnerName: n }, fx: [{ t: 'played', names: [n] }] }; break }
      case 'again': if (st.phase === 'done') return { state: { ...st, phase: 'setup', players: d.defaultPlayers, start: d.defaultPlayers, round: 1, heat: st.heat + 1, winner: undefined, winnerName: undefined } }; break
    }
    return { state: st }
  },

  scene: (st, d): Scene => {
    if (st.phase === 'rules') return { type: 'steps', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, steps: d.rules ?? [], revealed: st.revealed }
    const s: EliminationScene = {
      type: 'elimination', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, heat: [st.heat > 1 ? `Heat ${st.heat}` : '', st.winnerName ? `${st.winnerName} wins!` : ''].filter(Boolean).join(' · ') || undefined,
      phase: st.phase === 'setup' ? 'setup' : st.phase === 'music' ? 'music' : st.phase === 'done' ? 'won' : 'grab',
      players: st.phase === 'done' ? 1 : st.players, startPlayers: st.start, itemEmoji: d.itemEmoji, itemName: d.itemName,
      items: st.phase === 'done' ? 0 : Math.max(0, st.players - 1), round: st.round, winner: st.winner, stopCall: d.stopCall,
    }
    return s
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'grab' && st.players === 2 ? 'Final grab! Press 1/2 for the team of whoever took the last cane. (Both finalists on one team? It’s already theirs!)' : st.phase === 'setup' ? 'N to set the number of players, then Space' : undefined),
}

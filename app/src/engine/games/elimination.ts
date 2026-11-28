import type { EliminationScene, HostAction, Scene } from '../../contract'
import type { EliminationDef } from '../schema'
import type { GameFx, GameModule } from '../types'
import { nextAction, primary, teamKey } from '../types'

export interface ElimState {
  phase: 'rules' | 'setup' | 'music' | 'grab' | 'runnerup' | 'done'
  revealed: number
  players: number
  start: number
  round: number
  heat: number
  winner?: string
  runnerUp?: string
}

const PLAYERS_PROMPT = { title: 'How many players?', placeholder: '6', optional: false, suggestions: ['4', '5', '6', '7', '8'] }

export const elimination: GameModule<EliminationDef, ElimState> = {
  type: 'elimination',
  init: (d) => ({ phase: d.rules?.length ? 'rules' : 'setup', revealed: 0, players: d.defaultPlayers, start: d.defaultPlayers, round: 1, heat: 1 }),

  actions: (st, d, c) => {
    const out: HostAction[] = []
    const fix: HostAction = { id: 'players', label: '👥 Fix player count', keys: ['n'], prompt: PLAYERS_PROMPT }
    switch (st.phase) {
      case 'rules': {
        const n = d.rules?.length ?? 0
        out.push(st.revealed < n ? primary('rule', `Show rule ${st.revealed + 1} of ${n} ▶`) : primary('toSetup', 'Set up players ▶'))
        break
      }
      case 'setup': out.push(primary('start', '🎵 Start the music ▶'), fix); break
      case 'music': out.push(primary('stop', '🛑 Stop the music'), fix); break
      case 'grab':
        if (st.players > 2) out.push(primary('out', `Someone’s out (${st.players - 1} left) ▶`), fix)
        else { out.push(...c.teams.map((_, i) => teamKey(c, i, 'win', (t) => `${t.emoji} ${t.name} took the last cane`))); out.push(fix) }
        break
      case 'runnerup': out.push(...c.teams.map((_, i) => teamKey(c, i, 'runnerUp', (t) => `${t.emoji} ${t.name} was the runner-up`))); break
      case 'done': out.push(nextAction(), { id: 'again', label: '🔁 Another heat', keys: ['a'], tone: 'neutral' }); break
    }
    return out
  },

  reduce: (st, a, d, c) => {
    switch (a.id) {
      case 'rule': if (st.phase === 'rules' && st.revealed < (d.rules?.length ?? 0)) return { state: { ...st, revealed: st.revealed + 1 }, fx: [{ t: 'sfx', name: 'pop' }] }; break
      case 'toSetup': if (st.phase === 'rules') return { state: { ...st, phase: 'setup' }, fx: [{ t: 'sfx', name: 'whoosh' }] }; break
      case 'players': {
        const n = parseInt(a.text ?? '', 10)
        if (st.phase === 'done' || st.phase === 'rules' || !Number.isFinite(n) || n < 2 || n > 40) return { state: st, fx: [{ t: 'toast', text: 'Enter a number from 2 to 40' }] }
        const start = st.phase === 'setup' ? n : Math.max(st.start, n)
        return { state: { ...st, players: n, start }, fx: [{ t: 'sfx', name: 'pop' }] }
      }
      case 'start': if (st.phase === 'setup') return { state: { ...st, phase: 'music', start: st.players, round: 1 }, fx: [{ t: 'sfx', name: 'jingle' }] }; break
      case 'stop': if (st.phase === 'music') return { state: { ...st, phase: 'grab' }, fx: [{ t: 'sfx', name: 'horn' }, { t: 'shake' }] }; break
      case 'out': if (st.phase === 'grab' && st.players > 2) return { state: { ...st, players: st.players - 1, round: st.round + 1, phase: 'music' }, fx: [{ t: 'sfx', name: 'wrong' }] }; break
      case 'win': {
        const team = String(a.arg)
        if (st.phase !== 'grab' || st.players > 2 || !c.teams.some((t) => t.id === team)) break
        return { state: { ...st, phase: 'runnerup', winner: team }, fx: [{ t: 'sfx', name: 'ding' }] }
      }
      case 'runnerUp': {
        const team = String(a.arg)
        if (st.phase !== 'runnerup' || !st.winner || !c.teams.some((t) => t.id === team)) break
        const fx: GameFx[] = [{ t: 'score', team: st.winner, points: d.placements[0], reason: `${d.title}: winner${st.heat > 1 ? ` (heat ${st.heat})` : ''}` }]
        if ((d.placements[1] ?? 0) > 0) fx.push({ t: 'score', team, points: d.placements[1], reason: `${d.title}: runner-up${st.heat > 1 ? ` (heat ${st.heat})` : ''}` })
        fx.push({ t: 'confetti', team: st.winner }, { t: 'sfx', name: 'win' })
        return { state: { ...st, phase: 'done', runnerUp: team }, fx }
      }
      case 'again': if (st.phase === 'done') return { state: { ...st, phase: 'setup', players: d.defaultPlayers, start: d.defaultPlayers, round: 1, heat: st.heat + 1, winner: undefined, runnerUp: undefined } }; break
    }
    return { state: st }
  },

  scene: (st, d): Scene => {
    if (st.phase === 'rules') return { type: 'steps', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, steps: d.rules ?? [], revealed: st.revealed }
    const s: EliminationScene = {
      type: 'elimination', eyebrow: d.eyebrow ?? d.who, title: d.heading ?? d.title, heat: st.heat > 1 ? `Heat ${st.heat}` : undefined,
      phase: st.phase === 'setup' ? 'setup' : st.phase === 'music' ? 'music' : st.phase === 'done' ? 'won' : 'grab',
      players: st.phase === 'done' ? 1 : st.players, startPlayers: st.start, itemEmoji: d.itemEmoji, itemName: d.itemName,
      items: st.phase === 'done' ? 0 : Math.max(0, st.players - 1), round: st.round, winner: st.winner,
    }
    return s
  },
  done: (st) => st.phase === 'done',
  hint: (st) => (st.phase === 'grab' && st.players === 2 ? 'Final grab! Press 1/2 for the team who took the last cane' : st.phase === 'runnerup' ? 'Which team was the runner-up?' : st.phase === 'setup' ? 'Press N to set the number of players, then Space' : undefined),
}

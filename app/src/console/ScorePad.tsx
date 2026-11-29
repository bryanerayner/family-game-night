import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { Command, Snapshot } from '../contract'
import { teamStyle } from '../stage/ctx'

/**
 * The fastest way to record points: every family is a big tile.
 *   tap / 1-9        +1 to that family
 *   shift+tap / ⇧1-9 −1
 *   Z / ⌫            undo the last change
 *   Esc / =          close
 * Points also fly onto the projector ("+1 Miller"), so the room sees them land.
 */
export function ScorePad({ snap, d, onClose }: { snap: Snapshot; d: (c: Command) => void; onClose: () => void }) {
  const fams = [...snap.families].sort((a, b) => a.name.localeCompare(b.name))
  const [flash, setFlash] = useState<string | null>(null)
  const bump = (name: string, delta: number) => { d({ type: 'familyScore', family: name, delta }); setFlash(`${delta > 0 ? '+' : ''}${delta} ${name}`); setTimeout(() => setFlash(null), 900) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const digit = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : NaN
      if (digit >= 1 && digit <= 9 && fams[digit - 1]) { e.preventDefault(); e.stopPropagation(); bump(fams[digit - 1].name, e.shiftKey ? -1 : 1); return }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); d({ type: 'back' }); setFlash('↶ undone'); setTimeout(() => setFlash(null), 900) }
      if (e.key === '=' ) { e.preventDefault(); e.stopPropagation(); onClose() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  return (
    <div className="scrim" onMouseDown={onClose} data-testid="scorepad">
      <motion.div className="modal pad" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -20, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}>
        <div className="pad-head">
          <h3>⚡ Score pad</h3>
          <span className="pad-flash" data-testid="pad-flash">{flash}</span>
        </div>
        <div className="pad-grid">
          {fams.map((f, i) => {
            const t = snap.show.teams.find((x) => x.id === f.team)
            return (
              <button key={f.name} className="pad-tile" style={t ? teamStyle(t) : undefined} data-testid={`pad-${f.name}`}
                onClick={(e) => bump(f.name, e.shiftKey ? -1 : 1)}
                onContextMenu={(e) => { e.preventDefault(); bump(f.name, -1) }}>
                <span className="kbd">{i + 1}</span>
                <span className="pad-em">{f.emoji}</span>
                <span className="pad-nm">{f.name}</span>
                <b className="pad-pts">{f.points}</b>
                <span className="pad-minus" onClick={(e) => { e.stopPropagation(); bump(f.name, -1) }}>−1</span>
              </button>
            )
          })}
        </div>
        <div className="pad-teams">
          {snap.show.teams.map((t) => (
            <div key={t.id} className="score-pill" style={teamStyle(t)}>
              {t.emoji} {t.name} wins
              <button className="nudge" onClick={() => d({ type: 'score', team: t.id, delta: -1 })}>−</button>
              <b>{snap.scores[t.id] ?? 0}</b>
              <button className="nudge" onClick={() => d({ type: 'score', team: t.id, delta: 1, reason: 'Host awarded a team win' })} title="+1 team win: every family on the team +1">+</button>
            </div>
          ))}
        </div>
        <div className="modal-foot"><span><span className="kbd">1</span>–<span className="kbd">9</span> +1 · <span className="kbd">⇧</span> −1 · right-click −1 · <span className="kbd">Z</span> undo · <span className="kbd">Esc</span> close</span><button className="btn" onClick={onClose}>Done</button></div>
      </motion.div>
    </div>
  )
}

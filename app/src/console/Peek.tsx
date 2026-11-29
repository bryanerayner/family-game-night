import { motion } from 'motion/react'
import type { HostAction, Snapshot } from '../contract'
import { teamStyle } from '../stage/ctx'
import { prettyKey } from './keys'
import type { Command } from '../contract'
import { FamilyScores } from './Families'

/**
 * Single-screen mode: the monitor the audience sees IS the host's screen, so the
 * console can't stay open. Peek is a glanceable, auto-hiding panel over the stage
 * with exactly what the MC needs (buttons + keys, script, helpers, what's next).
 */
export function Peek({ snap, fire, onClose, onBack, onNext, d, onScorePad }: { snap: Snapshot; fire: (a: HostAction) => void; onClose: () => void; onBack: () => void; onNext: () => void; d: (c: Command) => void; onScorePad: () => void }) {
  const seg = snap.segments[snap.cursor]
  const primary = snap.actions.find((a) => a.primary)
  return (
    <motion.aside className="peek" data-testid="peek" initial={{ x: 520, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 520, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
      <div className="peek-head"><b>{seg?.emoji} {seg?.title}</b><button className="nudge" onClick={onClose} title="Hide (H)">✕</button></div>
      {snap.hint && <div className="hint">{/ENVELOPES/.test(snap.hint) ? 'The envelope list is hidden here because the room can see this screen. No envelopes needed: every card is revealed on screen. Hand each one over as it flips.' : snap.hint}</div>}
      <div className="peek-nav">
        <button className="btn" onClick={onBack} disabled={!snap.canBack}>◀ Back</button>
        <button className="btn next" onClick={() => (primary?.prompt ? fire(primary) : onNext())} disabled={primary?.disabled}>{primary?.label ?? 'Next ▶'}</button>
      </div>
      <div className="actions">
        {snap.actions.filter((a) => !a.primary).map((a, i) => {
          const t = snap.show.teams.find((x) => x.id === a.team)
          return (
            <button key={`${a.id}-${i}`} className={`act tone-${a.tone ?? 'neutral'}`} style={t ? teamStyle(t) : undefined} disabled={a.disabled} onClick={() => fire(a)}>
              <span className="caps">{a.keys.slice(0, 1).map((k) => <span className="kbd" key={k}>{prettyKey(k)}</span>)}</span>{a.label}
            </button>
          )
        })}
      </div>
      <button className="btn" style={{ background: '#5a4311', justifyContent: 'center', fontSize: 18 }} onClick={onScorePad}>⚡ Score pad <span className="kbd">=</span></button>
      <div className="panel"><h2>Family points · team wins {snap.show.teams.map((t) => `${t.emoji}${snap.scores[t.id] ?? 0}`).join(' ')}</h2><FamilyScores snap={snap} d={d} /></div>
      {snap.cue && <div className="panel cue"><h2>🔒 Cue</h2><b>{snap.cue.label}</b></div>}
      {snap.helpers && <div className="panel helper"><h2>🙋 Helpers now</h2><div className="script">{snap.helpers}</div></div>}
      <div className="panel"><h2>Script</h2><div className="script" data-testid="peek-notes">{snap.notes || '—'}</div></div>
      {snap.next && <div className="panel"><h2>Up next</h2><b>{snap.next.emoji} {snap.next.title}</b>{snap.next.props && <div className="script" style={{ fontSize: 14 }}>🧰 {snap.next.props}</div>}</div>}
    </motion.aside>
  )
}

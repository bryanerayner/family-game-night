import { AnimatePresence, motion } from 'motion/react'
import { useSnap } from './ctx'
import { AnimatedNumber } from './AnimatedNumber'
import { teamStyle } from './ctx'
import type { Fx } from '../contract'

export function Hud({ pops }: { pops: Fx[] }) {
  const snap = useSnap()
  const [a, b] = snap.show.teams
  const seg = snap.segments[snap.cursor]
  const cell = (t: typeof a, right: boolean) => (
    <div className={`hud-team ${right ? 'right' : ''}`} style={teamStyle(t)} data-testid={`hud-${t.id}`}>
      <div className="hud-emoji">{t.emoji}</div>
      <div>
        <div className="hud-name">{t.name}</div>
        <div className="hud-score" data-testid={`score-${t.id}`}><AnimatedNumber value={snap.scores[t.id] ?? 0} /></div>
      </div>
      <AnimatePresence>
        {pops.filter((p) => p.team === t.id).map((p) => (
          <motion.div key={p.id} className="pop" style={{ [right ? 'left' : 'right']: 200 }}
            initial={{ y: 30, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: 1, scale: 1.1 }} exit={{ y: -110, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            {(p.points ?? 0) > 0 ? '+' : ''}{p.points}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
  return (
    <div className="hud">
      {cell(a, false)}
      <div className="hud-mid"><div><small>{snap.show.subtitle ?? 'Tonight'}</small><b>{seg?.emoji} {seg?.title}</b></div></div>
      {cell(b, true)}
    </div>
  )
}

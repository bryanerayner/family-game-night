import { AnimatePresence, motion } from 'motion/react'
import { useSnap } from './ctx'
import { AnimatedNumber } from './AnimatedNumber'
import { teamStyle } from './ctx'
import type { Fx } from '../contract'

export function Hud({ pops }: { pops: Fx[] }) {
  const snap = useSnap()
  const [a, b] = snap.show.teams
  const seg = snap.segments[snap.cursor]
  const fams = snap.families ?? []
  const lead = fams[0] && fams[0].points > 0 && (fams[1]?.points ?? -1) < fams[0].points ? fams[0] : undefined
  const cell = (t: typeof a, right: boolean) => (
    <div className={`hud-team ${right ? 'right' : ''}`} style={teamStyle(t)} data-testid={`hud-${t.id}`}>
      <div className="hud-emoji">{t.emoji}</div>
      <div>
        <div className="hud-name">{t.name}</div>
        <div className="hud-score"><span data-testid={`score-${t.id}`}><AnimatedNumber value={snap.scores[t.id] ?? 0} /></span><span className="hud-wins">{(snap.scores[t.id] ?? 0) === 1 ? 'win' : 'wins'}</span></div>
      </div>
      <AnimatePresence>
        {pops.filter((p) => p.team === t.id).map((p) => (
          <motion.div key={p.id} className="pop" style={{ [right ? 'right' : 'left']: 330 }}
            initial={{ y: 30, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: 1, scale: 1.1 }} exit={{ y: -110, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            {(p.points ?? 0) > 0 ? '+' : ''}{p.points} 🏆
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
  return (
    <div className="hud">
      {cell(a, false)}
      <div className="hud-mid"><div><small>{snap.show.subtitle ?? 'Tonight'}</small><b>{seg?.emoji} {seg?.title}</b>{lead && <span className="hud-lead" data-testid="hud-lead">👑 {lead.emoji} {lead.name} · {lead.points}</span>}</div></div>
      {cell(b, true)}
    </div>
  )
}

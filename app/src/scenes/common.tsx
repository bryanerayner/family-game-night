import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import type { FamilyChip } from '../contract'
import { teamStyle, usePress, useSnap } from '../stage/ctx'
import { fmtClock, useNow } from '../lib/hooks'

export const spring = { type: 'spring', stiffness: 260, damping: 18 } as const
export const pop = { initial: { scale: 0.6, opacity: 0, y: 30 }, animate: { scale: 1, opacity: 1, y: 0 }, transition: spring }

export function Eyebrow({ children }: { children?: ReactNode }) {
  return children ? <motion.div className="eyebrow" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>{children}</motion.div> : null
}

export function Countdown({ endsAt, className = 'clock-ring' }: { endsAt?: number; className?: string }) {
  const now = useNow(200)
  if (!endsAt) return null
  const left = endsAt - now
  return <div className={`${className} ${left < 10000 ? 'low' : ''}`} data-testid="countdown">{left <= 0 ? 'TIME!' : fmtClock(left)}</div>
}

/** Numbered family chips: the crowd sees the same number the host presses. */
export function FamilyChips({ chips }: { chips?: FamilyChip[] }) {
  const snap = useSnap()
  const press = usePress()
  if (!chips?.length) return null
  return (
    <motion.div className="num-chips" data-testid="fam-chips" onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      {chips.map((c) => {
        const t = snap.show.teams.find((x) => x.id === c.team)
        return <span key={c.n} className={`num-chip ${c.out ? 'out' : ''}`} style={t ? teamStyle(t) : undefined} onClick={(e) => { if (c.out || !press) return; e.stopPropagation(); press(String(c.n)) }}><b>{c.n}</b>{c.emoji} {c.name}</span>
      })}
    </motion.div>
  )
}

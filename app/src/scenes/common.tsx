import { motion } from 'motion/react'
import type { ReactNode } from 'react'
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
  return <div className={`${className} ${left < 10000 ? 'low' : ''}`} data-testid="countdown">{fmtClock(left)}</div>
}

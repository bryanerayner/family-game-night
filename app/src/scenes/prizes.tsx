import { AnimatePresence, motion } from 'motion/react'
import confetti from 'canvas-confetti'
import { useEffect, useState } from 'react'
import { playSfx } from '../lib/sfx'
import type { PrizeCard, PrizesScene } from '../contract'
import { useAudible, usePress, useSnap } from '../stage/ctx'

const spring = { type: 'spring', stiffness: 220, damping: 18 } as const

function GiftCard({ card, big = false, closed = false }: { card: PrizeCard; big?: boolean; closed?: boolean }) {
  const snap = useSnap()
  const t = snap.show.teams.find((x) => x.id === card.team)
  const who = card.family ? `${card.emoji ?? ''} The ${card.family}${card.family.endsWith('s') ? '' : 's'}` : card.who ? card.who : '…'
  const fit = who.length > 16 ? 46 : who.length > 12 ? 54 : 64
  return (
    <div className={`gift ${big ? 'big' : ''} ${card.amount >= 50 ? 'grand' : card.amount >= 25 ? 'mid' : ''} ${closed ? 'closed' : ''}`} style={t && !closed ? { ['--t' as string]: t.color } : undefined}>
      <div className="gift-top"><span className="gift-amt">${card.amount}</span><span className="gift-bow">🎀</span></div>
      <div className="gift-title">{card.title}</div>
      <div className="gift-who" data-testid={closed ? 'gift-closed' : 'gift-who'} style={{ fontSize: closed ? 64 : fit }}>{closed ? '🥁 …' : who}</div>
      <div className="gift-why">{closed ? 'And it goes to…' : card.hostPick ? (card.who ? `Host’s choice · ${card.title}` : '🤫 Who will it be…?') : card.reason}</div>
    </div>
  )
}

/** One reveal: face-down with a drumroll, then the flip. The $50 holds longer and lands bigger. */
function Reveal({ card, step, grand }: { card: PrizeCard; step: number; grand: boolean }) {
  const audible = useAudible()
  const snap = useSnap()
  const [held, setHeld] = useState(false)
  // A host's-choice card stays face-down ("And it goes to…") until the host types the name, THEN it flips.
  const open = held && (!card.hostPick || !!card.who)
  useEffect(() => {
    setHeld(false)
    const t = setTimeout(() => setHeld(true), grand ? 2500 : 1100)
    return () => clearTimeout(t)
  }, [step, grand])
  useEffect(() => {
    if (!open || !audible) return
      playSfx(grand ? 'win' : 'ding')
      const team = snap.show.teams.find((x) => x.id === card.team)
      const colors = grand ? ['#ffd45e', '#fff1c6', '#e8c26a', '#ffffff'] : team ? [team.color, '#ffd45e', '#ffffff'] : undefined
      void confetti({ particleCount: grand ? 260 : 110, spread: grand ? 120 : 80, startVelocity: grand ? 55 : 40, origin: { x: 0.36, y: 0.55 }, colors })
      if (grand) [250, 600].forEach((ms) => setTimeout(() => { void confetti({ particleCount: 160, angle: 60, spread: 80, origin: { x: 0, y: 0.7 }, colors }); void confetti({ particleCount: 160, angle: 120, spread: 80, origin: { x: 1, y: 0.7 }, colors }) }, ms))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  return (
    <AnimatePresence mode="popLayout">
      <motion.div key={open ? 'open' : 'closed'} data-testid={open ? 'gift-open' : undefined}
        initial={open ? { rotateY: -90, scale: grand ? 1.02 : 0.96 } : { y: 120, opacity: 0, scale: 0.85 }}
        animate={open ? { rotateY: 0, scale: grand ? 1.1 : 1 } : { y: 0, opacity: 1, scale: grand ? [1, 1.03, 1] : 1 }}
        exit={{ rotateY: 90, transition: { duration: 0.16, ease: 'easeIn' } }}
        transition={open ? { type: 'spring', stiffness: 200, damping: 15 } : grand ? { scale: { repeat: Infinity, duration: 0.6 }, default: spring } : spring}
        style={{ perspective: 1400 }}>
        <GiftCard card={card} big closed={!open} />
      </motion.div>
    </AnimatePresence>
  )
}

export function Prizes({ s }: { s: PrizesScene }) {
  const snap = useSnap()
  const press = usePress()
  const audible = useAudible()
  useEffect(() => {
    if (!s.settling || !audible) return
    void confetti({ particleCount: 180, spread: 100, origin: { y: 0.6 }, colors: ['#ffd45e', '#ffffff', '#e8c26a'] })
  }, [s.settling, s.settled, audible])
  return (
    <div className="scene prizes" data-testid="prizes">
      <div className="eyebrow">{s.eyebrow}</div>
      <h2 className="h2" style={{ marginBottom: 18 }}>{s.title}</h2>
      {s.step === 0 ? (
        <div className="prize-intro">
          <div className="fan" style={s.settling ? { opacity: 0.12, filter: 'blur(3px)' } : undefined}>
            {Array.from({ length: Math.min(9, s.total) }, (_, i) => {
              const mid = (Math.min(9, s.total) - 1) / 2
              return <motion.div key={i} className="gift back" initial={{ y: 200, opacity: 0, rotate: 0 }} animate={{ x: (i - mid) * 115, y: Math.abs(i - mid) * 16, opacity: 1, rotate: (i - mid) * 6 }} transition={{ ...spring, delay: i * 0.06 }}><span>🎁</span></motion.div>
            })}
          </div>
          <motion.p className="lede" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>{s.total} gift cards · ${s.totalValue} · every family takes one home</motion.p>
          <div className="tie-slot"><AnimatePresence>
            {!s.tie && s.settled && <motion.div key={s.settled} className={`tie-banner settled ${s.settling ? 'hero' : ''}`} data-testid="tie-settled" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}><b>{s.settled}</b>{s.settling && s.settledSub && <small>{s.settledSub}</small>}</motion.div>}
            {s.tie && (
              <motion.div key="tie" className="tie-banner" data-testid="tie-banner" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={spring}>
                <small>Dead even! Sudden death {s.tieStakes ?? ''}</small>
                <div className="tie-names">{s.tie.map((n, i) => { const k = String(s.tieNums?.[i] ?? i + 1); return <button key={n} className="tie-name" onClick={(e) => { e.stopPropagation(); press?.(k) }}><i>{k}</i>{n}</button> })}{press && <button className="tie-name coin" onClick={(e) => { e.stopPropagation(); press('c') }}><i>C</i>🪙 Coin flip</button>}</div>
                {s.tieQuestion && <span className="tie-q">❓ {s.tieQuestion}</span>}
              </motion.div>
            )}
          </AnimatePresence></div>
        </div>
      ) : (
        <div className="prize-main">
          <div className={`prize-stage ${s.current && s.step === s.total ? 'grand-open' : ''}`}>
            <AnimatePresence mode="popLayout">
              {s.current && (
                <motion.div key={`${s.step}`} exit={{ opacity: 0, scale: 0.9, x: 300, transition: { duration: 0.25 } }}>
                  <Reveal card={s.current} step={s.step} grand={s.step === s.total} />
                </motion.div>
              )}
              {!s.current && (
                <motion.div key="done" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="prize-done">
                  <div style={{ fontSize: 120 }}>{snap.show.decor?.[0] ?? '🎄'}</div>
                  <div className="h2" style={{ marginBottom: 0 }}>{s.closing ?? 'Merry Christmas!'}</div>
                  <p className="lede">Every family takes something home.</p>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="prize-count">{Math.min(s.step, s.total)} / {s.total} · {s.plan}</div>
          </div>
          <div className={`prize-list ${s.total > 6 ? 'dense' : ''}`}>
            <AnimatePresence initial={false}>
              {[...s.given].reverse().map((g, i) => (
                <motion.div key={`${s.given.length - i}`} layout className="prize-row" initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring}>
                  <span className="amt">${g.amount}</span>
                  <span className="ttl">{g.title}</span>
                  <span className="fam">{g.family ? `${g.emoji ?? ''} ${g.family}` : g.who || '—'}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  )
}

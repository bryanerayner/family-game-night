import { AnimatePresence, motion } from 'motion/react'
import type { PrizeCard, PrizesScene } from '../contract'
import { useSnap } from '../stage/ctx'

const spring = { type: 'spring', stiffness: 220, damping: 18 } as const

function GiftCard({ card, big = false }: { card: PrizeCard; big?: boolean }) {
  const snap = useSnap()
  const t = snap.show.teams.find((x) => x.id === card.team)
  const who = card.family ? `${card.emoji ?? ''} The ${card.family}${card.family.endsWith('s') ? '' : 's'}` : card.who ? card.who : '…'
  return (
    <div className={`gift ${big ? 'big' : ''} ${card.amount >= 50 ? 'grand' : card.amount >= 25 ? 'mid' : ''}`} style={t ? { ['--t' as string]: t.color } : undefined}>
      <div className="gift-top"><span className="gift-amt">${card.amount}</span><span className="gift-bow">🎀</span></div>
      <div className="gift-title">{card.title}</div>
      <div className="gift-who" data-testid="gift-who">{who}</div>
      <div className="gift-why">{card.hostPick ? (card.who ? `Host’s choice · ${card.title}` : '🤫 Who will it be…?') : card.reason}</div>
    </div>
  )
}

export function Prizes({ s }: { s: PrizesScene }) {
  return (
    <div className="scene prizes" data-testid="prizes">
      <div className="eyebrow">{s.eyebrow}</div>
      <h2 className="h2" style={{ marginBottom: 18 }}>{s.title}</h2>
      {s.step === 0 ? (
        <div className="prize-intro">
          <div className="fan">
            {Array.from({ length: Math.min(9, s.total) }, (_, i) => {
              const mid = (Math.min(9, s.total) - 1) / 2
              return <motion.div key={i} className="gift back" initial={{ y: 200, opacity: 0, rotate: 0 }} animate={{ x: (i - mid) * 115, y: Math.abs(i - mid) * 16, opacity: 1, rotate: (i - mid) * 6 }} transition={{ ...spring, delay: i * 0.06 }}><span>🎁</span></motion.div>
            })}
          </div>
          <motion.p className="lede" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>{s.total} gift cards · ${s.totalValue} · every family takes one home</motion.p>
          <AnimatePresence>
            {!s.tie && s.settled && <motion.div key={s.settled} className="tie-banner settled" data-testid="tie-settled" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}><b>{s.settled}</b></motion.div>}
            {s.tie && (
              <motion.div key="tie" className="tie-banner" data-testid="tie-banner" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={spring}>
                <small>Dead even! Sudden death</small>
                <b>{s.tie.join(' vs ')}</b>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="prize-main">
          <div className="prize-stage">
            <AnimatePresence mode="wait">
              {s.current && (
                <motion.div key={`${s.step}`} initial={{ rotateY: 90, scale: 0.8, opacity: 0 }} animate={{ rotateY: 0, scale: 1, opacity: 1 }} exit={{ rotateY: -90, opacity: 0, scale: 0.9 }} transition={spring} style={{ perspective: 1200 }}>
                  <GiftCard card={s.current} big />
                </motion.div>
              )}
              {!s.current && (
                <motion.div key="done" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="prize-done">
                  <div style={{ fontSize: 120 }}>🎄</div>
                  <div className="h2" style={{ marginBottom: 0 }}>Merry Christmas!</div>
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

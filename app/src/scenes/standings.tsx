import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import confetti from 'canvas-confetti'
import { useEffect, useMemo, useState } from 'react'
import type { StandingsScene } from '../contract'
import { playSfx } from '../lib/sfx'
import { AnimatedNumber } from '../stage/AnimatedNumber'
import { teamStyle, useSnap } from '../stage/ctx'

/**
 * Mario-Party style standings.
 *  beat 0  rows sit in the OLD order with OLD points
 *  beat 1  points count up, bars grow, "+N" chips pop
 *  beat 2  rows re-rank with springy layout moves, climbers glow, crown lands, new leader fanfare
 */
const MEDAL = ['🥇', '🥈', '🥉']
const rankOf = (rows: { name: string; pts: number }[]) => {
  const r: Record<string, number> = {}
  let last = Infinity; let rank = 0
  rows.forEach((x, i) => { if (x.pts !== last) { rank = i + 1; last = x.pts } r[x.name] = rank })
  return r
}

export function Standings({ s, audible = true }: { s: StandingsScene; audible?: boolean }) {
  const snap = useSnap()
  const key = useMemo(() => JSON.stringify([s.prev, s.now.map((r) => [r.name, r.points]), s.prevTeamWins, s.teamWins]), [s])
  const animated = s.now.some((r) => (s.prev[r.name] ?? 0) !== r.points) || JSON.stringify(s.prevTeamWins) !== JSON.stringify(s.teamWins)
  const [beat, setBeat] = useState(animated ? 0 : 2)
  const [banner, setBanner] = useState(false)

  const prevRows = useMemo(() => [...s.now].map((r) => ({ ...r, pts: s.prev[r.name] ?? 0 })).sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name)), [s])
  const nowRows = useMemo(() => s.now.map((r) => ({ ...r, pts: r.points })), [s])
  const prevRank = rankOf(prevRows); const nowRank = rankOf(nowRows)
  const prevLeader = prevRows[0]?.pts > 0 ? prevRows[0].name : undefined
  const leader = nowRows[0]?.pts > 0 && nowRows.filter((r) => r.pts === nowRows[0].pts).length === 1 ? nowRows[0].name : undefined
  const newLeader = !!leader && leader !== prevLeader

  useEffect(() => {
    if (!animated) { setBeat(2); return }
    setBeat(0)
    const t1 = setTimeout(() => { setBeat(1); if (audible) { for (let i = 0; i < 6; i++) setTimeout(() => playSfx('tick'), i * 110) } }, 1100)
    const t2 = setTimeout(() => {
      setBeat(2); setBanner(true); setTimeout(() => setBanner(false), 2800)
      if (!audible) return
      playSfx(newLeader ? 'win' : 'ding')
      if (newLeader) {
        const color = snap.show.teams.find((t) => t.id === nowRows[0].team)?.color
        void confetti({ particleCount: 160, spread: 100, origin: { y: 0.35 }, colors: color ? [color, '#ffd45e', '#fff'] : undefined })
      }
    }, 2500)
    return () => { clearTimeout(t1); clearTimeout(t2) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const rows = beat >= 2 ? nowRows : prevRows
  const max = Math.max(1, ...nowRows.map((r) => r.pts))
  const dense = rows.length > 7
  const [a, b] = snap.show.teams
  const wins = beat >= 1 ? s.teamWins : s.prevTeamWins

  return (
    <div className="scene standings" data-testid="standings">
      <div className="st-top">
        <div>
          <motion.div className="eyebrow" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>{s.eyebrow ?? 'Between rounds'}</motion.div>
          <motion.h2 className="h2" style={{ marginBottom: 0 }} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>{s.title}</motion.h2>
        </div>
        <div className="st-wins" data-testid="team-wins">
          {[a, b].map((t, i) => (
            <div key={t.id} className="bauble" style={teamStyle(t)}>
              <span className="cap" />
              <motion.b key={wins[t.id] ?? 0} initial={{ scale: 1.8, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>{wins[t.id] ?? 0}</motion.b>
              <small>{t.emoji} {t.name}</small>
              {i === 0 && <span className="vs">VS</span>}
            </div>
          ))}
          <div className="wins-label">team wins</div>
        </div>
      </div>
      <AnimatePresence>
        {s.headline && <motion.div key="headline" className="st-headline" initial={{ y: -20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: 0.2 }}>{s.headline}</motion.div>}
      </AnimatePresence>
      <LayoutGroup>
        <div className={`st-rows ${dense ? 'dense' : ''}`} style={{ gridTemplateRows: `repeat(${rows.length}, minmax(0, ${dense ? 72 : 92}px))` }}>
          {rows.map((r) => {
            const t = snap.show.teams.find((x) => x.id === r.team)
            const rank = beat >= 2 ? nowRank[r.name] : prevRank[r.name]
            const moved = beat >= 2 ? prevRank[r.name] - nowRank[r.name] : 0
            const gained = r.points - (s.prev[r.name] ?? 0)
            const shown = beat >= 1 ? r.points : (s.prev[r.name] ?? 0)
            const isLeader = beat >= 2 && r.name === leader
            return (
              <motion.div layout key={r.name} className={`st-row ${isLeader ? 'lead' : ''} ${moved > 0 ? 'up' : ''}`} style={t ? teamStyle(t) : undefined} transition={{ layout: { type: 'spring', stiffness: 170, damping: 18 } }} data-testid={`row-${r.name}`}>
                <div className="rank">{(beat >= 1 ? r.points : (s.prev[r.name] ?? 0)) > 0 && MEDAL[rank - 1] ? MEDAL[rank - 1] : <span>{rank}</span>}</div>
                <div className="avatar">{r.emoji}{isLeader && <motion.span className="crown" initial={{ y: -60, rotate: -30, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 10 }}>👑</motion.span>}</div>
                <div className="fam">
                  <div className="nm">{r.name}</div>
                  <div className="track"><motion.div className="fill" initial={false} animate={{ width: `${Math.max(3, (shown / max) * 100)}%` }} transition={{ type: 'spring', stiffness: 90, damping: 16 }} /></div>
                </div>
                <div className="tm">{t?.emoji}</div>
                <div className="pts"><AnimatedNumber value={shown} duration={0.9} /></div>
                <AnimatePresence>
                  {beat >= 1 && gained > 0 && <motion.div key="gain" className="gain" initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}>+{gained}</motion.div>}
                  {moved > 0 && <motion.div key="climb" className="climb" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3, type: 'spring' }}>▲{moved}</motion.div>}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </div>
      </LayoutGroup>
      <AnimatePresence>
        {beat >= 2 && newLeader && banner && <motion.div key="new-leader" className="new-leader" initial={{ scale: 0, rotate: -10 }} animate={{ scale: 1, rotate: -4 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 11 }}>NEW LEADER! 👑</motion.div>}
      </AnimatePresence>
    </div>
  )
}

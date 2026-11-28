import { AnimatePresence, motion } from 'motion/react'
import confetti from 'canvas-confetti'
import { useEffect, useRef, useState } from 'react'
import type { Fx, Scene, Snapshot } from '../contract'
import { useFit, fmtClock, useNow } from '../lib/hooks'
import { playSfx } from '../lib/sfx'
import * as B from '../scenes/basic'
import * as G from '../scenes/games'
import { Lights, Snow } from './Backdrop'
import { SnapCtx } from './ctx'
import { Hud } from './Hud'

export interface Overlay { board: boolean; black: boolean }

function SceneView({ scene }: { scene: Scene }) {
  switch (scene.type) {
    case 'hero': return <B.Hero s={scene} />
    case 'steps': return <B.Steps s={scene} />
    case 'cards': return <B.Cards s={scene} />
    case 'teams': return <B.Teams s={scene} />
    case 'question': return <B.Question s={scene} />
    case 'elimination': return <G.Elimination s={scene} />
    case 'race': return <G.Race s={scene} />
    case 'tally': return <G.Tally s={scene} />
    case 'heat': return <G.Heat s={scene} />
    case 'knockout': return <G.Knockout s={scene} />
    case 'versus': return <G.Versus s={scene} />
    case 'remember': return <G.Remember s={scene} />
    case 'board': return <G.Board s={scene} />
    case 'awards': return <G.Awards s={scene} />
    default: return <div className="scene hero"><h1 className="h1">⚠️ Unknown scene</h1></div>
  }
}

function GlobalTimer({ snap }: { snap: Snapshot }) {
  const now = useNow(200)
  const t = snap.timer
  if (!t) return null
  const left = t.endsAt ? t.endsAt - now : t.leftMs
  if (left === undefined || (t.endsAt === undefined && t.leftMs === t.totalMs)) return null
  return <div className={`timer-chip ${left < 10000 ? 'low' : ''}`} data-testid="timer">⏱ {fmtClock(left)}</div>
}

/**
 * The projector view. Plays each engine effect exactly once (sound, confetti,
 * score pops, toasts). `audible` is false on a host window whose projector
 * popout is open, so effects fire on the big screen only.
 */
export function Stage({ snap, overlay, audible = true }: { snap: Snapshot; overlay: Overlay; audible?: boolean }) {
  const { ref, scale } = useFit(1920, 1080)
  const lastFx = useRef(-1)
  const [pops, setPops] = useState<Fx[]>([])
  const [toast, setToast] = useState<Fx | null>(null)
  const [shake, setShake] = useState(0)

  useEffect(() => {
    const fresh = snap.fx.filter((f) => f.id > lastFx.current)
    if (!fresh.length) return
    const first = lastFx.current < 0
    lastFx.current = Math.max(...snap.fx.map((f) => f.id))
    if (first) return // don't replay history on load
    for (const f of fresh) {
      if (f.kind === 'score') {
        setPops((p) => [...p, f]); setTimeout(() => setPops((p) => p.filter((x) => x.id !== f.id)), 1600)
      }
      if (f.kind === 'toast') { setToast(f); setTimeout(() => setToast((t) => (t?.id === f.id ? null : t)), 2600) }
      if (f.kind === 'shake') setShake((n) => n + 1)
      if (!audible) continue
      if (f.kind === 'sfx' && f.name) playSfx(f.name)
      if (f.kind === 'confetti') {
        const team = snap.show.teams.find((t) => t.id === f.team)
        const colors = team ? [team.color, '#ffd45e', '#ffffff'] : undefined
        void confetti({ particleCount: 140, spread: 90, origin: { y: 0.65 }, colors })
        setTimeout(() => void confetti({ particleCount: 90, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors }), 160)
        setTimeout(() => void confetti({ particleCount: 90, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors }), 160)
      }
    }
  }, [snap.fx, snap.show.teams, audible])

  return (
    <SnapCtx.Provider value={snap}>
      <div className="stage-fit" ref={ref} data-testid="stage">
        <motion.div className="stage" style={{ scale }}>
          <Snow />
          <Lights />
          <AnimatePresence mode="wait">
            <motion.div key={`${snap.cursor}-${snap.scene.type}`} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -80 }} transition={{ duration: 0.28 }}>
              <motion.div key={shake} style={{ position: 'absolute', inset: 0 }} animate={shake ? { x: [0, -24, 24, -16, 16, 0] } : undefined} transition={{ duration: 0.4 }}>
                <SceneView scene={snap.scene} />
              </motion.div>
            </motion.div>
          </AnimatePresence>
          <GlobalTimer snap={snap} />
          <Hud pops={pops} />
          <AnimatePresence>{toast && <motion.div className="toast" key={toast.id} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>{toast.text}</motion.div>}</AnimatePresence>
          <AnimatePresence>
            {overlay.board && <motion.div className="overlay-board" key="board" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Snow /><G.BoardView eyebrow="Where we stand" /><Hud pops={[]} /></motion.div>}
          </AnimatePresence>
          {overlay.black && <div className="blackout" data-testid="blackout" />}
        </motion.div>
      </div>
    </SnapCtx.Provider>
  )
}

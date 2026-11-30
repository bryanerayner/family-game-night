import { AnimatePresence, motion } from 'motion/react'
import confetti from 'canvas-confetti'
import { useEffect, useRef, useState } from 'react'
import type { Fx, Scene, Snapshot } from '../contract'
import { useFit, fmtClock, useNow } from '../lib/hooks'
import { playSfx } from '../lib/sfx'
import * as B from '../scenes/basic'
import * as G from '../scenes/games'
import { Standings } from '../scenes/standings'
import { Prizes } from '../scenes/prizes'
import { Bokeh, Lights, Snow } from './Backdrop'
import { AudibleCtx, SnapCtx, teamStyle, usePress } from './ctx'
import { Hud } from './Hud'

export interface Overlay { board: boolean; black: boolean; theme?: string }
export const THEMES = [{ id: 'keynote', name: 'Keynote' }, { id: 'aurora', name: 'Aurora' }, { id: 'storybook', name: 'Storybook' }] as const
const themeClass = (t?: string) => (t === 'storybook' ? 'theme-storybook' : t === 'aurora' ? 'theme-keynote theme-aurora' : 'theme-keynote')

function SceneView({ scene, audible }: { scene: Scene; audible: boolean }) {
  switch (scene.type) {
    case 'standings': return <Standings s={scene} audible={audible} />
    case 'prizes': return <Prizes s={scene} />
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
  if (left < -8000) return null // ran out a while ago: get off the screen (Shift+T still resets it)
  // A game with its own clock owns the top-right corner: the T timer moves to the top-left.
  const sceneClock = !!(snap.scene as { endsAt?: number }).endsAt
  return <div className={`timer-chip ${sceneClock ? 'side' : ''} ${left < 10000 ? 'low' : ''}`} data-testid="timer">⏱ {left <= 0 ? 'TIME!' : fmtClock(left)}</div>
}

/**
 * The projector view. Plays each engine effect exactly once (sound, confetti,
 * score pops, toasts). `audible` is false on a host window whose projector
 * popout is open, so effects fire on the big screen only.
 */
/** `host`: this stage is on the host's own screen (console preview or one-laptop present), so host-only hints may show. */
export function Stage({ snap, overlay, audible = true, host = true }: { snap: Snapshot; overlay: Overlay; audible?: boolean; host?: boolean }) {
  const { ref, scale } = useFit(1920, 1080)
  const lastFx = useRef(-1)
  const [pops, setPops] = useState<Fx[]>([])
  const [toast, setToast] = useState<Fx | null>(null)
  const [hostTip, setHostTip] = useState<Fx | null>(null)
  const [nudge, setNudge] = useState(0)
  const [famPops, setFamPops] = useState<Fx[]>([])
  const [shake, setShake] = useState(0)

  const primed = useRef(false)
  useEffect(() => {
    if (snap.rev < 0) return // projector still waiting for the host
    // First real snapshot: whatever effects it carries are history (don't replay them on load).
    // Prime even when it carries none, so the very next effect still plays.
    if (!primed.current) { primed.current = true; lastFx.current = snap.fx.length ? Math.max(...snap.fx.map((f) => f.id)) : -Infinity; return }
    const fresh = snap.fx.filter((f) => f.id > lastFx.current)
    if (!fresh.length) return
    lastFx.current = Math.max(...snap.fx.map((f) => f.id))
    for (const f of fresh) {
      if (f.kind === 'score') {
        setPops((p) => [...p, f]); setTimeout(() => setPops((p) => p.filter((x) => x.id !== f.id)), 1600)
      }
      if (f.kind === 'family' && (f.points ?? 0) > 0) { setFamPops((p) => [...p.slice(-3), f]); setTimeout(() => setFamPops((p) => p.filter((x) => x.id !== f.id)), 2200) }
      if (f.kind === 'toast' && f.host) { if (!host) continue; setHostTip(f); setNudge((n) => n + 1); setTimeout(() => setHostTip((t) => (t?.id === f.id ? null : t)), 2200); continue }
      if (f.kind === 'toast') { setToast(f); setTimeout(() => setToast((t) => (t?.id === f.id ? null : t)), 2600) }
      if (f.kind === 'shake') setShake((n) => n + 1)
      if (!audible) continue
      if (f.kind === 'sfx' && f.name) playSfx(f.name)
      if (f.kind === 'confetti' && !blackRef.current) {
        const team = snap.show.teams.find((t) => t.id === f.team)
        const colors = team ? [team.color, '#ffd45e', '#ffffff'] : undefined
        void confetti({ particleCount: 140, spread: 90, origin: { y: 0.65 }, colors })
        setTimeout(() => void confetti({ particleCount: 90, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors }), 160)
        setTimeout(() => void confetti({ particleCount: 90, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors }), 160)
      }
    }
  }, [snap.fx, snap.rev, snap.show.teams, audible, host])
  // Blank means BLANK: clear any confetti still falling, and don't start more while blanked.
  const blackRef = useRef(false)
  blackRef.current = !!overlay.black
  useEffect(() => { if (overlay.black) confetti.reset() }, [overlay.black])

  return (
    <SnapCtx.Provider value={snap}><AudibleCtx.Provider value={audible}>
      <div className="stage-fit" ref={ref} data-testid="stage">
        <motion.div className={`stage ${themeClass(overlay.theme ?? snap.show.theme)}`} style={{ scale }}>
          <Bokeh />
          <Snow />
          <Lights />
          {/* Crossfade (no "wait"): a fast second Space during a transition must never leave a slide stuck invisible. */}
          <AnimatePresence initial={false}>
            <motion.div key={`${snap.cursor}-${snap.scene.type}`} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0, scale: 1.03, filter: 'blur(14px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.985, filter: 'blur(10px)' }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              <motion.div key={shake} style={{ position: 'absolute', inset: 0 }} animate={shake ? { x: [0, -24, 24, -16, 16, 0] } : undefined} transition={{ duration: 0.4 }}>
                <SceneView scene={snap.scene} audible={audible} />
              </motion.div>
            </motion.div>
          </AnimatePresence>
          <ChoiceBar snap={snap} nudge={nudge} />
          {hostTip && <div className="host-tip" key={hostTip.id}>{hostTip.text}</div>}
          <GlobalTimer snap={snap} />
          <Hud pops={pops} />
          <AnimatePresence>
            {(['question', 'heat', 'elimination', 'race', 'remember', 'versus', 'knockout', 'tally'].includes(snap.scene.type) ? [] : famPops).map((f, i) => {
              const t = snap.show.teams.find((x) => x.id === f.team)
              return <motion.div key={f.id} className="fam-pop" style={{ ...(t ? { ['--t' as string]: t.color } : {}), bottom: 190 + i * 86 }} initial={{ y: 80, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }} data-testid="fam-pop">+{f.points} {f.name}</motion.div>
            })}
          </AnimatePresence>
          <AnimatePresence>{toast && <motion.div className="toast" style={snap.scene.type === "race" ? { top: 470, bottom: "auto" } : ["prizes", "heat"].includes(snap.scene.type) ? { top: 150, bottom: "auto" } : undefined} key={toast.id} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>{toast.text}</motion.div>}</AnimatePresence>
          <AnimatePresence>
            {overlay.board && <motion.div className="overlay-board" key="board" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Snow /><Standings s={{ type: 'standings', title: 'The Standings', eyebrow: 'Where we stand', now: snap.families ?? [], prev: Object.fromEntries((snap.families ?? []).map((f) => [f.name, f.points])), teamWins: snap.scores, prevTeamWins: snap.scores }} audible={false} /><Hud pops={[]} /></motion.div>}
          </AnimatePresence>
          {overlay.black && <div className="blackout" data-testid="blackout" />}
        </motion.div>
      </div>
    </AudibleCtx.Provider></SnapCtx.Provider>
  )
}

/**
 * When the next step is a choice ("who won?"), the choices are on stage as big chips: the crowd sees
 * the team colours, the host sees which number to press, and a mouse-only host can just click one.
 * A Space that does nothing pulses them.
 */
function ChoiceBar({ snap, nudge }: { snap: Snapshot; nudge: number }) {
  const press = usePress()
  const waiting = snap.actions?.some((a) => a.primary && a.id === 'choose')
  if (!waiting || snap.scene.type === "standings") return null
  if (snap.scene.type === 'heat' && snap.scene.contestants.length) return null // the numbered tiles are the choices
  if (snap.scene.type === 'race' || snap.scene.type === 'prizes') return null // race: the team columns are the choices; prizes: the tie banner carries numbered names
  const coin = (snap.actions ?? []).find((a) => a.id === 'coin') // the two team columns are the choices (and the prize pills live at the bottom)
  const opts = (snap.actions ?? []).filter((a) => a.tone === 'team' && a.keys.some((k) => /^[1-9]$/.test(k))).slice(0, 4)
  if (!opts.length) return null
  return (
    <motion.div className="choice-bar" key={nudge} initial={nudge ? { scale: 1.12 } : { y: 40, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }} data-testid="choice-bar">
      {opts.map((a) => {
        const t = snap.show.teams.find((x) => x.id === a.team)
        const k = a.keys.find((x) => /^[1-9]$/.test(x))!
        return <button key={a.id + k} className="choice" style={t ? teamStyle(t) : undefined} onClick={(e) => { e.stopPropagation(); press?.(k) }}><b>{k}</b>{a.id === 'tiebreak' ? a.label : t ? `${t.emoji} ${t.name}` : a.label}</button>
      })}
      {coin && <button className="choice coin" onClick={(e) => { e.stopPropagation(); press?.('c') }}><b>C</b>🪙 Coin</button>}
    </motion.div>
  )
}

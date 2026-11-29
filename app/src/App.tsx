import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence } from 'motion/react'
import { flushSync } from 'react-dom'
import type { ActionPrompt, Engine, HostAction } from './contract'
import { Console } from './console/Console'
import { Peek } from './console/Peek'
import { Help, Palette, PromptModal, type PalItem } from './console/Modals'
import { PressCtx } from './stage/ctx'
import { FamiliesAdmin } from './console/Families'
import { ScorePad } from './console/ScorePad'
import { BACK, ADVANCE, combo, matchAction } from './console/keys'
import { useSnapshot } from './lib/hooks'
import { setMuted } from './lib/sfx'
import { hostBridge, overlayStore } from './lib/sync'
import { Stage, THEMES } from './stage/Stage'
import { showIds } from './engine/shows'

const overlays = overlayStore()
type Modal = null | { kind: 'prompt'; prompt: ActionPrompt; then: (t: string) => void; id?: number; action?: string } | { kind: 'palette'; id?: number } | { kind: 'help'; id?: number } | { kind: 'families'; id?: number } | { kind: 'scorepad'; id?: number }

/** A click on the stage itself (not a pop-up, the host peek, or any control) = next. */
const fromStage = (e: React.MouseEvent) => !(e.target as HTMLElement).closest('.scrim, .peek, .name-strip, button, input, textarea, a, [role=dialog]')

export default function App({ engine, view }: { engine: Engine; view: 'host' | 'stage' }) {
  const snap = useSnapshot(engine)
  const overlay = useSyncExternalStore(overlays.subscribe, overlays.get)
  const [modal, setModalRaw] = useState<Modal>(null)
  // Every open gets a fresh id so a re-opened modal never reuses a stale (exiting) instance.
  // flushSync: the input must exist and hold focus before the host's next keystroke lands.
  const setModal = useCallback((m: Modal) => flushSync(() => setModalRaw(m && { ...m, id: Date.now() + Math.random() })), [])
  // Present mode survives a reload (in one-laptop mode the projector IS this screen).
  const [present, setPresentRaw] = useState(() => { try { return view === 'stage' || sessionStorage.getItem('gamenight:present') === '1' } catch { return view === 'stage' } })
  const setPresent = useCallback((f: (p: boolean) => boolean) => setPresentRaw((p) => { const v = f(p); try { sessionStorage.setItem('gamenight:present', v ? '1' : '0') } catch { /* ignore */ } return v }), [])
  const [peek, setPeek] = useState(false)
  const [muted, setMute] = useState(false)
  const [stageOpen, setStageOpen] = useState(false)
  const popup = useRef<Window | null>(null)
  const stageView = view === 'stage'

  useEffect(() => (stageView ? undefined : hostBridge(engine, setStageOpen)), [engine, stageView])
  useEffect(() => { document.title = `${snap.show?.title ?? 'Game Night'} · ${stageView ? 'Projector' : 'Host Console'}` }, [snap.show?.title, stageView])

  const d = engine.dispatch
  /** A clicked stage chip presses its key (team 1/2, family 1-9). */
  const press = useCallback((key: string) => { const a = matchAction(snap.actions ?? [], key); if (!a || a.disabled) return false; fire(a); return true }, [snap.actions]) // eslint-disable-line react-hooks/exhaustive-deps
  const fire = useCallback((a: HostAction) => {
    if (a.prompt) setModal({ kind: 'prompt', action: a.id, prompt: a.prompt, then: (text) => { setModal(null); d({ type: 'action', id: a.id, arg: a.arg, text }) } })
    else d({ type: 'action', id: a.id, arg: a.arg })
  }, [d])

  const cmd = useMemo(() => {
    const names = [...new Set([...(snap.recent ?? []), ...(snap.roster ?? []).map((p) => p.name)])]
    return {
      advance: () => d({ type: 'advance' }), back: () => d({ type: 'back' }), goto: (i: number) => d({ type: 'goto', index: i }),
      board: () => overlays.set({ board: !overlays.get().board }), black: () => overlays.set({ black: !overlays.get().black }),
      present: () => setPresent((p) => !p),
      popout: () => {
        if (popup.current && !popup.current.closed) { popup.current.focus(); return }
        popup.current = window.open(`${location.pathname}?view=stage`, 'gn-stage', 'popup,width=1280,height=720')
      },
      mute: () => setMute((m) => { setMuted(!m); return !m }),
      help: () => setModal({ kind: 'help' }), palette: () => setModal({ kind: 'palette' }),
      winner: () => setModal({ kind: 'prompt', prompt: { title: 'Who gets a prize? 🏆', placeholder: 'Name', suggestions: names }, then: (name) => {
        setModal(null); d({ type: 'winner', name, family: snap.roster?.find((p) => p.name === name)?.family })
      } }),
      nudge: (team: string, delta: number) => d({ type: 'score', team, delta, reason: 'Manual' }),
      timer: (op: 'toggle' | 'reset' | 'cycle') => d({ type: 'timer', op }),
      cue: () => d({ type: 'cue', op: 'random-stop', minSec: 5, maxSec: 10 }),
    }
  }, [d, snap.recent, snap.roster])

  // An action's picker closes by itself once that step is done another way (e.g. a family chip was clicked).
  useEffect(() => {
    if (modal?.kind === 'prompt' && modal.action && !snap.actions?.some((x) => x.id === modal.action)) setModal(null)
  }, [snap.rev]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- keyboard ---------------- */
  const peekRef = useRef(false)
  const lastAdvance = useRef(-Infinity)
  const lastClick = useRef(-Infinity)
  peekRef.current = peek
  const stateRef = useRef({ snap, modal, cmd, fire })
  stateRef.current = { snap, modal, cmd, fire }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { snap, modal, cmd, fire } = stateRef.current
      const tag = (e.target as HTMLElement).tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA'
      if (e.key === 'Escape') { if (modal) setModal(null); else if (overlays.get().board || overlays.get().black) overlays.set({ board: false, black: false }); else if (peekRef.current) setPeek(false); return } // Esc never leaves present mode: too easy to hit in front of the room
      if (modal || typing) return
      if (!snap.actions) return
      if (e.repeat) return // a held key never fires twice (no double points)
      const c = combo(e)
      const go = (fn: () => void) => { e.preventDefault(); fn() }
      if (c === 'ctrl+k' || c === '/') return go(cmd.palette)
      if (c === 'ctrl+z') return go(cmd.back)
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (ADVANCE.has(c)) {
        // A clicker double-tap must not hand out a free point: ignore a second 'next' within 350 ms.
        const t = performance.now(); if (t - lastAdvance.current < 350) return go(() => {}); lastAdvance.current = t
        const p = snap.actions.find((a) => a.primary); return go(() => (p?.prompt ? fire(p) : cmd.advance()))
      }
      if (BACK.has(c)) return go(cmd.back)
      const a = matchAction(snap.actions, c)
      if (a) return go(() => fire(a))
      const t0 = snap.show.teams[0]?.id; const t1 = snap.show.teams[1]?.id
      switch (c) {
        case '[': return go(() => cmd.goto(snap.cursor - 1))
        case ']': return go(() => cmd.goto(snap.cursor + 1))
        // Big jumps need Shift so a stray key can't skip the night.
        case 'shift+home': return go(() => cmd.goto(0))
        case 'shift+end': return go(() => cmd.goto(snap.segments.length - 1))
        case 'tab': case 's': return go(cmd.board)
        case 'b': case '.': return go(cmd.black)
        // Entering present is one key; LEAVING it needs Shift (a stray C won't show your notes to the room).
        case 'p': return go(() => setPresent(() => true))
        case 'shift+p': case 'shift+c': return go(() => setPresent(() => false))
        case 'h': return go(() => setPeek((v) => !v))
        case 'o': return go(cmd.popout)
        // Fullscreen, and keep Esc for closing pop-ups (so Esc never drops fullscreen in front of the room).
        case 'f': return go(() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().then(() => (navigator as Navigator & { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape']).catch(() => {})) })
        case 'm': return go(cmd.mute)
        case 'g': return go(cmd.winner)
        case '?': case 'shift+?': case 'shift+/': return go(cmd.help)
        // Team wins move every family's score: Shift required (a kid mashing Q/W does nothing).
        case 'shift+q': return go(() => cmd.nudge(t0, 1))
        case 'shift+w': return go(() => cmd.nudge(t1, 1))
        case 't': return go(() => cmd.timer('toggle'))
        case 'shift+t': return go(() => cmd.timer('reset'))
        case 'r': return go(cmd.cue)
        case 'shift+f': return go(() => setModal({ kind: 'families' }))
        case '=': return go(() => setModal({ kind: 'scorepad' }))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stageView])

  // Peek hides itself after a quiet spell so it never lingers in front of the room.
  useEffect(() => { if (!peek) return; const t = setTimeout(() => setPeek(false), 14000); return () => clearTimeout(t) }, [peek, snap.rev])

  /* ---------------- palette items ---------------- */
  const palItems: PalItem[] = useMemo(() => [
    ...(snap.segments ?? []).map((s, i): PalItem => ({ id: `seg-${s.id}`, label: `${i + 1}. ${s.title}`, group: 'Jump', emoji: s.emoji, run: () => cmd.goto(i) })),
    ...(snap.actions ?? []).map((a, i): PalItem => ({ id: `act-${a.id}-${i}`, label: a.label, group: 'Do', emoji: '⚡', run: () => fire(a) })),
    { id: 'scorepad', label: 'Score pad: tap a family for +1', group: 'Score', emoji: '⚡', run: () => setModal({ kind: 'scorepad' }) },
    { id: 'families', label: 'Families & teams (add people, set teams)', group: 'Setup', emoji: '👪', run: () => setModal({ kind: 'families' }) },
    ...THEMES.map((t): PalItem => ({ id: `theme-${t.id}`, label: `Look: ${t.name}${(overlays.get().theme ?? snap.show?.theme ?? 'keynote') === t.id ? ' (current)' : ''}`, group: 'Look', emoji: '🎨', run: () => overlays.set({ theme: t.id }) })),
    ...showIds().filter((id) => id !== snap.show?.id).map((id): PalItem => ({ id: `show-${id}`, label: `Open show: ${id}`, group: 'Shows', emoji: '📂', run: () => { location.search = `?show=${id}` } })),
    { id: 'cues', label: 'Print host cue sheet (every trivia answer, what to press)', group: 'Setup', emoji: '🖨', run: () => { window.open(`?print=cues&show=${snap.show?.id ?? ''}`, '_blank') } },
    { id: 'board', label: 'Toggle big scoreboard', group: 'Show', emoji: '📊', run: cmd.board },
    { id: 'black', label: 'Blank / un-blank projector', group: 'Show', emoji: '⬛', run: cmd.black },
    { id: 'present', label: 'Present in this window', group: 'Show', emoji: '🖥', run: cmd.present },
    { id: 'popout', label: 'Open projector window', group: 'Show', emoji: '📽', run: cmd.popout },
    { id: 'winner', label: 'Winner! family star + prize', group: 'Score', emoji: '🏆', run: cmd.winner },
    { id: 'star', label: 'Give a family +1 point', group: 'Score', emoji: '⭐', run: () => setModal({ kind: 'prompt', prompt: { title: 'Which family gets +1?', suggestions: (snap.families ?? []).map((f) => f.name) }, then: (family) => { setModal(null); d({ type: 'familyScore', family, delta: 1 }) } }) },
    { id: 'roster', label: 'Paste name-tag roster (Name, Family, Team)', group: 'Setup', emoji: '📋', run: () => setModal({ kind: 'prompt', prompt: { title: 'Paste roster: one per line, "Name, Family, Team"', multiline: true }, then: (text) => { setModal(null); d({ type: 'roster', text }) } }) },
    { id: 'reset', label: 'Reset the show (new night)', group: 'Dev', emoji: '🧨', run: () => setModal({ kind: 'prompt', prompt: { title: 'Reset all scores and progress? Families are kept. Type RESET to confirm.', placeholder: 'RESET' }, then: (t) => { setModal(null); if (t.trim().toUpperCase() === 'RESET') d({ type: 'resetShow' }) } }) },
  ], [snap.segments, snap.actions, snap.stars, snap.roster, cmd, fire, d])

  const modalEl = (
    <AnimatePresence>
      {modal?.kind === 'prompt' && <PromptModal key={`p${modal.id}`} prompt={modal.prompt} compact={present && !stageView} onSubmit={modal.then} onCancel={() => setModal(null)} />}
      {modal?.kind === 'palette' && <Palette key={`pal${modal.id}`} items={palItems} onClose={() => setModal(null)} />}
      {modal?.kind === 'help' && <Help key={`h${modal.id}`} onClose={() => setModal(null)} />}
      {modal?.kind === 'scorepad' && <ScorePad key={`s${modal.id}`} snap={snap} d={d} onClose={() => setModal(null)} />}
      {modal?.kind === 'families' && <FamiliesAdmin key={`f${modal.id}`} snap={snap} d={d} onClose={() => setModal(null)} />}
    </AnimatePresence>
  )

  if (snap.rev < 0) return <div style={{ display: 'grid', placeItems: 'center', height: '100%', fontFamily: 'var(--font-d)', fontSize: 28 }}>Waiting for the host window… 🎄</div>

  if (present || stageView) {
    return (
      // Left click = exactly what Space does (opens the name picker when that's the next step); right click = back.
      // No scroll-wheel stepping: a resting hand on a wireless mouse must never award a point.
      <div style={{ height: '100%' }} onClick={(e) => { if (!fromStage(e)) return; const t = performance.now(); if (t - lastClick.current < 400) return; lastClick.current = t; const p = snap.actions?.find((a) => a.primary); if (p?.prompt) fire(p); else cmd.advance() }} onContextMenu={(e) => { e.preventDefault(); if (!fromStage(e)) return; cmd.back() }}
        className={modal?.kind === 'prompt' && modal.prompt.grid ? 'picking' : undefined} data-testid="present">
        <PressCtx.Provider value={stageView ? null : press}><Stage snap={snap} overlay={overlay} audible host={!stageView} /></PressCtx.Provider>
        <AnimatePresence>{peek && <Peek key="peek" snap={snap} fire={fire} onClose={() => setPeek(false)} onBack={cmd.back} onNext={cmd.advance} d={d} onScorePad={() => setModal({ kind: 'scorepad' })} />}</AnimatePresence>
        {modalEl}
      </div>
    )
  }
  return (<><Console snap={snap} overlay={overlay} stageOpen={stageOpen} muted={muted} fire={fire} cmd={cmd} d={d} onFamilies={() => setModal({ kind: 'families' })} onScorePad={() => setModal({ kind: 'scorepad' })} />{modalEl}</>)
}

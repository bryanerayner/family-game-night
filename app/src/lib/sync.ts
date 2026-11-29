import type { Command, Engine, Snapshot } from '../contract'

/**
 * Two-window mode: the HOST window owns the real engine and mirrors every
 * snapshot to a STAGE window (the projector) over a BroadcastChannel. The
 * stage window can also send commands (so a keypress on the projector window
 * still works). Falls back gracefully if BroadcastChannel is unavailable.
 */
const NAME = 'gn-stage-sync'

type Msg =
  | { t: 'snap'; snap: Snapshot }
  | { t: 'cmd'; cmd: Command }
  | { t: 'hello' }
  | { t: 'alive' }

function open(): BroadcastChannel | null {
  try { return new BroadcastChannel(NAME) } catch { return null }
}

/** Host side: mirror snapshots, accept remote commands, track stage presence. */
export function hostBridge(engine: Engine, onPresence: (present: boolean) => void): () => void {
  const ch = open(); if (!ch) return () => {}
  let lastAlive = 0
  const send = () => ch.postMessage({ t: 'snap', snap: engine.getSnapshot() } satisfies Msg)
  const unsub = engine.subscribe(send)
  ch.onmessage = (e: MessageEvent<Msg>) => {
    if (e.data.t === 'cmd') engine.dispatch(e.data.cmd)
    if (e.data.t === 'hello') { lastAlive = Date.now(); send(); onPresence(true) }
    if (e.data.t === 'alive') { if (!lastAlive) send(); lastAlive = Date.now(); onPresence(true) }
  }
  send() // a projector window opened first (e.g. restored tabs) syncs at once
  const iv = setInterval(() => { if (lastAlive && Date.now() - lastAlive > 3500) { lastAlive = 0; onPresence(false) } }, 1000)
  return () => { unsub(); clearInterval(iv); ch.close() }
}

/** Stage side: an Engine whose state lives in the host window. */
export function remoteEngine(): Engine {
  const ch = open()
  let snap: Snapshot | null = null
  const listeners = new Set<() => void>()
  const placeholder = { rev: -1 } as Snapshot
  if (ch) {
    ch.onmessage = (e: MessageEvent<Msg>) => {
      if (e.data.t === 'snap') { snap = e.data.snap; listeners.forEach((l) => l()) }
    }
    ch.postMessage({ t: 'hello' } satisfies Msg)
    // Keep saying hello until the host answers, so opening the projector first still syncs.
    setInterval(() => ch.postMessage({ t: snap ? 'alive' : 'hello' } satisfies Msg), snap ? 1500 : 700)
  }
  return {
    getSnapshot: () => snap ?? placeholder,
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l) },
    dispatch: (cmd) => ch?.postMessage({ t: 'cmd', cmd } satisfies Msg),
  }
}

/* ---- Shared projector overlay (board / blackout) so either window can toggle ---- */
export interface Overlay { board: boolean; black: boolean; theme?: string }
const UI = 'gn-ui-sync'
export function overlayStore() {
  let saved: string | undefined
  try { saved = localStorage.getItem('gamenight:theme') ?? undefined } catch { /* private mode */ }
  let state: Overlay = { board: false, black: false, theme: saved }
  const ls = new Set<() => void>()
  let ch: BroadcastChannel | null = null
  try { ch = new BroadcastChannel(UI) } catch { /* single window only */ }
  if (ch) ch.onmessage = (e: MessageEvent<Overlay>) => { state = e.data; ls.forEach((l) => l()) }
  return {
    get: () => state,
    set: (patch: Partial<Overlay>) => { state = { ...state, ...patch }; if ('theme' in patch) { try { if (patch.theme) localStorage.setItem('gamenight:theme', patch.theme); else localStorage.removeItem('gamenight:theme') } catch { /* ignore */ } } ch?.postMessage(state); ls.forEach((l) => l()) },
    subscribe: (l: () => void) => { ls.add(l); return () => ls.delete(l) },
  }
}

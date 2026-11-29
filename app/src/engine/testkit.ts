import type { Command, Engine, HostAction } from '../contract'
import library from '../../content/library.json'
import { createEngine } from './engine'
import { resolveShow, type ResolvedShow } from './schema'
import { loadAll } from './shows'

export const memStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), _m: m }
}

/** mulberry32: small seeded PRNG so fuzz failures are reproducible. */
export const seeded = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

export const bundledShow = (): ResolvedShow => { const s = loadAll().find((l) => l.ok); if (!s || !s.ok) throw new Error('no valid show'); return s.show }

/** A show containing EVERY library segment once, so tests cover games the 2026 plan doesn't use. */
export function fullLibraryShow(): ResolvedShow {
  const base = bundledShow()
  const ids = Object.keys((library as { segments: Record<string, unknown> }).segments)
  return resolveShow({ id: 'all', title: 'All', teams: base.teams, mingle: base.mingle, roster: [], families: [{ name: 'Miller', team: base.teams[0].id, members: ['Ava'] }, { name: 'Chen', team: base.teams[1].id, members: ['Ben'] }, { name: 'Harper', team: base.teams[1].id, members: ['Walt'] }], run: ids }, library)
}

export const textFor = (a: HostAction): string => (a.id === 'players' ? (a.prompt?.title.startsWith('How many') ? '4' : 'Ava, Ben, Walt') : a.id === 'who' ? 'Ava' : a.prompt?.optional ? '' : a.prompt?.suggestions?.[0] ?? 'Ava')

/** Do what a host would: press the primary action (supplying prompt text). */
export function pressPrimary(e: Engine) {
  const a = e.getSnapshot().actions.find((x) => x.primary)
  if (a?.prompt) e.dispatch({ type: 'action', id: a.id, arg: a.arg, text: textFor(a) })
  else e.dispatch({ type: 'advance' })
}

export function randomCommand(e: Engine, rnd: () => number): Command {
  const s = e.getSnapshot()
  const r = rnd()
  if (r < 0.45) { const a = s.actions[Math.floor(rnd() * s.actions.length)]; if (a) return { type: 'action', id: a.id, arg: a.arg, text: a.prompt ? textFor(a) : undefined } }
  if (r < 0.7) return { type: 'advance' }
  if (r < 0.78) return { type: 'back' }
  if (r < 0.83) return { type: 'goto', index: Math.floor(rnd() * (s.segments.length + 2)) - 1 }
  if (r < 0.88) return { type: 'score', team: s.show.teams[Math.floor(rnd() * 2)].id, delta: Math.floor(rnd() * 7) - 3 }
  if (r < 0.9) return { type: 'winner', name: ['Ava', 'Ben', 'Zed'][Math.floor(rnd() * 3)] }
  if (r < 0.92) return { type: 'timer', op: (['toggle', 'reset', 'cycle'] as const)[Math.floor(rnd() * 3)] }
  if (r < 0.94) return { type: 'cue', op: 'random-stop' }
  if (r < 0.945) return { type: 'roster', text: 'Ava, Miller, r\nBen, Chen, l\n,,' }
  if (r < 0.95) return { type: 'family', op: 'set', name: ['Miller', 'Chen', 'Nguyen'][Math.floor(rnd() * 3)], team: s.show.teams[Math.floor(rnd() * 2)].id }
  if (r < 0.953) return { type: 'family', op: 'remove', name: ['Nguyen', 'Ghost'][Math.floor(rnd() * 2)] }
  if (r < 0.958) return { type: 'person', op: rnd() < 0.7 ? 'add' : 'remove', name: ['Ava', 'Ben', 'Lin'][Math.floor(rnd() * 3)], family: ['Miller', 'Chen', 'Nguyen'][Math.floor(rnd() * 3)] }
  if (r < 0.963) return { type: 'familyScore', family: ['Miller', 'Chen', 'Reindeer'][Math.floor(rnd() * 3)], delta: Math.floor(rnd() * 5) - 2 }
  if (r < 0.966) return { type: 'clip', key: `${s.segments[s.cursor].id}:0`, patch: rnd() < 0.2 ? null : { id: 'dQw4w9WgXcQ', stop: rnd() * 20 } }
  // junk the UI should never send but must survive
  if (r < 0.98) return { type: 'action', id: 'nope-' + Math.floor(rnd() * 5), arg: rnd() < 0.5 ? 'x' : { y: 1 }, text: rnd() < 0.5 ? '' : '💥' }
  return { type: 'goto', index: Number.NaN }
}

export const mk = (show: ResolvedShow, storage: ReturnType<typeof memStorage> | null = memStorage(), seed = 1, t0 = 1_000_000) => {
  let t = t0
  const clock = { now: () => t, tick: (ms: number) => { t += ms } }
  return { engine: createEngine({ show, storage, now: clock.now, rand: seeded(seed) }), clock, storage }
}

/** Behave like a host who is stuck on Space: take the first other enabled action. */
export function pressSomething(e: Engine) {
  const before = JSON.stringify(e.getSnapshot().scene) + e.getSnapshot().cursor
  pressPrimary(e)
  const s = e.getSnapshot()
  if (JSON.stringify(s.scene) + s.cursor !== before) return
  const a = s.actions.find((x) => !x.primary && !x.disabled)
  if (a) e.dispatch({ type: 'action', id: a.id, arg: a.arg, text: a.prompt ? textFor(a) : undefined })
}

export const allShows = (): ResolvedShow[] => loadAll().flatMap((l) => (l.ok ? [l.show] : []))

/**
 * THE ENGINE. Implements the UI contract (src/contract.ts) over a validated show.
 *
 * Guarantees:
 *  - All game rules are pure reducers (src/engine/games). Time/randomness are injected.
 *  - Only the night's STATE is saved in the browser (scores, stars, progress, undo).
 *    Game/show DEFINITIONS are never saved; they ship with the build.
 *  - Nothing a host does can throw out of dispatch(): failures leave state unchanged.
 *  - Corrupt/old saved state is discarded safely (a backup copy is kept).
 */
import type { Command, Engine, Fx, HostAction, Person, Scene, Snapshot } from '../contract'
import { GAMES } from './games'
import { standings } from './games/awards'
import type { ResolvedShow } from './schema'
import type { ActionIn, Ctx, GameFx, GameModule, LogEntry } from './types'

export interface Core {
  cursor: number
  startedAt?: number
  games: Record<string, { type: string; state: unknown }>
  log: LogEntry[]
  stars: Record<string, number>
  individuals: Record<string, number>
  recent: string[]
  roster: Person[]
  timer: { totalMs: number; endsAt?: number; leftMs?: number }
  cue?: { endsAt: number }
}
export interface Saved { v: 1; showId: string; core: Core; history: Core[]; fxSeq: number }

export const TIMER_PRESETS = [30, 60, 90, 120, 180, 300]
const HISTORY_MAX = 30
const SAVE_VERSION = 1

export const freshCore = (show: ResolvedShow): Core => ({
  cursor: 0, games: {}, log: [], stars: {}, individuals: {}, recent: [], roster: show.roster.map((p) => ({ ...p })),
  timer: { totalMs: TIMER_PRESETS[0] * 1000 },
})

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Validate + repair a saved core. Returns null if it can't be trusted. */
export function sanitizeCore(raw: unknown, show: ResolvedShow): Core | null {
  if (!isObj(raw)) return null
  const base = freshCore(show)
  if (!isNum(raw.cursor) || !isObj(raw.games) || !Array.isArray(raw.log) || !isObj(raw.stars) || !isObj(raw.timer)) return null
  const teamIds = new Set(show.teams.map((t) => t.id))
  const segs = new Map(show.segments.map((s) => [s.id, s.type]))
  const games: Core['games'] = {}
  for (const [id, g] of Object.entries(raw.games)) {
    // Keep a game's state only if the segment still exists with the same type.
    if (isObj(g) && typeof g.type === 'string' && segs.get(id) === g.type && 'state' in g) games[id] = { type: g.type, state: g.state }
  }
  const log = raw.log.filter((l): l is LogEntry => isObj(l) && typeof l.team === 'string' && teamIds.has(l.team) && isNum(l.points) && typeof l.reason === 'string')
  const numRec = (r: unknown) => Object.fromEntries(Object.entries(isObj(r) ? r : {}).filter(([, v]) => isNum(v))) as Record<string, number>
  const t = raw.timer
  return {
    ...base,
    cursor: Math.max(0, Math.min(show.segments.length - 1, Math.trunc(raw.cursor))),
    startedAt: isNum(raw.startedAt) ? raw.startedAt : undefined,
    games, log, stars: numRec(raw.stars), individuals: numRec(raw.individuals),
    recent: Array.isArray(raw.recent) ? raw.recent.filter((x): x is string => typeof x === 'string').slice(0, 12) : [],
    roster: Array.isArray(raw.roster) ? raw.roster.filter((p): p is Person => isObj(p) && typeof p.name === 'string') : base.roster,
    timer: { totalMs: isNum(t.totalMs) && t.totalMs > 0 ? t.totalMs : base.timer.totalMs, endsAt: isNum(t.endsAt) ? t.endsAt : undefined, leftMs: isNum(t.leftMs) ? t.leftMs : undefined },
    cue: isObj(raw.cue) && isNum(raw.cue.endsAt) ? { endsAt: raw.cue.endsAt } : undefined,
  }
}

export const storageKey = (showId: string) => `gamenight:v${SAVE_VERSION}:${showId}`

export function loadSaved(storage: Pick<Storage, 'getItem'> | null, show: ResolvedShow): { core: Core; history: Core[]; fxSeq: number } | null {
  if (!storage) return null
  try {
    const txt = storage.getItem(storageKey(show.id)); if (!txt) return null
    const raw: unknown = JSON.parse(txt)
    if (!isObj(raw) || raw.v !== SAVE_VERSION || raw.showId !== show.id) return null
    const core = sanitizeCore(raw.core, show); if (!core) return null
    const history = (Array.isArray(raw.history) ? raw.history : []).map((h) => sanitizeCore(h, show)).filter((h): h is Core => !!h).slice(-HISTORY_MAX)
    return { core, history, fxSeq: isNum(raw.fxSeq) ? raw.fxSeq : 0 }
  } catch { return null }
}

export const scoresOf = (log: LogEntry[], teamIds: string[]) => {
  const s = Object.fromEntries(teamIds.map((t) => [t, 0])) as Record<string, number>
  for (const l of log) s[l.team] = (s[l.team] ?? 0) + l.points
  return s
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Parse "Name, Family, Team" lines. */
export function parseRoster(text: string, show: Pick<ResolvedShow, 'teams'>): Person[] {
  const find = (t: string) => { const q = t.trim().toLowerCase(); return q ? show.teams.find((x) => x.id.toLowerCase() === q || x.name.toLowerCase() === q || [x.id, ...x.name.split(/\s+/)].some((w) => w.toLowerCase().startsWith(q)))?.id : undefined }
  return text.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, family, team] = l.split(',').map((s) => s.trim())
    return { name, family: family || undefined, team: find(team ?? '') } as Person
  }).filter((p) => p.name)
}

export interface EngineOptions {
  show: ResolvedShow
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  now?: () => number
  rand?: () => number
}

export function createEngine(opts: EngineOptions): Engine & { /** test hook */ _core(): Core } {
  const { show } = opts
  const now = opts.now ?? (() => Date.now())
  const rand = opts.rand ?? (() => Math.random())
  const storage = opts.storage === undefined ? safeLocalStorage() : opts.storage
  const teamIds = show.teams.map((t) => t.id)

  const saved = loadSaved(storage, show)
  let core: Core = saved?.core ?? freshCore(show)
  let history: Core[] = saved?.history ?? []
  let fxSeq = saved?.fxSeq ?? 0
  let fxBuf: Fx[] = []
  let rev = 0
  let snap: Snapshot
  let cueTimer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  const seg = (i = core.cursor) => show.segments[i]
  const mod = (i = core.cursor): GameModule<any, any> => GAMES[seg(i).type]
  const ctx = (r = 0): Ctx => ({ now: now(), rand: r, teams: show.teams, scores: scoresOf(core.log, teamIds), stars: core.stars, log: core.log, roster: core.roster, recent: core.recent, mingle: show.mingle })

  function ensureGame(c: Core, i: number) {
    const s = show.segments[i]; const g = c.games[s.id]
    if (!g || g.type !== s.type) c.games[s.id] = { type: s.type, state: GAMES[s.type].init(s, { ...ctx(), scores: scoresOf(c.log, teamIds), log: c.log, stars: c.stars, roster: c.roster, recent: c.recent }) }
  }
  ensureGame(core, core.cursor)

  const emit = (f: Omit<Fx, 'id'>) => { fxBuf = [...fxBuf.slice(-11), { ...f, id: ++fxSeq }] }

  /** Apply game effects to core + the UI fx stream. */
  function applyFx(list: GameFx[] | undefined, segId: string) {
    for (const f of list ?? []) {
      switch (f.t) {
        case 'score':
          if (!teamIds.includes(f.team) || !Number.isFinite(f.points) || f.points === 0) break
          core.log = [...core.log, { team: f.team, points: f.points, reason: f.reason, who: f.who, seg: segId }]
          emit({ kind: 'score', team: f.team, points: f.points }); break
        case 'player': {
          core.individuals = { ...core.individuals, [f.name]: (core.individuals[f.name] ?? 0) + f.points }
          // Catalog rule: 1 family star for each player who scored.
          const fam = f.points > 0 ? core.roster.find((p) => p.name.toLowerCase() === f.name.toLowerCase())?.family : undefined
          if (fam) core.stars = { ...core.stars, [fam]: (core.stars[fam] ?? 0) + 1 }
          break
        }
        case 'played': core.recent = [...f.names.slice().reverse(), ...core.recent.filter((r) => !f.names.includes(r))].slice(0, 12); break
        case 'sfx': emit({ kind: 'sfx', name: f.name }); break
        case 'confetti': emit({ kind: 'confetti', team: f.team }); break
        case 'toast': emit({ kind: 'toast', text: f.text }); break
        case 'shake': emit({ kind: 'shake' }); break
      }
    }
  }

  const pushHistory = () => { history = [...history, clone(core)].slice(-HISTORY_MAX) }

  function persist() {
    if (!storage) return
    try { storage.setItem(storageKey(show.id), JSON.stringify({ v: SAVE_VERSION, showId: show.id, core, history, fxSeq } satisfies Saved)) } catch { /* private mode / quota: keep running */ }
  }

  function build(): Snapshot {
    const c = ctx(); const s = seg(); const g = mod(); const st = core.games[s.id].state
    let scene: Scene; let actions: HostAction[]; let hint: string | undefined
    try { scene = g.scene(st, s, c) } catch { scene = { type: 'hero', title: 'Oops, hang tight!', lede: 'Press ← to undo, or ] to skip this game.' } }
    try { actions = g.actions(st, s, c) } catch { actions = [] }
    try { hint = g.hint?.(st, s, c) } catch { hint = undefined }
    const nextSeg = show.segments[core.cursor + 1]
    const elapsed = core.startedAt ? Math.max(0, Math.floor((c.now - core.startedAt) / 1000)) : 0
    const planned = show.segments.slice(0, core.cursor).reduce((n, x) => n + (x.minutes ?? 0) * 60, 0)
    const t = core.timer
    const cueFired = core.cue ? c.now >= core.cue.endsAt : false
    return {
      rev: ++rev,
      show: { id: show.id, title: show.title, subtitle: show.subtitle, teams: show.teams },
      segments: show.segments.map((x, i) => ({ id: x.id, title: x.title, kind: x.kind, emoji: x.emoji, minutes: x.minutes, who: x.who, optional: x.optional, visited: i < core.cursor })),
      cursor: core.cursor, notes: s.notes, hint, scene, actions,
      scores: c.scores, stars: { ...core.stars }, roster: core.roster, recent: core.recent,
      helpers: (() => { for (let k = core.cursor + 1; k < Math.min(show.segments.length, core.cursor + 4); k++) { const h = show.segments[k].helpers; if (h) return `For “${show.segments[k].title}”:\n${h}` } return undefined })(), next: nextSeg ? { title: nextSeg.title, props: nextSeg.props, emoji: nextSeg.emoji } : undefined,
      cue: core.cue ? { label: cueFired ? '🔔 STOP THE MUSIC NOW!' : 'Armed: stop the music in 5–10 s (hidden from the room)', endsAt: core.cue.endsAt, fired: cueFired } : undefined,
      pacing: core.startedAt ? { elapsedSeconds: elapsed, offsetSeconds: elapsed - planned } : undefined,
      timer: t.endsAt !== undefined || t.leftMs !== undefined ? { endsAt: t.endsAt, leftMs: t.leftMs, totalMs: t.totalMs } : undefined,
      canBack: history.length > 0 || core.cursor > 0,
      fx: fxBuf, log: core.log.map((l) => ({ team: l.team, points: l.points, reason: l.reason })),
    }
  }

  function publish() {
    snap = build(); persist()
    if (cueTimer) clearTimeout(cueTimer)
    if (core.cue && core.cue.endsAt > now()) cueTimer = setTimeout(() => { snap = build(); listeners.forEach((l) => l()) }, core.cue.endsAt - now() + 20)
    listeners.forEach((l) => l())
  }

  const go = (i: number) => {
    if (!Number.isFinite(i)) return
    const next = Math.max(0, Math.min(show.segments.length - 1, i))
    if (next === core.cursor) return
    core.cursor = next
    if (next > 0 && !core.startedAt) core.startedAt = now()
    ensureGame(core, next)
    emit({ kind: 'sfx', name: 'whoosh' })
  }

  function runAction(act: ActionIn) {
    const s = seg(); const g = mod(); const before = core.games[s.id].state
    const res = g.reduce(before, act, s, ctx(rand()))
    const scored = (res.fx ?? []).some((f) => f.t === 'score' || f.t === 'player')
    if (res.state === before && !scored) { applyFx(res.fx, s.id); return false } // no-op: only toasts/sounds
    pushHistory()
    core.games = { ...core.games, [s.id]: { type: s.type, state: res.state } }
    applyFx(res.fx, s.id)
    return true
  }

  function dispatchInner(cmd: Command) {
    switch (cmd.type) {
      case 'advance': {
        const s = seg(); const g = mod(); const st = core.games[s.id].state; const c = ctx()
        if (g.done(st, s)) {
          if (core.cursor >= show.segments.length - 1) { emit({ kind: 'toast', text: 'That’s the end of the show 🎄' }); return }
          pushHistory(); go(core.cursor + 1); return
        }
        const prim = g.actions(st, s, c).find((a: HostAction) => a.primary)
        if (!prim) return
        if (prim.disabled) { emit({ kind: 'toast', text: seg().type === 'contest' ? 'Pick the players first 👆' : 'Not yet!' }); return }
        runAction({ id: prim.id, arg: prim.arg })
        return
      }
      case 'back': {
        const prev = history[history.length - 1]
        if (prev) { history = history.slice(0, -1); core = prev; ensureGame(core, core.cursor); emit({ kind: 'toast', text: '↶ Undone' }); return }
        if (core.cursor > 0) go(core.cursor - 1)
        return
      }
      case 'goto': pushHistory(); go(cmd.index); return
      case 'action': runAction({ id: cmd.id, arg: cmd.arg, text: cmd.text }); return
      case 'score': {
        if (!teamIds.includes(cmd.team) || !isNum(cmd.delta) || cmd.delta === 0) return
        pushHistory(); applyFx([{ t: 'score', team: cmd.team, points: cmd.delta, reason: cmd.reason ?? 'Manual adjustment' }, { t: 'sfx', name: cmd.delta > 0 ? 'ding' : 'wrong' }], seg().id); return
      }
      case 'star': {
        const f = cmd.family.trim(); if (!f) return
        pushHistory(); core.stars = { ...core.stars, [f]: Math.max(0, (core.stars[f] ?? 0) + (cmd.delta ?? 1)) }; emit({ kind: 'sfx', name: 'ding' }); return
      }
      case 'winner': {
        const name = cmd.name.trim(); if (!name) return
        pushHistory()
        const family = cmd.family ?? core.roster.find((p) => p.name.toLowerCase() === name.toLowerCase())?.family
        core.recent = [name, ...core.recent.filter((r) => r !== name)].slice(0, 12)
        if (family) core.stars = { ...core.stars, [family]: (core.stars[family] ?? 0) + 1 }
        emit({ kind: 'toast', text: family ? `🏆 ${name}! ⭐ for ${family}. Pick a prize!` : `🏆 ${name}! Pick a prize!` }); emit({ kind: 'confetti' }); emit({ kind: 'sfx', name: 'win' }); return
      }
      case 'roster': { pushHistory(); core.roster = parseRoster(cmd.text, show); emit({ kind: 'toast', text: `📋 ${core.roster.length} people loaded` }); return }
      case 'cue': {
        if (cmd.op === 'cancel') { core.cue = undefined; return }
        const lo = cmd.minSec ?? 5, hi = Math.max(lo, cmd.maxSec ?? 10)
        core.cue = { endsAt: now() + Math.round((lo + rand() * (hi - lo)) * 1000) }; return
      }
      case 'timer': {
        const t = core.timer; const n = now()
        if (cmd.op === 'cycle') { const i = TIMER_PRESETS.indexOf(Math.round(t.totalMs / 1000)); core.timer = { totalMs: TIMER_PRESETS[(i + 1) % TIMER_PRESETS.length] * 1000, leftMs: TIMER_PRESETS[(i + 1) % TIMER_PRESETS.length] * 1000 }; return }
        if (cmd.op === 'reset') { core.timer = { totalMs: t.totalMs, leftMs: t.totalMs }; return }
        if (t.endsAt !== undefined) core.timer = { totalMs: t.totalMs, leftMs: Math.max(0, t.endsAt - n) }
        else core.timer = { totalMs: t.totalMs, endsAt: n + (t.leftMs && t.leftMs > 0 ? t.leftMs : t.totalMs) }
        return
      }
      case 'resetShow': {
        try { storage?.setItem(storageKey(show.id) + ':backup', JSON.stringify({ v: SAVE_VERSION, showId: show.id, core, history: [], fxSeq } satisfies Saved)) } catch { /* ignore */ }
        core = freshCore(show); history = []; ensureGame(core, 0); return
      }
    }
  }

  function dispatch(cmd: Command) {
    const backup = { core: clone(core), history: history.slice(), fxBuf: fxBuf.slice() }
    try { dispatchInner(cmd) } catch (e) {
      // Never let a bug blank the screen mid-party: restore and tell the host.
      core = backup.core; history = backup.history; fxBuf = backup.fxBuf
      emit({ kind: 'toast', text: 'Hmm, that didn’t work. Nothing changed.' })
      if (typeof console !== 'undefined') console.error('[engine] dispatch failed', cmd, e)
    }
    publish()
  }

  snap = build()
  persist()
  return {
    getSnapshot: () => snap,
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l) } },
    dispatch,
    _core: () => core,
  }
}

function safeLocalStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

export { standings }

/**
 * THE ENGINE. Implements the UI contract (src/contract.ts) over a validated show.
 *
 * SCORING (one clear regime):
 *  - FAMILY POINTS are the main leaderboard.
 *      trivia right answer ............ +1 to the answering family (families take fair turns)
 *      Remember Me .................... +1 to the family that remembered (not the person's own)
 *      a game won by your TEAM ........ +1 to EVERY family on that team (finale: +3)
 *  - TEAM WINS are counted separately (Reindeer 5 - 4 Snow Leopards).
 *  - Families belong to one team; people belong to a family. Added on game day.
 *
 * Guarantees: pure game reducers, injected time/randomness; only STATE is saved in
 * the browser (never definitions); dispatch() never throws; bad saves are repaired.
 */
import type { Command, Engine, FamilyRow, Fx, HostAction, Person, Scene, Snapshot, StandingsScene } from '../contract'
import { GAMES } from './games'
import { standings, familyTotals } from './games/awards'
import type { ResolvedShow } from './schema'
import type { ActionIn, ClipOverride, Ctx, Family, GameFx, GameModule, LogEntry, PersonT } from './types'

export const FAMILY_EMOJI = ['🎅', '🤶', '⛄', '🦌', '🎁', '🍪', '🔔', '⭐', '🎄', '🕯️', '🧦', '🍭', '❄️', '🛷', '🧸', '🎶']

export interface Core {
  cursor: number
  startedAt?: number
  games: Record<string, { type: string; state: unknown }>
  log: LogEntry[]
  families: Family[]
  people: PersonT[]
  roster: Person[]
  recent: string[]
  turns: Record<string, number>
  clips: Record<string, ClipOverride>
  timer: { totalMs: number; endsAt?: number; leftMs?: number }
  cue?: { endsAt: number }
  /** Totals when the current segment started (for the "between rounds" standings). */
  segStart?: { fam: Record<string, number>; wins: Record<string, number> }
  /** Showing standings after a game, before moving on. */
  interstitial?: { fam: Record<string, number>; wins: Record<string, number>; headline?: string }
  /** Totals at the last standings screen (board segments animate from here). */
  lastBoard?: { fam: Record<string, number>; wins: Record<string, number> }
}
export interface Saved { v: 2; showId: string; core: Core; history: Core[]; fxSeq: number }

export const TIMER_PRESETS = [30, 60, 90, 120, 180, 300]
const HISTORY_MAX = 30
const SAVE_VERSION = 2
/** Segments that are scored games (standings appear after them). */
// Remember Me follows a trivia round that just showed the standings: no second standings screen.
const SCORED = new Set(['quiz', 'contest', 'elimination', 'race'])

/** Next unused family emoji, never a team's mascot (a Snow Leopards family shouldn't wear the Reindeer). */
const pickEmoji = (taken: Family[], show?: Pick<ResolvedShow, 'teams'>) => { const avoid = new Set((show?.teams ?? []).map((t) => t.emoji)); const ok = FAMILY_EMOJI.filter((e) => !avoid.has(e)); return ok.find((e) => !taken.some((f) => f.emoji === e)) ?? ok[taken.length % ok.length] }

export function freshCore(show: ResolvedShow): Core {
  const families: Family[] = []
  const people: PersonT[] = []
  for (const f of show.families ?? []) { families.push({ name: f.name, team: f.team, emoji: pickEmoji(families, show) }); for (const m of f.members) people.push({ name: m, family: f.name }) }
  return { cursor: 0, games: {}, log: [], families, people, roster: show.roster.map((p) => ({ ...p })), recent: [], turns: {}, clips: {}, timer: { totalMs: TIMER_PRESETS[0] * 1000 } }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const numRec = (r: unknown) => Object.fromEntries(Object.entries(isObj(r) ? r : {}).filter(([, v]) => isNum(v))) as Record<string, number>

/** Validate + repair a saved core. Returns null if it can't be trusted. */
export function sanitizeCore(raw: unknown, show: ResolvedShow): Core | null {
  if (!isObj(raw)) return null
  const base = freshCore(show)
  if (!isNum(raw.cursor) || !isObj(raw.games) || !Array.isArray(raw.log) || !isObj(raw.timer)) return null
  const teamIds = new Set(show.teams.map((t) => t.id))
  const segs = new Map(show.segments.map((s) => [s.id, s.type]))
  const games: Core['games'] = {}
  for (const [id, g] of Object.entries(raw.games)) if (isObj(g) && typeof g.type === 'string' && segs.get(id) === g.type && 'state' in g) games[id] = { type: g.type, state: g.state }
  const families: Family[] = Array.isArray(raw.families) ? raw.families.filter((f): f is Family => isObj(f) && isStr(f.name) && isStr(f.team) && teamIds.has(f.team)).map((f) => ({ name: f.name, team: f.team, emoji: isStr(f.emoji) ? f.emoji : '🎄' })) : base.families
  const famNames = new Set(families.map((f) => f.name))
  const people: PersonT[] = Array.isArray(raw.people) ? raw.people.filter((p): p is PersonT => isObj(p) && isStr(p.name) && isStr(p.family) && famNames.has(p.family)) : base.people
  const log = raw.log.filter((l): l is LogEntry => isObj(l) && isNum(l.points) && typeof l.reason === 'string' && ((l.kind === 'family' && isStr(l.family)) || (l.kind === 'win' && isStr(l.team) && teamIds.has(l.team))))
  const t = raw.timer
  const snap = (x: unknown) => (isObj(x) ? { fam: numRec(x.fam), wins: numRec(x.wins), ...(isStr(x.headline) ? { headline: x.headline } : {}) } : undefined)
  const clips: Record<string, ClipOverride> = {}
  if (isObj(raw.clips)) for (const [k, v] of Object.entries(raw.clips)) if (isObj(v)) clips[k] = { id: isStr(v.id) ? v.id : undefined, start: isNum(v.start) ? v.start : undefined, stop: isNum(v.stop) ? v.stop : undefined, end: isNum(v.end) ? v.end : undefined }
  return {
    ...base,
    cursor: Math.max(0, Math.min(show.segments.length - 1, Math.trunc(raw.cursor))),
    startedAt: isNum(raw.startedAt) ? raw.startedAt : undefined,
    games, log, families, people,
    roster: Array.isArray(raw.roster) ? raw.roster.filter((p): p is Person => isObj(p) && typeof p.name === 'string') : base.roster,
    recent: Array.isArray(raw.recent) ? raw.recent.filter((x): x is string => typeof x === 'string').slice(0, 12) : [],
    turns: numRec(raw.turns), clips,
    timer: { totalMs: isNum(t.totalMs) && t.totalMs > 0 ? t.totalMs : base.timer.totalMs, endsAt: isNum(t.endsAt) ? t.endsAt : undefined, leftMs: isNum(t.leftMs) ? t.leftMs : undefined },
    cue: isObj(raw.cue) && isNum(raw.cue.endsAt) ? { endsAt: raw.cue.endsAt } : undefined,
    segStart: snap(raw.segStart), interstitial: snap(raw.interstitial), lastBoard: snap(raw.lastBoard),
  }
}

export const storageKey = (showId: string) => `gamenight:v${SAVE_VERSION}:${showId}`
/** Last game-day roster, shared across shows that use the same teams (e.g. lineup variants). */
export const ROSTER_KEY = 'gamenight:roster'

/** A fresh show with no families of its own borrows the last roster if its teams match. */
export function carryRoster(storage: Pick<Storage, 'getItem'> | null, show: ResolvedShow, base: Core): Core {
  if (!storage || base.families.length) return base
  try {
    const raw: unknown = JSON.parse(storage.getItem(ROSTER_KEY) ?? 'null')
    if (!isObj(raw) || !Array.isArray(raw.teams)) return base
    const want = show.teams.map((t) => t.id).sort().join('|')
    if ([...raw.teams].map(String).sort().join('|') !== want) return base
    const c = sanitizeCore({ cursor: 0, games: {}, log: [], timer: {}, families: raw.families, people: raw.people }, show)
    return c && c.families.length ? { ...base, families: c.families, people: c.people } : base
  } catch { return base }
}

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

export const teamWinsOf = (log: LogEntry[], teamIds: string[]) => {
  const s = Object.fromEntries(teamIds.map((t) => [t, 0])) as Record<string, number>
  for (const l of log) if (l.kind === 'win') s[l.team] = (s[l.team] ?? 0) + 1
  return s
}
/** Back-compat name used by older tests/UI: team "score" = games won. */
export const scoresOf = teamWinsOf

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

export function createEngine(opts: EngineOptions): Engine & { _core(): Core } {
  const { show } = opts
  const now = opts.now ?? (() => Date.now())
  const rand = opts.rand ?? (() => Math.random())
  const storage = opts.storage === undefined ? safeLocalStorage() : opts.storage
  const teamIds = show.teams.map((t) => t.id)

  const saved = loadSaved(storage, show)
  let core: Core = saved?.core ?? carryRoster(storage, show, freshCore(show))
  let history: Core[] = saved?.history ?? []
  let fxSeq = saved?.fxSeq ?? 0
  let fxBuf: Fx[] = []
  let rev = 0
  let snap: Snapshot
  let cueTimer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  const seg = (i = core.cursor) => show.segments[i]
  const mod = (i = core.cursor): GameModule<any, any> => GAMES[seg(i).type]
  /** No families set up yet? Each team acts as one family so nothing breaks. */
  const families = (c = core): Family[] => (c.families.length ? c.families : show.teams.map((t) => ({ name: t.name, team: t.id, emoji: t.emoji, pseudo: true })))
  const famTotals = (c = core) => familyTotals({ families: families(c), log: c.log })
  const totals = (c = core) => ({ fam: famTotals(c), wins: teamWinsOf(c.log, teamIds) })
  const ctx = (r = 0, c = core): Ctx => ({
    now: now(), rand: r, teams: show.teams, scores: teamWinsOf(c.log, teamIds), stars: famTotals(c), log: c.log, roster: c.roster,
    recent: c.recent, mingle: show.mingle, families: families(c), people: c.people, turns: c.turns, clips: c.clips, segId: show.segments[c.cursor].id,
  })

  function ensureGame(c: Core, i: number) {
    const s = show.segments[i]; const g = c.games[s.id]
    if (!g || g.type !== s.type) c.games[s.id] = { type: s.type, state: GAMES[s.type].init(s, ctx(0, { ...c, cursor: i })) }
  }
  ensureGame(core, core.cursor)
  core.segStart ??= totals()

  const emit = (f: Omit<Fx, 'id'>) => { fxBuf = [...fxBuf.slice(-11), { ...f, id: ++fxSeq }] }

  function addFamilyPoints(family: string, points: number, reason: string, segId: string, who?: string, spot?: string) {
    if (!Number.isFinite(points) || points === 0) return
    core.log = [...core.log, { kind: 'family', family, points, reason, who, seg: segId, ...(spot ? { spot } : {}) }]
    const f = families().find((x) => x.name === family)
    emit({ kind: 'family', name: `${f?.emoji ?? ''} ${family}`.trim(), points, team: f?.team })
  }

  function applyFx(list: GameFx[] | undefined, segId: string) {
    for (const f of list ?? []) {
      switch (f.t) {
        case 'teamWin': {
          if (!teamIds.includes(f.team)) break
          core.log = [...core.log, { kind: 'win', team: f.team, points: f.points, reason: f.reason, seg: segId }]
          emit({ kind: 'score', team: f.team, points: 1 })
          for (const fam of families().filter((x) => x.team === f.team)) addFamilyPoints(fam.name, f.points, `${f.reason}: team win`, segId)
          break
        }
        case 'family': if (families().some((x) => x.name === f.family)) addFamilyPoints(f.family, f.points, f.reason, segId, f.who, f.spot); break
        case 'turn': core.turns = { ...core.turns, [f.family]: (core.turns[f.family] ?? 0) + 1 }; break
        case 'played': core.recent = [...f.names, ...core.recent.filter((r) => !f.names.includes(r))].slice(0, 12); break
        case 'sfx': emit({ kind: 'sfx', name: f.name }); break
        case 'confetti': emit({ kind: 'confetti', team: f.team }); break
        case 'toast': emit({ kind: 'toast', text: f.text, host: f.host }); break
        case 'shake': emit({ kind: 'shake' }); break
      }
    }
  }

  const pushHistory = () => { history = [...history, clone(core)].slice(-HISTORY_MAX) }

  function persist() {
    if (!storage) return
    try { storage.setItem(storageKey(show.id), JSON.stringify({ v: SAVE_VERSION, showId: show.id, core, history, fxSeq } satisfies Saved)) } catch { /* private mode / quota */ }
    if (core.families.length) try { storage.setItem(ROSTER_KEY, JSON.stringify({ teams: teamIds, families: core.families, people: core.people })) } catch { /* ignore */ }
  }

  function standingsScene(prev: { fam: Record<string, number>; wins: Record<string, number> }, title: string, eyebrow?: string, headline?: string): StandingsScene {
    const fam = famTotals(); const fams = families()
    const now: FamilyRow[] = fams.map((f, i) => ({ n: i + 1, name: f.name, emoji: f.emoji, team: f.team, points: fam[f.name] ?? 0 })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    return { type: 'standings', title, eyebrow, now, prev: prev.fam, teamWins: teamWinsOf(core.log, teamIds), prevTeamWins: prev.wins, headline }
  }

  /** What Space will actually do next, in words. */
  function nextLabel() { const n = show.segments[core.cursor + 1]; return n ? `Next: ${n.title} ▶` : 'That’s the end of the show 🎄' }
  function willShowStandings() {
    const s = seg(); const st = core.games[s.id].state
    return mod().done(st, s) && SCORED.has(s.type) && !!core.segStart && changed(core.segStart, totals())
  }
  /** Every 'next' button says where it goes; a step that needs a choice says so instead of a dead Space. */
  function labelActions(list: HostAction[]): HostAction[] {
    const last = core.cursor >= show.segments.length - 1
    // Only the button that LEAVES the game is relabelled; in-game "Next question ▶" etc. keep their own words.
    const s = seg(); const leaving = mod().done(core.games[s.id].state, s)
    const out = list.map((a) => (a.id === 'next' && a.primary && leaving ? (willShowStandings() ? { ...a, label: 'See the standings ▶' } : { ...a, label: nextLabel(), disabled: last || a.disabled }) : a))
    if (out.length && !out.some((a) => a.primary)) out.unshift({ id: 'choose', label: '👇 Choose below (press its number)', keys: [], tone: 'primary', primary: true, big: true, disabled: true })
    return out
  }

  function build(): Snapshot {
    const c = ctx(); const s = seg(); const g = mod(); const st = core.games[s.id].state
    let scene: Scene; let actions: HostAction[]; let hint: string | undefined
    if (core.interstitial) {
      scene = standingsScene(core.interstitial, 'The Standings', s.title, core.interstitial.headline)
      actions = [{ id: 'next', label: nextLabel(), keys: [' ', 'enter', 'arrowright', 'pagedown'], tone: 'primary', primary: true, big: true, disabled: core.cursor >= show.segments.length - 1 }]
      hint = 'Standings after this game. Read out who moved up!'
    } else {
      try { scene = g.scene(st, s, c) } catch { scene = { type: 'hero', title: 'Oops, hang tight!', lede: 'Press ← to undo, or ] to skip this game.' } }
      if (scene.type === 'board') scene = standingsScene(core.lastBoard ?? { fam: {}, wins: {} }, scene.title, scene.eyebrow)
      try { actions = labelActions(g.actions(st, s, c)) } catch { actions = [] }
      try { hint = g.hint?.(st, s, c) } catch { hint = undefined }
    }
    const nextSeg = show.segments[core.cursor + 1]
    const elapsed = core.startedAt ? Math.max(0, Math.floor((c.now - core.startedAt) / 1000)) : 0
    const planned = show.segments.slice(0, core.cursor).reduce((n, x) => n + (x.minutes ?? 0) * 60, 0)
    const t = core.timer
    const cueFired = core.cue ? c.now >= core.cue.endsAt : false
    const fam = famTotals()
    return {
      rev: ++rev,
      show: { id: show.id, title: show.title, subtitle: show.subtitle, teams: show.teams, theme: show.theme, decor: show.decor },
      segments: show.segments.map((x, i) => ({ id: x.id, title: x.title, kind: x.kind, emoji: x.emoji, minutes: x.minutes, who: x.who, optional: x.optional, visited: i < core.cursor })),
      cursor: core.cursor, notes: s.notes, hint, scene, actions,
      scores: teamWinsOf(core.log, teamIds), stars: fam, roster: core.roster, recent: core.recent,
      families: families().map((f, i) => ({ n: i + 1, name: f.name, emoji: f.emoji, team: f.team, points: fam[f.name] ?? 0, members: core.people.filter((p) => p.family === f.name).map((p) => p.name) })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)),
      helpers: (() => { for (let k = core.cursor + 1; k < Math.min(show.segments.length, core.cursor + 4); k++) { const h = show.segments[k].helpers; if (h) return `For “${show.segments[k].title}”:\n${h}` } return undefined })(),
      next: nextSeg ? { title: nextSeg.title, props: nextSeg.props, emoji: nextSeg.emoji } : undefined,
      cue: core.cue ? { label: cueFired ? '🔔 STOP THE MUSIC NOW!' : 'Armed: stop the music in 5–10 s (hidden from the room)', endsAt: core.cue.endsAt, fired: cueFired } : undefined,
      pacing: core.startedAt ? { elapsedSeconds: elapsed, offsetSeconds: elapsed - planned } : undefined,
      timer: t.endsAt !== undefined || t.leftMs !== undefined ? { endsAt: t.endsAt, leftMs: t.leftMs, totalMs: t.totalMs } : undefined,
      canBack: history.length > 0 || core.cursor > 0,
      fx: fxBuf,
      log: core.log.map((l) => (l.kind === 'win' ? { team: l.team, points: 1, reason: `WIN: ${l.reason}` } : { team: families().find((f) => f.name === l.family)?.team ?? '', points: l.points, reason: `${l.family}: ${l.reason}` })),
    }
  }

  function publish() {
    snap = build(); persist()
    if (cueTimer) clearTimeout(cueTimer)
    if (core.cue && core.cue.endsAt > now()) cueTimer = setTimeout(() => { snap = build(); listeners.forEach((l) => l()) }, core.cue.endsAt - now() + 20)
    listeners.forEach((l) => l())
  }

  const leaveBoard = () => { if (core.interstitial || seg().type === 'board') core.lastBoard = totals() }
  const go = (i: number) => {
    if (!Number.isFinite(i)) return
    const next = Math.max(0, Math.min(show.segments.length - 1, i))
    if (next === core.cursor && !core.interstitial) return
    leaveBoard()
    core.interstitial = undefined
    core.cursor = next
    if (next > 0 && !core.startedAt) core.startedAt = now()
    ensureGame(core, next)
    core.segStart = totals()
    emit({ kind: 'sfx', name: 'whoosh' })
  }

  function runAction(act: ActionIn) {
    if (core.interstitial) return
    const s = seg(); const g = mod(); const before = core.games[s.id].state
    const res = g.reduce(before, act, s, ctx(rand()))
    const scored = (res.fx ?? []).some((f) => f.t === 'teamWin' || f.t === 'family' || f.t === 'turn' || f.t === 'played')
    if (res.state === before && !scored) { applyFx(res.fx, s.id); return }
    pushHistory()
    core.games = { ...core.games, [s.id]: { type: s.type, state: res.state } }
    applyFx(res.fx, s.id)
  }

  const changed = (a: { fam: Record<string, number>; wins: Record<string, number> }, b: typeof a) => JSON.stringify(a) !== JSON.stringify(b)
  const headlineFor = (segId: string) => {
    const w = [...core.log].reverse().find((l) => l.kind === 'win' && l.seg === segId)
    const ws = core.log.filter((l) => l.kind === 'win' && l.seg === segId)
    const tally: Record<string, number> = {}
    ws.forEach((l) => { if (l.kind === 'win') tally[l.team] = (tally[l.team] ?? 0) + 1 })
    const best = Math.max(0, ...Object.values(tally)); const top = Object.keys(tally).filter((k) => tally[k] === best)
    if (top.length > 1) return `${seg().title}: everybody scores!`
    if (top.length === 1) { const t = show.teams.find((x) => x.id === top[0]); return `${t?.emoji ?? ''} ${t?.name ?? top[0]} won ${seg().title}!` }
    if (w && w.kind === 'win') { const t = show.teams.find((x) => x.id === w.team); return `${t?.emoji ?? ''} ${t?.name ?? w.team} won ${seg().title}!` }
    return `${seg().title}: points are in!`
  }

  function dispatchInner(cmd: Command) {
    switch (cmd.type) {
      case 'advance': {
        if (core.interstitial) { pushHistory(); if (core.cursor >= show.segments.length - 1) { leaveBoard(); core.interstitial = undefined; return } go(core.cursor + 1); return }
        const s = seg(); const g = mod(); const st = core.games[s.id].state
        if (g.done(st, s)) {
          const now = totals()
          // No in-between standings when the very next slide IS the big board (it would show the same numbers twice).
          const boardNext = show.segments[core.cursor + 1]?.type === 'board'
          if (SCORED.has(s.type) && !boardNext && core.segStart && changed(core.segStart, now)) { pushHistory(); core.interstitial = { ...core.segStart, headline: headlineFor(s.id) }; emit({ kind: 'sfx', name: 'jingle' }); return }
          if (core.cursor >= show.segments.length - 1) { emit({ kind: 'toast', text: 'That’s the end of the show 🎄', host: true }); return }
          pushHistory(); go(core.cursor + 1); return
        }
        const prim = g.actions(st, s, ctx()).find((a: HostAction) => a.primary)
        if (!prim) { emit({ kind: 'toast', text: '👇 Pick one first: press its number', host: true }); return }
        if (prim.disabled) { emit({ kind: 'toast', text: 'Not yet!', host: true }); return }
        runAction({ id: prim.id, arg: prim.arg })
        return
      }
      case 'back': {
        const prev = history[history.length - 1]
        if (prev) { history = history.slice(0, -1); core = prev; ensureGame(core, core.cursor); emit({ kind: 'toast', text: '↶ Undone', host: true }); return }
        if (core.cursor > 0) go(core.cursor - 1)
        return
      }
      case 'goto': pushHistory(); go(cmd.index); return
      case 'action': runAction({ id: cmd.id, arg: cmd.arg, text: cmd.text }); return
      case 'score': {
        // Manual team-win adjust: +1 logs a win (and family points), -1 removes that team's last win.
        if (!teamIds.includes(cmd.team) || !isNum(cmd.delta) || cmd.delta === 0) return
        pushHistory()
        const tn = show.teams.find((t) => t.id === cmd.team)
        if (cmd.delta > 0) applyFx([{ t: 'teamWin', team: cmd.team, points: 1, reason: cmd.reason ?? 'Host awarded' }, { t: 'sfx', name: 'ding' }, { t: 'toast', text: `${tn?.emoji ?? ''} +1 team win for the ${tn?.name ?? cmd.team}!` }], seg().id)
        else {
          const idx = core.log.map((l) => l.kind === 'win' && l.team === cmd.team).lastIndexOf(true)
          if (idx >= 0) core.log = core.log.filter((_, i) => i !== idx)
          emit({ kind: 'sfx', name: 'wrong' })
        }
        return
      }
      case 'familyScore': {
        if (!families().some((f) => f.name === cmd.family) || !isNum(cmd.delta) || cmd.delta === 0) return
        pushHistory(); addFamilyPoints(cmd.family, cmd.delta, 'Host adjustment', seg().id); emit({ kind: 'sfx', name: cmd.delta > 0 ? 'ding' : 'wrong' }); return
      }
      case 'family': {
        const name = cmd.name.trim(); if (!name) return
        pushHistory()
        if (cmd.op === 'remove') { core.families = core.families.filter((f) => f.name !== name); core.people = core.people.filter((p) => p.family !== name); return }
        if (!teamIds.includes(cmd.team)) return
        const i = core.families.findIndex((f) => f.name.toLowerCase() === name.toLowerCase())
        if (i >= 0) core.families = core.families.map((f, k) => (k === i ? { ...f, team: cmd.team } : f))
        else core.families = [...core.families, { name, team: cmd.team, emoji: pickEmoji(core.families, show) }]
        return
      }
      case 'person': {
        const name = cmd.name.trim(); if (!name) return
        pushHistory()
        const fam = cmd.op === 'add' ? cmd.family : undefined
        const other = fam ? core.people.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.family !== fam && core.families.some((f) => f.name === fam)) : undefined
        if (other && fam) {
          // Same name, different family: keep both, labelled by family initial.
          core.people = core.people.map((p) => (p === other ? { ...p, name: `${p.name} ${p.family[0]}.` } : p))
          core.people = [...core.people, { name: `${name} ${fam[0]}.`, family: fam }]
          emit({ kind: 'toast', text: `Two ${name}s → “${name} ${other.family[0]}.” and “${name} ${fam[0]}.”`, host: true })
          return
        }
        core.people = core.people.filter((p) => p.name.toLowerCase() !== name.toLowerCase())
        if (cmd.op === 'add' && core.families.some((f) => f.name === cmd.family)) core.people = [...core.people, { name, family: cmd.family }]
        return
      }
      case 'clip': {
        const prev = core.clips[cmd.key] ?? {}
        const next = { ...core.clips }
        if (cmd.patch === null) delete next[cmd.key]
        else next[cmd.key] = { ...prev, ...Object.fromEntries(Object.entries(cmd.patch).filter(([, v]) => v !== undefined)) }
        core.clips = next; return
      }
      case 'star': {
        const f = cmd.family.trim(); if (!f) return
        if (families().some((x) => x.name === f)) { pushHistory(); addFamilyPoints(f, cmd.delta ?? 1, 'Host star', seg().id) }
        return
      }
      case 'winner': {
        const name = cmd.name.trim(); if (!name) return
        pushHistory()
        core.recent = [name, ...core.recent.filter((r) => r !== name)].slice(0, 12)
        emit({ kind: 'toast', text: `🏆 ${name}! Pick a prize!` }); emit({ kind: 'confetti' }); emit({ kind: 'sfx', name: 'win' }); return
      }
      case 'roster': {
        pushHistory()
        // "Name, Family, Team" lines also create families + people.
        const people = parseRoster(cmd.text, show)
        core.roster = people
        const split: string[] = []
        const dups: string[] = []
        for (const p of people) {
          if (!p.family) continue
          // Two people with the same name in different families: label both "Ava M." / "Ava O." so points never go astray.
          const clash = core.people.find((x) => x.name.toLowerCase() === p.name.toLowerCase() && x.family !== p.family)
          if (clash) { const old = clash.name; core.people = core.people.map((x) => (x === clash ? { ...x, name: `${old} ${x.family[0]}.` } : x)); p.name = `${p.name} ${p.family[0]}.`; dups.push(old) }
          const fam = core.families.find((f) => f.name === p.family)
          if (fam && p.team && p.team !== fam.team) split.push(`${p.name} → ${p.family}`)
          if (!core.families.some((f) => f.name === p.family)) core.families = [...core.families, { name: p.family, team: p.team ?? teamIds[core.families.length % teamIds.length], emoji: pickEmoji(core.families, show) }]
          if (!core.people.some((x) => x.name === p.name)) core.people = [...core.people, { name: p.name, family: p.family }]
        }
        // A family plays on ONE team; a conflicting team on a later line is ignored, and we say so.
        const warn = [split.length ? `⚠️ families stay on one team: ${split.slice(0, 3).join(', ')}${split.length > 3 ? '…' : ''}` : '', dups.length ? `two ${[...new Set(dups)].join(', ')}s → labelled by family` : ''].filter(Boolean).join(' · ')
        emit({ kind: 'toast', text: `📋 ${people.length} loaded${warn ? ` · ${warn}` : ''}`, host: true }); return
      }
      case 'cue': {
        if (cmd.op === 'cancel') { core.cue = undefined; return }
        const lo = cmd.minSec ?? 5, hi = Math.max(lo, cmd.maxSec ?? 10)
        core.cue = { endsAt: now() + Math.round((lo + rand() * (hi - lo)) * 1000) }; return
      }
      case 'timer': {
        const t = core.timer; const n = now()
        if (cmd.op === 'cycle') { const i = TIMER_PRESETS.indexOf(Math.round(t.totalMs / 1000)); const ms = TIMER_PRESETS[(i + 1) % TIMER_PRESETS.length] * 1000; core.timer = { totalMs: ms, leftMs: ms }; return }
        if (cmd.op === 'reset') { core.timer = { totalMs: t.totalMs, leftMs: t.totalMs }; return }
        if (t.endsAt !== undefined) core.timer = { totalMs: t.totalMs, leftMs: Math.max(0, t.endsAt - n) }
        else core.timer = { totalMs: t.totalMs, endsAt: n + (t.leftMs && t.leftMs > 0 ? t.leftMs : t.totalMs) }
        return
      }
      case 'resetShow': {
        try { storage?.setItem(storageKey(show.id) + ':backup', JSON.stringify({ v: SAVE_VERSION, showId: show.id, core, history: [], fxSeq } satisfies Saved)) } catch { /* ignore */ }
        // Keep the game-day families/people; wipe scores and progress.
        const keep = { families: core.families, people: core.people, roster: core.roster, clips: core.clips }
        core = { ...freshCore(show), ...keep }; history = []; ensureGame(core, 0); core.segStart = totals(); return
      }
    }
  }

  function dispatch(cmd: Command) {
    const backup = { core: clone(core), history: history.slice(), fxBuf: fxBuf.slice() }
    try { dispatchInner(cmd) } catch (e) {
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

import type { HostAction, Person, Scene, Team } from '../contract'

/** Two kinds of score events: a family earned points, or a team won a game. */
export type LogEntry =
  | { kind: 'family'; family: string; points: number; reason: string; who?: string; seg?: string; /** Remember Me: who was in the spotlight */ spot?: string }
  | { kind: 'win'; team: string; points: number; reason: string; seg?: string }
export interface Family { name: string; team: string; emoji: string; /** stand-in when no families are set up */ pseudo?: boolean }
export interface PersonT { name: string; family: string }
export interface ClipOverride { id?: string; start?: number; stop?: number; end?: number }
export interface MingleQ { id: string; label: string; emoji: string; prompt: string }

/** Read-only context handed to every game function. Time and randomness are injected, never read. */
export interface Ctx {
  now: number
  /** Uniform [0,1) supplied by the engine per dispatch (deterministic in tests). */
  rand: number
  teams: Team[]
  scores: Record<string, number>
  stars: Record<string, number>
  log: LogEntry[]
  roster: Person[]
  recent: string[]
  mingle: MingleQ[]
  /** Game-day families (falls back to one pseudo-family per team when none are set up). */
  families: Family[]
  people: PersonT[]
  /** How many trivia turns each family has had tonight (for fair rotation). */
  turns: Record<string, number>
  clips: Record<string, ClipOverride>
  segId: string
}

export type GameFx =
  /** A team won a game: logs the win and gives every family on that team `points`. */
  | { t: 'teamWin'; team: string; points: number; reason: string }
  | { t: 'family'; family: string; points: number; reason: string; who?: string; spot?: string }
  /** A family used a trivia turn. */
  | { t: 'turn'; family: string }
  | { t: 'sfx'; name: string }
  | { t: 'confetti'; team?: string }
  | { t: 'toast'; text: string; host?: boolean }
  | { t: 'shake' }
  | { t: 'played'; names: string[] }

export interface ActionIn { id: string; arg?: unknown; text?: string }
export interface Result<S> { state: S; fx?: GameFx[] }

/** What every game type implements. All functions are pure. */
export interface GameModule<D, S> {
  type: string
  init(def: D, ctx: Ctx): S
  actions(st: S, def: D, ctx: Ctx): HostAction[]
  reduce(st: S, act: ActionIn, def: D, ctx: Ctx): Result<S>
  scene(st: S, def: D, ctx: Ctx): Scene
  /** True when advance should move to the next game. */
  done(st: S, def: D): boolean
  hint?(st: S, def: D, ctx: Ctx): string | undefined
}

export const noop = <S>(state: S): Result<S> => ({ state })
export const teamsOf = (ctx: Ctx) => ctx.teams
export const nextAction = (label = 'Next game ▶'): HostAction => ({ id: 'next', label, keys: [' ', 'enter', 'arrowright', 'pagedown'], tone: 'primary', primary: true, big: true })
export const primary = (id: string, label: string, extra: Partial<HostAction> = {}): HostAction => ({ id, label, keys: [' ', 'enter', 'arrowright', 'pagedown'], tone: 'primary', primary: true, big: true, ...extra })
export const teamKey = (ctx: Ctx, i: number, id: string, label: (t: Team) => string, extra: Partial<HostAction> = {}): HostAction => {
  const t = ctx.teams[i]
  return { id, label: label(t), keys: [String(i + 1)], tone: 'team', team: t.id, arg: t.id, ...extra }
}

/** Family a person belongs to (case-insensitive, first name match allowed). */
export function familyOf(ctx: Pick<Ctx, 'people'>, name?: string): string | undefined {
  if (!name) return undefined
  const n = name.trim().toLowerCase()
  return (ctx.people.find((p) => p.name.toLowerCase() === n) ?? ctx.people.find((p) => p.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]))?.family
}
export const teamOfFamily = (ctx: Pick<Ctx, 'families'>, fam?: string) => ctx.families.find((f) => f.name === fam)?.team
/** The family with the fewest trivia turns so far (ties: earliest in the list). */
export function nextTurn(ctx: Pick<Ctx, 'families' | 'turns'>, exclude?: string): string | undefined {
  const fams = ctx.families.filter((f) => f.name !== exclude || ctx.families.length === 1)
  let best: string | undefined; let min = Infinity
  for (const f of fams) { const n = ctx.turns[f.name] ?? 0; if (n < min) { min = n; best = f.name } }
  return best
}
/** Up to 9 family buttons on keys 1..9. */
/** Each family keeps ONE number all night (its position in the roster). A skipped family is left out, not renumbered. */
export const familyKeys = (ctx: Ctx, id: string, label: (f: Family) => string, skip?: string): HostAction[] =>
  ctx.families.map((f, i) => ({ f, i })).filter(({ f, i }) => f.name !== skip && i < 9).map(({ f, i }) => ({ id, label: label(f), keys: [String(i + 1)], tone: 'team' as const, team: f.team, arg: f.name }))
/** Numbered chips for the projector, so the crowd and host share the same numbers. */
export const familyChips = (ctx: Ctx, out?: string) => ctx.families.filter((f) => !f.pseudo).slice(0, 9).map((f, i) => ({ n: i + 1, name: f.name, emoji: f.emoji, team: f.team, out: f.name === out || undefined }))

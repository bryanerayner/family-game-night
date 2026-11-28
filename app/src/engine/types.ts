import type { HostAction, Person, Scene, Team } from '../contract'

export interface LogEntry { team: string; points: number; reason: string; who?: string; seg?: string }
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
}

export type GameFx =
  | { t: 'score'; team: string; points: number; reason: string; who?: string }
  | { t: 'player'; name: string; points: number }
  | { t: 'sfx'; name: string }
  | { t: 'confetti'; team?: string }
  | { t: 'toast'; text: string }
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

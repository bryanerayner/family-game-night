/**
 * DATA SCHEMA: the single source of truth for what a game / show file may contain.
 * Validated at BUILD time (npm run validate, runs before every build and in CI)
 * and again at load time, so a bad edit can never reach the night.
 */
import { z } from 'zod'

const str = z.string().min(1)
export const TeamDef = z.object({ id: str, name: str, emoji: str, color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'use #rrggbb') })
export const Kind = z.enum(['mingle', 'active', 'sit', 'little', 'break', 'finale', 'info', 'remember'])

const Base = {
  title: str,
  emoji: z.string().optional(),
  kind: Kind.default('info'),
  minutes: z.number().positive().optional(),
  who: z.string().optional(),
  /** Host script, shown in the console / peek. */
  notes: z.string().optional(),
  /** What the helpers set up while this runs. */
  helpers: z.string().optional(),
  props: z.string().optional(),
  optional: z.boolean().optional(),
  eyebrow: z.string().optional(),
  /** Stage heading if different from the timeline title. */
  heading: z.string().optional(),
}

const Card = z.object({ label: z.string().optional(), title: z.string().optional(), text: z.string().optional(), emoji: z.string().optional() })
/** A YouTube clip: plays start -> stop, pauses (the "finish it!" moment), then reveal plays stop -> end. */
export const Video = z.object({
  /** YouTube id or any youtube.com / youtu.be URL. */
  youtube: str,
  start: z.number().min(0).default(0),
  /** Seconds into the video to pause. Negative = that many seconds BEFORE THE END (ads put the slogan last). */
  stop: z.number(),
  end: z.number().positive().optional(),
  /** false = stop time is a placeholder; the console warns the host to tune it. */
  tuned: z.boolean().default(false),
})
const QA = z.object({ q: str, a: str, video: Video.optional() })

export const Hero = z.object({ ...Base, type: z.literal('hero'), lede: z.string().optional(), footnote: z.string().optional(), countdownMinutes: z.number().positive().optional() })
export const Steps = z.object({ ...Base, type: z.literal('steps'), steps: z.array(str).min(1), cards: z.array(Card).optional() })
export const Cards = z.object({ ...Base, type: z.literal('cards'), lede: z.string().optional(), cards: z.array(Card).min(1), /** All cards up at once (e.g. the arrival slide). */ showAll: z.boolean().default(false) })
export const Teams = z.object({ ...Base, type: z.literal('teams'), blurbs: z.record(z.string(), z.string()).optional() })
export const Board = z.object({ ...Base, type: z.literal('board') })
export const Awards = z.object({ ...Base, type: z.literal('awards'), teamPrize: z.string().optional(), familyPrize: z.string().optional(), /** Reveal only the winning team (the families' moment is the prize ceremony that follows). */ teamOnly: z.boolean().default(false) })

export const Quiz = z.object({
  ...Base, type: z.literal('quiz'),
  /** rotate = families take turns (fair, no buzzers); open = anyone answers. Legacy names map to rotate. */
  mode: z.enum(['rotate', 'open', 'trivia', 'buzzer', 'tune']).default('rotate'),
  rounds: z.array(z.object({ label: z.string().optional(), intro: z.string().optional(), questions: z.array(QA).min(1) })).min(1),
  /** FAMILY points per correct answer. */
  perCorrect: z.number().min(0).default(1),
  /** (unused, kept so older files still validate) */
  winBonus: z.number().min(0).default(0),
})

export const Scoring = z.discriminatedUnion('mode', [
  /** Host marks the LAST finisher; everyone else scores `others`. */
  z.object({ mode: z.literal('last'), others: z.number().min(0) }),
  /** Host marks finishers in order; `ranks[i]` points for place i+1. */
  z.object({ mode: z.literal('ranks'), ranks: z.array(z.number().min(0)).min(1) }),
])
export const Contest = z.object({
  ...Base, type: z.literal('contest'),
  format: z.enum(['solo', 'pair', 'team']),
  rules: z.array(str).min(1),
  /** (legacy catalog scoring, informational only) */
  scoring: Scoring.optional(),
  /** Points EVERY family on the winning team gets. */
  teamWinPoints: z.number().min(0).default(1),
  /** Team points are multiplied by the people in the entry (pairs = 2, a team side = its players). */
  perPerson: z.boolean().default(true),
  timerSeconds: z.number().positive().optional(),
  defaultSideSize: z.number().int().positive().default(4),
})

export const Elimination = z.object({
  ...Base, type: z.literal('elimination'),
  rules: z.array(str).optional(),
  itemName: str.default('candy cane'), itemEmoji: str.default('🍬'),
  /** What the screen shouts when the music stops (default "🛑 GRAB ONE!"), e.g. "🧊 FREEZE!". */
  stopCall: str.optional(),
  defaultPlayers: z.number().int().min(2).max(24).default(6),
  /** Team points for winner, runner-up. */
  placements: z.array(z.number().min(0)).min(1).default([2, 1]),
  /** Points EVERY family on the winning team gets. */
  teamWinPoints: z.number().min(0).default(1),
})
export const Race = z.object({
  ...Base, type: z.literal('race'),
  rules: z.array(str).optional(),
  layers: z.number().int().min(2).max(30).default(14),
  treats: z.array(z.number().int().positive()).default([]),
  prize: str.default('Prize!'),
  /** Points EVERY family on the winning team gets (the finale is worth more). */
  points: z.number().min(0).default(3),
})
export const Ceremony = z.object({
  ...Base, type: z.literal('ceremony'),
  prizes: z.array(z.object({ amount: z.number().positive(), count: z.number().int().min(1) })).min(1).default([{ amount: 50, count: 1 }, { amount: 25, count: 3 }, { amount: 10, count: 5 }]),
  strategy: z.enum(['everyone', 'podium', 'spotlight', 'lucky']).default('everyone'),
  /** Last screen of the ceremony. */
  closing: z.string().default('Merry Christmas!'),
  /** Ready-made sudden-death questions (one per tie, in order). The answers are on the host cue sheet. */
  suddenDeath: z.array(z.object({ q: str, a: str })).default([
    { q: 'Which carol asks for “figgy pudding”?', a: 'We Wish You a Merry Christmas' },
    { q: 'In the song, what does Frosty promise as he waves goodbye?', a: 'I’ll be back again someday!' },
    { q: 'What is a log-shaped Christmas cake called?', a: 'A Yule log (bûche de Noël)' },
    { q: 'In It’s a Wonderful Life, what is the name of George Bailey’s guardian angel?', a: 'Clarence' },
    { q: 'In A Christmas Carol, what is the name of Scrooge’s clerk?', a: 'Bob Cratchit' },
  ]),
})
export const Remember = z.object({ ...Base, type: z.literal('remember'), points: z.number().min(0).default(1) })

export const Segment = z.discriminatedUnion('type', [Ceremony, Hero, Steps, Cards, Teams, Board, Awards, Quiz, Contest, Elimination, Race, Remember])
export type SegmentDef = z.infer<typeof Segment>
export type QuizDef = z.infer<typeof Quiz>
export type ContestDef = z.infer<typeof Contest>
export type EliminationDef = z.infer<typeof Elimination>
export type RaceDef = z.infer<typeof Race>
export type RememberDef = z.infer<typeof Remember>
export type AwardsDef = z.infer<typeof Awards>
export type CeremonyDef = z.infer<typeof Ceremony>
export type HeroDef = z.infer<typeof Hero>
export type StepsDef = z.infer<typeof Steps>
export type CardsDef = z.infer<typeof Cards>
export type TeamsDef = z.infer<typeof Teams>
export type TeamDefT = z.infer<typeof TeamDef>

/** content/library.json: every segment the night could use, by id. */
export const Library = z.object({ segments: z.record(str, Segment) })
export type LibraryT = z.infer<typeof Library>

const RunItem = z.union([str, z.object({ use: str, id: str.optional() }).passthrough()])
export const ShowFile = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: str, subtitle: z.string().optional(),
  teams: z.array(TeamDef).length(2),
  mingle: z.array(z.object({ id: str, label: str, emoji: str, prompt: str })).min(1),
  roster: z.array(z.object({ name: str, family: z.string().optional(), team: z.string().optional() })).default([]),
  /** Optional pre-filled families (usually added on game day in the app). */
  families: z.array(z.object({ name: str, team: str, members: z.array(str).default([]) })).default([]),
  /** Games defined just for this show (merged over the shared library). */
  segments: z.record(str, Segment).default({}),
  /** Look of the projector stage. */
  theme: z.enum(['keynote', 'storybook', 'aurora']).default('keynote'),
  /** Floating emoji on title slides. */
  decor: z.array(z.string().min(1).max(8)).max(8).default(['🎄', '🦌', '❄️', '🎁', '⭐']),
  /** Ordered run of show: a library id, or { use, id?, ...overrides }. */
  run: z.array(RunItem).min(1),
})
export type ShowFileT = z.infer<typeof ShowFile>

export type ResolvedSegment = SegmentDef & { id: string }
export interface ResolvedShow {
  id: string; title: string; subtitle?: string
  teams: TeamDefT[]; mingle: ShowFileT['mingle']; roster: ShowFileT['roster']; families: ShowFileT['families']; theme?: ShowFileT['theme']; decor?: string[]
  segments: ResolvedSegment[]
}

export class ShowError extends Error {
  problems: string[]
  constructor(problems: string[]) { super(`Show file problems:\n- ${problems.join('\n- ')}`); this.problems = problems }
}

const where = (e: z.ZodError) => e.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)

/** Validate + merge a show file with the library. Throws ShowError listing every problem. */
export function resolveShow(showRaw: unknown, libraryRaw: unknown): ResolvedShow {
  const problems: string[] = []
  const lib = Library.safeParse(libraryRaw)
  if (!lib.success) problems.push(...where(lib.error).map((p) => `library: ${p}`))
  const show = ShowFile.safeParse(showRaw)
  if (!show.success) problems.push(...where(show.error).map((p) => `show: ${p}`))
  if (!lib.success || !show.success) throw new ShowError(problems)

  const segments: ResolvedSegment[] = []
  const seen = new Set<string>()
  show.data.run.forEach((item, n) => {
    const useId = typeof item === 'string' ? item : item.use
    const base = show.data.segments[useId] ?? lib.data.segments[useId]
    if (!base) { problems.push(`run[${n}]: unknown segment "${useId}"`); return }
    const overrides = typeof item === 'string' ? {} : (({ use: _u, id: _i, ...rest }) => rest)(item)
    const id = (typeof item === 'object' && item.id) || useId
    if (seen.has(id)) { problems.push(`run[${n}]: duplicate id "${id}" (give repeats their own id: { "use": "${useId}", "id": "${id}-2" })`); return }
    seen.add(id)
    const merged = Segment.safeParse({ ...base, ...overrides })
    if (!merged.success) { problems.push(...where(merged.error).map((p) => `run[${n}] "${id}": ${p}`)); return }
    segments.push({ ...merged.data, id })
  })
  const ids = new Set(show.data.teams.map((t) => t.id))
  for (const p of show.data.roster) if (p.team && !ids.has(p.team)) problems.push(`roster "${p.name}": unknown team "${p.team}"`)
  if (problems.length) throw new ShowError(problems)
  for (const f of show.data.families) if (!ids.has(f.team)) problems.push(`family "${f.name}": unknown team "${f.team}"`)
  if (problems.length) throw new ShowError(problems)
  const { id, title, subtitle, teams, mingle, roster, families, theme, decor } = show.data
  return { id, title, subtitle, teams, mingle, roster, families, theme, decor, segments }
}

/** Accepts an id or a youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ URL. */
export function youtubeId(s: string): string | null {
  const t = s.trim()
  if (/^[\w-]{11}$/.test(t)) return t
  const m = t.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/)
  return m ? m[1] : null
}

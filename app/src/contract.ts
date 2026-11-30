/**
 * ENGINE <-> UI CONTRACT
 * ----------------------
 * The UI owns pixels and input. The engine owns rules and state.
 *
 *   engine  --(Snapshot)-->  UI renders
 *   UI      --(Command)-->   engine.dispatch()
 *
 * The UI never decides who scored, what phase a game is in, or what the
 * next step is. It renders the `scene` it is given and forwards commands.
 * To plug in a real engine, implement `Engine` below and pass it to <App/>
 * (see src/main.tsx). Everything in this file is plain JSON-serialisable
 * so a snapshot can be mirrored to a projector window.
 */

export type TeamId = string

export interface Team {
  id: TeamId
  name: string
  emoji: string
  /** CSS colour for the team (tags, bars, glows). */
  color: string
}

/* ------------------------------------------------------------------ */
/* Scenes: what the projector shows. One per game "screen".            */
/* ------------------------------------------------------------------ */

export type Tone = 'cream' | 'green' | 'red'

export interface HeroScene {
  type: 'hero'
  tone?: Tone
  eyebrow?: string
  title: string
  lede?: string
  footnote?: string
  /** Optional countdown (epoch ms) shown big, e.g. intermission. */
  countdownTo?: number
}

export interface InfoCard {
  label?: string
  title?: string
  text?: string
  emoji?: string
}

export interface StepsScene {
  type: 'steps'
  eyebrow?: string
  title: string
  steps: string[]
  /** How many steps are visible so far (progressive reveal). */
  revealed: number
  cards?: InfoCard[]
}

export interface CardsScene {
  type: 'cards'
  eyebrow?: string
  title: string
  lede?: string
  cards: InfoCard[]
  revealed: number
}

export interface TeamsScene {
  type: 'teams'
  eyebrow?: string
  title: string
  blurbs: Record<TeamId, string>
  /** Families on each team (game-day roster). */
  families?: Record<TeamId, { name: string; emoji: string; members: string[] }[]>
}

export interface QuestionScene {
  type: 'question'
  eyebrow?: string
  /** e.g. "Kids round" */
  round?: string
  index: number
  total: number
  question: string
  answer?: string
  answerRevealed: boolean
  /** Team currently buzzed in. */
  buzzed?: TeamId
  /** Teams that already missed this question. */
  lockedOut?: TeamId[]
  /** Who got it, once settled. */
  winner?: TeamId
  verdict?: 'correct' | 'wrong'
  /** Running right-answer tally per team. */
  tally?: Record<TeamId, number>
  /** Interstitial card, e.g. "Kids only!" shown instead of a question. */
  interstitial?: { title: string; text?: string }
  /** Family whose turn it is (rotating family trivia). */
  turn?: { family: string; emoji: string; team: TeamId }
  /** Wrong answer: anyone may steal. */
  steal?: boolean
  /** Numbered family chips for the crowd (during a steal). */
  chips?: FamilyChip[]
  /** Family that got the point. */
  answeredBy?: { family: string; emoji: string; team: TeamId }
  /** YouTube clip: play from start, auto-pause at stop; on reveal play stop->end. */
  video?: VideoClip
}

export interface VideoClip {
  /** YouTube video id. */
  id: string
  start: number
  /** Negative = seconds before the end of the video (resolved by the player). */
  stop: number
  end?: number
  /** idle = cued, clip = play start->stop, answer = play stop->end. */
  mode: 'idle' | 'clip' | 'answer'
  /** Bumps every time the host presses play, so the UI replays. */
  nonce: number
  /** Key the host's clip-tuner uses to save overrides. */
  key: string
  /** Has someone set the stop point by ear? */
  tuned?: boolean
}

export interface FamilyRow {
  name: string
  /** The family's number all night (keys 1-9 everywhere: steals, score pad, Remember Me). */
  n: number
  emoji: string
  team: TeamId
  points: number
}

/** Mario-Party style leaderboard: animates from prev -> now, re-ranking rows. */
export interface StandingsScene {
  type: 'standings'
  eyebrow?: string
  title: string
  now: FamilyRow[]
  prev: Record<string, number>
  teamWins: Record<TeamId, number>
  prevTeamWins: Record<TeamId, number>
  /** What just happened, e.g. "Reindeer won Hook the Ornaments!" */
  headline?: string
}

export interface EliminationScene {
  type: 'elimination'
  eyebrow?: string
  title: string
  heat?: string
  phase: 'setup' | 'music' | 'grab' | 'won'
  players: number
  startPlayers: number
  /** Item on the table (candy canes). */
  itemEmoji: string
  itemName: string
  items: number
  round: number
  winner?: TeamId
  /** Banner when the music stops. */
  stopCall?: string
}

export interface RaceScene {
  type: 'race'
  eyebrow?: string
  title: string
  layers: number
  /** Layers peeled per team. */
  peeled: Record<TeamId, number>
  /** Layer numbers (1-based) that hide a treat. */
  treats: number[]
  prize: string
  winner?: TeamId
  /** Both teams reached the middle on the same stop. */
  split?: boolean
  /** Points each family on the winning team gets. */
  points?: number
}

export interface TallyEntry {
  name: string
  count: number
}

export interface TallyScene {
  type: 'tally'
  eyebrow?: string
  title: string
  unit: string
  phase: 'setup' | 'ready' | 'running' | 'counting' | 'result'
  entries: TallyEntry[]
  /** Epoch ms the clock ends (running phase). */
  endsAt?: number
  leader?: string
  footnote?: string
}

export interface VersusScene {
  type: 'versus'
  eyebrow?: string
  title: string
  song?: string
  round: number
  rounds: number
  phase: 'setup' | 'ready' | 'live' | 'decide' | 'result'
  names: Record<TeamId, string>
  endsAt?: number
  winner?: TeamId
  how?: string
}

export interface KnockoutPlayer {
  name: string
  team: TeamId
  out: boolean
}

export interface KnockoutScene {
  type: 'knockout'
  eyebrow?: string
  title: string
  challenge: string
  challengeIndex: number
  players: KnockoutPlayer[]
  winner?: number
}

export interface RememberScene {
  type: 'remember'
  /** The person who shouted the right answer. */
  answeredPerson?: string
  phase: 'pick' | 'spinning' | 'asking' | 'done'
  who?: string
  /** Question category chosen. */
  category?: { id: string; label: string; emoji: string }
  /** All categories (for the slot-machine reel). */
  categories: { id: string; label: string; emoji: string }[]
  points: number
  /** Epoch ms spin began (reel animates ~1.4s). */
  spunAt?: number
  winner?: TeamId
  /** Family that remembered. */
  answeredBy?: string
  /** The person's own family (can't answer). */
  familyOf?: string
  /** Numbered family chips for the crowd while asking. */
  chips?: FamilyChip[]
}

/** A family with its fixed number; `out` = can't answer right now (greyed, not renumbered). */
export interface FamilyChip { n: number; name: string; emoji: string; team: TeamId; out?: boolean }

export interface BoardScene {
  type: 'board'
  eyebrow?: string
  title: string
}

export interface AwardsScene {
  type: 'awards'
  step: number
  /** Only the team award (families get theirs in the prize ceremony). */
  teamOnly?: boolean
  /** Revealed progressively. */
  team?: { winner?: TeamId; tie?: boolean; prize?: string }
  family?: { name: string; stars: number; prize?: string }
  bestMemory?: { name: string; count: number }
}

/** A head-to-head or many-way contest: rules, who's playing, live clock, results. */
export interface HeatScene {
  type: 'heat'
  eyebrow?: string
  title: string
  round?: string
  phase: 'rules' | 'setup' | 'ready' | 'live' | 'pick' | 'result'
  /** House rules, revealed progressively in the 'rules' phase. */
  rules?: string[]
  revealed?: number
  contestants: {
    name: string
    team?: TeamId
    emoji?: string
    /** People in this entry (pair = 2). */
    size?: number
    /** 1-based finishing place, or 'last'. */
    rank?: number | 'last'
    /** Team points this entry earned (per person). */
    points?: number
  }[]
  endsAt?: number
  winner?: number
  /** Big banner, e.g. "Tap the LAST player to finish". */
  banner?: string
}

export interface PrizeCard {
  amount: number
  title: string
  reason: string
  family?: string
  emoji?: string
  team?: TeamId
  /** Host's choice card: the person the host picked. */
  who?: string
  hostPick?: boolean
}
/** Gift-card ceremony: cards revealed one at a time, smallest to biggest. */
export interface PrizesScene {
  /** Dead-even families the host must settle before the first reveal. */
  tie?: string[]
  /** Each tied family's all-night number (same keys as steals / Remember Me). */
  tieNums?: number[]
  /** How the last tie was settled (stays up until the first reveal). */
  settled?: string
  /** e.g. "They move ahead for the $50 card" */
  settledSub?: string
  /** The settle moment is on screen right now (big, held until the host continues). */
  settling?: boolean
  /** What the current tie is for, e.g. "for the $50 card". */
  tieStakes?: string
  /** The sudden-death question to read out (its answer is on the cue sheet, never on stage). */
  tieQuestion?: string
  closing?: string
  type: 'prizes'
  title: string
  eyebrow?: string
  plan: string
  /** 0 = intro (cards face down). */
  step: number
  total: number
  totalValue: number
  current?: PrizeCard
  given: PrizeCard[]
}

export type Scene =
  | PrizesScene
  | StandingsScene
  | HeroScene
  | HeatScene
  | StepsScene
  | CardsScene
  | TeamsScene
  | QuestionScene
  | EliminationScene
  | RaceScene
  | TallyScene
  | VersusScene
  | KnockoutScene
  | RememberScene
  | BoardScene
  | AwardsScene

/* ------------------------------------------------------------------ */
/* Host actions: what the MC can do right now.                         */
/* ------------------------------------------------------------------ */

export type ActionTone = 'primary' | 'team' | 'good' | 'bad' | 'neutral'

export interface ActionPrompt {
  title: string
  placeholder?: string
  initial?: string
  /** Autocomplete suggestions. */
  suggestions?: string[]
  /** If true the host can submit empty / skip. */
  optional?: boolean
  /** Multi-line paste box (e.g. roster import). */
  multiline?: boolean
  /** Show suggestions as a big grid of name cards: type to filter, arrows to move, Enter to pick. */
  grid?: boolean
  /** Small second line per suggestion, e.g. "Patel family · Reindeer". */
  sub?: Record<string, string>
  /** Suggestion to pre-select (grid). */
  preselect?: string
  /** Grid: a digit typed = this family ("3" → "Garcia"). */
  digits?: Record<string, string>
  /** Grid: a family digit submits "#Family" right away (award the family) instead of filtering. */
  digitSubmits?: boolean
  /** Grid: names that can't be picked here, with why ("the Harpers can't answer for their own"). */
  blocked?: { family: string; names: string[] }
}

export interface HostAction {
  id: string
  label: string
  /** KeyboardEvent.key values, lower-case, e.g. ['1'], ['y'], ['shift+1']. */
  keys: string[]
  tone?: ActionTone
  /** For tone 'team': which team colours the button. */
  team?: TeamId
  /** Show as a big prominent button (the 2-3 things the MC does most). */
  big?: boolean
  /** Optional argument the UI echoes back (e.g. a player index). */
  arg?: unknown
  prompt?: ActionPrompt
  disabled?: boolean
  /** Is this the action `advance` (Space / → / clicker) will trigger? */
  primary?: boolean
}

/* ------------------------------------------------------------------ */
/* Run of show + global state                                          */
/* ------------------------------------------------------------------ */

export type SegmentKind = 'mingle' | 'active' | 'sit' | 'little' | 'break' | 'finale' | 'info' | 'remember'

export interface SegmentView {
  id: string
  title: string
  kind: SegmentKind
  emoji?: string
  /** Planned minutes, for pacing. */
  minutes?: number
  /** Who plays, e.g. "Ages 3-6". */
  who?: string
  /** Safe to skip if the night runs long. */
  optional?: boolean
  /** Finished or skipped past. */
  visited?: boolean
}

/** A person from the name-tag roster, for autocomplete and quick winner capture. */
export interface Person {
  name: string
  family?: string
  team?: TeamId
}

export interface Fx {
  /** Monotonic id so the UI can play each event exactly once. */
  id: number
  kind: 'sfx' | 'confetti' | 'toast' | 'score' | 'shake' | 'family'
  /** Host feedback only: never shown on the projector. */
  host?: boolean
  /** sfx name | toast text | score payload */
  name?: string
  text?: string
  team?: TeamId
  points?: number
}

export interface Snapshot {
  rev: number
  show: { id: string; title: string; subtitle?: string; teams: Team[]; theme?: string; decor?: string[] }
  segments: SegmentView[]
  cursor: number
  /** Host script / setup notes for the current segment. */
  notes?: string
  /** One-line "what do I do now" for the host. */
  hint?: string
  scene: Scene
  actions: HostAction[]
  /** TEAM WINS: number of games each team has won. */
  scores: Record<TeamId, number>
  /** Family gold stars. */
  stars: Record<string, number>
  /** Name-tag roster, for autocomplete + auto family/team lookup. */
  roster: Person[]
  /** Game-day families, ranked by points (the main leaderboard). */
  families: (FamilyRow & { members: string[] })[]
  /** Who just played (most recent first). Feeds Remember Me and winner capture. */
  recent: string[]
  /** What the helpers should be setting up RIGHT NOW (for the next game). */
  helpers?: string
  /** Up next, with props to have in hand. */
  next?: { title: string; props?: string; emoji?: string }
  /** Host-only private cue, never on the projector (e.g. random music stop). */
  cue?: { label: string; endsAt?: number; fired?: boolean }
  /** Planned-vs-actual pacing in seconds (+ = behind). */
  pacing?: { offsetSeconds: number; elapsedSeconds: number }
  /** Global stopwatch/countdown widget. */
  timer?: { endsAt?: number; leftMs?: number; totalMs: number }
  canBack: boolean
  /** Latest effects; UI plays any with id > its last seen id. */
  fx: Fx[]
  /** Score history for the scoreboard drawer. */
  log: { team: TeamId; points: number; reason: string }[]
}

/* ------------------------------------------------------------------ */
/* Commands the UI sends                                               */
/* ------------------------------------------------------------------ */

export type Command =
  /** Primary action for the current step, or next segment when the game is done. */
  | { type: 'advance' }
  /** Undo the last step (or go to the previous segment when nothing to undo). */
  | { type: 'back' }
  | { type: 'goto'; index: number }
  | { type: 'action'; id: string; arg?: unknown; text?: string }
  | { type: 'score'; team: TeamId; delta: number; reason?: string }
  | { type: 'star'; family: string; delta?: number }
  /** Quick winner capture: gives family star + remembers recent player. */
  | { type: 'winner'; name: string; family?: string }
  | { type: 'cue'; op: 'random-stop' | 'cancel'; minSec?: number; maxSec?: number }
  | { type: 'roster'; text: string }
  | { type: 'family'; op: 'set'; name: string; team: TeamId }
  | { type: 'family'; op: 'remove'; name: string }
  | { type: 'person'; op: 'add'; name: string; family: string }
  | { type: 'person'; op: 'remove'; name: string }
  | { type: 'familyScore'; family: string; delta: number }
  | { type: 'clip'; key: string; patch: { id?: string; start?: number; stop?: number; end?: number } | null }
  | { type: 'timer'; op: 'toggle' | 'reset' | 'cycle' }
  | { type: 'resetShow' }

/** What an engine must implement. Shaped for useSyncExternalStore. */
export interface Engine {
  getSnapshot(): Snapshot
  subscribe(listener: () => void): () => void
  dispatch(cmd: Command): void
}

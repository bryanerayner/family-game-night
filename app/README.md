# Reindeer Games: Host UI

React + Vite + TypeScript. This is the **UI only**: the host console, the projector stage, input handling, motion, sound and effects. Game rules and state live in the engine (separate), behind the contract in [`src/contract.ts`](src/contract.ts).

```bash
npm install
npm run dev          # http://localhost:5173  (host console)
npm test             # unit tests (vitest)
npm run e2e          # keyboard / clicker / mouse / two-window tests (needs Chromium)
npm run build
```

## How the host runs the night

| Surface | What it is |
|---|---|
| **Host console** (default) | Stage preview, giant Next/Back, labelled action buttons with their key, your script, "helpers: set up now", up-next + props, score nudgers, run-of-show timeline with pacing |
| **Present** (`P`) | **The main mode for one screen.** Stage fills the window; nothing host-only is visible to the room. `H` peeks the script + buttons over the stage (auto-hides after ~14s). `Esc` never leaves present mode; `P`/`C` toggles back to the console |
| **Projector window** (`O`, or `?view=stage`) | Optional, if you ever get a second screen: a clean stage that mirrors the console live |

Every input is reachable by **keyboard only**, **presenter clicker** (PgDn/PgUp, `.` = blank) or **mouse only** (buttons, click stage = next, right-click = back, wheel).

| Key | Does |
|---|---|
| `Space` `→` `PgDn` | Next step (the engine's primary action; moves to the next game when a game is done) |
| `←` `PgUp` `⌫` | Undo / back |
| `[` `]` `Home` `End` | Previous / skip game, first / last |
| `1` `2` etc. | Game actions (shown on each button) |
| `Q` `W` (`⇧` = −1) | ±1 point Reindeer / Leopards |
| `G` | Winner → name → family ⭐ + "pick a prize" |
| `Tab` / `S` | Big scoreboard on projector |
| `B` / `.` | Blank projector |
| `T` / `⇧T` · `R` | Timer · private random music-stop cue |
| `Ctrl+K` / `/` | Command palette: jump to any game, run any command |
| `?` | Cheat-sheet |

Typing into a prompt or the palette never triggers hotkeys (tested).

## Plugging in the real engine

The UI talks to an `Engine` (`getSnapshot`, `subscribe`, `dispatch`), shaped for `useSyncExternalStore`:

```ts
interface Engine {
  getSnapshot(): Snapshot            // everything the UI renders
  subscribe(l: () => void): () => void
  dispatch(cmd: Command): void       // everything the UI can ask for
}
```

1. Implement `Engine` against your rules/state.
2. In `src/main.tsx` replace `createMockEngine()` with your engine.
3. `src/engine/mockEngine.ts` is a disposable stand-in. Delete it when done.

**The engine decides; the UI renders.** A `Snapshot` carries a `scene` (what the projector shows), `actions` (what the host can do right now, with key bindings and which one is `primary`), scores, stars, roster, `helpers`, `next`, a private `cue`, and a stream of `fx` (`sfx` / `confetti` / `toast` / `score`) with monotonic ids so each plays exactly once.

Scene types: `hero` `steps` `cards` `teams` `question` `elimination` `race` `tally` `heat` `knockout` `versus` `remember` `board` `awards`. See the contract for each shape.

### Engine requirements the UI relies on
- `advance` runs the current `primary` action, or moves to the next game when the game is finished.
- `back` undoes the last step **including scores**, and goes to the previous game when there's nothing to undo.
- Persist state (a refresh mid-night must not lose the game).
- `fx` ids must increase; the UI ignores fx present at load so a refresh doesn't replay confetti.
- Countdowns are epoch-ms (`endsAt`); the UI ticks them itself.

### Visual QA without an engine
`/?fixture=<name>` (add `&view=stage` for the bare stage) renders any scene state from [`src/engine/fixtures.ts`](src/engine/fixtures.ts), e.g. `?fixture=question-buzzed`, `elim-grab`, `race-won`, `awards-3`. Use it as the reference for what to emit in each game state.

## Layout

```
src/contract.ts        engine <-> UI contract
src/App.tsx            keyboard, modals, palette, window modes
src/console/           host console, prompt/palette/help, key map (+ unit tests)
src/stage/             projector: backdrop, HUD, effects, scene router
src/scenes/            one component per scene type
src/lib/               sound (WebAudio synth, no assets), two-window sync, hooks
src/engine/            mock engine + fixtures (disposable / QA only)
e2e/                   Playwright tests
```

# Reindeer Games: Host App

The night's control surface and projector display. React + Vite + TypeScript, built to a **fully static site** (GitHub Pages) that keeps working with **no network**.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + engine tests + show validation + fuzz (what CI runs before deploy)
npm run e2e        # real-browser tests: keyboard, clicker, mouse, projector window, offline
npm run build      # validates all show files, type-checks, builds to dist/
```

## How it fits together

```
content/library.json      every game/slide the night could use (generated from the catalog, hand-editable)
shows/*.json              a night = an ordered list of library ids (+ overrides)
src/engine/schema.ts      the data format (Zod). Build fails if a file breaks it
src/engine/games/*.ts     the rules: one pure module per game type
src/engine/engine.ts      runs a show; saves state to the browser; undo
src/contract.ts           engine <-> UI contract
src/{stage,scenes,console}  the UI (projector stage, host console, input)
```

- **Definitions ship with the build. Only the night's state is saved in the browser** (`localStorage`): scores, stars, which game you're on, each game's progress, undo history, the roster you pasted. A refresh mid-game resumes exactly where you were. Reset (palette) keeps a backup copy.
- **Nothing can break the night from the data side**: every show/library file is validated at build time and in CI (`npm run validate` runs before `build`); a bad edit fails the deploy instead of the party. If one somehow loaded, the app shows a readable error listing every problem.
- **Nothing can break from the code side**: rules are pure functions, time and randomness are injected, every action runs inside a safety net that restores state on failure, saved state is sanity-checked on load, and a seeded fuzz test throws thousands of random inputs at every game type and fails if the safety net ever has to fire.
- **Offline**: a service worker caches the whole app on first visit; fonts are bundled; the test suite fails if the app ever requests another origin.

## Changing the night

### Re-order / swap games
Edit `shows/2026-christmas.json`, the `run` list:

```json
"run": [
  "welcome", "mingle", "how-you-win", "teams",
  "candy-cane-grab", "hook-the-ornaments", "squat-a-duck",
  { "use": "remember", "id": "remember-1" },
  "interlude-a-trivia",
  { "use": "pass-the-snowballs", "points": 3 },
  "..."
]
```
- A string is a library id. Repeats need their own id: `{ "use": "remember", "id": "remember-2" }`.
- Extra keys override the library entry for that slot (`minutes`, `notes`, `rules`, `perPerson`, …).
- All 21 catalog games, 5 interludes and the finale are in the library already. Use any of them.
- Make another night: add `shows/<name>.json`; open it at `/?show=<id>`.

### Edit or add a game
Edit `content/library.json`. Every entry has `type` plus fields for that type (see `src/engine/schema.ts` for the exact shape):

| type | what it is |
|---|---|
| `hero` `steps` `cards` `teams` `board` `awards` | slides (steps/cards reveal one at a time) |
| `quiz` | trivia / buzzer / name-that-tune with rounds, `perCorrect`, `winBonus` |
| `contest` | any solo / pair / team game: rules → who's playing → clock → mark results → points. Scoring is data: `{ "mode": "last", "others": 1 }` (everyone but the last scores) or `{ "mode": "ranks", "ranks": [2, 1] }` |
| `elimination` | Candy Cane Grab style down-to-one (musical chairs) |
| `race` | Pass the Present: first team through the layers |
| `remember` | "Remember Me?" bonus round |

Run `npm test` after editing: it tells you exactly what's wrong, with the path to the problem.

`npm run import-catalog` regenerates `content/library.json` and the 2026 show from `data/reindeer-games.json` + `plans/2026-christmas.json` (it overwrites hand edits).

### A brand-new kind of game
Add `src/engine/games/<name>.ts` (a pure module: `init`, `actions`, `reduce`, `scene`, `done`), register it in `games/index.ts`, add its schema to `schema.ts`. If it needs a new picture, add a scene to `src/contract.ts` and a component in `src/scenes/`.

## Running the night

**One screen (the normal case):** press **`P`** to present. Nothing host-only is visible. **`H`** peeks your script, buttons and the helpers cue over the stage (auto-hides). `Esc` never leaves present mode. **`P`/`C`** returns to the console.
**Two screens:** **`O`** opens a projector window that mirrors the console.

| Key | Does |
|---|---|
| `Space` `→` `PgDn` | Next step (runs the game's primary action, or moves to the next game when done). Never skips a game that still needs a decision |
| `←` `PgUp` `⌫` | Undo (including scores) |
| `1` `2` … | Game actions, shown on each button |
| `Q` `W` (`⇧` −1) | ±1 point Reindeer / Leopards |
| `G` | Winner → name → family ⭐ + "pick a prize" |
| `[` `]` `Home` `End` | Previous / skip game · first / last |
| `Tab` `S` | Big scoreboard |
| `B` `.` | Blank the screen (clicker "blank") |
| `T` `⇧T` · `R` | Timer · private random music-stop cue |
| `Ctrl+K` `/` | Command palette: jump anywhere, paste the name-tag roster, reset |
| `?` | Cheat-sheet |

Everything is also reachable with a mouse: buttons, click stage = next, right-click = back, wheel. Prompts offer clickable suggestions (player counts, who just played).

## Scoring (one clear regime)

| What happens | Points |
|---|---|
| Your **team wins a game** (relay, Candy Cane Grab, or a solo game your teammate wins) | **+1 to EVERY family on that team**, and the team gets a WIN |
| **Trivia** (Finish the Jingle, kids', grown-ups', Home Alone, Christmas, Name That Tune) | Families take turns (the app always calls the family with the fewest turns). Right answer **+1 to that family**. Wrong → anyone else may steal for +1 |
| **Remember Me** (host calls out a person, app picks one of the 4 mingle questions) | **+1 to the family that remembers**. The person's own family can't answer |
| **Finale: Pass the Present** | **+3 to every family on the winning team** (a tie: both teams win) |

- **Family points** are the main leaderboard (Family of the Night: $50). **Team wins** are counted separately (winning team: $25).
- **Both finalists on the same team?** That team has already won the game; play the final for glory and the prize table.
- After every game that changed the score, Space shows **The Standings** (Mario-Party style: rows re-rank, climbers glow, crown, NEW LEADER), then Space again for the next game.

**Game day:** `⇧F` opens *Families & teams*: add each family, put it on a team, add its people. A one-person family is just a family of one. (Or paste `Name, Family, Team` lines.) This is saved in the browser with the scores.

**YouTube clips (Finish the Jingle):** each jingle has a clip that plays and auto-pauses at the stop point; `V` plays it, the reveal plays the slogan. Stop points ship **untuned**: in the console's *clip tuner* press Play, then tap **STOP = now** right before the slogan (±¼ s nudges). Paste any YouTube link to replace a clip. Without internet the question still works (read it aloud).

## Deploying to GitHub Pages

`.github/workflows/pages.yml` tests, builds and deploys on every push to `main`. One-time setup: repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. The site lives at `https://<user>.github.io/<repo>/`. (The build uses relative paths, so it works under any sub-path.) Open it once with wifi; after that it runs offline.

Visual QA without playing a game: `/?fixture=<name>` (e.g. `question-buzzed`, `elim-grab`, `race-won`) renders any scene state from `src/engine/fixtures.ts`.

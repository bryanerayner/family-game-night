import type { CardsDef, HeroDef, StepsDef, TeamsDef } from '../schema'
import type { GameModule } from '../types'
import { nextAction, primary } from '../types'

const head = (d: { heading?: string; title: string }) => d.heading ?? d.title

/* ---------- hero: title / welcome / intermission ---------- */
export interface HeroState { endsAt?: number }
export const hero: GameModule<HeroDef, HeroState> = {
  type: 'hero',
  init: (d, c) => ({ endsAt: d.countdownMinutes ? c.now + d.countdownMinutes * 60_000 : undefined }),
  actions: () => [nextAction()],
  reduce: (st) => ({ state: st }),
  scene: (st, d) => ({ type: 'hero', tone: 'green', eyebrow: d.eyebrow, title: head(d), lede: d.lede, footnote: d.footnote, countdownTo: st.endsAt }),
  done: () => true,
}

/* ---------- steps: rules revealed one at a time ---------- */
export interface StepsState { shown: number }
export const steps: GameModule<StepsDef, StepsState> = {
  type: 'steps',
  init: () => ({ shown: 0 }),
  actions: (st, d) => [st.shown < d.steps.length ? primary('reveal', `Reveal ${st.shown + 1} of ${d.steps.length} ▶`) : nextAction()],
  reduce: (st, a, d) => (a.id === 'reveal' && st.shown < d.steps.length ? { state: { shown: st.shown + 1 }, fx: [{ t: 'sfx', name: 'pop' }] } : { state: st }),
  scene: (st, d) => ({ type: 'steps', eyebrow: d.eyebrow, title: head(d), steps: d.steps, revealed: st.shown, cards: d.cards }),
  done: (st, d) => st.shown >= d.steps.length,
  hint: (st, d) => (st.shown < d.steps.length ? `${st.shown} of ${d.steps.length} shown · Space reveals the next` : undefined),
}

/* ---------- cards: grid revealed one at a time ---------- */
export const cards: GameModule<CardsDef, StepsState> = {
  type: 'cards',
  init: (d) => ({ shown: d.showAll ? d.cards.length : 0 }),
  actions: (st, d) => [st.shown < d.cards.length ? primary('reveal', `Reveal ${st.shown + 1} of ${d.cards.length} ▶`) : nextAction()],
  reduce: (st, a, d) => (a.id === 'reveal' && st.shown < d.cards.length ? { state: { shown: st.shown + 1 }, fx: [{ t: 'sfx', name: 'pop' }] } : { state: st }),
  scene: (st, d) => ({ type: 'cards', eyebrow: d.eyebrow, title: head(d), lede: d.lede, cards: d.cards, revealed: st.shown }),
  done: (st, d) => st.shown >= d.cards.length,
  hint: (st, d) => (st.shown < d.cards.length ? `${st.shown} of ${d.cards.length} shown · Space reveals the next` : undefined),
}

/* ---------- teams ---------- */
export const teams: GameModule<TeamsDef, Record<string, never>> = {
  type: 'teams',
  init: () => ({}),
  actions: () => [nextAction()],
  reduce: (st) => ({ state: st }),
  scene: (_st, d, c) => ({
    type: 'teams', eyebrow: d.eyebrow, title: head(d), blurbs: d.blurbs ?? Object.fromEntries(c.teams.map((t) => [t.id, ''])),
    families: Object.fromEntries(c.teams.map((t) => [t.id, c.families.filter((f) => f.team === t.id && !f.pseudo).map((f) => ({ name: f.name, emoji: f.emoji, members: c.people.filter((p) => p.family === f.name).map((p) => p.name) }))])),
  }),
  done: () => true,
}

/* ---------- board ---------- */
export const board: GameModule<{ title: string; heading?: string; eyebrow?: string }, Record<string, never>> = {
  type: 'board',
  init: () => ({}),
  actions: () => [nextAction()],
  reduce: (st) => ({ state: st }),
  scene: (_st, d) => ({ type: 'board', eyebrow: d.eyebrow, title: head(d) }),
  done: () => true,
}

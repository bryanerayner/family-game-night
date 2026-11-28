// Regenerates content/library.json and shows/2026-christmas.json from the approved
// catalog (data/reindeer-games.json) and the solver's plan (plans/2026-christmas.json).
// The OUTPUT is committed and hand-editable; re-running overwrites it.
//   node scripts/import-catalog.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const app = join(root, 'app')
const cat = JSON.parse(readFileSync(join(root, 'data/reindeer-games.json'), 'utf8'))
const plan = JSON.parse(readFileSync(join(root, 'plans/2026-christmas.json'), 'utf8'))

const EMOJI = { 'candy-cane-grab': '🍬', 'hook-the-ornaments': '🎣', 'squat-a-duck': '🦆', 'jingle-bell-sort': '🔔', 'oven-mitt-unwrap': '🎁', 'bottom-up-gift-tower': '🏗️', 'present-curling': '🥌', 'reel-in-the-gift': '🎣', 'lasso-the-gift': '🤠', 'pass-the-snowballs': '☃️', 'snow-sponge-pass': '🧽', 'balloon-cup-carry': '🎈', 'no-mean-feet': '👣', 'cocoa-can-tower': '☕', 'christmas-domino-run': '🁢', 'snowball-on-a-plate': '🍽️', 'spaced-out-snowflakes': '❄️', 'pop-the-wrap': '🫧', 'let-there-be-light': '💡', 'stocking-dunk': '🧦', 'pizza-stack': '🍕' }
const v = (x) => (x && typeof x === 'object' && 'value' in x ? x.value : x)
const mins = (s) => Math.round((s / 60) * 10) / 10

function scoringOf(g) {
  const t = g.scoring.teamPoints
  const first = v(t.first), nonLast = v(t.nonLast), middle = v(t.middle)
  if (nonLast > 0) return { mode: 'last', others: nonLast }
  const ranks = [first]
  if (t.middleApplies && middle > 0) ranks.push(middle)
  return { mode: 'ranks', ranks }
}

const segments = {}

/* ---------- catalog games ---------- */
for (const g of cat.games) {
  const id = g.id
  const players = `${v(g.people.minPlayers)}–${v(g.people.maxPlayers)} players`
  const setup = g.setupSteps?.length ? `SET UP:\n${g.setupSteps.map((s) => `• ${s}`).join('\n')}` : ''
  const reset = g.resetSteps?.length ? `RESET:\n${g.resetSteps.map((s) => `• ${s}`).join('\n')}` : ''
  const safety = g.carpetAndSafety?.length ? `SAFETY:\n${g.carpetAndSafety.map((s) => `• ${s}`).join('\n')}` : ''
  const notes = [g.hostScript, `WIN: ${g.winCondition}`, safety, reset].filter(Boolean).join('\n\n')
  const props = (g.materials ?? []).map((m) => `${v(m.total) ?? ''} ${m.name}`.trim()).join(' · ')
  const common = { title: g.christmasName, emoji: EMOJI[id] ?? '🎄', who: players, notes, helpers: setup, props, minutes: mins(((g.time.explainS.max + g.time.playHeatS.max) / 2) + 60), eyebrow: `${g.format === 'solo' ? 'Solo' : g.format === 'pair' ? 'Pairs' : 'Teams'} · ${players}` }
  if (id === 'candy-cane-grab') {
    const t = g.scoring.teamPoints
    segments[id] = { type: 'elimination', kind: 'active', ...common, rules: g.rules, itemName: 'candy cane', itemEmoji: '🍬', defaultPlayers: v(g.people.idealPlayers), placements: [v(t.first), v(t.middle)] }
  } else {
    segments[id] = { type: 'contest', kind: 'active', ...common, format: g.format, rules: g.rules, scoring: scoringOf(g), perPerson: true, timerSeconds: g.time.playHeatS.max, defaultSideSize: 4 }
  }
  if (g.status === 'on_hold') segments[id].optional = true
}

/* ---------- interludes ---------- */
for (const i of cat.interludes) {
  const base = { kind: 'sit', minutes: mins((i.durationS.min + i.durationS.max) / 2), notes: i.hostScript, optional: true }
  if (i.kind === 'trivia') segments[i.id] = { type: 'quiz', ...base, title: i.name, emoji: '🎄', mode: 'trivia', eyebrow: 'Team huddle · first correct hand scores', rounds: [{ questions: i.sampleQuestions.map((q) => ({ q: q.prompt, a: q.answer })) }], perCorrect: i.teamPointsPerCorrect.value, winBonus: 0 }
  else if (i.kind === 'name-that-tune') segments[i.id] = { type: 'quiz', ...base, title: i.name, emoji: '🎵', mode: 'tune', eyebrow: 'Name that tune', rounds: [{ questions: i.songTitles.map((t, n) => ({ q: `🎵 Tune #${n + 1}: name that song!`, a: t })) }], perCorrect: i.teamPointsPerCorrect.value, winBonus: 0 }
  else if (i.kind === 'karaoke-or-singalong') segments[i.id] = { type: 'cards', ...base, kind: 'break', title: i.name, emoji: '🎤', eyebrow: 'Break', heading: 'Sing along!', lede: 'Grab your cocoa and sing', cards: i.songTitles.map((t) => ({ emoji: '🎶', title: t })) }
}

/* ---------- finale ---------- */
const f = cat.finale
segments['pass-the-present'] = { type: 'race', kind: 'finale', title: f.name, emoji: '🎁', who: 'Whole teams', minutes: mins((plan.totals.finaleDurationS)), eyebrow: 'The finale · 20 points', notes: [f.hostScript, ...f.rules.map((r) => `• ${r}`)].join('\n'), props: '2 giant wrapped parcels, 14 layers each, chocolates between layers', rules: f.rules.slice(0, 3), layers: 14, treats: [3, 6, 9, 12], prize: 'The prize in the middle!', points: 20 }

/* ---------- hand-written slides ---------- */
const mingleCards = cat.mingle.questions.map((q) => ({ emoji: { song: '🎵', movie: '🎬', food: '🍪', gift: '🎁' }[q.id] ?? '❓', label: 'Ask', title: q.prompt.replace(/^What is your /, '').replace(/\?$/, '?').replace(/^./, (c) => c.toUpperCase()) }))
Object.assign(segments, {
  welcome: { type: 'hero', kind: 'mingle', title: 'Welcome', emoji: '🎄', minutes: 20, eyebrow: 'Family Christmas Game Night', heading: 'The Reindeer Games', lede: 'Reindeer vs. Snow Leopards', footnote: 'Grab a name tag · fill a mug · ask everyone four questions', notes: 'Leave this up while people arrive (about 20 minutes). Greeters hand out name tags (name, family, team). Point people to the hot chocolate.' },
  mingle: { type: 'cards', kind: 'mingle', title: 'Get to know you', emoji: '🗣️', minutes: 2, eyebrow: 'Ask everyone!', heading: 'Ask everyone!', lede: 'Remember what people tell you. It’s worth points later!', cards: mingleCards, notes: 'Say it out loud: “Remember what people tell you! We’ll ask the crowd about the players, and if you know their answer your team scores.”\nEveryone gives the SAME answer to everyone who asks.' },
  'how-you-win': { type: 'steps', kind: 'info', title: 'How you win', emoji: '🏆', minutes: 3, eyebrow: 'Three ways to win', heading: 'Three ways to win tonight', steps: ['YOU: win a game, pick a prize from the prize table', 'YOUR FAMILY: a ⭐ for every family member who scores', 'YOUR TEAM: points on the big board!'], cards: [{ label: 'Most games', text: '1–2 points per player' }, { label: 'Remember Me', text: '2 points' }, { label: 'The finale', text: '20 points' }], notes: 'Individuals: small prize from the prize table. Families: gold star on the family poster, most stars wins the family gift card. Teams: points on the big board.' },
  teams: { type: 'teams', kind: 'info', title: 'Teams', emoji: '🦌', minutes: 2, eyebrow: 'Check your name tag', heading: 'Tonight’s teams', blurbs: { reindeer: 'Red name tags · this side of the room', 'snow-leopards': 'Blue name tags · that side of the room' }, notes: 'Have each team cheer when their name is called. Point to which side of the circle each team sits on.' },
  remember: { type: 'remember', kind: 'remember', title: 'Remember Me?', emoji: '🧠', minutes: 1.5, points: 2, notes: 'Pick a player who just played. The app picks one of the four questions. First correct hand scores 2 for their team. Players (and their families) can’t answer about themselves.' },
  board: { type: 'board', kind: 'info', title: 'Big board', emoji: '📊', minutes: 1.5, eyebrow: 'Where we stand', heading: 'The Big Board', notes: 'Read the score out loud with energy. Pause for the cheers.' },
  awards: { type: 'awards', kind: 'finale', title: 'Awards', emoji: '🏆', minutes: 5, teamPrize: 'First in line for dessert + bragging rights', familyPrize: 'Family gift card', notes: 'Read slowly for drama: team champions, then family of the night, then best memory.' },
  goodnight: { type: 'hero', kind: 'info', title: 'Goodnight', emoji: '🌟', minutes: 2, eyebrow: 'Thanks for coming', heading: 'Merry Christmas!', lede: '“For unto us a child is born, unto us a son is given.”', footnote: 'Isaiah 9:6', notes: 'Thank the helpers and whoever brought cookies. Invite everyone to one last hot chocolate and ask for hands to put the chairs back.' },
})

writeFileSync(join(app, 'content/library.json'), JSON.stringify({ segments }, null, 2) + '\n')

/* ---------- show: the 2026 plan ---------- */
const run = ['welcome', 'mingle', 'how-you-win', 'teams']
let rem = 0
const remember = () => ({ use: 'remember', id: `remember-${++rem}` })
const rows = plan.runOfShow.filter((r) => r.kind !== 'setup')
let lastBlock = null, sinceRemember = 0
for (const r of rows) {
  if (r.kind === 'game') { run.push(r.id); sinceRemember++ }
  else if (r.kind === 'interlude') { if (sinceRemember >= 2) { run.push(remember()); sinceRemember = 0 } run.push(r.id) }
  else if (r.kind === 'finale') { if (sinceRemember >= 1) run.push(remember()); run.push(r.id) }
  if (r.kind === 'game' && r.id === 'let-there-be-light') { run.push(remember()); sinceRemember = 0; run.push({ use: 'board', id: 'board-mid' }) }
}
run.push(remember(), 'board', 'awards', 'goodnight')

const show = {
  id: '2026-christmas', title: 'The Reindeer Games', subtitle: 'Family Christmas Game Night',
  teams: [{ id: 'reindeer', name: 'Reindeer', emoji: '🦌', color: '#d1414b' }, { id: 'snow-leopards', name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' }],
  mingle: cat.mingle.questions.map((q) => ({ id: q.id, label: { song: 'favorite Christmas song', movie: 'favorite Christmas movie', food: 'favorite Christmas food', gift: 'best Christmas gift ever' }[q.id], emoji: { song: '🎵', movie: '🎬', food: '🍪', gift: '🎁' }[q.id], prompt: q.prompt })),
  roster: [],
  run,
}
writeFileSync(join(app, 'shows/2026-christmas.json'), JSON.stringify(show, null, 2) + '\n')
console.log(`library: ${Object.keys(segments).length} segments · show: ${run.length} items`)
console.log(run.map((r) => (typeof r === 'string' ? r : r.id)).join(' → '))

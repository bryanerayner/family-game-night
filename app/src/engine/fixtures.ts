/**
 * Static scene fixtures: every scene in every notable state, served by a
 * do-nothing engine at `?fixture=<name>`. Used for visual QA and as the
 * reference for what the engine should emit for each state.
 */
import type { Engine, HostAction, Scene, Snapshot, Team } from '../contract'

const TEAMS: Team[] = [
  { id: 'reindeer', name: 'Reindeer', emoji: '🦌', color: '#d1414b' },
  { id: 'leopards', name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' },
]
const [R, L] = [TEAMS[0].id, TEAMS[1].id]
const CATS = [{ id: 'song', label: 'favorite Christmas song', emoji: '🎵' }, { id: 'movie', label: 'favorite Christmas movie', emoji: '🎬' }, { id: 'food', label: 'favorite Christmas food', emoji: '🍪' }, { id: 'gift', label: 'best gift ever', emoji: '🎁' }]
const far = () => Date.now() + 47_000

const FAMS = [
  { n: 1, name: 'Miller', emoji: '🎅', team: R, points: 7 }, { n: 2, name: 'Harper', emoji: '🤶', team: L, points: 9 }, { n: 3, name: 'Garcia', emoji: '⛄', team: L, points: 6 },
  { n: 4, name: 'Nguyen', emoji: '🦌', team: R, points: 5 }, { n: 5, name: 'Okonkwo', emoji: '🎁', team: R, points: 4 }, { n: 6, name: 'Patel', emoji: '🍪', team: L, points: 2 },
]
export const FIXTURES: Record<string, Scene> = {
  'prizes-intro': { type: 'prizes', title: 'The Prize Ceremony', eyebrow: 'Thank you for playing!', plan: 'Everybody Wins', step: 0, total: 9, totalValue: 175, given: [] },
  'prizes-card': { type: 'prizes', title: 'The Prize Ceremony', eyebrow: 'Thank you for playing!', plan: 'Everybody Wins', step: 6, total: 9, totalValue: 175,
    current: { amount: 25, title: 'Third Place', reason: '18 points', family: 'Nguyen', emoji: '🦌', team: R },
    given: [{ amount: 10, title: 'Good Sport', reason: 'host’s choice', who: 'Walt', hostPick: true }, { amount: 10, title: 'Memory Masters', reason: 'remembered 3 facts', family: 'Miller', emoji: '🎅' }, { amount: 10, title: 'Trivia Titans', reason: '6 trivia points', family: 'Harper', emoji: '🤶' }, { amount: 10, title: 'Team Players', reason: '11 points from team wins', family: 'Okonkwo', emoji: '🎁' }, { amount: 10, title: 'Never Give Up', reason: 'played every game with heart', family: 'Patel', emoji: '🍪' }] },
  'prizes-grand': { type: 'prizes', title: 'The Prize Ceremony', eyebrow: 'Thank you for playing!', plan: 'Everybody Wins', step: 9, total: 9, totalValue: 175,
    current: { amount: 50, title: 'Family of the Night', reason: '22 points', family: 'Miller', emoji: '🎅', team: R }, given: [] },
  'standings': { type: 'standings', title: 'The Standings', eyebrow: 'Hook the Ornaments', headline: '🦌 Reindeer won Hook the Ornaments!', now: [...FAMS].map((f) => (f.team === R ? { ...f, points: f.points + 3 } : f)).sort((a, b) => b.points - a.points), prev: Object.fromEntries(FAMS.map((f) => [f.name, f.points])), teamWins: { [R]: 4, [L]: 3 }, prevTeamWins: { [R]: 3, [L]: 3 } },
  'standings-still': { type: 'standings', title: 'The Standings', eyebrow: 'Where we stand', now: [...FAMS].sort((a, b) => b.points - a.points), prev: Object.fromEntries(FAMS.map((f) => [f.name, f.points])), teamWins: { [R]: 3, [L]: 3 }, prevTeamWins: { [R]: 3, [L]: 3 } },
  'question-turn': { type: 'question', eyebrow: 'Kids’ Christmas trivia', index: 1, total: 6, question: 'What brought Frosty the Snowman to life?', answerRevealed: false, turn: { family: 'Miller', emoji: '🎅', team: R } },
  'question-steal': { type: 'question', eyebrow: 'Kids’ Christmas trivia', index: 1, total: 6, question: 'What brought Frosty the Snowman to life?', answerRevealed: false, steal: true },
  'question-answered': { type: 'question', eyebrow: 'Kids’ Christmas trivia', index: 1, total: 6, question: 'What brought Frosty the Snowman to life?', answer: 'A magic hat', answerRevealed: true, answeredBy: { family: 'Harper', emoji: '🤶', team: L }, verdict: 'correct' },
  'jingle-video': { type: 'question', eyebrow: 'Finish the Jingle', round: 'Round 1: the classics', index: 0, total: 12, question: '“The best part of wakin’ up is…”', answerRevealed: false, turn: { family: 'Garcia', emoji: '⛄', team: L }, video: { id: 'dQw4w9WgXcQ', start: 0, stop: 8, mode: 'idle', nonce: 0, key: 'fx:0' } },
  'hero': { type: 'hero', tone: 'green', eyebrow: 'Family Christmas Game Night', title: 'The Reindeer Games', lede: 'Reindeer vs. Snow Leopards', footnote: 'Grab a name tag · fill a mug · ask everyone four questions' },
  'hero-countdown': { type: 'hero', eyebrow: 'Intermission', title: 'Carols & Cocoa', lede: 'Refill your hot chocolate!', countdownTo: Date.now() + 14 * 60_000 },
  'steps-partial': { type: 'steps', eyebrow: 'Candy Cane Grab', title: 'How to play', steps: ['Walk around the table while the music plays', 'When it stops, grab one candy cane', 'No candy cane? You’re out!'], revealed: 2, cards: [{ label: 'Win', text: 'Last one standing' }] },
  'cards': { type: 'cards', eyebrow: 'Get to know you', title: 'Ask everyone!', lede: 'Four things to find out', revealed: 4, cards: [{ emoji: '🎵', label: 'Ask', title: 'Favorite Christmas song?' }, { emoji: '🎬', label: 'Ask', title: 'Favorite Christmas movie?' }, { emoji: '🍪', label: 'Ask', title: 'Favorite Christmas food?' }, { emoji: '🎁', label: 'Ask', title: 'Best gift you ever got?' }] },
  'teams': { type: 'teams', eyebrow: 'Check your name tag', title: 'Tonight’s teams', blurbs: { [R]: 'Red tags · this side', [L]: 'Blue tags · that side' } },
  'question-ask': { type: 'question', eyebrow: 'Finish the Jingle', round: 'Classics', index: 0, total: 6, question: '“The best part of wakin’ up is…”', answerRevealed: false, tally: { [R]: 0, [L]: 0 } },
  'question-buzzed': { type: 'question', eyebrow: 'Finish the Jingle', round: 'Classics', index: 1, total: 6, question: '“Easy, breezy, beautiful…”', answerRevealed: false, buzzed: L, tally: { [R]: 1, [L]: 0 } },
  'question-answer': { type: 'question', eyebrow: 'Finish the Jingle', round: 'Classics', index: 1, total: 6, question: '“Easy, breezy, beautiful…”', answer: 'CoverGirl!', answerRevealed: true, winner: R, verdict: 'correct', tally: { [R]: 2, [L]: 0 } },
  'question-long': { type: 'question', eyebrow: 'Grown-ups round', round: 'Grown-ups only', index: 0, total: 6, question: 'Legend says that at the Council of Nicaea in AD 325, St. Nicholas slapped which man for denying that Jesus was fully God?', answer: 'Arius', answerRevealed: true, tally: { [R]: 0, [L]: 0 } },
  'question-card': { type: 'question', eyebrow: 'Christmas Trivia', index: 0, total: 6, question: '', answerRevealed: false, interstitial: { title: 'Kids round!', text: 'Only kids may answer. Grown-ups, hands down!' } },
  'elim-setup': { type: 'elimination', eyebrow: 'Game 1 · Everyone', title: 'Candy Cane Grab', heat: 'Kids round', phase: 'setup', players: 12, startPlayers: 12, itemEmoji: '🍬', itemName: 'candy cane', items: 11, round: 1 },
  'elim-music': { type: 'elimination', eyebrow: 'Game 1 · Everyone', title: 'Candy Cane Grab', heat: 'Kids round', phase: 'music', players: 9, startPlayers: 12, itemEmoji: '🍬', itemName: 'candy cane', items: 8, round: 4 },
  'elim-grab': { type: 'elimination', eyebrow: 'Game 1 · Everyone', title: 'Candy Cane Grab', heat: 'Grown-ups round', phase: 'grab', players: 5, startPlayers: 12, itemEmoji: '🍬', itemName: 'candy cane', items: 4, round: 8 },
  'elim-won': { type: 'elimination', eyebrow: 'Game 1 · Everyone', title: 'Candy Cane Grab', heat: 'Kids round', phase: 'won', players: 1, startPlayers: 12, itemEmoji: '🍬', itemName: 'candy cane', items: 0, round: 12, winner: L },
  'race-mid': { type: 'race', eyebrow: 'The finale · 20 points', title: 'Pass the Present', layers: 14, peeled: { [R]: 6, [L]: 4 }, treats: [3, 6, 9, 12], prize: 'Gift card!' },
  'race-won': { type: 'race', eyebrow: 'The finale · 20 points', title: 'Pass the Present', layers: 14, peeled: { [R]: 14, [L]: 11 }, treats: [3, 6, 9, 12], prize: 'Gift card!', winner: R },
  'tally-setup': { type: 'tally', eyebrow: 'Game 3 · Little kids', title: 'Snowball Scramble', unit: 'snowballs', phase: 'setup', entries: [{ name: 'Kid 1', count: 0 }, { name: 'Kid 2', count: 0 }, { name: 'Kid 3', count: 0 }, { name: 'Kid 4', count: 0 }], footnote: '' },
  'tally-running': { type: 'tally', eyebrow: 'Game 3 · Little kids', title: 'Snowball Scramble', unit: 'snowballs', phase: 'running', entries: [{ name: 'Mia', count: 0 }, { name: 'Leo', count: 0 }, { name: 'Ava', count: 0 }, { name: 'Sam', count: 0 }, { name: 'Zoe', count: 0 }, { name: 'Max', count: 0 }], endsAt: far() },
  'tally-result': { type: 'tally', eyebrow: 'Game 3 · Little kids', title: 'Snowball Scramble', unit: 'snowballs', phase: 'result', entries: [{ name: 'Mia', count: 12 }, { name: 'Leo', count: 9 }, { name: 'Ava', count: 17 }, { name: 'Sam', count: 7 }], leader: 'Ava', footnote: 'Every little player gets a treat! 🍬' },
  'heat-ready': { type: 'heat', eyebrow: 'Game 5 · Couples', title: 'Blindfold Feeding', round: 'Round 1', phase: 'ready', contestants: [{ name: 'Mike & Sara', team: R }, { name: 'Tom & Jen', team: L }, { name: 'Dave & Amy', team: R }, { name: 'Bill & Kay', team: L }] },
  'heat-result': { type: 'heat', eyebrow: 'Game 5 · Couples', title: 'Blindfold Feeding', round: 'Round 1', phase: 'result', winner: 1, contestants: [{ name: 'Mike & Sara', team: R }, { name: 'Tom & Jen', team: L }, { name: 'Dave & Amy', team: R }] },
  'knockout': { type: 'knockout', eyebrow: 'Game 7 · 99 to Beat style', title: 'Last One Standing', challenge: 'Stack 10 cups into a tree', challengeIndex: 1, players: ['Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'].map((name, i) => ({ name, team: i % 2 ? L : R, out: i === 2 || i === 4 })) },
  'knockout-won': { type: 'knockout', eyebrow: 'Game 7 · 99 to Beat style', title: 'Last One Standing', challenge: 'Candy cane on a spoon', challengeIndex: 7, winner: 3, players: ['Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'].map((name, i) => ({ name, team: i % 2 ? L : R, out: i !== 3 })) },
  'versus-ready': { type: 'versus', eyebrow: 'Game 8', title: 'Don’t-Laugh Karaoke', song: 'All I Want for Christmas Is You', round: 1, rounds: 3, phase: 'ready', names: { [R]: 'Pastor Tim', [L]: 'Grandma Jo' } },
  'versus-live': { type: 'versus', eyebrow: 'Game 8', title: 'Don’t-Laugh Karaoke', song: 'All I Want for Christmas Is You', round: 2, rounds: 3, phase: 'live', names: { [R]: 'Pastor Tim', [L]: 'Grandma Jo' }, endsAt: far() },
  'versus-result': { type: 'versus', eyebrow: 'Game 8', title: 'Don’t-Laugh Karaoke', song: 'All I Want for Christmas Is You', round: 2, rounds: 3, phase: 'result', names: { [R]: 'Pastor Tim', [L]: 'Grandma Jo' }, winner: R, how: 'Grandma Jo laughed first!' },
  'remember-pick': { type: 'remember', phase: 'pick', categories: CATS, points: 2 },
  'remember-ask': { type: 'remember', phase: 'asking', who: 'Ava', category: CATS[1], categories: CATS, points: 2 },
  'board': { type: 'board', eyebrow: 'Where we stand', title: 'The Big Board' },
  'awards-0': { type: 'awards', step: 0 },
  'awards-3': { type: 'awards', step: 3, team: { winner: R, prize: 'First in line for dessert!' }, family: { name: 'The Millers', stars: 4, prize: 'Movie night gift card' }, bestMemory: { name: 'Ava', count: 5 } },
}

export function fixtureSnapshot(name: string): Snapshot {
  const scene = FIXTURES[name] ?? FIXTURES.hero
  const actions: HostAction[] = [
    { id: 'advance', label: 'Next step', keys: [' '], tone: 'primary', primary: true, big: true },
    { id: 'a', label: '🦌 Reindeer got it', keys: ['1'], tone: 'team', team: R },
    { id: 'b', label: '❄️ Leopards got it', keys: ['2'], tone: 'team', team: L },
    { id: 'x', label: 'Wrong', keys: ['x'], tone: 'bad' },
  ]
  const names = Object.keys(FIXTURES)
  return {
    rev: 1, show: { id: 'fixture', title: 'The Reindeer Games', subtitle: 'Family Christmas Game Night', teams: TEAMS },
    segments: names.slice(0, 12).map((n) => ({ id: n, title: n, kind: 'active' as const, minutes: 5 })), cursor: 0,
    notes: 'Fixture notes.', hint: `Fixture: ${name}`, scene, actions, scores: { [R]: 4, [L]: 3 }, stars: { Millers: 4, Chen: 2, Park: 1 },
    roster: [], recent: [], canBack: true, fx: [], log: [], families: FAMS.map((f) => ({ ...f, members: [] })),
  }
}

export function createFixtureEngine(name: string): Engine {
  const snap = fixtureSnapshot(name)
  return { getSnapshot: () => snap, subscribe: () => () => {}, dispatch: () => {} }
}

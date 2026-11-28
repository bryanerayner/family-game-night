/**
 * MOCK ENGINE: disposable stand-in so the UI can be built and tested.
 * The real engine (Grok) replaces this by implementing `Engine` from
 * ../contract. Nothing in the UI imports this file except main.tsx.
 * Behaviour here is deliberately thin: just enough to drive every scene.
 */
import type { Command, Engine, Fx, HostAction, Scene, SegmentView, Snapshot, Team } from '../contract'

const TEAMS: Team[] = [
  { id: 'reindeer', name: 'Reindeer', emoji: '🦌', color: '#d1414b' },
  { id: 'leopards', name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' },
]
const [R, L] = [TEAMS[0].id, TEAMS[1].id]

interface Seg extends SegmentView {
  phases: number
  scene: (p: number, s: Local) => Scene
  notes: string
  helpers?: string
  props?: string
}
interface Local { p: number; a: number; b: number; out: number[] }

const Q = [
  ['“The best part of wakin’ up is…”', 'Folgers in your cup!'],
  ['“Easy, breezy, beautiful…”', 'CoverGirl'],
  ['“Like a good neighbor…”', 'State Farm is there'],
]

const SEGS: Seg[] = [
  { id: 'cover', title: 'Welcome', kind: 'mingle', emoji: '🎄', minutes: 20, phases: 1, notes: 'Leave this up while people arrive. Greeters hand out name tags.', helpers: 'Greeters: name tags at the door. Cocoa bar open.', props: 'Name tags, cocoa',
    scene: () => ({ type: 'hero', tone: 'green', eyebrow: 'Family Christmas Game Night', title: 'The Reindeer Games', lede: 'Reindeer vs. Snow Leopards', footnote: 'Grab a name tag · fill a mug · ask everyone four questions' }) },
  { id: 'rules', title: 'How you win', kind: 'info', emoji: '🏆', minutes: 3, phases: 5, notes: 'Three ways to win: you, your family, your team.',
    scene: (p) => ({ type: 'steps', eyebrow: 'How you win', title: 'Three ways to win tonight', steps: ['You win a game → pick a prize', 'Your family earns a ⭐ per win', 'Your team scores points on the big board'], revealed: p, cards: [{ label: 'Game win', text: '10 points' }, { label: 'Remember Me', text: '2 points' }, { label: 'Finale', text: '20 points' }] }) },
  { id: 'teams', title: 'Teams', kind: 'info', emoji: '🦌', minutes: 2, phases: 1, notes: 'Have each team cheer when called.',
    scene: () => ({ type: 'teams', eyebrow: 'Check your name tag', title: 'Tonight’s teams', blurbs: { [R]: 'Red name tags · this side of the room', [L]: 'Blue name tags · that side of the room' } }) },
  { id: 'candy', title: 'Candy Cane Grab', kind: 'active', emoji: '🍬', minutes: 8, who: 'Everyone', phases: 5, notes: 'Walk around the table; when the music stops, grab one. One fewer cane each round.', helpers: 'Set the center table + candy canes.', props: 'Table, tablecloth, candy canes, speaker',
    scene: (p, s) => ({ type: 'elimination', eyebrow: 'Game 1 · Everyone', title: 'Candy Cane Grab', heat: 'Kids round', phase: (['setup', 'music', 'grab', 'music', 'won'] as const)[p], players: 8 - s.a, startPlayers: 8, itemEmoji: '🍬', itemName: 'candy cane', items: Math.max(0, 7 - s.a), round: s.a + 1, winner: p === 4 ? R : undefined }) },
  { id: 'jingle', title: 'Finish the Jingle', kind: 'sit', emoji: '🎤', minutes: 8, who: 'Teens + grown-ups', phases: 7, notes: 'First to buzz and finish it right scores.', helpers: 'Clear the table. Spread snowballs + hoops.', props: 'Hula hoops, cotton balls',
    scene: (p, s) => ({ type: 'question', eyebrow: 'Game 2 · Buzzer', round: 'Classics', index: Math.min(p >> 1, 2), total: 3, question: Q[Math.min(p >> 1, 2)][0], answer: Q[Math.min(p >> 1, 2)][1], answerRevealed: p % 2 === 1, buzzed: p % 2 === 0 && p > 0 && s.b ? L : undefined, winner: p % 2 === 1 ? (s.a % 2 ? L : R) : undefined, verdict: p % 2 === 1 ? 'correct' : undefined, tally: { [R]: s.a, [L]: s.b } }) },
  { id: 'snow', title: 'Snowball Scramble', kind: 'little', emoji: '⛄', minutes: 6, who: 'Ages 3–6', phases: 5, notes: 'One minute of snowy chaos. Every kid gets a treat.', props: 'Hoops, 100 cotton balls',
    scene: (p, s) => ({ type: 'tally', eyebrow: 'Game 3 · Little kids', title: 'Snowball Scramble', unit: 'snowballs', phase: (['setup', 'ready', 'running', 'counting', 'result'] as const)[p], entries: [{ name: 'Mia', count: 12 + s.a }, { name: 'Leo', count: 9 }, { name: 'Ava', count: 15 }, { name: 'Sam', count: 7 }], endsAt: p === 2 ? Date.now() + 54000 : undefined, leader: p === 4 ? 'Ava' : undefined, footnote: 'Every little player gets a treat!' }) },
  { id: 'feed', title: 'Blindfold Feeding', kind: 'active', emoji: '🥧', minutes: 10, who: 'Married couples', phases: 4, notes: 'Wife feeds husband blindfolded. First empty cup wins.', helpers: 'Chairs, bibs, pudding, tarp.', props: 'Blindfolds, pudding, spoons, bibs',
    scene: (p) => ({ type: 'heat', eyebrow: 'Game 5 · Couples', title: 'Blindfold Feeding', round: 'Round 1', phase: (['setup', 'ready', 'live', 'result'] as const)[p], contestants: [{ name: 'Mike & Sara', team: R }, { name: 'Tom & Jen', team: L }, { name: 'Dave & Amy', team: R }], endsAt: p === 2 ? Date.now() + 80000 : undefined, winner: p === 3 ? 1 : undefined }) },
  { id: 'karaoke', title: 'Don’t-Laugh Karaoke', kind: 'active', emoji: '🎶', minutes: 7, who: 'Volunteers', phases: 4, notes: 'First to laugh loses. Crowd decides if nobody does.', props: 'Karaoke video, 2 mics',
    scene: (p, s) => ({ type: 'versus', eyebrow: 'Game 8', title: 'Don’t-Laugh Karaoke', song: 'All I Want for Christmas Is You', round: 1, rounds: 3, phase: (['setup', 'ready', 'live', 'result'] as const)[p], names: { [R]: 'Pastor Tim', [L]: 'Grandma Jo' }, endsAt: p === 2 ? Date.now() + 70000 : undefined, winner: p === 3 ? (s.a ? L : R) : undefined, how: 'The other singer laughed!' }) },
  { id: 'standing', title: 'Last One Standing', kind: 'active', emoji: '🥇', minutes: 12, who: '8 mixed-age players', phases: 2, notes: 'Last to finish is out each round.',
    scene: (_p, s) => ({ type: 'knockout', eyebrow: 'Game 7 · 99 to Beat style', title: 'Last One Standing', challenge: ['Hula hoop the longest', 'Stack 10 cups into a tree', 'Candy cane on a spoon'][Math.min(s.out.length, 2)], challengeIndex: s.out.length, players: ['Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'].map((name, i) => ({ name, team: i % 2 ? L : R, out: s.out.includes(i) })), winner: s.out.length >= 7 ? [0, 1, 2, 3, 4, 5, 6, 7].find((i) => !s.out.includes(i)) : undefined }) },
  { id: 'remember', title: 'Remember Me?', kind: 'remember', emoji: '🧠', minutes: 1, phases: 3, notes: 'Pick a player who just played; ask one of the four questions.',
    scene: (p) => ({ type: 'remember', phase: (['pick', 'spinning', 'asking'] as const)[p], who: p ? 'Ava' : undefined, category: p ? { id: 'song', label: 'favorite Christmas song', emoji: '🎵' } : undefined, categories: [{ id: 'song', label: 'favorite Christmas song', emoji: '🎵' }, { id: 'movie', label: 'favorite Christmas movie', emoji: '🎬' }, { id: 'food', label: 'favorite Christmas food', emoji: '🍪' }, { id: 'gift', label: 'best gift ever', emoji: '🎁' }], points: 2, spunAt: p === 1 ? Date.now() : undefined }) },
  { id: 'present', title: 'Pass the Present', kind: 'finale', emoji: '🎁', minutes: 10, who: 'Whole teams', phases: 1, notes: 'Stop the music for both teams at once.', props: '2 giant parcels',
    scene: (_p, s) => ({ type: 'race', eyebrow: 'The finale · 20 points', title: 'Pass the Present', layers: 14, peeled: { [R]: s.a, [L]: s.b }, treats: [3, 6, 9, 12], prize: 'Gift card!', winner: s.a >= 14 ? R : s.b >= 14 ? L : undefined }) },
  { id: 'board', title: 'Big board', kind: 'info', emoji: '📊', minutes: 2, phases: 1, notes: 'Recap the score.', scene: () => ({ type: 'board', eyebrow: 'Where we stand', title: 'The Big Board' }) },
  { id: 'awards', title: 'Awards', kind: 'finale', emoji: '🏆', minutes: 5, phases: 4, notes: 'Read slowly for drama.',
    scene: (p) => ({ type: 'awards', step: p, team: p >= 1 ? { winner: R, prize: 'First in line for dessert!' } : undefined, family: p >= 2 ? { name: 'The Millers', stars: 4, prize: 'Movie night gift card' } : undefined, bestMemory: p >= 3 ? { name: 'Ava', count: 5 } : undefined }) },
]

const SEG_VIEWS: SegmentView[] = SEGS.map(({ id, title, kind, emoji, minutes, who }) => ({ id, title, kind, emoji, minutes, who, optional: id === 'standing' }))

interface State {
  cursor: number
  local: Record<string, Local>
  scores: Record<string, number>
  stars: Record<string, number>
  log: Snapshot['log']
  fx: Fx[]
  startedAt: number
  recent: string[]
}

export function createMockEngine(): Engine {
  const fresh = (): State => ({ cursor: 0, local: {}, scores: { [R]: 0, [L]: 0 }, stars: { Millers: 2 }, log: [], fx: [], startedAt: Date.now(), recent: ['Ava', 'Mia', 'Leo'] })
  let st = fresh()
  const history: string[] = []
  let fxId = 0
  const listeners = new Set<() => void>()
  let snap: Snapshot | null = null

  const loc = (): Local => (st.local[SEGS[st.cursor].id] ??= { p: 0, a: 0, b: 0, out: [] })
  const emit = (f: Omit<Fx, 'id'>) => { st.fx = [...st.fx.slice(-8), { ...f, id: ++fxId }] }
  const score = (team: string, points: number, reason: string) => {
    st.scores[team] = (st.scores[team] ?? 0) + points
    st.log.push({ team, points, reason })
    emit({ kind: 'score', team, points })
    emit({ kind: points > 0 ? 'confetti' : 'sfx', name: points > 0 ? undefined : 'wrong', team })
    if (points > 0) emit({ kind: 'sfx', name: 'win' })
  }
  const push = () => { history.push(JSON.stringify(st)); if (history.length > 200) history.shift() }

  function actions(): HostAction[] {
    const seg = SEGS[st.cursor]; const l = loc()
    const done = l.p >= seg.phases - 1
    const out: HostAction[] = [{ id: 'advance', label: done ? 'Next game ▶' : 'Next step', keys: [' ', 'enter', 'arrowright', 'pagedown'], tone: 'primary', primary: true, big: true }]
    out.push({ id: 'teamA', label: `${TEAMS[0].emoji} ${TEAMS[0].name} +10`, keys: ['1'], tone: 'team', team: R })
    out.push({ id: 'teamB', label: `${TEAMS[1].emoji} ${TEAMS[1].name} +10`, keys: ['2'], tone: 'team', team: L })
    if (seg.kind === 'remember') out.push({ id: 'who', label: 'Who played?', keys: ['w'], prompt: { title: 'Who just played?', suggestions: st.recent } })
    if (seg.id === 'standing') for (let i = 0; i < 8; i++) if (!l.out.includes(i)) out.push({ id: 'out', label: `Out: ${['Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'][i]}`, keys: [String(i + 1)], tone: 'bad', arg: i })
    if (seg.id === 'present') { out.push({ id: 'peelA', label: '🦌 peel', keys: ['a'] }); out.push({ id: 'peelB', label: '❄️ peel', keys: ['d'] }) }
    return out
  }

  function build(): Snapshot {
    const seg = SEGS[st.cursor]; const l = loc()
    const next = SEGS[st.cursor + 1]
    return {
      rev: ++rev,
      show: { id: 'reindeer-games', title: 'The Reindeer Games', subtitle: 'Family Christmas Game Night', teams: TEAMS },
      segments: SEG_VIEWS.map((s, i) => ({ ...s, visited: i < st.cursor })),
      cursor: st.cursor, notes: seg.notes, hint: seg.phases > 1 ? `Step ${l.p + 1} of ${seg.phases}` : undefined,
      scene: seg.scene(l.p, l), actions: actions(), scores: { ...st.scores }, stars: { ...st.stars },
      roster: [{ name: 'Ava Miller', family: 'Miller', team: R }, { name: 'Mia Chen', family: 'Chen', team: L }, { name: 'Leo Park', family: 'Park', team: R }],
      recent: st.recent, helpers: seg.helpers, next: next ? { title: next.title, props: next.props, emoji: next.emoji } : undefined,
      pacing: { offsetSeconds: -45, elapsedSeconds: Math.floor((Date.now() - st.startedAt) / 1000) },
      canBack: history.length > 0 || st.cursor > 0, fx: st.fx, log: st.log,
    }
  }
  let rev = 0
  const publish = () => { snap = build(); listeners.forEach((f) => f()) }

  function dispatch(cmd: Command) {
    if (cmd.type === 'back') {
      const h = history.pop()
      if (h) { const fx = st.fx; st = JSON.parse(h); st.fx = fx }
      else if (st.cursor > 0) st.cursor--
      return publish()
    }
    push()
    const seg = SEGS[st.cursor]; const l = loc()
    if (cmd.type === 'goto') { st.cursor = Math.max(0, Math.min(SEGS.length - 1, cmd.index)); emit({ kind: 'sfx', name: 'whoosh' }) }
    else if (cmd.type === 'score') score(cmd.team, cmd.delta, cmd.reason ?? 'Manual')
    else if (cmd.type === 'star') st.stars[cmd.family] = (st.stars[cmd.family] ?? 0) + (cmd.delta ?? 1)
    else if (cmd.type === 'advance') {
      if (l.p < seg.phases - 1) { l.p++; emit({ kind: 'sfx', name: 'pop' }) }
      else if (st.cursor < SEGS.length - 1) { st.cursor++; emit({ kind: 'sfx', name: 'whoosh' }) }
      else emit({ kind: 'toast', text: 'That’s the end of the show 🎄' })
    } else if (cmd.type === 'action') {
      if (cmd.id === 'advance') return dispatch({ type: 'advance' })
      if (cmd.id === 'teamA') { l.a++; score(R, 10, seg.title) }
      if (cmd.id === 'teamB') { l.b++; score(L, 10, seg.title) }
      if (cmd.id === 'out') { l.out.push(cmd.arg as number); emit({ kind: 'sfx', name: 'wrong' }) }
      if (cmd.id === 'peelA') { l.a = Math.min(14, l.a + 1); emit({ kind: 'sfx', name: 'pop' }) }
      if (cmd.id === 'peelB') { l.b = Math.min(14, l.b + 1); emit({ kind: 'sfx', name: 'pop' }) }
      if (cmd.id === 'who' && cmd.text) st.recent = [cmd.text, ...st.recent]
    } else if (cmd.type === 'resetShow') { st = fresh(); history.length = 0 }
    publish()
  }

  publish()
  return {
    getSnapshot: () => snap!,
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l) },
    dispatch,
  }
}

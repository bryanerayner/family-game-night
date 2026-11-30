// Regenerates content/library.json and shows/2026-christmas.json from the approved
// catalog (data/reindeer-games.json) and the solver's plan (plans/2026-christmas.json).
// The OUTPUT is committed and hand-editable; re-running overwrites it.
//   node scripts/import-catalog.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { CROWD_RULES, FINALE_RULES, WIN_LINE, fixScript } from './crowd-rules.mjs'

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

/** YouTube clips for Finish the Jingle. OFF for the night (untested on the real projector):
 *  the host reads the line and the family finishes it. Flip to true to bring the clips back. */
const USE_VIDEO = false
const clip = (id) => (USE_VIDEO ? { video: { youtube: id, start: 0, stop: -4, tuned: false } } : {})

/* ---------- catalog games ---------- */
for (const g of cat.games) {
  const id = g.id
  const players = `${v(g.people.minPlayers)}–${v(g.people.maxPlayers)} players`
  const setup = g.setupSteps?.length ? `SET UP:\n${g.setupSteps.map((s) => `• ${s.replace(/during Interlude [A-Z]/g, 'before the show').replace(/Mitts stay on from Jingle Bell Sort\./, 'Mitts on.')}`).join('\n')}` : ''
  const reset = g.resetSteps?.length ? `RESET:\n${g.resetSteps.map((s) => `• ${s.replace(/\b(the )?\d+ to \d+ minute Interlude [A-Z] reset/g, 'the next sit-down round').replace(/Interlude [A-Z]/g, 'the next sit-down round').replace(/Reel in the Gift or /g, '')}`).join('\n')}` : ''
  const safety = g.carpetAndSafety?.length ? `SAFETY:\n${g.carpetAndSafety.map((s) => `• ${s}`).join('\n')}` : ''
  // Old planning-sheet scoring (points per person, middle lines, other games) is dropped: the app's scoring is the only scoring.
  const keep = (g.rules ?? []).filter((r) => !/\b(points?|scores?|scoring|middleApplies|playoff|farthest|Reel in|PLAN\.md|planning|stored|estimated|The show)\b/i.test(r))
  const planning = keep.length ? `HOUSE NOTES (not shown to the crowd):\n${keep.map((r) => `• ${r}`).join('\n')}` : ''
  const notes = [fixScript(g.hostScript, id), `SCORING: ${WIN_LINE}.`, safety, reset, planning].filter(Boolean).join('\n\n')
  const props = (g.materials ?? []).map((m) => `${v(m.total) ?? ''} ${m.name}`.trim()).join(' · ')
  const common = { title: g.christmasName, emoji: EMOJI[id] ?? '🎄', who: players, notes, helpers: setup, props, minutes: mins(((g.time.explainS.max + g.time.playHeatS.max) / 2) + 60), eyebrow: `${g.format === 'solo' ? 'Solo' : g.format === 'pair' ? 'Pairs' : 'Teams'} · ${players}` }
  if (id === 'candy-cane-grab') {
    const t = g.scoring.teamPoints
    segments[id] = { type: 'elimination', kind: 'active', ...common, rules: CROWD_RULES[id] ?? [], itemName: 'candy cane', itemEmoji: '🍬', defaultPlayers: v(g.people.idealPlayers), placements: [v(t.first), v(t.middle)], teamWinPoints: 1 }
  } else {
    segments[id] = { type: 'contest', kind: 'active', ...common, format: g.format, rules: CROWD_RULES[id] ?? [], scoring: scoringOf(g), perPerson: true, teamWinPoints: 1, timerSeconds: g.time.playHeatS.max, defaultSideSize: 4 }
  }
  if (g.status === 'on_hold') segments[id].optional = true
}

/* ---------- interludes ---------- */
for (const i of cat.interludes) {
  const TURNS = 'Families take turns (the screen shows whose turn). Space = right, +1 for that family. N = wrong: anyone can steal (press their number), or Space for nobody.'
  const notes = i.kind === 'name-that-tune' ? `Play 8 to 10 seconds of the tune (songs grandparents know). If nobody has it, play 5 more seconds. ${TURNS}` : i.kind === 'trivia' ? `${TURNS} Too hard? Show the answer and move on.` : i.hostScript
  const base = { kind: 'sit', minutes: mins((i.durationS.min + i.durationS.max) / 2), notes, optional: true }
  if (i.kind === 'trivia') segments[i.id] = { type: 'quiz', ...base, title: i.name, emoji: '🎄', mode: 'trivia', eyebrow: 'Family trivia · +1 for your family', mode: 'rotate', rounds: [{ questions: i.sampleQuestions.map((q) => ({ q: q.prompt, a: q.answer })) }], perCorrect: 1, winBonus: 0 }
  else if (i.kind === 'name-that-tune') segments[i.id] = { type: 'quiz', ...base, title: i.name, emoji: '🎵', mode: 'rotate', eyebrow: 'Name that tune · +1 for your family', rounds: [{ questions: i.songTitles.map((t, n) => ({ q: `🎵 Tune #${n + 1}: name that song!`, a: t })) }], perCorrect: 1, winBonus: 0 }
  else if (i.kind === 'karaoke-or-singalong') segments[i.id] = { type: 'cards', ...base, kind: 'break', title: i.name, emoji: '🎤', eyebrow: 'Break', heading: 'Sing along!', lede: 'Grab your cocoa and sing', cards: i.songTitles.map((t) => ({ emoji: '🎶', title: t })) }
}

// Interlude question sets, rewritten so they don't repeat the kids' round and every question reads cleanly.
const INTERLUDE_QUESTIONS = {
  'interlude-a-trivia': [
    { q: 'What was the name of Mary’s husband?', a: 'Joseph' }, { q: 'What animals were the shepherds watching at night?', a: 'Sheep (their flocks)' },
    { q: 'What is the church season of the four Sundays before Christmas called?', a: 'Advent' }, { q: 'Which plant do people kiss under at Christmas?', a: 'Mistletoe' },
    { q: 'In the song, what wouldn’t the other reindeer let Rudolph join in?', a: 'Any reindeer games' }, { q: 'What color are holly berries?', a: 'Red' },
  ],
  'interlude-e-trivia': [
    { q: 'What does the name “Emmanuel” mean?', a: 'God with us' }, { q: 'Which two Gospels tell the story of Jesus’ birth?', a: 'Matthew and Luke' },
    { q: 'On the first day of Christmas, what did my true love give to me?', a: 'A partridge in a pear tree' }, { q: 'What is the name of the town the Grinch looks down on?', a: 'Whoville' },
    { q: 'Which red-and-green Christmas flower comes from Mexico?', a: 'The poinsettia' }, { q: 'Name any two of Santa’s reindeer, not Rudolph.', a: 'Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner (or Donder), Blitzen' },
  ],
  // Same songs as the catalog, with the accepted alternate titles on the reveal.
  'interlude-b-name-that-tune': [
    { q: '🎵 Tune #1: name that song!', a: 'Jingle Bells' }, { q: '🎵 Tune #2: name that song!', a: 'Silent Night' }, { q: '🎵 Tune #3: name that song!', a: 'Joy to the World' }, { q: '🎵 Tune #4: name that song!', a: 'O Come, All Ye Faithful (Adeste Fideles)' }, { q: '🎵 Tune #5: name that song!', a: 'The First Noel (Nowell)' }, { q: '🎵 Tune #6: name that song!', a: 'Hark! The Herald Angels Sing' }, { q: '🎵 Tune #7: name that song!', a: 'We Wish You a Merry Christmas' }, { q: '🎵 Tune #8: name that song!', a: 'Frosty the Snowman' }, { q: '🎵 Tune #9: name that song!', a: 'Rudolph the Red-Nosed Reindeer' },
  ],
}
for (const [id, questions] of Object.entries(INTERLUDE_QUESTIONS)) if (segments[id]) segments[id].rounds = [{ questions }]

/* ---------- finale ---------- */
const f = cat.finale
segments['pass-the-present'] = { type: 'race', kind: 'finale', title: f.name, emoji: '🎁', who: 'Whole teams', minutes: mins((plan.totals.finaleDurationS)), eyebrow: 'The finale · +3 for every family on the winning team', notes: [fixScript(f.hostScript), 'SCORING: the team that reaches the middle first wins: +3 for every family on it. Both on the same stop → both teams win.'].join('\n\n'), props: '2 giant wrapped parcels, 14 layers each, chocolates between layers', rules: FINALE_RULES, layers: 14, treats: [3, 6, 9, 12], prize: 'The prize in the middle!', points: 3 }

/* ---------- hand-written slides ---------- */
const SHORT_Q = { gift: 'Best Christmas gift ever?' }
const mingleCards = cat.mingle.questions.map((q) => SHORT_Q[q.id] ? { emoji: '🎁', label: 'Ask', title: SHORT_Q[q.id] } : ({ emoji: { song: '🎵', movie: '🎬', food: '🍪', gift: '🎁' }[q.id] ?? '❓', label: 'Ask', title: q.prompt.replace(/^What is your /, '').replace(/\?$/, '?').replace(/^./, (c) => c.toUpperCase()) }))
Object.assign(segments, {
  welcome: { type: 'hero', kind: 'info', title: 'Welcome', emoji: '🎄', minutes: 2, eyebrow: 'Family Christmas Game Night', heading: 'The Reindeer Games', lede: 'Reindeer vs. Snow Leopards', footnote: 'Grab a name tag · fill a mug · ask everyone four questions', notes: 'Start of the show: welcome everyone, thank the helpers. (The “Ask everyone!” questions slide was up during arrival.)' },
  mingle: { type: 'cards', kind: 'mingle', showAll: true, title: 'Ask everyone!', emoji: '🗣️', minutes: 20, eyebrow: 'Ask everyone!', heading: 'Ask everyone!', lede: 'Remember what people tell you. It’s worth points later!', cards: mingleCards, notes: 'Leave this up while people arrive (about 20 minutes). All four questions are on screen. Say it out loud as people come in: “Ask everyone these four questions and REMEMBER the answers! After every trivia round we put someone in the spotlight, and if you know their answer, your family scores.” Everyone gives the SAME answer to everyone who asks.' },
  'how-you-win': { type: 'steps', kind: 'info', title: 'How you win', emoji: '🏆', minutes: 3, eyebrow: 'How scoring works', heading: 'How you win tonight', steps: ['Your TEAM wins a game → every family on it +1', 'Trivia: get it right → +1 for YOUR family', 'Remember Me: know their answer → +1 (not your own family!)', 'Finale: Pass the Present → +3 per family'], cards: [{ label: 'Most family points', text: 'wins the $50 gift card' }, { label: 'Next three families', text: 'win $25 gift cards' }, { label: 'Every other family', text: 'takes home a $10 card' }], notes: 'Say it simply: “Your team wins games, your family wins points. When your team wins, every family on it gets a point. In trivia, families take turns, and a right answer is a point for your family. Remember Me: if you remember something about the person I call out, and you are not in their family, your family gets a point. The finale is worth three.”' },
  teams: { type: 'teams', kind: 'info', title: 'Teams', emoji: '🦌', minutes: 2, eyebrow: 'Check your name tag', heading: 'Tonight’s teams', blurbs: { reindeer: 'Red name tags · this side', 'snow-leopards': 'Blue name tags · that side' }, notes: 'Have each team cheer when their name is called. Point to which side of the circle each team sits on.' },
  remember: { type: 'remember', kind: 'remember', title: 'Remember Me?', emoji: '🧠', minutes: 1.5, points: 1, notes: 'Space → type 2–3 letters of the spotlight person → Enter (empty Enter = random). The app picks one of the four questions; read it out. Hands up! The spotlight person says whether an answer is right. Right answer: press the answerer’s FAMILY number (fastest), or Space → their name → Enter. +1 for their family (their own family can’t answer). X = nobody knew · E = different question · A = ask about someone else. Keep it to one or two people: it’s a 90-second palate cleanser.' },
  'finish-the-jingle': { type: 'quiz', kind: 'sit', title: 'Finish the Jingle', emoji: '📺', minutes: 4, mode: 'rotate', eyebrow: 'Family trivia · +1 for your family', heading: 'Finish the Jingle!', perCorrect: 1, notes: 'NO VIDEO TONIGHT: you READ each line out loud, with gusto (sing it if you can!). The screen shows only the start of the slogan; the answer appears when you judge it. The family whose turn it is finishes the line. Space = right, N = wrong (anyone can steal). Accept close wording. Round 1 is the grown-ups’ classics, round 2 is snacks and cereal the kids know.', rounds: [
    { label: 'Round 1: the classics', intro: 'I start the commercial. You finish the jingle!', questions: [
      { ...clip('S7LXSQ85jpw'), q: '“The best part of wakin’ up is…”', a: 'Folgers in your cup!' }, { ...clip('qBBYI4AaIPE'), q: '“Easy, breezy, beautiful…”', a: 'CoverGirl!' }, { ...clip('RL-5acsOA8A'), q: '“Like a good neighbor…”', a: 'State Farm is there!' },
      { q: 'Burger King: “Have it…”', a: 'Your way!' }, { q: 'Sara Lee: “Nobody doesn’t like…”', a: 'Sara Lee!' }, { q: 'Skittles: “Taste the…”', a: 'Rainbow!' } ] },
    { label: 'Round 2: snack attack', questions: [
      { ...clip('N8mr4EONAwE'), q: '“Ba da ba ba ba…”', a: 'I’m lovin’ it! (McDonald’s)' }, { ...clip('fRM8aoMXhh8'), q: '“Gimme a break, gimme a break…”', a: 'Break me off a piece of that Kit Kat bar!' }, { ...clip('8RBlqjEEm1s'), q: '“Silly rabbit…”', a: 'Trix are for kids!' },
      { ...clip('Bhnr0C98ct4'), q: '“Snap! Crackle!…”', a: 'Pop! (Rice Krispies)' }, { ...clip('uNLakTmnvq4'), q: '“Melts in your mouth…”', a: 'Not in your hand! (M&M’s)' }, { ...clip('TXB1o7H7ENs'), q: '“They’re…” (Tony the Tiger)', a: 'Gr-r-reat! (Frosted Flakes)' } ] } ] },
  'kids-trivia': { type: 'quiz', kind: 'sit', title: 'Kids’ Christmas trivia', emoji: '🧒', minutes: 3, mode: 'rotate', eyebrow: 'Family trivia · a KID answers for the family', heading: 'Kids’ Christmas Trivia', perCorrect: 1, notes: 'A kid from the family answers (grown-ups may NOT whisper). No kid in the family? A grown-up answers. Space = right, N = wrong (steal: let a KID from another family steal first). Be generous with close answers.', rounds: [{ questions: [
    { q: 'In what town was Jesus born?', a: 'Bethlehem' }, { q: 'Name ONE of the gifts the wise men brought to Jesus.', a: 'Gold, frankincense, or myrrh (any one)' }, { q: 'What brought Frosty the Snowman to life?', a: 'A magic hat (an old silk hat)' },
    { q: 'Which reindeer has a shiny red nose?', a: 'Rudolph' }, { q: 'Who helps Santa make the toys?', a: 'Elves' }, { q: 'What do we hang by the fireplace for Santa to fill?', a: 'Stockings' } ] }] },
  'grownups-trivia': { type: 'quiz', kind: 'sit', title: 'Grown-ups’ trivia', emoji: '🎓', minutes: 3, mode: 'rotate', eyebrow: 'Family trivia · grown-ups answer', heading: 'Grown-ups’ Christmas Trivia', perCorrect: 1, notes: 'Grown-ups answer for the family. Read the 12 Days one slowly: it’s multiple choice. The St. Nicholas one is the crowd-pleaser. After it, tell the story: at the Council of Nicaea (AD 325), Nicholas reportedly slapped Arius for denying that Jesus was fully God. A legend, but a great one.', rounds: [{ questions: [
    { q: 'Legend says St. Nicholas slapped a heretic at the Council of Nicaea (AD 325). Who was it: Arius, Athanasius, or Augustine?', a: 'Arius' }, { q: 'Which country is usually credited with starting the Christmas tree tradition?', a: 'Germany' }, { q: '“Silent Night” was first sung in 1818 in which country?', a: 'Austria' },
    { q: 'Add up every gift on all twelve days of “The Twelve Days of Christmas”, repeats included. Is it 78, 184, or 364?', a: '364' }, { q: 'The world-records book calls it the best-selling single of all time. What Christmas song is it?', a: '“White Christmas” (Bing Crosby)' }, { q: 'In the movie Elf, what are the four main food groups?', a: 'Candy, candy canes, candy corns, and syrup' },
    { q: 'In “Xmas”, the X is a Greek letter: the first letter of “Christ”. Which letter?', a: 'Chi' }, { q: 'Isaac Watts wrote which Christmas favorite as a paraphrase of Psalm 98?', a: '“Joy to the World”' } ] }] },
  'home-alone-trivia': { type: 'quiz', kind: 'sit', title: 'Home Alone trivia', emoji: '🏠', minutes: 3, mode: 'rotate', eyebrow: 'Family trivia · Kevin, you’re on!', heading: 'Home Alone Trivia', perCorrect: 1, notes: 'Everything is about the first Home Alone movie (1990). Accept close answers. Kids often know this one: let anyone steal.', rounds: [{ questions: [
    { q: 'What city does Kevin’s family fly to?', a: 'Paris (accept France)' }, { q: 'What do the two burglars call themselves?', a: 'The Wet Bandits' }, { q: 'What does Kevin order for dinner, “just for me”?', a: 'A (lovely) cheese pizza' },
    { q: 'What creepy-crawly pet does Kevin’s big brother Buzz keep?', a: 'A tarantula (named Axl)' }, { q: 'Kevin pats something on his face and SCREAMS. What is it?', a: 'Aftershave' }, { q: 'What’s Kevin’s last name?', a: 'McCallister' },
    { q: 'Kevin is scared of his snow-shoveling next-door neighbor. What do the kids call him?', a: 'Old Man Marley' },
    { q: 'Who plays Kevin?', a: 'Macaulay Culkin' }, { q: 'Kevin’s mom rides home in a van with a traveling band. What kind of music do they play?', a: 'Polka (Gus Polinski & the Kenosha Kickers)' } ] }] },
  board: { type: 'board', kind: 'info', title: 'Big board', emoji: '📊', minutes: 1.5, eyebrow: 'Where we stand', heading: 'The Big Board', notes: 'Read the score out loud with energy. Pause for the cheers.' },
  awards: { type: 'awards', kind: 'finale', title: 'Team award', emoji: '🏆', minutes: 2, teamOnly: true, teamPrize: 'Bragging rights!', familyPrize: 'Biggest gift card is coming up…', notes: 'Announce the winning TEAM (bragging rights, no card). The families’ prizes are the gift-card ceremony next. Every card is revealed on screen one at a time: hand each one over as it flips.' },
  // ---------- the trivia vault: more family-trivia rounds ----------
  'movie-quotes': { type: 'quiz', kind: 'sit', title: 'Name that movie', emoji: '🎬', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · which Christmas movie?', heading: 'Name That Christmas Movie', perCorrect: 1, notes: 'Read the quote with gusto. Families take turns; wrong = steal.', rounds: [{ questions: [
    { q: '“You’ll shoot your eye out!”', a: 'A Christmas Story' }, { q: '“The best way to spread Christmas cheer is singing loud for all to hear.”', a: 'Elf' },
    { q: '“Every time a bell rings, an angel gets his wings.”', a: 'It’s a Wonderful Life' }, { q: '“I never thought it was such a bad little tree… Maybe it just needs a little love.”', a: 'A Charlie Brown Christmas' },
    { q: '“Happy birthday!” (his very first words)', a: 'Frosty the Snowman' }, { q: '“Seeing is believing, but sometimes the most real things in the world are the things we can’t see.”', a: 'The Polar Express' },
    { q: '“Bah! Humbug!”', a: 'A Christmas Carol (Scrooge)' }, { q: '“Christmas isn’t just a day, it’s a frame of mind.”', a: 'Miracle on 34th Street' } ] }] },
  'finish-the-carol': { type: 'quiz', kind: 'sit', title: 'Finish the carol', emoji: '🎶', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · sing the next words!', heading: 'Finish the Carol', perCorrect: 1, notes: 'Sing or read the start; the family finishes it. Bonus cheer if they sing it.', rounds: [{ questions: [
    { q: '“Silent night, holy night, all is calm…”', a: '…all is bright' }, { q: '“We three kings of Orient are, bearing gifts we traverse…”', a: '…afar' },
    { q: '“O little town of Bethlehem, how still we see thee…”', a: '…lie' }, { q: '“Oh, the weather outside is frightful, but the fire is so…”', a: '…delightful' },
    { q: '“Away in a manger, no crib for a…”', a: '…bed' }, { q: '“Dashing through the snow, in a one-horse…”', a: '…open sleigh' },
    { q: '“Deck the halls with boughs of…”', a: '…holly' }, { q: '“Go tell it on the mountain, over the hills and…”', a: '…everywhere' }, { q: '“Angels we have heard on high, sweetly singing o’er the…”', a: '…plains' } ] }] },
  'nativity-trivia': { type: 'quiz', kind: 'sit', title: 'The first Christmas', emoji: '⭐', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the Nativity', heading: 'The First Christmas', perCorrect: 1, notes: 'All from Luke 1–2 and Matthew 1–2. Accept close answers (e.g. “an angel” is close but not Gabriel: let someone steal).', rounds: [{ questions: [
    { q: 'Which angel visited Mary?', a: 'Gabriel' }, { q: 'Which Roman emperor ordered the census?', a: 'Caesar Augustus (accept Augustus or Caesar)' },
    { q: 'Joseph was from the family line of which king?', a: 'King David' }, { q: 'Where did the shepherds find baby Jesus lying?', a: 'In a manger' },
    { q: 'What did the wise men follow?', a: 'A star' }, { q: 'Which king told the wise men to find baby Jesus and come back to tell him where he was?', a: 'King Herod' },
    { q: 'An angel told Joseph in a dream to take Mary and Jesus and flee to which country?', a: 'Egypt' }, { q: 'Who was Mary’s relative, the mother of John the Baptist?', a: 'Elizabeth' },
    { q: 'In which town did Mary and Joseph live before the trip to Bethlehem?', a: 'Nazareth' } ] }] },
  'around-the-world': { type: 'quiz', kind: 'sit', title: 'Christmas around the world', emoji: '🌍', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · around the world', heading: 'Christmas Around the World', perCorrect: 1, notes: 'Fun facts; accept close answers.', rounds: [{ questions: [
    { q: 'In which country do children set out shoes for Sinterklaas?', a: 'The Netherlands (accept Belgium)' }, { q: 'What is the Mexican tradition of nine nights of processions called?', a: 'Las Posadas' },
    { q: 'In Italy, which kind old witch brings gifts on January 6?', a: 'La Befana' }, { q: 'Which fast food is a Christmas tradition in Japan?', a: 'KFC (fried chicken)' },
    { q: 'In Australia, Christmas comes in which season?', a: 'Summer' }, { q: 'Which country sends London a giant Christmas tree every year?', a: 'Norway' },
    { q: '“Feliz Navidad” means Merry Christmas in which language?', a: 'Spanish' } ] }] },
  'emoji-christmas': { type: 'quiz', kind: 'sit', title: 'Emoji Christmas', emoji: '😀', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · read the emojis', heading: 'Emoji Christmas', perCorrect: 1, notes: 'Everything is on the screen. Great for kids and grandparents alike.', rounds: [{ questions: [
    { q: '☃️ 🎩 ✨', a: 'Frosty the Snowman' }, { q: '🦌 🔴 👃', a: 'Rudolph the Red-Nosed Reindeer' }, { q: '⭐ 👑 👑 👑 🐫', a: 'We Three Kings' },
    { q: '🥁 👦 👶', a: 'The Little Drummer Boy' }, { q: '🥜 🩰 🐭 👑', a: 'The Nutcracker' }, { q: '🌰 🔥', a: 'The Christmas Song (Chestnuts Roasting…)' },
    { q: '🔔 🔔 🔔 🛷', a: 'Jingle Bells' }, { q: '👀 👩 💋 🎅', a: 'I Saw Mommy Kissing Santa Claus' } ] }] },
  'by-the-numbers': { type: 'quiz', kind: 'sit', title: 'Christmas by the numbers', emoji: '🔢', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · how many?', heading: 'Christmas by the Numbers', perCorrect: 1, notes: 'Accept the number; give the story behind it.', rounds: [{ questions: [
    { q: 'How many ghosts visit Scrooge after Marley?', a: '3' }, { q: 'How many reindeer are named in “’Twas the Night Before Christmas”?', a: '8 (no Rudolph!)' },
    { q: 'On the fifth day of Christmas, what did my true love give to me?', a: 'Five golden rings' }, { q: 'How many points does a snowflake usually have?', a: '6' },
    { q: 'How many swans are a-swimming in “The Twelve Days of Christmas”?', a: '7' }, { q: 'How many candles are on an Advent wreath?', a: '4 (5 with the Christ candle)' } ] }] },
  'reindeer-trivia': { type: 'quiz', kind: 'sit', title: 'Santa’s reindeer', emoji: '🦌', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the Reindeer team’s favorite', heading: 'Santa’s Reindeer', perCorrect: 1, notes: 'Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen, and Rudolph.', rounds: [{ questions: [
    { q: 'Which reindeer shares a name with the little archer on Valentine’s cards?', a: 'Cupid' }, { q: 'Which reindeer’s name means “lightning”?', a: 'Blitzen' },
    { q: 'Which reindeer’s name means “thunder”?', a: 'Donner (accept Donder)' }, { q: 'Which reindeer shares a name with a space snowball with a tail?', a: 'Comet' },
    { q: 'Name any three of Santa’s reindeer.', a: 'Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner (Donder), Blitzen, Rudolph' }, { q: 'Who leads the sleigh on a foggy Christmas Eve?', a: 'Rudolph' } ] }] },
  'kids-trivia-2': { type: 'quiz', kind: 'sit', title: 'Kids’ trivia 2', emoji: '🧒', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Kids’ Christmas Trivia 2', perCorrect: 1, notes: 'For the littlest players. Grown-ups may not whisper!', rounds: [{ questions: [
    { q: 'What color is Santa’s suit?', a: 'Red' }, { q: 'What goes on top of the Christmas tree?', a: 'A star (or an angel)' }, { q: 'What is red on Rudolph?', a: 'His nose' },
    { q: 'Where does Santa live?', a: 'The North Pole' }, { q: 'Who helps Santa make the toys?', a: 'Elves' }, { q: 'What do we leave out for Santa?', a: 'Cookies and milk' },
    { q: 'How does Santa get into the house?', a: 'Down the chimney' }, { q: 'What is Frosty’s nose made of?', a: 'A button' } ] }] },
  'carol-stories': { type: 'quiz', kind: 'sit', title: 'Stories behind the carols', emoji: '📜', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · who wrote it?', heading: 'Stories Behind the Carols', perCorrect: 1, notes: 'A grown-up round. After each answer, a one-line story is a nice touch (Watts wrote Joy to the World as a paraphrase of Psalm 98).', rounds: [{ questions: [
    { q: 'Who wrote the words to “Joy to the World”?', a: 'Isaac Watts' }, { q: '“Hark! The Herald Angels Sing” was written by which famous hymn-writer, brother of John Wesley?', a: 'Charles Wesley' },
    { q: 'Which songwriter wrote both “Rudolph the Red-Nosed Reindeer” and “Rockin’ Around the Christmas Tree”?', a: 'Johnny Marks' }, { q: 'Which singing cowboy made “Rudolph the Red-Nosed Reindeer” a hit in 1949?', a: 'Gene Autry' },
    { q: '“Away in a Manger” was long credited to which Reformer, though he didn’t write it?', a: 'Martin Luther' }, { q: 'In “The Twelve Days of Christmas”, what are there eight of?', a: 'Maids a-milking' },
    { q: 'In “Good King Wenceslas”, on which feast day did the king look out?', a: 'The Feast of Stephen (December 26)' }, { q: '“O Holy Night” was first written in which language?', a: 'French (“Minuit, chrétiens”)' } ] }] },
  'movie-characters': { type: 'quiz', kind: 'sit', title: 'Christmas movie characters', emoji: '🍿', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the movies', heading: 'Christmas Movie Characters', perCorrect: 1, notes: 'Accept close answers. Kids often know these better than grown-ups.', rounds: [{ questions: [
    { q: 'In “A Christmas Story”, what does Ralphie want for Christmas?', a: 'A Red Ryder BB gun' }, { q: 'In the 1964 “Rudolph” special, what does Hermey the elf want to be?', a: 'A dentist' },
    { q: 'In “Elf”, what is Buddy’s dad’s job?', a: 'He publishes children’s books' }, { q: 'In “The Polar Express”, what is the first gift of Christmas the boy chooses?', a: 'A bell from Santa’s sleigh' },
    { q: 'In the 1969 “Frosty the Snowman” cartoon, which magician wants the hat back?', a: 'Professor Hinkle' }, { q: 'In “Elf”, which sea creature does Buddy say goodbye to at the North Pole?', a: 'A narwhal (Mr. Narwhal)' },
    { q: 'In “The Santa Clause”, what is Scott Calvin’s son called?', a: 'Charlie' }, { q: 'In “A Charlie Brown Christmas”, which friend recites the Christmas story from Luke?', a: 'Linus' } ] }] },
  'kids-trivia-3': { type: 'quiz', kind: 'sit', title: 'Kids’ trivia 3', emoji: '🧒', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Kids’ Christmas Trivia 3', perCorrect: 1, notes: 'For the littlest players. Grown-ups may not whisper!', rounds: [{ questions: [
    { q: 'What do we hang by the fireplace for Santa to fill?', a: 'Stockings' }, { q: 'What color is the Grinch?', a: 'Green' },
    { q: 'What animals pull Santa’s sleigh?', a: 'Reindeer' }, { q: 'How many legs does a reindeer have?', a: 'Four' },
    { q: 'What do snowmen often have for a nose?', a: 'A carrot (or a button)' }, { q: 'What can you build out of gingerbread?', a: 'A gingerbread house (or a gingerbread man!)' },
    { q: 'Who sang to the shepherds in the sky on the first Christmas?', a: 'Angels' }, { q: 'What shape is a candy cane?', a: 'Like a hook (or the letter J)' } ] }] },
  'christmas-scripture': { type: 'quiz', kind: 'sit', title: 'Finish the Christmas verse', emoji: '📖', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · finish the verse (KJV)', heading: 'Finish the Christmas Verse', perCorrect: 1, notes: 'King James wording. Accept modern translations’ equivalents (e.g. “peace to those on whom his favor rests”).', rounds: [{ questions: [
    { q: '“For unto us a child is born, unto us a son is…” (Isaiah 9:6)', a: '…given' }, { q: '“Glory to God in the highest, and on earth…” (Luke 2:14)', a: '…peace, good will toward men' },
    { q: '“Fear not: for, behold, I bring you good tidings of great…” (Luke 2:10)', a: '…joy' }, { q: '“Behold, a virgin shall conceive, and bear a son, and shall call his name…” (Isaiah 7:14)', a: '…Immanuel (Emmanuel)' },
    { q: '“And the Word was made flesh, and dwelt…” (John 1:14)', a: '…among us' }, { q: '“Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of…” (Isaiah 9:6)', a: '…Peace' },
    { q: '“But Mary kept all these things, and pondered them in her…” (Luke 2:19)', a: '…heart' }, { q: '“For God so loved the world, that he gave his only begotten…” (John 3:16)', a: '…Son' } ] }] },
  'santa-names': { type: 'quiz', kind: 'sit', title: 'Santa around the world', emoji: '🎅', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · who brings the gifts?', heading: 'Santa Around the World', perCorrect: 1, notes: 'Accept close pronunciations.', rounds: [{ questions: [
    { q: 'In Britain, Santa is traditionally called…?', a: 'Father Christmas' }, { q: 'What do French children call Santa?', a: 'Père Noël' },
    { q: 'In Brazil, Santa is called…?', a: 'Papai Noel' }, { q: 'Russia’s “Grandfather Frost” is called what in Russian?', a: 'Ded Moroz' },
    { q: 'In Spain and much of Latin America, who bring gifts on January 6?', a: 'The Three Kings (los Reyes Magos)' }, { q: 'In Sweden, what gnome-like figure brings the presents?', a: 'Tomte (Jultomten)' },
    { q: 'In parts of Germany, which gift-bringer’s name means “Christ Child”?', a: 'The Christkind' }, { q: 'The name “Santa Claus” comes from which saint?', a: 'St. Nicholas (Dutch “Sinterklaas”)' } ] }] },
  'christmas-treats': { type: 'quiz', kind: 'sit', title: 'Christmas treats', emoji: '🍪', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · tasty traditions', heading: 'Christmas Treats Around the World', perCorrect: 1, notes: 'Great right before the cookie break.', rounds: [{ questions: [
    { q: 'What Italian sweet bread with dried fruit is a Christmas favorite?', a: 'Panettone' }, { q: 'What German Christmas bread is full of fruit and dusted with powdered sugar?', a: 'Stollen' },
    { q: 'Which Mexican Christmas dish is corn dough wrapped in a corn husk?', a: 'Tamales' }, { q: 'What British dessert is set alight before it’s served on Christmas Day?', a: 'Christmas pudding (plum pudding)' },
    { q: 'Candy canes are traditionally flavored with what?', a: 'Peppermint' }, { q: 'What soft, spiced German Christmas gingerbread is sold at Christmas markets?', a: 'Lebkuchen' },
    { q: 'Eggnog is made from eggs, sugar, spice and what?', a: 'Milk (and/or cream)' }, { q: 'Which fruit is a traditional treat in the toe of a Christmas stocking?', a: 'An orange (or tangerine)' } ] }] },
  'christmas-music': { type: 'quiz', kind: 'sit', title: 'Christmas music & the Nutcracker', emoji: '🎻', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the music of Christmas', heading: 'Christmas Music & the Nutcracker', perCorrect: 1, notes: 'If you can, hum a bar of Sugar Plum after that one.', rounds: [{ questions: [
    { q: 'Who composed The Nutcracker ballet?', a: 'Tchaikovsky' }, { q: 'In The Nutcracker, what is the young girl usually called?', a: 'Clara (or Marie)' },
    { q: 'Finish the title: “Dance of the ___ Fairy”', a: 'Sugar Plum' }, { q: 'Who composed “Messiah”, with its famous Hallelujah chorus?', a: 'George Frideric Handel' },
    { q: 'What do audiences traditionally do during the Hallelujah chorus?', a: 'Stand up' }, { q: '“Carol of the Bells” comes from a folk song from which country?', a: 'Ukraine' },
    { q: 'Who sings “All I Want for Christmas Is You” (1994)?', a: 'Mariah Carey' }, { q: 'Which “King of Rock and Roll” made “Blue Christmas” famous?', a: 'Elvis Presley' } ] }] },
  'christmas-people': { type: 'quiz', kind: 'sit', title: 'People of the Christmas story', emoji: '👥', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Luke 1–2 & Matthew 1–2', heading: 'People of the Christmas Story', perCorrect: 1, notes: 'All from Luke 1–2 and Matthew 2. Accept Zacharias for Zechariah.', rounds: [{ questions: [
    { q: 'Which elderly man in the temple held baby Jesus and praised God?', a: 'Simeon' }, { q: 'Which elderly prophetess also gave thanks when she saw baby Jesus at the temple?', a: 'Anna' },
    { q: 'What was the name of Elizabeth’s husband, the priest?', a: 'Zechariah (Zacharias)' }, { q: 'Zechariah couldn’t speak until he wrote down which name for his son?', a: 'John' },
    { q: 'In which town did Mary and Joseph live before going to Bethlehem?', a: 'Nazareth' }, { q: 'How were the wise men warned not to go back to Herod?', a: 'In a dream' },
    { q: 'What was baby Jesus wrapped in when he was laid in the manger (KJV)?', a: 'Swaddling clothes' }, { q: 'What name did the angel tell Joseph to give the baby?', a: 'Jesus' } ] }] },
  'winter-wonders': { type: 'quiz', kind: 'sit', title: 'Winter wonders', emoji: '❄️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Winter Wonders', perCorrect: 1, notes: 'Science of winter. Great for kids.', rounds: [{ questions: [
    { q: 'What do we call a frozen spike of water hanging from a roof?', a: 'An icicle' }, { q: 'What is the coldest continent on Earth?', a: 'Antarctica' },
    { q: 'At what temperature does water freeze, in Fahrenheit?', a: '32°F (0°C)' }, { q: 'What is the shortest day of the year called?', a: 'The winter solstice (accept “solstice”)' },
    { q: 'Name an animal that hibernates through the winter.', a: 'Bears, hedgehogs, bats, groundhogs… (any one)' }, { q: 'Which fox turns white in winter: the Arctic fox or the red fox?', a: 'The Arctic fox' },
    { q: 'Which direction do many birds fly for the winter in North America?', a: 'South' }, { q: 'Snow is made of tiny crystals of what?', a: 'Ice (frozen water)' } ] }] },
  'tradition-origins': { type: 'quiz', kind: 'sit', title: 'Where our traditions come from', emoji: '🕰️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Christmas history', heading: 'Where Our Traditions Come From', perCorrect: 1, notes: 'History round for grown-ups. Accept close answers (e.g. “Britain” for England).', rounds: [{ questions: [
    { q: 'Which saint is credited with the first live nativity scene, in 1223?', a: 'St. Francis of Assisi (at Greccio)' }, { q: 'Queen Victoria’s husband helped make Christmas trees popular in Britain. What was his name?', a: 'Prince Albert' },
    { q: 'The first commercial Christmas card was printed in 1843 in which country?', a: 'England (Britain)' }, { q: 'Tinsel was first made from strands of which metal?', a: 'Silver' },
    { q: 'Christmas became a U.S. federal holiday in which year: 1870 or 1950?', a: '1870' }, { q: 'Which German city is famous for its Christkindlesmarkt, one of the oldest Christmas markets?', a: 'Nuremberg' },
    { q: 'What color are mistletoe berries?', a: 'White' }, { q: 'Which store founder, F. W. ___, began selling German glass ornaments in America in the 1880s?', a: 'Woolworth' } ] }] },
  'church-calendar': { type: 'quiz', kind: 'sit', title: 'The church calendar at Christmas', emoji: '🕯️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Advent to Epiphany', heading: 'The Church Calendar at Christmas', perCorrect: 1, notes: 'Traditions vary by church; accept reasonable answers (e.g. blue for Advent).', rounds: [{ questions: [
    { q: 'The word “Advent” comes from Latin for what?', a: 'Coming (arrival)' }, { q: 'Which color do many churches use during Advent?', a: 'Purple (or blue)' },
    { q: 'On which Sunday of Advent is the pink candle lit?', a: 'The third' }, { q: 'The pink candle’s Sunday is called Gaudete. What does “Gaudete” mean?', a: 'Rejoice' },
    { q: 'What feast on January 6 remembers the wise men’s visit?', a: 'Epiphany' }, { q: 'What is the evening of January 5, the end of the Christmas season’s twelve days, called?', a: 'Twelfth Night' },
    { q: 'In “Xmas”, the X stands for which Greek letter, the first letter of “Christ”?', a: 'Chi' }, { q: 'The word “Noel” comes from the Latin for what?', a: 'Birth or birthday (natalis)' } ] }] },
  'polar-animals': { type: 'quiz', kind: 'sit', title: 'Polar animals', emoji: '🐧', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Polar Animals', perCorrect: 1, notes: 'A kids’ round. Grown-ups may not whisper!', rounds: [{ questions: [
    { q: 'Which black-and-white bird can’t fly but is a great swimmer?', a: 'The penguin' }, { q: 'Do penguins live near the North Pole or the South Pole?', a: 'The South Pole (the southern half of the world)' },
    { q: 'What big white bear lives in the Arctic?', a: 'The polar bear' }, { q: 'What do polar bears mostly eat?', a: 'Seals' },
    { q: 'What color is a polar bear’s skin under its fur?', a: 'Black' }, { q: 'What is a baby seal called?', a: 'A pup' },
    { q: 'In North America, wild reindeer are called what?', a: 'Caribou' }, { q: 'Which white owl lives in the Arctic?', a: 'The snowy owl' } ] }] },
  'around-the-house': { type: 'quiz', kind: 'sit', title: 'Around the house at Christmas', emoji: '🏠', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · what’s it called?', heading: 'Around the House at Christmas', perCorrect: 1, notes: 'Easy-medium; good for mixed ages.', rounds: [{ questions: [
    { q: 'What do we call the ring of evergreen hung on the front door?', a: 'A wreath' }, { q: 'What do we call a long rope of greenery draped along a banister or mantel?', a: 'A garland' },
    { q: 'What is a nutcracker actually for?', a: 'Cracking nuts' }, { q: 'What do you call the calendar with a little door to open each day of December?', a: 'An Advent calendar' },
    { q: 'What do you call the decorative knot of ribbon on top of a present?', a: 'A bow' }, { q: 'In Britain, what paper tube pops when pulled and has a paper crown inside?', a: 'A Christmas cracker' },
    { q: 'What do you call an orange studded with cloves, hung for its smell?', a: 'A pomander' }, { q: 'What do you call the cloth wrapped around the bottom of the Christmas tree?', a: 'A tree skirt' } ] }] },
  'grinch-trivia': { type: 'quiz', kind: 'sit', title: 'Grinch trivia', emoji: '💚', minutes: 3, mode: 'rotate', eyebrow: 'Family trivia · You’re a mean one…', heading: 'Grinch Trivia', perCorrect: 1, notes: 'From Dr. Seuss’s book (1957) and the 1966 cartoon. Accept close answers.', rounds: [{ questions: [
    { q: 'Who wrote “How the Grinch Stole Christmas!”?', a: 'Dr. Seuss' }, { q: 'What is the name of the town the Grinch looks down on?', a: 'Whoville' },
    { q: 'On which mountain does the Grinch live?', a: 'Mount Crumpit' }, { q: 'What is the name of the Grinch’s dog?', a: 'Max' },
    { q: 'What does the Grinch tie on Max’s head to make him look like a reindeer?', a: 'A (big) horn (an antler)' }, { q: 'To steal Christmas, what does the Grinch dress up as?', a: 'Santa Claus' },
    { q: 'Which little Who catches the Grinch taking the tree?', a: 'Cindy-Lou Who' }, { q: 'What do the Whos do on Christmas morning, even with no presents?', a: 'They sing (hand in hand)' },
    { q: 'How many sizes did the Grinch’s small heart grow that day?', a: 'Three' } ] }] },
  'snowman-fun': { type: 'quiz', kind: 'sit', title: 'Snowman fun', emoji: '⛄', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Snowman Fun', perCorrect: 1, notes: 'For the littlest players. Be generous with answers.', rounds: [{ questions: [
    { q: 'How many big snowballs make a classic snowman?', a: 'Three' }, { q: 'What do snowmen often use for arms?', a: 'Sticks (twigs)' },
    { q: 'What can you use for a snowman’s buttons?', a: 'Anything round: coal, rocks or real buttons' }, { q: 'What makes a snowman melt?', a: 'The sun (warm weather)' },
    { q: 'What is the snowman’s name in the movie “Frozen”?', a: 'Olaf' }, { q: 'Olaf says he loves warm…?', a: 'Hugs' },
    { q: 'What do you make by lying in the snow and flapping your arms and legs?', a: 'A snow angel' }, { q: 'In which month does winter begin?', a: 'December' } ] }] },
  'christmas-colors': { type: 'quiz', kind: 'sit', title: 'Christmas colors', emoji: '🎨', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the littlest kid answers', heading: 'Christmas Colors', perCorrect: 1, notes: 'For the very youngest (3–6). Everyone cheers every answer.', rounds: [{ questions: [
    { q: 'What two colors are the most Christmassy?', a: 'Red and green' }, { q: 'What color is Santa’s beard?', a: 'White' },
    { q: 'What colors are a candy cane?', a: 'Red and white' }, { q: 'What color are the needles on a Christmas tree?', a: 'Green' },
    { q: 'What color is the star on top of many trees?', a: 'Gold (or silver)' }, { q: 'What color is fresh snow?', a: 'White' },
    { q: 'What color are a poinsettia’s big leaves, usually?', a: 'Red' }, { q: 'What color is Santa’s suit?', a: 'Red' } ] }] },
  'gifts-of-christmas': { type: 'quiz', kind: 'sit', title: 'Gifts & giving', emoji: '💝', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the spirit of giving', heading: 'Gifts & Giving', perCorrect: 1, notes: 'Warm round for mixed ages. Accept close answers.', rounds: [{ questions: [
    { q: 'Finish the verse: “It is more blessed to give than to…” (Acts 20:35)', a: '…receive' }, { q: 'In O. Henry’s story “The Gift of the Magi”, what does Della sell to buy Jim’s present?', a: 'Her hair' },
    { q: 'In the carol “In the Bleak Midwinter”, what does the singer say they can give Him?', a: 'My heart' }, { q: 'Which boy in the carol plays his drum for baby Jesus because he has no gift?', a: 'The Little Drummer Boy' },
    { q: 'Which charity is famous for its red kettles and bell-ringers at Christmas?', a: 'The Salvation Army' }, { q: 'What do we call the day after Christmas, traditionally for giving to those in need?', a: 'Boxing Day' },
    { q: 'In “A Christmas Carol”, which boy does Scrooge send to buy the prize turkey?', a: 'A boy in the street (he calls him a “remarkable boy”)' }, { q: 'Which saint was known for secretly giving gold to help a poor family?', a: 'St. Nicholas' } ] }] },
  'guess-the-song': { type: 'quiz', kind: 'sit', title: 'Guess the song', emoji: '🎼', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · name the carol from the clue', heading: 'Guess the Song', perCorrect: 1, notes: 'Bonus cheer if the family sings a line. Great for all ages.', rounds: [{ questions: [
    { q: 'A carol about a calm and holy night', a: 'Silent Night' }, { q: 'A carol about three royal travelers from the East', a: 'We Three Kings' },
    { q: 'A song about a reindeer the others laughed at', a: 'Rudolph the Red-Nosed Reindeer' }, { q: 'A carol about decorating with boughs of holly', a: 'Deck the Halls' },
    { q: 'A song that counts presents from a true love', a: 'The Twelve Days of Christmas' }, { q: 'A spiritual telling us to spread the news “over the hills and everywhere”', a: 'Go Tell It on the Mountain' },
    { q: 'A song about dashing through the snow in a one-horse sleigh', a: 'Jingle Bells' }, { q: 'A song about a snowman with a corncob pipe and a button nose', a: 'Frosty the Snowman' },
    { q: 'A carol where angels sing “Gloria in excelsis Deo”', a: 'Angels We Have Heard on High' } ] }] },
  'christmas-geography': { type: 'quiz', kind: 'sit', title: 'Christmas geography', emoji: '🗺️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · where in the world?', heading: 'Christmas Geography', perCorrect: 1, notes: 'Grown-up-leaning. Accept close answers.', rounds: [{ questions: [
    { q: 'Bethlehem is a few miles south of which famous city?', a: 'Jerusalem' }, { q: 'Nazareth, where Mary and Joseph lived, is in which region?', a: 'Galilee' },
    { q: 'The North Pole sits in the middle of which ocean?', a: 'The Arctic Ocean' }, { q: 'Which U.S. state has a town called North Pole?', a: 'Alaska' },
    { q: 'There is a town called Santa Claus in which U.S. state?', a: 'Indiana' }, { q: 'Lapland, where many say Santa lives, is mostly in which country?', a: 'Finland' },
    { q: 'Christmas Island in the Indian Ocean belongs to which country?', a: 'Australia' }, { q: 'Which ocean surrounds Antarctica?', a: 'The Southern Ocean' } ] }] },
  'little-ones-nativity': { type: 'quiz', kind: 'sit', title: 'The first Christmas (little ones)', emoji: '👶', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the littlest kid answers', heading: 'The First Christmas for Little Ones', perCorrect: 1, notes: 'For ages 3–6. Everyone claps for every answer.', rounds: [{ questions: [
    { q: 'What was the name of baby Jesus’ mommy?', a: 'Mary' }, { q: 'Where was baby Jesus laid to sleep?', a: 'In a manger' },
    { q: 'Who came from the fields to see baby Jesus?', a: 'The shepherds' }, { q: 'What animals were the shepherds looking after?', a: 'Sheep' },
    { q: 'What shone in the sky to lead the wise men?', a: 'A star' }, { q: 'The angels sang “Glory to…”?', a: '…God (in the highest)!' },
    { q: 'Whose birthday do we celebrate at Christmas?', a: 'Jesus’' }, { q: 'On what date is Christmas Day?', a: 'December 25' } ] }] },
  'christmas-counting': { type: 'quiz', kind: 'sit', title: 'Christmas counting', emoji: '➕', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Christmas Counting', perCorrect: 1, notes: 'Kids’ mental maths. Fingers allowed, grown-ups may not help!', rounds: [{ questions: [
    { q: 'You have 3 candy canes and get 2 more. How many now?', a: '5' }, { q: 'Santa eats 10 cookies at one house and 3 at the next. How many cookies is that?', a: '13' },
    { q: 'One snowman uses 3 snowballs. How many snowballs for 2 snowmen?', a: '6' }, { q: '4 stockings each have 2 oranges. How many oranges?', a: '8' },
    { q: '5 elves each make 2 toys. How many toys?', a: '10' }, { q: '9 reindeer, and 2 take a nap. How many pull the sleigh?', a: '7' },
    { q: 'There are 12 days of Christmas. After 6 days, how many are left?', a: '6' }, { q: 'A tree has 20 ornaments and 5 fall off. How many are left?', a: '15' } ] }] },
  'what-am-i': { type: 'quiz', kind: 'sit', title: 'What am I?', emoji: '❓', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'What Am I?', perCorrect: 1, notes: 'Christmas riddles for little ones. Read them with a mystery voice!', rounds: [{ questions: [
    { q: 'I’m round and shiny and I hang on the tree. What am I?', a: 'An ornament' }, { q: 'I’m white and cold and I fall from the sky. What am I?', a: 'Snow' },
    { q: 'I have a red nose and I help pull a sleigh. Who am I?', a: 'Rudolph' }, { q: 'I hang by the chimney and Santa fills me up. What am I?', a: 'A stocking' },
    { q: 'I’m a cookie shaped like a little man. What am I?', a: 'A gingerbread man' }, { q: 'I jingle on Santa’s sleigh. What am I?', a: 'Bells (sleigh bells)' },
    { q: 'I’m a tall green tree that comes inside your house. What am I?', a: 'A Christmas tree' }, { q: 'I’m wrapped in paper with a bow on top. What am I?', a: 'A present' } ] }] },
  'christmas-books': { type: 'quiz', kind: 'sit', title: 'Christmas books', emoji: '📚', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · stories we read', heading: 'Christmas Books', perCorrect: 1, notes: 'Mixed ages; the Narnia ones are great for older kids.', rounds: [{ questions: [
    { q: 'Who wrote “A Christmas Carol”?', a: 'Charles Dickens' }, { q: 'What was the name of Scrooge’s late business partner?', a: 'Jacob Marley' },
    { q: '“’Twas the night before Christmas, when all through the house, not a creature was stirring, not even a…”', a: '…mouse' }, { q: 'Who wrote and illustrated the book “The Polar Express”?', a: 'Chris Van Allsburg' },
    { q: 'In “The Gift of the Magi”, what does Jim sell to buy Della’s combs?', a: 'His (gold) watch' }, { q: 'In “The Best Christmas Pageant Ever”, which troublemaking family takes over the pageant?', a: 'The Herdmans' },
    { q: 'In Narnia, the White Witch makes it “always winter and never…”?', a: '…Christmas' }, { q: 'Who arrives in Narnia with gifts when the witch’s spell starts to break?', a: 'Father Christmas' } ] }] },
  'true-or-false': { type: 'quiz', kind: 'sit', title: 'True or false?', emoji: '✅', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · true or false?', heading: 'True or False?', perCorrect: 1, notes: 'Fast round, great for all ages. After each, add the one-line “why”.', rounds: [{ questions: [
    { q: 'True or false: the Bible says there were exactly three wise men.', a: 'FALSE (it names three gifts, not how many men)' }, { q: 'True or false: Jesus was born in Nazareth.', a: 'FALSE (Bethlehem; he grew up in Nazareth)' },
    { q: 'True or false: penguins live at the North Pole.', a: 'FALSE (they live in the southern half of the world)' }, { q: 'True or false: reindeer can live in very cold places.', a: 'TRUE' },
    { q: 'True or false: “Silent Night” was first sung in German.', a: 'TRUE' }, { q: 'True or false: most snowflakes have six sides.', a: 'TRUE' },
    { q: 'True or false: Rudolph appears in the poem “’Twas the Night Before Christmas”.', a: 'FALSE (he came along over 100 years later)' }, { q: 'True or false: Frosty the Snowman came to life with a magic hat.', a: 'TRUE' } ] }] },
  'more-movies': { type: 'quiz', kind: 'sit', title: 'More Christmas movies', emoji: '🎞️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · movie night', heading: 'More Christmas Movies', perCorrect: 1, notes: 'Family films old and new. Accept close answers.', rounds: [{ questions: [
    { q: 'In “Elf”, how does baby Buddy end up at the North Pole?', a: 'He crawls into Santa’s sack' }, { q: 'In “Elf”, what is the name of the store where Buddy works?', a: 'Gimbels' },
    { q: 'In “The Muppet Christmas Carol”, who plays Bob Cratchit?', a: 'Kermit the Frog' }, { q: 'In “Mickey’s Christmas Carol”, which duck plays Scrooge?', a: 'Scrooge McDuck' },
    { q: 'In “Arthur Christmas”, who is Arthur?', a: 'Santa’s (younger) son' }, { q: 'In “Klaus”, what job is Jesper sent to do in a cold town?', a: 'Postman (mail carrier)' },
    { q: 'In “Jingle All the Way”, which sold-out action figure does Dad hunt for?', a: 'Turbo-Man' }, { q: 'In “The Year Without a Santa Claus”, which two brothers control the weather?', a: 'Heat Miser and Snow Miser' } ] }] },
  'winter-sports': { type: 'quiz', kind: 'sit', title: 'Winter sports', emoji: '⛸️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · on ice and snow', heading: 'Winter Sports', perCorrect: 1, notes: 'Teens love this one. The curling question ties in with Present Curling!', rounds: [{ questions: [
    { q: 'In which sport do players slide stones toward a target called the “house”?', a: 'Curling' }, { q: 'Which Olympic sled is ridden lying face-down, head first?', a: 'Skeleton' },
    { q: 'What is a hockey puck made of?', a: 'Rubber' }, { q: 'How many players per team are on the ice in hockey, counting the goalie?', a: 'Six' },
    { q: 'Which figure-skating jump is named after Axel Paulsen?', a: 'The Axel' }, { q: 'Which country has won the most Winter Olympic medals?', a: 'Norway' },
    { q: 'What do you call a sled race down an icy track by a team of two or four?', a: 'Bobsled (bobsleigh)' }, { q: 'What is the U-shaped course in snowboarding called?', a: 'The halfpipe' } ] }] },
  'santas-workshop': { type: 'quiz', kind: 'sit', title: 'Santa’s workshop', emoji: '🛠️', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · a KID answers', heading: 'Santa’s Workshop', perCorrect: 1, notes: 'For little ones. Let them shout the “Ho, ho, ho!”', rounds: [{ questions: [
    { q: 'Where do the elves make the toys?', a: 'Santa’s workshop (at the North Pole)' }, { q: '“He’s making a list and checking it…”', a: '…twice!' },
    { q: 'What is Santa’s wife called?', a: 'Mrs. Claus' }, { q: 'Santa laughs “Ho, ho…”?', a: '…ho!' },
    { q: 'What does Santa ride in across the sky?', a: 'A sleigh' }, { q: '“He sees you when you’re…”', a: '…sleeping!' },
    { q: 'What can you leave out for Santa’s reindeer?', a: 'Carrots' }, { q: 'Which elf-style shoes curl up at the toes in pictures?', a: 'Elf shoes (curly, pointy shoes)' } ] }] },
  'finish-the-carol-2': { type: 'quiz', kind: 'sit', title: 'Finish the carol 2', emoji: '🎶', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · sing the next word!', heading: 'Finish the Carol 2', perCorrect: 1, notes: 'Sing or read the start; the family finishes it. Bonus cheer if they sing it.', rounds: [{ questions: [
    { q: '“It came upon the midnight…”', a: '…clear' }, { q: '“God rest ye merry, gentlemen, let nothing you…”', a: '…dismay' },
    { q: '“O come, O come, Emmanuel, and ransom captive…”', a: '…Israel' }, { q: '“The first Noel the angel did say was to certain poor…”', a: '…shepherds' },
    { q: '“While shepherds watched their flocks by…”', a: '…night' }, { q: '“I heard the bells on Christmas Day, their old familiar carols…”', a: '…play' },
    { q: '“Let it snow! Let it snow! Let it…”', a: '…snow!' }, { q: '“Rockin’ around the Christmas…”', a: '…tree' },
    { q: '“Have yourself a merry little…”', a: '…Christmas' } ] }] },
  'lights-of-christmas': { type: 'quiz', kind: 'sit', title: 'Lights of Christmas', emoji: '✨', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · let it shine', heading: 'Lights of Christmas', perCorrect: 1, notes: 'Mixed ages. Accept close answers.', rounds: [{ questions: [
    { q: 'Before electric lights, what did people put on Christmas trees?', a: 'Candles' }, { q: 'Which inventor strung up electric Christmas lights outside his lab in 1880?', a: 'Thomas Edison' },
    { q: 'In John 8:12, Jesus says “I am the light of the…”', a: '…world' }, { q: 'Which famous New York City Christmas tree is lit up every year?', a: 'The Rockefeller Center tree' },
    { q: 'Paper-bag lanterns called luminarias are a Christmas tradition in which U.S. state?', a: 'New Mexico' }, { q: 'Which December Jewish holiday is called the Festival of Lights?', a: 'Hanukkah' },
    { q: 'In an old Irish tradition, what is placed in the window on Christmas Eve?', a: 'A (lit) candle' }, { q: 'Lights that blink on and off are often called what kind of lights?', a: 'Twinkle (twinkling) lights' } ] }] },
  'winter-weather': { type: 'quiz', kind: 'sit', title: 'Winter weather', emoji: '🌨️', minutes: 2, mode: 'rotate', optional: true, eyebrow: 'Family trivia · baby, it’s cold outside', heading: 'Winter Weather', perCorrect: 1, notes: 'Kid-friendly science round.', rounds: [{ questions: [
    { q: 'What do we call a snowstorm with strong winds where you can hardly see?', a: 'A blizzard' }, { q: 'What do you call little frozen rain pellets?', a: 'Sleet (or hail)' },
    { q: 'What white, icy coating covers the grass on a cold morning?', a: 'Frost' }, { q: 'What do you call a big pile of snow blown by the wind?', a: 'A snowdrift' },
    { q: 'Which tool tells you the temperature?', a: 'A thermometer' }, { q: 'What do you call slippery ice on a road that’s hard to see?', a: 'Black ice' },
    { q: 'Which is colder: 32°F or 0°F?', a: '0°F' }, { q: 'What do you use to clear snow off the sidewalk?', a: 'A shovel (or a snowblower)' } ] }] },
  'charlie-brown-christmas': { type: 'quiz', kind: 'sit', title: 'A Charlie Brown Christmas', emoji: '🎄', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the 1965 special', heading: 'Charlie Brown Christmas', perCorrect: 1, notes: 'All from the 1965 TV special. Accept close answers.', rounds: [{ questions: [
    { q: 'Which friend tells everyone what Christmas is all about, reading from the Bible?', a: 'Linus' }, { q: 'What kind of Christmas tree does Charlie Brown pick?', a: 'A tiny, scrawny real tree (not an aluminum one)' },
    { q: 'What job does Charlie Brown get for the Christmas play?', a: 'Director' }, { q: 'How much does Lucy charge for her advice booth?', a: '5 cents' },
    { q: 'What does Snoopy decorate for the lights and display contest?', a: 'His doghouse' }, { q: 'Which friend plays the piano?', a: 'Schroeder' },
    { q: 'Which friend is always in a cloud of dust?', a: 'Pig-Pen' }, { q: 'What does Linus let go of when he says “Fear not”?', a: 'His security blanket' },
    { q: 'What does Sally ask Santa for in her letter?', a: 'Money (“tens and twenties”)' } ] }] },
  'polar-express': { type: 'quiz', kind: 'sit', title: 'The Polar Express', emoji: '🚂', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the book and the movie', heading: 'Polar Express Trivia', perCorrect: 1, notes: 'From Chris Van Allsburg’s book (1985) and the 2004 movie. Accept close answers.', rounds: [{ questions: [
    { q: 'Where is the Polar Express train going?', a: 'The North Pole' }, { q: 'What hot drink is served on the train?', a: 'Hot chocolate' },
    { q: 'What is the first gift of Christmas the boy asks Santa for?', a: 'A bell from Santa’s sleigh' }, { q: 'What happens to the bell on the ride home?', a: 'It falls through a hole in his pocket' },
    { q: 'Who wrote and illustrated the book?', a: 'Chris Van Allsburg' }, { q: 'Which famous actor voices the Conductor in the movie?', a: 'Tom Hanks' },
    { q: 'What does the Conductor punch into the boy’s ticket at the end of the movie?', a: '“BELIEVE”' }, { q: 'When they grow up, who can still hear the bell ring?', a: 'Only those who truly believe' } ] }] },
  'elf-movie': { type: 'quiz', kind: 'sit', title: 'Elf: the movie', emoji: '🧝', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Buddy the Elf (2003)', heading: 'Elf Trivia', perCorrect: 1, notes: 'All from the 2003 movie Elf. Accept close answers.', rounds: [{ questions: [
    { q: 'How does baby Buddy end up at the North Pole?', a: 'He crawls into Santa’s sack' }, { q: 'What city does Buddy travel to, to find his dad?', a: 'New York City' },
    { q: 'What does Buddy pour on his spaghetti?', a: 'Maple syrup' }, { q: 'Name ONE of the elves’ four main food groups.', a: 'Candy, candy canes, candy corns, or syrup' },
    { q: 'Finish it: “The best way to spread Christmas cheer is…”', a: '“…singing loud for all to hear!”' }, { q: 'Who plays Buddy?', a: 'Will Ferrell' },
    { q: 'What does Buddy’s dad do for work?', a: 'He publishes children’s books' }, { q: 'What gets Santa’s sleigh flying again at the end?', a: 'Christmas spirit: everyone singing' } ] }] },
  'song-characters': { type: 'quiz', kind: 'sit', title: 'Who’s in the song?', emoji: '🎶', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Christmas song lyrics', heading: 'Who’s in the Song?', perCorrect: 1, notes: 'Name the song or answer from the lyrics. Great for kids. Accept close answers.', rounds: [{ questions: [
    { q: 'Who has “a button nose and two eyes made out of coal”?', a: 'Frosty the Snowman' }, { q: 'In “Jingle Bells”, how many horses pull the open sleigh?', a: 'One (a one-horse open sleigh)' },
    { q: 'In “The Twelve Days of Christmas”, what is the gift on the first day?', a: 'A partridge in a pear tree' }, { q: '“Deck the halls with boughs of…” what?', a: 'Holly' },
    { q: 'What does the Little Drummer Boy play for baby Jesus?', a: 'His drum' }, { q: 'Who did I see Mommy kissing?', a: 'Santa Claus' },
    { q: '“Here comes Santa Claus, right down…” which lane?', a: 'Santa Claus Lane' }, { q: 'In “Up on the Housetop”, who “pause”?', a: 'The reindeer' } ] }] },
  'toy-box': { type: 'quiz', kind: 'sit', title: 'Toy box trivia', emoji: '🧸', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · classic toys', heading: 'Toy Box Trivia', perCorrect: 1, notes: 'Classic toys, great for kids AND grandparents. Accept close answers.', rounds: [{ questions: [
    { q: 'Which toy is a big spring that can “walk” down the stairs?', a: 'A Slinky' }, { q: 'Which famous building bricks come from Denmark?', a: 'LEGO' },
    { q: 'Which toy bear is named after President Theodore Roosevelt?', a: 'The teddy bear' }, { q: 'Which famous doll has a friend named Ken?', a: 'Barbie' },
    { q: 'How do you erase an Etch A Sketch?', a: 'Shake it' }, { q: 'Which toy goes up and down on a string?', a: 'A yo-yo' },
    { q: 'Which twisty puzzle cube has six colors?', a: 'A Rubik’s Cube' }, { q: 'In which board game do you climb ladders and slide down chutes?', a: 'Chutes and Ladders (Snakes and Ladders)' } ] }] },
  'name-the-movie': { type: 'quiz', kind: 'sit', title: 'Name that Christmas movie', emoji: '🎬', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · from the story', heading: 'Name That Movie!', perCorrect: 1, notes: 'Read the plot; the family names the movie. Accept any version (cartoon or live action).', rounds: [{ questions: [
    { q: 'An angel named Clarence shows George Bailey what life would be like without him.', a: 'It’s a Wonderful Life' }, { q: 'A grumpy man named Ebenezer is visited by three ghosts on Christmas Eve.', a: 'A Christmas Carol (any version)' },
    { q: 'A reindeer who doesn’t fit in teams up with an elf who wants to be a dentist.', a: 'Rudolph the Red-Nosed Reindeer (1964)' }, { q: 'A man in a courtroom says he really is Santa Claus.', a: 'Miracle on 34th Street' },
    { q: 'A dad puts on Santa’s coat after an accident and slowly turns into Santa.', a: 'The Santa Clause' }, { q: 'A queen with icy powers runs away and sings “Let It Go”.', a: 'Frozen' },
    { q: 'A snowman comes to life when a magic hat is put on his head.', a: 'Frosty the Snowman' }, { q: 'Santa’s son Arthur must deliver one forgotten present before morning.', a: 'Arthur Christmas' } ] }] },
  'bible-animals': { type: 'quiz', kind: 'sit', title: 'Animals in the Bible', emoji: '🦁', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · great for kids', heading: 'Animals in the Bible', perCorrect: 1, notes: 'Bible animals. Kids first; accept close answers.', rounds: [{ questions: [
    { q: 'What swallowed Jonah?', a: 'A big fish (a great fish / whale)' }, { q: 'Which animal talked to Balaam?', a: 'His donkey' },
    { q: 'Which bird came back to Noah with an olive leaf?', a: 'A dove' }, { q: 'Which animals shared a den with Daniel all night?', a: 'Lions' },
    { q: 'Which animal tricked Eve in the garden?', a: 'A serpent (snake)' }, { q: 'Jesus fed 5,000 people with five loaves and two… what?', a: 'Fish' },
    { q: 'Young David protected his sheep from a lion and a…?', a: 'Bear' }, { q: 'Which birds brought Elijah bread and meat?', a: 'Ravens' } ] }] },
  'parables': { type: 'quiz', kind: 'sit', title: 'Stories Jesus told', emoji: '🌾', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the parables', heading: 'Stories Jesus Told', perCorrect: 1, notes: 'The parables in Matthew and Luke. Accept close answers.', rounds: [{ questions: [
    { q: 'The shepherd left how many sheep to find the one that was lost?', a: '99' }, { q: 'Who stopped to help the hurt man by the road?', a: 'The Good Samaritan' },
    { q: 'The lost son ended up feeding which animals?', a: 'Pigs' }, { q: 'Which tiny seed grows into a big plant?', a: 'A mustard seed' },
    { q: 'The wise man built his house on the…?', a: 'Rock' }, { q: 'What did the woman sweep the whole house to find?', a: 'A lost coin' },
    { q: 'What did the father do when the lost son came home?', a: 'Ran to hug him and threw a party' }, { q: 'In the story of the sower, where did the seed grow best?', a: 'In good soil' } ] }] },
  'bible-who-am-i': { type: 'quiz', kind: 'sit', title: 'Bible: who am I?', emoji: '🕵️', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · guess the Bible person', heading: 'Who Am I?', perCorrect: 1, notes: 'Read it in first person, with drama! Kids first.', rounds: [{ questions: [
    { q: 'I built a giant boat and filled it with animals. Who am I?', a: 'Noah' }, { q: 'I spent the night in a den of lions. Who am I?', a: 'Daniel' },
    { q: 'I beat a giant with a sling and a stone. Who am I?', a: 'David' }, { q: 'I led God’s people out of Egypt. Who am I?', a: 'Moses' },
    { q: 'My brothers sold me, and I had a colorful coat. Who am I?', a: 'Joseph' }, { q: 'I was short, so I climbed a tree to see Jesus. Who am I?', a: 'Zacchaeus' },
    { q: 'I walked on water toward Jesus, then started to sink. Who am I?', a: 'Peter' }, { q: 'I was a brave queen who saved my people. Who am I?', a: 'Esther' } ] }] },
  'christmas-math': { type: 'quiz', kind: 'sit', title: 'Christmas math', emoji: '➕', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · KIDS answer!', heading: 'Christmas Math', perCorrect: 1, notes: 'Kids only answer (grown-ups may hold up fingers to help the littlest). Read slowly.', rounds: [{ questions: [
    { q: 'Santa has 9 reindeer. If 2 take a nap, how many are still flying?', a: '7' }, { q: 'Three wise men each bring one gift. How many gifts?', a: '3' },
    { q: 'A snowman is made of 3 snowballs. How many snowballs make 2 snowmen?', a: '6' }, { q: '5 candy canes plus 5 more candy canes is…?', a: '10' },
    { q: 'Today is December 20th. How many days until Christmas (the 25th)?', a: '5' }, { q: 'An elf wraps 4 presents every hour. How many in 2 hours?', a: '8' },
    { q: 'You leave 10 cookies for Santa and he eats half. How many are left?', a: '5' }, { q: 'How many days are in “The Twelve Days of Christmas”?', a: '12' } ] }] },
  'fruit-of-the-spirit': { type: 'quiz', kind: 'sit', title: 'Fruit of the Spirit', emoji: '🍇', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · Galatians 5 and the Beatitudes', heading: 'Fruit of the Spirit', perCorrect: 1, notes: 'Galatians 5:22–23 and Matthew 5. Accept close wording.', rounds: [{ questions: [
    { q: 'How many fruits of the Spirit are listed?', a: 'Nine' }, { q: 'Which fruit of the Spirit is listed first?', a: 'Love' },
    { q: 'Finish it: love, joy, …', a: 'Peace' }, { q: 'Which fruit of the Spirit is listed last?', a: 'Self-control' },
    { q: 'Which book of the Bible lists the fruit of the Spirit?', a: 'Galatians (chapter 5)' }, { q: 'Which fruit means waiting without grumbling?', a: 'Patience' },
    { q: '“Blessed are the peacemakers, for they will be called…”', a: '“…children of God”' }, { q: '“Blessed are the meek, for they will inherit…”', a: '“…the earth”' } ] }] },
  'snack-attack': { type: 'quiz', kind: 'sit', title: 'Snack attack', emoji: '🍿', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · food!', heading: 'Snack Attack', perCorrect: 1, notes: 'Food trivia for all ages. Accept close answers.', rounds: [{ questions: [
    { q: 'What is the main ingredient in guacamole?', a: 'Avocado' }, { q: 'Which country does pizza come from?', a: 'Italy' },
    { q: 'Which vegetable can make you cry when you cut it?', a: 'An onion' }, { q: 'Which fruit wears its seeds on the outside?', a: 'A strawberry' },
    { q: 'Popcorn is a kind of which grain?', a: 'Corn' }, { q: 'What color is the inside of a kiwi?', a: 'Green' },
    { q: 'Which spice gives gingerbread its name?', a: 'Ginger' }, { q: 'Which nut is the star of a classic Southern pie?', a: 'Pecan' } ] }] },
  'all-about-rudolph': { type: 'quiz', kind: 'sit', title: 'All about Rudolph', emoji: '🔴', minutes: 3, mode: 'rotate', optional: true, eyebrow: 'Family trivia · the song and the 1964 special', heading: 'All About Rudolph', perCorrect: 1, notes: 'From the song and the 1964 stop-motion TV special.', rounds: [{ questions: [
    { q: 'In the song, what did all of the other reindeer used to do?', a: 'Laugh and call him names' }, { q: 'On what kind of Christmas Eve did Santa need Rudolph?', a: 'A foggy one' },
    { q: 'Rudolph’s nose is so bright, you would even say it…?', a: '…glows' }, { q: 'At the end of the song, Rudolph will go down in…?', a: '…history' },
    { q: 'In the 1964 special, what is the island where unwanted toys live?', a: 'The Island of Misfit Toys' }, { q: 'Which bearded prospector hunts for silver and gold?', a: 'Yukon Cornelius' },
    { q: 'What nickname is given to the Abominable Snow Monster?', a: 'The Bumble' }, { q: 'Which friend of Rudolph would rather be a dentist than make toys?', a: 'Hermey the elf' } ] }] },
  'prize-ceremony': { type: 'ceremony', kind: 'finale', title: 'Prize ceremony', emoji: '🎁', minutes: 6, eyebrow: 'Thank you for playing!', heading: 'The Prize Ceremony', strategy: 'everyone', prizes: [{ amount: 50, count: 1 }, { amount: 25, count: 3 }, { amount: 10, count: 5 }], notes: 'Nine gift cards, revealed smallest to biggest; the $50 Family of the Night is last. Every family takes at least one home. Space reveals each card: hand it over as it flips (no envelopes needed). Before the first reveal, J changes the plan (Everybody Wins, Podium, Spotlight). A host’s-choice card (Good Sport…) waits face-down: Space, type the person’s name, Enter. Dead-even tie: read the sudden-death question on screen, press the number of the family that answers first (C = coin flip).' },
  goodnight: { type: 'hero', kind: 'info', title: 'Goodnight', emoji: '🌟', minutes: 2, eyebrow: 'Thanks for coming', heading: 'Merry Christmas!', lede: '“For unto us a child is born, unto us a son is given.”', footnote: 'Isaiah 9:6', notes: 'Thank the helpers and whoever brought cookies. Invite everyone to one last hot chocolate and ask for hands to put the chairs back.' },
})

/* ---------- FINAL GAMES (host's day-of notes) ---------- */
const WIN = 'SCORING: the winning TEAM gets the win, and every family on it gets +1.'
// Hook the Ornaments, reworked: candy canes as hooks, kids + grown-ups at once, carry back to the team's box.
segments['hook-the-ornaments'] = { ...segments['hook-the-ornaments'], format: 'team', title: 'Hook the Ornaments', eyebrow: 'Whole teams · kids AND grown-ups at once', timerSeconds: 180,
  rules: ['Kids hook with the mini candy canes, grown-ups with the JUMBO ones', 'Hook an ornament (no hands!) and carry it to your team’s box', 'One ornament per trip · dropped it? Hook it again', 'Most ornaments in your team’s box wins it for the team'],
  who: 'Whole teams, everyone at once', props: '24 shatterproof ornaments with loops · mini candy canes (kids) · jumbo candy canes (grown-ups) · 1 box or bag per team · 1 table',
  notes: `Everyone plays at once: kids with the mini candy canes, grown-ups with the jumbo ones (much harder!). Ornaments start on the table. Hook one, carry it back, drop it in your team's box or bag. One per trip, no hands on the ornaments. Stop when the table is empty (or at the timer) and count the boxes out loud together.\n\nSay before GO: "WALK, don't run, and keep your candy cane down low, no swinging." Little ones can start a step closer to the table.\n\n${WIN}\n\nSAFETY:\n• Shatterproof ornaments only. Keep the canes in their wrappers so nothing gets sticky.\n• Put the drop boxes about 10 ft from the table, away from the chairs, so the two teams aren't running into each other.`,
  helpers: 'SET UP: shatterproof ornaments with loops spread on the table · one box/bag per team about 10 ft away (the drop zones), one on each side · mini candy canes for kids, jumbo candy canes for grown-ups (leave them wrapped).' }
segments['marshmallow-madness'] = { type: 'contest', kind: 'active', title: 'Marshmallow Madness', emoji: '🍡', minutes: 4, format: 'team', eyebrow: 'One player per team · blindfolded!', who: '1 per team (swap in more rounds if you like)', timerSeconds: 60, teamWinPoints: 1, perPerson: true, scoring: { mode: 'ranks', ranks: [1] }, defaultSideSize: 1,
  rules: ['One player per team puts on the crazy eye mask (no peeking!)', 'Scoop mini marshmallows from your pile into your bowl, spoon only', 'Your team shouts directions!', 'Fuller bowl when the timer runs out wins it for the team'],
  notes: `Two players, one per team, blindfolded with the crazy eye masks, each with a big flat spoon (or scoop). Each player has their own pile of mini marshmallows on the table and their own bowl. Spoon only, no hands. Teammates shout directions ("left! LEFT! the OTHER left!"). 60 seconds; the fuller bowl wins (pour them out and count if it's close).\n\nKeep it fair: kid vs kid or grown-up vs grown-up. Room loves it? Run another heat (A) with new players of the other age.\n\nNo eating the game marshmallows (they've been scooped and spilled). Hand out fresh ones afterwards if you like.\n\n${WIN}`,
  helpers: 'SET UP: two equal piles of mini marshmallows on the table, one per player, with a bowl next to each · 2 big flat spoons or scoops · 2 crazy eye masks · wipes for sticky hands · a broom for the floor afterwards.', props: 'Mini marshmallows · 2 bowls · 2 big spoons/scoops · 2 eye masks' }
segments['elf-factory'] = { ...segments['bottom-up-gift-tower'], title: 'Elf Factory', emoji: '🏭', eyebrow: 'Construction · build it from the bottom up', who: '2–4 builders, the same number from each team', timerSeconds: 240,
  rules: ['Elves, build a tower of gift boxes', 'Every new box goes on the BOTTOM, not the top!', 'It has to stand on its own · little kids build a shorter tower', 'First standing tower wins it for their team'],
  notes: `This is the Elf Factory. Each elf has a pile of empty gift boxes. Build a tower, but every new box goes on the BOTTOM, not the top. Lift your stack, slide the next box under it, and keep going until all your boxes are in one tower standing on its own. If it falls, start over. First tower standing wins it for their team! Ready? Go!\n\nEVEN IT UP: the same number of builders from each team (1 v 1 or 2 v 2). Every station gets the same number of boxes (24 boxes = 4 stations of 6). Little kids build with one or two fewer boxes. Grandparents may build on a table instead of the floor.\n\nNobody done at the buzzer? Tallest standing tower wins.\n\n${WIN}\n\nSAFETY:\n• Empty, lightweight boxes only. If a tower leans toward someone, stop and restack.\n• Stations 4 ft from the chairs. Stack the boxes out of the way afterwards so the curling lane stays clear.`,
  helpers: 'SET UP: an equal loose pile of empty, lightweight gift boxes per station (not pre-stacked) · 2 or 4 stations, 4 ft from the chairs · demo the rule once: lift the stack, slide a box under it.' }

// Candy Cane Grab: musical chairs around the table (host's day-of description).
segments['candy-cane-grab'] = { ...segments['candy-cane-grab'],
  eyebrow: 'Solo · everyone who wants in · last one standing wins it for the team',
  props: 'Candy canes (one fewer than players, plus spares) · 1 table · music on a phone/speaker',
  notes: `This is Candy Cane Grab. It's musical chairs with candy canes! There is always one fewer candy cane on the table than players. When the music plays, walk around the table. WALK, don't run. When the music stops, grab ONE candy cane and hold it up. No cane? You're out of this game only, not out of the night. We take one cane away and go again, all the way down to a one-on-one. No pushing, no diving on the table, and no pulling someone else's cane. Ready? Music!\n\nMUSIC: the app's "Start the music" only plays a short chime. Play a Christmas song from a phone or the speaker, and pause it yourself when you press Stop.\n\nKids and grown-ups: start with a kids' heat, then a grown-ups' heat (A = another heat; each heat's winner scores for their team). Keeps little ones from getting bumped.\n\n${WIN}\n\nSAFETY:\n• Canes stay on the table, still wrapped. A helper picks up any cane that hits the floor.\n• Hands at your sides until the music stops.`,
  helpers: 'SET UP:\n• One table in the middle with room to walk all the way around it, 3 ft clear of the chairs.\n• One fewer candy cane than players, spread out in the middle (for 6 players, 5 canes). Leave them wrapped.\n• Between rounds: canes back to the middle, take one away.\n• Music ready on a phone/speaker.' }

// Pop the Wrap: clean host notes (no planning leftovers).
segments['pop-the-wrap'] = { ...segments['pop-the-wrap'],
  notes: `This is Pop the Wrap. You each have the same size sheet of bubble wrap. Pop every single bubble with your fingers. No sitting on it, no stomping, no pens. Hold the finished sheet up when you think you're done, and I'll check it. First one done wins it for their team! Ready? Go!\n\nEven it up: the same number of players from each team. Little kids get a half sheet.\n\nA half-popped bubble still counts as unfinished. Anyone with sore fingers or sensitive ears may sit out, no penalty (it's LOUD).\n\n${WIN}`,
  helpers: 'SET UP:\n• Pre-cut 8 equal sheets, about 12 by 16 inches, large bubbles (6 to play, 2 spares). Cut one or two in half for little kids.\n• Bubble side up, at the table. Fingers only.\n• Bag every sheet afterwards so scraps don’t travel.' }

// Present Curling: clean host notes (no leftovers from cut games).
segments['present-curling'] = { ...segments['present-curling'],
  notes: `This is Present Curling. From this line, slide your wrapped present toward the X. Push it, don't throw it, and never toward a person. Each of you gets one slide. Closest to the X wins it for their team! Ready? First slider, go!\n\nEven it up: the same number of sliders from each team, and alternate teams. Little kids slide from the closer line.\n\nA helper brings each present back. A present that gets touched after it leaves the hand doesn't count: slide again. Measure by eye from the nearest edge of the box to the X (use a ribbon if it's close).\n\n${WIN}\n\nSAFETY:\n• Painter's tape only, and pull it up tonight.\n• Feet out of the lane; nobody chases a present into the chairs.`,
  helpers: 'SET UP:\n• Painter’s tape: a center X with 2 or 3 rings around it, a start line about 10 ft away, and a kids’ line about 6 ft away.\n• Test one slide so the present moves and then stops.\n• 3 wrapped presents (the curling “stones”), helpers return them after each slide.' }

// Pass the Present: real music needed.
segments['pass-the-present'].notes += '\n\nMUSIC: the app does not play a song. Play Christmas music from a phone or the speaker and pause it yourself each time you stop. Stop often (every 5 to 10 seconds) so lots of kids get a turn.'
writeFileSync(join(app, 'content/library.json'), JSON.stringify({ segments }, null, 2) + '\n')

/* ---------- show: the 2026 plan, alternating ON-YOUR-FEET (team) and SIT-DOWN (family) ---------- */
// Sit-down rounds give helpers time to reset props for the next active game.
const rem = (n) => ({ use: 'remember', id: `remember-${n}` })
const run = [
  // Up while people arrive: the four questions everyone asks everyone.
  'mingle', 'welcome', 'how-you-win', 'teams',
  // Physical game → trivia → Remember Me, all night (host's final order).
  'candy-cane-grab', 'finish-the-jingle', rem(1),
  'hook-the-ornaments', 'kids-trivia', rem(2),
  'marshmallow-madness', 'home-alone-trivia', rem(3),
  'elf-factory', 'grinch-trivia', rem(4),
  { use: 'board', id: 'board-mid' },
  'pop-the-wrap', 'nativity-trivia', rem(5),
  'present-curling', 'grownups-trivia', rem(6),
  'pass-the-present',
  'board', 'awards', 'prize-ceremony', 'goodnight',
]

const show = {
  id: '2026-christmas', title: 'The Reindeer Games', subtitle: 'Family Christmas Game Night',
  teams: [{ id: 'reindeer', name: 'Reindeer', emoji: '🦌', color: '#d1414b' }, { id: 'snow-leopards', name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' }],
  mingle: cat.mingle.questions.map((q) => ({ id: q.id, label: { song: 'favorite Christmas song', movie: 'favorite Christmas movie', food: 'favorite Christmas food', gift: 'best Christmas gift ever' }[q.id], emoji: { song: '🎵', movie: '🎬', food: '🍪', gift: '🎁' }[q.id], prompt: q.prompt })),
  roster: [],
  run,
}
writeFileSync(join(app, 'shows/2026-christmas.json'), JSON.stringify(show, null, 2) + '\n')
/* ---------- lineup variants: same families, teams and scoring; different run ---------- */
const variants = [
  {
    id: '2026-christmas-short', title: 'The Reindeer Games', subtitle: 'Express Edition · about 60 minutes',
    run: [
      'mingle', 'welcome', 'how-you-win', 'teams',
      'candy-cane-grab', 'finish-the-jingle', rem(1),
      'hook-the-ornaments', 'kids-trivia', rem(2),
      { use: 'board', id: 'board-mid' },
      'pop-the-wrap', 'home-alone-trivia', rem(3),
      'present-curling',
      'pass-the-present',
      'board', 'prize-ceremony', 'goodnight',
    ],
  },
  {
    id: '2026-christmas-trivia', title: 'Reindeer Trivia Night', subtitle: 'Sit-down edition · great for small rooms',
    run: [
      'mingle', 'welcome', 'how-you-win', 'teams',
      'finish-the-jingle', 'kids-trivia', rem(1),
      'movie-quotes', 'emoji-christmas', 'marshmallow-madness',
      'nativity-trivia', 'around-the-world', rem(2),
      { use: 'board', id: 'board-mid' },
      'by-the-numbers', 'reindeer-trivia', 'kids-trivia-2',
      'home-alone-trivia', 'finish-the-carol', rem(3),
      'carol-stories', 'movie-characters', rem(4), 'pop-the-wrap',
      'kids-trivia-3', 'christmas-scripture', rem(5),
      'santa-names', 'christmas-treats', rem(6), 'present-curling',
      'christmas-music', 'christmas-people', rem(7), 'winter-wonders', 'tradition-origins', 'church-calendar', 'polar-animals', 'around-the-house',
      'grownups-trivia', 'pass-the-present',
      'board', 'awards', 'prize-ceremony', 'goodnight',
    ],
  },
]
for (const v of variants) {
  writeFileSync(join(app, `shows/${v.id}.json`), JSON.stringify({ ...show, ...v }, null, 2) + '\n')
  console.log(`${v.id}: ${v.run.length} items`)
}
console.log(`library: ${Object.keys(segments).length} segments · show: ${run.length} items`)
console.log(run.map((r) => (typeof r === 'string' ? r : r.id)).join(' → '))
void plan

// Generates themed example shows that prove the engine is general-purpose.
// Each show is ONE file: its own teams, mingle questions, games (segments) and run.
// They reuse shared library slides (remember, board, ...) where it helps.
//   node scripts/make-themed-shows.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'shows')
const write = (s) => { writeFileSync(join(out, `${s.id}.json`), JSON.stringify(s, null, 2) + '\n'); console.log(`${s.id}: ${s.run.length} segments`) }

const q = (pairs) => pairs.map(([q, a]) => ({ q, a }))
const hero = (title, o) => ({ type: 'hero', kind: 'info', title, minutes: 2, ...o })
const contest = (title, format, rules, o = {}) => ({ type: 'contest', kind: 'active', title, format, rules, teamWinPoints: 1, timerSeconds: 120, minutes: 4, ...o })
const quiz = (title, questions, o = {}) => ({ type: 'quiz', kind: 'sit', title, mode: 'rotate', perCorrect: 1, minutes: 3, rounds: [{ questions: q(questions) }], ...o })
const remember = (n) => ({ use: 'remember', id: `remember-${n}` })

/* ======================= SUMMER CAMP OLYMPICS ======================= */
write({
  id: 'summer-camp-olympics', title: 'Camp Olympics', subtitle: 'Summer Family Camp', theme: 'aurora', decor: ['🏕️', '🔥', '🌲', '🏅', '☀️'],
  teams: [{ id: 'foxes', name: 'Red Foxes', emoji: '🦊', color: '#e4572e' }, { id: 'bears', name: 'Blue Bears', emoji: '🐻', color: '#2e86de' }],
  mingle: [
    { id: 'snack', label: 'favorite campfire snack', emoji: '🔥', prompt: 'What is your favorite campfire snack?' },
    { id: 'animal', label: 'favorite wild animal', emoji: '🦉', prompt: 'What is your favorite wild animal?' },
    { id: 'trip', label: 'best summer trip ever', emoji: '🏕️', prompt: 'What was your best summer trip ever?' },
    { id: 'song', label: 'favorite campfire song', emoji: '🎸', prompt: 'What is your favorite campfire song?' },
  ],
  segments: {
    'camp-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'Summer Family Camp', heading: 'Camp Olympics', lede: 'Red Foxes vs. Blue Bears', footnote: 'Grab a bandana · ask everyone four questions' }),
    'camp-teams': { type: 'teams', kind: 'info', title: 'Teams', emoji: '🏕️', minutes: 2, eyebrow: 'Find your bandana', heading: 'Your teams', blurbs: { foxes: 'Red bandanas', bears: 'Blue bandanas' } },
    'egg-spoon': contest('Egg & Spoon Race', 'solo', ['Carry a (hard-boiled) egg on a spoon to the cone and back.', 'Drop it? Go back to the start line.', 'First one home wins it for their team.'], { emoji: '🥄', who: '6–8 players', eyebrow: 'Solo · 6–8 players' }),
    'three-legged': contest('Three-Legged Race', 'pair', ['Tie your inside legs together with a bandana.', 'Race to the far cone and back.', 'First pair home wins it for their team.'], { emoji: '🦵', who: 'Pairs', eyebrow: 'Pairs' }),
    'tug-of-war': contest('Tug of War', 'team', ['Equal numbers on each side.', 'Best of three pulls.', 'Winning side takes the point for the team.'], { emoji: '🪢', who: 'Whole teams', eyebrow: 'Teams', minutes: 5 }),
    'musical-towels': { type: 'elimination', kind: 'active', title: 'Musical Beach Towels', emoji: '🏖️', minutes: 5, itemName: 'towel', itemEmoji: '🏖️', defaultPlayers: 8, teamWinPoints: 1, rules: ['Towels on the grass, one fewer than players.', 'Walk around while the music plays.', 'Music stops: stand on a towel. No towel? You’re out.'] },
    'camp-trivia': quiz('Camp trivia', [
      ['What do you call a tent’s wooden or metal anchors?', 'Stakes (tent pegs)'], ['What is a baby bear called?', 'A cub'],
      ['What three things does a fire need?', 'Fuel, heat, and oxygen'], ['What is a group of fish called?', 'A school'],
      ['How many legs does a spider have?', '8'], ['Which star stays almost still in the northern sky?', 'Polaris (the North Star)'],
      ['Which knot makes a fixed loop at the end of a rope?', 'A bowline'],
      ['Which tool has a needle that points north?', 'A compass'],
      ['Graham crackers, chocolate and a toasted marshmallow make a…?', 'S’more'],
    ], { emoji: '🧭', eyebrow: 'Family trivia' }),
    'animal-sounds': quiz('Name that animal', [
      ['Hoo-hoo! 🌙', 'Owl'], ['Ribbit! 🌿', 'Frog'], ['A howl at the moon 🌕', 'Wolf (or coyote)'], ['Quack! 💧', 'Duck'], ['Buzz! 🌼', 'Bee'], ['Chirp-chirp in the night 🌾', 'Cricket'],
    ], { emoji: '🐸', eyebrow: 'Family trivia · act it out!' }),
    'relay-finale': { type: 'race', kind: 'finale', title: 'Great Camp Relay', emoji: '🏁', minutes: 8, layers: 10, treats: [5], prize: 'Golden Marshmallow!', points: 3, eyebrow: 'Finale · +3 for every family on the winning team', rules: ['Ten legs: every leg is a different camper.', 'Tag your next teammate at the cone.', 'First team through all ten legs wins.'] },
    'camp-prizes': { type: 'ceremony', kind: 'finale', title: 'Camp awards', emoji: '🏅', minutes: 5, heading: 'Camp Awards', closing: 'Happy trails, campers!', strategy: 'everyone', prizes: [{ amount: 20, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 4 }] },
  },
  run: ['camp-welcome', 'camp-teams', 'egg-spoon', 'camp-trivia', 'three-legged', remember(1), 'musical-towels', 'animal-sounds', 'tug-of-war', 'board', 'relay-finale', 'awards', 'camp-prizes'],
})

/* ======================= THANKSGIVING FEAST GAMES ======================= */
write({
  id: 'thanksgiving-feast-games', title: 'Feast Games', subtitle: 'Thanksgiving Family Games', theme: 'storybook', decor: ['🦃', '🥧', '🍂', '🌽', '🍁'],
  teams: [{ id: 'gobblers', name: 'Gobblers', emoji: '🦃', color: '#b5651d' }, { id: 'pies', name: 'Pie Crusts', emoji: '🥧', color: '#d4a017' }],
  mingle: [
    { id: 'side', label: 'favorite Thanksgiving side dish', emoji: '🥔', prompt: 'What is your favorite Thanksgiving side dish?' },
    { id: 'thankful', label: 'one thing they’re thankful for', emoji: '🙏', prompt: 'What is one thing you are thankful for this year?' },
    { id: 'pie', label: 'favorite pie', emoji: '🥧', prompt: 'What is your favorite pie?' },
    { id: 'memory', label: 'best holiday memory', emoji: '📸', prompt: 'What is your best holiday memory?' },
  ],
  segments: {
    'feast-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'Thanksgiving Family Games', heading: 'The Feast Games', lede: 'Gobblers vs. Pie Crusts', footnote: 'Grab a plate · ask everyone four questions' }),
    'pass-the-pumpkin': contest('Pass the Pumpkin', 'team', ['Sit in two lines.', 'Pass a small pumpkin under your chins, no hands.', 'Drop it? Back to the front.'], { emoji: '🎃', who: 'Whole teams', eyebrow: 'Teams' }),
    'cranberry-toss': contest('Cranberry Toss', 'solo', ['Toss cranberries into a cup from behind the line.', '30 seconds each; most in the cup wins.'], { emoji: '🫐', who: '6 players', eyebrow: 'Solo' }),
    'turkey-feather': contest('Pin the Feather', 'pair', ['One partner is blindfolded.', 'The other gives directions to pin a paper feather on the turkey.', 'Closest to the target wins.'], { emoji: '🪶', who: 'Pairs', eyebrow: 'Pairs' }),
    'pilgrim-trivia': quiz('Harvest trivia', [
      ['What was the name of the Pilgrims’ ship?', 'The Mayflower'], ['In what year did the Mayflower land?', '1620'],
      ['Which president proclaimed a national Thanksgiving Day in 1863?', 'Abraham Lincoln'], ['What is a baby turkey called?', 'A poult (or chick)'],
      ['Which state grows the most cranberries?', 'Wisconsin'], ['What is the fleshy flap that hangs over a turkey’s beak called?', 'A snood'],
      ['Which Native people joined the Pilgrims at the 1621 harvest feast?', 'The Wampanoag'],
      ['Which Wampanoag man spoke English and helped the Pilgrims plant corn?', 'Squanto (Tisquantum)'],
      ['On which Thursday of November is U.S. Thanksgiving?', 'The fourth'],
    ], { emoji: '🦃', eyebrow: 'Family trivia' }),
    'gratitude-round': { type: 'cards', kind: 'break', title: 'Thankful moment', emoji: '🙏', minutes: 4, heading: 'We’re Thankful For…', lede: 'Each family shares one thing', cards: [{ emoji: '🏡', title: 'Home' }, { emoji: '👨‍👩‍👧‍👦', title: 'Family' }, { emoji: '🍽️', title: 'Good food' }, { emoji: '🙌', title: 'Each other' }] },
    'feast-prizes': { type: 'ceremony', kind: 'finale', title: 'Feast awards', emoji: '🏆', minutes: 5, heading: 'The Feast Awards', closing: 'Happy Thanksgiving!', strategy: 'spotlight' },
  },
  run: ['feast-welcome', 'teams', 'cranberry-toss', 'pilgrim-trivia', 'pass-the-pumpkin', remember(1), 'turkey-feather', 'gratitude-round', 'board', 'awards', 'feast-prizes'],
})

/* ======================= YOUTH GROUP BIBLE BOWL ======================= */
write({
  id: 'youth-bible-bowl', title: 'Bible Bowl', subtitle: 'Youth Group Game Night', theme: 'keynote', decor: ['📖', '🕊️', '⭐', '🐑', '🌈'],
  teams: [{ id: 'lions', name: 'Lions', emoji: '🦁', color: '#d98e04' }, { id: 'lambs', name: 'Lambs', emoji: '🐑', color: '#6c63ff' }],
  mingle: [
    { id: 'verse', label: 'favorite Bible verse', emoji: '📖', prompt: 'What is your favorite Bible verse?' },
    { id: 'hero', label: 'favorite Bible hero', emoji: '🛡️', prompt: 'Who is your favorite person in the Bible?' },
    { id: 'song', label: 'favorite worship song', emoji: '🎵', prompt: 'What is your favorite worship song?' },
    { id: 'snack', label: 'go-to youth group snack', emoji: '🍕', prompt: 'What is your go-to snack?' },
  ],
  segments: {
    'bowl-welcome': hero('Welcome', { kind: 'mingle', minutes: 10, eyebrow: 'Youth Group Game Night', heading: 'Bible Bowl', lede: 'Lions vs. Lambs' }),
    'sword-drill': contest('Sword Drill', 'solo', ['Bibles closed, held at your side.', 'I read a reference; first to find it and stand wins.', 'Read it aloud to claim the win.'], { emoji: '⚔️', who: '6 players', eyebrow: 'Solo', timerSeconds: 60 }),
    'books-order': contest('Books in Order', 'team', ['Each team gets 10 shuffled book cards.', 'Line them up in Bible order.', 'First correct line wins.'], { emoji: '📚', who: 'Teams', eyebrow: 'Teams' }),
    'ot-trivia': quiz('Old Testament', [
      ['Who built the ark?', 'Noah'], ['Who was swallowed by a great fish?', 'Jonah'], ['What did David use to defeat Goliath?', 'A sling and a stone'],
      ['Who led the Israelites out of Egypt?', 'Moses'], ['Who was thrown into the lions’ den?', 'Daniel'], ['How many days did God take to create the world (before resting)?', 'Six'],
      ['Who wore a colorful coat and was sold by his brothers?', 'Joseph'],
      ['What did God give Moses on Mount Sinai?', 'The Ten Commandments (the stone tablets)'],
      ['Which city’s walls fell after the Israelites marched around it?', 'Jericho'],
    ], { emoji: '📜', eyebrow: 'Team trivia' }),
    'nt-trivia': quiz('New Testament', [
      ['How many disciples did Jesus choose?', '12'], ['What was Jesus’ first miracle?', 'Turning water into wine'], ['Who denied Jesus three times?', 'Peter'],
      ['On what road did Paul meet Jesus?', 'The road to Damascus'], ['How many loaves fed the 5,000?', 'Five'], ['Which tax collector climbed a tree to see Jesus?', 'Zacchaeus'],
      ['Who baptized Jesus in the Jordan River?', 'John the Baptist'],
      ['What was Jesus’ trade before his ministry?', 'A carpenter (or builder; Mark 6:3)'],
      ['In Jesus’ parable, who stopped to help the hurt man on the road?', 'A Samaritan (the Good Samaritan)'],
    ], { emoji: '✝️', eyebrow: 'Team trivia' }),
    'who-said-it': quiz('Who said it?', [
      ['“Let there be light.”', 'God (Genesis 1)'], ['“Here am I. Send me!”', 'Isaiah'], ['“Where you go I will go.”', 'Ruth'],
      ['“I am the way and the truth and the life.”', 'Jesus'], ['“Am I my brother’s keeper?”', 'Cain'],
      ['“Speak, for your servant is listening.”', 'Samuel'],
      ['“The Lord is my shepherd.”', 'David (Psalm 23)'],
      ['“My soul magnifies the Lord.”', 'Mary (Luke 1:46)'],
    ], { emoji: '💬', eyebrow: 'Team trivia' }),
    'bowl-finale': { type: 'race', kind: 'finale', title: 'Verse Relay', emoji: '🏃', minutes: 8, layers: 12, treats: [4, 8], prize: 'Pizza for the team!', points: 3, rules: ['Each player memorizes one line of Psalm 23.', 'Say your line, tag the next player.', 'First team through all twelve lines wins.'] },
    'bowl-prizes': { type: 'ceremony', kind: 'finale', title: 'Prizes', emoji: '🎁', minutes: 4, heading: 'Prize Time', closing: 'God bless, and goodnight!', strategy: 'podium', prizes: [{ amount: 15, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 3 }] },
  },
  run: ['bowl-welcome', 'teams', 'ot-trivia', 'sword-drill', 'nt-trivia', 'books-order', 'who-said-it', remember(1), 'board', 'bowl-finale', 'awards', 'bowl-prizes'],
})

/* ======================= NEW YEAR'S EVE COUNTDOWN ======================= */
write({
  id: 'new-years-eve', title: 'Countdown Games', subtitle: 'New Year’s Eve', theme: 'aurora', decor: ['🎆', '🥂', '🎉', '⏰', '✨'],
  teams: [{ id: 'sparklers', name: 'Sparklers', emoji: '🎆', color: '#c2185b' }, { id: 'confetti', name: 'Confetti', emoji: '🎊', color: '#00897b' }],
  mingle: [
    { id: 'resolution', label: 'New Year’s resolution', emoji: '📝', prompt: 'What is your New Year’s resolution?' },
    { id: 'highlight', label: 'best moment of the year', emoji: '⭐', prompt: 'What was your best moment this year?' },
    { id: 'place', label: 'dream place to visit next year', emoji: '✈️', prompt: 'Where do you want to go next year?' },
    { id: 'snack', label: 'party snack', emoji: '🍿', prompt: 'What is your favorite party snack?' },
  ],
  segments: {
    'nye-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'New Year’s Eve', heading: 'The Countdown Games', lede: 'Sparklers vs. Confetti', countdownMinutes: 120 }),
    'balloon-keep-up': contest('Balloon Keep-Up', 'solo', ['Keep your balloon in the air.', 'One hand behind your back.', 'Last balloon up wins.'], { emoji: '🎈', who: '8 players', eyebrow: 'Solo' }),
    'cup-stack': contest('Cup Stack Countdown', 'pair', ['Stack 10 cups into a pyramid, then back down.', 'Partners take turns, one cup at a time.', 'Fastest pair wins.'], { emoji: '🥤', who: 'Pairs', eyebrow: 'Pairs', timerSeconds: 60 }),
    'year-trivia': quiz('Year in review', [
      ['How many months have 31 days?', '7'], ['What is the first month of the year named after?', 'Janus, Roman god of doors and beginnings'],
      ['In which city does a giant ball drop at midnight?', 'New York City (Times Square)'], ['What song is sung at midnight about old friends?', '“Auld Lang Syne”'],
      ['How many seconds are in one hour?', '3,600'], ['Which country celebrates New Year first: Australia, Japan or Kiribati?', 'Kiribati'],
      ['How many days are in a leap year?', '366'],
      ['In Spain, how many grapes do people eat at midnight?', '12'],
      ['What is the last month of the year?', 'December'],
    ], { emoji: '📅', eyebrow: 'Family trivia' }),
    'resolution-guess': { type: 'remember', kind: 'remember', title: 'Whose resolution?', emoji: '📝', minutes: 2, points: 2 },
    'midnight-race': { type: 'race', kind: 'finale', title: 'Midnight Race', emoji: '🕛', minutes: 6, layers: 12, treats: [6], prize: 'Happy New Year!', points: 3, rules: ['Twelve chimes: pop a balloon for each.', 'One popper at a time, then tag the next.', 'First to twelve rings in the New Year!'] },
    'nye-prizes': { type: 'ceremony', kind: 'finale', title: 'Prizes', emoji: '🥂', minutes: 4, heading: 'Prize Countdown', closing: 'Happy New Year!', strategy: 'everyone', prizes: [{ amount: 25, count: 1 }, { amount: 10, count: 4 }] },
  },
  run: ['nye-welcome', 'teams', 'balloon-keep-up', 'year-trivia', 'cup-stack', 'resolution-guess', 'board', 'midnight-race', 'awards', 'nye-prizes'],
})

/* ======================= EASTER FAMILY GAMES (spring) ======================= */
// Proves the engine again: an elimination game re-skinned (eggs, not candy canes), pairs, a team relay,
// two trivia rounds, Remember Me with spring questions, and a smaller prize set.
write({
  id: 'easter-family-games', title: 'Spring Egg-stravaganza', subtitle: 'Easter Family Games', theme: 'storybook', decor: ['🐣', '🌷', '🥚', '🐑', '☀️'],
  teams: [{ id: 'lilies', name: 'Lilies', emoji: '🌷', color: '#d6457a' }, { id: 'lambs', name: 'Lambs', emoji: '🐑', color: '#3b82d6' }],
  mingle: [
    { id: 'candy', label: 'favorite Easter candy', emoji: '🍬', prompt: 'What is your favorite Easter candy?' },
    { id: 'spring', label: 'favorite thing about spring', emoji: '🌸', prompt: 'What do you love most about spring?' },
    { id: 'hymn', label: 'favorite Easter hymn', emoji: '🎵', prompt: 'What is your favorite Easter hymn or song?' },
    { id: 'breakfast', label: 'dream Easter breakfast', emoji: '🥞', prompt: 'What is your dream Easter breakfast?' },
  ],
  segments: {
    'ask-easter': { type: 'cards', kind: 'mingle', showAll: true, title: 'Ask everyone!', emoji: '🗣️', minutes: 15, eyebrow: 'Ask everyone!', heading: 'Ask everyone!', lede: 'Remember what people tell you. It’s worth points later!', cards: [
      { emoji: '🍬', label: 'Ask', title: 'Favorite Easter candy?' }, { emoji: '🌸', label: 'Ask', title: 'Favorite thing about spring?' },
      { emoji: '🎵', label: 'Ask', title: 'Favorite Easter hymn?' }, { emoji: '🥞', label: 'Ask', title: 'Dream Easter breakfast?' } ] },
    'easter-welcome': hero('Welcome', { eyebrow: 'Easter Family Games', heading: 'Spring Egg-stravaganza', lede: 'Lilies vs. Lambs', footnote: 'He is risen! 🌅' }),
    'egg-grab': { type: 'elimination', kind: 'active', title: 'Egg Grab', emoji: '🥚', minutes: 5, itemName: 'plastic egg', itemEmoji: '🥚', defaultPlayers: 6, placements: [1, 0], teamWinPoints: 1,
      rules: ['One fewer egg than players', 'On GO, grab one. No egg? You’re out (just this game!)', 'Last one standing wins it for their team'] },
    'spoon-race': contest('Egg & Spoon Waddle', 'solo', ['Carry a plastic egg on a spoon to the basket', 'Dropped it? Pick it up and keep going', 'First egg in the basket wins it for their team'], { emoji: '🥄', who: '6 players', eyebrow: 'Solo' }),
    'bunny-hop': contest('Bunny Hop Pairs', 'pair', ['Pairs hop together to the line and back', 'Hold hands the whole way!', 'First pair home wins it for their team'], { emoji: '🐰', who: 'Pairs', eyebrow: 'Pairs', timerSeconds: 60 }),
    'easter-story': quiz('The first Easter', [
      ['On which day of the week did Jesus rise from the dead?', 'Sunday (the first day of the week)'], ['Who was the first person to see the risen Jesus, in John’s Gospel?', 'Mary Magdalene'],
      ['Which disciple doubted until he saw Jesus’ hands?', 'Thomas'], ['On what animal did Jesus ride into Jerusalem on Palm Sunday?', 'A donkey (a colt)'],
      ['What did the crowd wave as Jesus entered Jerusalem?', 'Palm branches'], ['What was rolled away from the tomb?', 'A (large) stone'],
      ['In which garden did Jesus pray before he was arrested?', 'Gethsemane'],
      ['Which disciple betrayed Jesus?', 'Judas Iscariot'],
      ['Two disciples walked with the risen Jesus on the road to which village?', 'Emmaus'],
    ], { emoji: '🌅', eyebrow: 'Family trivia · the Easter story' }),
    'spring-trivia': quiz('Spring fun', [
      ['What do caterpillars turn into?', 'Butterflies (or moths)'], ['What baby animal is called a “kid”?', 'A baby goat'],
      ['What color do you get mixing blue and yellow?', 'Green'], ['Which flower grows from a bulb and is famous in the Netherlands?', 'The tulip'],
      ['What is a baby rabbit called?', 'A kit (or kitten)'], ['How many legs does an insect have?', 'Six'],
      ['What do bees make from flower nectar?', 'Honey'],
      ['April showers bring May…?', 'Flowers'],
      ['Which red-breasted bird is a famous sign of spring?', 'The robin (American robin)'],
    ], { emoji: '🌷', eyebrow: 'Family trivia · a KID answers' }),
    'egg-relay': { type: 'race', kind: 'finale', title: 'Egg Hunt Relay', emoji: '🧺', minutes: 8, layers: 12, treats: [4, 8], prize: 'The golden egg!', points: 3,
      rules: ['One hunter at a time finds an egg', 'Bring it back, tag the next hunter', 'First team to fill its basket with 12 eggs wins: +3 for every family on that team'] },
    'easter-prizes': { type: 'ceremony', kind: 'finale', title: 'Prizes', emoji: '🐣', minutes: 4, heading: 'Basket Time', closing: 'Happy Easter! He is risen!', strategy: 'everyone', prizes: [{ amount: 20, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 4 }] },
  },
  run: ['ask-easter', 'easter-welcome', 'teams', 'egg-grab', 'easter-story', remember(1), 'spoon-race', 'spring-trivia', remember(2), 'bunny-hop', 'board', 'egg-relay', 'awards', 'easter-prizes'],
})

/* ======================= BACKYARD FIELD DAY ======================= */
write({
  id: 'backyard-field-day', title: 'Field Day', subtitle: 'Church Picnic Field Day', theme: 'aurora', decor: ['🌞', '🍉', '🎈', '🥇', '🌭'],
  teams: [{ id: 'watermelons', name: 'Watermelons', emoji: '🍉', color: '#e84a5f' }, { id: 'lemonades', name: 'Lemonades', emoji: '🍋', color: '#f2c14e' }],
  mingle: [
    { id: 'picnic', label: 'favorite picnic food', emoji: '🌭', prompt: 'What is your favorite picnic food?' },
    { id: 'icecream', label: 'favorite ice cream flavor', emoji: '🍦', prompt: 'What is your favorite ice cream flavor?' },
    { id: 'game', label: 'favorite backyard game', emoji: '🥏', prompt: 'What is your favorite backyard game?' },
    { id: 'dream', label: 'dream vacation spot', emoji: '🏝️', prompt: 'Where would you go on a dream vacation?' },
  ],
  segments: {
    'field-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'Church Picnic', heading: 'Field Day!', lede: 'Watermelons vs. Lemonades', footnote: 'Grab a lemonade · ask everyone four questions' }),
    'field-teams': { type: 'teams', kind: 'info', title: 'Teams', emoji: '🎈', minutes: 2, eyebrow: 'Find your wristband', heading: 'Your teams', blurbs: { watermelons: 'Red wristbands', lemonades: 'Yellow wristbands' } },
    'water-balloon': contest('Water Balloon Toss', 'pair', ['Partners face each other and toss one balloon.', 'Every catch, both take one step back.', 'Last pair with an unbroken balloon wins it for their team.'], { emoji: '🎈', who: 'Pairs', eyebrow: 'Pairs · you will get wet', timerSeconds: 300, props: 'Water balloons · a towel' }),
    'sack-race': contest('Sack Race', 'solo', ['Both feet in the sack.', 'Hop to the cone and back.', 'First one home wins it for their team.'], { emoji: '🥔', who: '6–8 players', eyebrow: 'Solo · 6–8 players', props: 'Burlap sacks or pillowcases · 2 cones' }),
    'frisbee-golf': contest('Frisbee Golf', 'team', ['Each team throws in turn toward the hula hoop “hole”.', 'Count every throw.', 'Fewest throws to land in the hoop wins it for the team.'], { emoji: '🥏', who: 'Whole teams', eyebrow: 'Teams', minutes: 6, props: '2 frisbees · a hula hoop' }),
    'musical-hula': { type: 'elimination', kind: 'active', title: 'Musical Hula Hoops', emoji: '⭕', minutes: 5, itemName: 'hoop', itemEmoji: '⭕', defaultPlayers: 8, teamWinPoints: 1, rules: ['Hoops on the grass, one fewer than players.', 'Dance around while the music plays.', 'Music stops: jump into a hoop. No hoop? You’re out.'] },
    'summer-trivia': quiz('Summer trivia', [
      ['What fruit is about 92% water?', 'Watermelon'], ['What is the longest day of the year called?', 'The summer solstice'],
      ['Which insect lights up on summer nights?', 'A firefly (lightning bug)'], ['What do you call a frozen treat on a stick made from juice?', 'A popsicle (ice pop)'],
      ['How many players are on a baseball team on the field?', '9'], ['What do bees make?', 'Honey'],
      ['Which planet is closest to the sun?', 'Mercury'], ['What color do you get mixing blue and yellow?', 'Green'],
    ], { emoji: '☀️', eyebrow: 'Family trivia' }),
    'creation-trivia': quiz('In the beginning', [
      ['On which day did God rest?', 'The seventh day'], ['What did God create on the first day?', 'Light'],
      ['What was the first man called?', 'Adam'], ['What sign did God put in the sky after the flood?', 'A rainbow'],
      ['How many of each animal did Noah bring (for most animals)?', 'Two'], ['What garden did Adam and Eve live in?', 'The Garden of Eden'],
    ], { emoji: '🌈', eyebrow: 'Family trivia · Genesis' }),
    'relay-finale': { type: 'race', kind: 'finale', title: 'Picnic Relay', emoji: '🏁', minutes: 8, layers: 10, treats: [5], prize: 'The Golden Spatula!', points: 3, eyebrow: 'Finale · +3 for every family on the winning team', rules: ['Ten legs: every leg is a different runner.', 'Tag your next teammate at the cone.', 'First team through all ten legs wins.'] },
    'field-prizes': { type: 'ceremony', kind: 'finale', title: 'Ribbons', emoji: '🥇', minutes: 5, heading: 'Ribbon Time', closing: 'What a day. Thanks for coming!', strategy: 'everyone', prizes: [{ amount: 20, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 4 }] },
  },
  run: ['field-welcome', 'field-teams', 'sack-race', 'summer-trivia', remember(1), 'water-balloon', 'creation-trivia', remember(2), 'musical-hula', 'frisbee-golf', 'board', 'relay-finale', 'awards', 'field-prizes'],
})

/* ======================= VALENTINE'S FAMILY SOCIAL ======================= */
write({
  id: 'valentines-family-social', title: 'Sweetheart Social', subtitle: 'Valentine’s Family Night', theme: 'storybook', decor: ['💝', '💌', '🌹', '🍫', '💘'],
  teams: [{ id: 'hearts', name: 'Sweethearts', emoji: '💖', color: '#e0457b' }, { id: 'cupids', name: 'Cupids', emoji: '💘', color: '#8e44ad' }],
  mingle: [
    { id: 'candy', label: 'favorite candy', emoji: '🍬', prompt: 'What is your favorite candy?' },
    { id: 'kind', label: 'kindest thing someone did for them', emoji: '🤝', prompt: 'What is the kindest thing someone has done for you?' },
    { id: 'date', label: 'dream family outing', emoji: '🎡', prompt: 'What is your dream family outing?' },
    { id: 'love', label: 'favorite thing about their family', emoji: '🏡', prompt: 'What is your favorite thing about your family?' },
  ],
  segments: {
    'val-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'Valentine’s Family Night', heading: 'Sweetheart Social', lede: 'Sweethearts vs. Cupids', footnote: 'Grab a cookie · ask everyone four questions' }),
    'val-teams': { type: 'teams', kind: 'info', title: 'Teams', emoji: '💝', minutes: 2, eyebrow: 'Check your sticker', heading: 'Your teams', blurbs: { hearts: 'Pink heart stickers', cupids: 'Purple arrow stickers' } },
    'heart-stack': contest('Candy Heart Tower', 'solo', ['Stack conversation hearts one on top of another.', 'One hand only!', 'Tallest standing tower at the buzzer wins it for the team.'], { emoji: '🍬', who: '6–8 players', eyebrow: 'Solo · 6–8 players', timerSeconds: 60, props: 'Bags of candy conversation hearts · paper plates' }),
    'cupid-toss': contest('Cupid’s Arrow Toss', 'team', ['Take turns tossing a paper-straw “arrow” at the heart target.', 'Inner heart 3, middle 2, outer 1.', 'Highest team total wins it for the team.'], { emoji: '🏹', who: 'Whole teams', eyebrow: 'Teams', minutes: 6, props: 'Paper-straw arrows · a 3-ring heart target on the wall' }),
    'pass-the-heart': contest('Pass the Heart', 'team', ['Stand in a line.', 'Pass a paper heart along with just a straw (suck to hold it!).', 'Dropped it? Back to the start. First team to the end wins.'], { emoji: '💗', who: 'Whole teams', eyebrow: 'Teams', props: 'Paper hearts · one straw per player' }),
    'musical-hearts': { type: 'elimination', kind: 'active', title: 'Musical Hearts', emoji: '❤️', minutes: 5, itemName: 'heart', itemEmoji: '❤️', defaultPlayers: 8, teamWinPoints: 1, rules: ['Paper hearts on the floor, one fewer than players.', 'Walk around while the music plays.', 'Music stops: step on a heart. No heart? You’re out.'] },
    'love-trivia': quiz('Love one another', [
      ['Finish 1 Corinthians 13: “Love is patient, love is…”', 'Kind'], ['“For God so loved the world…” which book and chapter is that?', 'John 3 (John 3:16)'],
      ['Who said, “Where you go I will go”?', 'Ruth (to Naomi)'], ['King Saul’s son became David’s best friend. What was his name?', 'Jonathan'],
      ['What is the greatest of “faith, hope and love”?', 'Love'], ['Jesus said the second greatest commandment is to love your…?', 'Neighbor (as yourself)'],
    ], { emoji: '📖', eyebrow: 'Family trivia · the Bible on love' }),
    'sweet-trivia': quiz('Sweet trivia', [
      ['What color are most Valentine’s roses?', 'Red'], ['Which winged baby with a bow is a Valentine’s symbol?', 'Cupid'],
      ['What sweet treat comes in a heart-shaped box?', 'Chocolates'], ['What month is Valentine’s Day in?', 'February'],
      ['What day of the month is Valentine’s Day?', 'The 14th'], ['What do X and O mean at the end of a note?', 'Kisses and hugs'],
    ], { emoji: '🍫', eyebrow: 'Family trivia' }),
    'val-finale': { type: 'race', kind: 'finale', title: 'Unwrap the Valentine', emoji: '💌', minutes: 8, layers: 10, treats: [5], prize: 'The Golden Heart!', points: 3, eyebrow: 'Finale · +3 for every family on the winning team', rules: ['Pass the wrapped heart box while the music plays.', 'Music stops: holder tears ONE layer.', 'Whoever opens the center wins it for their team.'] },
    'val-prizes': { type: 'ceremony', kind: 'finale', title: 'Prizes', emoji: '💝', minutes: 5, heading: 'Sweet Rewards', closing: 'Love one another. Goodnight!', strategy: 'everyone', prizes: [{ amount: 20, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 4 }] },
  },
  run: ['val-welcome', 'val-teams', 'heart-stack', 'sweet-trivia', remember(1), 'cupid-toss', 'love-trivia', remember(2), 'musical-hearts', 'pass-the-heart', 'board', 'val-finale', 'awards', 'val-prizes'],
})

/* ======================= VBS KICKOFF ======================= */
write({
  id: 'vbs-kickoff', title: 'VBS Kickoff', subtitle: 'Vacation Bible School Family Night', theme: 'aurora', decor: ['🦸', '⭐', '📖', '🛡️', '⚡'],
  teams: [{ id: 'shields', name: 'Shields of Faith', emoji: '🛡️', color: '#2e86de' }, { id: 'swords', name: 'Swords of the Spirit', emoji: '⚔️', color: '#e67e22' }],
  mingle: [
    { id: 'power', label: 'superpower they’d pick', emoji: '⚡', prompt: 'If you could have one superpower, what would it be?' },
    { id: 'hero', label: 'favorite Bible hero', emoji: '📖', prompt: 'Who is your favorite Bible hero?' },
    { id: 'snack', label: 'favorite VBS snack', emoji: '🍪', prompt: 'What is your favorite snack?' },
    { id: 'helper', label: 'everyday hero in their life', emoji: '🦸', prompt: 'Who is an everyday hero in your life?' },
  ],
  segments: {
    'vbs-welcome': hero('Welcome', { kind: 'mingle', minutes: 15, eyebrow: 'VBS Family Night', heading: 'Heroes of Faith', lede: 'Shields vs. Swords', footnote: 'Grab a name tag · ask everyone four questions' }),
    'vbs-teams': { type: 'teams', kind: 'info', title: 'Teams', emoji: '🛡️', minutes: 2, eyebrow: 'Check your cape', heading: 'Your teams', blurbs: { shields: 'Blue capes', swords: 'Orange capes' } },
    'cape-relay': contest('Cape Relay', 'team', ['First runner wears the cape.', 'Run to the cone and back, hand the cape to the next hero.', 'First team with every hero back wins it for the team.'], { emoji: '🦸', who: 'Whole teams', eyebrow: 'Teams', props: '2 capes (or towels + clothespins) · 2 cones' }),
    'stone-toss': contest('David’s Stone Toss', 'solo', ['Toss 3 beanbag “stones” at the cardboard Goliath.', 'Head 3 · body 2 · legs 1.', 'Highest score wins it for the team.'], { emoji: '🪨', who: '6–8 players', eyebrow: 'Solo · 6–8 players', props: 'Cardboard Goliath · 3 beanbags' }),
    'walls-of-jericho': contest('Walls of Jericho', 'team', ['Build a wall of paper cups together (60 seconds).', 'Then march around it and SHOUT!', 'Tallest wall still standing before the shout wins it for the team.'], { emoji: '🧱', who: 'Whole teams', eyebrow: 'Teams · build, march, shout', timerSeconds: 60, props: '50+ paper cups per team' }),
    'freeze-hero': { type: 'elimination', kind: 'active', title: 'Hero Freeze', emoji: '🧊', minutes: 5, itemName: 'pose', itemEmoji: '🦸', stopCall: '🧊 FREEZE!', defaultPlayers: 10, teamWinPoints: 1, rules: ['Dance while the music plays.', 'Music stops: freeze in your best hero pose.', 'Wiggle or giggle? You’re out. Last hero standing wins.'] },
    'heroes-trivia': quiz('Heroes of the Bible', [
      ['Who was the strongest man in the Bible?', 'Samson'], ['Who stood up to the giant Goliath?', 'David'],
      ['Who prayed even when it meant the lions’ den?', 'Daniel'], ['Which three friends walked out of the fiery furnace?', 'Shadrach, Meshach and Abednego'],
      ['Who marched around Jericho until the walls fell?', 'Joshua (and the Israelites)'], ['Which brave queen spoke up to save her people?', 'Esther'],
    ], { emoji: '🦸', eyebrow: 'Family trivia' }),
    'armor-trivia': quiz('The armor of God', [
      ['Finish it: the belt of…', 'Truth'], ['Finish it: the breastplate of…', 'Righteousness'],
      ['Finish it: the shield of…', 'Faith'], ['Finish it: the helmet of…', 'Salvation'],
      ['Finish it: the sword of the Spirit, which is…', 'The word of God'], ['Which book of the Bible lists the armor of God?', 'Ephesians (chapter 6)'],
    ], { emoji: '🛡️', eyebrow: 'Family trivia · Ephesians 6' }),
    'vbs-finale': { type: 'race', kind: 'finale', title: 'Hero Relay', emoji: '🏁', minutes: 8, layers: 10, treats: [5], prize: 'The Golden Shield!', points: 3, eyebrow: 'Finale · +3 for every family on the winning team', rules: ['Ten legs: every leg is a different hero.', 'Tag your next teammate at the cone.', 'First team through all ten legs wins.'] },
    'vbs-prizes': { type: 'ceremony', kind: 'finale', title: 'Prizes', emoji: '🏅', minutes: 5, heading: 'Hero Awards', closing: 'Be strong and courageous! See you at VBS!', strategy: 'everyone', prizes: [{ amount: 20, count: 1 }, { amount: 10, count: 2 }, { amount: 5, count: 4 }] },
  },
  run: ['vbs-welcome', 'vbs-teams', 'cape-relay', 'heroes-trivia', remember(1), 'stone-toss', 'armor-trivia', remember(2), 'freeze-hero', 'walls-of-jericho', 'board', 'vbs-finale', 'awards', 'vbs-prizes'],
})

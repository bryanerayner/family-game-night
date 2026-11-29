// FULL NIGHT: plays the entire 2026 show in a real browser, start to finish, the way the
// host will: keyboard + a few clicks, following the screenplay (docs/narrative-2026-christmas.md)
// mapped onto tonight's lineup and scoring. After every scored segment it checks the app's
// family points and team wins against an independent tally kept by this test.
//
// Scoring under test:
//   team win  -> +1 to every family on that team (finale +3)
//   trivia    -> +1 to the answering family (rotating turns; wrong opens a steal)
//   Remember Me -> +1 to the family that remembers (never the person's own family)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 5198
const URL = `http://127.0.0.1:${PORT}/`
let server, browser

before(async () => {
  server = spawn('node_modules/.bin/vite', ['--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 80; i++) { try { if ((await fetch(URL)).ok) break } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)) }
  browser = await chromium.launch()
})
after(async () => { await browser?.close(); server?.kill() })

/* ---------------- the cast (from the screenplay) ---------------- */
const R = 'reindeer', L = 'snow-leopards'
const FAMILIES = {
  Miller: { team: R, people: ['Nate', 'Alicia', 'Maya', 'Bea', 'Jordan'] },
  Okonkwo: { team: R, people: ['Chidi', 'Ada'] },
  Patel: { team: R, people: ['Priya'] },
  Harper: { team: L, people: ['Walt', 'Kay', 'Leo'] },
  Garcia: { team: L, people: ['Marco', 'Elena'] },
  Nguyen: { team: L, people: ['Linh', 'Minh', 'Ba'] },
}
const familyOf = (person) => Object.keys(FAMILIES).find((f) => FAMILIES[f].people.includes(person))

test('the whole Reindeer Games night, start to finish', { timeout: 600_000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(URL); await page.waitForSelector('[data-testid=console]')

  /* ---------- independent expected tally ---------- */
  const exp = Object.fromEntries(Object.keys(FAMILIES).map((f) => [f, 0]))
  const wins = { [R]: 0, [L]: 0 }
  const teamWin = (team, pts = 1) => { wins[team]++; for (const f of Object.keys(FAMILIES)) if (FAMILIES[f].team === team) exp[f] += pts }
  const log = []
  const turnCount = Object.fromEntries(Object.keys(FAMILIES).map((f) => [f, 0]))

  /* ---------- helpers ---------- */
  // Space/→/Enter/PgDn are debounced 350 ms in the app (clicker double-tap guard): pace them like a human.
  const key = async (k) => { await page.keyboard.press(k); if (/^(Space|Enter|ArrowRight|PageDown)$/.test(k)) await page.waitForTimeout(360) }
  const gone = (id) => page.getByTestId(id).waitFor({ state: 'detached' })
  const curId = async () => (await page.locator('.seg.cur').getAttribute('data-testid')).replace(/^seg-/, '')
  const hint = async () => ((await page.locator('.hint').count()) ? await page.locator('.hint').innerText() : '')
  const standingsUp = async () => (await page.locator('.preview [data-testid=standings]').count()) > 0
  async function check(where) {
    for (const f of Object.keys(FAMILIES)) {
      const got = Number(await page.getByTestId(`fam-pts-${f}`).innerText())
      assert.equal(got, exp[f], `${where}: ${f} family points`)
    }
    assert.equal(Number(await page.getByTestId(`c-score-${R}`).innerText()), wins[R], `${where}: Reindeer wins`)
    assert.equal(Number(await page.getByTestId(`c-score-${L}`).innerText()), wins[L], `${where}: Snow Leopards wins`)
    log.push(`${where.padEnd(28)} ${Object.entries(exp).map(([f, p]) => `${f} ${p}`).join(' · ')} | wins R${wins[R]}-L${wins[L]}`)
  }
  async function arrive(id) {
    for (let i = 0; i < 25 && (await curId()) !== id; i++) await key('Space')
    assert.equal(await curId(), id, `should reach ${id}`)
  }
  /** After a scored game: Space shows The Standings, Space again moves on. */
  async function standingsThenNext(id) {
    await key('Space')
    await page.locator('.preview [data-testid=standings]').waitFor()
    assert.equal(await curId(), id, 'standings show before moving on')
    await key('Space')
    assert.notEqual(await curId(), id)
    if (!(await curId()).startsWith('board')) await page.locator('.preview [data-testid=standings]').waitFor({ state: 'detached' })
  }
  async function prompt(text) {
    await page.getByTestId('prompt').waitFor()
    await page.keyboard.press('Control+a'); await page.keyboard.type(text); await key('Enter'); await gone('prompt')
  }

  /** On-your-feet game with names; `winner` is the index (0-based) of the winning entry. */
  async function contest(id, names, winnerIdx, winnerTeam) {
    await arrive(id)
    await key('k')                                   // skip rules (host reads them aloud)
    await key('n'); await prompt(names.join(', '))   // who's playing
    await key('Space'); await key('Space'); await key('Space') // ready, GO, who won?
    await key(String(winnerIdx + 1))
    teamWin(winnerTeam); await check(id)
    await standingsThenNext(id)
  }
  /** Relay (team format): press the winning team. */
  async function relay(id, winnerTeam) {
    await arrive(id)
    await key('k'); await key('Space'); await key('Space'); await key('Space')
    await key(winnerTeam === R ? '1' : '2')
    teamWin(winnerTeam); await check(id)
    await standingsThenNext(id)
  }
  /**
   * Family trivia. `answers[i]` = family that gets question i (or null = nobody).
   * If it isn't that family's turn, the turn family misses and the scripted family steals.
   * Unscripted questions: the family whose turn it is gets it right.
   */
  async function trivia(id, answers = []) {
    await arrive(id)
    const turns = []
    let q = 0
    for (let step = 0; step < 200; step++) {
      const h = await hint()
      const m = h.match(/the (\w+) family’s turn/)
      if (m) {
        const turn = m[1]; turns.push(turn); turnCount[turn]++
        const want = q < answers.length ? answers[q] : turn
        if (want === turn) { await key('Space'); exp[turn]++ }           // right
        else {
          await key('n'); await page.getByTestId('steal').waitFor()      // wrong -> steal
          if (want) { await page.getByTestId('act-family').filter({ hasText: want }).click(); exp[want]++ }
          else await key('Space')                                         // nobody: show answer
        }
        await key('Space')                                                // next question
        q++
        continue
      }
      if (await standingsUp()) break
      if ((await curId()) !== id) break
      await key('Space')                                                  // round card / finish
    }
    await check(id)
    if (await standingsUp()) { await key('Space'); await page.locator('.preview [data-testid=standings]').waitFor({ state: 'detached' }) }
    return turns
  }
  /** Pick a name from the big name-card grid by typing a few letters + Enter (the host's fast path). */
  async function gridPick(name, letters = name.slice(0, 3)) {
    await page.getByTestId('grid-input').waitFor()
    await page.keyboard.type(letters); await key('Enter'); await gone('prompt')
  }
  /**
   * Remember Me after a trivia round: spotlight `person`; `answerer` shouts the right answer (null = nobody).
   * `how`: 'type' (letters + Enter), 'arrows' (arrow keys + Enter), 'family' (number-key fallback).
   */
  async function remember(id, person, answerer, how = 'type') {
    await arrive(id)
    await key('Space'); await gridPick(person)
    await page.waitForFunction((p) => document.querySelector('.preview')?.innerText.includes(p), person)
    if (!answerer) { await key('x') } else {
      const fam = familyOf(answerer)
      if (how === 'family') {
        const offered = await page.getByTestId('act-award').allInnerTexts()
        assert.ok(!offered.some((t) => t.includes(familyOf(person))), `${person}'s own family must not be able to answer`)
        await page.getByTestId('act-award').filter({ hasText: fam }).click()
      } else {
        await key('Space'); await page.getByTestId('grid-input').waitFor()
        const cards = await page.getByTestId('name-card').allInnerTexts()
        assert.ok(!cards.some((t) => FAMILIES[familyOf(person)].people.some((p) => t.startsWith(p))), `${person}'s own family is not offered`)
        if (how === 'arrows') {
          const idx = cards.findIndex((t) => t.startsWith(answerer)); assert.ok(idx >= 0)
          for (let i = 0; i <= idx; i++) await page.keyboard.press('ArrowRight') // first press lands on card 1
          await page.keyboard.press('Enter'); await gone('prompt')
        } else await gridPick(answerer)
        await page.waitForFunction((a) => document.querySelector('.preview')?.innerText.includes(`${a} knew it`), answerer)
      }
      exp[fam]++
    }
    await check(id)
    await key('Space')                                  // no extra standings: straight on
    assert.notEqual(await curId(), id)
  }

  /* ================= GAME DAY SETUP (⇧F) ================= */
  await key('Shift+F'); await page.getByTestId('families').waitFor()
  for (const [name, f] of Object.entries(FAMILIES)) {
    await page.getByTestId('fam-name').fill(name)
    await page.getByTestId('families').getByRole('button', { name: f.team === R ? /Reindeer/ : /Snow Leopards/ }).first().click()
    await page.getByTestId('fam-add').click()
    await page.getByTestId(`add-person-${name}`).fill(f.people.join(', ')); await key('Enter')
  }
  await key('Escape'); await gone('families')
  await check('setup')

  /* ================= ARRIVAL + WELCOME ================= */
  // Arrival: the four questions are all on screen at once.
  assert.equal(await curId(), 'mingle')
  assert.equal(await page.locator('.preview .card').count() >= 4, true, 'all four questions up during arrival')
  await arrive('teams')
  await page.waitForFunction((fams) => fams.every((f) => document.querySelector('.preview')?.innerText.includes(f)), Object.keys(FAMILIES), { timeout: 5000 })

  /* ================= BLOCK 1 ================= */
  // Candy Cane Grab: 6 players, down to Jordan vs Linh. Jordan takes the last cane (Miller -> Reindeer).
  await arrive('candy-cane-grab')
  await key('k')                                    // skip rules
  await key('n'); await prompt('6')
  await key('Space')                                // music on
  for (let i = 0; i < 4; i++) { await key('Space'); await key('Space') } // stop, someone's out: 6->2
  await key('Space')                                // final grab
  assert.match(await hint(), /Final grab/)
  await key('1')                                    // Reindeer took the last cane
  teamWin(R)
  await key('g'); await prompt('Jordan')            // remember the winner's name
  await check('candy-cane-grab')
  await standingsThenNext('candy-cane-grab')

  // Finish the Jingle (12 ads). Scripted: a few steals and one nobody.
  await trivia('finish-the-jingle', ['Harper', 'Miller', null, 'Garcia', 'Patel', 'Nguyen', 'Okonkwo', 'Miller', 'Harper', null, 'Garcia', 'Nguyen'])
  // Remember Me after every trivia round. Jordan just won Candy Cane Grab; Kay knows his favorite song.
  await remember('remember-1', 'Jordan', 'Kay')

  // Hook the Ornaments: Minh finishes first (Nguyen -> Snow Leopards); Kay is last.
  await contest('hook-the-ornaments', ['Priya', 'Minh', 'Nate', 'Elena', 'Ada', 'Kay'], 1, L)

  // Kids' trivia: a kid answers for each family.
  await trivia('kids-trivia', ['Miller', 'Harper', 'Okonkwo', 'Nguyen', 'Garcia', 'Patel'])
  await remember('remember-2', 'Walt', 'Maya', 'arrows')

  // Squat a Duck: Linh finishes first (Nguyen -> Snow Leopards); Ba watches.
  await contest('squat-a-duck', ['Leo', 'Jordan', 'Alicia', 'Chidi', 'Linh'], 4, L)


  /* ================= BLOCK 2 ================= */
  // Pass the Snowballs: Snow Leopards fill the bowl first.
  await relay('pass-the-snowballs', L)
  // Christmas trivia A: Priya (Gabriel), Elena (Bethlehem), Minh (wise men), Kay (Silent Night).
  await trivia('interlude-a-trivia', ['Patel', 'Garcia', 'Nguyen', 'Harper'])
  await remember('remember-3', 'Minh', 'Priya')
  // Snow Sponge Pass: Reindeer line finishes.
  await relay('snow-sponge-pass', R)

  // Sing-along: a break. No points.
  await arrive('interlude-d-singalong')
  for (let i = 0; i < 6 && (await curId()) === 'interlude-d-singalong'; i++) await key('Space')
  await check('sing-along (no points)')

  // Mid-show board: standings screen.
  assert.equal(await curId(), 'board-mid')
  await page.locator('.preview [data-testid=standings]').waitFor()
  await key('Space'); await page.locator('.preview [data-testid=standings]').waitFor({ state: 'detached' })

  // Bonus round (skippable in the show; played here): Movie Quotes.
  await trivia('movie-quotes', ['Garcia', null, 'Okonkwo', 'Harper'])
  await remember('remember-4', 'Chidi', null)              // nobody knew

  /* ================= BLOCK 3 ================= */
  // Snowball on a Plate: Priya finishes clean first (Patel -> Reindeer); Walt last.
  await contest('snowball-on-a-plate', ['Maya', 'Priya', 'Minh', 'Elena', 'Chidi', 'Walt'], 1, R)
  await trivia('home-alone-trivia', ['Patel', 'Harper', 'Miller'])
  await remember('remember-5', 'Priya', 'Jordan')
  // Spaced-Out Snowflakes: Jordan finishes first (Miller -> Reindeer); Nate last.
  await contest('spaced-out-snowflakes', ['Jordan', 'Kay', 'Alicia', 'Leo', 'Ada', 'Nate'], 0, R)
  // Pop the Wrap: Marco finishes first (Garcia -> Snow Leopards); Elena last.
  await contest('pop-the-wrap', ['Maya', 'Jordan', 'Marco', 'Linh', 'Walt', 'Elena'], 2, L)
  await trivia('grownups-trivia', ['Harper', null, 'Miller'])
  await remember('remember-6', 'Linh', 'Ada', 'family')
  // Let There Be Light: Priya's light comes on first (Patel -> Reindeer); Leo last.
  await contest('let-there-be-light', ['Chidi', 'Priya', 'Minh', 'Nate', 'Kay', 'Leo'], 1, R)
  // More trivia: angels (Walt/Harper), Emmanuel (Minh/Nguyen), manger (Maya/Miller).
  await trivia('interlude-e-trivia', ['Harper', 'Nguyen', 'Miller'])
  await remember('remember-7', 'Elena', 'Nate')

  /* ================= BLOCK 4 ================= */
  // Present Curling: Elena is closest to the X (Garcia -> Snow Leopards); Kay last in the playoff.
  await contest('present-curling', ['Maya', 'Jordan', 'Linh', 'Marco', 'Elena', 'Chidi', 'Kay'], 4, L)
  // Lasso the Gift: Jordan & Priya first (Jordan's family -> Reindeer).
  await contest('lasso-the-gift', ['Jordan & Priya', 'Nate & Maya', 'Marco & Elena'], 0, R)
  await trivia('interlude-b-name-that-tune')
  await remember('remember-8', 'Ada', 'Leo')
  // Bonus round: Finish the Carol.
  await trivia('finish-the-carol', ['Nguyen', 'Patel', null])
  await remember('remember-9', 'Marco', 'Bea')

  /* ================= FINALE ================= */
  // Pass the Present: both teams tear the last layer on the same stop -> both win (+3 each family).
  await arrive('pass-the-present')
  for (let i = 0; i < 6 && (await page.locator('.preview .race').count()) === 0; i++) await key('Space') // rules, start music
  for (let i = 0; i < 13; i++) { await key('1'); await key('2') }
  await key('v')                                    // both reached the center
  teamWin(R, 3); teamWin(L, 3)
  await check('pass-the-present')
  await standingsThenNext('pass-the-present')

  /* ================= FINAL BOARD + AWARDS ================= */
  assert.equal(await curId(), 'board')
  assert.ok(await standingsUp())
  const rows = await page.locator('.preview .st-row .nm').allInnerTexts()
  const ranked = Object.entries(exp).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([f]) => f)
  assert.deepEqual(rows, ranked, 'final standings order')
  await key('Space')

  assert.equal(await curId(), 'awards')
  await key('Space')                                  // team award only
  const awards = await page.locator('.preview .awards').innerText()
  const teamWinner = wins[R] === wins[L] ? 'tie' : wins[R] > wins[L] ? 'Reindeer' : 'Snow Leopards'
  assert.ok(teamWinner === 'tie' ? /tie/i.test(awards) : awards.includes(teamWinner), `awards name the winning team (${teamWinner})`)
  assert.ok(!awards.includes(ranked[0]) || ranked[0] === teamWinner, 'the Family of the Night stays a surprise for the ceremony')
  await key('Space')

  /* ================= PRIZE CEREMONY ================= */
  assert.equal(await curId(), 'prize-ceremony')
  assert.match(await hint(), /ENVELOPES/)
  // Dead-even families at a money line: the app refuses to reveal until the host settles it.
  const nextText = async () => page.getByTestId('btn-next').innerText()
  for (let t = 0; t < 6 && (await nextText()).includes('Tie:'); t++) {
    await page.locator('.preview [data-testid=tie-banner]').waitFor()
    await key('Space'); await page.getByTestId('prompt').waitFor()
    await page.locator('[data-testid=prompt] .chips .btn').first().click(); await gone('prompt')
    // The result is held big on the projector until the host moves on.
    await page.locator('.preview [data-testid=tie-settled].hero').waitFor()
    assert.match(await nextText(), /Next tie|On to the prizes/)
    await key('Space')
  }
  assert.ok(!(await nextText()).includes('Tie:'), 'all ties settled')
  const winners = new Set()
  for (let i = 0; i < 9; i++) {
    await key('Space')
    await page.waitForFunction((n) => document.querySelector('.preview .prize-count')?.textContent?.startsWith(`${n} /`), i + 1, { timeout: 5000 })
    if ((await nextText()).includes('Who gets')) { await key('Space'); await prompt('Walt') } // host's-choice card: Space asks for the name
  }
  await key('Space')                                 // finish: every card listed
  await page.locator('.preview .prize-done').waitFor()
  await page.waitForTimeout(800)
  for (const w of await page.locator('.preview .prize-row .fam').allInnerTexts()) winners.add(w.trim())
  assert.equal(winners.size >= Object.keys(FAMILIES).length, true, `cards listed: ${[...winners].join(' | ')}`)
  for (const f of Object.keys(FAMILIES)) assert.ok([...winners].some((w) => w.includes(f)), `the ${f} family gets a gift card: ${[...winners].join(' | ')}`)
  assert.ok([...winners].some((w) => w.includes('Walt')), 'the host’s-choice card went to the person the host picked')
  log.push(`prize ceremony: ${[...winners].join(' | ')}`)
  await key('Space')
  assert.equal(await curId(), 'goodnight')

  /* ================= UNDO + RELOAD SAFETY ================= */
  const before = { ...exp }
  await page.reload(); await page.waitForSelector('[data-testid=console]')
  assert.equal(await curId(), 'goodnight', 'reload resumes on the same segment')
  for (const f of Object.keys(FAMILIES)) assert.equal(Number(await page.getByTestId(`fam-pts-${f}`).innerText()), before[f], `reload keeps ${f}`)

  const tc = Object.values(turnCount)
  assert.ok(Math.max(...tc) - Math.min(...tc) <= 1, `every family got a fair number of trivia turns: ${JSON.stringify(turnCount)}`)
  log.push(`trivia turns per family: ${JSON.stringify(turnCount)}`)
  console.log('\n' + log.join('\n'))
  console.log(`\nFINAL: ${ranked.map((f) => `${f} ${exp[f]}`).join(', ')} · team wins Reindeer ${wins[R]}, Snow Leopards ${wins[L]}`)
  assert.deepEqual(errors, [], 'no page errors all night')
  await ctx.close()
})

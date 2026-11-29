// End-to-end tests for the host UI against the REAL engine and the REAL show,
// driven only by what a host has: keyboard, a presenter clicker (PgUp/PgDn/.), or a mouse.
import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 5199
const URL = `http://127.0.0.1:${PORT}/`
let server, browser, ctx, page, errors

before(async () => {
  server = spawn('node_modules/.bin/vite', ['--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 80; i++) { try { if ((await fetch(URL)).ok) break } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)) }
  browser = await chromium.launch()
})
after(async () => { await browser?.close(); server?.kill() })
beforeEach(async () => {
  ctx = await browser.newContext({ viewport: { width: 1600, height: 960 } })
  page = await ctx.newPage(); errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(URL); await page.waitForSelector('[data-testid=console]')
})
afterEach(async () => { assert.deepEqual(errors, [], 'no page errors'); await ctx.close() })

const gone = (id) => page.getByTestId(id).waitFor({ state: 'detached' })
const cur = async (p = page) => (await p.locator('.seg.cur .t').innerText()).replace(/^\S+\s/, '').trim()
const fam = async (f) => Number(await page.getByTestId(`fam-pts-${f}`).innerText())
const wins = async (t) => Number(await page.getByTestId(`c-score-${t}`).innerText())
const R = 'reindeer', L = 'snow-leopards'
// Space/→/Enter/PgDn are debounced 350 ms in the app (clicker double-tap guard): pace them like a human.
const key = async (k) => { await page.keyboard.press(k); if (/^(Space|Enter|ArrowRight|PageDown)$/.test(k)) await page.waitForTimeout(360) }

/** Game-day setup through the Families screen, mouse + keyboard. */
async function setupFamilies() {
  await key('Shift+F'); await page.getByTestId('families').waitFor()
  await page.getByTestId('one-at-a-time').click()
  for (const [f, team] of [['Miller', /Reindeer/], ['Harper', /Snow Leopards/], ['Garcia', /Snow Leopards/]]) {
    await page.getByTestId('fam-name').fill(f)
    await page.getByTestId('families').getByRole('button', { name: team }).first().click()
    await page.getByTestId('fam-add').click()
  }
  await page.getByTestId('add-person-Miller').fill('Ava, Nate'); await key('Enter')
  await page.getByTestId('add-person-Harper').fill('Walt'); await key('Enter')
  await key('Escape'); await gone('families')
}

test('quick add: one family per line, teams fill themselves, balance evens them', async () => {
  assert.equal(await page.getByTestId('need-families').count(), 1, 'console asks for families first')
  await page.getByTestId('need-families').click(); await page.getByTestId('quick-add').waitFor()
  await page.keyboard.type('Miller: Ava, Ben, Nate, Jordan\nHarper - Walt, Kay\nGarcia: Marco & Elena\nOkonkwo family: Chidi, Ada\nPatel')
  await key('Control+Enter')
  const text = await page.getByTestId('families').innerText()
  for (const f of ['Miller', 'Harper', 'Garcia', 'Okonkwo', 'Patel']) assert.ok(text.includes(f), f)
  for (const p of ['Jordan', 'Kay', 'Elena', 'Chidi']) assert.ok(text.includes(p), p)
  const counts = [...text.matchAll(/: (\d+) people/g)].map((m) => Number(m[1]))
  assert.ok(Math.abs(counts[0] - counts[1]) <= 2, `teams roughly even: ${counts}`)
  await page.getByTestId('balance').click()
  await key('Escape'); await gone('families')
  assert.equal(await page.getByTestId('need-families').count(), 0)
  for (const f of ['Miller', 'Okonkwo', 'Patel']) assert.equal(await fam(f), 0)
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('[data-testid=console]')
})

test('game day: add families + people; they show on the console leaderboard and survive reload', async () => {
  await setupFamilies()
  for (const f of ['Miller', 'Harper', 'Garcia']) assert.equal(await fam(f), 0)
  await page.reload(); await page.waitForSelector('[data-testid=console]')
  assert.equal(await fam('Garcia'), 0)
})

test('team game, keyboard only: winner’s team wins; every family on it +1; standings between rounds', async () => {
  await setupFamilies()
  await page.getByTestId('seg-pop-the-wrap').click()
  await key('k'); await key('n'); await page.getByTestId('prompt').waitFor()
  await page.keyboard.type('Ava, Walt'); await key('Enter'); await gone('prompt')
  await key('Space'); await key('Space'); await key('Space')   // ready, go, who won?
  await key('2')                                              // Walt (Harper, Snow Leopards)
  assert.equal(await wins(L), 1); assert.equal(await fam('Harper'), 1); assert.equal(await fam('Garcia'), 1); assert.equal(await fam('Miller'), 0)
  await key('Space'); await page.getByTestId('standings').waitFor()
  assert.equal(await cur(), 'Pop the Wrap', 'standings show before moving on')
  await key('Space'); assert.equal(await cur(), 'The first Christmas')
})

test('mouse only: a no-names game, click the winning team', async () => {
  await setupFamilies()
  await page.getByTestId('seg-present-curling').click()
  await page.getByTestId('act-skipRules').click()
  for (let i = 0; i < 3; i++) await page.getByTestId('btn-next').click()
  await page.getByTestId('act-winTeam').first().click()        // Reindeer
  assert.equal(await fam('Miller'), 1); assert.equal(await wins(R), 1)
})

test('family trivia: turn rotates; right = +1 to that family; wrong opens a steal', async () => {
  await setupFamilies()
  await page.getByTestId('seg-kids-trivia').click()
  const turn1 = (await page.getByTestId('turn').innerText()).replace(/,.*$/, '').replace(/^\W+/, '').trim()
  await key('Space')                                            // right
  assert.equal(await fam(turn1), 1)
  await key('Space')                                            // next question
  const turn2 = (await page.getByTestId('turn').innerText()).replace(/,.*$/, '').replace(/^\W+/, '').trim()
  assert.notEqual(turn2, turn1, 'a different family is up')
  await key('n'); await page.getByTestId('steal').waitFor()
  const stealers = await page.getByTestId('act-family').allInnerTexts()
  assert.ok(!stealers.some((t) => t.includes(turn2)), 'the family that missed cannot steal')
})

test('Remember Me: own family hidden; another family +1', async () => {
  await setupFamilies()
  await page.getByTestId('seg-remember-1').click()
  await key('Space'); await page.getByTestId('prompt').waitFor(); await page.keyboard.type('Walt'); await key('Enter'); await gone('prompt')
  await page.waitForTimeout(2900) // reels land first
  const btns = await page.getByTestId('act-award').allInnerTexts()
  assert.ok(!btns.some((t) => t.includes('Harper')), 'Walt’s family cannot answer')
  await page.getByTestId('act-award').filter({ hasText: 'Miller' }).click()
  assert.equal(await fam('Miller'), 1)
})

test('clip tuner: paste a YouTube link onto a question (works even with YouTube unreachable)', async () => {
  await page.getByTestId('seg-kids-trivia').click()
  await page.getByTestId('clip-summary').click()          // folded away by default (no video tonight)
  await page.getByTestId('clip-url').fill('https://youtu.be/dQw4w9WgXcQ'); await key('Enter')
  await page.locator('[data-testid=yt-thumb], [data-testid=yt-player]').first().waitFor()
})

test('presenter clicker keys and undo', async () => {
  await key('PageDown'); assert.equal(await cur(), 'Welcome')
  await key('PageUp'); assert.equal(await cur(), 'Ask everyone!')
  await key('.'); assert.equal(await page.getByTestId('blackout').count(), 1); await key('.')
  await key('q'); assert.equal(await wins(R), 0, 'plain Q is kid-proof')
  await key('Shift+Q'); assert.equal(await wins(R), 1); await key('ArrowLeft'); assert.equal(await wins(R), 0)
})

test('[ ] Home End; palette jumps anywhere by typing', async () => {
  await key(']'); assert.equal(await cur(), 'Welcome'); await key('[')
  await key('End'); assert.notEqual(await cur(), 'Goodnight', 'plain End is ignored')
  await key('Shift+End'); assert.equal(await cur(), 'Goodnight'); await key('Shift+Home')
  await key('Control+k'); await page.getByTestId('palette').waitFor()
  await page.keyboard.type('pass the present'); await key('Enter'); assert.equal(await cur(), 'Pass the Present')
})

test('typing in a prompt or the families screen never triggers hotkeys', async () => {
  await key('Shift+F'); await page.getByTestId('families').waitFor()
  await page.getByTestId('quick-add').fill(''); await page.getByTestId('quick-add').type('bqw p]/ ')
  assert.equal(await page.getByTestId('blackout').count(), 0); assert.equal(await wins(R), 0)
  await key('Escape')
})

test('present mode: nothing host-only visible; peek shows script; Esc never leaves', async () => {
  await key('p'); await page.getByTestId('present').waitFor()
  assert.equal(await page.getByTestId('peek').count(), 0)
  await key('h'); await page.getByTestId('peek').waitFor()
  await key('Escape'); await gone('peek'); await key('Escape')
  assert.equal(await page.getByTestId('present').count(), 1)
  await key('Tab'); await page.waitForFunction(() => document.querySelector('.overlay-board [data-testid=standings]'))
  const hud = () => page.locator('[data-testid=present] .hud').last().innerText()
  const here = await hud()
  await key('Control+k'); await page.getByTestId('palette').locator('input').click(); await page.getByTestId('palette').locator('input').click()
  await key('Escape'); await page.waitForTimeout(300); assert.equal(await hud(), here, 'clicking inside a pop-up never advances the show')
  await key('Escape'); await key('p'); assert.equal(await page.getByTestId('present').count(), 1, 'plain P keeps presenting')
  await page.reload(); await page.getByTestId('present').waitFor() // reload stays in present mode
  await key('Shift+P'); await page.getByTestId('console').waitFor()
})

test('a second (projector) window mirrors state and shares control', async () => {
  const stage = await ctx.newPage(); stage.on('pageerror', (e) => errors.push(e.message))
  await stage.goto(`${URL}?view=stage`); await stage.getByTestId('present').waitFor()
  await key('Shift+Q')
  await stage.waitForFunction(() => document.querySelector('[data-testid=score-reindeer]')?.textContent === '1', null, { timeout: 5000 })
  await stage.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('.seg.cur .t')?.textContent?.includes('Welcome'))
})

test('rapid key mashing does not crash the app', async () => {
  for (const k of 'qwertyuiopasdfghjklzxcvbnm1234567890 '.split('')) { if (k === 'p' || k === 'c') continue; await key(k === ' ' ? 'Space' : k); if (await page.getByTestId('prompt').count()) await key('Escape') }
  assert.equal((await page.getByTestId('console').count()) + (await page.getByTestId('present').count()), 1)
})

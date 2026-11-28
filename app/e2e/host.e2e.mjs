// End-to-end tests for the host UI against the REAL engine and the REAL 2026 show,
// driven only by what a host has: keyboard, a presenter clicker (PgUp/PgDn/.), or a mouse.
import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 5199
const URL = `http://127.0.0.1:${PORT}/`
let server, browser, ctx, page, errors

before(async () => {
  server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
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
const score = async (t) => Number(await page.getByTestId(`c-score-${t}`).innerText())
const hudScore = (p, t) => p.waitForFunction((id) => document.querySelector(`[data-testid=score-${id}]`)?.textContent, t)
const R = 'reindeer', L = 'snow-leopards'
const key = (k) => page.keyboard.press(k)

/** Run one solo game with the keyboard: skip rules, 4 players, ready, go, stop, last = #1, score. */
async function playSoloKeyboard() {
  await key('k')
  await key('Space'); await page.getByTestId('prompt').waitFor()   // primary = "Who's playing?"
  await page.keyboard.type('4'); await key('Enter'); await gone('prompt')
  await key('Space'); await key('Space'); await key('Space')        // ready, go, time!
  await key('1'); await key('Space')                                // player 1 (Reindeer) was last; score it
}

test('Space walks the opening slides; cards reveal one at a time', async () => {
  assert.equal(await cur(), 'Welcome')
  await key('Space'); assert.equal(await cur(), 'Get to know you')
  for (let i = 0; i < 4; i++) { await key('Space'); assert.equal(await cur(), 'Get to know you', 'still revealing') }
  await key('Space'); assert.equal(await cur(), 'How you win')
})

test('keyboard only: play a whole solo game, scores land, Space moves on', async () => {
  await page.getByTestId('seg-hook-the-ornaments').click()
  await playSoloKeyboard()
  // players 1..4 alternate Reindeer/Leopards; #1 (Reindeer) last => Reindeer +1 (player 3), Leopards +2
  assert.equal(await score(R), 1); assert.equal(await score(L), 2)
  await key('Space'); assert.equal(await cur(), 'Squat a Duck')
})

test('mouse only: run a game with just clicks (player count via clickable chips)', async () => {
  await page.getByTestId('seg-hook-the-ornaments').click()
  await page.getByTestId('act-skipRules').click()
  await page.getByTestId('btn-next').click(); await page.getByTestId('prompt').waitFor()
  await page.getByTestId('prompt').getByRole('button', { name: '6', exact: true }).click(); await gone('prompt')
  for (let i = 0; i < 3; i++) await page.getByTestId('btn-next').click()   // ready, go, time
  await page.getByTestId('act-pick').first().click()                       // first listed player was last
  await page.getByTestId('btn-next').click()                               // score it
  assert.equal((await score(R)) + (await score(L)), 5)
  await page.getByTestId('btn-next').click(); assert.equal(await cur(), 'Squat a Duck')
})

test('Space cannot skip a game that still needs "who was last?"', async () => {
  await page.getByTestId('seg-hook-the-ornaments').click()
  await key('k'); await key('Space'); await page.keyboard.type('4'); await key('Enter'); await gone('prompt')
  await key('Space'); await key('Space'); await key('Space')
  for (let i = 0; i < 6; i++) await key('Space')
  assert.equal(await cur(), 'Hook the Ornaments')
})

test('scores and progress survive a page reload (saved in the browser)', async () => {
  await page.getByTestId('seg-hook-the-ornaments').click(); await playSoloKeyboard()
  await key('q'); await key('q')
  const [r, l] = [await score(R), await score(L)]
  await page.reload(); await page.waitForSelector('[data-testid=console]')
  assert.equal(await score(R), r); assert.equal(await score(L), l)
  assert.equal(await cur(), 'Hook the Ornaments')
  await key('ArrowLeft'); assert.equal(await score(R), r - 1, 'undo history survives reload too')
})

test('presenter clicker keys: PageDown / PageUp / . (blank)', async () => {
  await key('PageDown'); assert.equal(await cur(), 'Get to know you')
  await key('PageUp'); assert.equal(await cur(), 'Welcome')
  await key('.'); assert.equal(await page.getByTestId('blackout').count(), 1)
  await key('.'); assert.equal(await page.getByTestId('blackout').count(), 0)
})

test('left arrow undoes, including a score; Q/W nudge, shift reverses', async () => {
  await key('q'); await key('q'); await key('w'); await key('Shift+Q')
  assert.equal(await score(R), 1); assert.equal(await score(L), 1)
  await key('ArrowLeft'); assert.equal(await score(R), 2)
})

test('[ ] Home End; palette jumps anywhere by typing', async () => {
  await key(']'); assert.equal(await cur(), 'Get to know you'); await key('['); assert.equal(await cur(), 'Welcome')
  await key('End'); assert.equal(await cur(), 'Goodnight'); await key('Home')
  await key('Control+k'); await page.getByTestId('palette').waitFor()
  await page.keyboard.type('pass the present'); await key('Enter'); assert.equal(await cur(), 'Pass the Present')
  await key('/'); await page.keyboard.type('welcome'); await key('Enter'); assert.equal(await cur(), 'Welcome')
})

test('Remember Me: prompt, autocomplete from who just played, optional answerer', async () => {
  await page.getByTestId('seg-hook-the-ornaments').click()
  await key('k'); await key('Space'); await page.keyboard.type('Ava:R, Ben:L, Cal:R'); await key('Enter'); await gone('prompt')
  await key('Space'); await key('Space'); await key('Space'); await key('1'); await key('Space')
  await page.getByTestId('seg-remember-1').click()
  await key('Space'); await page.getByTestId('prompt').waitFor()
  assert.ok(await page.getByTestId('prompt').getByRole('button', { name: /Cal|Ben|Ava/ }).count(), 'recent players offered')
  await page.keyboard.type('Ben'); await key('Enter'); await gone('prompt')
  await key('2'); await page.getByTestId('prompt').waitFor(); await page.keyboard.type('Zed'); await key('Enter'); await gone('prompt')
  assert.ok((await score(L)) >= 2)
})

test('typing in a prompt never triggers hotkeys', async () => {
  await key('g'); await page.getByTestId('prompt').waitFor()
  await page.keyboard.type('bqw p]/ ')
  assert.equal(await page.getByTestId('blackout').count(), 0); assert.equal(await score(R), 0); assert.equal(await cur(), 'Welcome')
  await key('Escape')
})

test('board overlay, help, present mode (Esc never leaves it), peek shows the script', async () => {
  await key('Tab'); await page.waitForFunction(() => document.querySelector('.overlay-board')); await key('Escape')
  await key('?'); await page.getByTestId('help').waitFor(); await key('Escape')
  await key('p'); await page.getByTestId('present').waitFor()
  assert.equal(await page.getByTestId('peek').count(), 0, 'nothing host-only visible to the room')
  await key('h'); await page.getByTestId('peek').waitFor()
  assert.match(await page.getByTestId('peek-notes').innerText(), /Leave this up/)
  await key('Escape'); await page.getByTestId('peek').waitFor({ state: 'detached' })
  await key('Escape'); assert.equal(await page.getByTestId('present').count(), 1, 'Esc must not leave present mode')
  await page.getByTestId('present').click({ position: { x: 300, y: 300 } })
  await page.getByTestId('present').click({ button: 'right', position: { x: 300, y: 300 } })
  await key('p'); await page.getByTestId('console').waitFor()
})

test('a second (projector) window mirrors state and shares control', async () => {
  const stage = await ctx.newPage(); stage.on('pageerror', (e) => errors.push(e.message))
  await stage.goto(`${URL}?view=stage`); await stage.getByTestId('present').waitFor()
  await key('q')
  await stage.waitForFunction(() => document.querySelector('[data-testid=score-reindeer]')?.textContent === '1', null, { timeout: 5000 })
  await key('b'); await stage.getByTestId('blackout').waitFor(); await key('b')
  await stage.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('.seg.cur .t')?.textContent?.includes('Get to know you'))
})

test('rapid key mashing does not crash the app', async () => {
  for (const k of 'qwertyuiopasdfghjklzxcvbnm1234567890 '.split('')) { if (k === 'p') continue; await key(k === ' ' ? 'Space' : k); if (await page.getByTestId('prompt').count()) await key('Escape') }
  assert.equal((await page.getByTestId('console').count()) + (await page.getByTestId('present').count()), 1)
})

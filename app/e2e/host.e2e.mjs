// End-to-end tests for the host UI, driven only by what a host has: keyboard,
// a presenter clicker (PgUp/PgDn/.), or a wireless mouse. Runs against whatever
// engine main.tsx wires up (mock today; swap in the real engine, same tests).
import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 5199
const URL = `http://127.0.0.1:${PORT}/`
let server, browser, ctx, page, errors

before(async () => {
  server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(URL)).ok) break } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)) }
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

test('keyboard only: space walks the whole show start to finish', async () => {
  assert.equal(await cur(), 'Welcome')
  const total = await page.locator('.seg').count()
  for (let i = 0; i < 60; i++) await page.keyboard.press('Space')
  assert.equal(await page.locator('.seg').nth(total - 1).getAttribute('class').then((c) => c.includes('cur')), true, 'ends on last game')
})

test('presenter clicker keys: PageDown / PageUp / . (blank)', async () => {
  await page.keyboard.press('PageDown')
  assert.equal(await cur(), 'How you win')
  await page.keyboard.press('PageUp')
  assert.equal(await cur(), 'Welcome', 'PageUp undoes a step / goes back')
  await page.keyboard.press('.')
  assert.equal(await page.getByTestId('blackout').count(), 1, '. blanks the screen')
  await page.keyboard.press('.')
  assert.equal(await page.getByTestId('blackout').count(), 0)
})

test('left arrow undoes, including a score', async () => {
  await page.keyboard.press(']'); await page.keyboard.press(']'); await page.keyboard.press(']') // Candy Cane Grab
  await page.keyboard.press('1')
  assert.equal(await score('reindeer'), 10)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await score('reindeer'), 0)
})

test('Q/W nudge points, shift reverses', async () => {
  await page.keyboard.press('q'); await page.keyboard.press('q'); await page.keyboard.press('w')
  assert.equal(await score('reindeer'), 2); assert.equal(await score('leopards'), 1)
  await page.keyboard.press('Shift+Q')
  assert.equal(await score('reindeer'), 1)
})

test('[ and ] skip games; Home/End jump', async () => {
  await page.keyboard.press(']'); assert.equal(await cur(), 'How you win')
  await page.keyboard.press('['); assert.equal(await cur(), 'Welcome')
  await page.keyboard.press('End'); assert.equal(await cur(), 'Awards')
  await page.keyboard.press('Home'); assert.equal(await cur(), 'Welcome')
})

test('mouse only: Next button, action buttons, timeline, stage click, right-click, wheel', async () => {
  await page.getByTestId('btn-next').click()
  assert.equal(await cur(), 'How you win')
  await page.getByTestId('seg-candy').click()
  assert.equal(await cur(), 'Candy Cane Grab')
  await page.getByTestId('act-teamB').click()
  assert.equal(await score('leopards'), 10)
  await page.getByTestId('btn-back').click()
  assert.equal(await score('leopards'), 0)
  await page.getByTestId('btn-next').click()
  const pv = page.getByTestId('preview')
  await pv.click(); await pv.click({ button: 'right' })      // advance then back
  await pv.hover(); await page.mouse.wheel(0, 120); await page.waitForTimeout(500); await page.mouse.wheel(0, -120)
  await page.getByTestId('btn-nudge-none').count()
})

test('command palette jumps anywhere by typing', async () => {
  await page.keyboard.press('Control+k')
  await page.getByTestId('palette').waitFor()
  await page.keyboard.type('karaoke'); await page.keyboard.press('Enter')
  assert.equal(await cur(), 'Don’t-Laugh Karaoke')
  await page.keyboard.press('/')
  await page.keyboard.type('welcome'); await page.keyboard.press('Enter')
  assert.equal(await cur(), 'Welcome')
})

test('prompt flow: Remember Me asks who played, autocompletes, Esc cancels', async () => {
  await page.getByTestId('seg-remember').click()
  await page.keyboard.press('w')
  await page.getByTestId('prompt').waitFor()
  assert.ok(await page.getByTestId('prompt').getByRole('button', { name: 'Ava' }).count(), 'recent players offered')
  await page.keyboard.press('Escape'); await gone('prompt')
  await page.keyboard.press('w'); await page.keyboard.type('Zed'); await page.keyboard.press('Enter'); await gone('prompt')
  await page.keyboard.press('w')
  assert.ok(await page.getByTestId('prompt').getByRole('button', { name: 'Zed' }).count(), 'new name remembered')
})

test('typing in a prompt never triggers hotkeys', async () => {
  await page.keyboard.press('g'); await page.getByTestId('prompt').waitFor()
  await page.keyboard.type('bqw p]')
  assert.equal(await page.getByTestId('blackout').count(), 0)
  assert.equal(await score('reindeer'), 0); assert.equal(await cur(), 'Welcome')
  await page.keyboard.press('Escape')
})

test('board overlay, help, blackout, present mode', async () => {
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => document.querySelector('.overlay-board'))
  await page.keyboard.press('Escape')
  await page.keyboard.press('?'); await page.getByTestId('help').waitFor(); await page.keyboard.press('Escape')
  await page.keyboard.press('p'); await page.getByTestId('present').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByTestId('present').count(), 1, 'Esc must not leave present mode')
  await page.keyboard.press('p'); await page.getByTestId('console').waitFor()
  assert.equal(await cur(), 'How you win', 'advanced in present mode and kept state')
})

test('a second (projector) window mirrors state and shares control', async () => {
  const stage = await ctx.newPage(); stage.on('pageerror', (e) => errors.push(e.message))
  await stage.goto(`${URL}?view=stage`); await stage.getByTestId('present').waitFor()
  await page.keyboard.press(']'); await page.keyboard.press(']'); await page.keyboard.press(']')
  await stage.waitForFunction(() => document.querySelector('[data-testid=hud-reindeer]'))
  await page.keyboard.press('1')
  await stage.waitForFunction(() => document.querySelector('[data-testid=score-reindeer]')?.textContent === '10', null, { timeout: 5000 })
  await page.keyboard.press('b')
  await stage.getByTestId('blackout').waitFor()
  await page.keyboard.press('b')
  await stage.keyboard.press('Space')                          // key on the projector window drives the host
  await page.waitForFunction(() => document.querySelector('.hint')?.textContent?.includes('Step 2'))
})

test('state survives nothing weird: rapid key mashing does not crash', async () => {
  for (const k of 'qwertyuiopasdfghjklzxcvbnm1234567890'.split('')) { if (k === 'p') continue; await page.keyboard.press(k); if (await page.getByTestId('prompt').count()) await page.keyboard.press('Escape') }
  assert.equal((await page.getByTestId('console').count()) + (await page.getByTestId('present').count()), 1, 'app still renders')
})

test('single screen: present, peek at script, act from peek, wheel/click/right-click, Esc keeps presenting', async () => {
  await page.keyboard.press('p'); await page.getByTestId('present').waitFor()
  assert.equal(await page.getByTestId('peek').count(), 0, 'nothing host-only visible to the room by default')
  await page.keyboard.press('h'); await page.getByTestId('peek').waitFor()
  assert.match(await page.getByTestId('peek-notes').innerText(), /Leave this up/)
  await page.keyboard.press(']'); await page.keyboard.press(']'); await page.keyboard.press(']')
  await page.getByTestId('peek').getByRole('button', { name: /Reindeer \+10/ }).click()
  await page.waitForFunction(() => document.querySelector('[data-testid=score-reindeer]')?.textContent === '10', null, { timeout: 4000 })  // HUD counts up
  await page.keyboard.press('Escape'); await page.getByTestId('peek').waitFor({ state: 'detached' })
  assert.equal(await page.getByTestId('present').count(), 1)
  await page.getByTestId('present').click({ position: { x: 300, y: 300 } })
  await page.getByTestId('present').click({ button: 'right', position: { x: 300, y: 300 } })
  await page.mouse.move(300, 300); await page.mouse.wheel(0, 150)
  await page.keyboard.press('h'); await page.getByTestId('peek').waitFor()
  await page.keyboard.press('h'); await page.getByTestId('peek').waitFor({ state: 'detached' })
})

// The deployed site must work with NO network, and under a sub-path (GitHub Pages project URL).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' }
const PREFIX = '/family-game-night/'

test('built site works under a sub-path and fully offline after the first visit', async () => {
  const b = spawnSync('npm', ['run', 'build'], { stdio: 'pipe', encoding: 'utf8' })
  assert.equal(b.status, 0, b.stdout + b.stderr)
  const dist = join(process.cwd(), 'dist')
  const server = createServer((req, res) => {
    const u = (req.url ?? '/').split('?')[0]
    if (!u.startsWith(PREFIX)) { res.statusCode = 404; return res.end() }
    let f = join(dist, u.slice(PREFIX.length) || 'index.html'); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f)) { res.statusCode = 404; return res.end() }
    res.setHeader('content-type', TYPES[extname(f)] ?? 'application/octet-stream'); res.end(readFileSync(f))
  }).listen(0)
  const port = server.address().port
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const foreign = []
  page.on('request', (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}`) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) foreign.push(r.url()) })
  try {
    await page.goto(`http://127.0.0.1:${port}${PREFIX}`); await page.waitForSelector('[data-testid=console]')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => navigator.serviceWorker.controller || true)
    await page.reload(); await page.waitForSelector('[data-testid=console]')
    await page.keyboard.press('Shift+Q')
    await ctx.setOffline(true)
    server.close()
    await page.reload(); await page.waitForSelector('[data-testid=console]', { timeout: 10000 })
    assert.equal(await page.getByTestId('c-score-reindeer').innerText(), '1', 'state still there, offline')
    await page.keyboard.press('Space'); assert.equal((await page.locator('.seg.cur .t').innerText()).includes('Get to know you'), true)
    const fonts = await page.evaluate(async () => { await document.fonts.load('700 40px Fredoka'); return document.fonts.check('700 40px Fredoka') })
    assert.equal(fonts, true, 'fonts are bundled, not fetched')
  } finally { await browser.close(); server.closeAllConnections?.(); server.close() }
  assert.deepEqual(errors, [])
  assert.deepEqual(foreign, [], 'the app must never request anything from another origin')
})

// How the app behaves with a very large history: 1000 reviewed games and 20,000 exercises, on a processor slowed 4×.
// Usage: BASE=http://127.0.0.1:4180 node scripts/bigdata.mjs
import { chromium } from '@playwright/test'
const BASE = process.env.BASE ?? 'http://127.0.0.1:4180'
const browser = await chromium.launch({ channel: 'chrome' }), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
await ctx.addInitScript(() => { localStorage.setItem('gml-welcome', '1'); window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }) })
const page = await ctx.newPage()
await page.goto(BASE); await page.getByLabel('Current rating (optional)').fill('1500'); await page.getByRole('button', { name: 'Save and continue' }).click(); await page.getByRole('link', { name: 'Skip for now' }).click()
await page.evaluate(() => new Promise((ok, bad) => {
  const r = indexedDB.open('grandmaster-lab'); r.onerror = () => bad(r.error)
  r.onsuccess = () => {
    const tx = r.result.transaction(['games', 'attempts'], 'readwrite'), day = 864e5, now = Date.now()
    const side = { counts: {}, avgDrop: 3, avgCpLoss: 30, moves: 40, categories: {}, timeErrors: 0 }
    const moves = Array.from({ length: 80 }, (_, i) => ({ ply: i + 1, color: i % 2 ? 'b' : 'w', san: 'Nf3', uci: 'g1f3', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', grade: 'good', drop: 2, cpLoss: 20, score: { cp: 10 }, best: 'e2e4', bestSan: 'e4', pv: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], reply: [], themes: [] }))
    for (let i = 0; i < 1000; i++) tx.objectStore('games').add({ ts: now - i * day / 4, pgn: '1. e4 e5 2. Nf3 Nc6 1-0', white: 'You', black: 'Bot', result: i % 2 ? '1-0' : '0-1', date: '2026-01-01', source: 'arena', userColor: 'w', plies: 80, review: { ts: now, depth: 12, engine: 'x', thresholds: {}, start: { cp: 20 }, moves, w: side, b: side } })
    for (let i = 0; i < 20000; i++) tx.objectStore('attempts').add({ ts: now - i * 4e6, kind: 'puzzle', skill: 'tactics', themes: ['fork'], score: i % 3 ? 1 : 0, ms: 9000, ref: `p${i}` })
    tx.oncomplete = () => { r.result.close(); ok() }; tx.onerror = () => bad(tx.error)
  }
}))
await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
const long = async (name, ms = 4000) => { await page.waitForTimeout(ms); const l = await page.evaluate(() => window.__long); console.log(name.padEnd(34), 'long tasks:', l.map((x) => x[1]).join(', ') || 'none') }
const t0 = Date.now(); await page.goto(`${BASE}/`); await page.locator('dl.stats').waitFor(); console.log('home page shown after', Date.now() - t0, 'ms'); await long('home')
await page.goto(`${BASE}/tactics`); await page.locator('.piece').first().waitFor(); await long('tactics, opened')
await page.evaluate(() => { window.__long = [] })
await page.evaluate(() => new Promise((ok) => setTimeout(ok, 300)))
const { Chess } = await import('chess.js')
const box = page.getByLabel('Type a move in algebraic notation'), c = new Chess(await page.getByTestId('board').first().getAttribute('data-fen'))
await box.fill(c.moves().find((m) => !m.includes('#'))); await box.press('Enter')
await long('tactics, one answer')
await browser.close()

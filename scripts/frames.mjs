// Frame times on a 390×844 page with the CPU slowed 4× (CDP): 10 captures, then the confetti of a win, at Subtle and Full.
// Usage: BASE=http://127.0.0.1:4180 node scripts/frames.mjs   (a production build; the frames are measured in Chrome, not on a phone)
import { chromium } from '@playwright/test'

const BASE = process.env.BASE ?? 'http://127.0.0.1:4180'
const CAPTURE = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const stat = (d) => { const s = [...d].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return { frames: s.length, median: q(0.5).toFixed(1), p95: q(0.95).toFixed(1), over20: `${((100 * s.filter((x) => x > 20).length) / s.length).toFixed(1)}%` } }
const inWindows = (ts, wins) => ts.slice(1).flatMap((t, i) => (wins.some(([a, b]) => t >= a && t <= b) ? [t - ts[i]] : []))
const square = (page, s) => page.locator(`[data-square="${s}"]`).first().boundingBox()
const drag = async (page, a, b) => { const x = await square(page, a), y = await square(page, b); await page.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await page.mouse.down(); await page.mouse.move(y.x + y.width / 2, y.y + y.height / 2, { steps: 6 }); await page.mouse.up() }

const browser = await chromium.launch({ channel: 'chrome' })
const rows = []
for (const level of ['off', 'subtle', 'full']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await ctx.addInitScript(() => localStorage.setItem('gml-welcome', '1'))
  const page = await ctx.newPage()
  await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto(BASE); await page.getByLabel('Current rating (optional)').fill('1500'); await page.getByRole('button', { name: 'Save and continue' }).click(); await page.getByRole('link', { name: 'Skip for now' }).click()
  await page.goto(`${BASE}/settings`); await page.getByRole('radio', { name: level === 'full' ? 'Full' : level === 'off' ? 'Off' : 'Subtle' }).click()
  await page.goto(`${BASE}/analysis?fen=${encodeURIComponent(CAPTURE)}`)
  await page.getByRole('checkbox', { name: 'Engine on' }).uncheck() // the engine would compete for the CPU and hide the effects
  const hook = () => page.evaluate(() => { const on = !!window.__t; window.__t = []; if (on) return; const f = (t) => { window.__t.push(t); requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await hook()
  const caps = []
  for (let i = 0; i < 10; i++) { // a capture, then Back, so that the next one is the same capture
    const t0 = await page.evaluate(() => performance.now())
    await drag(page, 'e4', 'd5'); caps.push([t0, t0 + 1000])
    await page.waitForTimeout(900); await page.getByRole('button', { name: 'Back' }).click(); await page.waitForTimeout(150)
  }
  const capStats = stat(inWindows(await page.evaluate(() => window.__t), caps))
  // the same captures with the engine on: the engine runs in a worker, but shares the slowed processor
  await page.getByRole('checkbox', { name: 'Engine on' }).check(); await page.waitForTimeout(1500); await hook()
  const busy = []
  for (let i = 0; i < 5; i++) { const t0 = await page.evaluate(() => performance.now()); await drag(page, 'e4', 'd5'); busy.push([t0, t0 + 1000]); await page.waitForTimeout(900); await page.getByRole('button', { name: 'Back' }).click(); await page.waitForTimeout(150) }
  const busyStats = stat(inWindows(await page.evaluate(() => window.__t), busy))
  // a win: Scholar's mate in local two-player mode; the confetti runs after the last move
  await page.goto(`${BASE}/play`); await hook(); await page.getByRole('radio', { name: 'Two players, one board' }).click(); await page.getByRole('button', { name: 'Start game' }).click()
  for (const m of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']) { await page.getByLabel('Type a move in algebraic notation').fill(m); await page.getByLabel('Type a move in algebraic notation').press('Enter') }
  const tWin = await page.evaluate(() => performance.now())
  await page.getByLabel('Type a move in algebraic notation').fill('Qxf7#'); await page.getByLabel('Type a move in algebraic notation').press('Enter')
  await page.waitForTimeout(3000)
  const w = stat(inWindows(await page.evaluate(() => window.__t), [[tWin, tWin + 3000]]))
  rows.push({ level, captures: capStats, engine: busyStats, confetti: w })
  await ctx.close()
}
await browser.close()
for (const r of rows) console.log(`${r.level.padEnd(7)} captures ${JSON.stringify(r.captures)}  engine on ${JSON.stringify(r.engine)}  confetti ${JSON.stringify(r.confetti)}`)

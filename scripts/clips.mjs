// Short clips of the game feel, recorded from the real app: node scripts/clips.mjs docs/after [address]   (needs ffmpeg)
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { Chess } from 'chess.js'

const [dir = 'docs/after', base = 'http://127.0.0.1:4173'] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const say = async (page, san) => { const i = page.getByLabel('Type a move in algebraic notation'); await i.fill(san); await i.press('Enter') }
const fenOf = (page) => page.getByTestId('board').first().getAttribute('data-fen')

async function clip(name, viewport, run) {
  const ctx = await browser.newContext({ viewport, locale: 'en-US' })
  await ctx.addInitScript(() => localStorage.setItem('gml-welcome', '1'))
  const page = await ctx.newPage()
  await page.goto(base); await page.getByLabel('Current rating (optional)').fill('1500'); await page.getByRole('button', { name: 'Save and continue' }).click(); await page.getByRole('link', { name: 'Skip for now' }).click()
  const cdp = await ctx.newCDPSession(page), tmp = mkdtempSync(join(tmpdir(), 'clip-')), list = []
  cdp.on('Page.screencastFrame', (f) => { const p = join(tmp, `${String(list.length).padStart(5, '0')}.jpg`); writeFileSync(p, Buffer.from(f.data, 'base64')); list.push([p, f.metadata.timestamp]); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined) })
  await run(page, () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 }))
  await cdp.send('Page.stopScreencast')
  const last = list.at(-1)
  writeFileSync(join(tmp, 'list.txt'), list.map(([p, t], i) => `file '${p.replaceAll('\\', '/')}'\nduration ${(i + 1 < list.length ? list[i + 1][1] - t : 1).toFixed(4)}`).join('\n') + `\nfile '${last[0].replaceAll('\\', '/')}'\n`)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-movflags', '+faststart', join(dir, `${name}.mp4`)])
  rmSync(tmp, { recursive: true }); await ctx.close()
}

await clip('clip-game', { width: 1100, height: 760 }, async (page, start) => { // moves, a capture and a checkmate
  await page.goto(`${base}/play`); await page.getByRole('radio', { name: 'Two players, one board' }).click(); await page.getByRole('button', { name: 'Start game' }).click()
  await start(); await page.waitForTimeout(500)
  for (const m of ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7']) { await say(page, m); await page.waitForTimeout(m.includes('x') ? 1100 : 650) }
  await say(page, 'Nd5#'); await page.waitForTimeout(3500)
})
const puzzles = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')), uci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), key = (f) => f.split(' ').slice(0, 4).join(' ')
const byStart = new Map(puzzles.map((p) => { const c = new Chess(p[1]); c.move(uci(p[2].split(' ')[0])); return [key(c.fen()), p] }))
await clip('clip-rush', { width: 390, height: 780 }, async (page, start) => { // a run: five solved, three missed, the end screen
  await page.goto(`${base}/tactics?mode=rush`); await start(); await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Start', exact: true }).click(); await page.locator('.rush-run').waitFor()
  for (let n = 0; n < 8; n++) {
    await page.waitForTimeout(650)
    const p = byStart.get(key(await fenOf(page)))
    if (!p) throw new Error('unknown puzzle')
    const ms = p[2].split(' '), c = new Chess(p[1]); c.move(uci(ms[0]))
    if (n >= 5) { const right = new Chess(c.fen()).move(uci(ms[1])).san; await say(page, c.moves().find((m) => m !== right && !m.includes('#'))); await page.waitForTimeout(900); continue }
    for (let i = 1; i < ms.length; i += 2) { await say(page, c.move(uci(ms[i])).san); if (ms[i + 1]) { c.move(uci(ms[i + 1])); await page.waitForTimeout(650) } }
  }
  await page.locator('.rush-end').waitFor(); await page.waitForTimeout(2500)
})
await browser.close()

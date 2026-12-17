import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { PAGES, fenOf, onboard, typeMove } from './helpers'

const PGN = '[Event "Test"]\n[White "Anna"]\n[Black "Ben"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0\n'
test.beforeEach(async ({ page }) => { await onboard(page) })

test('import, duplicate check, engine review with lessons, and cards', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/games'); await page.getByLabel('Your name in these games').fill('ben'); await page.getByLabel('PGN or FEN').fill(PGN); await page.getByRole('button', { name: 'Add games' }).click(); await expect(page.getByText('Anna against Ben, 1-0')).toBeVisible(); await expect(page.getByText('Lost', { exact: true })).toBeVisible()
  await page.getByLabel('PGN or FEN').fill(PGN); await page.getByRole('button', { name: 'Add games' }).click(); await expect(page.getByText(/0 games added, 1 skipped/)).toBeVisible()
  await page.getByRole('link', { name: /Anna against Ben/ }).click(); await page.getByRole('button', { name: 'Go straight to the engine' }).click(); await page.getByRole('button', { name: /3(…|\.\.\.) ?Nf6/ }).first().click({ timeout: 60_000 })
  for (const t of ['You played', 'Better was', 'Why', 'What the opponent could do', 'Best continuation', 'Principle', 'Practice']) await expect(page.locator('dl.lesson dt', { hasText: t }).first()).toBeVisible()
  await page.goto('/'); await expect(page.getByText('0 won, 0 drawn, 1 lost')).toBeVisible()
})
test('bad input gives a clear message', async ({ page }) => {
  await page.goto('/games'); await page.getByLabel('PGN or FEN').fill('1. e4 e5 2. Ke5'); await page.getByRole('button', { name: 'Add games' }).click(); await expect(page.getByRole('alert')).toBeVisible()
  await page.goto('/analysis?fen=nonsense'); expect(await fenOf(page)).toContain('rnbqkbnr/pppppppp'); await page.goto('/no-such-page'); await expect(page.getByRole('heading', { name: 'No such page' })).toBeVisible(); await page.goto('/games/999'); await expect(page.getByRole('heading', { name: 'Game not found' })).toBeVisible()
})
test('backup, full reset and restore bring everything back', async ({ page }, info) => {
  await page.goto('/notes'); await page.getByRole('button', { name: 'Write a lesson' }).click(); await page.getByLabel('Title').fill('Keep the king safe'); await page.getByRole('button', { name: 'Save lesson' }).click(); await expect(page.getByText('Keep the king safe')).toBeVisible()
  await page.goto('/settings'); const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save backup' }).click(); const f = info.outputPath('backup.json'); await (await dl).saveAs(f); expect(JSON.parse(readFileSync(f, 'utf8')).app).toBe('chess-grandmaster-lab')
  await page.getByRole('button', { name: 'Check the data' }).click(); await expect(page.getByText(/All are fine/)).toBeVisible()
  await page.getByRole('button', { name: 'Reset the app' }).click(); await expect(page.getByRole('button', { name: 'Erase everything' })).toBeDisabled(); await page.getByLabel(/Type DELETE/).fill('DELETE'); await page.getByRole('button', { name: 'Erase everything' }).click(); await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await page.goto('/settings'); await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await page.getByRole('button', { name: 'Replace my data' }).click(); await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('Backup file').setInputFiles(f); await page.getByRole('button', { name: 'Replace my data' }).click(); await expect(page.getByText(/^Restored/)).toBeVisible(); await page.goto('/notes'); await expect(page.getByText('Keep the king safe')).toBeVisible()
})
test('settings persist: board theme, pieces, engine budget', async ({ page }) => {
  await page.goto('/settings'); await page.getByRole('radiogroup', { name: 'Board colours' }).getByRole('radio', { name: 'Walnut' }).click(); await page.getByRole('radio', { name: 'Celtic' }).click(); await page.getByRole('radio', { name: 'Deep' }).click(); await page.waitForTimeout(300); await page.goto('/analysis'); await expect(page.getByTestId('board')).toHaveClass(/theme-walnut/); await expect(page.locator('.piece').first()).toHaveAttribute('src', /celtic/); await expect(page.getByRole('radio', { name: 'Deep' })).toBeChecked()
})
test('missing files and a broken engine show a message, not an empty page', async ({ browser }) => {
  const c = await browser.newContext({ serviceWorkers: 'block' }), page = await c.newPage(); await onboard(page)
  await c.route('**/data/puzzles.json', (r) => r.abort()); await c.route('**/engine/**', (r) => r.abort())
  await page.goto('/tactics'); await expect(page.getByRole('alert')).toBeVisible(); await page.goto('/analysis'); await typeMove(page, 'e4'); await expect(page.getByRole('alert')).toBeVisible({ timeout: 40_000 }); await expect.poll(() => fenOf(page)).toContain('4P3'); await c.close()
})
test('works offline after the first visit', async ({ page, context }) => {
  test.setTimeout(180_000)
  await page.evaluate(async () => { await navigator.serviceWorker.ready }); await expect.poll(() => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).length))).reduce((a, b) => a + b, 0)), { timeout: 60_000 }).toBeGreaterThan(100)
  await page.reload(); await context.setOffline(true)
  for (const p of PAGES) { await page.goto(p); await expect(page.locator('main h1').first()).toBeVisible() }
  await page.goto('/analysis'); await expect(page.locator('.lines li').first()).toBeVisible({ timeout: 30_000 }); expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  // the new parts too: a Rush run starts, and the engine answers in a game
  await page.goto('/tactics?mode=rush'); await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(page.locator('.rush-run .piece').first()).toBeVisible()
  await page.goto('/play'); await page.getByRole('button', { name: 'Start game' }).click(); await typeMove(page, 'e4'); await expect.poll(async () => ((await fenOf(page)) ?? '').split(' ')[1], { timeout: 30_000 }).toBe('w')
})
test('opening explorer handles rate limits and shows sample sizes', async ({ page, context }) => {
  let n = 0
  await context.route('https://explorer.lichess.ovh/**', (r) => { n++; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ white: 10, draws: 10, black: 5, opening: null, moves: [{ uci: 'e2e4', san: 'e4', white: 10, draws: 10, black: 5, averageRating: 2500 }] }) }) })
  await page.goto('/openings?tab=explore'); await expect(page.getByText('That is a small sample')).toBeVisible(); await expect(page.getByRole('cell', { name: 'e4' })).toBeVisible(); expect(n).toBe(1)
})
test('games from Lichess and Chess.com: your side is found, repeats are skipped', async ({ page, context }) => {
  const cors = { 'access-control-allow-origin': '*' }, pgn = (site: string, w: string, b: string, r: string) => `[Event "Rated"]\n[Site "${site}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${r}"]\n[UTCDate "2026.12.01"]\n[UTCTime "10:00:00"]\n\n1. e4 { [%clk 0:10:00] } e5 { [%clk 0:09:58] } 2. Nf3 Nc6 ${r}\n`
  const asked: string[] = []
  await context.route('https://lichess.org/api/games/user/**', (r) => { asked.push(r.request().url()); return r.fulfill({ headers: cors, contentType: 'application/x-chess-pgn', body: pgn('https://lichess.org/abcd1234', 'TestPlayer', 'Other', '1-0') + '\n' + pgn('https://lichess.org/abcd5678', 'Other', 'testplayer', '1-0') }) })
  await context.route('https://api.chess.com/pub/player/**', (r) => { const u = r.request().url(); asked.push(u); return r.fulfill({ headers: cors, json: u.endsWith('archives') ? { archives: ['https://api.chess.com/pub/player/testplayer/games/2026/11', 'https://api.chess.com/pub/player/testplayer/games/2026/12'] } : { games: u.endsWith('12') ? [{ rules: 'chess', pgn: pgn('Chess.com', 'Third', 'TestPlayer', '1/2-1/2').replace('[Result', '[Link "https://www.chess.com/game/live/1"]\n[Result') }, { rules: 'chess960', pgn: 'x' }] : [] } }) })
  await page.goto('/games'); await page.getByLabel('Account name').fill('TestPlayer')
  await page.getByRole('button', { name: 'Get from Lichess' }).click(); await expect(page.getByText('2 games added.')).toBeVisible(); await expect(page.getByText('Won', { exact: true })).toHaveCount(1); await expect(page.getByText('Lost', { exact: true })).toHaveCount(1); expect(asked[0]).toContain('max=20')
  await page.getByRole('button', { name: 'Get from Chess.com' }).click(); await expect(page.getByText('1 game added.')).toBeVisible(); await expect(page.getByText('Draw', { exact: true })).toHaveCount(1); expect(asked.slice(1).map((u) => u.split('/').pop())).toEqual(['archives', '12', '11'])
  await page.reload(); await page.getByText('Add games', { exact: true }).first().click(); await page.getByLabel('Account name').fill('TestPlayer'); await page.getByRole('button', { name: 'Get from Lichess' }).click(); await expect(page.getByText(/0 games added, 2 skipped/)).toBeVisible()
})
test('endgame trainer uses the tablebase result', async ({ page, context }) => {
  const f: string[] = []
  await context.route('https://tablebase.lichess.ovh/**', (r) => { f.push(r.request().url()); return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { category: 'draw', dtz: 0, dtm: null, moves: [] } }) })
  await page.goto('/endgames?topic=mates&pos=mate-q'); await typeMove(page, 'Qd2'); await expect(page.getByText('Qd2 lets the win slip.')).toBeVisible({ timeout: 25_000 }); await expect(page.getByText('Checked with the endgame tablebase.')).toBeVisible(); expect(f).toHaveLength(1)
})

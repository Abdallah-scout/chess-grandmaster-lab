import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { fenOf, onboard, typeMove, watch } from './helpers'

// Puzzles by the position the board shows after the opponent's first move; the value is the whole line in UCI.
const puzzles = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')) as [string, string, string][]
const lines = new Map<string, string[]>()
for (const [, fen, moves] of puzzles) {
  const list = moves.split(' ')
  const c = new Chess(fen); c.move({ from: list[0].slice(0, 2), to: list[0].slice(2, 4), promotion: list[0][4] })
  const key = c.fen().split(' ').slice(0, 4).join(' ')
  if (!lines.has(key)) lines.set(key, list)
}
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
const toSan = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
/** Plays the whole line of the puzzle on the board: the solver moves, the opponent answers on its own. */
async function solve(page: Page) {
  await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled() // after the short look at the position
  const start = (await fenOf(page)) ?? '', line = lines.get(key(start))
  expect(line, 'the puzzle is in the set').toBeTruthy()
  let fen = start
  for (let k = 1; k < line!.length; k += 2) {
    await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled()
    const c = new Chess(fen); c.move({ from: line![k].slice(0, 2), to: line![k].slice(2, 4), promotion: line![k][4] })
    await typeMove(page, toSan(fen, line![k]))
    if (k + 1 < line!.length) { c.move({ from: line![k + 1].slice(0, 2), to: line![k + 1].slice(2, 4), promotion: line![k + 1][4] }); await expect(page.getByTestId('board').first()).toHaveAttribute('data-fen', c.fen()) }
    fen = c.fen()
  }
}
/** A legal move that does not solve the puzzle and is not mate (a mate would count as a solution). */
const wrongSan = (fen: string) => { const right = lines.get(key(fen))?.[1]; return new Chess(fen).moves({ verbose: true }).map((m) => m.san).find((s) => !s.endsWith('#') && (!right || toSan(fen, right) !== s))! }

test('a three-strikes run: solve two, miss three, the end screen, the picture, and the best kept after a reload', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await page.goto('/tactics?mode=rush')
  await expect(page.getByRole('heading', { name: 'Puzzle Rush' })).toBeVisible()
  await page.getByRole('radio', { name: '3 strikes, no clock' }).click()
  await expect(page.getByText('The clock starts when you press Start, not before.')).toBeVisible()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.locator('.rush-run')).toBeVisible({ timeout: 15_000 })
  // the countdown can be skipped; here it runs out by itself, which is the normal path
  for (let i = 1; i <= 2; i++) {
    await solve(page)
    await expect(page.locator('.rush-score')).toHaveText(String(i))
  }
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled()
    await typeMove(page, wrongSan((await fenOf(page)) ?? ''))
    await expect(page.getByText(`${i} of 3 misses`)).toBeVisible()
    await expect(page.getByText('Solution', { exact: true })).toBeVisible({ timeout: 600 }) // the same board shows the right move
    if (i < 3) await page.waitForTimeout(1000) // the rewards check has run by now, and its card must wait
    if (i < 3) await expect(page.locator('.unlock, .levelup')).toHaveCount(0)
  }
  const end = page.locator('.rush-end')
  await expect(end).toBeVisible()
  await expect(page.locator('.unlock')).toContainText('First step')
  await expect(end.getByText('Three misses ended the run.')).toBeVisible()
  await expect(end.locator('.rush-score')).toHaveText('2')
  await expect(end.getByText('40%')).toBeVisible()
  await expect(end.getByRole('button', { name: 'Replay misses' })).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), end.getByRole('button', { name: 'Save as picture' }).click()])
  expect(download.suggestedFilename()).toMatch(/^puzzle-rush-strikes-2\.png$/)
  await page.reload()
  await page.goto('/tactics?mode=rush')
  await page.getByRole('radio', { name: '3 strikes, no clock' }).click()
  await expect(page.getByText('Your best for this length: 2.')).toBeVisible()
  expect(errs).toEqual([])
})

test('an old timed link lands on Puzzle Rush, and a timed run ends when the clock runs out', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await page.clock.install()
  await page.goto('/tactics?mode=timed')
  await expect(page.getByRole('radio', { name: 'Puzzle Rush' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: '3 minutes' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.clock.runFor(2_500) // the countdown
  await expect(page.locator('.rush-run')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('3:00')
  await page.clock.runFor(181_000)
  await expect(page.locator('.rush-end')).toBeVisible()
  await expect(page.getByText('Time is up.')).toBeVisible()
  expect(errs).toEqual([])
})

test('End run right after the last miss does not end the next run', async ({ page }) => {
  await onboard(page)
  await page.goto('/tactics?mode=rush')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled()
    await typeMove(page, wrongSan((await fenOf(page)) ?? ''))
    await expect(page.getByText(`${i} of 3 misses`)).toBeVisible()
    if (i < 3) await page.waitForTimeout(900)
  }
  await page.evaluate(async () => { // faster than the 700 ms that the last board stays
    const hit = async (t: string) => { for (let i = 0; i < 20; i++) { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent === t) as HTMLButtonElement | undefined; if (b) return b.click(); await new Promise((r) => setTimeout(r, 10)) } }
    await hit('End run'); await hit('Start'); await hit('Skip')
  })
  await page.waitForTimeout(1200)
  await expect(page.locator('.rush-run')).toBeVisible()
  await expect(page.getByText('0 of 3 misses')).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('a refused share falls back to a download', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: () => true }); Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new DOMException('no gesture', 'NotAllowedError')) }) })
    await onboard(page)
    await page.goto('/tactics?mode=rush')
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    for (let i = 1; i <= 3; i++) { await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled(); await typeMove(page, wrongSan((await fenOf(page)) ?? '')); await page.waitForTimeout(900) }
    await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as picture' }).click()])
  })
})

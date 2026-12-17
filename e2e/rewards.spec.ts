import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { fenOf, onboard, typeMove } from './helpers'

type Raw = [string, string, string, number, string, string]
const puzzles = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')) as Raw[]
const uci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
const key = (f: string) => f.split(' ').slice(0, 4).join(' ')
const byStart = new Map(puzzles.map((p) => { const c = new Chess(p[1]); c.move(uci(p[2].split(' ')[0])); return [key(c.fen()), p] }))
async function current(page: Page) { let p: Raw | undefined; await expect.poll(async () => { p = byStart.get(key((await fenOf(page)) ?? '')); return !!p }).toBe(true); return p! }
async function solve(page: Page, p: Raw) {
  const ms = p[2].split(' '), c = new Chess(p[1]); c.move(uci(ms[0]))
  for (let i = 1; i < ms.length; i += 2) { await typeMove(page, c.move(uci(ms[i])).san); if (ms[i + 1]) { c.move(uci(ms[i + 1])); await expect.poll(async () => key((await fenOf(page))!)).toBe(key(c.fen())) } }
}
/** Writes rows straight to the local database, as scripts/screenshots.mjs does. The page must already have created it. */
const seed = (page: Page, table: string, rows: object[]) => page.evaluate(([t, list]) => new Promise<void>((ok, bad) => {
  const r = indexedDB.open('grandmaster-lab'); r.onerror = () => bad(r.error)
  r.onsuccess = () => { const tx = r.result.transaction([t], 'readwrite'); for (const row of list) tx.objectStore(t).add(row); tx.oncomplete = () => { r.result.close(); ok() }; tx.onerror = () => bad(tx.error) }
}), [table, rows] as const)
const puzzleRows = (n: number) => Array.from({ length: n }, (_, i) => ({ ts: Date.now() - 1000 * (n - i), kind: 'puzzle', skill: 'tactics', themes: [], score: 1, ms: 0, ref: `seed${i}` }))

test.beforeEach(async ({ page }) => { await onboard(page) })

test('a solved puzzle raises the XP, unlocks the first achievement, and the medal stays after a reload', async ({ page }) => {
  await page.goto('/tactics'); await solve(page, await current(page))
  await expect(page.getByText('+10 XP').first()).toBeVisible()
  for (const bg of await page.locator('.xp-float').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor))) expect(bg).toBe('rgba(0, 0, 0, 0)') // only words, no box over the menu
  await expect(page.getByRole('progressbar', { name: 'Training level' })).toHaveAttribute('aria-valuetext', '10 of 1500 XP')
  const card = page.getByRole('status').filter({ hasText: 'Achievement unlocked' })
  await expect(card).toContainText('First step')
  await page.goto('/achievements')
  await expect(page.getByRole('listitem').filter({ hasText: 'First step' })).toContainText('Earned')
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: 'First step' })).toContainText('Earned')
  await expect(page.getByRole('listitem').filter({ hasText: 'Ten games' })).toContainText('Not earned yet')
})

test('an existing user gets one quiet summary on the first start after the update, and no celebration', async ({ page }) => {
  await seed(page, 'attempts', puzzleRows(150))
  await page.evaluate(() => { localStorage.removeItem('gml-rewards'); localStorage.removeItem('gml-level-max') })
  await page.reload()
  await expect(page.getByRole('status').getByText(/achievements from your earlier training/)).toBeVisible()
  await expect(page.getByText('Achievement unlocked')).toHaveCount(0)
  await expect(page.getByText('Training level 2. Keep going.')).toHaveCount(0)
  await expect(page.getByRole('progressbar', { name: 'Training level' }).first()).toHaveAttribute('aria-valuetext', /^\d+ of 1500 XP$/)
})

test('a new level opens the gold moment, which closes with Escape', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('gml-level-max', '1'))
  await seed(page, 'attempts', puzzleRows(150))
  await page.reload()
  const moment = page.getByRole('status').filter({ hasText: 'Keep going.' })
  await expect(moment).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(moment).toHaveCount(0)
})

test.describe('with effects off', () => {
  test.use({ reducedMotion: 'reduce' })
  test('the new level is a plain toast, not a moment', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('gml-level-max', '1'))
    await seed(page, 'attempts', puzzleRows(150))
    await page.reload()
    await expect(page.locator('.toasts').getByText('Level 2 reached.')).toBeVisible()
    await expect(page.getByText('Keep going.')).toHaveCount(0)
  })
})

test('adding a review to a saved game unlocks its achievement at once', async ({ page }) => {
  await seed(page, 'games', [{ ts: Date.now(), pgn: '[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0', white: 'You', black: 'Guest', result: '1-0', date: '2026-12-17', source: 'manual', userColor: 'w', plies: 7 }])
  await page.goto('/games'); await page.getByRole('link', { name: /Guest/ }).first().click()
  await page.getByRole('button', { name: 'Go straight to the engine' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Achievement unlocked' })).toContainText(/First/, { timeout: 45_000 })
  await page.goto('/achievements')
  await expect(page.getByRole('listitem').filter({ hasText: 'First review' })).toContainText('Earned')
})

test('deleting the training history does not celebrate the kept games again', async ({ page }) => {
  await seed(page, 'games', [{ ts: Date.now(), pgn: '1. e4 e5 1-0', white: 'You', black: 'Bot', result: '1-0', date: '2026-12-17', source: 'arena', userColor: 'w', plies: 2 }])
  await page.goto('/achievements')
  const win = page.getByRole('listitem').filter({ hasText: 'First win' })
  await expect(win).toContainText('Earned')
  await page.goto('/settings')
  await page.evaluate(() => { const w = window as unknown as { cards: number }; w.cards = 0; new MutationObserver(() => { if (document.querySelector('.unlock')) w.cards++ }).observe(document.body, { childList: true, subtree: true }) })
  await page.getByLabel('Training history, study time and achievements').check()
  await page.getByRole('button', { name: 'Delete selected' }).click()
  await page.getByRole('button', { name: 'Delete 1 selected' }).click()
  await page.waitForTimeout(2000) // the check runs 700 ms after the last change
  expect(await page.evaluate(() => (window as unknown as { cards: number }).cards)).toBe(0)
  await page.goto('/achievements')
  await expect(win).toContainText('Earned')
})

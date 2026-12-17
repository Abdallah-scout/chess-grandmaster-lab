import { expect, test } from '@playwright/test'
import { fenOf, onboard, typeMove, watch } from './helpers'

const fx = (page: import('@playwright/test').Page) => page.locator('html')
const effects = (page: import('@playwright/test').Page) => page.getByRole('radiogroup', { name: 'Effects' })

test('effects are subtle by default', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await expect(fx(page)).toHaveAttribute('data-fx', 'subtle')
  expect(errs).toEqual([])
})

test('effects off stays off after reload and stops every animation', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await page.goto('/settings')
  await effects(page).getByRole('radio', { name: 'Off' }).click()
  await expect(fx(page)).toHaveAttribute('data-fx', 'off')
  await page.reload()
  await expect(fx(page)).toHaveAttribute('data-fx', 'off')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tactics' }).click()
  await expect(page.locator('main h1').first()).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }).click()
  await effects(page).getByRole('radio', { name: 'Off' }).click()
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
  expect(errs).toEqual([])
})

test.describe('device asks for reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('effects are off even when Full is chosen', async ({ page }) => {
    await onboard(page)
    await page.goto('/settings')
    await effects(page).getByRole('radio', { name: 'Full' }).click()
    await expect(fx(page)).toHaveAttribute('data-fx', 'off')
    await expect(page.getByText('Your device asks for less motion, so effects are off.')).toBeVisible()
  })
})

test('two toasts stack and both go away', async ({ page }) => {
  await onboard(page)
  await page.goto('/analysis')
  const toasts = page.getByRole('status').locator('.toast')
  await page.getByRole('button', { name: 'Save game' }).click()
  await expect(toasts).toHaveCount(1)
  await typeMove(page, 'e4')
  await page.getByRole('button', { name: 'Save game' }).click()
  await expect(toasts).toHaveCount(2)
  await expect(toasts).toHaveCount(0, { timeout: 9000 })
})

// Board effects (Phase 3). The position after 1.e4 d5 lets white capture on d5.
const CAPTURE = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
const board = (page: import('@playwright/test').Page) => page.getByTestId('board').first()
const drag = async (page: import('@playwright/test').Page, a: string, b: string) => {
  const x = (await page.locator(`[data-square="${a}"]`).first().boundingBox())!, y = (await page.locator(`[data-square="${b}"]`).first().boundingBox())!
  await page.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await page.mouse.down()
  await page.mouse.move(y.x + y.width / 2, y.y + y.height / 2, { steps: 6 }); await page.mouse.up()
}

test('a capture starts particles and they end', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await page.goto(`/analysis?fen=${encodeURIComponent(CAPTURE)}`)
  await drag(page, 'e4', 'd5')
  await expect(board(page)).toHaveAttribute('data-fx-live', '1')
  await expect(board(page)).not.toHaveAttribute('data-fx-live', { timeout: 10_000 })
  expect(errs).toEqual([])
})

test('effects off: no canvas is ever made, and nothing animates during a capture or mate', async ({ page }) => {
  await onboard(page)
  await page.goto('/settings'); await effects(page).getByRole('radio', { name: 'Off' }).click()
  await page.goto(`/analysis?fen=${encodeURIComponent(CAPTURE)}`)
  await drag(page, 'e4', 'd5'); await expect.poll(() => fenOf(page)).toContain('3P4')
  await page.waitForTimeout(300)
  expect(await page.locator('canvas.fx-canvas').count()).toBe(0)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await page.goto(`/analysis?fen=${encodeURIComponent(MATE_IN_ONE)}`)
  await drag(page, 'd1', 'd8'); await expect.poll(() => fenOf(page)).toContain('3R2')
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  expect(await page.locator('canvas.fx-canvas').count()).toBe(0)
})

test('an illegal drop sends the piece back to its square', async ({ page }) => {
  await onboard(page)
  await page.goto('/analysis')
  const start = await fenOf(page), home = await page.locator('[data-at="e2"]').boundingBox()
  await drag(page, 'e2', 'e5')
  await page.waitForTimeout(500)
  expect(await fenOf(page)).toBe(start)
  const back = await page.locator('[data-at="e2"]').boundingBox()
  expect(Math.abs(back!.x - home!.x) + Math.abs(back!.y - home!.y)).toBeLessThan(2)
})

test('a review shows the badge of the move on the board, with its name', async ({ page }) => {
  test.setTimeout(120_000)
  await onboard(page)
  await page.goto('/games')
  await page.getByLabel('PGN or FEN').fill('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0')
  await page.getByRole('button', { name: 'Add games' }).click()
  await page.getByRole('link', { name: /A.*B|Imported/ }).first().click()
  await page.getByRole('button', { name: 'Go straight to the engine' }).click()
  await expect(page.getByText('The engine is reading your game')).toHaveCount(0, { timeout: 90_000 })
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Forward' }).click()
  await expect(page.locator('.badge-blunder')).toHaveAttribute('title', 'Blunder')
  await expect(page.getByText('Nf6: Blunder')).toBeVisible()
})

test('blindfold: a hidden board shows no piece, no particle and no badge, also at Full', async ({ page }) => {
  await page.goto('/settings'); await page.getByRole('radio', { name: 'Full', exact: true }).click()
  await page.goto('/visualization'); await expect(page.locator('.piece').first()).toBeVisible()
  await page.getByRole('checkbox', { name: /Hide the pieces/ }).check()
  await expect(page.locator('.piece')).toHaveCount(0)
  await expect(page.locator('.boardrow canvas, .boardrow .badge')).toHaveCount(0)
})

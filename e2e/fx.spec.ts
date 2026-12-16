import { expect, test } from '@playwright/test'
import { onboard, typeMove, watch } from './helpers'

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

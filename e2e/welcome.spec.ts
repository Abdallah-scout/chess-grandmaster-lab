import { expect, test } from '@playwright/test'
import { watch } from './helpers'

// No skipWelcome here: this spec is about the first visit itself.
test('the welcome shows once: Escape skips it, and a reload does not bring it back', async ({ page }) => {
  const errs = watch(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toHaveCount(0)
  expect(errs).toEqual([])
})

test('Enter skips the welcome, and the Start button leads to the questions', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await page.evaluate(() => localStorage.removeItem('gml-welcome'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toBeVisible()
  // the whole sequence ends with a Start button (effects are on, so the steps take a few seconds)
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toHaveCount(0)
})

test('the pieces slide in, and the page behind cannot be reached', async ({ page }) => {
  await page.goto('/')
  const rook = page.locator('.welcome-board [data-at=a1]'), seen = () => rook.evaluate((e) => Number(getComputedStyle(e).opacity))
  await expect(rook).toHaveCount(1)
  await expect.poll(seen).toBe(1)
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('.welcome'))).toBe(true) }
})

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('the welcome is one still screen with Start', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible({ timeout: 2000 })
    expect(await page.locator('.welcome-board .piece').evaluateAll((l) => l.filter((e) => getComputedStyle(e).opacity !== '1').length)).toBe(0)
  })
})

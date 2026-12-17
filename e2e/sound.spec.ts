import { expect, test, type Page } from '@playwright/test'
import { onboard, skipWelcome, typeMove, watch } from './helpers'

/** Counts audio contexts and the sources they start, before the app loads. */
const spy = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { heard: { made: number; started: number } }; w.heard = { made: 0, started: 0 }
  const Real = window.AudioContext
  window.AudioContext = class extends Real { constructor() { super(); w.heard.made++ } }
  const start = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (t?: number) { w.heard.started++; return start.call(this, t) }
})
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: { made: number; started: number } }).heard)

test('sound waits for the first click, then moves are heard', async ({ page }) => {
  const errs = watch(page); await spy(page)
  await skipWelcome(page); await page.goto('/'); await expect(page.locator('h1').first()).toBeVisible()
  expect(await heard(page)).toEqual({ made: 0, started: 0 })
  await onboard(page); await page.goto('/analysis')
  await typeMove(page, 'e4')
  await expect.poll(async () => (await heard(page)).started).toBeGreaterThan(2)
  expect((await heard(page)).made).toBe(1); expect(errs).toEqual([])
})

test('with sound off no audio is ever started', async ({ page }) => {
  const errs = watch(page); await spy(page)
  await onboard(page); await page.goto('/settings')
  await page.getByLabel('Play sounds').uncheck()
  await expect(page.getByLabel('Volume')).toHaveCount(0)
  await page.goto('/analysis'); await typeMove(page, 'e4'); await typeMove(page, 'e5')
  await page.getByRole('button', { name: 'Save game' }).click()
  expect(await heard(page)).toEqual({ made: 0, started: 0 }); expect(errs).toEqual([])
})

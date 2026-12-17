import { expect, test } from '@playwright/test'
import { PAGES, watch } from '../e2e/helpers'

const FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1'
test('published version: every page, engine, pictures, install help, offline', async ({ page, context }, info) => {
  const errs = watch(page), outside: string[] = []
  page.on('request', (r) => { const u = new URL(r.url()); if (u.port === '4180' && !u.pathname.startsWith('/chess-grandmaster-lab/')) outside.push(u.pathname) })
  await page.goto('')
  await expect(page.getByRole('heading', { name: 'Welcome to Grandmaster Lab' })).toBeVisible(); await page.getByRole('button', { name: 'Skip', exact: true }).click()
  await page.getByLabel('Current rating (optional)').fill('1000')
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await page.getByRole('link', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { name: 'Today’s plan' })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  for (const p of PAGES) { await page.goto(p.slice(1)); await expect(page.locator('h1').first()).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p).toBe(true) }

  await page.goto('settings')
  await expect(page.getByRole('heading', { name: 'Install the app' })).toBeVisible()
  await expect(page.getByText('language model')).toHaveCount(0)
  expect((await page.request.get('licenses.txt')).status()).toBe(200)

  // Offline, with the engine started fresh.
  await context.setOffline(true)
  await page.goto(`analysis?fen=${encodeURIComponent(FEN)}`)
  await expect(page.getByText(/depth 1\d/i).first()).toBeVisible()
  expect(await page.locator('img.piece').evaluateAll((a) => a.length > 20 && a.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true)
  if (process.env.SHOTS) await page.screenshot({ path: `docs/images/analysis-${info.project.name}.png` })
  await page.goto('tactics'); await expect(page.locator('img.piece').first()).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `docs/images/tactics-${info.project.name}.png` })
  await context.setOffline(false)
  expect(outside).toEqual([]); expect(errs).toEqual([])
})

test('a direct link works on the first visit', async ({ page }) => {
  await page.goto('licenses.txt'); await page.goto('play')
  await expect(page.locator('h1').first()).toBeVisible()
})

test.describe('Tunisian phone', () => {
  test.use({ locale: 'ar-TN' })
  test('language, Arabic letters and offline start', async ({ page, context }) => {
    const errs = watch(page), outside: string[] = []
    page.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && !u.pathname.startsWith('/chess-grandmaster-lab/')) outside.push(r.url()) })
    const arabic = async () => {
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl'); await expect(page.locator('html')).toHaveAttribute('lang', 'ar-TN')
      await expect(page.locator('h1').first()).toContainText(/[\u0600-\u06ff]{3}/)
      await expect.poll(() => page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => f.family.includes('Plex Sans Arabic') && f.status === 'loaded') })).toBe(true)
    }
    await page.goto(''); await arabic()
    await page.evaluate(() => navigator.serviceWorker.ready); await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await context.setOffline(true); await page.reload(); await arabic(); await context.setOffline(false)
    expect(outside).toEqual([]); expect(errs).toEqual([])
  })
})

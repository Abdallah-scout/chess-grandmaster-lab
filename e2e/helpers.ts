import { expect, type Page } from '@playwright/test'

/** The first-visit welcome is shown once per browser; tests start with it already seen. Only the welcome spec sees it. */
export async function skipWelcome(page: Page) {
  await page.addInitScript(() => localStorage.setItem('gml-welcome', '1'))
}
/** Fills the first-run form with the given rating and skips the assessment. */
export async function onboard(page: Page, rating = '1500') {
  await skipWelcome(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome to your training book' })).toBeVisible()
  await page.getByLabel('Current rating (optional)').fill(rating)
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await page.getByRole('link', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { name: 'Today’s plan' })).toBeVisible()
}
export const PAGES = ['/', '/review', '/program', '/play', '/analysis', '/games', '/coach', '/tactics', '/calculation', '/visualization', '/openings', '/openings?id=italian', '/openings?tab=advice', '/strategy', '/strategy?topic=outposts', '/achievements', '/endgames', '/endgames?topic=mates', '/progress', '/notes', '/assessment', '/settings', '/install']
export const fenOf = (page: Page) => page.getByTestId('board').first().getAttribute('data-fen')
export async function typeMove(page: Page, san: string) { const i = page.getByLabel('Type a move in algebraic notation'); await i.fill(san); await i.press('Enter') }
/** Console errors and failed requests of the app itself. */
export function watch(page: Page) {
  const errs: string[] = []
  page.on('pageerror', (e) => errs.push(`page: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`) })
  return errs
}

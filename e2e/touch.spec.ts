import { expect, test } from '@playwright/test'
import { fenOf, onboard } from './helpers'

test('tapping moves pieces and the menu opens', async ({ page }, info) => {
  await onboard(page); await page.goto('/analysis')
  await page.locator('[data-square="e2"]').first().tap(); await page.locator('[data-square="e4"]').first().tap(); await expect.poll(() => fenOf(page)).toContain('4P3')
  if (info.project.name === 'mobile') { await page.getByRole('button', { name: 'More' }).tap(); await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Endgames' }).tap(); await expect(page.getByRole('heading', { name: 'Endgames' })).toBeVisible() }
})

test('a tapped capture starts the board effects', async ({ page }) => {
  await onboard(page); await page.goto(`/analysis?fen=${encodeURIComponent('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')}`)
  await page.locator('[data-square="e4"]').first().tap(); await page.locator('[data-square="d5"]').first().tap()
  await expect.poll(() => fenOf(page)).toContain('3P4')
  await expect(page.getByTestId('board').first()).toHaveAttribute('data-fx-live', '1')
})

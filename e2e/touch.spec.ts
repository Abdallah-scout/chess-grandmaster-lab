import { expect, test } from '@playwright/test'
import { fenOf, onboard } from './helpers'

test('tapping moves pieces and the menu opens', async ({ page }, info) => {
  await onboard(page); await page.goto('/analysis')
  await page.locator('[data-square="e2"]').first().tap(); await page.locator('[data-square="e4"]').first().tap(); await expect.poll(() => fenOf(page)).toContain('4P3')
  if (info.project.name === 'mobile') { await page.getByRole('button', { name: 'More' }).tap(); await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Endgames' }).tap(); await expect(page.getByRole('heading', { name: 'Endgames' })).toBeVisible() }
})

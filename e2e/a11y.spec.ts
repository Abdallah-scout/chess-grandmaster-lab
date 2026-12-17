import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { PAGES, fenOf, onboard, typeMove } from './helpers'

/** Serious and critical findings of axe, short enough to read in the test output. */
async function scan(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).analyze()
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${name}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 2).map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`)
}

for (const [lang, width] of [['en', 1366], ['ar', 390]] as const) {
  test(`no serious accessibility problem on any page, ${lang} at ${width} px`, async ({ page }) => {
    test.setTimeout(240_000)
    await onboard(page)
    await page.setViewportSize({ width, height: 844 })
    await page.evaluate((l) => localStorage.setItem('gml-lang', l), lang)
    const found: string[] = []
    for (const p of PAGES) {
      await page.goto(p)
      await expect(page.locator('main h1').first()).toBeVisible()
      await page.waitForTimeout(600) // entrances are over
      found.push(...await scan(page, p))
    }
    expect(found).toEqual([])
  })
}

test('no serious accessibility problem on the welcome, in a Rush run, after it, and after a game', async ({ page }) => {
  test.setTimeout(150_000)
  const found: string[] = []
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await page.waitForTimeout(400)
  found.push(...await scan(page, 'welcome'))
  await onboard(page)
  await page.goto('/tactics?mode=rush')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.locator('.rush-run')).toBeVisible()
  await page.waitForTimeout(700)
  found.push(...await scan(page, 'rush run'))
  for (let i = 1; i <= 3; i++) {
    const box = page.getByLabel('Type a move in algebraic notation')
    await expect(box).toBeEnabled()
    const c = new Chess((await fenOf(page))!), answer = c.moves().filter((m) => !m.includes('#'))
    await typeMove(page, answer[answer.length - 1])
    await page.waitForTimeout(1200)
    if (await page.locator('.rush-end').count()) break
  }
  await page.goto('/play')
  await page.getByRole('button', { name: 'Start game' }).click()
  for (let i = 0; i < 3; i++) {
    await typeMove(page, new Chess((await fenOf(page))!).moves()[0])
    await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled({ timeout: 30_000 })
  }
  await page.getByRole('button', { name: 'Resign' }).click()
  await expect(page.getByText('Your accuracy', { exact: true })).toBeVisible({ timeout: 90_000 })
  await page.waitForTimeout(4500)
  found.push(...await scan(page, 'after a game'))
  expect(found).toEqual([])
})

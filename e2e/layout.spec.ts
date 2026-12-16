import { expect, test } from '@playwright/test'
import { PAGES, onboard, watch } from './helpers'

test('every page opens without errors, sideways scrolling or unnamed controls', async ({ page }, info) => {
  test.setTimeout(180_000)
  const errs = watch(page)
  await onboard(page)
  const problems: string[] = []
  for (const p of PAGES) {
    await page.goto(p)
    await expect(page.locator('main h1').first()).toBeVisible()
    await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      const name = (e: Element) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || (e as HTMLInputElement).labels?.[0]?.textContent || '').trim()
      const shown = (e: Element) => e.getClientRects().length > 0
      return {
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        unnamed: [...document.querySelectorAll('button, a[href], input:not([hidden]), select, textarea')].filter((e) => shown(e) && !name(e)).map((e) => e.outerHTML.slice(0, 120)),
        h1: document.querySelectorAll('main h1').length,
      }
    })
    if (r.over > 1) problems.push(`${p}: ${r.over}px too wide`)
    if (r.unnamed.length) problems.push(`${p}: no name on ${r.unnamed.join(' | ')}`)
    if (r.h1 !== 1) problems.push(`${p}: ${r.h1} main headings`)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${p.replace(/\W+/g, '_') || 'home'}.png`, fullPage: false })
  }
  expect(problems).toEqual([])
  expect(errs).toEqual([])
})

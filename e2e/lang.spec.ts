import { writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { PAGES, skipWelcome, watch } from './helpers'

/** Visible text that still looks English. Names, openings from PGN files and notation are left out. */
const english = (page: Page) => page.evaluate(() => {
  const out: string[] = [], w = document.createTreeWalker(document.querySelector('#root')!, NodeFilter.SHOW_TEXT)
  while (w.nextNode()) { const n = w.currentNode as Text, s = n.data.replace(/[\u2066\u2069]/g, '').trim(); if (n.parentElement?.closest('select, .pv, .moves, code')) continue; if (/\b(the|your|you|with|is|are|of|and|to|for|this|from|not|move|moves|game|games|puzzle|days?)\b/i.test(s)) out.push(s.slice(0, 120)) }
  for (const e of document.querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) { const s = e.getAttribute(a)?.replace(/[\u2066\u2069]/g, ''); if (s && /\b(the|your|with|move|of|board|next|previous|and)\b/i.test(s)) out.push(`${a}: ${s.slice(0, 100)}`) }
  return [...new Set(out)]
})
for (const [locale, lang, dir] of [['fr-FR', 'fr', 'ltr'], ['ar-EG', 'ar', 'rtl'], ['ar-TN', 'aeb', 'rtl']] as const) test.describe(lang, () => {
  test.use({ locale })
  test(`every page in ${lang}`, async ({ page }, info) => {
    test.setTimeout(150_000)
    const errs = watch(page), left: string[] = []
    await skipWelcome(page); await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'aeb' ? 'ar-TN' : lang); await expect(page.locator('html')).toHaveAttribute('dir', dir)
    await page.locator('input[type=number]').first().fill('1200'); await page.locator('main button.main').first().click()
    await page.locator('main a[href="/"]').first().click()
    await expect(page.locator('.plan > li').first()).toBeVisible()
    for (const p of [...PAGES, '/assessment']) {
      await page.goto(p); await expect(page.locator('h1').first()).toBeVisible(); await page.waitForTimeout(350)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p).toBe(true)
      left.push(...(await english(page)).map((s) => `${p}  ${s}`))
      if (process.env.SHOTS && ['/', '/analysis', '/settings', '/coach'].includes(p)) await page.screenshot({ path: `${process.env.SHOTS}/${lang}-${info.project.name}${p.replaceAll('/', '_')}.png` })
    }
    // A move on the board, then the coach's full explanation.
    await page.goto(`/coach?fen=${encodeURIComponent('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')}`)
    await page.getByRole('radiogroup').first().getByRole('radio').nth(1).click(); await page.locator('.right').getByRole('radio').last().click()
    await expect(page.locator('.coach-sec').nth(5)).toBeVisible(); const told = await english(page); left.push(...told.map((s) => `coach  ${s}`))
    await page.goto('/analysis'); await page.locator('.moveinput input').fill('e4'); await page.locator('.moveinput input').press('Enter')
    await expect(page.getByTestId('board').first()).toHaveAttribute('data-fen', /4P3/)
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/left-${lang}-${info.project.name}.txt`, [...new Set(left)].join('\n'))
    expect(errs).toEqual([]); expect([...new Set(left)]).toEqual([])
  })
})
test('the language can be changed and is remembered', async ({ page }) => {
  await skipWelcome(page); await page.goto('/'); await page.locator('.lang select:visible').first().selectOption('fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr'); await page.reload(); await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
})

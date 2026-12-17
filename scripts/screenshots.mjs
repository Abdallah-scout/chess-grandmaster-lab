// Pictures of every page, at two sizes and in two languages: node scripts/screenshots.mjs docs/before [address]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [dir = 'docs/before', base = 'http://127.0.0.1:4173'] = process.argv.slice(2)
const PAGES = ['/', '/review', '/program', '/play', '/analysis', '/games', '/games/1', '/coach', '/tactics', '/calculation', '/visualization', '/openings', '/strategy', '/endgames', '/progress', '/achievements', '/notes', '/assessment', '/settings', '/install']
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const PGN = '[White "You"]\n[Black "Balanced, level 4"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
for (const lang of ['en', 'ar']) for (const [size, viewport] of Object.entries(SIZES)) {
  const page = await (await browser.newContext({ viewport, locale: lang === 'ar' ? 'ar' : 'en-US', hasTouch: size === 'phone', isMobile: size === 'phone' })).newPage()
  await page.goto(`${base}/assessment`); await page.locator('h1').first().waitFor()
  await page.screenshot({ path: `${dir}/first-visit-${size}-${lang}.jpg`, quality: 72 })
  // A filled-in profile and one finished game, written straight to the local database.
  await page.evaluate((pgn) => new Promise((ok, bad) => {
    const r = indexedDB.open('grandmaster-lab'); r.onerror = () => bad(r.error)
    r.onsuccess = () => {
      const t = r.result.transaction(['profile', 'games'], 'readwrite'), ts = Date.now()
      t.objectStore('profile').put({ id: 'me', name: '', rating: 1500, onboarded: true, minutes: 60, puzzle: { r: 1500, rd: 300 }, opponentLevel: 4, createdAt: ts })
      t.objectStore('games').put({ id: 1, ts, pgn, white: 'You', black: 'Balanced, level 4', result: '1-0', date: '2026-12-16', source: 'arena', userColor: 'w', plies: 13, vsLevel: 4, style: 'balanced' })
      t.oncomplete = () => { r.result.close(); ok() }; t.onerror = () => bad(t.error)
    }
  }), PGN)
  for (const p of PAGES) {
    await page.goto(base + p); await page.locator('h1').first().waitFor(); await page.waitForTimeout(900)
    await page.screenshot({ path: `${dir}/${p.slice(1).replaceAll('/', '-') || 'dashboard'}-${size}-${lang}.jpg`, quality: 72 })
  }
}
await browser.close()

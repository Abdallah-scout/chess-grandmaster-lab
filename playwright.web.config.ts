import { defineConfig } from '@playwright/test'

/** Checks the published version (`npm run build:web` first) as a phone and as a computer. Set SITE to test a live address instead. */
const local = 'http://127.0.0.1:4180/chess-grandmaster-lab/', site = process.env.SITE || local
export default defineConfig({
  testDir: 'e2e-web', timeout: site === local ? 60_000 : 240_000, expect: { timeout: 20_000 }, workers: 1, reporter: [['list']],
  use: { baseURL: site, channel: 'chrome' },
  webServer: site === local ? { command: 'node scripts/serve-web.mjs', url: local, reuseExistingServer: false } : undefined,
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'computer', use: { viewport: { width: 1366, height: 820 } } },
  ],
})

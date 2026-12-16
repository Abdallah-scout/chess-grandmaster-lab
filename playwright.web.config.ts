import { defineConfig } from '@playwright/test'

/** Checks the published version (`npm run build:web` first) as a phone and as a computer. */
export default defineConfig({
  testDir: 'e2e-web', timeout: 60_000, expect: { timeout: 20_000 }, workers: 1, reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4180/chess-grandmaster-lab/', channel: 'chrome' },
  webServer: { command: 'node scripts/serve-web.mjs', url: 'http://127.0.0.1:4180/chess-grandmaster-lab/', reuseExistingServer: false },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'computer', use: { viewport: { width: 1366, height: 820 } } },
  ],
})

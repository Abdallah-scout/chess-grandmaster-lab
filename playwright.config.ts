import { defineConfig } from '@playwright/test'

/**
 * Uses the Chrome that is already installed, so no browser download is needed. Tests run against the production build.
 * For Firefox: `npx playwright install firefox`, then set BROWSER=firefox (desktop only, it has no mobile mode).
 */
const firefox = process.env.BROWSER === 'firefox'

export default defineConfig({
  testDir: 'e2e', timeout: 60_000, expect: { timeout: 15_000 }, workers: 2, reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4179', trace: 'retain-on-failure',
    ...(firefox ? { browserName: 'firefox' as const } : { channel: 'chrome', permissions: ['clipboard-read', 'clipboard-write'] }) },
  webServer: { command: 'node server/index.mjs', url: 'http://127.0.0.1:4179', env: { PORT: '4179', OPEN: '0' }, reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 820 } }, testIgnore: /touch/ },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, hasTouch: true }, testMatch: /layout|touch/ },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, testMatch: /layout|touch|lang/ },
  ],
})

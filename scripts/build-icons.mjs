// Renders public/favicon.svg to public/icon-192.png and public/icon-512.png with installed Chrome.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(resolve(ROOT, 'public/favicon.svg'), 'utf8');

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const html = `<!doctype html><html><head><style>
html,body{margin:0;padding:0;background:#121413;width:${size}px;height:${size}px;overflow:hidden}
svg{display:block;width:${size}px;height:${size}px}
</style></head><body>${svg}</body></html>`;
    await page.setContent(html);
    await page.screenshot({
      path: resolve(ROOT, `public/icon-${size}.png`),
      clip: { x: 0, y: 0, width: size, height: size },
    });
    await page.close();
    console.log(`wrote public/icon-${size}.png`);
  }
} finally {
  await browser.close();
}

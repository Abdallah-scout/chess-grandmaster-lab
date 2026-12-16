// Renders public/favicon.svg to public/icon-192.png and public/icon-512.png with installed Chrome.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(resolve(ROOT, 'public/favicon.svg'), 'utf8');

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const html = `<!doctype html><html><head><style>
html,body{margin:0;padding:0;background:#120f0a;width:${size}px;height:${size}px;overflow:hidden}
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
  // Android crops the icon to a circle or a rounded square, so the rook is drawn smaller on a clear ground.
  const page = await browser.newPage({ viewport: { width: 432, height: 432 } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:260px;height:260px;margin:86px}</style>${svg.replace('<rect width="64" height="64" fill="#120f0a"/>', '')}`);
  const out = resolve(ROOT, 'mobile/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png');
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, omitBackground: true });
  // Banner for the Google Play page.
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.setContent(`<style>html,body{margin:0;height:500px;background:radial-gradient(circle at 25% 45%,#3a2d12,#120f0a 65%)}body{display:flex;align-items:center;gap:56px;padding:0 72px;box-sizing:border-box;font-family:Georgia,serif;color:#f3ecd9}svg{width:300px;height:360px;flex:none}h1{font-size:68px;line-height:1.05;margin:0 0 18px;font-weight:600}p{font-size:30px;margin:0;color:#dcb557}</style>${svg.replace('<rect width="64" height="64" fill="#120f0a"/>', '').replace('viewBox="0 0 64 64"', 'viewBox="14 12 36 43"')}<div><h1>Chess Grandmaster Lab</h1><p>Free chess training. Works offline.</p></div>`);
  mkdirSync(resolve(ROOT, 'docs/store'), { recursive: true });
  await page.screenshot({ path: resolve(ROOT, 'docs/store/feature.png') });
} finally {
  await browser.close();
}

// Side-by-side visual check of the home page against design-reference/index.html.
// Usage: node qa/visual-home.mjs   (needs `next start -p 3000` and `serve design-reference -l 5050`)
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const APP = process.env.APP_URL ?? 'http://localhost:3000';
const REF = process.env.REF_URL ?? 'http://localhost:5050';
const OUT = 'qa/screenshots/home';
fs.mkdirSync(OUT, { recursive: true });

const sizes = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
];
const pages = [
  { lang: 'en', app: `${APP}/en`, ref: `${REF}/index.html` },
  { lang: 'fr', app: `${APP}/fr`, ref: `${REF}/index-fr.html` },
];
const report = [];

const browser = await chromium.launch();
for (const s of sizes) {
  for (const p of pages) {
    const info = {};
    for (const side of ['ref', 'app']) {
      const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, isMobile: !!s.isMobile, hasTouch: !!s.hasTouch, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(p[side], { waitUntil: 'networkidle' });
      await page.waitForTimeout(4500);
      const docH = await page.evaluate(() => document.documentElement.scrollHeight);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      const steps = [];
      for (let y = 0; y < docH - s.height / 2; y += Math.round(s.height * 0.8)) steps.push(y);
      let i = 0;
      for (const y of steps) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await page.waitForTimeout(1400);
        await page.screenshot({ path: `${OUT}/${s.name}-${p.lang}-${String(i).padStart(2, '0')}-${side}.png` });
        i++;
      }
      info[side] = { docH, overflow, shots: steps.length, errors };
      await ctx.close();
    }
    report.push({ size: s.name, lang: p.lang, ...info });
  }
}
await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

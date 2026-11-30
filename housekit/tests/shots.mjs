// House Kit page pictures: every mode on desktop (1280x720) and phone (360x640), the numbers each shows, page errors.
//   flock /tmp/oathwild-browser.lock node housekit/tests/shots.mjs [--base http://localhost:8401] [--only one,street] [--tag x] [--phone-only]
// Writes test-results/housekit/<tag>-<mode>-<desktop|phone>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'hk'), only = arg('only', '') ? arg('only').split(',') : null;
const extra = arg('query', '');
const out = fileURLToPath(new URL('../../test-results/housekit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const sizes = process.argv.includes('--phone-only') ? [['phone', 360, 640]] : process.argv.includes('--desktop-only') ? [['desktop', 1280, 720]] : [['desktop', 1280, 720], ['phone', 360, 640]];
let bad = 0;
for (const [dev, w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: dev === 'phone', isMobile: dev === 'phone' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 200)); });
  for (const mode of ['one', 'gallery', 'street', 'village', 'bridge', 'pieces']) {
    if (only && !only.includes(mode)) continue;
    await page.goto(`${base}/housekit/?mode=${mode}${extra ? '&' + extra : ''}`);
    await page.waitForFunction(() => window.__hk?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(2500);
    const f = `${out}${tag}-${mode}-${dev}.png`;
    await page.screenshot({ path: f, timeout: 120000 });
    const s = await page.evaluate(() => window.__hk.stats());
    const scroll = await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, winW: innerWidth }));
    console.log(dev, mode, JSON.stringify(s), scroll.docW > scroll.winW ? `!! sideways scroll ${scroll.docW} > ${scroll.winW}` : '', f);
    if (scroll.docW > scroll.winW) bad++;
  }
  if (errors.length) { console.log(dev, 'errors:', [...new Set(errors)].join(' | ')); bad++; }
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);

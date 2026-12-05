// Water Kit (K9): frame time on the Biome Styles page's River view, desktop + phone-sized, so the stand-in water
// (before) and the kit's water (after) can be compared. Frames are not capped at 60 (--disable-frame-rate-limit), so a
// cheaper or dearer picture shows in the numbers. Takes the machine-wide browser lock through the patched Playwright.
//   node waterkit/tests/frames-biome-styles.mjs --tag before|after [--base http://localhost:8401] [--secs 6]
//   → waterkit/shots/frames/biome-styles-<tag>.json (+ one picture per run)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'after'), SECS = Number(arg('secs', 6));
const OUT = fileURLToPath(new URL('../shots/frames/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const RUNS = [['forest_brook', 'temperate_deciduous'], ['mountain_stream', 'hills'], ['swamp', 'swamp_wetland']];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = { tag, when: new Date().toISOString(), runs: {} }, errors = [];
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  const ctx = await browser.newContext(cfg), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  for (const [river, biome] of RUNS) {
    await page.goto(`${base}/biome-styles/?style=plain&biome=${biome}&river=${river}&view=river&creatures=0`);
    await page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 });
    await page.waitForTimeout(2500);
    const f = await page.evaluate(secs => new Promise(res => {
      const ms = []; let last = performance.now(); const end = last + secs * 1000;
      const loop = now => { ms.push(now - last); last = now; if (now < end) requestAnimationFrame(loop); else { ms.sort((a, b) => a - b); res({ frames: ms.length, median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2), worst: +ms.at(-1).toFixed(1), calls: window.__bs.last?.calls, triangles: window.__bs.last?.triangles }); } };
      requestAnimationFrame(loop);
    }), SECS);
    await page.screenshot({ path: `${OUT}biome-styles-${tag}-${dev}-${river}.png` });
    report.runs[`${dev}-${river}`] = f;
    console.log(tag, dev, river, JSON.stringify(f));
  }
  await ctx.close();
}
report.errors = errors;
writeFileSync(`${OUT}biome-styles-${tag}.json`, JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
process.exit(errors.length ? 1 : 0);

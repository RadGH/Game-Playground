// Herd + rider view, looked at over time: pictures of the rider (on the saddle / fixed seat), the gate and the herd,
// plus the live numbers (rider off the saddle, closest sheep, frames in the fence / a trunk, trips). LOOK at them.
//   node faunakit/tests/ride-look.mjs [outDir]   → <outDir>/ride-*.png (default faunakit/shots/)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [], report = {};
for (const [dev, vp] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const page = await (await b.newContext(vp)).newPage();
  page.on('pageerror', e => errs.push(dev + ': ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(dev + ': ' + m.text().slice(0, 200)); });
  const shots = dev === 'desktop' ? [['rider-saddle', 'mode=rider', 6000], ['rider-fixed', 'mode=rider&seat=fixed', 6000], ['rider-trot', 'mode=rider&pace=trot', 7000], ['gate', 'mode=gate', 16000], ['herd', 'mode=herd', 30000]] : [['phone', 'mode=rider', 5000]];
  for (const [name, qs, wait] of shots) {
    await page.goto('http://localhost:8401/faunakit/?view=riding&' + qs);
    await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${out}ride-${name}.png` });
    report[name] = await page.evaluate(() => ({ ...window.__fk.stats(), sheep: undefined, fps: window.__fk.fps, wide: document.documentElement.scrollWidth > innerWidth + 1, titled: document.querySelectorAll('[title]').length }));
  }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errs.length, errs.slice(0, 6));
await b.close();

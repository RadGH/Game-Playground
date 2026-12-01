// Tree Kit — the ONE weather on the real graphics card (2026-11-30): the Forest view in a soaked storm at each rain
// quality, desktop and a 390-wide phone, with the frame rate before and during the storm and the weather's own numbers.
//   node treekit/tests/storm-shots.mjs [tag] [low,medium,high] [desktop,phone]   → test-results/treekit/storm-<tag>-*.png
// Add --uncapped to measure frame rates past the screen's 60 a second (the cost of each quality).
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const tag = process.argv[2] || 'after', quals = (process.argv[3] || 'low,medium,high').split(','), devs = (process.argv[4] || 'desktop,phone').split(',');
const out = fileURLToPath(new URL('../../test-results/treekit/', import.meta.url)); mkdirSync(out, { recursive: true });
const uncapped = process.argv.includes('--uncapped') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...uncapped] });
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => console.log('ERR', e.message));
  const seen = new Set(); page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t.slice(0, 60)) && !/PCFSoft/.test(t)) { seen.add(t.slice(0, 60)); console.log(dev, m.type(), t.slice(0, 1500)); } });
  for (const qu of quals) {
    await page.goto(`http://localhost:8401/treekit/?mode=forest&live=0&rainq=${qu}`);
    await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
    const fpsOf = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
    const clear = await fpsOf();
    await page.evaluate(() => window.__tk.setWeather('storm', { wet: 1 }));
    await page.waitForTimeout(2500);
    const storm = await fpsOf();
    if (dev === 'phone') await page.evaluate(() => document.getElementById('stage').scrollIntoView());
    await page.screenshot({ path: `${out}storm-${tag}-${dev}-${qu}.png` });
    const st = await page.evaluate(() => window.__tk.weather.stats());
    console.log(dev, qu, 'fps clear', clear.toFixed(1), 'storm', storm.toFixed(1), JSON.stringify(st));
  }
}
await browser.close();

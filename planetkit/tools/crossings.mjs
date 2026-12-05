// A look at the Planet Kit bridges (js/crossings.js) in a real browser: the crossing nearest the home town, planned in
// the crossings worker by the Net Kit and drawn by the House Kit, from above, the side, the approach, on the deck and
// 1.5 km out. Takes the machine-wide lock through the patched Playwright. Needs the dev page server (8401).
//   node planetkit/tools/crossings.mjs [--base http://localhost:8401] [--q medium|low]
//   -> test-results/planetkit/crossings-<view>.png  (+ numbers printed)
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), qual = arg('q', 'medium');
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
await page.goto(`${base}/planetkit/tools/crossings.html?q=${qual}`);
await page.waitForFunction(() => window.crossLook?.ready, null, { timeout: 150000 });
console.log('crossing', JSON.stringify(await page.evaluate(() => window.crossLook.info)));
for (const v of ['overview', 'side', 'approach', 'deck', 'far']) {
  const res = await page.evaluate(n => window.crossLook.show(n), v);
  const cost = await page.evaluate(() => window.crossLook.measure(120));
  await page.screenshot({ path: `${out}crossings-${v}.png` });
  console.log(v.padEnd(9), JSON.stringify(res.stats), 'update ms avg', cost.avg.toFixed(3), 'p95', cost.p95.toFixed(3), 'max', cost.max.toFixed(2));
}
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();

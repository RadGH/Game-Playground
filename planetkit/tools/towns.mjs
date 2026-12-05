// A look at the Planet Kit towns (js/towns.js) in a real browser: the home town near, the same view as stand-ins,
// the near/mid hand-over distance both ways, 5 km out, and at night from the street, 2 km, 8 km and orbit.
// Takes the machine-wide lock through the patched Playwright. Needs the dev page server (8401).
// Also the home town's castle (near, as blocks, at night, from 5 km) and townsfolk in the street.
//   node planetkit/tools/towns.mjs [--base http://localhost:8401] [--q medium|low]
//   -> test-results/planetkit/towns-<view>.png  (+ per-view numbers printed)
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
await page.goto(`${base}/planetkit/tools/towns.html?q=${qual}`);
await page.waitForFunction(() => window.townsLook?.ready, null, { timeout: 120000 });
console.log('home', JSON.stringify(await page.evaluate(() => window.townsLook.home)), 'castle', JSON.stringify(await page.evaluate(() => window.townsLook.castle())));
const only = arg('views', '');
const views = only ? only.split(',') : ['near', 'near-mid', 'close', 'close-mid', 'swap', 'swap-mid', 'mid5k', 'night-near', 'night-2k', 'night-8k', 'orbit', 'folk', 'folk-street', 'folk-tabard', 'folk-tabard-wide', 'castle', 'castle-mid', 'castle-night', 'castle-5k'];
for (const v of views) {
  const res = await page.evaluate(n => window.townsLook.show(n), v);
  const cost = await page.evaluate(() => window.townsLook.measure(240));
  await page.screenshot({ path: `${out}towns-${qual === 'medium' ? '' : qual + '-'}${v}.png` });
  console.log(v.padEnd(11), JSON.stringify(res.stats), res.near ? 'near ' + JSON.stringify(res.near) : '', 'update ms avg', cost.avg.toFixed(3), 'tabard ms', cost.tabardAvg.toFixed(3), res.tabard ? JSON.stringify(res.tabard) : '', 'p95', cost.p95.toFixed(3), 'max', cost.max.toFixed(2));
}
console.log('plan', JSON.stringify(await page.evaluate(() => window.townsLook.plan())));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();

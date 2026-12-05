// A quick look at the painted skyship in a real browser (GPU, takes the machine-wide lock through the patched
// Playwright): 3/4 front, 3/4 back, side, top, one with the flames lit. Needs the dev page server (8401).
//   node planetkit/tools/ship/shot.mjs [--base http://localhost:8401]
//   -> test-results/planetkit/ship-<view>.png
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = fileURLToPath(new URL('../../../test-results/planetkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
for (const [name, qs] of [['front', 'view=front'], ['back', 'view=back'], ['side', 'view=side'], ['top', 'view=top'], ['under', 'view=under'], ['flame', 'view=front&flame=0.8']]) {
  await page.goto(`${base}/planetkit/tools/ship/shot.html?${qs}`);
  await page.waitForFunction(() => window.__ship?.ready, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}ship-${name}.png` });
}
console.log(JSON.stringify(await page.evaluate(() => window.__ship)), 'errors', errors.length, errors.slice(0, 5));
await browser.close();

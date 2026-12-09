// Planet Kit — the page and the world plan view load in WebKit with an iPhone profile (lessons rule 105: Safari ignores
// an import map that follows a module script). Waits for the first view and for the plan map; fails on a page error, a
// failed module or a page stuck loading. Takes the machine-wide browser lock through the Playwright hook.
//   node planetkit/tools/webkit-load.mjs [--base http://localhost:8401]
import { webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = 'planetkit/shots/m7/'; mkdirSync(OUT, { recursive: true });
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [], out = { device: 'iPhone 13 (WebKit)', steps: [] };
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|WebGL|GPU/i.test(m.text())) errors.push(m.text()); });
page.on('requestfailed', r => { if (/\.(m?js|json)(\?|$)/.test(r.url())) errors.push(`failed: ${r.url()} ${r.failure()?.errorText || ''}`); });
const t0 = Date.now();
let ok = true;
try {
  await page.goto(`${base}/planetkit/plan.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.planView?.ready, null, { timeout: 240000 });
  out.steps.push({ step: 'plan view', ms: Date.now() - t0 });
  await page.screenshot({ path: `${OUT}webkit-iphone-plan.png` });
  await page.goto(`${base}/planetkit/`, { waitUntil: 'load' });
  out.importMapFirst = await page.evaluate(() => { const s = [...document.querySelectorAll('script')]; const im = s.findIndex(x => x.type === 'importmap'), mod = s.findIndex(x => x.type === 'module'); return im >= 0 && (mod < 0 || im < mod); });
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 300000 });
  out.steps.push({ step: 'the planet, first view', ms: Date.now() - t0 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}webkit-iphone-planet.png` });
} catch (e) { ok = false; errors.push(`script: ${e.message}`); await page.screenshot({ path: `${OUT}webkit-iphone-fail.png` }).catch(() => {}); }
out.errors = errors;
ok = ok && !errors.length && out.importMapFirst;
writeFileSync(`${OUT}webkit-load.json`, JSON.stringify(out, null, 1));
console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(out));
await browser.close();
process.exit(ok ? 0 : 1);

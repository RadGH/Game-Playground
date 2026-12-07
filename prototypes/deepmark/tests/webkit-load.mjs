// Deepmark — the page loads in WebKit with an iPhone profile (lessons rule 105: Safari ignores an import map that follows a
// module script; desktop Chrome passed while iPhones hung on the loading screen). Loads the title, starts a hero straight
// into Millbridge, waits for play; fails on a page error, a failed module, or a page stuck loading.
//   node prototypes/deepmark/tests/webkit-load.mjs [--base http://localhost:8401]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { webkit, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../shots/d4/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [], out = { device: 'iPhone 13 (WebKit)', steps: [] };
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon|WebGL|GPU/i.test(m.text())) errors.push(m.text()); });
page.on('requestfailed', r => { if (/\.(m?js|json)(\?|$)/.test(r.url()) && !/api\//.test(r.url())) errors.push(`failed: ${r.url()} ${r.failure()?.errorText || ''}`); });
const t0 = Date.now();
let ok = true;
try {
  await page.goto(`${base}/prototypes/deepmark/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  out.steps.push({ step: 'title', ms: Date.now() - t0 });
  await page.screenshot({ path: `${OUT}webkit-iphone-title.png` });
  // the import map comes before every module script (the cause of the 2026-12-06 hang)
  out.importMapFirst = await page.evaluate(() => { const s = [...document.querySelectorAll('script')]; const im = s.findIndex(x => x.type === 'importmap'), mod = s.findIndex(x => x.type === 'module'); return im >= 0 && (mod < 0 || im < mod); });
  await page.goto(`${base}/prototypes/deepmark/index.html?go=town&cls=ranger`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
  out.steps.push({ step: 'Millbridge in play', ms: Date.now() - t0 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}webkit-iphone-town.png` });
} catch (e) { ok = false; errors.push(`script: ${e.message}`); await page.screenshot({ path: `${OUT}webkit-iphone-fail.png` }).catch(() => {}); }
out.errors = errors;
ok = ok && !errors.length && out.importMapFirst;
writeFileSync(`${OUT}webkit-load.json`, JSON.stringify(out, null, 1));
console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(out));
await browser.close();
process.exit(ok ? 0 : 1);

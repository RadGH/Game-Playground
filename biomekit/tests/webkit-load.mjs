// The review pages touched by the water scenes and the new bridge kinds load in WebKit with an iPhone profile (lessons rule
// 105: Safari ignores an import map that follows a module script — desktop Chrome passes while iPhones hang): Biome
// Styles with a lake, the Biome Kit with a sea shore, the House Kit's All bridges tab, the Net Kit's Bridge kinds.
// Fails on a page error, a failed module, the import map after a module, or a page stuck loading.
//   node biomekit/tests/webkit-load.mjs [--base http://localhost:8401]   → biomekit/shots/water/webkit-*.png + webkit-load.json
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { webkit, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../shots/water/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const PAGES = [
  ['biome-styles-lake', '/biome-styles/?style=plain&biome=temperate_deciduous&water=lake&view=shore&creatures=0', () => window.__bs?.ready && window.__bs.W.built?.water === 'lake'],
  ['biomekit-sea', '/biomekit/?mode=biome&biome=meadow&water=sea&wview=shore', () => window.__bk?.ready && window.__bk.water?.()?.scene?.id === 'sea'],
  ['housekit-bridges', '/housekit/?mode=bridges&bspan=30&btier=road', () => window.__hk?.ready && window.__hk.bridges?.length >= 16],
  ['netkit-kinds', '/netkit/?view=kinds', () => !!document.querySelector('#kinds button') && document.getElementById('loading')?.classList.contains('gone')],
];
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const out = { device: 'iPhone 13 (WebKit)', pages: [] };
let ok = true;
for (const [name, path, ready] of PAGES) {
  const errors = [], t0 = Date.now();
  const onErr = e => errors.push(e.message), onCon = m => { if (m.type() === 'error' && !/Failed to load resource|favicon|WebGL|GPU/i.test(m.text())) errors.push(m.text()); };
  const onFail = r => { if (/\.(m?js|json)(\?|$)/.test(r.url())) errors.push(`failed: ${r.url()} ${r.failure()?.errorText || ''}`); };
  page.on('pageerror', onErr); page.on('console', onCon); page.on('requestfailed', onFail);
  const rec = { name, path };
  try {
    await page.goto(base + path, { waitUntil: 'load' });
    rec.importMapFirst = await page.evaluate(() => { const s = [...document.querySelectorAll('script')]; const im = s.findIndex(x => x.type === 'importmap'), mod = s.findIndex(x => x.type === 'module'); return im >= 0 && (mod < 0 || im < mod); });
    await page.waitForFunction(ready, null, { timeout: 240000 });
    rec.ms = Date.now() - t0;
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}webkit-${name}.png` });
  } catch (e) { errors.push(`script: ${e.message.split('\n')[0]}`); await page.screenshot({ path: `${OUT}webkit-${name}-fail.png` }).catch(() => {}); }
  page.off('pageerror', onErr); page.off('console', onCon); page.off('requestfailed', onFail);
  rec.errors = errors;
  rec.ok = !errors.length && !!rec.importMapFirst;
  ok = ok && rec.ok;
  out.pages.push(rec);
  console.log(rec.ok ? 'ok  ' : 'FAIL', name, rec.ms ?? '', errors.slice(0, 3).join(' | '));
}
writeFileSync(`${OUT}webkit-load.json`, JSON.stringify(out, null, 1));
await browser.close();
process.exit(ok ? 0 : 1);

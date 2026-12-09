// House Kit — the All bridges tab (js/page-bridges.js) on desktop + phone: the whole row at a few spans, then each of
// the five new kinds (flat timber, flat stone, multi-arch, long timber, wide road) close up at a few spans, with zero
// console errors and nothing wider than the screen. LOOK at the pictures.
//   node housekit/tests/bridges-shots.mjs [--base http://localhost:8401] [--devices desktop,phone]
//   → housekit/shots/bridges/<device>-<what>.png + report.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(',');
const out = fileURLToPath(new URL('../shots/bridges/', import.meta.url)); mkdirSync(out, { recursive: true });
const NEW = { 'flat-timber': [6, 12], 'flat-stone': [10, 20], 'multi-arch': [20, 36, 60], 'long-trestle': [24, 44, 70], 'wide-road': [14, 30, 56] };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 860 } }], ['phone', { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  const shot = async (name, q) => {
    await page.goto(`${base}/housekit/?mode=bridges&${q}`);
    await page.waitForFunction(() => window.__hk?.ready && window.__hk.bridges?.length, null, { timeout: 120000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}${dev}-${name}.png` });
    const r = await page.evaluate(() => ({ bridges: window.__hk.bridges, docW: document.documentElement.scrollWidth }));
    if (r.docW > cfg.viewport.width + 1) errors.push(`${dev} ${name}: page ${r.docW} px wide`);
    report[`${dev}-${name}`] = r.bridges.filter(b => b.kind in NEW || name.startsWith('row'));
  };
  for (const span of dev === 'phone' ? [20] : [8, 20, 40, 60]) await shot(`row-${span}m`, `bspan=${span}&btier=road`);
  for (const [kind, spans] of Object.entries(NEW)) for (const span of dev === 'phone' ? [spans[1]] : spans) await shot(`${kind}-${span}m`, `bspan=${span}&btier=${kind === 'wide-road' ? 'highway' : kind === 'flat-timber' ? 'track' : 'road'}&bfocus=${kind}`);
  if (dev === 'desktop') await shot('wide-road-30m-far', 'bspan=30&btier=highway&bfocus=wide-road&blod=1');
  if (dev === 'phone') { await page.evaluate(() => document.querySelector('#bglist').scrollIntoView()); await page.screenshot({ path: `${out}phone-list.png` }); }
}
writeFileSync(out + 'report.json', JSON.stringify({ errors, report }, null, 1));
console.log('pictures', Object.keys(report).length, 'errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);

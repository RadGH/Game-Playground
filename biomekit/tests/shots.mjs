// Pictures of the Biome Kit page (desktop + phone) with zero console errors (lessons rule 37) and the phone layout
// check (nothing wider than the screen, no title= tooltips: rules 9 and 11). LOOK at them.
//   node biomekit/tests/shots.mjs [--dir rocks] [--base http://localhost:8401] [--only gallery,biome,region] [--biomes a,b] [--devices desktop,phone] [--lod 1]
//   → biomekit/shots/<device>-<view>.png  (*.png are not committed)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', 'gallery,biome,region').split(','), devs = arg('devices', 'desktop,phone').split(','), lod = arg('lod', '1');
const biomes = arg('biomes', 'temperate_deciduous,boreal_taiga,meadow,badlands,glacier,volcanic_ashlands,fey_glade,mushroom_forest,crystal_fields,haunted_marsh,ruin_desert,bone_fields').split(',');
const out = fileURLToPath(new URL('../shots/' + (arg('dir', '') ? arg('dir') + '/' : ''), import.meta.url)); mkdirSync(out, { recursive: true });   // --dir rocks → shots/rocks/
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
const jobs = [];
if (arg('jobs', '')) for (const j of arg('jobs').split(';')) { const [n, qs] = j.split('~'); jobs.push([n, qs]); only.length = 0; }
if (only.includes('gallery')) for (const g of ['rocks', 'plants', 'remains', 'ground']) jobs.push([`gallery-${g}`, `mode=gallery&group=${g}`]);
if (only.includes('biome')) for (const b of biomes) jobs.push([`biome-${b}`, `mode=biome&biome=${b}`]);
if (only.includes('region')) { jobs.push(['region-above', 'mode=region&cam=above']); jobs.push(['region-road', 'mode=region&cam=ground']); }
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
  const mine = dev === 'phone' && !arg('jobs', '') ? jobs.filter(([n]) => ['gallery-rocks', 'gallery-plants', 'biome-temperate_deciduous', 'biome-mushroom_forest', 'region-above'].includes(n)) : jobs;
  for (const [name, qs] of mine) {
    const t0 = Date.now();
    await page.goto(`${base}/biomekit/?${qs}&lod=${lod}`);
    await page.waitForFunction(() => window.__bk?.ready, null, { timeout: 240000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}${dev}-${name}.png`, fullPage: dev === 'phone' && name === 'gallery-rocks' });
    const r = await page.evaluate(() => {
      const wide = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1 && getComputedStyle(e).position !== 'absolute'; }).map(e => e.className || e.tagName).slice(0, 5);
      return { stats: window.__bk.stats(), calls: window.__bk.calls(), wide, titled: document.querySelectorAll('[title]').length, docW: document.documentElement.scrollWidth };
    });
    report[`${dev}-${name}`] = { ms: Date.now() - t0, calls: r.calls, ...r.stats, wide: r.wide.length ? r.wide : undefined, titled: r.titled || undefined, docW: r.docW > (ctx.viewport.width + 1) ? r.docW : undefined };
  }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);

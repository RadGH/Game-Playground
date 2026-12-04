// K8 river styles on the Biome Styles page (its River card): one picture per style in a biome that wears it, desktop
// (walk-in + overlook) and phone, zero console errors, nothing wider than a phone. LOOK at them.
//   node biomekit/tests/river-shots.mjs [--base http://localhost:8401] [--devices desktop,phone] [--styles a,b]
//   → biomekit/shots/rivers/<device>-<style>-<view>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(',');
const PLACES = { mountain_stream: 'hills', forest_brook: 'temperate_deciduous', lowland: 'meadow', swamp: 'swamp_wetland', glacial: 'tundra', desert_wash: 'desert_xeric', tropical: 'tropical_rainforest' };
const styles = arg('styles', Object.keys(PLACES).join(',')).split(',');
const out = fileURLToPath(new URL('../shots/rivers/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  const mine = dev === 'phone' ? styles.filter(s => ['mountain_stream', 'swamp', 'glacial'].includes(s)) : styles;
  for (const s of mine) for (const view of dev === 'phone' ? ['walk'] : ['walk', 'overlook']) {
    await page.goto(`${base}/biome-styles/?style=plain&biome=${PLACES[s]}&river=${s}&view=${view}&creatures=0`);
    await page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}${dev}-${s}-${view}.png` });
    const r = await page.evaluate(() => ({ river: window.__bs.W.river?.plan?.counts, built: window.__bs.W.built?.river, docW: document.documentElement.scrollWidth, titled: document.querySelectorAll('[title]').length }));
    report[`${dev}-${s}-${view}`] = r;
    if (r.docW > cfg.viewport.width + 1) errors.push(`${dev} ${s}: page ${r.docW} px wide`);
    if (r.built !== s) errors.push(`${dev} ${s}: the river did not build (${r.built})`);
  }
  if (dev === 'phone') { await page.evaluate(() => document.querySelector('#rivers').scrollIntoView()); await page.screenshot({ path: `${out}phone-card.png` }); }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);

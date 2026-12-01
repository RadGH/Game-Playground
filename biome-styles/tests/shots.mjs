// Pictures of Biome Styles: every style × two biomes, desktop + phone, with zero console errors (lessons rule 37), the
// phone layout check (nothing wider than the screen, no title= tooltips) and each style's cost (fps, draw calls,
// triangles). LOOK at them.
//   node biome-styles/tests/shots.mjs [--base http://localhost:8401] [--styles cel,ink] [--biomes a,b] [--devices desktop,phone] [--view walk]
//   → biome-styles/shots/<device>-<biome>-<style>.png  (*.png are not committed) + shots/costs.json
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const styles = arg('styles', 'cel,ink,watercolour,lowpoly,pixel,ps1,storybook,moonlit,plain').split(',');
const biomes = arg('biomes', 'temperate_deciduous,mushroom_forest').split(',');
const devs = arg('devices', 'desktop,phone').split(',');
const view = arg('view', 'walk');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], costs = {};
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 400)}`); });
  for (const biome of biomes) {
    let first = true;
    for (const style of styles) {
      const t0 = Date.now();
      if (first) {
        await page.goto(`${base}/biome-styles/?style=${style}&biome=${biome}&view=${view}`);
        first = false;
      } else await page.evaluate(s => window.__bs.set({ style: s }), style);
      await page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 });
      await page.waitForTimeout(style === styles[0] ? 4000 : 1800);   // a few fps samples (longer after a page load: shaders compile)
      const name = `${dev}-${biome}-${style}`;
      await page.screenshot({ path: `${out}${name}.png`, fullPage: dev === 'phone' && style === styles[0] && biome === biomes[0] });
      const st = await page.evaluate(() => window.__bs.stats());
      costs[name] = { fps: Math.round(st.fps), calls: st.calls, triangles: st.triangles, passes: st.passes, picture: st.picture };
      console.log(name, `${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(costs[name]));
    }
  }
  if (dev === 'phone') {
    const lay = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, titles: document.querySelectorAll('[title]').length }));
    console.log('phone layout', JSON.stringify(lay));
    if (lay.wide || lay.titles) errors.push('phone layout: ' + JSON.stringify(lay));
  }
  await page.close();
}
writeFileSync(out + 'costs.json', JSON.stringify(costs, null, 1));
console.log('errors', errors.length, errors.slice(0, 10));
await browser.close();
process.exitCode = errors.length ? 1 : 0;

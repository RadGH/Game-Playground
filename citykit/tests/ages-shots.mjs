// Pictures of the City Kit Ages tab (Railbloom) on desktop + phone: every kind × age, one kind's variants, the street
// in four ages; game view, close and far; noon and night; plus the catalog bake of an age recipe. Page errors fail it.
//   node citykit/tests/ages-shots.mjs [--only grid,street,...]   (dev server on 8401) → test-results/citykit-ages/
// Takes the machine-wide browser lock (the Playwright hook, tools/browser-guard.cjs): never run two at once.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');
const OUT = resolve(ROOT, 'test-results/citykit-ages');
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8401/citykit/';
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

const SHOTS = [
  // [name, query, camera, time, viewport]
  ['grid-game', 'agmode=grid', 'game', 0, 'desk'],
  ['grid-far', 'agmode=grid', 'far', 0, 'desk'],
  ['grid-night', 'agmode=grid', 'game', 1, 'desk'],
  ['street-game', 'agmode=street', 'game', 0, 'desk'],
  ['street-dusk', 'agmode=street', 'game', 0.55, 'desk'],
  ['street-night', 'agmode=street', 'game', 1, 'desk'],
  ['street-close', 'agmode=street', 'close', 0, 'desk'],
  ['kind-res1', 'agmode=kind&agkind=res&agdensity=1&aglot=2x2', 'game', 0, 'desk'],
  ['kind-res1-close', 'agmode=kind&agkind=res&agdensity=1&aglot=1x1', 'close', 0, 'desk'],
  ['kind-res2', 'agmode=kind&agkind=res&agdensity=2&aglot=2x2', 'game', 0, 'desk'],
  ['kind-res3', 'agmode=kind&agkind=res&agdensity=3&aglot=2x2', 'game', 0, 'desk'],
  ['kind-com1', 'agmode=kind&agkind=com&agdensity=1&aglot=2x1', 'game', 0, 'desk'],
  ['kind-com2', 'agmode=kind&agkind=com&agdensity=2&aglot=2x2', 'game', 0, 'desk'],
  ['kind-com3', 'agmode=kind&agkind=com&agdensity=3&aglot=2x2', 'game', 0, 'desk'],
  ['kind-ind1', 'agmode=kind&agkind=ind&agdensity=1&aglot=2x1', 'game', 0, 'desk'],
  ['kind-ind2', 'agmode=kind&agkind=ind&agdensity=2&aglot=2x2', 'game', 0, 'desk'],
  ['kind-ind3', 'agmode=kind&agkind=ind&agdensity=3&aglot=2x2', 'game', 0, 'desk'],
  ['kind-townhall', 'agmode=kind&agkind=townhall', 'game', 0, 'desk'],
  ['kind-wind', 'agmode=kind&agkind=power_wind', 'game', 0, 'desk'],
  ['kind-airport', 'agmode=kind&agkind=airport', 'game', 0, 'desk'],
  ['kind-stadium', 'agmode=kind&agkind=stadium', 'game', 0, 'desk'],
  ['phone-grid', 'agmode=grid', 'game', 0, 'phone'],
  ['phone-street', 'agmode=street', 'game', 0.3, 'phone'],
];
const VIEW = { desk: { width: 1366, height: 860 }, phone: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };

const browser = await chromium.launch();
const errors = [], report = [];
try {
  for (const vp of ['desk', 'phone']) {
    const list = SHOTS.filter(s => s[4] === vp && (!only.length || only.some(o => s[0].startsWith(o))));
    if (!list.length) continue;
    const ctx = await browser.newContext({ viewport: { width: VIEW[vp].width, height: VIEW[vp].height }, isMobile: !!VIEW[vp].isMobile, hasTouch: !!VIEW[vp].hasTouch, deviceScaleFactor: VIEW[vp].deviceScaleFactor || 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${vp}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${vp} console: ${m.text()}`); });
    for (const [name, q, cam, time] of list) {
      await page.goto(`${BASE}?view=ages&${q}&agtime=${time}`);
      await page.waitForFunction(() => window.citykit?.ages?.stats, null, { timeout: 120000 });
      await page.evaluate(([cam, time]) => { const a = window.citykit.ages; a.camPreset(cam); a.setTime(time); }, [cam, time]);
      await page.waitForTimeout(1200);
      const info = await page.evaluate(() => ({ status: document.querySelector('#ag-status').textContent, scrollX: document.documentElement.scrollWidth > innerWidth }));
      await page.screenshot({ path: resolve(OUT, `${name}.png`) });
      report.push({ name, ...info });
      console.log(name, info.status, info.scrollX ? 'SIDEWAYS SCROLL' : '');
    }
    if (vp === 'desk' && (!only.length || only.includes('catalog'))) {   // the catalog bakes an age recipe like any other
      await page.goto(`${BASE}?view=catalog`);
      await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
      await page.evaluate(() => { window.citykit.select('age-townhall'); window.citykit.state.params.age = 3; });
      await page.click('[data-view="sheet"]'); await page.waitForTimeout(2500);
      await page.screenshot({ path: resolve(OUT, 'catalog-townhall-sheet.png') });
      console.log('catalog-townhall-sheet');
      // every age recipe bakes in the catalog: a picture, something over its anchor, something lit at night
      const bakes = await page.evaluate(async () => {
        const { RECIPES } = await import('/citykit/js/kit/buildings.js');
        const out = [];
        for (const [id, r] of Object.entries(RECIPES).filter(([id]) => id.startsWith('age-'))) for (let age = r.params[0].min; age <= r.params[0].max; age++) {
          const pair = window.citykit.pairFor(id, { ...Object.fromEntries(r.params.map(k => [k.key, k.def])), age, seed: 1 }, 0, null, 0, 2);
          const lights = pair.lights.getContext('2d').getImageData(0, 0, pair.w, pair.h).data;
          let glow = 0; for (let i = 0; i < lights.length; i += 4) if (lights[i] + lights[i + 1] + lights[i + 2] > 120) glow++;
          const c = pair.day.getContext('2d'), px = c.getImageData(Math.max(0, pair.ax - 6), Math.max(0, pair.ay - 40), 12, Math.max(1, Math.min(40, pair.ay))).data;
          let solid = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) solid++;
          out.push({ id, age, glow, solid, w: pair.w, h: pair.h });
        }
        return out;
      });
      for (const b of bakes) if (!(b.glow > 0 && b.solid > 0 && b.w * b.h > 100)) errors.push('catalog bake: ' + JSON.stringify(b));
      console.log('catalog bakes', bakes.length, 'age recipe × age pictures checked');
    }
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify({ report, errors }, null, 2));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : '0 errors');
process.exit(errors.length ? 1 : 0);

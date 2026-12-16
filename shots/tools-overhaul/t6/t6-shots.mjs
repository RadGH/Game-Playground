// T6 close looks (tools overhaul): the new code-built animals (Fauna Kit) and the new vehicles (Vehicle Kit + Drive
// Kit), desktop + phone, one browser (the heavy-job lock applies), the API mocked.
//   node shots/tools-overhaul/t6/t6-shots.mjs [names,comma | prefix*]
// Pictures land in shots/tools-overhaul/t6/; console errors are listed and fail the run.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8401/';
const OUT = resolve(ROOT, 'shots/tools-overhaul/t6');
mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const fkReady = async p => { await p.waitForFunction(() => window.__fk?.ready, null, { timeout: 120000 }); await wait(2500); };
// aim the Fauna camera at a model (its group's position) from a side: k = 'front' | 'side' | 'back'
// aim the Fauna camera at a model in its own frame (it faces its yaw): k = 'front' | 'side' | 'back' | 'face';
// look = [forward, up] metres of the point looked at (the head for 'face')
const fkAim = (p, id, k = 'front', zoom = 1, look = null) => p.evaluate(([id, k, zoom, look]) => {
  const a = window.__fk.stats().animals?.find(x => x.id === id); if (!a) throw new Error('no ' + id);
  const [x, y, z] = a.at, h = Math.max(0.45, a.h) * zoom, f = [Math.sin(a.yaw), Math.cos(a.yaw)], r = [Math.cos(a.yaw), -Math.sin(a.yaw)];
  const d = { front: [2.2, 1.1, 0.75], face: [1.9, 0.9, 0.45], side: [0.1, 2.6, 0.5], back: [-2.1, -1.0, 1.0] }[k];
  const T = look ? [x + f[0] * look[0], y + look[1], z + f[1] * look[0]] : [x, y + h * 0.35, z];
  window.__fk.look([T[0] + (f[0] * d[0] + r[0] * d[1]) * h, T[1] + d[2] * h, T[2] + (f[1] * d[0] + r[1] * d[1]) * h], T);
}, [id, k, zoom, look]);

const FAUNA = [];
for (const [id, zoom] of [['seal_code:harbour', 1.7], ['seal_code:dark', 1.7], ['seal_code:pup', 1.7], ['monkey_code:brown', 0.8], ['monkey_code:golden', 0.8], ['monkey_code:pied', 0.8]]) {
  const name = id.replace('_code:', '-');
  for (const k of ['front', 'side', 'back']) FAUNA.push([`fauna-${name}-${k}`, `faunakit/?view=animals&source=procedural&mode=stand&model=${encodeURIComponent(id)}`, async p => { await fkReady(p); await fkAim(p, id, k, zoom); await wait(800); }]);
}
FAUNA.push(['fauna-lineup', 'faunakit/?view=animals&source=procedural&mode=walk', async p => { await fkReady(p); }]);
FAUNA.push(['fauna-seal-hump', 'faunakit/?view=animals&source=procedural&mode=trot&model=seal_code%3Aharbour', async p => { await fkReady(p); await fkAim(p, 'seal_code:harbour', 'side', 1.7); await wait(700); }]);
FAUNA.push(['fauna-monkey-walk', 'faunakit/?view=animals&source=procedural&mode=walk&model=monkey_code%3Abrown', async p => { await fkReady(p); await fkAim(p, 'monkey_code:brown', 'side', 0.8); await wait(900); }]);
FAUNA.push(['fauna-monkey-face', 'faunakit/?view=animals&source=procedural&mode=stand&model=monkey_code%3Abrown', async p => { await fkReady(p); await fkAim(p, 'monkey_code:brown', 'face', 0.4, [0.33, 0.5]); await wait(800); }]);
FAUNA.push(['fauna-seal-face', 'faunakit/?view=animals&source=procedural&mode=stand&model=seal_code%3Aharbour', async p => { await fkReady(p); await fkAim(p, 'seal_code:harbour', 'face', 0.75, [0.62, 0.28]); await wait(800); }]);
FAUNA.push(['fauna-biome-jungle', 'faunakit/?view=biome&biome=tropical_rainforest', async p => { await fkReady(p); await wait(3000); await p.evaluate(() => document.querySelector('.fk-pick[data-id="monkey"]')?.click()); await wait(1500); }]);
FAUNA.push(['fauna-biome-coast', 'faunakit/?view=biome&biome=sea_cliffs', async p => { await fkReady(p); await wait(3000); await p.evaluate(() => document.querySelector('.fk-pick[data-id="seal"]')?.click()); await wait(1500); }]);

let VEHICLES = [];
try { VEHICLES = (await import('./t6-vehicles.mjs')).SHOTS; } catch { /* the vehicle shots come later */ }
const SHOTS = [...FAUNA, ...VEHICLES];

const args = process.argv[2] ? process.argv[2].split(',') : null;
const want = n => !args || args.some(a => a.endsWith('*') ? n.startsWith(a.slice(0, -1)) : a === n);
const browser = await chromium.launch();
let bad = 0; const report = [];
try {
  for (const [name, url, act, opts = {}] of SHOTS) {
    if (!want(name)) continue;
    for (const dev of opts.devices || ['desktop', 'phone']) {
      const ctx = await browser.newContext(dev === 'desktop' ? { viewport: { width: 1366, height: 860 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.route('https://games.radgh.com/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      const page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_CONNECTION_REFUSED/.test(m.text())) errors.push(m.text()); });
      try {
        await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
        await act(page, dev);
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        if (sideways) errors.push('sideways scroll');
        await page.screenshot({ path: resolve(OUT, `${name}-${dev}.png`) });
      } catch (e) { errors.push('script: ' + e.message.split('\n')[0]); }
      report.push({ name, dev, errors });
      console.log(errors.length ? 'FAIL' : 'ok  ', name, dev, errors.slice(0, 3).join(' | '));
      if (errors.length) bad++;
      await ctx.close();
    }
  }
} finally { await browser.close(); }
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify(report, null, 1));
process.exit(bad ? 1 : 0);

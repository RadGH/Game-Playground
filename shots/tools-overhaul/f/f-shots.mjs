// Follow-up round F close looks (tools overhaul): Drive Kit header (F1), Fauna Kit animals by the water (F2), Drive Kit
// water + snow (F4). Desktop + phone, one browser (the heavy-job lock applies), the API mocked.
//   node shots/tools-overhaul/f/f-shots.mjs [names,comma | prefix*]
// Pictures land in shots/tools-overhaul/f/; console errors and failed checks are listed and fail the run.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8401/';
const OUT = resolve(ROOT, 'shots/tools-overhaul/f');
mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const fkReady = async p => { await p.waitForFunction(() => window.__fk?.ready, null, { timeout: 120000 }); await wait(2500); };

const SHOTS = [];
// F1: the Drive Kit header — the whole title, no hint line
SHOTS.push(['drive-header', 'drivekit/?v=jeep', async (p, dev, errors) => {
  await p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone') || getComputedStyle(document.getElementById('loading')).display === 'none', null, { timeout: 90000 }).catch(() => {});
  await wait(2500);
  const r = await p.evaluate(() => { const t = document.querySelector('.th-title'); const h = document.getElementById('hint'); return { cut: t.scrollWidth > t.clientWidth + 1, text: t.textContent, hint: h && getComputedStyle(h).display !== 'none' && h.offsetParent !== null }; });
  if (r.cut) errors.push('title cut: ' + r.text);
  if (r.hint) errors.push('old hint line still on screen');
}]);
// F2: every biome with water: what lives there stands where it belongs
for (const [biome, kind] of [['sea_cliffs', 'seal'], ['beach', 'seal'], ['tide_shore', 'seal'], ['glacier', 'seal'], ['riparian', 'otter'], ['fen', 'otter'], ['swamp_wetland', 'otter'], ['temperate_rainforest', 'otter'], ['mangrove_coast', null], ['tropical_rainforest', null], ['haunted_marsh', null]]) {
  SHOTS.push([`fauna-${biome}`, `faunakit/?view=biome&biome=${biome}`, async (p, dev, errors) => {
    await fkReady(p); await wait(2500);
    if (kind) await p.evaluate(k => document.querySelector(`.fk-pick[data-id="${k}"]`)?.click(), kind);
    await wait(1800);
    const h = await p.evaluate(() => window.__fk.habitats());
    const bad = h.filter(x => x.beast ? !x.ok : false);
    if (!h.length) errors.push('no water placements reported');
    if (bad.length) errors.push('off their ground: ' + bad.map(b => `${b.kind} depth ${b.depth.toFixed(2)} dist ${b.dist.toFixed(1)}`).join(', '));
  }, { devices: biome === 'sea_cliffs' || biome === 'riparian' ? ['desktop', 'phone'] : ['desktop'] }]);
}
let F4 = [];
try { F4 = (await import('./f4-shots.mjs')).SHOTS; } catch (e) { if (!/Cannot find/.test(e.message)) throw e; }
SHOTS.push(...F4);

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
        await act(page, dev, errors);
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
writeFileSync(resolve(OUT, `report${args ? '-' + args.join('_').replace(/[^\w-]/g, '') : ''}.json`), JSON.stringify(report, null, 1));
process.exit(bad ? 1 : 0);

// T5 close looks (tools overhaul): the new features in their own states, desktop + phone, one browser (the heavy-job
// lock applies), the API mocked. Run from playground/: node shots/tools-overhaul/t5/t5-shots.mjs [names,comma]
// Pictures land in shots/tools-overhaul/t5/close/; console errors are listed and fail the run.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8401/';
const OUT = resolve(ROOT, 'shots/tools-overhaul/t5/close');
mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

const SHOTS = [
  ['namegen-map', 'namegen/?race=dwarf&map=3', async p => { await p.locator('.ng-mappanel').scrollIntoViewIfNeeded(); await wait(600); }],
  ['namegen-kept', 'namegen/?race=orc', async p => { await p.locator('.names .name').first().click(); await wait(300); }],
  ['sfx-scene', 'sfx/', async p => { await p.locator('.scene').first().click(); await wait(4500); }],
  ['sfx-waves', 'sfx/', async p => { await p.locator('#build-all').click(); await p.waitForFunction(() => /measured/i.test(document.getElementById('status').textContent), null, { timeout: 90000 }); await p.locator('#grid').scrollIntoViewIfNeeded(); await wait(500); }],
  ['sfx-music', 'sfx/music.html', async p => { await wait(1500); }],
  ['treekit-seasons', 'treekit/?live=0', async p => { await wait(4000); await p.locator('#o-seasons').click(); await wait(7000); }],
  ['iconkit-abilities', 'iconkit/', async p => { await wait(1500); }],
  ['iconkit-grid', 'iconkit/', async p => { await p.locator('.ikr-abgrid').first().scrollIntoViewIfNeeded(); await wait(800); }],
  ['housekit-dusk', 'housekit/?mode=village&light=dusk', async p => { await wait(5000); }],
  ['housekit-night', 'housekit/?mode=village&light=night', async p => { await wait(5000); }],
  ['housekit-bridge', 'housekit/?mode=bridge', async p => { await wait(5000); }],
  ['worldbuild', 'worldbuild/', async p => { await p.locator('.wb-mapcard').scrollIntoViewIfNeeded(); await wait(800); }],
  ['spellkit', 'avatar-3d/spellkit/', async p => { await wait(5000); }],
  ['faunakit-birds', 'faunakit/?view=birds', async p => { await wait(6000); }],
  ['crowdkit-herd', 'crowdkit/?demo=herd', async p => { await wait(9000); }],
  ['tune-demo', 'shared/tune-demo.html', async p => { await wait(2500); }],
  ['treekit', 'treekit/?live=0', async p => { await wait(5000); }],
  // a visit from another machine (the LAN address): no Live channel pill, no Save / Notes cards, no refused connection
  ['treekit-public', 'http://192.168.1.111:8401/treekit/', async p => { await wait(5000); const shown = await p.evaluate(() => [...document.querySelectorAll('#live, .tk-dev')].filter(e => e.offsetParent).length); if (shown) throw new Error(`${shown} developer controls visible`); }],
  ['biomekit', 'biomekit/', async p => { await p.locator('#b-facts').scrollIntoViewIfNeeded().catch(() => {}); await wait(6000); }],
];
const only = process.argv[2] ? process.argv[2].split(',') : null;
const browser = await chromium.launch();
let bad = 0;
try {
  for (const [name, url, act] of SHOTS) {
    if (only && !only.includes(name)) continue;
    for (const dev of ['desktop', 'phone']) {
      const ctx = await browser.newContext(dev === 'desktop' ? { viewport: { width: 1366, height: 860 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.route('https://games.radgh.com/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      const page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      try {
        await page.goto(/^https?:/.test(url) ? url : BASE + url, { waitUntil: 'load' });
        await wait(2500);
        await act(page);
        await page.screenshot({ path: `${OUT}/${name}-${dev}.png` });
      } catch (e) { errors.push('script: ' + e.message.split('\n')[0]); }
      console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name} ${dev}${errors.length ? '\n   ' + errors.slice(0, 4).join('\n   ') : ''}`);
      if (errors.length) bad++;
      await ctx.close();
    }
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);

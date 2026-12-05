// Fellhost M1 browser check: the whole player path on a desktop and a phone-sized page, screenshots of every screen,
// zero console errors, and frame times in a ~600-soldier battle.
//   node prototypes/fellhost/tools/check-m1.mjs [--only desktop|phone] [--n 600] [--secs 6] [--skip-flow]
// Headless Chromium on this PC's GPU; the browser guard takes the machine-wide lock (may queue behind other jobs).
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), N = +arg('n', 600), SECS = +arg('secs', 6), skipFlow = process.argv.includes('--skip-flow');
const base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/m1/', import.meta.url); mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1, cpu: 1 },
  { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, cpu: 4, mobile: true },
].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const out = [];
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('dialog', dl => { errors.push('browser popup: ' + dl.message()); dl.dismiss(); });
    const shot = async name => { await page.screenshot({ path: new URL(`${d.name}-${name}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') }); };
    const eye = () => page.evaluate(() => window.gameEye?.state());
    const waitMode = (m, ms = 240000) => page.waitForFunction(m2 => window.gameEye?.state().mode === m2, m, { timeout: ms });
    const click = async sel => { const l = page.locator(sel).first(); if (d.mobile) await l.tap(); else await l.click(); };
    const rec = { device: d.name, steps: [] };
    const step = (k, v = true) => { rec.steps.push([k, v]); console.log(d.name, k, typeof v === 'object' ? JSON.stringify(v) : v); };
    if (!skipFlow) {
      const t0 = Date.now();
      await page.goto(base);
      await waitMode('title', 180000); await page.waitForFunction(() => window.gameEye.state().map, null, { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(1500);
      step('title', Date.now() - t0); await shot('01-title');
      await click('[data-act=new]'); await waitMode('create');
      await page.waitForTimeout(6000); await shot('02-create');
      await click('[data-cls="warrior"]'); await page.waitForTimeout(400); await click('[data-cls="stormcaller"]');
      await page.waitForTimeout(5000); await shot('03-create-stormcaller');
      await click('[data-act=begin]'); await waitMode('map', 180000); await page.waitForTimeout(2500);
      await shot('04-map');
      if (!d.mobile) {
        const z0 = (await eye()).world.z; await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
        const z1 = (await eye()).world.z; step('W rides north (z falls)', { z0, z1, ok: z1 < z0 });
      } else {
        const p0 = (await eye()).world; await page.touchscreen.tap(d.viewport.width / 2, d.viewport.height * 0.3); await page.waitForTimeout(2500);
        const p1 = (await eye()).world; step('tap rides', { p0, p1, ok: p1.z < p0.z });
      }
      for (let i = 0; i < 3 && await page.evaluate(() => !!document.querySelector('.uk-shade')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
      await shot('05-map-moved');
      await click('[data-act=company]'); await page.waitForTimeout(500); await shot('06-company');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      // a town
      await page.evaluate(() => { const a = window.gameEye.app; a.enterTown(a.map.towns[0].id); });
      await page.waitForTimeout(600); await shot('07-town-troops');
      await click('.uk-tab[data-tab=gear]'); await page.waitForTimeout(400); await shot('08-town-gear');
      await click('.uk-tab[data-tab=company]'); await page.waitForTimeout(400); await shot('09-town-company');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      // the menu
      await click('[data-act=menu]'); await page.waitForTimeout(400); await shot('10-menu');
      await click('.fh-menu-list [data-act=settings]'); await page.waitForTimeout(400); await shot('11-settings'); await page.keyboard.press('Escape');
      await page.waitForTimeout(200); await click('.fh-menu-list [data-act=controls]'); await page.waitForTimeout(400); await shot('12-controls'); await page.keyboard.press('Escape');
      await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      // a band met on the road → battle
      await page.evaluate(() => { const a = window.gameEye.app; const p = a.world.parties[0]; a.meet(p.id, false); });
      await page.waitForTimeout(600); await shot('13-encounter');
      await click('[data-act=fight]');
      const tb = Date.now(); await waitMode('battle', 300000); step('battle load ms', Date.now() - tb);
      await page.waitForTimeout(2500); await shot('14-battle');
      if (d.mobile) { await page.evaluate(() => { const B = window.gameEye.battle(); B.input.cast = 0; }); } else { await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); await page.keyboard.press('Digit1'); }
      await page.waitForTimeout(350); await shot('15-battle-cast');
      await page.evaluate(() => window.gameEye.app.giveOrder('charge')); await page.waitForTimeout(3000); await shot('16-battle-charge');
      step('battle state', (await eye()).battle?.hero);
      await page.evaluate(() => window.gameEye.battle().leave());
      await waitMode('results', 20000); await page.waitForTimeout(600); await shot('17-results');
      await click('[data-act=go]'); await waitMode('map', 120000); await page.waitForTimeout(800); await shot('18-map-after');
    }
    // the big battle: ~N soldiers, frame times
    await page.goto(`${base}?battle=${N}`);
    const tb = Date.now(); await waitMode('battle', 300000); step('big battle load ms', Date.now() - tb);
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.gameEye.app.giveOrder('charge'));
    if (d.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu }); }
    const m = await page.evaluate(s => window.gameEye.measure(s), SECS);
    step(`frames at ${N}`, m);
    await shot('19-battle-' + N);
    await page.evaluate(() => { const B = window.gameEye.battle(); B.input.cast = 0; });
    await page.waitForTimeout(300); await shot('20-battle-' + N + '-chain');
    // monster bands: Oathwild's own monster bodies baked into the army tiers
    for (const band of (arg('bands', 'goblins,dead') || '').split(',').filter(Boolean)) {
      await page.goto(`${base}?battle=300&band=${band}`);
      const t1 = Date.now(); await waitMode('battle', 300000); step(`${band} battle load ms`, Date.now() - t1);
      await page.evaluate(() => window.gameEye.app.giveOrder('charge')); await page.keyboard.down('KeyW').catch(() => {}); await page.waitForTimeout(3500); await page.keyboard.up('KeyW').catch(() => {});
      await shot('21-battle-' + band);
    }
    rec.frames = m; rec.soldiers = (await eye()).battle?.soldiers;
    rec.errors = errors; console.log(d.name, 'errors', errors.length, errors.slice(0, 8));
    out.push(rec);
    await ctx.close();
  }
} finally { await b.close(); }
writeFileSync(new URL('check.json', OUT), JSON.stringify(out, null, 1));

#!/usr/bin/env node
// R2 in a real browser, desktop and phone, played the way a person does (mouse, keys, taps): the wagon driven and
// unpacked, workers chosen, the build menu, a town hall placed with the mouse, a hut refused beside no road (its reason on
// the card), a road dragged, the hut beside it, a wall line with a gate, the town panel, a building's card; then a grown
// town (the empire bot, ?bot=instant) at the play zoom, close up, a street, a house fire, a comfort ring, an open gate.
// Zero console errors. Pictures in tests/shots/r2/. Takes the machine-wide heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r2-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part play|town]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PART = flag('--part', null);
const OUT = join(HERE, 'shots', 'r2'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 780, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const report = {};
const fail = [];
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const open = async (q = '') => {
      const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
      await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
      await page.waitForFunction(() => ['title', 'play'].includes(window.gameEye?.state().mode), null, { timeout: 240000 });
      await page.waitForTimeout(1500);
      return { ctx, page };
    };
    const card = page => page.locator('.cm-card').innerText();
    const tap = async (page, x, y) => { if (V.mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const R = report[V.id] = {};

    // ---------------------------------------------------------------- 1. from the wagon to a hut beside a road
    if (!PART || PART === 'play') {
      const { ctx, page } = await open();
      await shot(page, '01-title');
      await press(page, '[data-act=play]');
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      await page.waitForTimeout(1800);
      await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 4 }));
      check(await page.evaluate(() => { const a = window.crownmarch; return [...a.units.selected].some(id => a.units.byId.get(id)?.draw === 'wagon'); }), `${V.id}: the wagon is chosen at the start`);
      await shot(page, '02-wagon');
      // drive it: a right click (a tap on a phone) on open ground east of the Crossing
      const to = await page.evaluate(() => { const a = window.crownmarch, w = a.units.list.find(u => u && u.draw === 'wagon'); return a.screenOf([w.x + 18, w.z + 4]); });
      if (V.mobile) await page.touchscreen.tap(to[0], to[1]); else await page.mouse.click(to[0], to[1], { button: 'right' });
      await page.waitForTimeout(2500);
      // unpack: the U key (desktop) or the card's button
      if (V.mobile) await press(page, '[data-cmd=unpack]'); else await page.keyboard.press('KeyU');
      await page.waitForFunction(() => window.gameEye.state().units >= 15, null, { timeout: 15000 });
      await page.waitForTimeout(1200);
      await page.evaluate(() => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); a.jumpTo(w.x, w.z); a.cam.dist = 46; });
      await page.waitForTimeout(1500);
      await shot(page, '03-unpacked');
      check(/5\s*Workers/.test(await card(page)), `${V.id}: unpacked — 5 workers, 5 club men, 5 spear throwers chosen`);
      // choose the workers only, open the build menu
      await page.evaluate(() => { const a = window.crownmarch; a.select(new Set(a.units.list.filter(u => u && u.kind === 'worker').map(u => u.id))); });
      if (V.mobile) await press(page, '[data-cmd=menu-build]'); else await page.keyboard.press('KeyB');
      await page.waitForSelector('.cm-bgrid .cm-bcard img[src^="data:image"]', { timeout: 60000 });
      await page.waitForTimeout(600);
      await shot(page, '04-build-menu');
      check(await page.locator('.cm-bcard[data-build=tower] .cm-bwhat').innerText() === 'Opens in the Hearth Age', `${V.id}: the watch tower card says it opens in the Hearth Age`);
      check((await page.locator('.cm-bcard[data-build=hut] .cm-bwhat').innerText()).startsWith('Build a town hall first'), `${V.id}: the hut card says a town hall comes first`);
      // the town hall: pick, aim, place
      await press(page, '.cm-bcard[data-build=townhall]');
      const spot = await page.evaluate(() => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); return a.screenOf([w.x + 22, w.z + 2]); });
      if (V.mobile) { await page.touchscreen.tap(spot[0], spot[1]); await page.waitForTimeout(500); }
      else { await page.mouse.move(spot[0], spot[1]); await page.waitForTimeout(500); }
      await shot(page, '05-ghost-hall');
      if (V.mobile) await press(page, '[data-cmd=confirm]'); else await page.mouse.click(spot[0], spot[1]);
      await page.waitForFunction(() => window.gameEye.state().buildings >= 1, null, { timeout: 10000 });
      await page.waitForTimeout(1500);
      await shot(page, '06-hall-site');
      await page.waitForFunction(() => { const a = window.crownmarch; return [...a.town.buildings.values()].some(b => b.kind === 'townhall' && !b.site); }, null, { timeout: 60000 });
      const hall = await page.evaluate(() => { const b = [...window.crownmarch.town.buildings.values()].find(q => q.kind === 'townhall'); return { x: b.x, z: b.z, i0: b.i0, j0: b.j0 }; });
      await page.evaluate(h => { const a = window.crownmarch; a.jumpTo(h.x - 10, h.z + 8); a.cam.dist = 52; }, hall);
      await page.waitForTimeout(1200);
      await shot(page, '07-hall-built');
      // a hut away from any road: refused, with its reason on the card
      await page.evaluate(() => { const a = window.crownmarch; a.select(new Set(a.units.list.filter(u => u && u.kind === 'worker').map(u => u.id))); });
      if (V.mobile) await press(page, '[data-cmd=menu-build]'); else await page.keyboard.press('KeyB');
      await page.waitForSelector('.cm-bcard[data-build=hut]');
      await press(page, '.cm-bcard[data-build=hut]');
      // a spot a hut may not go for want of a road (asked of the page's mirror), the camera over it
      const far = await page.evaluate(async h => {
        const a = window.crownmarch, g = a.M.grid;
        for (let r = 4; r < 20; r++) for (let k = 0; k < 16; k++) {
          const i = h.i0 + Math.round(Math.cos(k / 8 * Math.PI) * r), j = h.j0 + Math.round(Math.sin(k / 8 * Math.PI) * r);
          if (a.town.check(a.empire, 0, 'hut', i, j).reason === 'Houses need a road beside them.') { const [x, z] = g.centre(g.idx(i, j)); a.jumpTo(x, z); await new Promise(res => setTimeout(res, 900)); return a.screenOf([x, z]); }
        }
        return a.screenCentre();
      }, hall);
      if (V.mobile) await page.touchscreen.tap(far[0], far[1]); else await page.mouse.move(far[0], far[1]);
      await page.waitForTimeout(600);
      const refused = await card(page);
      await shot(page, '08-hut-refused');
      check(refused.includes('Houses need a road beside them.'), `${V.id}: a hut beside no road shows its reason ("${refused.split('\n').slice(0, 2).join(' / ')}")`);
      check(await page.evaluate(() => window.gameEye.state().build?.ok === false), `${V.id}: the ghost is red (refused)`);
      if (V.mobile) await press(page, '[data-cmd=cancel]'); else await page.keyboard.press('Escape');
      // a road dragged from the hall's west side, then the hut beside it
      if (V.mobile) await press(page, '[data-cmd=menu-build]'); else await page.keyboard.press('KeyB');
      await page.waitForSelector('.cm-bcard[data-build=road]');
      await press(page, '.cm-bcard[data-build=road]');
      await page.evaluate(h => { const a = window.crownmarch; a.jumpTo(h.x - 10, h.z + 10); a.cam.dist = 56; }, hall);
      await page.waitForTimeout(1000);
      const a0 = await page.evaluate(h => window.crownmarch.screenOf([h.x - 10, h.z - 2]), hall), a1 = await page.evaluate(h => window.crownmarch.screenOf([h.x - 10, h.z + 22]), hall);
      if (V.mobile) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a0[0], y: a0[1], id: 1 }] });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a0[0] + (a1[0] - a0[0]) * k / 10, y: a0[1] + (a1[1] - a0[1]) * k / 10, id: 1 }] }); await page.waitForTimeout(30); }
        await page.waitForTimeout(300);
        await shot(page, '09-road-drag');
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(300);
        await press(page, '[data-cmd=confirm]');
      } else {
        await page.mouse.move(a0[0], a0[1]); await page.mouse.down();
        for (let k = 1; k <= 10; k++) { await page.mouse.move(a0[0] + (a1[0] - a0[0]) * k / 10, a0[1] + (a1[1] - a0[1]) * k / 10); await page.waitForTimeout(30); }
        await page.waitForTimeout(300);
        await shot(page, '09-road-drag');
        await page.mouse.up();
      }
      await page.waitForFunction(() => [...window.crownmarch.town.buildings.values()].filter(b => b.kind === 'road').length >= 5, null, { timeout: 10000 });
      await page.waitForTimeout(400);
      // the hut beside the road: allowed now
      await page.evaluate(() => { const a = window.crownmarch; a.select(new Set(a.units.list.filter(u => u && u.kind === 'worker').map(u => u.id))); a.builder.start('hut'); });
      const near = await page.evaluate(async h => {
        const a = window.crownmarch, g = a.M.grid;
        for (let r = 2; r < 12; r++) for (let k = 0; k < 16; k++) {
          const i = h.i0 - 2 + Math.round(Math.cos(k / 8 * Math.PI) * r), j = h.j0 + 3 + Math.round(Math.sin(k / 8 * Math.PI) * r);
          if (a.town.check(a.empire, 0, 'hut', i, j).ok) { const [x, z] = g.centre(g.idx(i, j)); a.jumpTo(x, z); await new Promise(res => setTimeout(res, 900)); return a.screenOf([x, z]); }
        }
        return a.screenCentre();
      }, hall);
      if (V.mobile) await page.touchscreen.tap(near[0], near[1]); else await page.mouse.move(near[0], near[1]);
      await page.waitForTimeout(500);
      check(await page.evaluate(() => window.gameEye.state().build?.ok === true), `${V.id}: a hut beside the road may go (${(await card(page)).split('\n')[1] || ''})`);
      await shot(page, '10-hut-ok');
      if (V.mobile) await press(page, '[data-cmd=confirm]'); else await page.mouse.click(near[0], near[1]);
      await page.waitForTimeout(400);
      // a wall line with a gate set into it, south of the hall
      await page.evaluate(h => { const a = window.crownmarch; a.select(new Set(a.units.list.filter(u => u && u.kind === 'worker').map(u => u.id))); a.builder.start('wall'); a.jumpTo(h.x, h.z + 30); a.cam.dist = 60; }, hall);
      await page.waitForTimeout(900);
      const w0 = await page.evaluate(h => window.crownmarch.screenOf([h.x - 22, h.z + 34]), hall), w1 = await page.evaluate(h => window.crownmarch.screenOf([h.x + 22, h.z + 34]), hall);
      if (!V.mobile) { await page.mouse.move(w0[0], w0[1]); await page.mouse.down(); for (let k = 1; k <= 10; k++) { await page.mouse.move(w0[0] + (w1[0] - w0[0]) * k / 10, w0[1] + (w1[1] - w0[1]) * k / 10); await page.waitForTimeout(25); } await shot(page, '11-wall-drag'); await page.mouse.up(); }
      else { await page.evaluate(() => { const a = window.crownmarch; a.builder.down(...a.screenOf([a.cam.x - 22, a.cam.z + 4])); a.builder.move(...a.screenOf([a.cam.x + 22, a.cam.z + 4])); }); await shot(page, '11-wall-drag'); await press(page, '[data-cmd=confirm]'); }
      await page.waitForTimeout(700);
      await page.evaluate(h => { const a = window.crownmarch; a.builder.start('gate'); a.builder.tap(...a.screenOf([h.x + 2, h.z + 34])); }, hall);
      await page.waitForTimeout(400);
      check(await page.evaluate(() => window.gameEye.state().build?.ok === true), `${V.id}: a gate may be set into the wall`);
      await page.evaluate(() => window.crownmarch.builder.confirm());
      await page.waitForTimeout(500);
      await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 12 }));
      await page.waitForFunction(() => [...window.crownmarch.town.buildings.values()].filter(b => b.kind === 'wall' && !b.site).length >= 6 && [...window.crownmarch.town.buildings.values()].some(b => b.kind === 'gate' && !b.site), null, { timeout: 120000 });
      await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      await page.evaluate(h => { const a = window.crownmarch; a.select(new Set()); a.jumpTo(h.x, h.z + 30); a.cam.dist = 42; a.cam.yaw = -0.4; }, hall);
      await page.waitForTimeout(1800);
      await shot(page, '12-wall-gate');
      // the town panel (T / the Town button) and the hall's card
      if (V.mobile) await press(page, '[data-tool=town]'); else await page.keyboard.press('KeyT');
      await page.waitForSelector('.cm-tp');
      await page.waitForTimeout(500);
      await shot(page, '13-town-panel');
      const tp = await page.locator('.cm-tp').innerText();
      check(/Rations/.test(tp) && /Tax/.test(tp) && /Industry/.test(tp) && /Next tick/.test(tp), `${V.id}: the town panel shows rations, tax, the work split and the next tick`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      if (await page.locator('.uk-shade').count()) await page.locator('.uk-x').first().click();
      const hs = await page.evaluate(h => window.crownmarch.screenOf([h.x, h.z]), hall);
      await page.evaluate(h => { const a = window.crownmarch; a.jumpTo(h.x, h.z); }, hall);
      await page.waitForTimeout(700);
      const hs2 = await page.evaluate(h => window.crownmarch.screenOf([h.x, h.z]), hall);
      await tap(page, hs2[0], hs2[1]);
      await page.waitForTimeout(500);
      await shot(page, '14-hall-card');
      check(/Train (a )?[Ww]orker/.test(await card(page)) && /Enter the Hearth Age/.test(await card(page)), `${V.id}: the town hall's card trains workers and reaches the next age`);
      void hs;
      R.play = await page.evaluate(() => ({ state: window.gameEye.state().empire, buildings: window.gameEye.state().buildings }));
      await ctx.close();
    }

    // ---------------------------------------------------------------- 2. a grown town (the empire bot)
    if (!PART || PART === 'town') {
      const { ctx, page } = await open('?play=1&bot=instant&speed=8');
      await page.waitForFunction(() => { const s = window.gameEye.state(); return s.mode === 'play' && s.buildings >= 90 && s.empire?.people >= 2000; }, null, { timeout: 300000, polling: 2000 });
      await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      const hall = await page.evaluate(() => { const b = [...window.crownmarch.town.buildings.values()].find(q => q.kind === 'townhall'); return [b.x, b.z]; });
      const view = async (name, dx, dz, dist, yaw, pitch = null) => { await page.evaluate(([x, z, d, y, p]) => { const a = window.crownmarch; a.select(new Set()); a.chooseBuilding(null); a.jumpTo(x, z); a.cam.dist = d; a.cam.yaw = y; a.cam.pitchDeg = p; }, [hall[0] + dx, hall[1] + dz, dist, yaw, pitch]); await page.waitForTimeout(2200); await shot(page, name); };
      await view('20-town-play', 0, 6, V.mobile ? 105 : 70, -0.55);
      await view('21-town-wide', 0, 0, 160, -0.8);
      await view('22-street', 30, -2, 30, -1.57, 50);
      await view('23-town-close', -6, 10, 30, -0.3);
      // a house fire and its crew
      await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'fire', seat: 0 }));
      await page.waitForFunction(() => window.crownmarch.tv.stats().fires >= 1, null, { timeout: 10000 }).catch(() => {});
      check(await page.evaluate(() => window.crownmarch.tv.stats().fires >= 1), `${V.id}: a house fire burns (flames and smoke)`);
      await page.evaluate(() => { const a = window.crownmarch, f = a.tv.fireAt(); if (f) { a.jumpTo(f[0], f[1]); a.cam.dist = 40; } });
      await page.waitForTimeout(1800);
      await shot(page, '24-house-fire');
      // a comfort building's reach (the campfire) and an open gate
      await page.evaluate(() => { const a = window.crownmarch; const b = [...a.town.buildings.values()].find(q => q.kind === 'campfire' && !q.site); a.jumpTo(b.x, b.z); a.cam.dist = 95; a.chooseBuilding(b); });
      await page.waitForTimeout(1800);
      await shot(page, '25-comfort-ring');
      check(/Houses within 33/.test(await card(page)), `${V.id}: the campfire's card says how far its comfort reaches`);
      const gate = await page.evaluate(() => { const a = window.crownmarch; const b = [...a.town.buildings.values()].find(q => q.kind === 'gate' && !q.site); a.chooseBuilding(b); a.jumpTo(b.x, b.z); a.cam.dist = 34; a.cam.yaw = 0.3; const w = a.units.list.filter(u => u && u.kind === 'clubman'); a.units.order(w.map(u => u.id), b.x + (b.gate.axis === 'x' ? 30 : 0), b.z + (b.gate.axis === 'z' ? 30 : 0)); return { x: b.x, z: b.z }; });
      await page.waitForFunction(() => { const a = window.crownmarch; return [...a.town.buildings.values()].some(q => q.kind === 'gate' && q.gate?.open); }, null, { timeout: 90000 }).catch(() => {});
      await page.waitForTimeout(1200);
      await shot(page, '26-gate-open');
      check(await page.evaluate(() => [...window.crownmarch.town.buildings.values()].some(q => q.kind === 'gate' && q.gate?.open)), `${V.id}: a gate opens as your soldiers come`);
      void gate;
      R.town = await page.evaluate(() => ({ state: window.gameEye.state().empire, buildings: window.gameEye.state().buildings, stats: { town: window.gameEye.stats().town, folk: window.gameEye.stats().folk, draws: window.gameEye.stats().draws, triangles: window.gameEye.stats().triangles } }));
      await ctx.close();
    }
    R.errors = errors;
    check(!errors.length, `${V.id}: no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ report, fail }, null, 1));
console.log(fail.length ? `${fail.length} FAILED` : 'all checks passed');
if (fail.length) process.exitCode = 1;

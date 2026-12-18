#!/usr/bin/env node
// R9 in a real browser, desktop and phone: the late ages. A Bright Age town (every tech line at 10, a Star Furnace for
// power): the new soldiers close up in their four sets with their guns, every new machine close up and at the play zoom
// (tanks, guns, walkers, rotorcraft, jets, bombers, the satellite, walking bombs), the new buildings and the fifteen new
// towers, walls and gates of all five tiers side by side, the Advanced Lab's card with a tech tier still shut, the Star
// Tower's card → Launch → the spot → the warning rings → the burst, the Rift Engine's rift, a late battle with tanks and
// aircraft. Zero console errors, no sideways scroll. Pictures in tests/shots/r9/. Browsers take the heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r9-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part units,machines,buildings,cards,wonders,battle]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null;
const OUT = join(HERE, 'shots', 'r9'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);
const SOLDIERS = [['commando', 'fieldgrey'], ['commando2', 'fieldgrey'], ['medic', 'fieldgrey'], ['trooper', 'strikeline'], ['trooper2', 'strikeline'], ['sniper', 'strikeline'], ['medic2', 'strikeline'],
  ['lasersoldier', 'vanguard'], ['knight', 'vanguard'], ['mortar', 'vanguard'], ['assassin3', 'shadeweave'], ['shadowblade', 'shadeweave'], ['ghost', 'shadeweave']];
const MACHINES = ['smalltank', 'swifttank', 'tank', 'assaulttank', 'flaktank', 'fieldgun', 'fieldgun2', 'holycannon', 'artillery', 'longgun', 'raytank', 'lasertank', 'walker1', 'walker2', 'walker3', 'destroyer',
  'rotorscout', 'heli', 'heli2', 'bomberheli', 'bomberheli2', 'skyscout', 'fighter1', 'fighter2', 'fighter3', 'rocketflyer', 'bomber', 'greatbomber', 'starflyer', 'shadeflyer', 'satellite', 'sparker', 'bombwalker'];
const BUILDINGS = ['factory', 'advlab', 'sparkworks', 'bombworks', 'airfield', 'robotics', 'lighttower', 'nuclearplant', 'solarplant', 'fusionplant', 'startower', 'riftengine'];
const TOWERS = ['gatling', 'machinegun', 'whirlwind', 'cannontower', 'rocketry', 'lasertower', 'implosion', 'concussion', 'concussion2', 'stormcoil', 'stormcoil2', 'stormcoil3', 'skyguard', 'aatower', 'flaktower'];

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const R = report[V.id] = {};
    const open = async (q = '') => {
      const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
      await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
      await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
      await page.waitForTimeout(1500);
      return { ctx, page };
    };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (page, f, a) => page.evaluate(f, a);
    const test = (page, m) => page.evaluate(m => window.crownmarch.units.test(m), m);
    const cmd = (page, m) => page.evaluate(m => window.crownmarch.units.cmd(0, m), m);
    const look = (page, x, z, dist = 70, yaw = null, pitch = null) => ev(page, ([x, z, d, y, p]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; if (p != null && 'pitch' in a.cam) a.cam.pitch = p; }, [x, z, dist, yaw, pitch]);
    const pickB = async (page, id) => { await page.waitForFunction(id => !!window.crownmarch.town.buildings.get(id), id, { timeout: 15000 }).catch(() => {}); await ev(page, id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.chooseBuilding(b); }, id); await page.waitForTimeout(400); };
    const noScroll = async (page, what) => { const w = await ev(page, () => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${V.id}: no sideways scroll (${what}: ${w})`); };
    /** A Bright Age town: unpacked, the hall, every tech line at 10, a Star Furnace (50 power), the field east of the Crossing. */
    const lateTown = async page => {
      await cmd(page, { t: 'unpack' });
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0, events: 0 } });
      const c = await ev(page, () => window.crownmarch.M.places.crossing.at), F = { x: c[0] + 70, z: c[1] + 40 };
      const hall = await test(page, { what: 'raise', kind: 'steelhall', x: F.x - 70, z: F.z, age: 20 });
      await test(page, { what: 'levels', lv: { towers: 10, infantry: 10, machines: 10, flight: 10, destruction: 10 } });
      for (let k = 0; k < 3; k++) await test(page, { what: 'raise', kind: 'fusionplant', x: F.x - 110, z: F.z - 30 + k * 20 });
      await ev(page, () => { window.crownmarch.select(new Set()); window.crownmarch.chooseBuilding(null); });
      return { F, hall };
    };

    // ---------------------------------------------------------------- 1. the soldiers (four sets, their guns) close up
    if (want('units')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      const ids = [];
      for (const [k, [kind]] of SOLDIERS.entries()) ids.push(...await test(page, { what: 'spawn', kind, n: 1, x: F.x + (k % 7) * 2.6, z: F.z + Math.floor(k / 7) * 3.6, seatOf: 0 }));
      // every kind baked first (no stand-ins in the pictures), then chosen: the full bodies
      await ev(page, ks => window.crownmarch.units.prewarm(ks, 0), SOLDIERS.map(s => s[0]));
      await page.waitForFunction(ks => ks.every(k => window.crownmarch.units.army.has(k + '|seat0')), SOLDIERS.map(s => s[0]), { timeout: 180000, polling: 1000 }).catch(() => {});
      await ev(page, ids => window.crownmarch.select(new Set(ids)), ids);
      await page.waitForTimeout(6000);
      await look(page, F.x + 8, F.z + 2, V.mobile ? 13 : 11, 0.35);
      await page.waitForTimeout(2500);
      await shot(page, '01-soldiers-close');
      await look(page, F.x + 8, F.z + 2, V.mobile ? 13 : 11, Math.PI + 0.35);
      await page.waitForTimeout(1500);
      await shot(page, '02-soldiers-back');
      await ev(page, () => window.crownmarch.select(new Set()));
      await look(page, F.x + 8, F.z + 2, V.mobile ? 60 : 55, 0.35);
      await page.waitForTimeout(2500);
      await shot(page, '03-soldiers-play');
      // a card of one: its numbers and abilities
      await ev(page, id => window.crownmarch.select(new Set([id])), ids[7]);
      await page.waitForTimeout(800);
      await shot(page, '04-laser-soldier-card');
      await noScroll(page, 'a soldier card');
      R.units = ids.length;
      await ctx.close();
    }
    // ---------------------------------------------------------------- 2. the machines close up and at the play zoom
    if (want('machines')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      const ids = {};
      for (const [k, kind] of MACHINES.entries()) ids[kind] = (await test(page, { what: 'spawn', kind, n: 1, x: F.x + (k % 8) * 12, z: F.z + Math.floor(k / 8) * 14, seatOf: 0 }))[0];
      await page.waitForTimeout(5000);
      for (let row = 0; row < Math.ceil(MACHINES.length / 8); row++) {
        await look(page, F.x + 42, F.z + row * 14, V.mobile ? 48 : 40, 0.5);
        await page.waitForTimeout(2200);
        await shot(page, `1${row}-machines-row${row + 1}`);
      }
      // a few close-ups (the strategy camera at its nearest)
      for (const kind of ['tank', 'walker3', 'heli2', 'fighter2', 'bomber', 'raytank', 'fieldgun2', 'sparker']) {
        const k = MACHINES.indexOf(kind);
        await look(page, F.x + (k % 8) * 12, F.z + Math.floor(k / 8) * 14, kind === 'bomber' ? 26 : 14, 0.7);
        await page.waitForTimeout(1500);
        await shot(page, `15-close-${kind}`);
      }
      await look(page, F.x + 42, F.z + 24, V.mobile ? 120 : 110, 0.5);
      await page.waitForTimeout(1500);
      await shot(page, '16-machines-far');
      const st = await ev(page, () => window.crownmarch.tv?.stats?.().machines || null);
      R.machines = st; check(st && st.kinds >= 10, `${V.id}: the machines drawn instanced (${JSON.stringify(st)})`);
      await ctx.close();
    }
    // ---------------------------------------------------------------- 3. the buildings, towers, walls of five tiers
    if (want('buildings')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      const bs = {};
      for (const [k, kind] of BUILDINGS.entries()) bs[kind] = await test(page, { what: 'raise', kind, x: F.x + (k % 4) * 16, z: F.z + Math.floor(k / 4) * 16 });
      for (const [k, kind] of TOWERS.entries()) await test(page, { what: 'raise', kind, x: F.x + (k % 8) * 8, z: F.z + 56 + Math.floor(k / 8) * 10 });
      // walls: five rows of five cells, one tier each, a gate in each
      for (let t = 1; t <= 5; t++) for (let i = 0; i < 5; i++) await test(page, { what: 'raise', kind: i === 2 ? (t === 1 ? 'gate' : 'gate' + t) : (t === 1 ? 'wall' : 'wall' + t), x: F.x + 4 + i * 4, z: F.z - 16 - (t - 1) * 8 });
      await page.waitForTimeout(6000);
      for (let row = 0; row < 3; row++) { await look(page, F.x + 24, F.z + row * 16, V.mobile ? 80 : 65, 0.6); await page.waitForTimeout(2000); await shot(page, `2${row}-buildings-row${row + 1}`); }
      await look(page, F.x + 28, F.z + 61, V.mobile ? 85 : 70, 0.6); await page.waitForTimeout(2000); await shot(page, '23-towers');
      await look(page, F.x + 12, F.z + 56, 26, 0.8); await page.waitForTimeout(1500); await shot(page, '24-towers-close-a');
      await look(page, F.x + 44, F.z + 56, 26, 0.8); await page.waitForTimeout(1500); await shot(page, '25-towers-close-b');
      await look(page, F.x + 20, F.z + 66, 26, 0.8); await page.waitForTimeout(1500); await shot(page, '25b-towers-close-c');
      await look(page, F.x + 12, F.z - 32, V.mobile ? 60 : 50, 0.9); await page.waitForTimeout(2000); await shot(page, '26-wall-tiers');
      await look(page, F.x + 12, F.z - 44, 24, 0.5); await page.waitForTimeout(1500); await shot(page, '26b-wall-tiers-close');
      for (const kind of ['startower', 'riftengine', 'airfield', 'fusionplant']) { const b = bs[kind]; if (!b) continue; await look(page, b.x, b.z, 26, 0.9); await page.waitForTimeout(1500); await shot(page, `27-close-${kind}`); }
      check(Object.values(bs).every(Boolean), `${V.id}: every late building raised (${Object.entries(bs).filter(([, b]) => !b).map(([k]) => k).join(', ') || 'all'})`);
      await ctx.close();
    }
    // ---------------------------------------------------------------- 4. cards: the Advanced Lab with a tier shut, a wall's next tier for all
    if (want('cards')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      await test(page, { what: 'levels', lv: { infantry: 4, machines: 6, flight: 2 } });
      const lab = await test(page, { what: 'raise', kind: 'advlab', x: F.x, z: F.z });
      await look(page, lab.x, lab.z, 40, 0.8); await pickB(page, lab.id); await page.waitForTimeout(1200);
      await shot(page, '30-advlab-card');
      const txt = await ev(page, () => document.querySelector('#hud')?.innerText || '');
      check(/Needs Infantry Drill 5/.test(txt), `${V.id}: the Ghost Marksman waits for Infantry Drill 5, said on its button`);
      await noScroll(page, 'the Advanced Lab card');
      const w = []; for (let i = 0; i < 4; i++) w.push(await test(page, { what: 'raise', kind: 'wall4', x: F.x + 30 + i * 4, z: F.z }));
      await pickB(page, w[0].id); await page.waitForTimeout(800);
      await shot(page, '31-steel-wall-card');
      const t2 = await ev(page, () => document.querySelector('#hud')?.innerText || '');
      check(/Energy Wall/.test(t2) && /All 4 Steel Walls/.test(t2), `${V.id}: a Steel Wall offers the Energy Wall, for all four at once`);
      await ctx.close();
    }
    // ---------------------------------------------------------------- 5. the wonders: the Star Tower's card, the aim, the warning, the burst; a rift
    if (want('wonders')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      const star = await test(page, { what: 'raise', kind: 'startower', x: F.x - 50, z: F.z + 50 });
      const target = { x: F.x + 6, z: F.z + 4 };            // (the open meadow east of the Crossing, 75 m from the tower)
      await test(page, { what: 'spawn', kind: 'rebel_fighter', n: 20, x: target.x, z: target.z, seatOf: -1 });
      await look(page, star.x, star.z, 40, 0.8); await pickB(page, star.id); await page.waitForTimeout(1500);
      await shot(page, '40-star-tower-card');
      await press(page, '[data-cmd=wonder]');
      await page.waitForTimeout(500);
      await shot(page, '41-star-tower-aim');
      await noScroll(page, 'the Star Tower card');
      // the spot: as a tap on the ground does (the aim is the page's)
      await look(page, target.x, target.z, V.mobile ? 150 : 130, 0.8);
      await page.waitForTimeout(800);
      await ev(page, ([x, z]) => window.crownmarch.wonderAtXZ?.(x, z), [target.x, target.z]);
      await ev(page, () => window.crownmarch.chooseBuilding(null));
      await page.waitForTimeout(1600);
      await shot(page, '42-star-warning');
      await page.waitForFunction(() => !window.crownmarch.units.list.some(r => r && r.kind === 'falling_star' && !r.dead), null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(350);
      await shot(page, '43-star-burst');
      await page.waitForTimeout(1500);
      await shot(page, '44-star-after');
      // the Rift Engine
      const rift = await test(page, { what: 'raise', kind: 'riftengine', x: F.x - 50, z: F.z - 50 });
      await test(page, { what: 'spawn', kind: 'rebel_fighter', n: 15, x: target.x - 10, z: target.z + 40, seatOf: -1 });
      const r = await cmd(page, { t: 'rift', id: rift.id, at: [target.x - 10, target.z + 40] });
      check(r?.ok, `${V.id}: the Rift Engine opens a rift (${r?.reason || 'ok'})`);
      await ev(page, () => window.crownmarch.chooseBuilding(null)); await look(page, target.x - 10, target.z + 40, V.mobile ? 90 : 75, 0.8);
      await page.waitForTimeout(3500); await shot(page, '45-rift');
      await page.waitForTimeout(4000); await shot(page, '46-rift-late');
      await ctx.close();
    }
    // ---------------------------------------------------------------- 6. a late battle: tanks, aircraft, troopers, the new towers
    if (want('battle')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const { F } = await lateTown(page);
      for (const [k, kind] of ['gatling', 'cannontower', 'stormcoil', 'flaktower'].entries()) await test(page, { what: 'raise', kind, x: F.x - 8, z: F.z - 18 + k * 12 });
      const mine = [];
      for (const [kind, n, dz] of [['tank', 6, -14], ['lasertank', 4, -6], ['walker2', 4, 2], ['heli2', 5, 8], ['fighter2', 4, 14], ['trooper', 16, 20], ['lasersoldier', 12, 26]]) mine.push(...await test(page, { what: 'spawn', kind, n, x: F.x - 22, z: F.z + dz - 10, seatOf: 0 }));
      const foes = [];
      for (const [kind, n, dz, seat] of [['troll', 12, -10, -3], ['rebel_fighter', 30, 4, -1], ['keep_soldier', 20, 14, -2]]) foes.push(...await test(page, { what: 'spawn', kind, n, x: F.x + 26, z: F.z + dz - 6, seatOf: seat }));
      await test(page, { what: 'tough', k: 40 });
      await ev(page, ([a, b, x, z]) => { const U = window.crownmarch.units; U.order(a, x + 20, z, 'amove'); U.order(b, x - 20, z, 'amove'); }, [mine, foes, F.x, F.z]);
      await look(page, F.x, F.z, V.mobile ? 75 : 65, 0.5);
      await page.waitForTimeout(7000); await shot(page, '50-battle');
      await look(page, F.x, F.z, 30, 0.9); await page.waitForTimeout(2500); await shot(page, '51-battle-close');
      await ctx.close();
    }
    check(!errors.length, `${V.id}: no console errors (${errors.length})${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`);
    R.errors = errors;
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ fail, report }, null, 1));
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
process.exitCode = fail.length ? 1 : 0;

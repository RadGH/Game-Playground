#!/usr/bin/env node
// R12 in a real browser, desktop and phone: the polish list, each as a picture to look at.
//   difficulty — Play → Play as: the difficulty lines in player words (no "the map")
//   obelisk    — the Black Obelisk glowing (halos up its height, a beam, the rune ring) over the grass
//   camp       — a Builder's whole camp pitched: no grass through its pieces
//   units      — riders and battle priests close (framed on them, not foot soldiers); gunners firing at the play zoom (guns
//                baked a third bigger); the Vanguard sets of two seats chosen close (each side's colour on the shoulder
//                plates in the full-body tier) and the grass lower round their boots
//   town       — a bot-built town grown a while: houses of different looks, huts with yards along the streets
//   sound      — the Sound Lab loads on the first tap and the Sound setting is there
// Zero console errors, no sideways scroll. Pictures in tests/shots/r12/. Browsers take the heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r12-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part difficulty,obelisk,camp,units,town,sound] [--tag after]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null, TAG = flag('--tag', 'after');
const OUT = join(HERE, 'shots', 'r12'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const R = report[V.id] = {};
    const context = () => browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
    const watch = page => { page.on('pageerror', e => errors.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); }); };
    const open = async (q = '', mode = 'play') => {
      const ctx = await context(); const page = await ctx.newPage(); watch(page);
      await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
      await page.waitForFunction(m => window.gameEye?.state().mode === m, mode, { timeout: 300000 });
      await page.waitForTimeout(1500);
      return { ctx, page };
    };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}${TAG === 'after' ? '' : '-' + TAG}.png`) });
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (page, f, a) => page.evaluate(f, a);
    const test = (page, m) => page.evaluate(m => window.crownmarch.units.test(m), m);
    const look = (page, x, z, dist = 60, yaw = null) => ev(page, ([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const until = (page, f, a, ms = 30000) => page.waitForFunction(f, a, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
    const noScroll = async (page, what) => { const w = await ev(page, () => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${V.id}: no sideways scroll (${what}: ${w})`); };
    const field = page => ev(page, () => { const c = window.crownmarch.M.places.crossing.at; return { x: c[0] + 70, z: c[1] + 40 }; });
    const baked = (page, kinds, seat = 0) => page.waitForFunction(([ks, s]) => ks.every(k => window.crownmarch.units.army.has(k + '|seat' + s)), [kinds, seat], { timeout: 180000, polling: 1000 }).catch(() => {});

    // ---------------------------------------------------------------- the difficulty lines (Play → Play as)
    if (want('difficulty')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}`, 'title');
      await press(page, '[data-act=play]');
      await page.waitForSelector('.cm-playas', { timeout: 20000 }); await page.waitForTimeout(600);
      const txt = await ev(page, () => document.querySelector('.cm-playas')?.innerText || '');
      check(!/\bthe (old )?map\b/i.test(txt), `${V.id}: Play as says nothing of "the map"`);
      await shot(page, '01-play-as-difficulty');
      // every level's line, in turn
      const lines = await ev(page, async () => { const out = []; for (const b of document.querySelectorAll('.cm-playas [data-diff], .cm-playas [data-lv]')) { b.click(); await new Promise(r => setTimeout(r, 80)); out.push(document.querySelector('.cm-playas')?.innerText || ''); } return out; });
      check(lines.every(t => !/\bthe (old )?map\b/i.test(t)), `${V.id}: no difficulty line mentions "the map" (${lines.length} looked at)`);
      await noScroll(page, 'play as'); await ctx.close();
    }

    // ---------------------------------------------------------------- the Black Obelisk
    if (want('obelisk')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await test(page, { what: 'tune', values: { grace: 0, waves: 0 } });
      await test(page, { what: 'roll', n: 3 });
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 6 }));
      const up = await until(page, () => !!window.crownmarch.empire?.happen?.obelisk, null, 90000);
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      check(up, `${V.id}: a Black Obelisk rises`);
      const o = await ev(page, () => window.crownmarch.empire?.happen?.obelisk);
      if (o) {
        await ev(page, () => window.crownmarch.windows.closeAll());
        await look(page, o.at[0], o.at[1], V.mobile ? 58 : 52, 2.4); await page.waitForTimeout(6000);
        await shot(page, '02-obelisk');
        await look(page, o.at[0], o.at[1], V.mobile ? 30 : 24, 2.4); await page.waitForTimeout(2500);
        await shot(page, '03-obelisk-close');
      }
      await ctx.close();
    }

    // ---------------------------------------------------------------- a Builder's camp: no grass through it
    if (want('camp')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1&hero=cleric:builder`);
      await until(page, () => window.gameEye.state().hero, null, 60000);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0, events: 0 } });
      const F0 = await field(page), F = { x: F0.x - 30, z: F0.z + 30 };
      const hero = await ev(page, () => window.gameEye.state().hero);
      const spots = { kit_hideout: [0, 0], kit_forge: [12, 0], kit_fire: [0, 12], kit_library: [-12, 0], kit_temple: [-12, 12], kit_tower1: [12, 12], kit_crate: [0, -12] };
      for (const [k, [dx, dz]] of Object.entries(spots)) { await test(page, { what: 'place', id: hero.id, x: F.x + dx, z: F.z + dz }); await page.waitForTimeout(500); const r = await test(page, { what: 'pitch', item: k }); if (!Array.isArray(r)) console.log('  pitch', k, JSON.stringify(r)); }
      await test(page, { what: 'place', id: hero.id, x: F.x + 4, z: F.z - 18 });
      const n = await ev(page, () => [...window.crownmarch.town.buildings.values()].filter(b => b.kind.startsWith('camp_')).length);
      check(n >= 6, `${V.id}: a whole camp stands (${n} pieces)`);
      await ev(page, () => window.crownmarch.windows.closeAll());
      await look(page, F.x, F.z + 4, V.mobile ? 40 : 32, 0.6); await page.waitForTimeout(4000);
      await shot(page, '04-camp-grass');
      await look(page, F.x - 10, F.z + 10, V.mobile ? 20 : 16, 0.9); await page.waitForTimeout(2500);
      await shot(page, '05-camp-temple-close');
      await ctx.close();
    }

    // ---------------------------------------------------------------- the soldiers: riders and priests, guns at play zoom, the Vanguard close
    if (want('units')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      const F = await field(page);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0, events: 0 } });
      await test(page, { what: 'raise', kind: 'townhall', x: F.x - 60, z: F.z, age: 20 });
      await test(page, { what: 'levels', lv: { infantry: 10, machines: 10, towers: 10 } });
      // 1. riders and battle priests in one knot, nobody else near
      const RP = ['horseman', 'cavalier', 'cavalier2', 'horsearcher', 'horsearcher2', 'priest', 'priest2'];
      const rp = []; for (const [k, kind] of RP.entries()) rp.push(...await test(page, { what: 'spawn', kind, n: 1, x: F.x + (k % 4) * 3.6, z: F.z + Math.floor(k / 4) * 4.2, seatOf: 0 }));
      await ev(page, ks => window.crownmarch.units.prewarm(ks, 0), RP); await baked(page, RP);
      await ev(page, ids => window.crownmarch.select(new Set(ids)), rp);
      await ev(page, () => { window.crownmarch.tuning.camMinDist = 6; });
      await look(page, F.x + 5.4, F.z + 2, V.mobile ? 20 : 14, 0.2); await page.waitForTimeout(5000);
      await shot(page, '06-riders-priests-close');
      // 2. gunners firing at a tough creep, at the play zoom (baked / cards: the guns read)
      const G0 = { x: F.x + 40, z: F.z };
      const GK = ['musketeer', 'musketeer2', 'sharpshooter', 'trooper', 'sniper', 'lasersoldier'];
      const gun = []; for (const [k, kind] of GK.entries()) gun.push(...await test(page, { what: 'spawn', kind, n: 3, x: G0.x + k * 3.2, z: G0.z, seatOf: 0 }));
      await ev(page, ks => window.crownmarch.units.prewarm(ks, 0), GK); await baked(page, GK);
      const foe = (await test(page, { what: 'spawn', kind: 'goblin_boss', n: 1, x: G0.x + 8, z: G0.z - 24, seatOf: -3 }))[0];
      await test(page, { what: 'tough', ids: [foe], k: 1000 });
      await ev(page, ([g, t]) => window.crownmarch.units.attack(g, t), [gun, foe]);
      await ev(page, () => window.crownmarch.select(new Set()));
      await look(page, G0.x + 8, G0.z - 6, 70, 0); await page.waitForTimeout(4000);
      await shot(page, '07-guns-play-zoom');
      await look(page, G0.x + 8, G0.z - 4, 34, 0); await page.waitForTimeout(2500);
      await shot(page, '08-guns-mid');
      // 3. the Vanguard of two seats close: each side's colour on the shoulder plates (full bodies)
      const V0 = { x: F.x - 20, z: F.z + 30 };
      const van = [...await test(page, { what: 'spawn', kind: 'lasersoldier', n: 2, x: V0.x, z: V0.z, seatOf: 0 }), ...await test(page, { what: 'spawn', kind: 'knight', n: 1, x: V0.x + 2.5, z: V0.z, seatOf: 0 })];
      const other = await ev(page, () => window.crownmarch.seats?.length > 1 ? 1 : null);
      if (other != null) van.push(...await test(page, { what: 'spawn', kind: 'lasersoldier', n: 2, x: V0.x + 5, z: V0.z, seatOf: other }));
      await ev(page, ks => window.crownmarch.units.prewarm(ks, 0), ['lasersoldier', 'knight']); await baked(page, ['lasersoldier', 'knight']);
      await ev(page, ids => window.crownmarch.select(new Set(ids)), van);
      await look(page, V0.x + 2.5, V0.z + 1, V.mobile ? 13 : 10, 0.3); await page.waitForTimeout(6000);
      await shot(page, '09-vanguard-close');
      R.near = await ev(page, () => window.crownmarch.units.army.stats?.()?.near ?? null);
      check(R.near == null || R.near > 0, `${V.id}: the chosen Vanguard drawn as full bodies (near ${R.near})`);
      await ev(page, () => { window.crownmarch.tuning.camMinDist = 22; });
      await noScroll(page, 'units'); await ctx.close();
    }

    // ---------------------------------------------------------------- a bot-built town: house looks, yards
    if (want('town')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1&bot=1&speed=12`);
      await test(page, { what: 'tune', values: { grace: 1e6, waves: 0, events: 0 } });
      await page.waitForFunction(() => { const a = window.crownmarch; return [...a.town.buildings.values()].filter(b => b.seat === 0 && b.house && !b.site).length >= 24 && (a.empire?.age || 1) >= 5; }, null, { timeout: 300000, polling: 2000 }).catch(() => {});
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      const hall = await ev(page, () => { const b = [...window.crownmarch.town.buildings.values()].find(b => b.seat === 0 && /hall/.test(b.kind)); return b ? [b.x, b.z] : null; });
      R.houses = await ev(page, () => { const c = {}; for (const b of window.crownmarch.town.buildings.values()) if (b.seat === 0 && b.house) c[b.house.tier || 0] = (c[b.house.tier || 0] || 0) + 1; return c; });
      if (hall) {
        await look(page, hall[0] + 22, hall[1] + 4, V.mobile ? 56 : 46, 0.7); await page.waitForTimeout(5000);
        await shot(page, '10-town-street');
        await look(page, hall[0] + 14, hall[1] + 26, V.mobile ? 40 : 30, 2.1); await page.waitForTimeout(3500);
        await shot(page, '11-town-houses');
        await look(page, hall[0], hall[1], 110, 0.7); await page.waitForTimeout(3500);
        await shot(page, '12-town-wide');
      }
      check(!!hall, `${V.id}: the bot built a town (houses by tier ${JSON.stringify(R.houses)})`);
      await ctx.close();
    }

    // ---------------------------------------------------------------- sound: loads on the first tap; the setting
    if (want('sound')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}`, 'title');
      await press(page, '[data-act=settings]'); await page.waitForTimeout(800);
      check(await ev(page, () => !!document.querySelector('[data-set=sound]')), `${V.id}: Settings has Sound (Off / Low / Medium / Full)`);
      await shot(page, '13-settings-sound');
      const ready = await until(page, () => window.crownmarch.sound?.ready, null, 15000);
      check(ready, `${V.id}: the Sound Lab loaded after the first tap`);
      await ctx.close();
    }

    check(errors.length === 0, `${V.id}: no console errors (${errors.slice(0, 3).join(' | ')})`);
    R.errors = errors;
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, `report-${TAG}.json`), JSON.stringify({ fail, report }, null, 1));
console.log(fail.length ? `\n${fail.length} FAILED:\n  ` + fail.join('\n  ') : '\nall passed');
process.exitCode = fail.length ? 1 : 0;

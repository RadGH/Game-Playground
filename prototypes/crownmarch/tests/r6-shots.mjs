#!/usr/bin/env node
// R6 in a real browser, desktop and phone, played the way a person does where it matters (taps and clicks on the hero
// chooser, the hero's card, his window, the shops, the camp's windows): the chooser (class and way), the hero's card and
// window (sheet, skills book, bag), the trader town's shops (buy, the slot rule, sell) and the Captain (a General's band,
// Call to Arms), the Builder's camp (a kit put together and pitched, the forge forging, the temple, the tower raised),
// things on the ground picked up, and every class casting its skills on a pack of creeps with the Spell Kit's looks.
// Zero console errors. Pictures in tests/shots/r6/. Browsers take the machine-wide heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r6-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part choose,shop,mercs,camp,cast,ground]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null;
const CLASSES = flag('--classes', 'warrior,ranger,necromancer,monk,cleric,wizard,trader').split(',');
const OUT = join(HERE, 'shots', 'r6'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);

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
      await page.waitForFunction(() => ['title', 'play'].includes(window.gameEye?.state().mode), null, { timeout: 300000 });
      await page.waitForTimeout(1200);
      return { ctx, page };
    };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (page, f, a) => page.evaluate(f, a);
    const test = (page, m) => page.evaluate(m => window.crownmarch.units.test(m), m);
    const hero = page => ev(page, () => window.gameEye.state().hero);
    const look = (page, x, z, dist = 70, yaw = null) => ev(page, ([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const settle = (page, ms = 1800) => page.waitForTimeout(ms);
    const closeWins = page => ev(page, () => window.crownmarch.windows.closeAll());
    const chooseHero = page => ev(page, () => window.crownmarch.chooseHero());
    const until = (page, f, a, ms = 15000) => page.waitForFunction(f, a, { timeout: ms, polling: 250 }).catch(() => {});
    const place = async (page, x, z) => { const h = await hero(page); await test(page, { what: 'place', id: h.id, x, z }); await settle(page, 700); };
    const level = (page, n) => test(page, { what: 'xp', n });
    const W = await (async () => { const { ctx, page } = await open('?q=low'); const t = await ev(page, () => ({ towns: window.crownmarch.M.places.towns.map(t => t.at), c: window.crownmarch.M.places.crossing.at })); await ctx.close(); return t; })();
    const field = { x: W.c[0] + 70, z: W.c[1] + 40 };

    // ---------------------------------------------------------------- 1. the chooser, the hero's card and window
    if (want('choose')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}`);
      await press(page, '[data-act=play]');
      await page.waitForSelector('.cm-hu-choose', { timeout: 20000 }); await settle(page, 600);
      check(await page.locator('.cm-hu-class').count() === 7 && await page.locator('.cm-hu-way').count() === 3, `${V.id}: seven classes and three ways to choose from`);
      await press(page, '[data-cls=necromancer]'); await settle(page, 400);
      await ev(page, () => document.querySelector('.cm-hu-choose .uk-win-body, .cm-hu-choose [class*=body]')?.scrollTo(0, 0));
      await shot(page, '01-choose-necromancer');
      await press(page, '[data-cls=ranger]'); await press(page, '[data-type=general]'); await settle(page, 300);
      await press(page, '[data-go]');
      await until(page, () => window.gameEye.state().mode === 'play' && window.gameEye.state().hero, null, 30000);
      const h = await hero(page);
      check(h?.cls === 'ranger' && h?.type === 'general', `${V.id}: a Ranger who is a General stands at the Crossing (${h?.cls} · ${h?.type})`);
      check(h?.bag?.[0]?.id === 'calltoarms', `${V.id}: the General carries Call to Arms`);
      await settle(page, 1200); await chooseHero(page); await settle(page, 1500);
      await shot(page, '02-hero-card');
      await press(page, '[data-cmd=heroskills]'); await page.waitForSelector('.cm-hu-win', { timeout: 8000 }); await settle(page, 500);
      await press(page, '[data-hero-skill=hand]'); await settle(page, 600);
      check((await hero(page)).skills.hand === 1, `${V.id}: a point spent with a tap (hand → 1)`);
      await shot(page, '03-hero-sheet');
      await press(page, '.cm-hu-win [data-tab=book]'); await settle(page, 600); await shot(page, '04-hero-book');
      await press(page, '.cm-hu-win [data-tab=bag]'); await settle(page, 600); await shot(page, '05-hero-bag');
      await closeWins(page);
      R.choose = h?.cls;
      await ctx.close();
    }

    // ---------------------------------------------------------------- 2. the shops of a trader town and the Captain
    if (want('shop') || want('mercs')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&hero=warrior:general`);
      await press(page, '[data-act=play]'); await until(page, () => window.gameEye.state().hero, null, 30000);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      const T = W.towns[0];
      await place(page, T[0] + 6, T[1] + 10); await level(page, 4000);
      await test(page, { what: 'tp', n: 2500 });
      await look(page, T[0], T[1] + 4, V.mobile ? 44 : 36, 0.4); await chooseHero(page); await settle(page, 2200);
      check(!!(await hero(page))?.inTown, `${V.id}: in Westford the card offers the shops`);
      await shot(page, '10-town-keepers');
      await press(page, '[data-cmd=shop]'); await page.waitForSelector('.cm-hu-shopwin', { timeout: 8000 }); await settle(page, 600);
      await press(page, '.cm-hu-shopwin [data-tab=armour]'); await settle(page, 400);
      await press(page, '[data-buy=armour3]'); await settle(page, 900);
      let x = await hero(page);
      check(x.bag.some(s => s?.id === 'armour3') && x.tp === 2500 - 360, `${V.id}: Armour 3 bought for 360 trade points (${x.tp} left)`);
      check(await page.locator('[data-buy=armour5][aria-disabled=true]').count() === 1, `${V.id}: a second armour is refused (one a slot)`);
      await shot(page, '11-shop-armour');
      await press(page, '.cm-hu-shopwin [data-tab=priestess]'); await settle(page, 400);
      await press(page, '[data-buy=heal2]'); await settle(page, 700);
      await shot(page, '12-shop-priestess');
      await press(page, '.cm-hu-shopwin [data-tab=captain]'); await settle(page, 400);
      for (const k of ['merc_warrior', 'merc_archer', 'merc_cleric']) { await press(page, `[data-hire=${k}]`); await settle(page, 500); }
      x = await hero(page);
      check(x.band?.used === 3, `${V.id}: three mercenaries hired by the General (${x.band?.used} of ${x.band?.cap} rations)`);
      await shot(page, '13-shop-captain');
      // sell the potion back: half its price
      const tp0 = x.tp; await press(page, `.cm-hu-shopbag [data-sell="${x.bag.findIndex(s => s?.id === 'heal2')}"]`); await settle(page, 700);
      check((await hero(page)).tp === tp0 + 30, `${V.id}: the potion sold for half (+30)`);
      await closeWins(page);
      // the band: Call to Arms from afar
      await place(page, T[0] + 90, T[1] + 60); await chooseHero(page); await settle(page, 800);
      await press(page, '[data-cmd=band]'); await page.waitForSelector('[data-call]', { timeout: 8000 }); await settle(page, 400);
      await shot(page, '14-band');
      await press(page, '[data-call]'); await settle(page, 1500); await closeWins(page);
      const near = await ev(page, () => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); return a.units.list.filter(r => r && !r.dead && a.units.rows[r.kind]?.merc && Math.hypot(r.x - h.x, r.z - h.z) < 14).length; });
      check(near === 3, `${V.id}: Call to Arms brings the three to him (${near})`);
      await look(page, T[0] + 90, T[1] + 60, V.mobile ? 30 : 26, 0.5); await settle(page, 2500);
      await shot(page, '15-band-called');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 3. the Builder's camp
    if (want('camp')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&hero=cleric:builder`);
      await press(page, '[data-act=play]'); await until(page, () => window.gameEye.state().hero, null, 30000);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      const F = { x: field.x - 30, z: field.z + 30 };
      await place(page, F.x, F.z);
      for (const m of ['rock', 'rock', 'wood', 'wood', 'iron']) await test(page, { what: 'give', item: m });
      await chooseHero(page); await settle(page, 600);
      await press(page, '[data-cmd=campkits]'); await page.waitForSelector('[data-combine=kit_hideout]', { timeout: 8000 }); await settle(page, 800);
      await shot(page, '20-camp-kits');
      await press(page, '[data-combine=kit_hideout]'); await settle(page, 700);
      await press(page, '.cm-hu-win [data-tab=bag]'); await settle(page, 500);
      await press(page, '[data-use]'); await settle(page, 1200);
      let camp = await ev(page, () => [...window.crownmarch.town.buildings.values()].filter(b => b.kind.startsWith('camp_')).map(b => b.kind));
      check(camp.includes('camp_hideout'), `${V.id}: the hideout kit put together from his bag and pitched (${camp.join(', ')})`);
      const spots = { kit_forge: [12, 0], kit_fire: [0, 12], kit_library: [-12, 0], kit_temple: [-12, 12], kit_tower1: [12, 12], kit_crate: [0, -12] };
      for (const [k, [dx, dz]] of Object.entries(spots)) { await place(page, F.x + dx, F.z + dz); const r = await test(page, { what: 'pitch', item: k }); if (!Array.isArray(r)) console.log('  pitch', k, r); }
      await place(page, F.x, F.z);
      camp = await ev(page, () => [...window.crownmarch.town.buildings.values()].filter(b => b.kind.startsWith('camp_')));
      check(camp.length >= 7, `${V.id}: a whole camp stands (${camp.length} buildings)`);
      const forge = camp.find(b => b.kind === 'camp_forge');
      await closeWins(page);
      for (const m of ['iron', 'iron', 'firestone', 'gem']) await test(page, { what: 'give', item: m });
      await place(page, forge.x - 7, forge.z);
      await ev(page, id => { const a = window.crownmarch; a.chooseBuilding([...a.town.buildings.values()].find(b => b.id === id)); }, forge.id); await settle(page, 600);
      await press(page, '[data-cmd=campopen]'); await page.waitForSelector('.cm-hu-campwin', { timeout: 8000 }); await settle(page, 500);
      for (let k = 0; k < 4; k++) { await press(page, '.cm-hu-campwin [data-put]:not([aria-disabled=true])'); await settle(page, 500); }
      await shot(page, '21-forge-ready');
      await press(page, '[data-forge=armour]'); await settle(page, 900);
      const inv = await ev(page, id => window.crownmarch.town.buildings.get(id)?.camp?.inv, forge.id);
      check(inv?.some(s => s?.id === 'armour0'), `${V.id}: the forge made Basic Armour from 2 iron, 1 firestone, 1 gem`);
      await shot(page, '22-forge-done');
      await closeWins(page);
      const tem = camp.find(b => b.kind === 'camp_temple');
      await test(page, { what: 'give', item: 'gem' });
      await place(page, tem.x - 7, tem.z);
      await ev(page, id => { const a = window.crownmarch; a.chooseBuilding([...a.town.buildings.values()].find(b => b.id === id)); }, tem.id); await settle(page, 600);
      await press(page, '[data-cmd=campopen]'); await page.waitForSelector('.cm-hu-campwin', { timeout: 8000 });
      await press(page, '.cm-hu-campwin [data-put]:not([aria-disabled=true])'); await settle(page, 500);
      await press(page, '[data-sac]'); await settle(page, 700);
      check((await ev(page, id => window.crownmarch.town.buildings.get(id)?.camp?.power, tem.id)) >= 15, `${V.id}: a gem burnt in the temple: +15 power`);
      await shot(page, '23-temple');
      await closeWins(page);
      const tw = camp.find(b => b.kind === 'camp_tower1');
      await place(page, tw.x - 5, tw.z);
      for (let L = 0; L < 2; L++) {
        for (const m of ['rock', 'rock', 'rock', 'rock', 'wood']) await test(page, { what: 'give', item: m });
        await ev(page, id => { const a = window.crownmarch; a.chooseBuilding([...a.town.buildings.values()].find(b => b.id === id)); }, tw.id); await settle(page, 500);
        await press(page, '[data-cmd=campopen]'); await page.waitForSelector('.cm-hu-campwin', { timeout: 8000 });
        for (let k = 0; k < 5; k++) { await press(page, '.cm-hu-campwin [data-put]:not([aria-disabled=true])'); await settle(page, 350); }
        await press(page, '[data-up]'); await settle(page, 800); await closeWins(page);
      }
      const twk = await ev(page, id => window.crownmarch.town.buildings.get(id)?.kind, tw.id);
      check(twk === 'camp_tower3', `${V.id}: the tower raised twice with 4 rocks and 1 wood each (${twk})`);
      await ev(page, () => { window.crownmarch.select(new Set()); window.crownmarch.chooseBuilding(null); });
      await look(page, F.x, F.z, V.mobile ? 46 : 38, 0.7); await settle(page, 3500);
      await shot(page, '24-camp');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 4. every class casting on a pack of creeps
    if (want('cast')) {
      for (const cls of CLASSES) {
        const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&hero=${cls}:freelancer`);
        await press(page, '[data-act=play]'); await until(page, () => window.gameEye.state().hero, null, 30000);
        await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
        const F = { x: field.x + 40, z: field.z - 20 };
        await place(page, F.x, F.z); await level(page, 3e7);
        // his points as a player would: his own skill to 100 (intellect for the casters: mana), the rest into the axe
        await ev(page, async cls => { const a = window.crownmarch, main = { warrior: 'axe', ranger: 'hand', necromancer: 'elemental', monk: 'hand', cleric: 'elemental', wizard: 'elemental', trader: 'axe' }[cls]; for (let k = 0; k < 100; k++) await a.units.hero(0, { t: 'spend', skill: main }); for (let k = 0; k < 100; k++) await a.units.hero(0, { t: 'spend', skill: cls === 'trader' ? 'elemental' : main === 'axe' ? 'sword' : 'axe' }); }, cls);
        await settle(page, 800); await test(page, { what: 'full' });
        const h0 = await hero(page);
        // a pack of 8 tough creeps 12 m off, then every castable skill in turn (aimed where it must be)
        const ids = await test(page, { what: 'spawn', kind: 'troll', n: 8, x: F.x + 10, z: F.z - 4, seatOf: -3 });
        await test(page, { what: 'tough', ids, k: 40 });
        
        await look(page, F.x + 5, F.z - 2, V.mobile ? 40 : 34, 0.6); await chooseHero(page); await settle(page, 2500);
        const spells = (await hero(page)).spells.filter(s => s.tier && s.kind === 'cast' && !['spots', 'calltoarms', 'vanish'].includes(s.id));
        let cast = 0, k = 0;
        for (const s of spells) {
          await test(page, { what: 'full' }); await ev(page, () => { const a = window.crownmarch; a.inspect = null; a.select(new Set([a.heroId])); });
          await settle(page, 200);
          const btn = page.locator(`[data-cmd=cast][data-arg=${s.id}]`).first();
          if (!(await btn.count())) continue;
          if (await btn.getAttribute('aria-disabled') === 'true') { console.log(`  ${cls}: ${s.id} not ready (${JSON.stringify((await hero(page)).spells.find(q => q.id === s.id))}, mana ${(await hero(page)).mana})`); continue; }
          await press(page, `[data-cmd=cast][data-arg=${s.id}]`);
          if (s.target === 'ground' && s.id !== 'spray') {
            const p = await ev(page, ([x, z]) => window.crownmarch.screenOf([x, z]), [F.x + 10, F.z - 4]);
            if (p) { if (V.mobile) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1], { button: 'left' }); }
          }
          await settle(page, s.id === 'lightray' ? 1600 : 900);
          const r = (await hero(page)).spells.find(q => q.id === s.id);
          if (r?.ready > 0) cast++;
          if (k++ < 3) await shot(page, `30-cast-${cls}-${s.id}`);
        }
        check(cast === spells.length, `${V.id}: the ${cls} cast ${cast} of ${spells.length} skills from his card (${spells.map(s => s.id).join(', ')})`);
        await settle(page, 1500);
        await shot(page, `31-after-${cls}`);
        R['cast_' + cls] = { cast, of: spells.length, kit: await ev(page, () => window.crownmarch.spellLook?.stats?.() || null) };
        await ctx.close();
      }
    }

    // ---------------------------------------------------------------- 5. things on the ground
    if (want('ground')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&hero=monk:freelancer`);
      await press(page, '[data-act=play]'); await until(page, () => window.gameEye.state().hero, null, 30000);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      const F = { x: field.x + 10, z: field.z + 30 };
      await place(page, F.x, F.z);
      const drops = ['gem', 'firestone', 'herb', 'iron', 'rock'];
      for (let i = 0; i < drops.length; i++) await test(page, { what: 'drop', item: drops[i], x: F.x + 10 + i * 3, z: F.z + 6 });
      await look(page, F.x + 12, F.z + 4, V.mobile ? 30 : 24, 0.5); await settle(page, 3000);
      await shot(page, '40-ground-items');
      const h = await hero(page);
      await ev(page, ([id, x, z]) => window.crownmarch.units.order([id], x, z), [h.id, F.x + 22, F.z + 6]);
      await until(page, () => (window.gameEye.state().hero?.bag || []).filter(Boolean).length >= 4, null, 30000);
      const got = (await hero(page)).bag.filter(Boolean).map(s => s.id);
      check(got.length >= 4, `${V.id}: walking over them he picked up ${got.join(', ')}`);
      await ctx.close();
    }
    R.errors = errors.slice(0, 20);
    check(errors.length === 0, `${V.id}: no console errors (${errors.length}) ${errors.slice(0, 3).join(' | ')}`);
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ fail, report }, null, 1));
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
process.exit(fail.length ? 1 : 0);

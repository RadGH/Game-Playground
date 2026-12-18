#!/usr/bin/env node
// R3 in a real browser, desktop and phone, played the way a person does (mouse, keys, taps): the title, play with the
// wagon and the Warrior, a grown town (the empire bot, ?bot=instant) training soldiers at a barracks (its card, the queue),
// a unit's card with its numbers, the Warrior on a lair's creeps and levelling up (the gold column, his card and skills
// window, a point spent), a battle at the play zoom, a war band breaking on the walls, gate and towers, the Black Keep on
// its crag, the boss fight (the Keep's power turned down), the win screen, the lose screen. Zero console errors.
// Pictures in tests/shots/r3/. Browsers take the machine-wide heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r3-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part play|town|keep|end]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PART = flag('--part', null);
const OUT = join(HERE, 'shots', 'r3'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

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
    const speed = (page, n) => page.evaluate(n => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: n }), n);
    const tune = (page, values) => page.evaluate(v => { Object.assign(window.crownmarch.tuning, v); window.crownmarch.units.tuning(v); }, values);
    /** Look at (x, z) from dist metres, turned to yaw. */
    const look = (page, x, z, dist = 70, yaw = null) => ev(page, ([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const settle = (page, ms = 1800) => page.waitForTimeout(ms);
    /** a tap / click on a world point (left), or a right click */
    const at = async (page, x, z, { right = false } = {}) => { const p = await ev(page, ([x, z]) => window.crownmarch.screenOf([x, z]), [x, z]); if (!p) return false; if (V.mobile) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1], { button: right ? 'right' : 'left' }); return true; };

    // ---------------------------------------------------------------- 1. the title, play, the wagon and the Warrior; a lair fight; a level up
    if (!PART || PART === 'play') {
      const { ctx, page } = await open('?q=' + (V.mobile ? 'low' : 'medium'));
      await shot(page, '01-title');
      await press(page, '[data-act=play]');
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      await settle(page, 2200);
      await shot(page, '02-start');
      const hero = await ev(page, () => { const a = window.crownmarch, r = a.units.byId.get(a.heroId); return r ? { id: r.id, x: r.x, z: r.z } : null; });
      check(!!hero, `${V.id}: the Warrior stands at the Crossing`);
      // choose him with his chip (or Y), see his card
      if (V.mobile) await press(page, '.cm-hero-chip'); else await page.keyboard.press('KeyY');
      await settle(page, 800);
      const card = await page.locator('.cm-card').innerText();
      check(/Warrior · level 1/.test(card) && /Skills/.test(card), `${V.id}: the hero's card (level, skills, Taunt, Camp)`);
      await shot(page, '03-hero-card');
      // the nearest lair: walk him there (an attack-move: the card's button, then the ground)
      const lair = await ev(page, ([hx, hz]) => { const L = window.crownmarch.M.lairs.filter(l => !l.hard).sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))[0]; return { x: L.x, z: L.z, id: L.id }; }, [hero.x, hero.z]);
      await look(page, lair.x, lair.z, 60);
      await settle(page, 600);
      await press(page, '[data-cmd=amove]');
      const am = await ev(page, () => window.gameEye.state().orderMode);
      check(am === 'amove', `${V.id}: Attack-move waits for its spot`);
      await at(page, lair.x, lair.z);
      await speed(page, 6);
      // the creeps come out when he is within 133 m; wait for a fight
      const close = await page.waitForFunction(id => { const a = window.crownmarch, h = a.units.byId.get(id); return h && a.units.list.some(r => r && r.seat === -3 && !r.dead && Math.hypot(r.x - h.x, r.z - h.z) < 14); }, hero.id, { timeout: 150000, polling: 100 }).then(() => true).catch(() => false);
      await speed(page, 1);
      check(close, `${V.id}: creeps came out of the lair and he is at them`);
      await ev(page, () => { const a = window.crownmarch, h = a.units.byId.get(a.heroId), c = a.units.list.filter(r => r && r.seat === -3 && !r.dead).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0]; a.jumpTo(c ? (h.x + c.x) / 2 : h.x, c ? (h.z + c.z) / 2 : h.z); a.cam.dist = 30; });
      await settle(page, 1100);
      await shot(page, '04-lair-fight');
      // a creep's card: tap it (nothing chosen)
      await ev(page, () => window.crownmarch.select(new Set()));
      const creep = await ev(page, () => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); const r = a.units.list.filter(r => r && r.seat === -3 && !r.dead).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0]; return r ? { x: r.x, z: r.z, id: r.id } : null; });
      if (creep) { await speed(page, 0.25); await look(page, creep.x, creep.z, 30); await settle(page, 500); const c2 = await ev(page, id => { const r = window.crownmarch.units.byId.get(id); return r && !r.dead ? [r.x, r.z] : null; }, creep.id); if (c2) await at(page, c2[0], c2[1]); await settle(page, 900); }
      const fc = await page.locator('.cm-card').innerText();
      check(!creep || (/creep/i.test(fc) && /damage/i.test(fc) && /armour/i.test(fc)), `${V.id}: a creep's card with its numbers`);
      if (creep) await shot(page, '05-foe-card');
      await speed(page, 1);
      // a level up: experience from the sim (as from his kills), the gold column, the toast, his chip's point
      await ev(page, () => window.crownmarch.chooseHero());
      await test(page, { what: 'xp', n: 2600 });
      await settle(page, 700);
      await shot(page, '06-level-up');
      const st = await ev(page, () => window.gameEye.state().hero);
      check(st && st.level >= 4 && st.points >= 3, `${V.id}: he levelled (${st?.level}, ${st?.points} points)`);
      // his skills window: spend a point on the axe
      if (V.mobile) await press(page, '[data-cmd=heroskills]'); else await page.keyboard.press('KeyN');
      await page.waitForSelector('.cm-herowin, .cm-hero', { timeout: 5000 });
      await settle(page, 400);
      await shot(page, '07-hero-skills');
      await press(page, '[data-hero-skill=axe]');
      await settle(page, 900);
      const st2 = await ev(page, () => window.gameEye.state().hero);
      check(st2 && st2.skills.axe === 1 && st2.str === 4, `${V.id}: a point into the axe → strength 4`);
      await shot(page, '08-hero-skills-spent');
      R.hero = st2 && { level: st2.level, life: st2.maxLife, dmg: st2.dmg };
      await ctx.close();
    }

    // ---------------------------------------------------------------- 2. a grown town: the barracks trains; a unit's card; a war band on the walls
    if (!PART || PART === 'town') {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1&bot=instant&speed=8`);
      await page.waitForFunction(() => { const s = window.gameEye.state(); return s.buildings >= 70 && s.empire?.age >= 4; }, null, { timeout: 300000, polling: 1000 });
      await speed(page, 1);
      // the age of swords: the town reaches the Iron Age (test money), its barracks becomes an Improved Barracks
      const b = await ev(page, () => { const a = window.crownmarch; const b = [...a.town.buildings.values()].find(b => b.seat === 0 && b.kind === 'barracks' && !b.site); return b ? { id: b.id, x: b.x, z: b.z } : null; });
      check(!!b, `${V.id}: the bot's town has a barracks`);
      await look(page, b.x, b.z + 4, V.mobile ? 58 : 46);
      await settle(page, 1200);
      // choose the barracks with a tap / click
      await ev(page, () => window.crownmarch.select(new Set()));
      await at(page, b.x, b.z);
      await settle(page, 700);
      const bc = await page.locator('.cm-card').innerText();
      check(/Train Club Man/.test(bc) && /Train Mace Man|Opens in the Copper Age/.test(bc), `${V.id}: the barracks card lists its soldiers (locked ones say when they open)`);
      // train three: club men and spear throwers
      for (const w of ['clubman2', 'thrower', 'maceman']) { const l = page.locator(`[data-cmd=train][data-arg=${w}]`); if (await l.count() && (await l.getAttribute('aria-disabled')) !== 'true') { if (V.mobile) await l.tap(); else await l.click(); await settle(page, 300); } }
      await settle(page, 1500);
      const q = await page.locator('.cm-card').innerText();
      check(/Training/.test(q), `${V.id}: the queue shows on the card`);
      await shot(page, '10-barracks-queue');
      // the soldiers trained: choose them (all here), their card with numbers
      await speed(page, 6); await settle(page, 6000); await speed(page, 1);
      const sol = await ev(page, () => { const a = window.crownmarch; const s = a.units.list.filter(r => r && r.seat === 0 && !r.dead && (r.kind === 'maceman' || r.kind === 'thrower' || r.kind === 'clubman2')); return s.map(r => r.id); });
      await ev(page, ids => window.crownmarch.select(new Set(ids.slice(0, 1))), sol);
      await settle(page, 1200);
      const uc = await page.locator('.cm-card').innerText();
      check(/damage/i.test(uc) && /a blow every/i.test(uc) && /armour/i.test(uc) && /Strong on|Weak on/.test(uc), `${V.id}: a soldier's card: damage, blows, armour, what it beats`);
      await ev(page, () => window.crownmarch.centreOnSelection());
      await ev(page, () => { window.crownmarch.cam.dist = 34; });
      await settle(page, 1200);
      await shot(page, '11-unit-card');
      // a war band at the walls: a raid of the Keep's soldiers on the town hall from outside the east gate
      const town = await ev(page, () => { const a = window.crownmarch, hall = [...a.town.buildings.values()].find(b => b.seat === 0 && (b.kind === 'townhall' || b.kind === 'stonehall')); const gates = [...a.town.buildings.values()].filter(b => b.seat === 0 && b.kind === 'gate'); const g = gates.sort((p, q) => (q.x - hall.x) - (p.x - hall.x))[0]; return { hx: hall.x, hz: hall.z, gx: g?.x, gz: g?.z }; });
      await tune(page, { grace: 0 });
      const rx = town.gx + 34, rz = town.gz;
      await test(page, { what: 'raid', kinds: ['grey_wolf', 'grey_wolf', 'grey_wolf', 'prowler', 'prowler', 'rebel_captain', 'grave_lord', 'goblin_boss', 'goblin_boss', 'goblin_boss', 'goblin_thrower', 'goblin_thrower', 'goblin_thrower', 'rebel_fighter', 'rebel_fighter', 'rebel_fighter', 'rebel_poacher', 'rebel_poacher'], x: rx, z: rz, tx: town.hx, tz: town.hz, level: 3 });
      // the town's army at the gate: the trained ones, a company of swordsmen and archers, two catapults
      const army = [...sol];
      for (const [k, n, dx] of [['swordsman2', 12, -8], ['archer2', 8, -16], ['catapult', 2, -24]]) army.push(...await test(page, { what: 'spawn', kind: k, n, x: town.gx + dx, z: town.gz - 6, seatOf: 0 }));
      await ev(page, ([ids, gx, gz]) => window.crownmarch.units.order(ids, gx - 10, gz, 'amove'), [army, town.gx, town.gz]);
      await ev(page, () => window.crownmarch.select(new Set()));
      // looking out of the town through the east gate (the camera faces +x)
      await look(page, town.gx + 6, town.gz, V.mobile ? 60 : 44, Math.PI / 2);
      await page.waitForFunction(() => window.gameEye.stats().missiles > 2, null, { timeout: 40000, polling: 100 }).catch(() => {});
      await settle(page, 1200);
      await shot(page, '12-wave-walls');
      R.missiles = await ev(page, () => window.gameEye.stats().missiles);
      const fell = await page.waitForFunction(() => window.crownmarch.units.list.some(r => r && r.seat < 0 && r.dead), null, { timeout: 60000, polling: 250 }).then(() => true).catch(() => false);
      await settle(page, 1500);
      await shot(page, '13-battle');
      check(fell, `${V.id}: foes fall at the walls`);
      await ctx.close();
    }

    // ---------------------------------------------------------------- 3. the Black Keep, the boss fight, the win screen
    if (!PART || PART === 'keep') {
      const { ctx, page } = await open('?q=' + (V.mobile ? 'low' : 'medium') + '&play=1');
      await settle(page, 1500);
      const K = await ev(page, () => { const a = window.crownmarch, k = a.M.places.keep; return { x: k.at[0], z: k.at[1], dir: k.causeway.dir }; });
      const yawTo = (vx, vz) => Math.atan2(vx, -vz);
      await look(page, K.x + Math.cos(K.dir) * 30, K.z + Math.sin(K.dir) * 30, V.mobile ? 230 : 210, yawTo(-Math.cos(K.dir), -Math.sin(K.dir)));
      await settle(page, 4000);
      await shot(page, '20-keep');
      // the boss and his guards close up
      const boss = await test(page, { what: 'boss' });
      await look(page, boss.x, boss.z, V.mobile ? 26 : 22, yawTo(-Math.cos(K.dir), -Math.sin(K.dir)));
      await settle(page, 4000);
      await shot(page, '21-iron-regent');
      // the fight: the Keep's power turned down (tuning), the Warrior and a company at his door
      await tune(page, { keepPower: 0.0005 });
      await test(page, { what: 'weaken', power: 0.0005 });
      const ids = await test(page, { what: 'spawn', kind: 'swordsman2', n: 16, x: boss.x + Math.cos(K.dir) * 10, z: boss.z + Math.sin(K.dir) * 10, seatOf: 0 });
      await page.evaluate(([x, z]) => { const a = window.crownmarch; return a.units.test({ what: 'place', id: a.heroId, x, z }); }, [boss.x + Math.cos(K.dir) * 12, boss.z + Math.sin(K.dir) * 12]);
      await page.evaluate(([ids, x, z]) => { const a = window.crownmarch; a.units.order([...ids, a.heroId], x, z, 'amove'); a.select(new Set([...ids, a.heroId])); }, [ids, boss.x, boss.z]);
      await test(page, { what: 'xp', n: 40000 });
      await page.waitForFunction(() => window.crownmarch.units.list.some(r => r && r.seat === 0 && r.fight), null, { timeout: 60000, polling: 250 }).catch(() => {});
      await settle(page, 2500);
      await shot(page, '22-boss-fight');
      const bc = await page.locator('.cm-card').innerText();
      check(!/Wagon/.test(bc), `${V.id}: the card shows the chosen company, not the wagon`);
      R.toasts = await ev(page, () => [...document.querySelectorAll('.uk-toast')].map(t => t.textContent));
      check(R.toasts.filter(t => /reaches level/.test(t)).length <= 1, `${V.id}: one level-up toast (${R.toasts.length} showing)`);
      R.gaps = await ev(page, () => window.crownmarch.units.gaps);
      await page.waitForFunction(() => window.gameEye.state().mode === 'end', null, { timeout: 120000, polling: 500 }).catch(() => {});
      if (await ev(page, () => window.gameEye.state().mode) !== 'end') { await test(page, { what: 'win' }); await page.waitForFunction(() => window.gameEye.state().mode === 'end', null, { timeout: 20000 }); }
      await settle(page, 1200);
      const win = await page.locator('.cm-end').innerText();
      check(/Victory/.test(win) && /Keep playing/.test(win), `${V.id}: the win screen`);
      await shot(page, '23-win');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 4. the lose screen
    if (!PART || PART === 'end') {
      const { ctx, page } = await open('?q=' + (V.mobile ? 'low' : 'medium') + '&play=1');
      await settle(page, 1200);
      await test(page, { what: 'lose' });
      await speed(page, 12);
      await page.waitForFunction(() => window.gameEye.state().mode === 'end', null, { timeout: 60000, polling: 300 });
      await settle(page, 1200);
      const lose = await page.locator('.cm-end').innerText();
      check(/Defeat/.test(lose) && /Back to the title/.test(lose), `${V.id}: the lose screen`);
      await shot(page, '24-lose');
      await ctx.close();
    }
    check(!errors.length, `${V.id}: no console errors${errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''}`);
    R.errors = errors;
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ report, fail }, null, 1));
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
if (fail.length) process.exitCode = 1;

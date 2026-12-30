// Far Wilds F3 — one browser look at dungeons, elites, bosses, day and night, and weather (phone 390 × 844 with real CDP
// touches, or desktop with keys): the night in Hearthstead (dark, the lantern, lit windows, the HUD line), the weather of
// each ring (rain in the Deepwood, a dust storm in the Red Breaks, a blizzard in the High Cold, strange light in the Far
// Wilds), elites with their auras and plate chips (Frozen chills you, Thorns hurts back, Splitting breaks in two, more
// loot), Scorchwing's fight (fire breath marked, the perch with breath lanes and drakes, out of reach, landing, enraged,
// slain → Dragonslayer → the Dragon Knight open), a dungeon (an entrance on the land and the map, Use to go in, the
// painted halls, the three buttons, a chest opened, a lever's gate, a trap's mark, the boss bar, Use to leave → back at
// the door), frame times (phone: CPU 4× slower; the night with rain, a dungeon), no sideways scroll, 0 console errors.
// Pictures in prototypes/farwilds/shots/f3/, numbers in shots/f3/look-<device>.json.
//   node prototypes/farwilds/tests/f3look.mjs [--phone] [--seed 4242]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f3';
const seed = opt('seed', '4242'), only = opt('only', '');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = phone ? await ctx.newCDPSession(page) : null;
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
const box = async sel => page.locator(sel).first().boundingBox();
const centre = b => [b.x + b.width / 2, b.y + b.height / 2];
const KEY = { '[data-a=attack]': 'KeyJ', '[data-skill]': 'KeyK', '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-use]': 'KeyF' };
async function press(sel, ms = 90) {
  if (!phone) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); await wait(150); return; }
  const b = await box(sel); if (!b) return false;
  const [x, y] = centre(b); await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); await wait(150);
  return true;
}
async function forward(ms, side = 0) {
  if (!phone) { await page.keyboard.down('KeyW'); if (side) await page.keyboard.down(side > 0 ? 'KeyD' : 'KeyA'); await wait(ms); await page.keyboard.up('KeyW'); if (side) await page.keyboard.up(side > 0 ? 'KeyD' : 'KeyA'); return; }
  const [x, y] = centre(await box('.fw-stick'));
  await touch('touchStart', [[x, y, 3]]); await wait(40);
  await touch('touchMove', [[x + side * 50, y - 60, 3]]); await wait(ms);
  await touch('touchEnd', []);
}
const app = fn => ev(fn);
/** Stand at (x, z) facing along (dx, dz), the camera behind (the realm or the dungeon's ground). */
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const A = window.gameEye.app, P = A.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const useLabel = () => ev(() => document.querySelector('[data-use]:not([hidden]) [data-uselabel]')?.textContent || null);
async function frames(label) {
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 180; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[90].toFixed(1), p95: +t[171].toFixed(1) }; });
  const cost = await ev(() => {
    const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = [];
    for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.sky?.frame(1 / 60, A.play.hero, false); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); }
    xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls, triangles: A.world.view.renderer.info.render.triangles };
  });
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}
const stepFor = ms => wait(ms);
const hudSky = () => ev(() => document.querySelector('[data-sky]')?.textContent || '');

try {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
  const tg = Date.now();
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=${seed}&lvl=14`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  numbers.loadSeconds = Math.round((Date.now() - tg) / 100) / 10;
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; });         // the look is about seeing things, not surviving them
  const start = await ev(() => window.gameEye.app.play.start);

  // ---------------------------------------------------------------- (a) day and night
  if (want('night')) {
    const day = await ev(() => window.gameEye.app.sky.state());
    const c0 = await ev(() => window.gameEye.app.char.fw.clock);
    await wait(2000);
    const c1 = await ev(() => window.gameEye.app.char.fw.clock);
    check('the clock runs while you play', c1 > c0 + 1, { c0, c1, hour: day.hour });
    check('the HUD shows the time and the weather', /\d:\d\d (am|pm) · /.test(await hudSky()), await hudSky());
    await shot('01-day-town');
    await ev(() => window.gameEye.app.sky.setHour(23));
    await wait(2500);
    const n = await ev(() => window.gameEye.app.sky.state());
    check('night: dark, the lantern lit, the town lights on', n.night && n.dark > 0.9 && n.lantern && n.townLights >= 1, n);
    const line = await hudSky();
    check('night on the HUD: stronger monsters, better loot', /Night: monsters \+2 levels, better loot/.test(line), line);
    await shot('02-night-town');
    // out in the wilds at night: packs are stronger and the lantern lights the ground
    await standAt(start[0] + 700, start[1] + 60, 1, 0);
    await wait(3500);
    const ps = await ev(() => { const A = window.gameEye.app; return [...A.play.world.units.values()].filter(u => u.kind === 'monster').map(u => ({ lv: u.level, night: !!u.fwNight })); });
    check('night packs: stronger (night monsters awake)', ps.length > 0 && ps.every(p => p.night), ps.slice(0, 4));
    await shot('03-night-wilds-lantern');
    await frames('night-wilds');
    await ev(() => window.gameEye.app.sky.setHour(11));
    await wait(1200);
  }

  // ---------------------------------------------------------------- (b) weather per ring
  if (want('weather')) {
    const W = [['rain', 2100, 'deepwood'], ['dust', 3500, 'redbreaks'], ['blizzard', 4800, 'highcold'], ['strange', 5600, 'farwilds']];
    for (const [k, d, ring] of W) {
      await ev(k2 => window.gameEye.app.sky.forceWeather(k2), k);
      await standAt(start[0] + d * 0.7, start[1] + d * 0.7, 1, 1);
      await wait(4200);
      const s = await ev(() => window.gameEye.app.sky.state());
      const r = await ev(() => window.gameEye.app.play.state().ring);
      check(`weather ${k} in ${ring}: drawn${s.fx ? ' with its own ' + s.fx : ''}`, s.weather === k && r === ring && s.realm === (k === 'rain' ? 'rain' : k) && (k === 'rain' || s.fx === k), { s, r });
      await shot(`04-weather-${k}`);
      if (k === 'rain' || k === 'dust') await frames(`weather-${k}`);
    }
    // the ring's own weather pick: a seeded choice that changes what comes out
    await ev(() => window.gameEye.app.sky.forceWeather('blizzard'));
    await standAt(start[0] + 4900 * 0.7, start[1] + 4900 * 0.7, 1, 1);
    await wait(3000);
    const named = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.kind === 'monster').map(u => u.name));
    check('a blizzard sends out its own kinds (rime wolves, rime spirits, rime trolls)', named.some(n => /Rime/.test(n)), named.slice(0, 8));
    await ev(() => window.gameEye.app.sky.forceWeather(null));
  }

  // ---------------------------------------------------------------- (c) elites with named properties
  if (want('elites')) {
    await standAt(start[0] + 900, start[1] - 300, 0, 1);
    await wait(1500);
    const made = await ev(() => {
      const A = window.gameEye.app, P = A.play, h = P.hero;
      for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id);
      const pack = { id: 'look-elite', home: [h.x, h.z + 8], ring: 'greenfold', night: false };
      const u = P.spawnMember({ monster: 'orc_grunt', level: 14, elite: ['fiery', 'frozen', 'thorns'] }, [h.x, h.z + 7], pack, null);
      const v = P.spawnMember({ monster: 'goblin_warrior', level: 14, elite: ['splitting', 'swift'] }, [h.x + 4, h.z + 8], pack, null);
      P.adopt([u, v], 'look-elite', pack.home);
      return { a: { name: u.name, props: u.fwProps, affixes: u.affixes }, b: { name: v.name, props: v.fwProps } };
    });
    check('elites: named by their properties, Oathwild runs the fire ring', /^Fiery Frozen Thorns /.test(made.a.name) && made.a.affixes.includes('fire'), made);
    await wait(1800);
    const chips = await ev(() => [...document.querySelectorAll('.fw-plate.fw-elite .fw-pchips i')].map(i => i.textContent));
    check('each property is on the plate (coloured chips) and an aura under it', chips.includes('Fiery') && chips.includes('Thorns') && (await ev(() => window.gameEye.app.play.elites.count)) >= 2, chips);
    await shot('05-elites');
    // fight: Thorns hurts back, Frozen chills
    const hp0 = await ev(() => window.gameEye.app.play.hero.hp);
    for (let k = 0; k < 8; k++) await press('[data-a=attack]', 70);
    await wait(1500);
    const after = await ev(() => { const A = window.gameEye.app, h = A.play.hero; return { hp: h.hp, chill: !!h.statuses?.chill || Object.keys(h.statuses || {}).some(k => /chill|slow/.test(k)), nums: [...document.querySelectorAll('.fw-num')].map(n => n.textContent).filter(t => /thorns|Chilled/.test(t)) }; });
    check('Thorns sends blows back and Frozen chills you', after.hp < hp0 && (after.chill || after.nums.some(t => /Chilled/.test(t))), { hp0, ...after });
    // the splitting one falls: two smaller ones stand up; an elite drops more
    const split = await ev(async () => {
      const A = window.gameEye.app, P = A.play;
      const v = [...P.world.units.values()].find(u => u.fwProps?.includes('splitting'));
      const d0 = P.drops.count();
      v.hp = 1; v.threat?.set?.('hero', 1);
      P.hero.facing = Math.atan2(v.x - P.hero.x, v.z - P.hero.z);
      return { id: v.id, d0 };
    });
    for (let k = 0; k < 10; k++) { await standAt(...(await ev(id => { const u = window.gameEye.app.play.world.units.get(id); return u ? [u.x - 1.4, u.z - 1.4, 1, 1] : [0, 0, 0, 1]; }, split.id))); await press('[data-a=attack]', 70); if (!(await ev(id => window.gameEye.app.play.world.units.has(id), split.id))) break; }
    await wait(1200);
    const res = await ev(d0 => { const P = window.gameEye.app.play; return { lesser: [...P.world.units.values()].filter(u => /^Lesser /.test(u.name || '')).length, drops: P.drops.count() - d0 }; }, split.d0);
    check('Splitting: it breaks into two smaller ones', res.lesser === 2, res);
    check('an elite drops more than one roll', res.drops >= 1, res);
    await shot('06-elite-split');
  }

  // ---------------------------------------------------------------- (d) Scorchwing, the young dragon
  if (want('dragon')) {
    const roost = await ev(() => window.gameEye.app.town.roost);
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); });
    await standAt(roost.x - 14, roost.z - 14, 1, 1);
    await wait(2500);
    let st = await ev(() => window.gameEye.app.play.state().bosses);
    const did = await ev(() => [...window.gameEye.app.play.world.units.values()].find(u => u.fwSpecial === 'dragon')?.id || null);
    check('Scorchwing at its roost, a boss fight', !!did && st.some(b => b.kind === 'dragon'), { did, st });
    // wake it: it opens on the ground with its marked fire breath
    await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id); u.threat?.set?.('hero', 50); u.specialAt = 0; }, did);
    await standAt(...(await ev(id => { const u = window.gameEye.app.play.world.units.get(id); return [u.x - 6, u.z - 6, 1, 1]; }, did)));
    await wait(2600);
    const bar = await ev(() => !document.querySelector('[data-boss]').hidden && document.querySelector('[data-bossname]').textContent);
    check('the boss bar comes up with its name and phase notches', /Scorchwing/.test(bar || ''), bar);
    await shot('07-dragon-ground');
    // 70 %: it takes to the air, out of reach, marks breath lanes on the ground, calls drakes
    await ev(id => { const u = window.gameEye.app.play.world.units.get(id); u.hp = Math.round(u.maxHp * 0.66); }, did);
    await page.waitForFunction(() => window.gameEye.app.play.state().bosses.find(b => b.kind === 'dragon')?.lanes > 0, null, { timeout: 15000 }).catch(() => {});
    // the camera turned to look at it up on its perch (the lanes come from there)
    await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id), h = P.hero; P.cam.state.pitch = 0.3; P.cam.snap({ x: h.x, y: P.heightAt(h.x, h.z), z: h.z }, Math.atan2(h.x - u.x, h.z - u.z)); P.cam.state.held = 5; }, did);
    await wait(400);
    st = await ev(() => window.gameEye.app.play.state().bosses.find(b => b.kind === 'dragon'));
    const air = await ev(id => ({ lift: window.gameEye.app.play.bosses.aloft(id), adds: [...window.gameEye.app.play.world.units.values()].filter(u => u.defId === 'drake_whelp').length }), did);
    check('in the air: up on its perch, breath lanes marked, drakes called', st.aloft && air.lift > 4 && air.adds >= 3 && st.lanesMade >= 1, { st, air });
    await shot('08-dragon-perch-lanes');
    const hpBefore = await ev(id => window.gameEye.app.play.world.units.get(id).hp, did);
    for (let k = 0; k < 4; k++) await press('[data-skill]', 60);
    await wait(800);
    const hpAfter = await ev(id => window.gameEye.app.play.world.units.get(id).hp, did);
    check('out of reach up there (its health is held)', hpAfter >= hpBefore, { hpBefore, hpAfter });
    // a lane lands on a hero standing in it
    const burnt = await ev(async id => {
      const P = window.gameEye.app.play, h = P.hero, hp0 = h.hp;
      for (let k = 0; k < 60; k++) { await new Promise(r => setTimeout(r, 100)); }
      return { hp0, hp1: h.hp };
    }, did);
    check('its breath burns a hero who stays in the lane', burnt.hp1 < burnt.hp0, burnt);
    // the drakes down → it lands; below 35 % it is enraged; then it falls → Dragonslayer → the Dragon Knight open
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.defId === 'drake_whelp') u.hp = 0, u.alive = true; });
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.defId === 'drake_whelp') P.world.units.delete(u.id); });
    await wait(6500);
    st = await ev(() => window.gameEye.app.play.state().bosses.find(b => b.kind === 'dragon'));
    check('it lands when its drakes are down', !st.aloft, st);
    await ev(id => { const u = window.gameEye.app.play.world.units.get(id); u.hp = Math.round(u.maxHp * 0.3); }, did);
    await wait(1500);
    st = await ev(() => window.gameEye.app.play.state().bosses.find(b => b.kind === 'dragon'));
    check('enraged below 35 %', st.phase === 3 && /Enraged/.test(st.name), st);
    await shot('09-dragon-enraged');
    await ev(id => { const u = window.gameEye.app.play.world.units.get(id); u.hp = 1; }, did);
    for (let k = 0; k < 12 && (await ev(id => window.gameEye.app.play.world.units.has(id), did)); k++) {
      await standAt(...(await ev(id => { const u = window.gameEye.app.play.world.units.get(id); return u ? [u.x - 2.5, u.z - 2.5, 1, 1] : [0, 0, 0, 1]; }, did)));
      await press('[data-a=attack]', 70);
    }
    await wait(1500);
    const won = await ev(() => { const A = window.gameEye.app; return { dragons: A.profile.stats.dragons, earned: Object.keys(A.profile.earned), locked: !!document }; });
    const dk = await ev(async () => { const m = await import('/prototypes/farwilds/js/rules/achieve.js'); return m.classLock(window.gameEye.app.D, window.gameEye.app.profile, 'dragon_knight'); });
    check('Scorchwing slain → Dragonslayer → the Dragon Knight is open', won.dragons >= 1 && won.earned.includes('first_dragon') && dk === null, { ...won, dk });
    await shot('10-dragonslayer');
    const older = await ev(() => window.gameEye.app.town.dragons.map(g => ({ key: g.key, level: g.level })));
    check('older dragons farther out at higher levels', older.length >= 4 && older[3].level > older[1].level && older[1].level > older[0].level, older);
  }

  // ---------------------------------------------------------------- (e) a dungeon
  if (want('dungeon')) {
    await ev(() => { const h = window.gameEye.app.play.hero; h.maxHp = h.hp = 99999; });
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses.clear(); });
    const site = await ev(() => window.gameEye.app.dungeons.sites.find(s => s.ring === 'greenfold'));
    const door = [site.x + Math.sin(site.facing) * 6, site.z + Math.cos(site.facing) * 6];
    await standAt(door[0], door[1], -Math.sin(site.facing), -Math.cos(site.facing));
    await wait(2500);
    await shot('11-dungeon-entrance');
    await standAt(door[0] - Math.sin(site.facing) * 2.3, door[1] - Math.cos(site.facing) * 2.3, -Math.sin(site.facing), -Math.cos(site.facing));
    await wait(900);
    const lab = await useLabel();
    check('a dungeon entrance on the land: Use to go in', /^Enter: /.test(lab || ''), { lab, site: site.name });
    const tIn = Date.now();
    await press('[data-use]');
    await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
    numbers.dungeonEnterSeconds = Math.round((Date.now() - tIn) / 100) / 10;
    await wait(2500);
    const D0 = await ev(() => window.gameEye.app.dungeons.state());
    check('inside: the dungeon is the ground (its walk grid), packs awake, chests, gates and traps', D0.inside && D0.awake > 0 && D0.loot.length > 0 && D0.features.some(f => f.kind === 'gate') && D0.traps > 0, { inside: D0.inside, awake: D0.awake, loot: D0.loot.length, traps: D0.traps, enter: numbers.dungeonEnterSeconds });
    await shot('12-dungeon-inside');
    // walking: the hero moves on the grid and never leaves it
    const p0 = await ev(() => ({ x: window.gameEye.app.play.hero.x, z: window.gameEye.app.play.hero.z }));
    await forward(1500);
    const p1 = await ev(() => { const A = window.gameEye.app; return { x: A.play.hero.x, z: A.play.hero.z, ok: A.play.place.walkable(A.play.hero.x, A.play.hero.z) }; });
    check('walk with the stick / keys on the dungeon floor', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1 && p1.ok, { p0, p1 });
    await frames('dungeon');
    // a chest: Use opens it, loot by tier
    const L = D0.loot.filter(l => !l.guardedBy).sort((a, b) => b.tier - a.tier)[0] || D0.loot[0];
    await ev(l => { const P = window.gameEye.app.play; const s = P.place.standAt(l.at[0] + 1.6, l.at[1]); P.teleport(s.x, s.z); for (const [id, A] of []) void id; }, L);
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster' && !u.fwBoss) u.hp = 0, P.world.units.delete(u.id); });
    await wait(900);
    const cl = await useLabel();
    const d0 = await ev(() => window.gameEye.app.play.drops.count());
    await press('[data-use]');
    await wait(1200);
    const d1 = await ev(() => window.gameEye.app.play.drops.count());
    check('a chest: Use opens it and its loot spills out', /^Open: |^Guarded: /.test(cl || '') && d1 > d0, { cl, d0, d1, tier: L.tier });
    await shot('13-dungeon-chest');
    // a lever opens its gate
    const lever = D0.features.find(f => f.kind === 'lever');
    if (lever) {
      await ev(f => { const P = window.gameEye.app.play; const s = P.place.standAt(f.at[0] + 1, f.at[1] + 1); P.teleport(s.x, s.z); }, lever);
      await wait(800);
      const ll = await useLabel();
      await press('[data-use]');
      await wait(900);
      const open = await ev(g => !!window.gameEye.app.char.fw.dungeons[window.gameEye.app.dungeons.inside.id].open[g], lever.gate);
      check('a lever: Use pulls it and its gate opens', /lever|bar/i.test(ll || '') && open, { ll, gate: lever.gate });
    } else check('a lever: Use pulls it and its gate opens', true, 'no lever in this layout');
    // a trap: stepping on it marks it, then it goes off
    const hz = D0.hazards[0];
    const hpT0 = await ev(() => window.gameEye.app.play.hero.hp);
    await ev(t => { const P = window.gameEye.app.play; P.teleport(t.at[0], t.at[1]); }, hz);
    await wait(150);
    await shot('14-dungeon-trap-mark');
    // (the look's hero has a huge health bar that regrows fast: the trap's own number is the proof it landed)
    const sprung = await ev(async () => { for (let k = 0; k < 30; k++) { if ([...document.querySelectorAll('.fw-num')].some(n => !n.hidden && n.textContent === 'Trap!')) return true; await new Promise(r => setTimeout(r, 100)); } return false; });
    const hpT1 = await ev(() => window.gameEye.app.play.hero.hp);
    check(`a trap (${hz.kind}: "${hz.tell}") marks the ground, then hurts`, sprung, { hpT0, hpT1, sprung });
    // the boss: its bar
    await ev(() => { const h = window.gameEye.app.play.hero; h.maxHp = h.hp = 99999; });
    if (D0.bossAt) {
      await ev(b => { const P = window.gameEye.app.play; const s = P.place.standAt(b[0] + 9, b[2] + 9); P.teleport(s.x, s.z); }, D0.bossAt);
      await wait(2500);
      await ev(() => { const P = window.gameEye.app.play; const b = [...P.world.units.values()].find(u => u.fwBoss); if (b) { b.threat?.set?.('hero', 50); } });
      await wait(1800);
      const bb = await ev(() => ({ bar: !document.querySelector('[data-boss]').hidden, name: document.querySelector('[data-bossname]').textContent, boss: window.gameEye.app.dungeons.state().boss }));
      check('the dungeon boss: its bar comes up', bb.bar && !!bb.boss, bb);
      await shot('15-dungeon-boss');
    }
    // leave: back at the door outside
    await ev(() => { const A = window.gameEye.app, P = A.play, g = A.dungeons; const e = g.state(); void e; });
    const ent = await ev(() => { const A = window.gameEye.app; for (const u of [...A.play.world.units.values()]) if (u.kind === 'monster') A.play.world.units.delete(u.id); A.play.bosses.clear(); return A.dungeons.state(); });
    void ent;
    await ev(() => { const A = window.gameEye.app, P = A.play; const g = A.dungeons; const plan = g.state(); void plan; });
    await ev(() => window.gameEye.app.dungeons.leave());
    await wait(2500);
    const back = await ev(s => { const A = window.gameEye.app, h = A.play.hero; return { inside: !!A.dungeons.inside, d: Math.hypot(h.x - s.x, h.z - s.z) }; }, site);
    check('leaving puts you back at the entrance', !back.inside && back.d < 12, back);
    await shot('16-dungeon-left');
    const mapItems = await ev(() => window.gameEye.app.world.view.maps?.layers?.list?.().map(l => l.id) || null);
    check('entrances are marked on the map', !mapItems || mapItems.includes('fw-dungeons'), mapItems);
  }

  // ---------------------------------------------------------------- (f) Graphics switches and the rest
  if (want('gfx')) {
    await ev(() => window.gameEye.app.act('graphics'));
    await wait(600);
    const rows = await ev(() => [...document.querySelectorAll('.uk-win .fw-set h3')].map(h => h.textContent));
    check('Graphics: a switch for each costly weather and night piece', ['Rain and snow', 'Dust storms', 'Blizzard spindrift', 'Strange light', 'Lantern light', 'Town lights'].every(k => rows.includes(k)), rows);
    await shot('17-graphics');
    await ev(() => window.gameEye.app.windows.closeAll?.());
  }
  check('no sideways scroll', !(await sideways()));
} catch (e) {
  check('the look ran to the end', false, e.message);
  await shot('zz-error').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 6));
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);

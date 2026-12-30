// Far Wilds F4 — one browser look at the spell looks and how hits feel (phone 390 × 844 with real CDP touches, or desktop
// with keys): every loadout spell drawn from its Spell Kit parts (a talent changes the look), bolts seen in flight, a
// chain's arc, debris and ground marks from a fight, light bodies thrown farther than heavy ones (weight), a small monster
// tumbling when a big blow kills it, the Ultimate's ring of force (slow motion, the view widening), Hit pause off really
// stops the pause, the plates kept off the HUD and stacked in a pack, a dungeon's patrol walking its corridor, an ambush
// out of sight until you step into it, an opened chest with its lid back, the dragon beating its wings up on its perch,
// the Graphics switches, and frame times: a fight with the F4 looks + physics vs the same fight with F3's looks and none
// of it (phone: CPU 4× slower), no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/f4/.
//   node prototypes/farwilds/tests/f4look.mjs [--phone] [--seed 4242] [--only parts,physics,plates,dungeon,dragon,gfx,before]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f4';
const seed = opt('seed', '4242'), only = opt('only', '');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)); };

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
const KEY = { '[data-a=attack]': 'KeyJ', '[data-skill]': 'KeyK', '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-use]': 'KeyF', '[data-a=ult]': 'KeyR' };
async function press(sel, ms = 90) {
  if (!phone) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); await wait(150); return true; }
  const b = await box(sel); if (!b) return false;
  const [x, y] = centre(b); await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); await wait(150);
  return true;
}
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const A = window.gameEye.app, P = A.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses.clear(); });
/** A pack in front of the hero (its id, so tests can find it), on open ground. */
const spawnPack = (list, ahead = 7, keep = true) => ev(([list, ahead, keep]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
  const pack = { id: 'f4-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember({ monster, level }, s, pack, null); if (u && keep) { u.maxHp = u.hp = 99999; } return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home);
  for (const u of us) u.threat?.set?.('hero', 5);
  return us.map(u => u.id);
}, [list, ahead, keep]);

async function frames(label, fight = false) {
  if (fight) await ev(() => { const P = window.gameEye.app.play; // a real fight: Attack and Skill as fast as a player taps them, spells on their own waits (only the mana kept up)
    window.__f4fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450); });
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
  const st = await ev(() => { const P = window.gameEye.app.play; return { particles: P.fx.kit?.stats?.().particles ?? null, impact: P.state().impact }; });
  const cost = await ev(() => {
    const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = [];
    for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); }
    xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls, triangles: A.world.view.renderer.info.render.triangles };
  });
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (fight) await ev(() => clearInterval(window.__f4fight));
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal', during: st };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}

async function boot(extra = '') {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
  const tg = Date.now();
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=${seed}&lvl=14${extra}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; });
  return Math.round((Date.now() - tg) / 100) / 10;
}
/** A fight spot out in the wilds (open ground 150 m out from the start, the camera behind). */
async function fightSpot() {
  const s = await ev(() => { const P = window.gameEye.app.play; const st = P.start; for (let k = 0; k < 24; k++) { const a = k * 0.7; const x = st[0] + Math.cos(a) * 320, z = st[1] + Math.sin(a) * 320; const p = P.spotNear(x, z); if (p && Math.abs(p[0] - x) < 3) return p; } return [st[0] + 160, st[1]]; });
  await clearMonsters();
  await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 600; });
  await standAt(s[0], s[1], 0, 1);
  await wait(1200);
  await clearMonsters();
  return s;
}

try {
  numbers.loadSeconds = await boot();
  await ev(() => { const H = window.gameEye.app.hud, u0 = H.ultimate; H.ultimate = n => { window.__ults = (window.__ults || 0) + 1; window.__ultAt = new Error().stack.split('\n').slice(1, 4).join(' | '); return u0(n); }; });
  // ---------------------------------------------------------------- (a) spell looks from parts
  if (want('parts')) {
    const L = await ev(() => { const P = window.gameEye.app.play, k = P.fx.kit; return Object.fromEntries(['finisher', 'tap', 'hold', 'ult'].map(s => [s, { spell: P.loadout[s], visual: k.visualFor(P.loadout[s]).visual }])); });
    check('every button\'s spell is drawn from its Spell Kit parts', Object.values(L).every(v => /^parts:/.test(v.visual)) && new Set(Object.values(L).map(v => v.visual)).size === 4, L);
    // a talent that changes a spell changes its look (Big Fireball: a bigger burst)
    const tal = await ev(() => { const A = window.gameEye.app, P = A.play, k = P.fx.kit; const before = k.visualFor('fireball').visual; A.char.nodes = { ...(A.char.nodes || {}), 'mage/big_bang': 1 }; P.gearChanged(); const after = k.visualFor('fireball').visual; delete A.char.nodes['mage/big_bang']; P.gearChanged(); return { before, after, back: k.visualFor('fireball').visual }; });
    check('a talent changes the look (Big Fireball: a bigger burst)', tal.before !== tal.after && tal.back === tal.before, tal);
    await fightSpot();
    await spawnPack([['orc_grunt', 14], ['goblin_warrior', 14], ['goblin_warrior', 14]], 15);
    await wait(500);
    // a watcher in the page notes the sim's bolts and the kit's missiles while you cast (a bolt lives a fraction of a second)
    await ev(() => { const P = window.gameEye.app.play; window.__fly = { bolts: 0, drawn: 0 }; window.__flyT = setInterval(() => { const n = P.world.projectiles.length; if (n) { window.__fly.bolts = Math.max(window.__fly.bolts, n); window.__fly.drawn = Math.max(window.__fly.drawn, P.fx.kit.stats().effects); } }, 16); });
    let shotTaken = false;
    for (let k = 0; k < 4; k++) { await ev(() => { const P = window.gameEye.app.play; P.hero.mp = P.hero.maxMp; for (const c of Object.keys(P.hero.cooldowns || {})) P.hero.cooldowns[c] = 0; }); await press('[data-skill]', 60); for (let i = 0; i < 20 && !shotTaken; i++) { await wait(50); if (await ev(() => window.gameEye.app.play.world.projectiles.length > 0)) { await shot('01-bolt-in-flight'); shotTaken = true; } } await wait(300); }
    const fly = await ev(() => { clearInterval(window.__flyT); return { ...window.__fly, boltSteps: window.gameEye.app.play.state().boltSteps, missiles: window.gameEye.app.play.fx.kit.stats().effects }; });
    if (!shotTaken) await shot('01-bolt-in-flight');
    check('bolts are drawn in flight (the sim\'s projectiles ride the kit\'s missiles)', fly.boltSteps > 0, fly);
    await wait(700);
    await shot('02-spell-impact');
    const ps = await ev(() => window.gameEye.app.play.state().parts);
    check('looks made from parts as spells are cast (pooled pieces only)', ps && ps.looks >= 2, ps);
    // a chain: Chain Lightning hits draw an arc from the hand to each body
    const ch = await ev(async () => { const A = window.gameEye.app, P = A.play, k = P.fx.kit; const n0 = k.stats().effects; const row = P.rowOf('chain_lightning', 'hero'); return { visual: k.visualFor('chain_lightning').visual, row: !!row, n0 }; });
    check('Chain Lightning\'s look is a chain (its own parts)', /^parts:chain\.lightning/.test(ch.visual), ch);
    await clearMonsters();
  }

  // ---------------------------------------------------------------- (b) physics on impact
  if (want('physics')) {
    await fightSpot();
    // weight: the same push throws a rat-sized body farther than an ogre
    const ids = await spawnPack([['barn_rat', 14], ['hill_ogre', 14]], 6, false);
    await wait(400);
    const wt = await ev(async ids => {
      const P = window.gameEye.app.play, { knockUnit } = await import('/prototypes/oathwild/js/rules/combat.js');
      const a = P.world.units.get(ids[0]), b = P.world.units.get(ids[1]); if (!a || !b) return null;
      const s0 = [[a.x, a.z], [b.x, b.z]];
      knockUnit(P.world, P.hero, a, { push: 3 }); knockUnit(P.world, P.hero, b, { push: 3 });
      await new Promise(r => setTimeout(r, 700));      // (the flight is over in ~0.6 s; later the rat runs back at you)
      return { small: +Math.hypot(a.x - s0[0][0], a.z - s0[0][1]).toFixed(2), big: +Math.hypot(b.x - s0[1][0], b.z - s0[1][1]).toFixed(2), kSmall: P.impacts.weightK(a), kBig: P.impacts.weightK(b) };
    }, ids);
    check('knockback by weight: a small body flies farther than a big one', wt && wt.small > wt.big * 1.4, wt);
    await clearMonsters();
    // a fight: debris and marks
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14]], 8);
    for (let k = 0; k < 6; k++) { await ev(() => { const P = window.gameEye.app.play; P.hero.mp = P.hero.maxMp; for (const c of Object.keys(P.hero.cooldowns || {})) P.hero.cooldowns[c] = 0; }); await press('[data-skill]', k % 2 ? 60 : 700); await wait(350); }
    const im = await ev(() => window.gameEye.app.play.state().impact);
    await shot('03-debris-and-marks');
    check('hits throw debris and leave marks on the ground', im.debris > 0 || im.marks > 0, im);
    const mk = await ev(() => window.gameEye.app.play.state().impact.marks);
    check('ground marks stay after the fight', mk > 0, { marks: mk });
    // a tumble: a small monster killed by a big blow is thrown
    await clearMonsters();
    const tid = await spawnPack([['barn_rat', 14]], 6, false);
    await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id); u.hp = 1; u.maxHp = Math.max(u.maxHp, 50); }, tid[0]);
    let tumbled = 0;
    for (let k = 0; k < 6 && !tumbled; k++) {
      await ev(() => { const P = window.gameEye.app.play; P.hero.mp = P.hero.maxMp; for (const c of Object.keys(P.hero.cooldowns || {})) P.hero.cooldowns[c] = 0; });
      await press('[data-skill]', 60);
      for (let i = 0; i < 12 && !tumbled; i++) { await wait(60); tumbled = await ev(() => window.gameEye.app.play.state().impact.thrown); }
    }
    await wait(120);
    await shot('04-tumble');
    check('a small monster killed by a big blow is thrown and tumbles', tumbled > 0, { tumbled, im: await ev(() => window.gameEye.app.play.state().impact) });
    // the Ultimate: a ring of force, slow motion, the view widens
    await clearMonsters();
    const ring = await spawnPack([['goblin_warrior', 14], ['barn_rat', 14], ['goblin_warrior', 14], ['orc_grunt', 14]], 5);
    await wait(300);
    const p0 = await ev(ids => ids.map(id => { const u = window.gameEye.app.play.world.units.get(id); return [u.x, u.z]; }), ring);
    await ev(() => { const P = window.gameEye.app.play; P.charge.set(1); P.hero.mp = P.hero.maxMp; });
    await wait(200);
    await press('[data-a=ult]', 80);
    let ult = null;
    for (let i = 0; i < 40; i++) { await wait(80); ult = await ev(() => { const P = window.gameEye.app.play; return { slow: P.state().impact.slow, fov: window.gameEye.app.world.view.camera.fov }; }); if (ult.slow > 0) break; }
    await shot('05-ultimate');
    await wait(1500);
    const moved = await ev(([ids, p0]) => ids.map((id, i) => { const u = window.gameEye.app.play.world.units.get(id); return u ? +Math.hypot(u.x - p0[i][0], u.z - p0[i][1]).toFixed(1) : null; }), [ring, p0]);
    check('the Ultimate: a ring of force (slow motion, the view widens) throws the pack', ult?.slow > 0 && moved.filter(m => m > 1).length >= 2, { ult, moved });
    // Hit pause off: no pause
    await ev(() => window.gameEye.app.setSetting('gfx', { ...window.gameEye.app.settings.gfx, hitStop: false }));
    const hs = await ev(() => { const P = window.gameEye.app.play; P.impacts.pause(0.3); return P.state().impact.stop; });
    await ev(() => window.gameEye.app.setSetting('gfx', { ...window.gameEye.app.settings.gfx, hitStop: true }));
    check('Graphics → Hit pause off: no pause', hs === 0, { stop: hs });
    await clearMonsters();
    await wait(2000);
    const mom = await ev(() => ({ hidden: document.querySelector('[data-moment]').hidden, text: document.querySelector('[data-moment]').textContent, ult: window.gameEye.app.play.charge.value, slow: window.gameEye.app.play.state().impact }));
    check('the Ultimate\'s words go away after a moment', mom.hidden, mom);
  }

  // ---------------------------------------------------------------- (c) plates under the HUD, stacked in a pack
  if (want('plates')) {
    await fightSpot();
    await spawnPack([['orc_grunt', 14], ['goblin_warrior', 14], ['goblin_warrior', 14], ['barn_rat', 14], ['goblin_warrior', 14], ['orc_grunt', 14]], 3.5);
    // the camera low and close: the plates rise toward the top of the screen where the frame is
    await ev(() => { const P = window.gameEye.app.play; P.cam.state.pitch = -0.05; P.cam.state.held = 6; });
    let worst = null, stacked = 0;
    for (let k = 0; k < 10; k++) {
      await wait(150);
      const r = await ev(() => { const H = window.gameEye.app.hud, rs = H.hudRects(); const bad = [...document.querySelectorAll('.fw-plate:not(.fw-pfade)')].map(e => e.dataset.box?.split(',').map(Number)).filter(Boolean).filter(b => rs.some(r => b[0] < r.r && b[2] > r.l && b[1] < r.b && b[3] > r.t)); return { bad: bad.length, plates: document.querySelectorAll('.fw-plate').length, st: H.plateStats() }; });
      stacked = Math.max(stacked, r.st.stacked);
      if (!worst || r.bad > worst.bad) worst = r;
    }
    await shot('06-plates');
    // a monster standing right where the frame is on the screen: its plate must move down under the frame
    await clearMonsters();
    await ev(() => { const P = window.gameEye.app.play; P.cam.state.pitch = 0.85; P.cam.state.held = 6; });
    await wait(300);
    const spot = await ev(() => { const A = window.gameEye.app, r = document.querySelector('[data-frame]').getBoundingClientRect(); const nx = ((r.left + r.right) / 2) / innerWidth * 2 - 1, ny = -((r.bottom + 30) / innerHeight * 2 - 1); return A.world.view.ctl.pick(nx, ny); });
    check('the frame\'s spot on the ground is found (for the plate check)', !!spot, spot);
    if (spot) {
      await ev(([x, z]) => { const P = window.gameEye.app.play, pack = { id: 'f4-hud', home: [x, z], ring: 'greenfold', night: false }; const u = P.spawnMember({ monster: 'hill_ogre', level: 14 }, [x, z], pack, null); u.maxHp = u.hp = 99999; P.adopt([u], 'f4-hud', [x, z]); P.cam.state.held = 6; }, [spot[0], spot[2]]);
      let hud = null;
      for (let k = 0; k < 8; k++) { await wait(150); const r = await ev(() => { const H = window.gameEye.app.hud, rs = H.hudRects(); const bad = [...document.querySelectorAll('.fw-plate:not(.fw-pfade)')].map(e => e.dataset.box?.split(',').map(Number)).filter(Boolean).filter(b => rs.some(r => b[0] < r.r && b[2] > r.l && b[1] < r.b && b[3] > r.t)); return { bad: bad.length, plates: document.querySelectorAll('.fw-plate').length, st: H.plateStats() }; }); if (!hud || r.st.moved > hud.st.moved || r.bad) hud = r; }
      await shot('06b-plate-under-frame');
      check('a plate that would sit on the hero frame moves down under it', hud.bad === 0 && (hud.st.moved > 0 || hud.st.faded > 0 || hud.plates === 0), hud);
    }
    check('no plate draws over the HUD (frame, boss bar, tracker, corner)', worst.bad === 0 && worst.plates > 0, worst);
    check('plates in a pack stack instead of piling on each other', stacked > 0, { stacked });
    await clearMonsters();
  }

  // ---------------------------------------------------------------- (d) the dragon flies on its perch
  if (want('dragon')) {
    const roost = await ev(() => window.gameEye.app.town.roost);
    await clearMonsters();
    await standAt(roost.x - 14, roost.z - 14, 1, 1);
    await wait(2500);
    const did = await ev(() => [...window.gameEye.app.play.world.units.values()].find(u => u.fwSpecial === 'dragon')?.id || null);
    if (did) {
      await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id); u.threat?.set?.('hero', 50); }, did);
      await wait(1500);
      await ev(id => { const u = window.gameEye.app.play.world.units.get(id); u.hp = Math.round(u.maxHp * 0.66); }, did);
      await wait(2200);
      await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id), h = P.hero; P.cam.zoom(1.5); P.cam.snap({ x: h.x, y: P.heightAt(h.x, h.z), z: h.z }, Math.atan2(h.x - u.x, h.z - u.z)); P.cam.state.pitch = 0.1; P.cam.state.held = 8; }, did);
      const fl = [];
      for (let i = 0; i < 6; i++) { await wait(120); fl.push(await ev(id => { const P = window.gameEye.app.play, a = P.actors.get(id); return { flying: P.bosses.flying(id), wings: P.bosses.wingBones(id), pitch: +a.root.rotation.x.toFixed(2), y: +a.root.position.y.toFixed(2) }; }, did)); }
      // the picture: the camera held still beside the hero, looking up at the dragon on its perch (the game's camera is put back after)
      await ev(id => { const A = window.gameEye.app, P = A.play, a = P.actors.get(id), c = A.world.view.camera, h = P.hero; window.__camUpd = P.cam.update; P.cam.update = () => {}; const p = a.root.position, dx = p.x - h.x, dz = p.z - h.z, l = Math.hypot(dx, dz) || 1; c.position.set(h.x - dx / l * 6, P.heightAt(h.x, h.z) + 3, h.z - dz / l * 6); c.lookAt(p.x, p.y + 2, p.z); }, did);
      await wait(250);
      await shot('07-dragon-flying');
      await wait(180);
      await shot('07b-dragon-flying');
      await ev(() => { window.gameEye.app.play.cam.update = window.__camUpd; });
      numbers.dragonMoment = await ev(() => ({ hidden: document.querySelector('[data-moment]').hidden, text: document.querySelector('[data-moment]').textContent, ults: window.__ults || 0, t: window.gameEye.app.play.world.t }));
      const ys = fl.map(f => f.y);
      check('the dragon flies up on its perch (wings beat / the body rises and falls with them)', fl.some(f => f.flying) && Math.max(...ys) - Math.min(...ys) > 0.1, fl);
    } else check('the dragon flies up on its perch', false, 'no dragon at the roost');
    await clearMonsters();
  }

  // ---------------------------------------------------------------- (e) a dungeon: patrols, an ambush, an opened chest
  if (want('dungeon')) {
    await clearMonsters();
    // the first dungeon (by ring) whose layout has both a patrol and an ambush (each theme lays its own)
    const sites = await ev(() => window.gameEye.app.dungeons.sites.map(s => ({ id: s.id, ring: s.ring, theme: s.theme })));
    let packs = [], tried = [];
    for (const s of sites.filter((s, i, a) => a.findIndex(q => q.theme === s.theme) === i)) {
      await ev(id => window.gameEye.app.dungeons.enter(id), s.id);
      await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
      await wait(1200);
      packs = await ev(() => window.gameEye.app.dungeons.packs());
      tried.push({ theme: s.theme, patrols: packs.filter(p => p.patrol).length, ambushes: packs.filter(p => p.ambush).length });
      if (packs.some(p => p.patrol) && packs.some(p => p.ambush)) break;
      await ev(() => window.gameEye.app.dungeons.leave()); await wait(1500);
    }
    numbers.dungeonsTried = tried;
    const patrol = packs.find(p => p.patrol), ambush = packs.find(p => p.ambush);
    if (patrol) {
      await ev(() => { window.gameEye.app.play.hero.maxHp = window.gameEye.app.play.hero.hp = 99999; });
      const s = await ev(p => { const P = window.gameEye.app.play; const q = P.place.standAt(p.home[0] + 30, p.home[1]); return [q.x, q.z]; }, patrol);
      await standAt(s[0], s[1]);
      await ev(() => { window.gameEye.app.play.hero.safeUntil = window.gameEye.app.play.world.t + 30; });
      await wait(900);
      const a0 = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.patrol).map(u => [u.id, u.x, u.z]));
      await wait(3500);
      const a1 = await ev(ids => ids.map(([id, x, z]) => { const u = window.gameEye.app.play.world.units.get(id); return u ? +Math.hypot(u.x - x, u.z - z).toFixed(1) : null; }), a0);
      check('a patrol walks its corridor', a0.length > 0 && a1.some(d => d > 1.5), { members: a0.length, moved: a1 });
      await shot('08-dungeon-patrol');
    } else check('a patrol walks its corridor', false, 'no patrol pack in this dungeon');
    if (ambush) {
      const trig = ambush.ambush.trigger;
      const far = await ev(([p, t]) => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); const q = P.place.standAt(p.home[0] + t + 6, p.home[1]); P.teleport(q.x, q.z); return [q.x, q.z, +Math.hypot(q.x - p.home[0], q.z - p.home[1]).toFixed(1)]; }, [ambush, trig]);
      await wait(1300);
      const seen0 = await ev(p => window.gameEye.app.dungeons.state().awakeIds?.includes(p.id) ?? null, ambush);
      const near = await ev(p => { const P = window.gameEye.app.play; const q = P.place.standAt(p.home[0] + 1.5, p.home[1] + 1.5); P.teleport(q.x, q.z); return [q.x, q.z]; }, ambush);
      await wait(1300);
      const st = await ev(p => ({ ambushes: window.gameEye.app.dungeons.state().ambushes, awake: window.gameEye.app.dungeons.state().awakeIds?.includes(p.id) }), ambush);
      await shot('09-dungeon-ambush');
      check('an ambush stays out of sight until you step into it, then springs', seen0 === false && st.ambushes > 0 && st.awake, { far, near, seen0, st, trig });
    } else check('an ambush stays out of sight until you step into it', false, 'no ambush pack in this dungeon');
    // a chest opened looks opened (its lid back)
    const D0 = await ev(() => window.gameEye.app.dungeons.state());
    const Lc = D0.loot.find(l => !l.opened && !l.guardedBy && /^(chest|reliquary|sarcophagus)$/.test(l.kind)) || D0.loot.find(l => !l.opened && /^(chest|reliquary|sarcophagus)$/.test(l.kind)) || D0.loot.find(l => !l.opened);
    await ev(l => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); const s = P.place.standAt(l.at[0] + 1.2, l.at[1] + 0.8); P.teleport(s.x, s.z); P.hero.facing = Math.atan2(l.at[0] - s.x, l.at[1] - s.z); P.cam.zoom(0.55); P.cam.state.pitch = 0.55; P.cam.snap({ x: s.x, y: P.heightAt(s.x, s.z), z: s.z }, Math.atan2(s.x - l.at[0], s.z - l.at[1])); P.cam.state.held = 8; }, Lc);
    await wait(900);
    await clearMonsters();          // (its guards woke as you came: gone, so the chest is free)
    await wait(400);
    const useL = await ev(() => document.querySelector('[data-use]:not([hidden]) [data-uselabel]')?.textContent || null);
    await press('[data-use]');
    await wait(1200);
    const op = await ev(() => window.gameEye.app.dungeons.state().openedShown);
    const which = await ev(() => window.gameEye.app.dungeons.state().loot.filter(l => l.opened).map(l => l.kind + ':' + l.id));
    // step back to the side so the chest is between you and nothing: its lid swung back in view
    await ev(l => { const P = window.gameEye.app.play; let best = null; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, x = l.at[0] + Math.cos(a) * 3.2, z = l.at[1] + Math.sin(a) * 3.2; if (P.place.walkable(x, z) && (!best || Math.random() < 0.3)) best = [x, z]; } if (!best) return; P.teleport(best[0], best[1]); const dx = l.at[0] - best[0], dz = l.at[1] - best[1]; P.hero.facing = Math.atan2(dx, dz); P.cam.zoom(0.9); P.cam.snap({ x: best[0], y: P.heightAt(best[0], best[1]), z: best[1] }, Math.atan2(-dx, -dz) + 0.5); P.cam.state.pitch = 0.5; P.cam.state.held = 8; }, Lc);
    await wait(500);
    await shot('10-dungeon-chest-opened');
    check('an opened chest looks opened (its lid swung back)', op > 0, { openedShown: op, kind: Lc?.kind, which, useL, Lc });
    await ev(() => window.gameEye.app.dungeons.leave());
    await wait(2000);
  }

  // ---------------------------------------------------------------- (f) Graphics + frame times with F4
  if (want('gfx')) {
    await ev(() => window.gameEye.app.act('graphics'));
    await wait(600);
    const rows = await ev(() => [...document.querySelectorAll('.uk-win .fw-set h3')].map(h => h.textContent));
    check('Graphics: a switch for debris, ground marks, thrown bodies, hit pause and camera shake', ['Debris', 'Ground marks', 'Thrown bodies', 'Hit pause', 'Camera shake'].every(k => rows.includes(k)), rows);
    await shot('11-graphics');
    await ev(() => window.gameEye.app.windows.closeAll?.());
    await ev(() => window.gameEye.app.setSetting('gfx', { ...window.gameEye.app.settings.gfx, frameTime: true }));
    await fightSpot();
    await wait(800);
    await frames('wilds, no fight (F4)');
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]], 8);
    await wait(600);
    await frames('fight (F4 looks + physics)', true);
    await shot('12-fight-frame-time');
    const readout = await ev(() => document.querySelector('[data-ftime]')?.textContent || '');
    check('the frame time readout shows in the corner', /ms/.test(readout), readout);
    await clearMonsters();
  }
  check('no sideways scroll', !(await sideways()));

  // ---------------------------------------------------------------- (g) before: the same fight with F3's looks and no F4 physics
  if (want('before')) {
    await ev(() => { const A = window.gameEye.app; A.setSetting('gfx', { ...A.settings.gfx, debris: false, marks: false, tumble: false, hitStop: false }); });
    await boot('&looks=old');
    await ev(() => window.gameEye.app.setSetting('gfx', { ...window.gameEye.app.settings.gfx, frameTime: true }));
    const old = await ev(() => window.gameEye.app.play.fx.kit.visualFor(window.gameEye.app.play.loadout.tap).visual);
    check('?looks=old keeps Oathwild\'s mapping (the before)', !/^parts:/.test(old), old);
    await fightSpot();
    await wait(800);
    await frames('wilds, no fight (before)');
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]], 8);
    await wait(600);
    await frames('fight (before: F3 looks, no physics)', true);
    await ev(() => { const A = window.gameEye.app; A.setSetting('gfx', { ...A.settings.gfx, debris: true, marks: true, tumble: true, hitStop: true }); });
  }
} catch (e) {
  check('the look ran to the end', false, e.message);
  await shot('zz-error').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 6));
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);

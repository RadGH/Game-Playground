// Spell look check (2026-11-26 "TRIPLE the graphics" round): the hero casting the big spells in the real game scene,
// photographed through each spell so the look can be judged by eye — body move, wind-up, the spell at its true size,
// the target reactions. The casts are played through the client's own spell-look path (app.look.press + the cast /
// hit / burst events it would get from the server), at still dummies (dev-only devDummy) — LAN dev server only.
//   node prototypes/oathwild/tests/ui/spell-shots.mjs [--base http://localhost:8401] [--only cleave,fireball] [--phone]
// Writes test-results/oathwild-spells/<spell>-<n>.png. One browser at a time (flock /tmp/oathwild-browser.lock).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const only = arg('only', '') ? arg('only').split(',') : null;
const phone = process.argv.includes('--phone');
const out = fileURLToPath(new URL(`../../../../test-results/oathwild-spells${phone ? '-phone' : ''}/`, import.meta.url)); mkdirSync(out, { recursive: true });
const SPELLS = ['cleave', 'sunlance', 'fireball', 'ground_slam', 'whirlwind', 'frost_nova', 'meteor', 'earthquake', 'ice_spikes', 'leap_strike'];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
await page.goto(`${base}/prototypes/oathwild/?quality=${arg('quality', 'low')}`);   // low: the software renderer can't draw High + a storm of spells inside the screenshot timeout (and phones get the same spell counts anyway)
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Spell Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Spells', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 6 }));
// the software renderer draws ~1 frame a second and a screenshot takes seconds: run the spells' clock 8x slower so
// each picture lands inside the effect it is meant to show (the spells' own timings, not the world's, are slowed)
const SLOW = Number(arg('slow', 8));
await page.evaluate(k => { window.__slow = k; }, SLOW);
await page.evaluate(k => { const kit = window.app.fx.kit; const u = kit.update.bind(kit); kit.update = dt => u(dt / k); }, SLOW);
await page.waitForTimeout(3000);
const counts = [];
for (const spell of SPELLS) {
  if (only && !only.includes(spell)) continue;
  const ok = await page.evaluate(spell => {
    const app = window.app, p = app.play, me = p.meState(), look = app.look, kit = app.fx.kit;
    const row = look.rowOf(spell, me.id); if (!row) return false;
    const foes = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    const f = foes[0] || { x: me.x, z: me.z + 6 };
    const yaw = Math.atan2(f.x - me.x, f.z - me.z), d = [Math.sin(yaw), Math.cos(yaw)];
    p.cam.setYaw(yaw); p.cam.state.pitch = 0.55; p.cam.state.wantDist = row.radius >= 6 || row.range >= 15 ? 12 : 8;
    window.__n0 = kit.stats();
    window.__spawned = 0; window.__t0 = kit.time;
    if (!window.__wrapped) { window.__wrapped = true; for (const pool of [kit.pools.add, kit.pools.normal]) { const s = pool.spawn.bind(pool); pool.spawn = o => { const r = s(o); if (r >= 0) window.__spawned++; return r; }; } }
    look.press(spell, row);
    const at = [me.x + d[0] * Math.min(10, row.range || 10), me.z + d[1] * Math.min(10, row.range || 10)];
    look.cast({ t: 'cast', who: me.id, spell, dir: d, at: row.shape === 'ground' || row.shape === 'leap' ? at : null });
    const near = foes.filter(u => Math.hypot(u.x - me.x, u.z - me.z) < (row.radius || row.reach || row.range || 8) + 1).slice(0, 4);
    const hit = () => { for (const u of near) { const e = { t: 'hit', from: me.id, to: u.id, amount: 50, spell, element: row.element }; const lk = look.hit(e); app.fx.impact([u.x, (u.y || 0) + 1.1, u.z], spell, row.element, 1.2, lk); } };
    if (row.shape === 'bolt') {
      const b = { x: me.x + d[0], z: me.z + d[1] }; const hand = p.S ? null : null;
      const m = kit.missile([b.x, (window.app.ground.y(b.x, b.z)) + 1.4, b.z], null, spell, { track: o => o.set(b.x, window.app.ground.y(b.x, b.z) + 1.3, b.z), scale: 1.15 });
      const tick = setInterval(() => { b.x += d[0] * 0.9; b.z += d[1] * 0.9; if (Math.hypot(b.x - f.x, b.z - f.z) < 1) { clearInterval(tick); m.stop(); look.burst({ t: 'burst', who: me.id, spell, at: [b.x, b.z], radius: row.explode?.radius || 4 }); hit(); } }, 45 * window.__slow);
    } else if (row.shape === 'leap') {
      look.leap({ t: 'leap', who: me.id, spell, from: [me.x, me.z], to: at, air: 0.45 });
      setTimeout(() => { look.land({ t: 'land', who: me.id, spell, at, radius: row.radius }); hit(); }, 450 * window.__slow);
    } else setTimeout(hit, ((row.delay || 0) * 1000 + 120) * window.__slow);
    return true;
  }, spell);
  if (!ok) { console.log(spell.padEnd(14), 'not in the rules'); continue; }
  // each picture at a moment of the SPELL's own clock (kit.time), however slowly the software renderer draws
  const times = spell === 'meteor' ? [1.15, 1.3, 1.7] : spell === 'fireball' ? [0.25, 0.45, 0.7] : [0.12, 0.28, 0.65];
  for (let i = 0; i < times.length; i++) {
    await page.waitForFunction(t => window.app.fx.kit.time - window.__t0 >= t, times[i], { timeout: 600000, polling: 50 });
    await page.screenshot({ path: `${out}${spell}-${i + 1}.png`, timeout: 180000 });
  }
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => ({ spawned: window.__spawned, ...window.app.fx.kit.stats() }));
  counts.push([spell, s.spawned, s.particles, s.draws, s.lightsOn]);
  console.log(spell.padEnd(14), `spawned ${s.spawned}  live ${s.particles}  draws ${s.draws}  lights ${s.lightsOn}/${s.lights}`);
  await page.waitForTimeout(2200 * SLOW);
}
console.log(errors.length ? `errors: ${errors.slice(0, 5).join(' | ')}` : 'no page errors');
await browser.close();

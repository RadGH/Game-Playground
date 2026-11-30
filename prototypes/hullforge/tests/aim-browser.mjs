// Aiming in a real browser with the real mouse (owner report 2026-11-14: "the view flips around when aiming at
// enemies"; "the Mule can't shoot anything but makes machine gun noises"). Flies the Mule into a fight, sweeps the
// mouse over and around an enemy circling above, below and behind, and records:
//   - the camera's worst roll change in one frame (a flip shows as a huge jump) and whether its up ever turned over
//   - how many blocks the player's guns broke / damage dealt while holding Fire on the enemy
//   node prototypes/hullforge/tests/aim-browser.mjs [base url]
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../../../test-results/hullforge-aim/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|favicon/.test(m.text())) errors.push(m.text()); });
const ev = (f, a) => page.evaluate(f, a);
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
process.on('exit', () => { if (errors.length) { console.log('ERRORS:', errors.join('\n')); process.exitCode = 1; } });

await page.goto(BASE + '/prototypes/hullforge/');
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 30000 });
await page.getByRole('button', { name: 'New game' }).click(); await page.waitForTimeout(600);
await page.locator('button.starter', { hasText: 'Mule' }).click(); await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForFunction(() => window.gameEye.state().mode === 'docked', null, { timeout: 20000 });
await ev(() => { app.prefs.quality = 'low'; });
await page.locator('.svc[data-svc="launch"]').click();
await page.waitForFunction(() => window.gameEye.state().mode === 'fly' && !document.querySelector('#panels').children.length, null, { timeout: 10000 });

// out of the safe zone, no launch grace, one enemy 90 m ahead
await ev(async () => {
  const { spawnShip } = await import('./js/sim/galaxy.js');
  const P = app.P, w = app.w;
  P.pos = { x: w.station.pos.x + 3000, y: w.station.pos.y, z: w.station.pos.z + 3000 }; P.vel = { x: 0, y: 0, z: 0 };
  P.grace = 0; w.nextSpawn = 1e9;
  for (const b of w.bodies) if (b.kind === 'ship' && b.team === 'hostile') b.dead = true;
  const f = { x: 0, y: 0, z: 1 }; const q = P.quat;
  // forward of the ship
  const fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
  const e = spawnShip(w, { x: P.pos.x + fx * 90, y: P.pos.y + fy * 90, z: P.pos.z + fz * 90 }, w.sys, 12345, { small: true });
  e.mode = 'attack'; e.think = null; window.__foe = e; window.__foeHp0 = e.stats.hp;
  // count what the player's guns do
  window.__log = { fire: {}, hitsOnFoe: 0 };
  app.hooks.event.push(x => {
    if (x.type === 'fire' && x.body === P) window.__log.fire[x.kind] = (window.__log.fire[x.kind] || 0) + 1;
    if (x.type === 'spark' && x.body === e) window.__log.hitsOnFoe++;
  });
  // the camera's up and forward every frame
  window.__cam = []; const C = app.camera;
  (function rec() { const e2 = C.matrixWorld.elements; window.__cam.push([e2[4], e2[5], e2[6], -e2[8], -e2[9], -e2[10]]); requestAnimationFrame(rec); })();
});

// move the real mouse so the crosshair chases where the enemy is on screen (what a player does)
async function chase(ms, fire) {
  const t0 = Date.now();
  await page.mouse.move(640, 400);
  if (fire) await page.mouse.down();
  let mx = 640, my = 400;
  while (Date.now() - t0 < ms) {
    const s = await ev(() => {
      const e = window.__foe; if (!e || e.dead) return null;
      const v = new app.camera.position.constructor(e.pos.x, e.pos.y, e.pos.z).project(app.camera);
      return { x: v.x, y: v.y, z: v.z };
    });
    if (!s) break;
    let dx = s.x * 640, dy = -s.y * 400;
    if (s.z > 1) { dx = -Math.sign(dx || 1) * 300; dy = -Math.sign(dy || 1) * 200; }   // behind us: swing hard
    dx = Math.max(-120, Math.min(120, dx * 0.5)); dy = Math.max(-120, Math.min(120, dy * 0.5));
    mx += dx; my += dy;
    await page.mouse.move(mx, my, { steps: 2 });
    if (mx < 100 || mx > 1180 || my < 100 || my > 700) { if (fire) await page.mouse.up(); mx = 640; my = 400; await page.mouse.move(mx, my); if (fire) await page.mouse.down(); }
    await page.waitForTimeout(30);
  }
  if (fire) await page.mouse.up();
}

// 1) the enemy moves above, below and behind the player while we chase it (the flip report)
await ev(() => { window.__foe.think = null; window.__orbit = 0; app.hooks.frame.push(dt => {
  const e = window.__foe, P = app.P; if (!e || e.dead) return; window.__orbit += dt * 0.7;
  const a = window.__orbit; e.pos = { x: P.pos.x + Math.sin(a) * 70, y: P.pos.y + Math.cos(a * 1.3) * 70, z: P.pos.z + Math.cos(a) * 70 }; e.vel = { ...P.vel };
}); });
await chase(9000, false);
const flip = await ev(() => {
  const c = window.__cam; let worst = 0, flips = 0;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i];
    const upd = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], fwd = a[3] * b[3] + a[4] * b[4] + a[5] * b[5];
    const upAng = Math.acos(Math.max(-1, Math.min(1, upd))) * 57.3, fwdAng = Math.acos(Math.max(-1, Math.min(1, fwd))) * 57.3;
    const roll = upAng - fwdAng;            // how much more the up turned than the view direction did
    if (roll > worst) worst = roll; if (roll > 25) flips++;
  }
  return { frames: c.length, worst: Math.round(worst), flips };
});
console.log('camera', JSON.stringify(flip));
await page.screenshot({ path: OUT + '01-orbit.png' });
ok(flip.flips === 0, `camera never rolls more than 25° in one frame beyond how far the view turned (worst ${flip.worst}°, ${flip.flips} flips)`);

// 2) a long drag straight up with the real mouse: the view loops over the top and the horizon never spins
await ev(() => { app.hooks.frame.pop(); app.w.bodies.forEach(b => { if (b.kind === 'rock') b.dead = true; }); window.__foe.pos = { x: app.P.pos.x + 3000, y: app.P.pos.y, z: app.P.pos.z }; window.__aim0 = { ...app.rig.aim }; window.__cam.length = 0; });
await page.mouse.move(640, 700);
// (a held button counts the whole move, a free mouse 60% — so drag up held, come back free: each round gains ~38°)
for (let k = 0; k < 4; k++) {
  await page.mouse.move(640, 780); await page.mouse.down({ button: 'middle' });
  for (let i = 1; i <= 19; i++) { await page.mouse.move(640, 780 - i * 40); await page.waitForTimeout(40); }
  await page.mouse.up({ button: 'middle' });
  for (let i = 1; i <= 19; i++) { await page.mouse.move(640, 20 + i * 40); await page.waitForTimeout(20); }
}
const loop = await ev(() => {
  const c = window.__cam; let worst = 0, square = 0;
  for (let i = 0; i < c.length; i++) { const b = c[i]; square = Math.max(square, Math.abs(b[0] * b[3] + b[1] * b[4] + b[2] * b[5])); if (!i) continue;
    const a = c[i - 1]; const ra = [a[1] * a[5] - a[2] * a[4], a[2] * a[3] - a[0] * a[5], a[0] * a[4] - a[1] * a[3]], rb = [b[1] * b[5] - b[2] * b[4], b[2] * b[3] - b[0] * b[5], b[0] * b[4] - b[1] * b[3]];
    const rr = Math.acos(Math.max(-1, Math.min(1, ra[0] * rb[0] + ra[1] * rb[1] + ra[2] * rb[2]))) * 57.3; worst = Math.max(worst, rr); }
  return { frames: c.length, worstRightTurn: Math.round(worst), square: +square.toFixed(4), pitched: Math.round(Math.acos(Math.max(-1, Math.min(1, app.rig.aim.x * window.__aim0.x + app.rig.aim.y * window.__aim0.y + app.rig.aim.z * window.__aim0.z))) * 57.3) };
});
console.log('loop', JSON.stringify(loop));
ok(loop.pitched > 100, `the view pitched up over the top (${loop.pitched}°)`);
ok(loop.worstRightTurn < 2, `pitching straight up never turns the horizon (worst ${loop.worstRightTurn}° in a frame)`);

// 2b) aim high above the ship's nose, then follow sideways (an enemy circling overhead): the horizon must not spin
await ev(() => { window.__cam.length = 0; app.P.baseTurn = app.P.stats.turn; app.P.stats.turn = 0.05; });   // a slow ship, so the nose lags the aim
await page.mouse.move(640, 700); await page.mouse.down({ button: 'middle' });
for (let i = 1; i <= 8; i++) { await page.mouse.move(640, 700 - i * 75); await page.waitForTimeout(260); }
for (let i = 1; i <= 10; i++) { await page.mouse.move(640 + i * 50, 100); await page.waitForTimeout(260); }
await page.mouse.up({ button: 'middle' });
const side = await ev(() => {
  const c = window.__cam; let worst = 0;
  for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i];
    const fwd = Math.acos(Math.max(-1, Math.min(1, a[3] * b[3] + a[4] * b[4] + a[5] * b[5]))) * 57.3;
    const up = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 57.3;
    worst = Math.max(worst, up - fwd); }
  app.P.stats.turn = app.P.baseTurn || 1;
  return { frames: c.length, worstSpin: Math.round(worst) };
});
console.log('overhead', JSON.stringify(side));
ok(side.worstSpin < 5, `following sideways while aiming high never spins the horizon (worst ${side.worstSpin}° more than the view turned)`);

// 2c) swing round to an enemy behind and a little above: the ship turns the short way (over the top) — the view must
// stay upright and never snap (the old camera copied the ship's up and flipped when the ship went upside down)
await ev(() => { window.__cam.length = 0; app.P.stats.turn = 0.05; });
await page.mouse.move(100, 400); await page.mouse.down({ button: 'middle' });
await page.mouse.move(100, 330); await page.waitForTimeout(260);
for (let i = 1; i <= 12; i++) { await page.mouse.move(100 + i * 90, 330); await page.waitForTimeout(200); }
await page.mouse.up({ button: 'middle' });
await ev(() => { app.P.stats.turn = app.P.baseTurn; window.__t0 = app.w.t; });
await page.waitForFunction(() => app.w.t - window.__t0 > 4, null, { timeout: 90000 });
const behind = await ev(() => {
  const c = window.__cam; let worst = 0;
  for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i];
    const fwd = Math.acos(Math.max(-1, Math.min(1, a[3] * b[3] + a[4] * b[4] + a[5] * b[5]))) * 57.3;
    const up = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 57.3;
    worst = Math.max(worst, up - fwd); }
  const P = app.P, q = P.quat; const f = { x: 2 * (q.x * q.z + q.w * q.y), y: 2 * (q.y * q.z - q.w * q.x), z: 1 - 2 * (q.x * q.x + q.y * q.y) };
  const nose = Math.acos(Math.max(-1, Math.min(1, f.x * app.rig.aim.x + f.y * app.rig.aim.y + f.z * app.rig.aim.z))) * 57.3;
  return { frames: c.length, worstSpin: Math.round(worst), noseOff: Math.round(nose) };
});
console.log('behind', JSON.stringify(behind));
ok(behind.worstSpin < 5, `turning to face behind never snaps the view (worst ${behind.worstSpin}° more than the view turned)`);
ok(behind.noseOff < 10, `the ship comes round to the aim (${behind.noseOff}° off)`);

// 2d) (owner 2026-11-15: "I randomly get turned around like 180 degrees") a slow ship + a long fast swing: the view
// never leads the nose by more than LEAD_MAX; and a single glitchy mouse reading (a huge jump) is thrown away
await ev(() => { window.__leadMax = 0; app.P.stats.turn = 0.05; app.hooks.frame.push(() => { const q = app.P.quat;
  const f = { x: 2 * (q.x * q.z + q.w * q.y), y: 2 * (q.y * q.z - q.w * q.x), z: 1 - 2 * (q.x * q.x + q.y * q.y) };
  window.__leadMax = Math.max(window.__leadMax, Math.acos(Math.max(-1, Math.min(1, f.x * app.rig.aim.x + f.y * app.rig.aim.y + f.z * app.rig.aim.z))) * 57.3); }); });
await page.mouse.move(100, 400); await page.mouse.down({ button: 'middle' });
for (let i = 1; i <= 12; i++) { await page.mouse.move(100 + i * 90, 400); await page.waitForTimeout(60); }
await page.mouse.up({ button: 'middle' });
const leadMax = await ev(() => { app.hooks.frame.pop(); app.P.stats.turn = app.P.baseTurn; window.__t0 = app.w.t; return Math.round(window.__leadMax); });
await page.waitForFunction(() => app.w.t - window.__t0 > 2, null, { timeout: 60000 });   // the ship catches up with the view
const glitch = await ev(() => {
  const a0 = { ...app.rig.aim }; const s0 = app.input.spikes;
  for (let i = 0; i < 20; i++) dispatchEvent(new MouseEvent('mousemove', { movementX: 3, movementY: 0 }));   // normal small moves first
  dispatchEvent(new MouseEvent('mousemove', { movementX: 1400, movementY: -30 }));                           // then one glitch
  return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
    const a = app.rig.aim; const turned = Math.acos(Math.max(-1, Math.min(1, a.x * a0.x + a.y * a0.y + a.z * a0.z))) * 57.3;
    res({ turned: Math.round(turned), spikes: app.input.spikes - s0 });
  })));
});
console.log('lead + glitch', JSON.stringify(glitch));
ok(leadMax <= 32, `the view never leads the nose by more than 30° (worst ${leadMax}°)`);
ok(glitch.spikes === 1 && glitch.turned < 10, `a 1400-pixel glitch is thrown away (${glitch.spikes} skipped, view turned ${glitch.turned}° — 20 small moves ≈ 5°)`);

// 3) hold Fire with the crosshair on the enemy 80 m ahead: it is picked, and all three guns engage it
await page.mouse.move(640, 400); await page.waitForTimeout(300);
await ev(() => { const P = app.P, e = window.__foe; const f = app.rig.aim;
  e.pos = { x: P.pos.x + f.x * 80, y: P.pos.y + f.y * 80, z: P.pos.z + f.z * 80 }; e.vel = { ...P.vel };
  e.think = () => { e.input.thrust = { x: 0, y: 0, z: 0 }; };   // holds still (its pilot would back off to its gun range)
  window.__aimIv = setInterval(() => app.aimAt(window.__foe.pos), 30);
  window.__log.fire = {}; window.__log.hitsOnFoe = 0; window.__t0 = app.w.t; });
await page.mouse.down();
await page.waitForFunction(() => app.w.t - window.__t0 > 2, null, { timeout: 60000 });
const fight = await ev(() => { const P = app.P; return { aimBody: P.input.aimBody?.name || null, foe: window.__foe.name, guns: P.turrets.map(t => t.kind + ':' + (t.firing || t.beam ? 'on' : 'off')), fire: window.__log.fire, hits: window.__log.hitsOnFoe }; });
await page.screenshot({ path: OUT + '02-fire.png' });
await page.mouse.up();
console.log('holding fire', JSON.stringify(fight));
ok(fight.aimBody === fight.foe, 'the crosshair picks the enemy');
ok(fight.guns.every(g => g.endsWith(':on')), `every gun engages it (${fight.guns.join(', ')})`);
ok(fight.hits > 0, `shots land (${fight.hits})`);

// 4) hold Fire at empty space: the guns still fire down the crosshair line (a click always shows shots)
await ev(() => { clearInterval(window.__aimIv); const P = app.P; const e = window.__foe; e.pos = { x: P.pos.x + 3000, y: P.pos.y + 3000, z: P.pos.z }; e.vel = { x: 0, y: 0, z: 0 };
  window.__log.fire = {}; window.__t0 = app.w.t; });
await page.mouse.down();
await page.waitForFunction(() => app.w.t - window.__t0 > 1, null, { timeout: 60000 });
const open = await ev(() => { const P = app.P; return { aimBody: P.input.aimBody?.name || null, guns: P.turrets.map(t => t.kind + ':' + (t.firing || t.beam ? 'on' : 'off')), fire: window.__log.fire }; });
await page.mouse.up();
console.log('empty space', JSON.stringify(open));
ok(!open.aimBody && (open.fire.gatling || 0) > 0 && open.guns.every(g => g.endsWith(':on')), 'every gun fires toward the crosshair with nothing under it');
await browser.close();

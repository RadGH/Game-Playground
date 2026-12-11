// Realm Kit V3 — the fine grain on gentle ground (2026-12-11; owner: "our terrain is rather lumpy and the vehicles
// can't go far without getting stuck or flipping over"). The same cameras before / after (spots found from the world
// grid, planH, which V3 does not change):
//   meadow       open gentle ground near the middle, eye height, looking along it
//   meadowlow    the same ground from 7 m up, looking down at it (the bumps' light and shade)
//   scarp        the tallest escarpment from its foot (~220 m out, as C1's shot) — must not change
//   canyon       a canyon wall from the floor — must not change
//   jeep         Drive Kit's jeep on the meadow after 6 s at full throttle, chase camera (+ the ride numbers); then
//   flip-side / flip-righted   the jeep on its roof (phone: its side): the Flip back button shows; Q (phone: a tap) rights it
// node realmkit/tools/v3-shots.mjs    TAG=before QUERY=&grain=0 · TAG=after · PHONE=1 · SEED=1 · ONLY=meadow,jeep
// → realmkit/shots/v3/<tag>[-phone]-<seed>-<spot>.jpg + <tag>…-report.json (ready s, generate timings, frame ms per
// spot, the jeep's ride, console errors). Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../shots/v3/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=10.5&fresh=1&wx=clear&clock=0&fauna=0` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
const report = { ready: +((Date.now() - t0) / 1000).toFixed(1), frames: {} };
report.timings = await page.evaluate(() => window.realm.timings || null);
console.log('ready in', report.ready, 's');
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, P = (x, z) => R.planH(x, z), H = (x, z) => R.heightAt(x, z, 4), out = {};
  const slope = (x, z, e = 16) => Math.hypot(P(x + e, z) - P(x - e, z), P(x, z + e) - P(x, z - e)) / (2 * e);
  const cam = (x, z, alt, tx, ty, tz) => ({ x, z, y: Math.max(0, H(x, z)) + alt, tx, ty, tz });
  // meadow: the gentle dry spot nearest the middle (grid slope under 8° for 60 m round), away from towns and water
  let m = null;
  for (let r = 0; r < 9000 && !m; r += 150) for (let a = 0; a < 6.283 && !m; a += 0.25) {
    const x = S / 2 + Math.cos(a) * r, z = S / 2 + Math.sin(a) * r;
    if (P(x, z) < 8 || R.waterAt(x, z) !== null) continue;
    let ok = true; for (let k = 0; k < 8 && ok; k++) { const b = k * 0.785, px = x + Math.cos(b) * 60, pz = z + Math.sin(b) * 60; if (slope(px, pz) > 0.14 || R.waterAt(px, pz) !== null) ok = false; }
    if (ok && slope(x, z) < 0.1 && !(R.settlements?.() || []).some(t => Math.hypot(t.x - x, t.z - z) < 600)) m = { x, z };
  }
  if (m) {
    out.meadow = cam(m.x, m.z, 1.7, m.x + 40, P(m.x + 40, m.z) - 1.5, m.z + 12);
    out.meadowlow = cam(m.x - 6, m.z, 7, m.x + 14, P(m.x + 14, m.z), m.z + 4);
    out.jeep = { ...cam(m.x, m.z, 1.7, m.x + 40, 0, m.z), walk: [m.x, m.z] };
  }
  // the tallest escarpment from its foot (C1's spot, found on the grid)
  const sc = R.features.filter(f => f.kind === 'scarp').sort((a, b) => b.size - a.size)[0];
  if (sc) {
    const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = -sc.toward[0] / l, uz = -sc.toward[1] / l;
    let fx = sc.x, fz = sc.z; for (let k = 0; k < 60; k++) { if (slope(fx, fz) < 0.12 && P(sc.x, sc.z) - P(fx, fz) > 20) break; fx += ux * 20; fz += uz * 20; }
    out.scarp = cam(fx + ux * 220 + uz * 120, fz + uz * 220 - ux * 120, 34, sc.x, P(sc.x, sc.z), sc.z);
    out.scarpnear = cam(fx + ux * 40 + uz * 20, fz + uz * 40 - ux * 20, 2, sc.x, P(sc.x, sc.z) * 0.5 + P(fx, fz) * 0.5, sc.z);
  }
  const cn = R.features.filter(f => f.kind === 'canyon').sort((a, b) => b.size - a.size)[0];
  if (cn) {
    let best = null; for (let a = 0; a < 6.28; a += 0.2) for (const d of [60, 90, 120, 160]) { const x = cn.x + Math.sin(a) * d, z = cn.z + Math.cos(a) * d, rise = P(x, z) - P(cn.x, cn.z); if (!best || rise > best.rise) best = { a, rise, x, z }; }
    out.canyon = cam(cn.x - Math.sin(best.a) * 30, cn.z - Math.cos(best.a) * 30, 2.5, best.x, P(cn.x, cn.z) + best.rise * 0.55, best.z);
  }
  return out;
});
console.log('spots', JSON.stringify(spots));
const settle = async () => { await page.waitForTimeout(800); for (let i = 0; i < 60; i++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); } await page.waitForTimeout(1500); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); K.shadows?.update?.(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2) };
});
const snap = async k => { await page.evaluate(() => { const t = document.querySelector('#lag-toast'); if (t) t.hidden = true; }); await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 84 }); };
for (const [k, s] of Object.entries(spots)) {
  if (only && !only.includes(k)) continue;
  if (k === 'jeep') continue;
  await page.evaluate(s => {
    const K = window.realmkit; K.setView('fly'); K.ctl.setMode?.('fly', [s.x, s.z]);
    K.camera.position.set(s.x, s.y, s.z);
    const dx = s.tx - s.x, dz = s.tz - s.z; K.ctl.fly.yaw = Math.atan2(-dx, -dz); K.ctl.fly.pitch = Math.atan2(s.ty - s.y, Math.hypot(dx, dz));
  }, s);
  await settle();
  report.frames[k] = await frameMs();
  await snap(k);
  console.log('shot', k, JSON.stringify(report.frames[k]));
}
if (spots.jeep && (!only || only.includes('jeep'))) {
  await page.evaluate(w => window.realmkit.setView('walk', w), spots.jeep.walk);
  await page.waitForTimeout(5000);
  // face east (+x): the jeep spawns 7 m in front, side on, then turns to drive east
  await page.evaluate(() => { const W = window.realmkit.ctl.walker; W.yaw = W.camYaw = -Math.PI / 2; });
  await page.click('[data-drive]');
  await page.waitForFunction(() => window.realmkit?.drive?.session && window.realmkit.drive.drive.vehicles.length, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.realmkit.drive.getIn());
  await page.waitForTimeout(800);
  // drive: full throttle, ride numbers sampled each frame for 6 s
  await page.keyboard.down('KeyW');
  report.jeep = await page.evaluate(async () => {
    const D = window.realmkit.drive, v = D.session.seated, dk = D.drive, t0 = performance.now(), n = v.phys.wheels.length;
    let frames = 0, off = 0, tiltMax = 0, hard = 0, dist = 0, last = [...v.state.pos];
    while (performance.now() - t0 < 6000) {
      await new Promise(r => requestAnimationFrame(r));
      const s = v.state; frames++; if (s.contacts < n) off++; if (s.wheels.some(w => w.hard)) hard++;
      tiltMax = Math.max(tiltMax, dk.tilt(v)); dist += Math.hypot(s.pos[0] - last[0], s.pos[2] - last[2]); last = [...s.pos];
    }
    return { km_h: +(Math.abs(v.state.forward) * 3.6).toFixed(1), metres: +dist.toFixed(1), wheelOff: +(off / frames).toFixed(3), bottomedOut: +(hard / frames).toFixed(3), tiltMax: +tiltMax.toFixed(1), physicsMs: +dk.stats.physicsMs.toFixed(3) };
  });
  await snap('jeep');
  await page.keyboard.up('KeyW');
  report.frames.jeep = await frameMs();
  console.log('jeep', JSON.stringify(report.jeep), JSON.stringify(report.frames.jeep));
  // flip back upright: lay the jeep on its side, the button shows (touch: "Flip back"), use it, on its wheels again
  // (desktop: on its roof; phone: on its side — a jeep dropped on its side on flat ground can roll back by itself)
  await page.evaluate(roof => {
    const D = window.realmkit.drive.drive, v = window.realmkit.drive.session.seated, { J, world } = D, p = v.state.pos, s = Math.SQRT1_2;
    const l = world.toLocal([p[0], p[1] + (roof ? 2.2 : 1.2), p[2]]), rp = new J.RVec3(...l), rq = roof ? new J.Quat(0, 0, 1, 0) : new J.Quat(0, 0, s, s), z = new J.Vec3(0, 0, 0);
    world.bi.SetPositionRotationAndVelocity(v.body.GetID(), rp, rq, z, z); J.destroy(rp); J.destroy(rq); J.destroy(z);
  }, !phone);
  await page.waitForTimeout(3500);
  const btn = phone ? '.dk-touch [data-a="upright"]' : '.dk-btns [data-a="upright"]';
  report.flip = { tilt: await page.evaluate(() => +window.realmkit.drive.drive.tilt(window.realmkit.drive.session.seated).toFixed(0)), shown: await page.isVisible(btn) };
  await snap('flip-side');
  if (phone) await page.tap(btn); else await page.keyboard.press('KeyQ');
  await page.waitForTimeout(2500);
  report.flip.after = await page.evaluate(() => { const v = window.realmkit.drive.session.seated; return { tilt: +window.realmkit.drive.drive.tilt(v).toFixed(1), contacts: v.state.contacts }; });
  report.flip.hiddenAfter = !(await page.isVisible(btn));
  await snap('flip-righted');
  console.log('flip', JSON.stringify(report.flip));
}
report.errors = errs;
writeFileSync(`${OUT}${tag}-report.json`, JSON.stringify(report, null, 1));
console.log('errors', errs.length); for (const e of errs.slice(0, 5)) console.log('  ', e);
await browser.close();

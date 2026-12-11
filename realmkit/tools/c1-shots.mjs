// Realm Kit C1 — cliffs + waterfalls at the same spots every run (before / after), found in the realm itself:
//   scarp        an escarpment (the tallest 'scarp' place) from its foot, ~220 m out, low
//   scarpfar     the same escarpment from 1.6 km (mid distance: the face must stay one face)
//   canyon       a canyon wall from the canyon floor (the 'canyon' place), on foot height
//   butte        a red-canyons butte from ~300 m, a little above its foot
//   alpine       the steepest alpine face near the tree line, from ~260 m
//   dune         a dune ridge from 40 m up (seed 47: rock / sand edges; run with SEED=47 ONLY=dune,dunenear)
//   dunenear     the same slip face from 12 m (the edge per pixel, not triangle teeth)
//   fall / fall2 the two biggest waterfalls (drop × √width) from in front, close (~1.3 × drop)
//   fallmid      the biggest fall from ~900 m
//   lakecliff    a lake whose shore is steepest (a lake against a cliff), from over the water
// node realmkit/tools/c1-shots.mjs     SEED=1 SIZE=32768 TAG=after ONLY=scarp,fall PHONE=1 QUERY=&q=low BASE=url
// → test-results/realmkit/c1/<tag>[-phone]-<seed>-<spot>.jpg (+ frame medians in <tag>…-frames.json).
// Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/c1/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}&time=10.5&fresh=1` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
const readyS = +((Date.now() - t0) / 1000).toFixed(1);
console.log('ready in', readyS, 's');
const spots = await page.evaluate(() => {
  const R = window.realm, W = R.water, S = R.size, out = {}, so = R.newSurfaceOut();
  const H = (x, z) => R.heightAt(x, z, 4);
  const grad = (x, z, e = 6) => [(H(x + e, z) - H(x - e, z)) / (2 * e), (H(x, z + e) - H(x, z - e)) / (2 * e)];
  const prov = (x, z) => { R.surfaceAt(x, z, H(x, z), 0, so); return so.prov; };
  // camera at (x, z) `alt` over the ground (or at absolute y), looking at (tx, ty, tz)
  const cam = (x, z, alt, tx, ty, tz, abs = null) => ({ x, z, y: abs ?? Math.max(0, H(x, z)) + alt, tx, ty, tz });
  // escarpment: the tallest scarp place; walk downhill from its middle to the foot
  const sc = R.features.filter(f => f.kind === 'scarp').sort((a, b) => b.size - a.size)[0];
  if (sc) {
    const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = -sc.toward[0] / l, uz = -sc.toward[1] / l;      // toward the low side
    let fx = sc.x, fz = sc.z; for (let k = 0; k < 60; k++) { const [gx, gz] = grad(fx, fz); if (Math.hypot(gx, gz) < 0.12 && H(sc.x, sc.z) - H(fx, fz) > 20) break; fx += ux * 20; fz += uz * 20; }
    const cx = fx + ux * 220 + uz * 120, cz = fz + uz * 220 - ux * 120;
    out.scarp = cam(cx, cz, 34, sc.x, H(sc.x, sc.z), sc.z);
    out.scarpfar = cam(sc.x + ux * 1600 + uz * 500, sc.z + uz * 1600 - ux * 500, 160, sc.x, H(sc.x, sc.z), sc.z);
  }
  // canyon: the canyon place's middle, standing on the floor, looking across at a wall
  const cn = R.features.filter(f => f.kind === 'canyon').sort((a, b) => b.size - a.size)[0];
  if (cn) {
    let best = null; for (let a = 0; a < 6.28; a += 0.2) { for (const d of [60, 90, 120, 160]) { const x = cn.x + Math.sin(a) * d, z = cn.z + Math.cos(a) * d, rise = H(x, z) - H(cn.x, cn.z); if (!best || rise > best.rise) best = { a, d, rise, x, z }; } }
    const b = best, back = 30;
    out.canyon = cam(cn.x - Math.sin(b.a) * back, cn.z - Math.cos(b.a) * back, 2.5, b.x, H(cn.x, cn.z) + b.rise * 0.55, b.z);
  }
  // butte + alpine face + lake by a cliff: a coarse scan
  let butte = null, alp = null;
  for (let z = 1200; z < S - 1200; z += 160) for (let x = 1200; x < S - 1200; x += 160) {
    const h = H(x, z); if (h < 2 || R.waterAt(x, z) !== null) continue;
    const p = prov(x, z);
    if (p === 'red-canyons') {
      // a butte: higher than every point 220 m round it by 60 m+
      let lo = 1e9; for (let a = 0; a < 6.28; a += 0.8) lo = Math.min(lo, H(x + Math.sin(a) * 240, z + Math.cos(a) * 240));
      const rise = h - lo; if (rise > 55 && (!butte || rise > butte.rise)) butte = { x, z, rise, lo };
    }
    if (p === 'alpine') {
      const [gx, gz] = grad(x, z), sl = Math.hypot(gx, gz);
      if (sl > 1.1 && (!alp || sl > alp.sl)) alp = { x, z, sl, gx, gz, h };
    }
  }
  if (butte) out.butte = cam(butte.x + 330, butte.z + 190, 25, butte.x, butte.lo + butte.rise * 0.5, butte.z);
  if (alp) { const l = alp.sl, ux = -alp.gx / l, uz = -alp.gz / l; out.alpine = cam(alp.x + ux * 280, alp.z + uz * 280, 40, alp.x, alp.h, alp.z); }
  // dune ridge: the steepest dune slip face near the middle (seed 47 has the owner's)
  let dune = null;
  for (let z = 1200; z < S - 1200; z += 130) for (let x = 1200; x < S - 1200; x += 130) {
    if (prov(x, z) !== 'dune-sea' || R.waterAt(x, z) !== null) continue;
    const [gx, gz] = grad(x, z, 3), sl = Math.hypot(gx, gz), d = Math.hypot(x - S / 2, z - S / 2);
    if (sl > 0.55 && (!dune || d < dune.d)) dune = { x, z, gx, gz, sl, d };
  }
  if (dune) { const l = dune.sl, ux = -dune.gx / l, uz = -dune.gz / l; out.dune = cam(dune.x + ux * 90 + uz * 40, dune.z + uz * 90 - ux * 40, 40, dune.x, H(dune.x, dune.z), dune.z); out.dunenear = cam(dune.x + ux * 22 + uz * 8, dune.z + uz * 22 - ux * 8, 6, dune.x, H(dune.x, dune.z), dune.z); }
  // waterfalls
  const falls = W.falls.slice().sort((a, b) => b.h * Math.sqrt(b.w) - a.h * Math.sqrt(a.w));
  falls.slice(0, 2).forEach((f, i) => {
    const l = Math.hypot(f.dir[0], f.dir[1]), dx = f.dir[0] / l, dz = f.dir[1] / l, back = Math.max(70, f.h * 1.3 + f.w);
    out['fall' + (i ? i + 1 : '')] = cam(f.x + dx * back + dz * back * 0.25, f.z + dz * back - dx * back * 0.25, 0, f.x, (f.top + f.bottom) / 2, f.z, f.bottom + Math.max(6, f.h * 0.35));
    if (!i) out.fallmid = cam(f.x + dx * 900 + dz * 300, f.z + dz * 900 - dx * 300, 0, f.x, (f.top + f.bottom) / 2, f.z, f.top + 120);
  });
  // a lake against a cliff: the shore point with the most ground within 120 m above the level
  let lc = null;
  for (const lk of W.lakes.filter(l => !l.dry && l.area > 2e5)) for (let i = 0; i < lk.ring.length; i += 2) {
    const [x, z] = lk.ring[i], a = Math.atan2(x - lk.x, z - lk.z);
    const rise = H(x + Math.sin(a) * 120, z + Math.cos(a) * 120) - lk.level;
    if (!lc || rise > lc.rise) lc = { x, z, a, rise, lv: lk.level };
  }
  if (lc) out.lakecliff = cam(lc.x - Math.sin(lc.a) * 320, lc.z - Math.cos(lc.a) * 320, 0, lc.x, lc.lv + lc.rise * 0.4, lc.z, lc.lv + 35);
  return out;
});
console.log('spots', JSON.stringify(spots));
const frames = {};
for (const [k, s] of Object.entries(spots)) {
  if (only && !only.includes(k)) continue;
  await page.evaluate(s => {
    const K = window.realmkit;
    K.setView('fly'); K.ctl.setMode?.('fly', [s.x, s.z]);
    K.camera.position.set(s.x, s.y, s.z);
    const dx = s.tx - s.x, dz = s.tz - s.z;
    K.ctl.fly.yaw = Math.atan2(-dx, -dz); K.ctl.fly.pitch = Math.atan2(s.ty - s.y, Math.hypot(dx, dz));
  }, s);
  await page.waitForTimeout(800);
  for (let i = 0; i < 60; i++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(1800);
  // the whole frame (shadows + render + one pixel read back) 30 times: not capped by the screen's refresh
  frames[k] = await page.evaluate(async () => {
    const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
    for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows?.update?.(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
    ms.sort((a, b) => a - b); return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2) };
  });
  await page.evaluate(() => { const t = document.querySelector('#lag-toast'); if (t) t.hidden = true; });
  await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 84 });
  console.log('shot', k, JSON.stringify(frames[k]));
}
const timings = await page.evaluate(() => window.realm.timings || null);
writeFileSync(`${OUT}${tag}-frames.json`, JSON.stringify({ ready: readyS, timings, frames, errors: errs }, null, 1));
console.log('errors', errs.length); for (const e of errs.slice(0, 5)) console.log('  ', e);
await browser.close();

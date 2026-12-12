// Drive Kit R320 (2026-12-12, owner: "The dirtbike and bicycle are super weak … I can walk faster than the bicycle.")
// in Realm Kit's own page, seed 47 (the report's realm): the walker's real run speed, the bicycle against a runner on a
// road (a second Tabard traveller runs beside it at the walker's run speed), the bicycle up a ~10° slope and the
// motorbike up a ~20° slope from a standing start (grade measured under the wheels, km/h every half second).
// Takes the machine-wide heavy-job lock (Playwright is hooked: tools/browser-guard.cjs). ONE browser run at a time.
//   node drivekit/tools/r320-shots.mjs        BASE=http://localhost:8401/  SEED=47
// → drivekit/shots/r320/desk-*.jpg, report-desk.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRealms } from './score.mjs';
const OUT = fileURLToPath(new URL('../shots/r320/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8401/', SEED = +(process.env.SEED || 47);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
const report = { seed: SEED };
const shot = async name => { await page.screenshot({ path: `${OUT}desk-${name}.jpg`, type: 'jpeg', quality: 84 }); console.log('  shot', `desk-${name}.jpg`); };

const t0 = Date.now();
await page.goto(`${BASE}realmkit/?seed=${SEED}&view=walk`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
report.readyS = (Date.now() - t0) / 1000;

// places (found in Node on the same realm: tools/score.mjs loadRealms): a straight gentle road stretch (≥ 220 m, grade
// under 3 %), a dry straight ~10° climb (45 m) and a ~20° one (30 m)
const [RN] = loadRealms([SEED]);
report.places = findPlaces(RN);
report.places.check = await page.evaluate(P => [P.road.from, P.c10?.at, P.c20?.at].filter(Boolean).map(([x, z]) => +window.realm.groundAt(x, z).toFixed(2)), report.places);
report.places.checkNode = [report.places.road.from, report.places.c10?.at, report.places.c20?.at].filter(Boolean).map(([x, z]) => +RN.groundAt(x, z).toFixed(2));
console.log(JSON.stringify(report.places));
const P = report.places;

// the walker's own run speed on the road
await page.evaluate(([x, z, c, s]) => window.realmkit.setView('walk', [x, z]), [...P.road.from, ...P.road.dir]);
await page.waitForTimeout(5000);
await page.evaluate(([x, z, c, s]) => { const W = window.realmkit.ctl.walker; W.yaw = W.camYaw = Math.atan2(-c, -s); }, [...P.road.from, ...P.road.dir]);
await page.keyboard.down('KeyW'); await page.waitForTimeout(3000);
report.walker = await page.evaluate(() => { const W = window.realmkit.ctl.walker; return { speedKmh: +(W.speed * 3.6).toFixed(1), speeds: window.realmkit.ctl.speeds }; });
await page.keyboard.up('KeyW');
await shot('walker-running');

// start the drive layer
await page.click('[data-drive]');
await page.waitForFunction(() => window.realmkit?.drive?.session, null, { timeout: 60000 });
await page.waitForTimeout(1500);

/** Put `model` at `at` facing `dir`, get on, hold W for `ms`; samples every 0.5 s: km/h, metres along, grade under. */
async function ride(model, at, dir, ms, { during } = {}) {
  await page.evaluate(async ([mm, x, z, c, s]) => {
    const D = window.realmkit.drive, S = D.session; if (S.seated) S.exit(true); for (const o of [...D.drive.vehicles]) S.remove(o);
    const v = await D.place(mm, [x, z], Math.atan2(c, s)); S.enter(v, 0); S.cam?.snap?.();
  }, [model, ...at, ...dir]);
  await page.waitForTimeout(1200);
  const start = await page.evaluate(() => [...window.realmkit.drive.session.seated.state.pos]);
  await page.keyboard.down('KeyW');
  const samples = [];
  for (let t = 0; t < ms; t += 500) {
    await page.waitForTimeout(500);
    const s = await page.evaluate(([x0, y0, z0, c, s]) => {
      const D = window.realmkit.drive, v = D.session.seated, p = v.state.pos;
      return { t: 0, kmh: +(v.state.forward * 3.6).toFixed(1), along: +((p[0] - x0) * c + (p[2] - z0) * s).toFixed(1), up: +(p[1] - y0).toFixed(1), tilt: +D.drive.tilt(v).toFixed(1), surfaces: [...new Set(v.surfaces)] };
    }, [...start, ...dir]);
    s.t = (t + 500) / 1000; samples.push(s);
    if (during) await during(s);
  }
  await page.keyboard.up('KeyW');
  return samples;
}

// 1. the motorbike up ~20° from a standing start
if (P.c20) {
  let shotTaken = false;
  report.motorbike20 = await ride('motorbike', P.c20.at, P.c20.dir, 6000, { during: async s => { if (!shotTaken && s.along > 12) { shotTaken = true; await shot('motorbike-20deg'); } } });
  report.motorbike20.unshift({ grade: P.c20 });
}
// 2. the bicycle up ~10°
if (P.c10) {
  let shotTaken = false;
  report.bicycle10 = await ride('bicycle', P.c10.at, P.c10.dir, 9000, { during: async s => { if (!shotTaken && s.along > 15) { shotTaken = true; await shot('bicycle-10deg'); } } });
  report.bicycle10.unshift({ grade: P.c10 });
}
// 3. the bicycle against a runner on the road: a second traveller runs at the walker's run speed from where the bicycle
//    passes 30 km/h, 1.6 m to its side and 8 m ahead
await page.evaluate(async () => {
  const THREE = await import('three'), m = await import('../planetkit/js/hero.js');
  const h = m.createHero({ THREE, scene: window.realmkit.scene, quality: 'low' }); await h.ready;
  window.realmkit.scene.add(h.group); h.group.visible = false; window.__runner = h;
});
let runner = null, passShot = false;
report.bicycleRoad = await ride('bicycle', P.road.from, P.road.dir, 16000, { during: async s => {
  if (!runner && s.kmh >= 30) {
    runner = true;
    await page.evaluate(([c, s, run]) => {
      const D = window.realmkit.drive, v = D.session.seated, p = v.state.pos, h = window.__runner, R = window.realm;
      const st = { x: p[0] + c * 8 + s * 1.6, z: p[2] + s * 8 - c * 1.6, t: performance.now() };
      h.group.visible = true; h.group.rotation.y = Math.atan2(c, s);
      const tick = () => {
        const now = performance.now(), dt = (now - st.t) / 1000; st.t = now;
        st.x += c * run * dt; st.z += s * run * dt;
        h.group.position.set(st.x, R.groundAt(st.x, st.z), st.z);
        h.set({ speed: run, moving: true, run: true, grounded: true }); h.update(dt);
        window.__runnerAt = [st.x, st.z];
        if (h.group.visible) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, [...P.road.dir, report.walker.speeds?.run || 8.5]);
  }
  if (runner) {
    const gap = await page.evaluate(([c, s]) => { const p = window.realmkit.drive.session.seated.state.pos, r = window.__runnerAt; return r ? (p[0] - r[0]) * c + (p[2] - r[1]) * s : null; }, P.road.dir);
    s.aheadOfRunner = gap == null ? null : +gap.toFixed(1);
    if (!passShot && gap != null && gap > -3.5) { passShot = true; await shot('bicycle-overtakes-runner'); }
  }
} });
await shot('bicycle-past-runner');
report.lag = await page.evaluate(() => window.realmkit.lag.summary?.());
report.errors = errs;
writeFileSync(`${OUT}report-desk.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).slice(0, 7000));
console.log(errs.length ? `${errs.length} console errors` : '0 console errors');
await browser.close();

function findPlaces(R) {
  const H = (x, z) => R.groundAt(x, z), dry = (x, z) => { const w = R.waterAt(x, z); return !(w != null && w > H(x, z) - 0.3); };
  let road = null;
  for (const r of R.roads()) {
    const p = r.pts, n = p.length / 4;                       // pts: x, z, y, · per point
    for (let i = 0; i < n - 2 && !road; i += 2) {
      let len = 0, j = i;
      for (; j < n - 1 && len < 220; j++) len += Math.hypot(p[4 * j + 4] - p[4 * j], p[4 * j + 5] - p[4 * j + 1]);
      if (len < 220) continue;
      const ax = p[4 * i], az = p[4 * i + 1], bx = p[4 * j], bz = p[4 * j + 1], chord = Math.hypot(bx - ax, bz - az);
      if (chord < len * 0.985) continue;
      let ok = true; const c = (bx - ax) / chord, s = (bz - az) / chord;
      for (let t = 0; t <= chord && ok; t += 5) { const x = ax + c * t, z = az + s * t; if (!dry(x, z) || Math.abs(H(x + c * 4, z + s * 4) - H(x - c * 4, z - s * 4)) / 8 > 0.03) ok = false; }
      if (ok) road = { from: [ax, az], dir: [c, s], len: +chord.toFixed(1), tier: r.tier };
    }
    if (road) break;
  }
  const climb = (deg, tol, LEN, SIDE, RAD) => {
    const S = R.size, want = Math.tan(deg * Math.PI / 180); let rnd = 12345; const rr = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const c0 = road.from;
    for (let k = 0; k < 200000; k++) {
      const rad = 100 + rr() * RAD, a0 = rr() * 6.283, x = c0[0] + Math.cos(a0) * rad, z = c0[1] + Math.sin(a0) * rad;
      if (x < 200 || z < 200 || x > S - 200 || z > S - 200 || !dry(x, z)) continue;
      const gx = (H(x + 3, z) - H(x - 3, z)) / 6, gz = (H(x, z + 3) - H(x, z - 3)) / 6, g = Math.hypot(gx, gz);
      if (Math.abs(g - want) > tol) continue;
      const c = gx / g, s = gz / g;
      let ok = true, lo = 1e9, hi = -1e9;
      for (let t = 0; t <= LEN && ok; t += 3) {
        const px = x + c * t, pz = z + s * t;
        const gg = (H(px + c * 3, pz + s * 3) - H(px - c * 3, pz - s * 3)) / 6, side = Math.abs(H(px - s * 2, pz + c * 2) - H(px + s * 2, pz - c * 2)) / 4;
        if (!dry(px, pz) || Math.abs(gg - want) > tol * 2 || side > SIDE) ok = false;
        lo = Math.min(lo, gg); hi = Math.max(hi, gg);
      }
      if (!ok) continue;
      const mean = (H(x + c * LEN, z + s * LEN) - H(x, z)) / LEN;
      return { at: [x, z], dir: [c, s], len: LEN, grade: +(mean * 100).toFixed(1), deg: +(Math.atan(mean) * 57.3).toFixed(1), from: +(Math.atan(lo) * 57.3).toFixed(1), to: +(Math.atan(hi) * 57.3).toFixed(1) };
    }
    return null;
  };
  return { road, c10: climb(10, 0.03, 45, 0.15, 4000), c20: climb(20, 0.05, 30, 0.3, 15000) };
}

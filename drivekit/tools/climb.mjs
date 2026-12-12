// Drive Kit — climb + speed bench for the two-wheelers (R320, 2026-12-12; owner: "the dirtbike and bicycle are super
// weak … struggle at just 10 degree incline. I can walk faster than the bicycle."). Headless Node, Jolt only (no realm,
// no browser, no lock needed: a few seconds of CPU).
//   node drivekit/tools/climb.mjs [--models bicycle,motorbike] [--json out.json]
//   import { topSpeed, climb, spinUp } from './climb.mjs'   (tests/r320.test.mjs)
import { createDrive, rotate } from '../js/drive.js';

const FAR = [30000, -22000];
const kmh = v => v.state.forward * 3.6;
const step = (d, v, inp, n) => { for (let i = 0; i < n; i++) { v.drive(inp); d.step(1 / 60); } };
const GO = { throttle: 1, steer: 0, handbrake: 0 };

/** Flat top speed (km/h after `secs` of full throttle) and the time to reach `mark` km/h. */
export async function topSpeed(model, { surface = 'grass', secs = 40, mark = 30, preset = null } = {}) {
  const d = await createDrive({ ground: { heightAt: () => 250 }, surface: () => surface });
  const v = d.addVehicle(model, preset, { at: FAR, yaw: 0 }); d.enter(v, 'me', 0); step(d, v, { throttle: 0, handbrake: 1 }, 30);
  let tMark = null;
  for (let i = 0; i < secs * 60; i++) { v.drive(GO); d.step(1 / 60); if (tMark === null && kmh(v) >= mark) tMark = i / 60; }
  const r = { top: kmh(v), tMark }; d.dispose(); return r;
}

/** Up a straight slope of `deg` degrees: `runup` m of flat first (0 = a standing start on the slope). Reports whether it
 *  made `len` m up the slope, the slowest and the steady speed on it (km/h, last half), the worst tilt from upright,
 *  the most nose-up past the slope (a wheelie, degrees) and the most sideways lean, time. */
export async function climb(model, deg, { runup = 0, len = 60, surface = 'grass', secs = 60, preset = null } = {}) {
  const g = Math.tan(deg * Math.PI / 180), z0 = FAR[1] + runup;
  const B = 6, ground = { heightAt: (x, z) => { const u = z - z0; return 50 + (u <= -B / 2 ? 0 : u >= B / 2 ? u * g : g * (u + B / 2) ** 2 / (2 * B)); } };   // a 6 m rounded toe
  const d = await createDrive({ ground, surface: () => surface });
  const v = d.addVehicle(model, preset, { at: [FAR[0], runup ? FAR[1] : z0 + 2], yaw: 0 }); d.enter(v, 'me', 0);
  step(d, v, { throttle: 0, handbrake: 1 }, 30);
  const sp = []; let worst = 0, wheelie = 0, lean = 0, t = 0, fell = false;
  for (; t < secs * 60; t++) {
    v.drive(GO); d.step(1 / 60);
    const up = v.state.pos[2] - z0;
    worst = Math.max(worst, d.tilt(v));
    const f = rotate(v.cur.quat, [0, 0, 1]), rt = rotate(v.cur.quat, [1, 0, 0]);
    if (v.state.pos[2] > z0 + 3) wheelie = Math.max(wheelie, Math.asin(Math.max(-1, Math.min(1, f[1]))) * 180 / Math.PI - deg);   // nose up past the slope
    lean = Math.max(lean, Math.abs(Math.asin(Math.max(-1, Math.min(1, rt[1])))) * 180 / Math.PI);
    if (d.tilt(v) > 65) { fell = true; break; }
    if (up > 3) sp.push([up, kmh(v)]);
    if (up >= len) break;
  }
  const up = v.state.pos[2] - z0;
  const late = sp.filter(([u]) => u > Math.min(up, len) / 2).map(s => s[1]);
  const r = { deg, grade: Math.round(g * 1000) / 10, made: up >= len, up: Math.round(up * 10) / 10, slow: sp.length ? Math.min(...sp.map(s => s[1])) : 0,
    steady: late.length ? late.reduce((a, b) => a + b, 0) / late.length : 0, worst, wheelie, lean, fell, time: t / 60 };
  d.dispose(); return r;
}

if (process.argv[1]?.endsWith('climb.mjs')) {
  const arg = (k, def) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : def; };
  const models = arg('models', 'bicycle,motorbike').split(','), preset = arg('over') ? JSON.parse(arg('over')) : null;
  const out = {};
  for (const m of models) {
    const o = out[m] = {};
    for (const s of ['paved', 'grass']) { const r = await topSpeed(m, { surface: s, mark: m === 'bicycle' ? 25 : 60, preset }); o['top_' + s] = r; }
    const cases = m === 'bicycle' ? [[5, 0], [10, 0], [15, 0], [20, 0]] : [[10, 0], [20, 0], [25, 0], [30, 0], [30, 30], [35, 30]];
    for (const [deg, runup] of cases) for (const s of m === 'bicycle' ? ['paved', 'grass'] : ['dirt', 'grass']) o[`climb_${deg}_${runup}_${s}`] = await climb(m, deg, { runup, surface: s, preset });
    for (const [k, r] of Object.entries(o)) console.log(m, k, JSON.stringify(r, (key, val) => typeof val === 'number' ? Math.round(val * 10) / 10 : val));
  }
  const j = arg('json'); if (j) (await import('node:fs')).writeFileSync(j, JSON.stringify(out, null, 1));
}

// Planet Kit — the ship's flight, pure and repeatable (same start + same controls + same steps → the same numbers,
// bit for bit: only + − × ÷ and √, and dmath.js for exp — no Math.sin / cos / exp, whose last digit can differ between
// browsers).
//
//   const s = newShip({ body: 'planet', pos, up, heading })   // standing on the ground
//   step(s, ctl, h, env)            // one fixed step of h seconds
//   advance(s, ctl, dt, env)        // dt seconds in as many steps as it needs (bigger steps only when coasting in space)
//   env = { sys (system.js), ground: { planet(dir) → m, moon(dir) → m }, cfg (bodies.json "ship"),
//           water?(body, dir, t) → the water surface (m above sea level, with the swell) or null }
//   ctl = { throttle 0…1 (main engine, along the nose), lift −1…1 (the four downward thrusters), pitch / yaw / roll −1…1
//           (turn rates), hold: null | { nose: [x,y,z], up?: [x,y,z] } (turn towards a pose: autopilot / steady) }
//
// One flight model from the ground to the moon, blending by air density (PLAN.md §2.7):
//   * in thick air (low down) it flies like an arcade plane: the air swings the velocity towards the nose, wings hold
//     it up once it is fast, drag caps its speed;
//   * the air thins with height (scale height 8 km) and is gone by 70 km, so above ~25 km those helpers fade to
//     nothing and what is left is gravity + thrust: real orbits;
//   * gravity is the body whose sphere of influence the ship is in (planet, or the moon inside ~2,400 km of it): the
//     state is kept relative to that body and re-expressed at the boundary (patched conics).
// Ship frame: +z = nose, +y = up (the lift thrusters push this way), +x = left wing. q = [x, y, z, w] turns ship → world.

import { dexp } from './dmath.js';

// ---------------------------------------------------------------- small vector / quaternion helpers (no trig)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lenOf = a => Math.sqrt(dot(a, a));
const nrm = a => { const l = lenOf(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function rotate(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qnorm = q => { const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
// sin / cos of a small angle by their series (|x| ≤ 0.5 here: error < 1e-9) — the same digits on every machine
const sinS = x => { const x2 = x * x; return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72)))); };
const cosS = x => { const x2 = x * x; return 1 - x2 / 2 * (1 - x2 / 12 * (1 - x2 / 30 * (1 - x2 / 56))); };
/** Rotation of `a` radians about a ship axis (unit). */
const qAxis = (ax, a) => { const s = sinS(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, cosS(a / 2)]; };
/** The pose whose nose and up are these (up is made square to the nose). */
export function qFromNoseUp(nose, up) {
  const z = nrm(nose);
  let x = crs(up, z); if (lenOf(x) < 1e-9) x = crs([0, 0, 1], z); if (lenOf(x) < 1e-9) x = crs([1, 0, 0], z);
  x = nrm(x); const y = crs(z, x);
  // rotation matrix columns x, y, z → quaternion (Shepperd)
  const m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return qnorm(q);
}
/** Turn q towards t by at most `step` radians (normalised blend: no trig). */
function towards(q, t, step) {
  let d = q[0] * t[0] + q[1] * t[1] + q[2] * t[2] + q[3] * t[3];
  if (d < 0) { t = [-t[0], -t[1], -t[2], -t[3]]; d = -d; }
  const ang = 2 * Math.sqrt(Math.max(0, 1 - d * d));          // ≈ the angle between them (exact for small angles)
  const f = ang <= step ? 1 : step / ang;
  return qnorm([q[0] + (t[0] - q[0]) * f, q[1] + (t[1] - q[1]) * f, q[2] + (t[2] - q[2]) * f, q[3] + (t[3] - q[3]) * f]);
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the ship
/** A ship standing on a body: pos = a point on the ground (body-centred), facing `heading` (a world direction along the ground). */
export function newShip({ body = 'planet', pos, heading = null, t = 0 }) {
  const up = nrm(pos);
  let fwd = heading || crs([0, 1, 0], up);
  fwd = nrm([fwd[0] - up[0] * dot(fwd, up), fwd[1] - up[1] * dot(fwd, up), fwd[2] - up[2] * dot(fwd, up)]);
  return { body, p: pos.slice(), v: [0, 0, 0], q: qFromNoseUp(fwd, up), t, landed: true, impact: 0, hardLandings: 0, soiChanges: 0, air: 0 };
}

/** How dense the air is at the ship (0 … 1 of sea level, 0 above 70 km, 0 at the moon). */
export function airAt(s, env) {
  if (s.body !== 'planet') return 0;
  const A = env.sys.planet.air;
  const alt = lenOf(s.p) - env.sys.planet.R;
  return dexp(-Math.max(0, alt) / A.dragHeight) * (1 - smooth(A.fade[0], A.fade[1], alt));
}

const ms = { pos: [0, 0, 0], vel: [0, 0, 0] };
export function step(s, ctl, h, env) {
  const C = env.cfg, B = env.sys.bodies[s.body];
  // --- turning
  if (ctl.hold) {
    const up = ctl.hold.up || rotate(s.q, [0, 1, 0]);
    s.q = towards(s.q, qFromNoseUp(ctl.hold.nose, up), (ctl.hold.rate || 1.6) * h);
  } else {
    const p = ctl.pitch || 0, y = ctl.yaw || 0, r = ctl.roll || 0;
    if (p) s.q = qmul(s.q, qAxis([1, 0, 0], -p * C.turn[0] * h));
    if (y) s.q = qmul(s.q, qAxis([0, 1, 0], y * C.turn[1] * h));
    if (r) s.q = qmul(s.q, qAxis([0, 0, 1], r * C.turn[2] * h));
    s.q = qnorm(s.q);
  }
  const nose = rotate(s.q, [0, 0, 1]), shipUp = rotate(s.q, [0, 1, 0]);
  const rl = lenOf(s.p), up = [s.p[0] / rl, s.p[1] / rl, s.p[2] / rl];
  const g = B.mu / (rl * rl);
  // --- forces
  const thr = Math.max(0, Math.min(1, ctl.throttle || 0)) * C.mainAccel, lift = Math.max(-1, Math.min(1, ctl.lift || 0)) * C.liftAccel;
  const a = [nose[0] * thr + shipUp[0] * lift - up[0] * g, nose[1] * thr + shipUp[1] * lift - up[1] * g, nose[2] * thr + shipUp[2] * lift - up[2] * g];
  const gHalf = [up[0] * g * 0.5, up[1] * g * 0.5, up[2] * g * 0.5];   // gravity is given half now, half after the move (leapfrog)
  const air = airAt(s, env); s.air = air;
  if (s.landed) {
    // standing: stays put until the engines lift it (more push upwards than its weight)
    if (dot(a, up) > 0.05 * g + 0.05) s.landed = false;
    else {
      s.v = [0, 0, 0];
      const f = rotate(s.q, [0, 0, 1]);
      s.q = towards(s.q, qFromNoseUp([f[0] - up[0] * dot(f, up), f[1] - up[1] * dot(f, up), f[2] - up[2] * dot(f, up)], up), 1.5 * h);
      s.t += h;
      // floating: ride the swell (owner 2026-12-04: ships splash down, float and bob, and take off from the water)
      if (s.afloat && env.water) { const w = env.water(s.body, up, s.t); if (w !== null) { const r = B.R + w; s.p = [up[0] * r, up[1] * r, up[2] * r]; } }
      return s;
    }
  }
  const speed = lenOf(s.v);
  if (air > 0 && speed > 0.5) {
    // drag (caps the speed in thick air), wings (hold the ship up once it is fast and not upside down)
    const dk = C.drag * air * speed;
    a[0] -= s.v[0] * dk; a[1] -= s.v[1] * dk; a[2] -= s.v[2] * dk;
    const wing = Math.min(1, air * 3) * Math.min(1, (speed / C.wingSpeed) * (speed / C.wingSpeed)) * Math.max(0, dot(shipUp, up));
    a[0] += up[0] * g * wing; a[1] += up[1] * g * wing; a[2] += up[2] * g * wing;
  }
  // --- move: leapfrog (half a kick of gravity, the move, the other half at the new place) — second order and
  // symplectic, so orbits neither drift nor wobble
  s.v[0] += (a[0] + gHalf[0]) * h; s.v[1] += (a[1] + gHalf[1]) * h; s.v[2] += (a[2] + gHalf[2]) * h;
  if (air > 0) {
    // the air swings the velocity towards the nose (arcade), keeping the speed
    const sp = lenOf(s.v);
    const fw = sp > 1 ? dot(nose, s.v) / sp : 0;
    if (fw > 0) {
      // only when flying forwards at speed (a hovering or climbing VTOL is not steered by its wings)
      const f = Math.min(1, C.steer * Math.min(1, air * 2) * fw * fw * smooth(15, 45, sp) * h);
      const nv = nrm([s.v[0] / sp + (nose[0] - s.v[0] / sp) * f, s.v[1] / sp + (nose[1] - s.v[1] / sp) * f, s.v[2] / sp + (nose[2] - s.v[2] / sp) * f]);
      s.v = [nv[0] * sp, nv[1] * sp, nv[2] * sp];
    }
  }
  s.p[0] += s.v[0] * h; s.p[1] += s.v[1] * h; s.p[2] += s.v[2] * h;
  { const r1 = lenOf(s.p), g1 = B.mu / (r1 * r1 * r1) * 0.5 * h; s.v[0] -= s.p[0] * g1; s.v[1] -= s.p[1] * g1; s.v[2] -= s.p[2] * g1; }
  s.t += h;
  // --- the ground
  const r2 = lenOf(s.p);
  if (r2 - B.R < 12000) {
    const dir = [s.p[0] / r2, s.p[1] / r2, s.p[2] / r2];
    const ground = env.ground[s.body](dir), water = env.water ? env.water(s.body, dir, s.t) : null;
    const afloat = water !== null && water > ground;
    const gr = B.R + (afloat ? water : ground);
    if (r2 < gr) {
      s.p = [dir[0] * gr, dir[1] * gr, dir[2] * gr];
      const vr = dot(s.v, dir);
      if (vr < -1 && afloat) { s.splashT = s.t; s.splashV = -vr; }          // hit the water (the page rings it)
      if (vr < 0) { s.impact = -vr; if (-vr > C.crashSpeed) s.hardLandings++; s.v = [s.v[0] - dir[0] * vr, s.v[1] - dir[1] * vr, s.v[2] - dir[2] * vr]; }
      const k = Math.max(0, 1 - 3 * h);                                     // ground friction
      s.v = [s.v[0] * k, s.v[1] * k, s.v[2] * k];
      if (lenOf(s.v) < C.landSpeed && dot(a, dir) <= 0.05 * g + 0.05) { s.landed = true; s.afloat = afloat; s.v = [0, 0, 0]; }
    }
  }
  // --- sphere of influence: the moon's pull takes over inside its sphere, the planet's outside it
  const M = env.sys.moon;
  env.sys.moonState(s.t, ms);
  if (s.body === 'planet') {
    const dx = s.p[0] - ms.pos[0], dy = s.p[1] - ms.pos[1], dz = s.p[2] - ms.pos[2];
    if (dx * dx + dy * dy + dz * dz < M.soi * M.soi) {
      s.body = 'moon'; s.p = [dx, dy, dz]; s.v = [s.v[0] - ms.vel[0], s.v[1] - ms.vel[1], s.v[2] - ms.vel[2]]; s.soiChanges++;
    }
  } else if (lenOf(s.p) > M.soi) {
    s.body = 'planet'; s.p = [s.p[0] + ms.pos[0], s.p[1] + ms.pos[1], s.p[2] + ms.pos[2]]; s.v = [s.v[0] + ms.vel[0], s.v[1] + ms.vel[1], s.v[2] + ms.vel[2]]; s.soiChanges++;
  }
  return s;
}

/** The largest step that keeps the flight honest: 1/50 s near the ground, in the air or under thrust; when coasting in
 *  space, a small share of the local orbit (so time can be sped up a thousand times and orbits still close). */
export function maxStep(s, ctl, env) {
  const B = env.sys.bodies[s.body];
  const r = lenOf(s.p), alt = r - B.R;
  const thrust = (ctl.throttle || 0) > 0 || (ctl.lift || 0) !== 0;
  if (s.landed && !thrust) return 0.5;
  if (thrust || alt < 80000 || s.air > 0) return 0.02;
  const period = 2 * Math.PI * Math.sqrt(r * r * r / B.mu);
  return Math.max(0.02, Math.min(20, period / 3000));
}

/** dt seconds of flight in fixed-size steps. Returns the number of steps taken. */
export function advance(s, ctl, dt, env) {
  let left = dt, n = 0;
  while (left > 1e-9) {
    const hm = maxStep(s, ctl, env);
    const h = Math.min(hm, left);
    step(s, ctl, h, env);
    left -= h; n++;
  }
  return n;
}

/** Copy of a ship state (for tests and replays). */
export const cloneShip = s => JSON.parse(JSON.stringify(s));

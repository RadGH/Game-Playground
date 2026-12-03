// Larkfield — vehicles (PLAN §2.6, brainstorm-tech §3). PURE: the same code runs in the sim (Worker / server) and in the
// client's prediction of its own vehicle. A small arcade model, never a physics engine: a bicycle model turning about the
// back axle on the heightfield, speed and grip per surface, fixed step 1/30 s. No fuel, no wear, no crash damage.
//
// THE RULES THAT MATTER ("never hurt anyone", §2.6 — rules in the sim, not the client):
//   1. Each step the vehicle looks along where it is about to go (its whole rig: body, attachment, trailer) out to its
//      stopping distance v² / 2·brake + 1 m, as wide as itself + vehicles.bubbleMargin.
//   2. People and animals it will pass close to step aside (yields: a sideways velocity away from its path, a hop-step;
//      a herd all goes the same way, cows slowly on purpose) until they are 1.2 m clear.
//   3. Its speed is capped so it can always stop vehicles.stopGap (0.5 m) short of anybody, and it only creeps past
//      anyone inside the bubble. A last check on the actual step never lets it come closer than that: contact never
//      happens. Other vehicles are the same (a soft "bump" sound, both slow, no damage); walls and trees stop it.
//   4. Point-and-go steers round what is in the way (people, herds, parked cars), keeping right when it is a tie.
//   5. A friendly horn, once per person, when it had to slow sharply for them.
//   6. Crops are never crushed: anything but the tractor slows to walking pace over planted tiles.
//
//   vehicleSpec(data, kind)                      the data row + tuned top speed + footprint numbers (cached per data)
//   newVehicle(data, kind, { id, at, yaw, paint })
//   readStick(v, sp, input, env)                 point-and-go / Classic → { target (m/s, − = reverse), steer (rad), reversing }
//   stepVehicle(v, input, env, dt = DT) → { yields: [{ id, vx, vz, hop }], events: [{ kind, … }], worked? }
//       input = { mx, mz, act, mode: 'point' | 'classic' }  (point: the stick is a world direction, length = throttle;
//               classic: mz = gas (+) / brake-reverse (−), mx = steer right (+)); act held at speed = brake
//       env   = { data, walk?, surfaceAt?(x, z), roadAt?(x, z), planted?(x, z), bodies: [{ id, kind, pos, r, herd?, player? }],
//               vehicles: [other vehicle states], trailers: { id: state }, farm?, ctx?, mow?(tileKey) }
//   boxesOf(v, env) → the rig's footprint boxes · clearance(boxes, x, z, r) · rigClearance(v, env, x, z, r)
//   hitchWorld(v, sp) · canHitch(v, t, data) · hitch(v, t, data) · unhitch(v, env)
//   fitImplement(v, data, kind) · implementSpec(data, kind) · workImplement(v, env) · refillTank(v, env, dt)
//   pushOut(pos, r, vehicles, env)              a walker who walks into a stopped car slides round it
//   createFleet(data, saved) → { vehicles, trailers, crates, step, op, view, export }   the world's glue (README below)
import { tune } from './clock.js';
import { VERBS, tileAt, inFarm, idx, GROUND, DEBRIS, STATE } from './farm.js';
import { trailerSpec, newTrailer, followTrailer, jackknifeMax, eyeOf, placeOnHitch, articulation, wrap } from './trailer.js';
import * as Cr from './crates.js';
import { newBag, count } from './items.js';

export const DT = 1 / 30;
export const GRIP = Object.freeze({ tarmac: 1, gravel: 0.9, dirt: 0.85, grass: 0.8, mud: 0.55, sand: 0.6 });
/** off-road kinds grip better where it counts (PLAN: mud 0.55, jeep and tractor 0.9) */
const OFFROAD = { yes: { grass: 0.92, mud: 0.9, sand: 0.8, dirt: 0.95 }, trails: { grass: 0.95, mud: 0.85, sand: 0.8, dirt: 1 }, tracks: { grass: 0.7, mud: 0.45 }, light: { grass: 0.85, mud: 0.65 }, no: {} };
// every key the tuning test looks for, written out (tests/tuning.test.mjs reads the source)
const SPEED_KEY = { bicycle: 'vehicles.speed.bicycle', hatchback: 'vehicles.speed.hatchback', pickup: 'vehicles.speed.pickup', jeep: 'vehicles.speed.jeep', horse: 'vehicles.speed.horse', boxtruck: 'vehicles.speed.boxtruck', tractor: 'vehicles.speed.tractor' };
/** how bodies step aside: m/s sideways, and whether they hop */
export const YIELD = Object.freeze({ person: { speed: 1.6, hop: true }, pet: { speed: 2.6, hop: true }, dog: { speed: 2.6, hop: true }, cat: { speed: 2.6, hop: true }, cow: { speed: 0.9, hop: false }, sheep: { speed: 1.4, hop: false }, goat: { speed: 1.6, hop: true }, pig: { speed: 1.1, hop: false }, horse: { speed: 1.4, hop: false }, hen: { speed: 1.8, hop: true }, duck: { speed: 1.4, hop: true }, animal: { speed: 1.2, hop: false } });
export const YIELD_CLEAR = 1.2;          // bodies step aside until this far from the rig's path
const CREEP = 1.2;                        // m/s: passing someone inside the bubble
const CROP_SPEED = 1.4;                   // walking pace over planted tiles
const ALAT = 6;
export const UNWEDGE_S = 1.5;            // s of pushing without moving before a wedged rig is nudged clear                           // m/s² sideways at full grip: no twitchy steering at speed

const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)];
const toWorld = (pos, yaw, lx, lz) => [pos[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw), pos[2] - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const r3 = v => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ data
const SPECS = new WeakMap();
export function vehicleSpec(data, kind) {
  let m = SPECS.get(data); if (!m) SPECS.set(data, m = new Map());
  if (m.has(kind)) return m.get(kind);
  const row = data?.vehicles?.[kind]; if (!row || kind.startsWith('_')) return null;
  const sp = { ...row, kind, top: tune(data, SPEED_KEY[kind] || `vehicles.speed.${kind}`, row.speed), hl: row.size[0] / 2, hw: row.size[1] / 2, centre: row.centre || 0, rearAxle: row.rearAxle ?? -row.wheelbase / 2, rev: row.reverse ?? 3 };
  m.set(kind, sp);
  return sp;
}
export function implementSpec(data, kind) { const r = data?.implements?.[kind]; return r && r.kind === 'implement' ? { ...r, kind } : null; }
const knobs = data => ({
  steerRate: tune(data, 'vehicles.steerRate', 3), reverseAngle: tune(data, 'vehicles.reverseAngle', 100) * Math.PI / 180,
  reverseSpeed: tune(data, 'vehicles.reverseSpeed', 3), lane: tune(data, 'vehicles.laneAssist', 0.5),
  margin: tune(data, 'vehicles.bubbleMargin', 0.6), stopGap: tune(data, 'vehicles.stopGap', 0.5), rowSeconds: tune(data, 'tractor.rowSeconds', 0.5),
});

export function newVehicle(data, kind, { id, at = [0, 0, 0], yaw = 0, paint = null } = {}) {
  const sp = vehicleSpec(data, kind); if (!sp) throw new Error(`no vehicle ${kind}`);
  return { id: id || kind, kind, pos: at.slice(), yaw, speed: 0, steer: 0, pitch: 0, roll: 0, seats: Array(sp.seats).fill(null), trailer: null,
    implement: null, paint: paint || sp.look?.paints?.[0] || null, mud: 0, reversing: false, braking: false, horned: {}, capped: false, jack: false, lowered: false };
}

// ------------------------------------------------------------------ geometry: the rig's boxes and clearances
function box(pos, yaw, cx, cz, hl, hw, tag) {
  const c = toWorld(pos, yaw, cx, cz), f = fwd(yaw);
  return { cx: c[0], cz: c[1], fx: f[0], fz: f[1], lx: Math.cos(yaw), lz: -Math.sin(yaw), hl, hw, tag };
}
/** signed distance from a point to a box (negative inside) */
export function boxDist(b, px, pz) {
  const dx = px - b.cx, dz = pz - b.cz, a = dx * b.fx + dz * b.fz, l = dx * b.lx + dz * b.lz;
  const qx = Math.abs(l) - b.hw, qz = Math.abs(a) - b.hl;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
export const clearance = (boxes, x, z, r) => { let m = Infinity; for (const b of boxes) m = Math.min(m, boxDist(b, x, z) - r); return m; };

/** the rig at a pose: body, attachment (rigid on the mount), and the trailer at its own pose */
function rigBoxes(v, sp, data, pose, trailerPose) {
  const out = [box(pose.pos, pose.yaw, 0, sp.centre, sp.hl, sp.hw, 'body')];
  if (v.implement) {
    const ip = implementSpec(data, v.implement.kind), m = ip.front ? sp.front : sp.mount;
    if (ip && m) out.push(box(pose.pos, pose.yaw, (ip.x || 0) + m[0], m[2] + ip.centre, ip.size[0] / 2, ip.size[1] / 2, 'implement'));
  }
  if (trailerPose) { const ts = trailerSpec(data, trailerPose.kind); out.push(box(trailerPose.pos, trailerPose.yaw, 0, ts.centre, ts.size[0] / 2, ts.size[1] / 2, 'trailer')); }
  return out;
}
export function boxesOf(v, env) { const sp = vehicleSpec(env.data, v.kind); return rigBoxes(v, sp, env.data, v, v.trailer ? env.trailers?.[v.trailer] : null); }
export const rigClearance = (v, env, x, z, r) => clearance(boxesOf(v, env), x, z, r);
/** circles covering a box (other vehicles as obstacles: conservative) */
function boxCircles(b, id) {
  const n = Math.max(1, Math.ceil(b.hl / b.hw)), rr = Math.hypot(b.hw, b.hl / n), out = [];
  for (let i = 0; i < n; i++) { const t = -b.hl + b.hl / n * (2 * i + 1); out.push({ x: b.cx + b.fx * t, z: b.cz + b.fz * t, r: rr, id, kind: 'vehicle', solid: true }); }
  return out;
}

export function hitchWorld(v, sp) { return sp.hitch ? toWorld(v.pos, v.yaw, sp.hitch[0], sp.hitch[2]) : null; }

/** move a pose a signed distance s along its arc (turning about the back axle) */
function advance(pose, sp, steer, s) {
  const k = Math.tan(steer) / sp.wheelbase, rear = toWorld(pose.pos, pose.yaw, 0, sp.rearAxle);
  const mid = pose.yaw + s * k / 2, f = fwd(mid), yaw = pose.yaw + s * k;
  const nr = [rear[0] + f[0] * s, rear[1] + f[1] * s], g = fwd(yaw);
  return { pos: [nr[0] - g[0] * sp.rearAxle, pose.pos[1], nr[1] - g[1] * sp.rearAxle], yaw };
}

// ------------------------------------------------------------------ the stick
function gripOf(sp, surface) { const s = surface || 'grass'; return OFFROAD[sp.offroad]?.[s] ?? GRIP[s] ?? 0.8; }

/** what the stick asks for: a target speed (− = reverse) and a front-wheel angle */
export function readStick(v, sp, input, env, K = knobs(env.data)) {
  const mx = input.mx || 0, mz = input.mz || 0, mag = Math.min(1, Math.hypot(mx, mz));
  if (input.mode === 'classic') {
    const gas = Math.max(0, mz), back = Math.max(0, -mz);
    let target = 0, reversing = false;
    if (gas > 0.05) target = gas * sp.top;
    else if (back > 0.05) { if (v.speed > 0.3) target = 0; else { target = -back * sp.rev; reversing = true; } }
    return { target, steer: -mx * sp.steerMax, reversing, mag: Math.max(gas, back), want: null, brakeHard: back > 0.05 && v.speed > 0.3 };
  }
  if (mag < 0.1) return { target: 0, steer: v.steer * 0.8, reversing: false, mag: 0, want: null };
  const want = Math.atan2(mx, mz), rel = wrap(want - v.yaw);
  const stayBack = v.reversing && Math.abs(rel) > K.reverseAngle - 0.35;
  if (stayBack || (Math.abs(rel) > K.reverseAngle && v.speed < K.reverseSpeed)) {
    const back = wrap(rel - Math.PI);                  // how far the stick is from straight behind
    return { target: -mag * sp.rev, steer: Math.max(-sp.steerMax, Math.min(sp.steerMax, -back * 1.6)), reversing: true, mag, want };
  }
  const target = Math.abs(rel) > K.reverseAngle ? 0 : mag * sp.top * (1 - 0.55 * Math.min(1, Math.abs(rel) / (Math.PI / 2)));
  return { target, steer: Math.max(-sp.steerMax, Math.min(sp.steerMax, rel * 1.6)), reversing: false, mag, want };
}

// ------------------------------------------------------------------ obstacles near the rig
function gather(v, sp, env, reach) {
  const out = [];
  const near = (x, z) => Math.hypot(x - v.pos[0], z - v.pos[2]) < reach;
  for (const b of env.bodies || []) { const p = b.pos, x = p[0], z = p.length === 3 ? p[2] : p[1]; if (near(x, z)) out.push({ x, z, r: b.r ?? 0.35, id: b.id, kind: b.kind || 'person', herd: b.herd || null, player: !!b.player, body: b }); }
  for (const o of env.vehicles || []) {
    if (o === v || o.id === v.id) continue;
    if (!near(o.pos[0], o.pos[2]) && Math.hypot(o.pos[0] - v.pos[0], o.pos[2] - v.pos[2]) > reach + 10) continue;
    const osp = vehicleSpec(env.data, o.kind); if (!osp) continue;
    for (const b of rigBoxes(o, osp, env.data, o, o.trailer ? env.trailers?.[o.trailer] : null)) out.push(...boxCircles(b, o.id));
  }
  for (const t of Object.values(env.trailers || {})) {
    if (t.id === v.trailer || t.hitchedTo) continue;      // hitched ones came with their tow
    if (Math.hypot(t.pos[0] - v.pos[0], t.pos[2] - v.pos[2]) > reach + 6) continue;
    const ts = trailerSpec(env.data, t.kind); out.push(...boxCircles(box(t.pos, t.yaw, 0, ts.centre, ts.size[0] / 2, ts.size[1] / 2), t.id));
  }
  return out;
}
function wallHit(boxes, walk) { return wallDepth(boxes, walk, 1) > 0; }
/** how many of the rig's sample circles stand in a wall (0 = clear). A rig already overlapping something (an old save, a
 *  tree it was parked against) may make any move that does not make this worse: it can always back out (round 3 fix). */
export function wallDepth(boxes, walk, stopAt = Infinity) {
  if (!walk) return 0;
  let n = 0;
  for (const b of boxes) {
    const k = Math.max(1, Math.ceil(b.hl / b.hw));
    for (let i = 0; i < k; i++) { const t = -b.hl + b.hl / k * (2 * i + 1); if (walk.blockedAt(b.cx + b.fx * t, b.cz + b.fz * t, Math.min(b.hw, b.hl / k) * 0.95) && ++n >= stopAt) return n; }
  }
  return n;
}
function ghostTrailer(v, sp, env, pose, prev) {
  if (!v.trailer) return null;
  const t = env.trailers?.[v.trailer]; if (!t) return null;
  const ts = trailerSpec(env.data, t.kind), g = { kind: t.kind, pos: (prev || t).pos.slice(), yaw: (prev || t).yaw };
  followTrailer(g, ts, toWorld(pose.pos, pose.yaw, sp.hitch[0], sp.hitch[2]), pose.yaw, jackknifeMax(env.data));
  return g;
}
const minClear = (boxes, obs) => { let m = Infinity, who = null; for (const o of obs) { const c = clearance(boxes, o.x, o.z, o.r); if (c < m) { m = c; who = o; } } return { m, who }; };

/** Look along the path: the distance until the rig would come within `gap` of something (or hit a wall), the bodies it
 *  will pass close to, and the yields. */
function lookAhead(v, sp, env, obs, steer, dir, dist, K) {
  let pose = { pos: v.pos, yaw: v.yaw }, tp = v.trailer ? env.trailers?.[v.trailer] : null;
  let hard = Infinity, soft = Infinity, wall = Infinity;
  const close = new Map();       // body id → { o, s, side, heading }
  const step = 0.25, now = rigBoxes(v, sp, env.data, pose, tp), d0 = wallDepth(now, env.walk);
  const start = obs.map(o => clearance(now, o.x, o.z, o.r));
  for (let s = step; s <= dist + 1e-9; s += step) {
    pose = advance(pose, sp, steer, dir * step); tp = ghostTrailer(v, sp, env, pose, tp);
    const bx = rigBoxes(v, sp, env.data, pose, tp);
    if (wall === Infinity && (d0 ? wallDepth(bx, env.walk) > d0 : wallHit(bx, env.walk))) wall = s - step;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i], c = clearance(bx, o.x, o.z, o.r);
      if (c < start[i] - 1e-6) {             // only what we are coming closer to counts (moving away is always allowed)
        if (c < K.stopGap && hard === Infinity) hard = s;
        if (c < K.margin && soft === Infinity) soft = s;
      }
      if (o.body && !o.player && c < YIELD_CLEAR + 0.05) {
        const prev = close.get(o.id);
        if (!prev || c < prev.c) {
          const f = fwd(pose.yaw), dx = o.x - pose.pos[0], dz = o.z - pose.pos[2];
          close.set(o.id, { o, c, s, f, lat: dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw) });   // lat > 0 = on the rig's left
        }
      }
    }
    if (hard !== Infinity && wall !== Infinity) break;
  }
  return { hard, soft, wall, close };
}

/** point-and-go steering round what is ahead: the heading nearest the stick that misses every obstacle cone */
function steerAround(v, sp, obs, want, dir, K) {
  if (want == null) return null;
  const reach = Math.max(7, Math.abs(v.speed) * 2.2 + 5);
  const travel = dir > 0 ? v.yaw : v.yaw + Math.PI;
  const desired = wrap((dir > 0 ? want : want) - travel);
  const cones = [];
  for (const o of obs) {
    const dx = o.x - v.pos[0], dz = o.z - v.pos[2], d = Math.hypot(dx, dz);
    if (d > reach) continue;
    const ang = wrap(Math.atan2(dx, dz) - travel);
    if (Math.abs(ang) > Math.PI * 0.6) continue;
    const c = sp.hw + o.r + 0.9 + (dir > 0 ? 0 : 0.3);
    if (d <= c + 0.3) continue;                 // alongside already: the speed cap handles it
    cones.push([ang, Math.asin(Math.min(1, c / d))]);
  }
  const inside = a => cones.some(([c, h]) => Math.abs(wrap(a - c)) < h);
  if (!inside(desired)) return null;
  let best = null, bestD = Infinity;
  for (const [c, h] of cones) for (const s of [-1, 1]) {
    const a = wrap(c + s * (h + 0.02));
    if (inside(a)) continue;
    const dd = Math.abs(wrap(a - desired)) + (s < 0 ? 0 : 0.01);   // keep right when it is a tie
    if (dd < bestD) { bestD = dd; best = a; }
  }
  return best == null ? null : wrap(best);   // relative to the direction of travel
}

// ------------------------------------------------------------------ one step
export function stepVehicle(v, input = {}, env = {}, dt = DT) {
  const data = env.data, sp = vehicleSpec(data, v.kind), K = knobs(data);
  const events = [], out = { yields: [], events };
  const stick = readStick(v, sp, input, env, K);
  const surface = env.surfaceAt ? env.surfaceAt(v.pos[0], v.pos[2]) : 'grass', grip = gripOf(sp, surface);
  let top = sp.top * grip;
  const planted = env.planted && sp.kind !== 'tractor' && [[sp.hw, sp.hl], [-sp.hw, sp.hl], [sp.hw, -sp.hl], [-sp.hw, -sp.hl], [0, 0]].some(([lx, lz]) => { const p = toWorld(v.pos, v.yaw, lx * 0.8, sp.centre + lz * 0.8); return env.planted(p[0], p[1]); });
  if (planted) top = Math.min(top, CROP_SPEED);
  if (v.implement && v.lowered) top = Math.min(top, 1 / K.rowSeconds);
  if (v.jack) top = Math.min(top, 1.5);
  let target = Math.max(-sp.rev, Math.min(top, stick.target * (stick.target > 0 ? grip : 1)));
  if (input.act && Math.abs(v.speed) > 2) target = 0;                // holding the button at speed brakes
  const dir = target < -0.01 || (target <= 0.01 && v.speed < -0.01) ? -1 : 1;

  // the steer: point-and-go bends round obstacles, eases into the lane, and is limited at speed
  const reach = Math.max(12, (v.speed * v.speed) / (2 * sp.brake) + 10);
  const obs = gather(v, sp, env, reach + 8);
  let steerT = stick.steer;
  if (input.mode !== 'classic' && stick.mag > 0.1) {
    const around = steerAround(v, sp, obs, stick.want, dir, K);
    if (around != null) steerT = dir > 0 ? Math.max(-sp.steerMax, Math.min(sp.steerMax, around * 1.6)) : Math.max(-sp.steerMax, Math.min(sp.steerMax, -around * 1.6));
    if (v.trailer && dir < 0) steerT = reverseAssist(v, sp, env, stick.want);
    if (env.roadAt && v.speed > 6 && K.lane > 0) steerT += laneNudge(v, sp, env) * K.lane;
  }
  if (input.mode === 'classic' && v.trailer && dir < 0) { /* Classic: no assist */ }
  const vabs = Math.max(1, Math.abs(v.speed));
  const lim = Math.min(sp.steerMax, Math.atan(sp.wheelbase * ALAT * grip / (vabs * vabs)));
  steerT = Math.max(-lim, Math.min(lim, steerT));
  const rate = K.steerRate * sp.steerMax * dt;
  v.steer += Math.max(-rate, Math.min(rate, steerT - v.steer));

  // speed toward the target (release = a gentle brake)
  const acc = sp.accel * grip, brk = sp.brake * (stick.mag < 0.1 && !input.act ? 0.55 : 1) * Math.max(0.6, grip);
  let want = target;
  // never hurt: cap by what is ahead (and creep past anyone inside the bubble)
  const look = lookAhead(v, sp, env, obs, v.steer, dir, Math.min(reach, (v.speed * v.speed) / (2 * sp.brake) + 1 + 2), K);
  const capHard = Math.sqrt(2 * sp.brake * Math.max(0, look.hard - 0.25));
  const capSoft = Math.max(CREEP, Math.sqrt(2 * sp.brake * Math.max(0, look.soft - 0.25)));
  const capWall = Math.sqrt(2 * sp.brake * Math.max(0, look.wall - 0.25));
  const cap = Math.min(capHard, capSoft, capWall);
  v.capped = cap < Math.abs(want) - 0.01;
  if (v.capped) want = dir * cap;
  let speed = v.speed;
  if (want > speed) speed = Math.min(want, speed + (speed < 0 ? brk : acc) * dt);
  else if (want < speed) speed = Math.max(want, speed - (speed > 0 ? brk : acc) * dt);
  // a cap is a rule, not a hope: the cap itself is never exceeded even if braking would take longer
  if (Math.abs(speed) > cap) speed = Math.sign(speed) * cap;
  // the friendly horn, once per person, when it had to slow sharply for them
  if (v.capped && Math.abs(v.speed) - Math.abs(speed) > 0.12 && Math.abs(v.speed) > 4) for (const [id, c] of look.close) if (!v.horned[id] && c.o.body) { v.horned[id] = true; events.push({ kind: 'horn', for: id, vehicle: v.id }); break; }

  // move, with the last check on the real step: never closer than stopGap to anyone we are approaching
  const before = { pos: v.pos.slice(), yaw: v.yaw }, tpBefore = v.trailer ? env.trailers?.[v.trailer] : null;
  const tpSave = tpBefore ? { pos: tpBefore.pos.slice(), yaw: tpBefore.yaw } : null;
  const nowBoxes = rigBoxes(v, sp, data, before, tpBefore), depth0 = wallDepth(nowBoxes, env.walk);
  const startC = obs.map(o => clearance(nowBoxes, o.x, o.z, o.r));
  const tryMove = frac => {
    const p = advance(before, sp, v.steer, speed * dt * frac);
    let tp = null; if (tpSave) { tp = { kind: tpBefore.kind, pos: tpSave.pos.slice(), yaw: tpSave.yaw }; followTrailer(tp, trailerSpec(data, tp.kind), toWorld(p.pos, p.yaw, sp.hitch[0], sp.hitch[2]), p.yaw, jackknifeMax(data)); }
    const bx = rigBoxes(v, sp, data, p, tp);
    for (let i = 0; i < obs.length; i++) { const c = clearance(bx, obs[i].x, obs[i].z, obs[i].r); if (c < startC[i] - 1e-6 && c < K.stopGap) return null; }
    if (depth0 ? wallDepth(bx, env.walk) > depth0 : wallHit(bx, env.walk)) return null;
    return p;
  };
  let moved = speed ? tryMove(1) : before;
  if (!moved) {
    let lo = 0, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (tryMove(m)) lo = m; else hi = m; }
    moved = lo > 0 ? tryMove(lo) : before;
    if (Math.abs(speed) > 1) events.push({ kind: 'bump', vehicle: v.id });
    speed = speed * lo;
  }
  v.pos = moved.pos.slice(); v.yaw = wrap(moved.yaw); v.speed = speed;
  v.reversing = speed < -0.05 || stick.reversing; v.braking = Math.abs(target) < Math.abs(speed) - 0.05;
  if (v.trailer && env.trailers?.[v.trailer]) {
    const t = env.trailers[v.trailer], r = followTrailer(t, trailerSpec(data, t.kind), hitchWorld(v, sp), v.yaw, jackknifeMax(data));
    v.jack = r.capped;
    if (r.capped) v.speed = Math.sign(v.speed) * Math.min(Math.abs(v.speed), 1.5);   // at the cap it slows instead of folding
  }
  // ground, pitch and roll from the four wheels (looks only: it never tips)
  if (env.walk) {
    const y = (lx, lz) => { const p = toWorld(v.pos, v.yaw, lx, lz); return env.walk.groundY(p[0], p[1]); };
    const fz = sp.rearAxle + sp.wheelbase, hw = sp.hw * 0.8;
    const yf = (y(hw, fz) + y(-hw, fz)) / 2, yr = (y(hw, sp.rearAxle) + y(-hw, sp.rearAxle)) / 2, yl = (y(hw, fz) + y(hw, sp.rearAxle)) / 2, yrr = (y(-hw, fz) + y(-hw, sp.rearAxle)) / 2;
    v.pos[1] = (yf + yr) / 2; v.pitch = Math.atan2(yr - yf, sp.wheelbase); v.roll = Math.atan2(yl - yrr, hw * 2);
  }
  // yields: everyone the rig will pass close to steps aside, away from its path (a herd all the same way)
  const herdSide = new Map();
  for (const [, c] of look.close) if (c.o.herd) herdSide.set(c.o.herd, (herdSide.get(c.o.herd) || 0) + Math.sign(c.lat || 1));
  for (const [id, c] of look.close) {
    const Y = YIELD[c.o.kind] || YIELD.animal;
    let side = c.o.herd ? Math.sign(herdSide.get(c.o.herd) || 1) : Math.sign(c.lat || (hashSide(id)));
    const lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw);      // the rig's left in the world
    out.yields.push({ id, vx: lx * side * Y.speed, vz: lz * side * Y.speed, hop: Y.hop });
  }
  for (const id of Object.keys(v.horned)) if (!look.close.has(id)) delete v.horned[id];
  if (v.implement && v.lowered && env.farm && Math.abs(v.speed) > 0.05) out.worked = workImplement(v, env);
  return out;
}
const hashSide = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h & 1 ? 1 : -1; };

/**
 * Wedged: no short move gets it anywhere — forward and back, wheels straight or at full lock, 0.5 m each, every move either
 * runs into a wall or makes an overlap worse. (Bodies are not counted: people step aside.)
 */
export function wedged(v, env) {
  const sp = vehicleSpec(env.data, v.kind), tp = v.trailer ? env.trailers?.[v.trailer] : null;
  const d0 = wallDepth(rigBoxes(v, sp, env.data, v, tp), env.walk);
  for (const dir of [1, -1]) for (const steer of [0, sp.steerMax, -sp.steerMax]) {
    let pose = { pos: v.pos, yaw: v.yaw }, ok = true;
    for (let s = 0.25; s <= 0.5 + 1e-9 && ok; s += 0.25) { pose = advance(pose, sp, steer, dir * 0.25); const d = wallDepth(rigBoxes(v, sp, env.data, pose, null), env.walk); if (d0 ? d > d0 : d > 0) ok = false; }
    if (ok) return false;
  }
  return true;
}
/** The nearest spot (same heading, else turned) where the whole rig stands clear of walls and other vehicles and can drive off → { at, yaw } | null */
export function clearSpot(v, env, maxR = 12) {
  const sp = vehicleSpec(env.data, v.kind);
  const free = (x, z, yaw) => {
    const g = { ...v, pos: [x, v.pos[1], z], yaw, trailer: null }, bx = rigBoxes(g, sp, env.data, g, null);
    if (wallHit(bx, env.walk)) return false;
    if (wedged(g, env)) return false;                                     // clear, and able to drive away from there
    for (const o of env.vehicles || []) if (o !== v && o.id !== v.id) for (const ob of boxesOf(o, env)) if (clearance(bx, ob.cx, ob.cz, Math.hypot(ob.hw, ob.hl)) < 0.2) return false;
    return true;
  };
  for (let d = 0; d <= maxR; d += 0.5) for (let a = 0; a < (d ? 16 : 1); a++) for (const dy of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const x = v.pos[0] + Math.cos(a / 8 * Math.PI) * d, z = v.pos[2] + Math.sin(a / 8 * Math.PI) * d;
    if (free(x, z, v.yaw + dy)) return { at: [x, z], yaw: wrap(v.yaw + dy) };
  }
  return null;
}
/** Put a wedged rig on its nearest clear spot (its trailer straight behind). → true when it moved */
export function unwedge(v, env) {
  const s = clearSpot(v, env); if (!s) return false;
  v.pos = [s.at[0], env.walk ? env.walk.groundY(s.at[0], s.at[1]) : v.pos[1], s.at[1]]; v.yaw = s.yaw; v.speed = 0; v.steer = 0; v.stuck = 0;
  const t = v.trailer ? env.trailers?.[v.trailer] : null;
  if (t) { const sp = vehicleSpec(env.data, v.kind); t.yaw = v.yaw; placeOnHitch(t, trailerSpec(env.data, t.kind), hitchWorld(v, sp)); if (env.walk) t.pos[1] = env.walk.groundY(t.pos[0], t.pos[2]); }
  return true;
}

/** reversing with a trailer, assisted: pick the steer that turns the trailer's back toward the stick (the friendly
 *  opposite of a real trailer), never folding it past 60°. */
function reverseAssist(v, sp, env, want) {
  if (want == null) return 0;
  const t = env.trailers?.[v.trailer]; if (!t) return 0;
  const ts = trailerSpec(env.data, t.kind), max = jackknifeMax(env.data);
  let best = 0, bestE = Infinity;
  for (let i = -4; i <= 4; i++) {
    const st = sp.steerMax * i / 4;
    let pose = { pos: v.pos, yaw: v.yaw }; const g = { kind: t.kind, pos: t.pos.slice(), yaw: t.yaw };
    for (let k = 0; k < 6; k++) { pose = advance(pose, sp, st, -0.25); followTrailer(g, ts, toWorld(pose.pos, pose.yaw, sp.hitch[0], sp.hitch[2]), pose.yaw, max); }
    const backDir = g.yaw + Math.PI, e = Math.abs(wrap(want - backDir)) + Math.max(0, Math.abs(articulation(pose.yaw, g)) - Math.PI / 3) * 4;
    if (e < bestE) { bestE = e; best = st; }
  }
  return best;
}
function laneNudge(v, sp, env) {
  const f = toWorld(v.pos, v.yaw, 0, sp.centre + sp.hl), r = env.roadAt(f[0], f[1]); if (!r) return 0;
  const edge = r.width / 2 - r.d; if (edge > 1) return 0;
  const lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw);
  const L = env.roadAt(f[0] + lx * 0.5, f[1] + lz * 0.5), R = env.roadAt(f[0] - lx * 0.5, f[1] - lz * 0.5);
  const dl = L ? L.d : Infinity, dr = R ? R.d : Infinity;
  return dl < dr ? 0.15 : dr < dl ? -0.15 : 0;      // + = steer left (toward the centre on that side)
}

// ------------------------------------------------------------------ hitching
export function canHitch(v, t, data) {
  const sp = vehicleSpec(data, v.kind), ts = trailerSpec(data, t.kind);
  if (!sp?.hitch || !ts) return { ok: false, why: "It doesn't tow" };
  if (!ts.hitches.includes(v.kind)) return { ok: false, why: `The ${data.vehicles[v.kind].name.toLowerCase()} can't pull that` };
  if (v.trailer) return { ok: false, why: 'Already towing' };
  if (v.implement && !implementSpec(data, v.implement.kind)?.front) return { ok: false, why: 'Take the attachment off first' };
  if (t.hitchedTo) return { ok: false, why: 'Already hitched' };
  const h = hitchWorld(v, sp), e = eyeOf(t, ts), d = Math.hypot(h[0] - e[0], h[1] - e[1]);
  if (d > 1.5) return { ok: false, why: 'Back up to the trailer', dist: d };
  if (Math.abs(v.speed) > 0.5) return { ok: false, why: 'Stop first' };
  if (Math.abs(articulation(v.yaw, t)) > jackknifeMax(data)) return { ok: false, why: 'Line up straighter' };
  return { ok: true, dist: d };
}
export function hitch(v, t, data) {
  const c = canHitch(v, t, data); if (!c.ok) return c;
  placeOnHitch(t, trailerSpec(data, t.kind), hitchWorld(v, vehicleSpec(data, v.kind)));
  v.trailer = t.id; t.hitchedTo = v.id; v.jack = false;
  return { ok: true };
}
export function unhitch(v, env) {
  if (!v.trailer) return { ok: false, why: 'Not towing' };
  if (Math.abs(v.speed) > 0.5) return { ok: false, why: 'Stop first' };
  const t = env.trailers?.[v.trailer]; if (t) t.hitchedTo = null;
  v.trailer = null; v.jack = false;
  return { ok: true };
}

// ------------------------------------------------------------------ attachments: the SAME tile verbs as the hand tools
export function fitImplement(v, data, kind) {
  if (v.kind !== 'tractor') return { ok: false, why: 'Only the tractor takes attachments' };
  const ip = implementSpec(data, kind); if (!ip) return { ok: false, why: 'Not an attachment' };
  if (v.trailer && !ip.front) return { ok: false, why: 'Unhitch the trailer first' };
  v.implement = { kind, seeds: ip.seeds ? newBag(data, ip.seeds.kinds) : null, pick: 0, tank: ip.tank ? ip.tank : 0, hopper: ip.hopper ? newBag(data, 12) : null, logs: 0, hay: 0 };
  v.lowered = false; v.workPrev = [];
  return { ok: true };
}
export function leaveImplement(v) { if (!v.implement) return { ok: false, why: 'Nothing fitted' }; const k = v.implement; v.implement = null; v.lowered = false; return { ok: true, implement: k }; }
/** the tiles under the work bar now: `width` points 1 m apart across it */
export function barTiles(v, data, farm) {
  const ip = implementSpec(data, v.implement?.kind); if (!ip || !ip.width) return [];
  const sp = vehicleSpec(data, v.kind), m = ip.front ? sp.front : sp.mount, z = m[2] + ip.bar, out = [], seen = new Set();
  for (let k = 0; k < ip.width; k++) {
    const lx = (ip.x || 0) + (k - (ip.width - 1) / 2);
    const p = toWorld(v.pos, v.yaw, lx, z), t = tileAt(farm, p[0], p[1]), key = t[0] + ',' + t[1];
    if (!seen.has(key) && inFarm(farm, t[0], t[1])) { seen.add(key); out.push(t); }
  }
  return out;
}
/** work each tile the bar has just reached (once per crossing) through farm.js VERBS — one code path for crop rules */
export function workImplement(v, env) {
  const data = env.data, f = env.farm, ip = implementSpec(data, v.implement.kind), I = v.implement;
  const tiles = barTiles(v, data, f), prev = new Set(v.workPrev || []), done = [];
  v.workPrev = tiles.map(t => t[0] + ',' + t[1]);
  const res = { tiles: [], items: [], hay: 0, xp: 0, why: null };
  const ctx = { ...(env.ctx || {}), data, implement: true };
  for (const [i, j] of tiles) {
    if (prev.has(i + ',' + j)) continue;
    const k = idx(f, i, j); let r = null;
    if (ip.verbs.includes('till')) {
      r = VERBS.till(f, i, j, { ...ctx, player: null });
      if (!r.ok && ((f.crop[k] && f.state[k] === STATE.spent) || DEBRIS[f.debris[k]] === 'weed')) { r = VERBS.clear(f, i, j, { ...ctx, player: null }); if (r.ok && f.ground[k] === GROUND.grass) VERBS.till(f, i, j, { ...ctx, player: null }); }
    } else if (ip.verbs.includes('plant')) {
      const bag = I.seeds, seeds = bag.filter(Boolean).filter(s => data.items[s.item]?.plants);
      const fert = bag.find(s => s && data.items[s.item]?.fert);
      if (fert) VERBS.fertilise(f, i, j, { ...ctx, player: { bag } }, fert.item);
      const seed = seeds[I.pick % Math.max(1, seeds.length)] || seeds[0];
      r = seed ? VERBS.plant(f, i, j, { ...ctx, player: { bag } }, seed.item) : { ok: false, why: 'The hopper is empty' };
    } else if (ip.verbs.includes('water')) {
      if (I.tank <= 0) r = { ok: false, why: 'The tank is empty: fill it at the pond or the well' };
      else { r = VERBS.water(f, i, j, { ...ctx, player: null }); if (r.ok) I.tank--; }
    } else if (ip.verbs.includes('harvest')) {
      const held = I.hopper.reduce((n, s) => n + (s ? s.n : 0), 0);
      if (held >= ip.hopper) r = { ok: false, why: 'The hopper is full' };
      else r = VERBS.harvest(f, i, j, { ...ctx, player: { bag: I.hopper } });
    } else if (ip.verbs.includes('scythe')) {
      if (ip.mows && f.ground[k] === GROUND.grass && !f.crop[k] && !f.debris[k]) { const got = env.mow ? env.mow(k) : 0; res.hay += got || 0; r = { ok: true }; }
      else r = VERBS.scythe(f, i, j, { ...ctx, player: { bag: I.hopper || (I.hopper = newBag(data, 12)) } });
    }
    if (r?.ok) { done.push([i, j]); res.tiles.push([i, j]); if (r.items) res.items.push(...r.items); if (r.xp?.farming) res.xp += r.xp.farming; }
    else if (r && !res.why) res.why = r.why;
  }
  I.hay += res.hay;
  return res;
}
/** the waterer's tank fills at the pond or the well (refillSeconds standing beside it) */
export function refillTank(v, data, nearWater, dt) {
  const ip = implementSpec(data, v.implement?.kind); if (!ip?.tank) return { ok: false, why: 'No tank' };
  if (!nearWater) return { ok: false, why: 'Park by the pond or the well' };
  v.implement.tank = Math.min(ip.tank, v.implement.tank + ip.tank * dt / (ip.refillSeconds || 3));
  return { ok: true, tank: v.implement.tank };
}

// ------------------------------------------------------------------ walkers and stopped cars
/** a body that walked into a vehicle slides out of it (the vehicle is `fixed`): returns the new [x, z] */
export function pushOut(pos, r, vehicles, env) {
  let x = pos[0], z = pos.length === 3 ? pos[2] : pos[1];
  for (const v of vehicles) {
    for (const b of boxesOf(v, env)) {
      const d = boxDist(b, x, z) - r; if (d >= 0) continue;
      // out along the nearest face
      const dx = x - b.cx, dz = z - b.cz, a = dx * b.fx + dz * b.fz, l = dx * b.lx + dz * b.lz;
      if (b.hw - Math.abs(l) < b.hl - Math.abs(a)) { const nl = Math.sign(l || 1) * (b.hw + r + 0.01); x = b.cx + b.fx * a + b.lx * nl; z = b.cz + b.fz * a + b.lz * nl; }
      else { const na = Math.sign(a || 1) * (b.hl + r + 0.01); x = b.cx + b.fx * na + b.lx * l; z = b.cz + b.fz * na + b.lz * l; }
    }
  }
  return [x, z];
}

// ------------------------------------------------------------------ the fleet: what world.js holds (save.vehicles / save.crates)
/**
 * createFleet(data, saved = { vehicles: [], trailers: [], crates: null })
 *   .vehicles / .trailers (id → state) / .crates (crates.js store)
 *   .add(kind, opts) / .addTrailer(kind, opts)
 *   .seatOf(pid) → { vehicle, seat } | null
 *   .op(pid, msg, ctx) → { ok, why?, … }      the protocol `drive` ops: enter · exit · seat · hitch · unhitch · implement ·
 *        lower · raise · load · sell_load · horn.   ctx = { pos (the player's), walk?, perks?, nearWater?, shedAt?, dock? }
 *   .step(dt, { inputs: { pid: in }, modes: { pid: 'point' | 'classic' }, env }) → { yields, events, worked }
 *   .view(near [x, y, z], radius) → { vehicles, crates }   snapshot rows (s.d.vehicles, s.d.crates)
 *   .export() → { vehicles, trailers, crates }             for the save
 */
export function createFleet(data, saved = {}) {
  const F = { vehicles: [], trailers: {}, crates: Cr.createCrates(saved.crates), acc: 0 };
  for (const v of saved.vehicles || []) F.vehicles.push({ ...newVehicle(data, v.kind, { id: v.id, at: v.pos, yaw: v.yaw, paint: v.paint }), ...v, speed: 0, seats: Array(vehicleSpec(data, v.kind).seats).fill(null), horned: {} });
  for (const t of saved.trailers || []) F.trailers[t.id] = { ...newTrailer(data, t.kind, { id: t.id, at: t.pos, yaw: t.yaw }), ...t };
  let n = F.vehicles.length + Object.keys(F.trailers).length + 1;
  F.add = (kind, o = {}) => { const v = newVehicle(data, kind, { id: o.id || `${kind}${n++}`, ...o }); F.vehicles.push(v); return v; };
  F.addTrailer = (kind, o = {}) => { const t = newTrailer(data, kind, { id: o.id || `${kind}${n++}`, ...o }); F.trailers[t.id] = t; return t; };
  F.byId = id => F.vehicles.find(v => v.id === id) || null;
  F.seatOf = pid => { for (const v of F.vehicles) { const s = v.seats.indexOf(pid); if (s >= 0) return { vehicle: v, seat: s }; } return null; };
  const envOf = env => ({ ...env, data, vehicles: F.vehicles, trailers: F.trailers });
  const no = why => ({ ok: false, why });

  F.op = (pid, msg, ctx = {}) => {
    const mine = F.seatOf(pid), v = mine?.vehicle || (msg.vehicle ? F.byId(msg.vehicle) : null);
    const env = envOf(ctx.env || {});
    switch (msg.op) {
      case 'enter': {
        if (mine) return no('Already in');
        const p = ctx.pos || [0, 0, 0];
        const cand = (msg.vehicle ? [F.byId(msg.vehicle)] : F.vehicles).filter(Boolean).map(x => ({ x, d: rigClearance(x, env, p[0], p[2], 0) })).filter(c => c.d < 1.6).sort((a, b) => a.d - b.d)[0];
        if (!cand) return no('Walk up to a vehicle');
        const t = cand.x; if (Math.abs(t.speed) > 2) return no('It is moving');
        if (t.broken) return no("It won't start: Calvin at Pike's can fix it");
        let s = t.seats[0] == null ? 0 : -1;
        if (s < 0) { const sp = vehicleSpec(data, t.kind); let best = Infinity; t.seats.forEach((o, i) => { if (o != null) return; const w = toWorld(t.pos, t.yaw, sp.seatPoints[i][0], sp.seatPoints[i][2]); const d = Math.hypot(w[0] - p[0], w[1] - p[2]); if (d < best) { best = d; s = i; } }); }
        if (s < 0) return no('Every seat is taken');
        t.seats[s] = pid; return { ok: true, vehicle: t.id, seat: s, driver: s === 0 };
      }
      case 'exit': {
        if (!mine) return no('Not in a vehicle');
        const lim = mine.seat === 0 ? 0.5 : 2;
        if (Math.abs(v.speed) > lim) return no(mine.seat === 0 ? 'Stop first' : 'Wait till it slows');
        const at = exitSpot(v, mine.seat, env, ctx.walk);
        if (!at) return no('No room to get out here');
        v.seats[mine.seat] = null; return { ok: true, at };
      }
      case 'seat': {
        if (!mine) return no('Not in a vehicle');
        if (Math.abs(v.speed) > 2) return no('Wait till it slows');
        const want = msg.seat ?? v.seats.findIndex((o, i) => o == null && i !== mine.seat);
        if (want < 0 || want >= v.seats.length || v.seats[want] != null) return no('That seat is taken');
        v.seats[mine.seat] = null; v.seats[want] = pid; return { ok: true, seat: want };
      }
      case 'hitch': {
        if (!mine || mine.seat !== 0) return no('Only the driver can hitch');
        const ts = Object.values(F.trailers).filter(t => !t.hitchedTo).map(t => ({ t, c: canHitch(v, t, data) })).sort((a, b) => (a.c.dist ?? 99) - (b.c.dist ?? 99));
        if (!ts.length) return no('No trailer here');
        const best = ts.find(x => x.c.ok) || ts[0];
        return best.c.ok ? { ...hitch(v, best.t, data), trailer: best.t.id } : no(best.c.why);
      }
      case 'unhitch': return mine?.seat === 0 ? unhitch(v, env) : no('Only the driver can unhitch');
      case 'implement': {
        if (!mine || mine.seat !== 0) return no('Only the driver can do that');
        if (Math.abs(v.speed) > 0.5) return no('Stop first');
        if (!msg.implement) return leaveImplement(v);
        if (ctx.owned && !ctx.owned.includes(msg.implement)) return no("You don't own that attachment");
        return fitImplement(v, data, msg.implement);
      }
      case 'lower': case 'raise': {
        if (!mine || mine.seat !== 0) return no('Only the driver can do that');
        if (!v.implement) return no('No attachment fitted');
        v.lowered = msg.op === 'lower'; v.workPrev = [];
        return { ok: true, lowered: v.lowered };
      }
      case 'load': {
        // from the arms (a walker beside the bed) or Load all beside the packing shed (the driver)
        const target = v || F.vehicles.map(x => ({ x, d: rigClearance(x, env, ctx.pos[0], ctx.pos[2], 0) })).filter(c => c.d < 1.6).sort((a, b) => a.d - b.d)[0]?.x;
        if (!target) return no('Walk up to a truck bed or a trailer');
        const holders = [target, ...(target.trailer ? [F.trailers[target.trailer]] : [])];
        const h = Cr.held(F.crates, pid);
        if (h) { for (const H of holders) { const r = Cr.load(F.crates, h.id, H, data); if (r.ok) return { ...r, holder: H.id }; } return no('No room aboard'); }
        if (ctx.shedAt) { let n = 0, why = null; for (const H of holders) { const r = Cr.loadAll(F.crates, H, data, ctx.shedAt, 6); n += r.n; if (!r.ok && !why) why = r.why; } return n ? { ok: true, n } : no(why || 'No crates by the shed'); }
        return no('Carry a crate over, or park by the packing shed');
      }
      case 'sell_load': {
        if (!mine) return no('Not in a vehicle');
        if (!ctx.dock) return no("Park at a buyer's dock");
        const ids = [v.id, ...(v.trailer ? [v.trailer] : [])], rows = Cr.loadOf(F.crates, ids);
        if (!rows.length) return no('Nothing aboard to sell');
        return { ok: true, shop: ctx.dock, load: rows, holders: ids };
      }
      case 'horn': return mine ? { ok: true, horn: v.id, sound: v.kind === 'boxtruck' ? 'horn.truck' : v.kind === 'bicycle' ? 'bell.bicycle' : 'horn.car' } : no('Not in a vehicle');
      default: return no('Not a driving action');
    }
  };

  F.step = (dt, { inputs = {}, modes = {}, env = {} } = {}) => {
    const E = envOf(env), out = { yields: [], events: [], worked: [] };
    F.acc += dt; let n = 0;
    while (F.acc >= DT - 1e-9 && n < 150) {
      F.acc -= DT; n++;
      for (const v of F.vehicles) {
        const driver = v.seats[0];
        const inp = driver != null ? { ...(inputs[driver] || {}), mode: modes[driver] || 'point' } : { mx: 0, mz: 0, act: false, mode: 'point' };
        if (driver == null && Math.abs(v.speed) < 0.01) continue;      // parked: nothing to do
        const p0 = [v.pos[0], v.pos[2]];
        const r = stepVehicle(v, inp, { ...E, bodies: (E.bodies || []).filter(b => !v.seats.includes(b.id)) }, DT);
        // never left wedged: a driver pushing the stick for 1.5 s while it cannot move at all (stuck front and back
        // against trees or walls) → it is nudged to the nearest clear spot
        const pushing = driver != null && Math.hypot(inp.mx || 0, inp.mz || 0) > 0.3;
        if (pushing && Math.hypot(v.pos[0] - p0[0], v.pos[2] - p0[1]) < 0.002) v.stuck = (v.stuck || 0) + DT; else v.stuck = 0;
        if (v.stuck >= UNWEDGE_S) { v.stuck = 0; if (wedged(v, E) && unwedge(v, E)) r.events.push({ kind: 'nudged', vehicle: v.id }); }
        out.yields.push(...r.yields); out.events.push(...r.events); if (r.worked?.tiles.length) out.worked.push({ vehicle: v.id, ...r.worked });
      }
    }
    if (F.acc > DT * 150) F.acc = 0;   // a long hitch (a hidden tab): drop the backlog
    return out;
  };

  F.view = (near = null, radius = 60) => ({
    vehicles: F.vehicles.filter(v => !near || Math.hypot(v.pos[0] - near[0], v.pos[2] - near[2]) <= radius).map(v => ({
      id: v.id, kind: v.kind, pos: v.pos.map(r3), yaw: r3(v.yaw), speed: r3(v.speed), steer: r3(v.steer), pitch: r3(v.pitch), roll: r3(v.roll),
      seats: v.seats.slice(), trailer: v.trailer, implement: v.implement ? { kind: v.implement.kind, lowered: v.lowered, tank: v.implement.tank, logs: v.implement.logs, hopper: v.implement.hopper ? v.implement.hopper.reduce((n, s) => n + (s ? s.n : 0), 0) : 0 } : null,
      rev: v.reversing, brake: v.braking, mud: v.mud, paint: v.paint, ...(v.broken ? { broken: true } : {}), crates: F.crates.list.filter(c => c.in?.vehicle === v.id).length,
    })),
    trailers: Object.values(F.trailers).filter(t => !near || Math.hypot(t.pos[0] - near[0], t.pos[2] - near[2]) <= radius).map(t => ({ id: t.id, kind: t.kind, pos: t.pos.map(r3), yaw: r3(t.yaw), hitchedTo: t.hitchedTo, logs: t.logs, crates: F.crates.list.filter(c => c.in?.vehicle === t.id).length })),
    crates: Cr.view(F.crates, near, radius),
  });
  F.export = () => ({
    vehicles: F.vehicles.map(v => ({ id: v.id, kind: v.kind, pos: v.pos.map(r3), yaw: r3(v.yaw), paint: v.paint, mud: v.mud, trailer: v.trailer, implement: v.implement ? structuredClone(v.implement) : null, lowered: false, ...(v.broken ? { broken: true } : {}) })),
    trailers: Object.values(F.trailers).map(t => ({ id: t.id, kind: t.kind, pos: t.pos.map(r3), yaw: r3(t.yaw), hitchedTo: t.hitchedTo, logs: t.logs, ...(t.load?.length ? { load: t.load.map(x => ({ ...x })) } : {}) })),
    crates: { list: F.crates.list.map(c => ({ ...c })), next: F.crates.next },
  });
  return F;
}

/** Get out: the nearest free standing spot on the driver's side, else the other side, else behind; never into a wall */
export function exitSpot(v, seat, env, walk = env.walk) {
  const sp = vehicleSpec(env.data, v.kind), s = sp.seatPoints[seat] || [0, 0, 0], side = s[0] >= 0 ? 1 : -1;
  const tries = [[side * (sp.hw + 0.6), s[2]], [-side * (sp.hw + 0.6), s[2]], [0, sp.centre - sp.hl - 0.7], [side * (sp.hw + 1.2), s[2]], [-side * (sp.hw + 1.2), s[2]]];
  for (const [lx, lz] of tries) {
    const p = toWorld(v.pos, v.yaw, lx, lz);
    if (walk?.blockedAt(p[0], p[1], 0.35)) continue;
    if ((env.vehicles || []).some(o => rigClearance(o, env, p[0], p[1], 0.35) < 0)) continue;
    return [p[0], walk ? walk.groundY(p[0], p[1]) : v.pos[1], p[1]];
  }
  return null;
}
void count;

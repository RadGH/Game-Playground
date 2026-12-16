// Drive Kit — vehicles with real suspension, engines and gearboxes on any ground (Jolt Physics underneath).
// It knows nothing about Realm Kit: a host plugs in a ground source and (optionally) a tree source.
//
//   import { createDrive, PRESETS } from '<playground>/drivekit/js/drive.js';
//   const drive = await createDrive({ ground: { heightAt(x, z), rows?(…), waterAt?(x, z) }, trees?: TREE SOURCE })
//   tree source (Tree Kit shaped, so felling can live in treekit/ — owner 2026-12-10):
//     trees.near(x, z, r) → [{ x, z, r, id?, soft? }]   trunks near a point: solid ones become posts; soft ones
//       (saplings, bushes) get no post — a vehicle running into one reports an impact and rolls on through
//     trees.impact?(trunk, { mass, speed, dir: [dx, dz], energy, vehicle }) → { broken, fallDir, energyLeft } (Tree Kit
//       createFelling().impact — V2 2026-12-10) or the older 'break' | null. Checked BEFORE each physics step for every
//       trunk in a moving vehicle's path: broken → the post is removed before the step and the vehicle carries on with
//       energyLeft (½·m·v² → its new speed); not broken → the post stays and the vehicle stops against it
//   (a plain function (x, z, r) → [[x, z, r]] still works: no impacts are reported then)
//   const v = drive.addVehicle('jeep', preset?, { at: [x, z] | [x, y, z], yaw })   preset: a name in data/vehicles.json
//                                         or an object (merged over the model's own preset)
//   v.drive({ throttle, steer, brake, handbrake })   the driver's input (−1..1, + steer = right); ignored with no driver
//   drive.step(dt)                         fixed 60 Hz steps (≤ 3 a frame), ground patches, trees; returns the blend 0..1
//   v.pose → { pos, quat, wheels: [{ y, steer, spin, contact }] }   drawn pose between the last two steps (smooth)
//   v.state → the last step's full reading (speed, forward, rpm, gear, contacts…)
//   drive.enter(v, rider, seat = 'nearest', fromXZ?) → seat index | -1      drive.swap(rider, seat?) → seat | -1
//   drive.exit(rider) → { ok, at: [x, y, z], yaw, reason? }                  drive.seatOf(rider) → { vehicle, seat } | null
//   drive.nearest(x, z, within = 6) → vehicle | null
//   v.def (the live preset) + v.tune() after changing it; drive.setGravity(g); drive.stats; drive.dispose()
// World coordinates in and out. Jolt sees them minus a local origin that follows the focus vehicle (far from 0 is fine).
//
// H6 (2026-12-12, the fleet — README "The fleet (H6)"):
//   createDrive({ …, surface?(x, z) → 'dirt' | 'gravel' | 'paved' | 'grass' | 'mud' | … | null,
//                 roads?: { nearest(x, z, within) → { x, z, yaw? } | null }, reachable?(x, z) → bool,
//                 statics?(x, z, r) → [{ key, kind: 'box', at, half, quat? }] })
//     surface: the ground under each wheel (sampled 10× a second) scales that tyre's grip (fleet.js GRIP)
//     statics: a host's solid boxes near the vehicles (Build Kit base.driveStatics), kept as Jolt statics like `boxes`;
//              drive.addStaticSource(fn) → remove() adds another (each base)
//   veh.health / veh.maxHealth / veh.wrecked · drive.damage(v, amount, from) · drive.setHealth(v, hp)
//   drive.on('damage' | 'wrecked' | 'crash', fn) → off()   crash damage from hits over 25 km/h (fleet.js crashDamage)
//   drive.setCargo(v, kg) · drive.setModules(v, [{ id, tier }]) · drive.moduleReport(v, id, tier)
//   drive.recover(v, spot?) → { ok, kind: 'road' | 'safe' | 'here', at, yaw }   v.safe = the last safe spot (every 5 s)
//   'bicycle' and 'motorbike' run on Jolt's motorcycle controller (vehicle.js), 'boxtruck' is the hauler
import { loadJolt, joltLoadMs } from './jolt.js';
import { createWorld, LAYER_POST } from './world.js';
import { createGroundPatch } from './ground.js';
import { createVehicle } from './vehicle.js';
import { createCraft, craftNumbers } from './craft.js';
import { createSeats } from './seats.js';
import { modelSpec, CONTRACT } from '../../vehiclekit/js/spec.js';
import { gripOf, crashDamage, pickRecoverSpot, applyModules, moduleReport, scaleSpec, MODULES, vehicleNumbers } from './fleet.js';
export { GRIP, gripOf, crashDamage, pickRecoverSpot, applyModules, moduleReport, vehicleNumbers, MODULES } from './fleet.js';

async function readJson(rel) {
  const url = new URL(rel, import.meta.url);
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') { const { readFileSync } = await import('node:fs'); return JSON.parse(readFileSync(url, 'utf8')); }
  return (await fetch(url)).json();
}
export const PRESETS = await readJson('../data/vehicles.json');
/** F4 (2026-12-16): craft without wheels — the rowboat, canoe and log raft on water, the cargo sled on snow (js/craft.js). */
export const CRAFT = await readJson('../data/craft.json');
export const isCraft = id => !!CRAFT[id] && !id.startsWith('_');
export const STEP = 1 / 60;

const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
/** Deep merge (arrays replaced whole). */
export function mergePreset(base, over) {
  if (!isObj(over)) return structuredClone(base);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(out[k]) ? mergePreset(out[k], v) : structuredClone(v);
  return out;
}
/** A preset with a variant's changes on top: { 'axles.*.suspension.frequency': 1.2, 'engine.maxTorque': 500, … }. */
export function applyVariant(base, changes = {}) {
  const out = structuredClone(base);
  for (const [path, v] of Object.entries(changes)) {
    const walk = (o, keys) => {
      const [k, ...rest] = keys;
      if (k === '*') { for (const c of o) walk(c, rest); return; }
      if (!rest.length) { o[k] = structuredClone(v); return; }
      if (o[k] != null) walk(o[k], rest);
    };
    walk(out, path.split('.').map(s => (/^\d+$/.test(s) ? +s : s)));
  }
  return out;
}
function slerp(a, b, t, out) {
  let [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  let d = ax * bx + ay * by + az * bz + aw * bw;
  if (d < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; d = -d; }
  let k0 = 1 - t, k1 = t;
  if (d < 0.9995) { const th = Math.acos(d), s = Math.sin(th); k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s; }
  out[0] = ax * k0 + bx * k1; out[1] = ay * k0 + by * k1; out[2] = az * k0 + bz * k1; out[3] = aw * k0 + bw * k1;
  const l = Math.hypot(...out); for (let i = 0; i < 4; i++) out[i] /= l;
  return out;
}
/** Rotate v by quaternion q. */
export function rotate(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}
const yawOf = q => { const f = rotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); };

/** H6: the Vehicle Kit spec a preset drives with (a stand-in shell = another model scaled until its own exists). */
const specCache = new Map();
export function specFor(def) {
  if (!def.standIn?.scale) return modelSpec(def.model);
  const k = def.model + '×' + def.standIn.scale;
  if (!specCache.has(k)) specCache.set(k, scaleSpec(modelSpec(def.model), def.standIn.scale));
  return specCache.get(k);
}
/** H6: the preset id for a model or preset name ('motorbike' → its own; 'jeep' → 'jeep'). */
export const presetId = id => (PRESETS[id] && !id.startsWith('_') ? id : Object.keys(PRESETS).find(k => PRESETS[k].model === id) || null);

/** H6: a crash = the body's flat speed changing faster than this (m/s²; hard braking is ~10, a hit on a post 100+). */
export const CRASH_ACCEL = 35;
/** H6: the last-safe-spot recorder: every this many seconds while driven. */
export const SAFE_EVERY = 5, SAFE_SLOPE = 20;

/** 2D boxes overlap (separating axes): a = { x, z, ux, uz (unit axis), hx, hz }, b the same. */
function obbOverlap(a, b, margin = 0) {
  const axes = [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]], dx = b.x - a.x, dz = b.z - a.z;
  const ext = (o, [ax, az]) => o.hx * Math.abs(o.ux * ax + o.uz * az) + o.hz * Math.abs(-o.uz * ax + o.ux * az);
  for (const ax of axes) if (Math.abs(dx * ax[0] + dz * ax[1]) > ext(a, ax) + ext(b, ax) + margin) return false;
  return true;
}
/** A static box { at, half, quat } as a flat box + its height range (tilted ones: what covers them). */
function flatBox(at, half, quat = [0, 0, 0, 1]) {
  const ux0 = rotate(quat, [1, 0, 0]), l = Math.hypot(ux0[0], ux0[2]) || 1, ux = ux0[0] / l, uz = ux0[2] / l;
  let hx = 0, hz = 0, y0 = Infinity, y1 = -Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const c = rotate(quat, [sx * half[0], sy * half[1], sz * half[2]]);
    hx = Math.max(hx, Math.abs(c[0] * ux + c[2] * uz)); hz = Math.max(hz, Math.abs(-c[0] * uz + c[2] * ux));
    y0 = Math.min(y0, at[1] + c[1]); y1 = Math.max(y1, at[1] + c[1]);
  }
  return { x: at[0], z: at[2], ux, uz, hx, hz, y0, y1 };
}

export async function createDrive({ ground, trees: treeSrc = null, boxes: boxSrc = null, statics: staticSrc = null, surface = null, roads = null, reachable = null, gravity = -9.81, patchSize = 256, treeRadius = 40, maxCatchUp = 3, budgetMs = 2 } = {}) {
  if (!ground?.heightAt) throw new Error('Drive Kit: createDrive needs ground.heightAt(x, z)');
  // the tree source: Tree Kit shaped ({ near, impact? }) or a plain function of trunks as [x, z, r]
  const trees = !treeSrc ? null : typeof treeSrc === 'function' ? { near: (x, z, r) => treeSrc(x, z, r).map(([tx, tz, tr]) => ({ x: tx, z: tz, r: tr })) } : treeSrc;
  const felled = new Set();       // trunks Tree Kit said broke (no post for them again)
  const J = await loadJolt();
  const world = createWorld(J, { gravity });
  const vehicles = [];
  const riders = new Map();                   // rider → { vehicle, seat }
  const statics = new Set();
  const treeBodies = new Map();               // key → { body, x, z }
  // R6 (owner report realmkit 312: "Bridge railing has no physics, can clip through and fall off"): the host's boxes
  // near a vehicle — bridge railings, walls, houses: { x, z, w, d, yaw, y0, y1 } (world, w across, d along) — become
  // static boxes (off the wheels' ground test, like the trunks)
  const boxBodies = new Map();
  const softTrees = new Map();                // key → trunk (no post: saplings and bushes)
  const tried = new Map();                    // key → step number of the last impact that did not break it
  // H6: Build Kit's bases (and any host's solid boxes) as statics near the vehicles
  const staticSources = new Set(staticSrc ? [staticSrc] : []);
  const staticBodies = new Map();             // key → { body, box (flat), item }
  const listeners = { damage: new Set(), wrecked: new Set(), crash: new Set() };
  const emit = (ev, o) => { for (const f of listeners[ev]) try { f(o); } catch (e) { console.warn('drivekit ' + ev, e); } };
  let acc = 0, focus = null, treeT = 0, nextId = 1;
  const stats = { joltLoadMs: joltLoadMs(), steps: 0, physicsMs: 0, stepMs: 0, frameSteps: 0, patchMs: 0, treesMs: 0, trees: 0, patchSwaps: 0, reorigins: 0, bodies: 0, statics: 0 };

  /** #319: a ground patch for a vehicle about to be added at (x, z), sampled a few rows a frame (pass it to addVehicle
   *  as `patch`): no long stop on spawning. The world's origin is set first when this is the first vehicle. */
  async function preparePatch(x, z, budgetMs = 4) {
    if (!vehicles.length) world.setOrigin([x, ground.heightAt(x, z), z]);
    return createGroundPatch(world, ground, { size: patchSize }).build(x, z, budgetMs);
  }
  function addVehicle(modelId, preset = null, { at = null, yaw = 0, paint = null, shell = null, patch: ready = null } = {}) {
    const craft = isCraft(modelId), table = craft ? CRAFT : PRESETS;
    const pid = craft ? modelId : presetId(modelId);
    const base = pid && table[pid];
    if (!base) throw new Error(`Drive Kit: no preset for ${modelId}`);
    const def = typeof preset === 'string' ? mergePreset(table[preset], null) : mergePreset(base, preset);
    const spec = specFor(def);
    const p = at || [0, 0];
    const x = p[0], z = p.length === 3 ? p[2] : p[1];
    // F4: a boat is set on the water (its keel just in it), everything else just over the ground
    const wy = craft && def.craft === 'boat' ? ground.waterAt?.(x, z) : null;
    const y = p.length === 3 ? p[1] : wy != null ? Math.max(wy - 0.06, ground.heightAt(x, z) + 0.05) : ground.heightAt(x, z) + 0.15;
    let patch = ready;
    if (patch && !(patch.centre && Math.max(Math.abs(x - patch.centre[0]), Math.abs(z - patch.centre[1])) < patch.half - 40)) { patch.dispose?.(); patch = null; }
    if (!patch) {
      if (!vehicles.length) world.setOrigin([x, ground.heightAt(x, z), z]);
      patch = createGroundPatch(world, ground, { size: patchSize });
      patch.at(x, z);
    }
    const v = craft ? createCraft(world, def, spec, { at: [x, y, z], yaw, ground, surface }) : createVehicle(world, def, spec, { at: [x, y, z], yaw });
    if (craft) v.setRiders(0);
    const seats = createSeats(def, spec);
    const veh = {
      // H7: shell = a Vehicle Kit model with exactly this one's contract (a near-future shell, e.g. 'jeep_frontier'):
      // drawn instead, driven the same (same sizes, seats and wheels)
      id: nextId++, model: shell && CONTRACT[shell]?.shellOf === def.model ? shell : def.model, preset: typeof preset === 'string' ? preset : pid, name: def.name, def, spec, seats, phys: v, patch, paint,
      // H6: health, damage, cargo, modules, the ground under each wheel, the last safe spot
      maxHealth: def.health ?? 500, health: def.health ?? 500, wrecked: false, cargo: 0, modules: [], baseDef: null,
      craft: def.craft || null, home: { x, z, yaw },
      surfaces: craft ? [null] : v.wheels.map(() => null), safe: null, safeT: 0, crash: null, lastCrash: null,
      prev: null, cur: null, pose: { pos: [x, y, z], quat: [0, 0, 0, 1], wheels: v.wheels.map(() => ({ y: 0, steer: 0, spin: 0, contact: false })) },
      get state() { return veh.cur; },
      drive(o) { v.drive(o); },
      tune() { const r = v.tune(veh.def); veh.prev = veh.cur = v.read(); return r; },
      shift(d) { v.shift(d); },
      // a teleport rebuilds the ground patch only when the new spot is near its edge (V3: righting a vehicle is a step)
      place(pos, yaw2 = 0) {
        const c = patch.centre;
        if (!c || Math.max(Math.abs(pos[0] - c[0]), Math.abs(pos[2] - c[1])) > patch.half - 40) patch.at(pos[0], pos[2]);
        v.place(pos, yaw2); veh.cur = v.read(); veh.prev = structuredClone(veh.cur); blend(veh, 1);
      },
      get body() { return v.body; },
    };
    Object.defineProperty(veh, 'def', { get: () => v.def, set: d => { v.def = d; } });
    veh.cur = v.read(); veh.prev = structuredClone(veh.cur); blend(veh, 1);
    vehicles.push(veh);
    focus ??= veh;
    return veh;
  }

  function blend(veh, t) {
    const a = veh.prev, b = veh.cur, P = veh.pose;
    for (let i = 0; i < 3; i++) P.pos[i] = a.pos[i] + (b.pos[i] - a.pos[i]) * t;
    slerp(a.quat, b.quat, t, P.quat);
    for (let i = 0; i < b.wheels.length; i++) {
      const wa = a.wheels[i], wb = b.wheels[i], o = P.wheels[i];
      o.y = wa.y + (wb.y - wa.y) * t; o.steer = wa.steer + (wb.steer - wa.steer) * t;
      let d = wb.spin - wa.spin; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      o.spin = wa.spin + d * t; o.contact = wb.contact; o.len = wb.len;
    }
  }

  /** H6: the host's static boxes (Build Kit bases) near the moving / focus vehicles, kept in step as Jolt statics. */
  function refreshStatics() {
    if (!staticSources.size && !staticBodies.size) return;
    const want = new Map();
    for (const veh of vehicles) {
      if (veh !== focus && veh.cur.speed < 0.2) continue;
      const p = veh.cur.pos;
      for (const src of staticSources) for (const s of src(p[0], p[2], treeRadius) || []) if (s.kind === 'box' || !s.kind) want.set(s.key ?? (s.at.map(n => n.toFixed(2)).join(',') + '|' + s.half.join(',')), s);
    }
    for (const [k, o] of staticBodies) if (!want.has(k)) { world.removeBody(o.body); staticBodies.delete(k); }
    for (const [k, s] of want) {
      if (staticBodies.has(k)) continue;
      const half = s.half.map(h => Math.max(0.02, h));
      staticBodies.set(k, { body: world.addStatic(world.box(...half), s.at, s.quat || [0, 0, 0, 1], { friction: s.friction ?? 0.9 }), box: flatBox(s.at, half, s.quat), item: s });
    }
    stats.statics = staticBodies.size;
  }

  function refreshTrees() {
    refreshStatics();
    if (!trees && !boxSrc) return;
    const t0 = performance.now();
    const want = new Map();
    for (const veh of vehicles) {
      const p = veh.cur.pos;
      if (veh !== focus && veh.cur.speed < 0.2) continue;
      if (trees) for (const o of trees.near(p[0], p[2], treeRadius)) { const k = o.id ?? (o.x.toFixed(1) + '_' + o.z.toFixed(1)); if (!felled.has(k)) want.set(k, o); }
    }
    for (const [k, o] of treeBodies) if (!want.has(k) || want.get(k).soft) { world.removeBody(o.body); treeBodies.delete(k); }
    softTrees.clear();
    for (const [k, o] of want) {
      const { x, z, r } = o;
      if (o.soft) { if (trees.impact) softTrees.set(k, o); continue; }
      if (treeBodies.has(k)) continue;
      // R6: a trunk that turns up inside a vehicle (its tile arrived late, a respawn) moves the vehicle out to clear
      // ground first — never a post through the body
      for (const veh of vehicles) if (overlap(veh.cur.pos[0], veh.cur.pos[2], yawOf(veh.cur.quat), veh, o, -0.2)) { D.right(veh, { force: true, keepYaw: true }); stats.unstuck = (stats.unstuck || 0) + 1; }
      const y = ground.heightAt(x, z);
      // a slippery post: tyres slide off a trunk instead of climbing it (a high-grip rover rode up a trunk on end)
      const body = world.addStatic(world.cylinder(4, r), [x, y + 3.2, z], [0, 0, 0, 1], { friction: 0.15, layer: LAYER_POST });
      body.userData = 'tree';
      treeBodies.set(k, { body, x, z, r, trunk: o });
    }
    if (boxSrc) {
      const wantB = new Map();
      for (const veh of vehicles) { if (veh !== focus && veh.cur.speed < 0.2) continue; const p = veh.cur.pos; for (const b of boxSrc(p[0], p[2], treeRadius)) if (b.y1 - b.y0 > 0.05 && b.w > 0.01 && b.d > 0.01) wantB.set(b.x.toFixed(2) + '_' + b.z.toFixed(2) + '_' + (b.yaw || 0).toFixed(3) + '_' + b.y0.toFixed(2), b); }
      for (const [k, o] of boxBodies) if (!wantB.has(k)) { world.removeBody(o); boxBodies.delete(k); }
      for (const [k, b] of wantB) {
        if (boxBodies.has(k)) continue;
        const yaw = b.yaw || 0, h = Math.max(0.05, (b.y1 - b.y0) / 2), q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
        boxBodies.set(k, world.addStatic(world.box(Math.max(0.03, b.w / 2), h, Math.max(0.03, b.d / 2)), [b.x, (b.y0 + b.y1) / 2, b.z], q, { friction: 0.3, layer: LAYER_POST }));
      }
      stats.boxes = boxBodies.size;
    }
    stats.trees = treeBodies.size; stats.treesMs = performance.now() - t0;
  }

  /**
   * Before a physics step: every trunk in a moving vehicle's path this step (ahead of it along its velocity, within its
   * half-width) is offered to the tree source. Broken → no post this step and the vehicle keeps energyLeft; not broken
   * → the post stays (the vehicle stops against it) and the same trunk is not asked again for half a second.
   */
  function impacts() {
    for (const veh of vehicles) {
      const c = veh.cur, vx = c.vel[0], vz = c.vel[2], speed = Math.hypot(vx, vz);
      if (speed < 0.8) continue;
      const ux = vx / speed, uz = vz / speed, d = veh.spec.dims, halfL = d.length / 2, halfW = d.width / 2;
      const ahead = speed * STEP * 2 + 0.15;
      for (const [map, soft] of [[treeBodies, false], [softTrees, true]]) for (const [k, o] of map) {
        const rx = o.x - c.pos[0], rz = o.z - c.pos[2];
        const along = rx * ux + rz * uz, side = Math.abs(rx * uz - rz * ux);
        if (along <= 0 || along > halfL + o.r + ahead || side > halfW + o.r) continue;
        if (tried.has(k) && stats.steps - tried.get(k) < 30) continue;
        const trunk = soft ? o : o.trunk;
        const toward = speed * Math.max(0.3, along / Math.hypot(rx, rz)), mass = veh.def.body.mass;
        const res = trees.impact(trunk, { mass, speed: toward, dir: [ux, uz], energy: 0.5 * mass * toward * toward, vehicle: veh });
        stats.impacts = (stats.impacts || 0) + 1;
        const broken = res === 'break' || res?.broken === true;
        if (!broken) { tried.set(k, stats.steps); continue; }
        if (!soft) { world.removeBody(o.body); treeBodies.delete(k); } else softTrees.delete(k);
        felled.add(k); tried.delete(k);
        // the vehicle carries on with what the break left (old 'break' answers: 60 % of its speed)
        const E = 0.5 * mass * toward * toward;
        const left = res === 'break' ? E * 0.36 : Math.max(0, Math.min(E, res.energyLeft ?? 0));
        const k2 = toward > 0 ? Math.sqrt(2 * left / mass) / toward : 1;
        // only the part of the velocity toward the trunk is taken away
        const lose = toward * (1 - k2);
        const v = new J.Vec3(vx - ux * lose, c.vel[1], vz - uz * lose); world.bi.SetLinearVelocity(veh.body.GetID(), v); J.destroy(v);
        c.vel[0] = vx - ux * lose; c.vel[2] = vz - uz * lose;
        // H6: what the break took away is a crash (the step's own velocity check never sees it: set between steps)
        if (lose * 3.6 > 1) crashed(veh, lose * 3.6, soft ? 'sapling' : 'tree');
        stats.broken = (stats.broken || 0) + 1;
        (stats.hits ||= []).push({ trunk: trunk.id ?? k, along: +along.toFixed(2), side: +side.toFixed(2), halfL, speed: +speed.toFixed(2), toward: +toward.toFixed(2), left: Math.round(left), vAfter: +Math.hypot(c.vel[0], c.vel[2]).toFixed(2) }); if (stats.hits.length > 8) stats.hits.shift();
      }
    }
  }

  // ---- H6: damage
  function hurt(veh, amount, from, info = {}) {
    if (!(amount > 0) || veh.wrecked) return 0;
    const taken = amount * (1 - Math.min(0.95, veh.def.body.armour || 0));
    veh.health = Math.max(0, veh.health - taken);
    emit('damage', { vehicle: veh, amount: taken, raw: amount, from, health: veh.health, ...info });
    if (veh.health <= 0 && !veh.wrecked) { veh.wrecked = true; emit('wrecked', { vehicle: veh, from }); }
    return taken;
  }
  /** A crash that took `lostKmh` off the vehicle: design §6.4 damage over 25 km/h. */
  function crashed(veh, lostKmh, from = 'crash') {
    const mass = veh.phys.mass, dmg = crashDamage(lostKmh, mass);
    veh.lastCrash = { kmh: +lostKmh.toFixed(1), damage: +dmg.toFixed(1), from, step: stats.steps };
    emit('crash', { vehicle: veh, kmh: lostKmh, damage: dmg, from });
    if (dmg > 0) hurt(veh, dmg, from, { kmh: lostKmh });
  }
  /** After each step: a sudden change of flat velocity (over CRASH_ACCEL) that slows the vehicle is a crash; its whole
   *  velocity change counts (a glancing hit that turns it counts what it turned too). */
  function crashCheck(veh) {
    const a = veh.prev.vel, b = veh.cur.vel, dv = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const C = veh.crash;
    if (dv / STEP > CRASH_ACCEL && (!C || C.n < 20)) {
      if (!C) veh.crash = { v0: [a[0], a[2]], v1: [b[0], b[2]], n: 1 };
      else { C.v1[0] = b[0]; C.v1[1] = b[2]; C.n++; }
    } else if (C) {
      veh.crash = null;
      // only a hit that slowed it (a host setting its speed, a push from behind, is not a crash)
      if (Math.hypot(C.v1[0], C.v1[1]) < Math.hypot(C.v0[0], C.v0[1]) - 0.5) crashed(veh, Math.hypot(C.v1[0] - C.v0[0], C.v1[1] - C.v0[1]) * 3.6, 'crash');
    }
  }
  // ---- H6: the ground under each wheel → its grip; the last safe spot
  function sampleSurface(veh) {
    if (!surface) return;
    for (let i = 0; i < veh.phys.wheels.length; i++) {
      const p = veh.phys.contactAt(i); if (!p) continue;
      const s = surface(p[0], p[1]); veh.surfaces[i] = s; veh.phys.grip[i] = gripOf(s);
    }
  }
  const onRoad = (x, z) => !!roads?.nearest?.(x, z, 3);
  /** Why a spot is not safe to come back to (null = safe): upright, all wheels down, ground under SAFE_SLOPE, dry, a way out. */
  function unsafe(veh) {
    const c = veh.cur, [x, , z] = c.pos;
    if (D.tilt(veh) > 25) return 'leaning';
    // F4: a boat's safe spot is afloat in open water; a sled's on its runners
    if (veh.craft === 'boat') return c.afloat > 0.6 && !c.aground ? null : 'aground';
    if (veh.craft === 'sled' && !c.grounded) return 'off its runners';
    if (c.contacts < veh.phys.wheels.length) return 'a wheel off the ground';
    const g = Math.max(Math.abs(ground.heightAt(x + 2, z) - ground.heightAt(x - 2, z)), Math.abs(ground.heightAt(x, z + 2) - ground.heightAt(x, z - 2))) / 4;
    if (g > Math.tan(SAFE_SLOPE * Math.PI / 180)) return 'steep';
    const w = ground.waterAt?.(x, z); if (w != null && w > ground.heightAt(x, z) - 0.2) return 'water';
    if (!onRoad(x, z) && reachable && !reachable(x, z)) return 'no way out';
    return null;
  }
  function recordSafe(veh) {
    if (veh.wrecked || veh.seats.driver == null) return;
    veh.safeT -= STEP;
    if (veh.safeT > 0) return;
    veh.safeT = SAFE_EVERY;
    if (!unsafe(veh)) { const f = rotate(veh.cur.quat, [0, 0, 1]); veh.safe = { x: veh.cur.pos[0], z: veh.cur.pos[2], yaw: Math.atan2(f[0], f[2]), road: onRoad(veh.cur.pos[0], veh.cur.pos[2]), step: stats.steps }; }
  }

  function step(dt) {
    dt = Math.min(Math.max(dt, 0), 0.25);
    acc += dt;
    let n = 0;
    const t0 = performance.now();
    while (acc >= STEP && n < maxCatchUp) {
      for (const veh of vehicles) {
        // nobody driving, or wrecked (H6: it can't drive until repaired): brakes on
        if (veh.seats.driver == null || veh.wrecked) veh.phys.drive({ throttle: 0, steer: 0, brake: veh.wrecked ? 0.6 : 0, handbrake: 1 });
        veh.phys.prePhysics(STEP);
      }
      if (trees?.impact) impacts();
      const s0 = performance.now();
      world.step(STEP);
      stats.stepMs = performance.now() - s0;
      for (const veh of vehicles) {
        const t = veh.prev; veh.prev = veh.cur; veh.cur = veh.phys.read(t);
        crashCheck(veh); recordSafe(veh);
        if (veh.craft) veh.surfaces[0] = veh.craft === 'sled' ? veh.cur.surface : veh.cur.afloat > 0.3 ? 'water' : 'aground';
        if ((stats.steps + veh.id) % 6 === 0) sampleSurface(veh);
      }
      acc -= STEP; n++; stats.steps++;
    }
    if (n >= maxCatchUp) acc = Math.min(acc, STEP);       // never spiral: drop time the page could not keep up with
    const physMs = performance.now() - t0;
    // ground patches (a few rows a frame), the origin follows the focus vehicle's patch
    const p0 = performance.now();
    for (const veh of vehicles) {
      const c = veh.cur;
      if (veh.patch.follow(c.pos[0], c.pos[2], c.vel[0], c.vel[2], budgetMs)) {
        stats.patchSwaps++;
        if (veh === focus) { const [cx, cz] = veh.patch.centre; world.setOrigin([cx, ground.heightAt(cx, cz), cz]); stats.reorigins++; }
      }
    }
    stats.patchMs = performance.now() - p0;
    treeT -= dt;
    if (treeT <= 0) { refreshTrees(); treeT = 0.4; }
    const alpha = Math.min(1, acc / STEP);
    for (const veh of vehicles) blend(veh, alpha);
    stats.frameSteps = n;
    stats.physicsMs = stats.physicsMs * 0.9 + physMs * 0.1;
    stats.bodies = world.bodies.size;
    return alpha;
  }

  /** A world point of a vehicle's model frame (at its current pose). */
  const toWorld = (veh, p) => { const r = rotate(veh.cur.quat, p); return [veh.cur.pos[0] + r[0], veh.cur.pos[1] + r[1], veh.cur.pos[2] + r[2]]; };
  const toModel = (veh, p) => { const q = veh.cur.quat; return rotate([-q[0], -q[1], -q[2], q[3]], [p[0] - veh.cur.pos[0], p[1] - veh.cur.pos[1], p[2] - veh.cur.pos[2]]); };
  function inside(veh, p, margin) {
    const m = toModel(veh, p), d = veh.spec.dims;
    return Math.abs(m[0]) < d.width / 2 + margin && Math.abs(m[2]) < d.length / 2 + margin && m[1] > -0.5 && m[1] < d.height + 0.5;
  }
  /** R6: does a trunk / rock post { x, z, r } overlap a vehicle's footprint (its model box, + margin) placed at x, z, yaw? */
  function overlap(x, z, yaw, veh, o, margin = 0.2) {
    const d = veh.spec.dims, c = Math.cos(yaw), s = Math.sin(yaw), rx = o.x - x, rz = o.z - z;
    const mx = rx * c - rz * s, mz = rx * s + rz * c;                  // into the vehicle's frame (+z its front)
    const ex = Math.max(0, Math.abs(mx) - d.width / 2), ez = Math.max(0, Math.abs(mz) - d.length / 2);
    return Math.hypot(ex, ez) < o.r + margin;
  }
  /** R6: why a vehicle cannot stand at x, z facing yaw (null = clear): a trunk or rock post, a test-track rock, another vehicle. */
  function footClear(x, z, yaw, veh, margin = 0.3) {
    const d = veh.spec.dims, reach = Math.hypot(d.length, d.width) / 2 + margin;
    if (trees) for (const o of trees.near(x, z, reach + 3)) if (!o.soft && !felled.has(o.id ?? (o.x.toFixed(1) + '_' + o.z.toFixed(1))) && overlap(x, z, yaw, veh, o, margin)) return 'a tree';
    for (const o of statics) if (o.r && overlap(x, z, yaw, veh, { x: o.at[0], z: o.at[2], r: o.r }, margin)) return 'a rock';
    for (const o of vehicles) if (o !== veh && Math.hypot(o.cur.pos[0] - x, o.cur.pos[2] - z) < Math.hypot(o.spec.dims.length, o.spec.dims.width) / 2 + reach) return 'another vehicle';
    // H6: walls, foundations, houses, railings (host boxes, Build Kit statics, boxes added by hand) under the body's height
    const gy = ground.heightAt(x, z), me = { x, z, ux: Math.cos(yaw), uz: -Math.sin(yaw), hx: d.width / 2, hz: d.length / 2 };
    for (const b of boxesNear(x, z, reach + 4)) if (b.y1 > gy + 0.25 && b.y0 < gy + d.height + 0.3 && obbOverlap(me, b, margin)) return 'a wall';
    return null;
  }
  /** H6: every solid box near a point as a flat box + height range (host boxes, static sources, addStatic boxes). */
  function boxesNear(x, z, r) {
    const out = [];
    if (boxSrc) for (const b of boxSrc(x, z, r)) { const yaw = b.yaw || 0; out.push({ x: b.x, z: b.z, ux: Math.cos(yaw), uz: -Math.sin(yaw), hx: b.w / 2, hz: b.d / 2, y0: b.y0, y1: b.y1 }); }
    for (const src of staticSources) for (const s of src(x, z, r) || []) out.push(flatBox(s.at, s.half, s.quat));
    for (const o of statics) if (o.kind === 'box' && Math.hypot(o.at[0] - x, o.at[2] - z) < r + Math.hypot(...o.half)) out.push(o.flat ||= flatBox(o.at, o.half, o.quat));
    return out;
  }
  /** F4: where a person stands at (x, z): a host's deck (a jetty) or the ground. */
  const standY = (x, z) => ground.deckAt?.(x, z) ?? ground.heightAt(x, z);
  function canStand(x, z, veh) {
    const deck = ground.deckAt?.(x, z), y = deck ?? ground.heightAt(x, z);
    if (deck == null) for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (Math.abs(ground.heightAt(x + dx, z + dz) - y) > 0.55) return 'too steep';
    const w = deck == null ? ground.waterAt?.(x, z) : null; if (w != null && w - y > 0.9) return 'deep water';
    if (Math.abs(y - veh.cur.pos[1]) > 2.5) return 'a drop';
    if (trees) for (const o of trees.near(x, z, 3)) if (!o.soft && Math.hypot(o.x - x, o.z - z) < o.r + 0.45) return 'a tree';
    for (const [, o] of statics.entries()) if (o.r && Math.hypot(o.at[0] - x, o.at[2] - z) < o.r + 0.4) return 'a rock';
    for (const o of vehicles) if (inside(o, [x, y + 0.9, z], o === veh ? 0.15 : 0.35)) return 'another vehicle';
    const pt = { x, z, ux: 1, uz: 0, hx: 0.3, hz: 0.3 };
    for (const b of boxesNear(x, z, 4)) if (b.y1 > y + 0.4 && b.y0 < y + 1.8 && obbOverlap(pt, b)) return 'a wall';
    return null;
  }
  /**
   * Set a vehicle on its wheels near (x0, z0) facing yaw: there, or the nearest spot within ~15 m that is dry, not steep
   * (the least rise under its footprint) and clear of trunks, rocks, walls and other vehicles (V3 flip back, H6 recover).
   */
  function placeNear(veh, x0, z0, yaw) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const d = veh.spec.dims, hl = d.length / 2 + 0.3, hw = d.width / 2 + 0.3;
    const foot = [[0, 0], [hw, hl], [-hw, hl], [hw, -hl], [-hw, -hl], [hw, 0], [-hw, 0], [0, hl], [0, -hl]];
    const rough = (x, z) => {
      let lo = Infinity, hi = -Infinity;
      for (const [a, b] of foot) { const h = ground.heightAt(x + a * cy + b * sy, z - a * sy + b * cy); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const w = ground.waterAt?.(x, z);
      if (veh.craft === 'boat') { if (w == null || w - hi < 0.6) return null; }      // F4: a boat goes back on open water
      else if (w != null && w - lo > 0.6) return null;
      // R6: the whole footprint clear of trunks and rocks (was a circle of the half-width round the middle: a trunk
      // under the bonnet or the boot passed); H6: and walls
      if (footClear(x, z, yaw, veh)) return null;
      return veh.craft === 'boat' ? { rise: 0, top: w - 0.3 } : { rise: hi - lo, top: hi };
    };
    let best = null;
    for (const ring of [0, 2.5, 5, 7.5, 10, 12.5, 15]) {
      for (let k = 0; k < (ring ? 12 : 1); k++) {
        const a = k / 12 * Math.PI * 2, x = x0 + Math.cos(a) * ring, z = z0 + Math.sin(a) * ring, r = rough(x, z);
        if (!r) continue;
        const score = r.rise + ring * 0.04;
        if (!best || score < best.score) best = { x, z, ...r, score };
      }
      if (best && best.rise < 0.6) break;
    }
    if (!best) best = { x: x0, z: z0, top: ground.heightAt(x0, z0) };
    const at = [best.x, best.top + 0.35, best.z];
    veh.place(at, yaw);
    veh.crash = null;
    return { at, yaw };
  }

  /** F4: a craft carries its riders' weight (75 kg each: a boat sits lower with three aboard). */
  function riderMass(veh) { if (veh.phys.setRiders) veh.phys.setRiders(veh.seats.list.filter(s => s.who != null).length || 0); }
  const D = {
    J, world, vehicles, stats, riders, PRESETS, CRAFT,
    get focus() { return focus; }, set focus(v) { focus = v; },
    addVehicle, preparePatch,
    removeVehicle(veh) {
      for (const s of veh.seats.list) if (s.who != null) riders.delete(s.who);
      veh.phys.dispose(); veh.patch.dispose();
      vehicles.splice(vehicles.indexOf(veh), 1);
      if (focus === veh) focus = vehicles[0] || null;
    },
    step,
    /** H4 (Realm Kit's edits layer): the host's ground changed inside [x0, z0, x1, z1] — every vehicle patch over it is
     *  sampled again: at once when the vehicle stands within 12 m of the change (a road or pad laid under it), else a
     *  few rows a frame (the old patch drives on meanwhile). Returns how many patches. */
    refreshGround(x0, z0, x1, z1) {
      let n = 0;
      for (const veh of vehicles) {
        const P = veh.patch, c = P.centre; if (!c) continue;
        if (c[0] + P.half < x0 || c[0] - P.half > x1 || c[1] + P.half < z0 || c[1] - P.half > z1) continue;
        const p = veh.cur?.pos || c, under = p[0] > x0 - 12 && p[0] < x1 + 12 && p[2] > z0 - 12 && p[2] < z1 + 12;
        P.refresh(under, [x0, z0, x1, z1]); n++;
      }
      return n;
    },
    /** H4: the ground Jolt has under a world point for this vehicle's patch (tests; null off the patch). */
    groundY(veh, x, z) { return veh.patch.rayY(x, z); },
    /** R6: why a vehicle (or a model id, before it exists) cannot stand at x, z facing yaw — 'a tree' | 'a rock' |
     *  'another vehicle' — or null when its whole footprint is clear (spawn and flip-back use it). */
    footClear(x, z, yaw, vehOrModel, margin = 0.3) {
      const veh = typeof vehOrModel === 'string' ? { spec: modelSpec((PRESETS[vehOrModel] || {}).model || vehOrModel) } : vehOrModel;
      return footClear(x, z, yaw, veh, margin);
    },
    nearest(x, z, within = 6) {
      let best = null, bd = within;
      for (const v of vehicles) { const d = Math.hypot(v.cur.pos[0] - x, v.cur.pos[2] - z) - Math.max(v.spec.dims.length, v.spec.dims.width) / 2; if (d < bd) { bd = d; best = v; } }
      return best;
    },
    /** Take a seat ('nearest' = picked from where the rider stands). */
    enter(veh, rider, seat = 'nearest', fromXZ = null) {
      if (riders.has(rider)) return -1;
      let i = seat;
      if (seat === 'nearest') { const m = fromXZ ? toModel(veh, [fromXZ[0], veh.cur.pos[1], fromXZ[1]]) : [0, 0, 0]; i = veh.seats.pick([m[0], m[2]]); }
      if (i < 0 || !veh.seats.sit(i, rider)) return -1;
      riders.set(rider, { vehicle: veh, seat: i });
      focus = veh; riderMass(veh);
      return i;
    },
    /** Move to another free seat (seat given, or the next free one). */
    swap(rider, seat = null) {
      const r = riders.get(rider); if (!r) return -1;
      const i = seat ?? r.vehicle.seats.next(r.seat);
      if (i < 0 || i === r.seat || r.vehicle.seats.list[i]?.who != null) return -1;
      r.vehicle.seats.leave(r.seat); r.vehicle.seats.sit(i, rider); r.seat = i;
      return i;
    },
    exit(rider, { force = false } = {}) {
      const r = riders.get(rider); if (!r) return { ok: false, reason: 'not in a vehicle' };
      const veh = r.vehicle;
      if (!force && Math.abs(veh.cur.forward) > (r.seat === 0 ? 2 : 3)) return { ok: false, reason: 'Slow down to get out' };
      const yaw = yawOf(veh.cur.quat);
      let why = 'no room';
      for (const p of veh.seats.exits(r.seat)) {
        const w = toWorld(veh, [p[0], 0, p[2]]);
        const bad = canStand(w[0], w[2], veh);
        if (bad) { why = bad; continue; }
        veh.seats.leave(r.seat); riders.delete(rider);
        riderMass(veh);
        return { ok: true, at: [w[0], standY(w[0], w[2]), w[2]], yaw, seat: r.seat };
      }
      if (force) {   // nowhere good: on top of the vehicle's middle
        veh.seats.leave(r.seat); riders.delete(rider); riderMass(veh);
        const w = toWorld(veh, [0, veh.spec.dims.height, 0]);
        return { ok: true, at: w, yaw, seat: r.seat, roof: true };
      }
      return { ok: false, reason: veh.craft === 'boat' && why === 'deep water' ? 'Too deep to step out: row to the shore or the jetty' : 'No room to get out here (' + why + ')' };
    },
    seatOf(rider) { const r = riders.get(rider); return r ? { vehicle: r.vehicle, seat: r.seat } : null; },
    /** A seat's world transform at the drawn pose: { pos (the hip point), quat, feet: [left, right] soles (R6) }. */
    seatPose(veh, i) {
      const s = veh.seats.list[i], P = veh.pose, r = rotate(P.quat, s.at);
      const feet = (s.feet || []).map(f => { const w = rotate(P.quat, f); return [P.pos[0] + w[0], P.pos[1] + w[1], P.pos[2] + w[2]]; });
      return { pos: [P.pos[0] + r[0], P.pos[1] + r[1], P.pos[2] + r[2]], quat: [...P.quat], yaw: s.yaw, feet };
    },
    /** Static obstacles (test tracks, rocks, logs): kind box { half } · cylinder { r, halfH } · sphere { r }; quat optional. */
    addStatic(kind, { at, half, r, halfH, quat = [0, 0, 0, 1], friction = 0.9 }) {
      const s = kind === 'box' ? world.box(...half) : kind === 'cylinder' ? world.cylinder(halfH, r) : world.sphere(r);
      const body = world.addStatic(s, at, quat, { friction });
      const o = { kind, at, half, r: kind === 'sphere' ? r : null, body };
      statics.add(o);
      return o;
    },
    /** Takes a static added by addStatic away again (Build Kit: a base's pieces come and go near the vehicles). */
    removeStatic(o) {
      if (!o || !statics.has(o)) return false;
      world.removeBody(o.body); statics.delete(o);
      return true;
    },
    /** V3: how far the vehicle leans from upright (degrees: 0 on its wheels, 90 on its side, 180 on its roof). */
    tilt(veh) { const up = rotate(veh.cur.quat, [0, 1, 0]); return Math.acos(Math.max(-1, Math.min(1, up[1]))) * 180 / Math.PI; },
    /** V3: true when the flip-back-upright action is offered: on its side or roof (over ~55°) and nearly still. */
    canRight(veh) { return D.tilt(veh) > 55 && veh.cur.speed < 1.5; },
    /**
     * V3 "flip back upright": lift the vehicle and set it on its wheels, facing the way it faced, on clear ground —
     * where it lies, else the nearest spot within ~10 m that is dry, not steep, and clear of trunks, rocks and other
     * vehicles. → { ok, at, yaw } (ok false when it is not on its side / roof and nearly still, unless force).
     */
    right(veh, { force = false, keepYaw = false } = {}) {
      if (!force && !D.canRight(veh)) return { ok: false, reason: 'Not on its side' };
      const f = rotate(veh.cur.quat, [0, 0, 1]), u = rotate(veh.cur.quat, [0, 1, 0]);
      // facing: the body's forward flattened; on its nose or tail the up axis (the roof) tells which way it faced
      let fx = f[0], fz = f[2]; if (Math.hypot(fx, fz) < 0.3) { fx = -u[0] * Math.sign(f[1] || 1); fz = -u[2] * Math.sign(f[1] || 1); }
      const yaw = keepYaw ? yawOf(veh.cur.quat) : Math.atan2(fx, fz);
      const { at } = placeNear(veh, veh.cur.pos[0], veh.cur.pos[2], yaw);
      stats.righted = (stats.righted || 0) + 1;
      return { ok: true, at, yaw };
    },
    // ---------------------------------------------------------------- H6: the fleet
    /** Listen: 'damage' { vehicle, amount, raw, from, health, kmh? } · 'wrecked' { vehicle, from } · 'crash' { vehicle, kmh, damage, from }. → off() */
    on(ev, fn) { listeners[ev].add(fn); return () => listeners[ev].delete(fn); },
    /** An outside hit (a creature's blow, a game rule): `amount` health, less the vehicle's armour (plating). → taken */
    damage(veh, amount, from = 'hit') { return hurt(veh, amount, from); },
    /** Set health (a game's repair). Above 0 it can drive again. */
    setHealth(veh, hp) { veh.health = Math.max(0, Math.min(veh.maxHealth, hp)); if (veh.health > 0) veh.wrecked = false; return veh.health; },
    /** Cargo mass (kg) on top of the body (Jolt's own mass, live). → total mass */
    setCargo(veh, kg) { veh.cargo = Math.max(0, +kg || 0); return veh.phys.setExtraMass(veh.cargo); },
    /** Modules on (replaces the list): [{ id, tier }] over the vehicle's settings without modules (`base`: a new one). */
    setModules(veh, mods = [], base = null) {
      if (veh.craft) return 'none';          // (modules are engine / tyre / suspension settings: none on a craft)
      if (base) veh.baseDef = structuredClone(base);
      else if (!veh.baseDef) veh.baseDef = structuredClone(veh.def);
      veh.modules = mods.map(m => ({ id: m.id, tier: m.tier || 1 }));
      const def = applyModules(veh.baseDef, veh.modules);
      for (const k of Object.keys(def)) veh.def[k] = def[k];
      const r = veh.tune();
      veh.phys.setExtraMass(veh.cargo);
      return r;
    },
    /** Before → after numbers for a module tier on this vehicle (over its settings without modules). */
    moduleReport(veh, id, tier = 1) { return moduleReport(veh.baseDef || veh.def, veh.spec, id, tier); },
    /** The numbers a card shows for this vehicle now (top speed, pull, weight, droop, centre of mass, grip, armour). */
    numbers(veh) { return veh.craft ? craftNumbers(veh.def, veh.spec, veh.cargo) : vehicleNumbers(veh.def, veh.spec); },
    /** The surface the host says is at a point (null without a surface source). */
    surfaceAt(x, z) { return surface ? surface(x, z) : null; },
    /** Why the vehicle's spot now is not a safe one (null = it is). */
    unsafe(veh) { return unsafe(veh); },
    /**
     * Recover (design §5.5): lift the vehicle to the nearest road point within 400 m (the host's `roads.nearest`), else its
     * last safe spot (recorded every 5 s while driven), else where it is — upright, on clear ground (the flip-back rules).
     * `spot` { x, z, yaw? } overrides the choice. → { ok, kind, at, yaw }
     */
    recover(veh, spot = null) {
      const p = veh.cur.pos;
      // F4: craft never go to a road: the last safe spot, else where they were launched
      const pick = spot ? { kind: spot.kind || 'given', ...spot } : veh.craft && !veh.safe ? { kind: 'home', ...veh.home } : pickRecoverSpot({ at: [p[0], p[2]], road: veh.craft ? null : roads?.nearest?.(p[0], p[2], 400) || null, safe: veh.safe });
      let yaw = pick.yaw;
      if (yaw == null) { const f = rotate(veh.cur.quat, [0, 0, 1]); yaw = Math.hypot(f[0], f[2]) > 0.3 ? Math.atan2(f[0], f[2]) : yawOf(veh.cur.quat); }
      else if (pick.kind === 'road') { const f = rotate(veh.cur.quat, [0, 0, 1]); if (Math.cos(yaw - Math.atan2(f[0], f[2])) < 0) yaw += Math.PI; }  // along the road, the way it was heading
      const { at } = placeNear(veh, pick.x, pick.z, yaw);
      stats.recovered = (stats.recovered || 0) + 1;
      return { ok: true, kind: pick.kind, at, yaw };
    },
    /** Another host static source (Build Kit: one per base): fn(x, z, r) → [{ key, kind: 'box', at, half, quat }]. → remove() */
    addStaticSource(fn) { staticSources.add(fn); return () => { staticSources.delete(fn); refreshStatics(); }; },
    /** The static sources' boxes are read again now (a piece placed or taken away). */
    refreshStatics() { for (const [, o] of staticBodies) world.removeBody(o.body); staticBodies.clear(); refreshStatics(); },
    setGravity(g) { world.setGravity(g); for (const v of vehicles) v.tune(); },
    dispose() { for (const v of [...vehicles]) D.removeVehicle(v); for (const o of statics) world.removeBody(o.body); for (const [, o] of treeBodies) world.removeBody(o.body); for (const [, o] of boxBodies) world.removeBody(o); for (const [, o] of staticBodies) world.removeBody(o.body); world.dispose(); },
  };
  return D;
}

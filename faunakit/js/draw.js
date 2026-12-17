// Fauna Kit — the drawing half for birds and small animals (three.js). Every group is ONE instanced mesh per body shape
// (a flock of 300 starlings = one draw call), moved on the graphics card; the simulations (flock.js, critter-sim.js)
// are plain data. update(dt, camera) moves every live group (the page and a game call it once a frame).
import * as THREE from 'three';
import { BIRDS, birdSpec, birdMesh, birdCalibration, ARM } from './birds.js';
import { CRITTERS, critterSpec, critterMesh } from './critters.js';
import { createFlockSim } from './flock.js';
import { createCritterSim } from './critter-sim.js';
import { faunaMaterial, geometryFrom, packRGB } from './material.js';

const live = new Set();
/** Move every live flock / critter group. Call once a frame. */
export function update(dt, camera) { for (const o of live) o.update(dt, camera); }
export function liveGroups() { return [...live]; }
/** Let update(dt, camera) move another live object (flocking.js uses it); untrack(obj) stops it. */
export function track(obj) { live.add(obj); return obj; }
export function untrack(obj) { live.delete(obj); }

const geoCache = new Map(), matCache = new Map();
export function birdGeometry(spec, quality) {
  const key = `b:${spec.kind}:${spec.look}:${spec.crest ? 1 : 0}:${quality}`;
  if (!geoCache.has(key)) { const m = birdMesh(spec, quality); const g = geometryFrom(m.arrays); g.userData = { triangles: m.arrays.triangles, wingSpan: m.wingSpan, height: m.height, tilt: m.tilt, flyNeck: m.flyNeck, length: m.measure.length }; geoCache.set(key, g); }
  return geoCache.get(key);
}
function critterGeometry(spec, quality) {
  const key = `c:${spec.kind}:${spec.look}:${quality}`;
  if (!geoCache.has(key)) { const m = critterMesh(spec, quality); const g = geometryFrom(m.arrays); g.userData = { triangles: m.arrays.triangles }; geoCache.set(key, g); }
  return geoCache.get(key);
}

// ---------------------------------------------------------------- bodies built elsewhere (a worker), handed in
// The first flock / group of a kind and look builds its body in JavaScript (birdMesh / critterMesh: 5–35 ms) on the
// thread that asks. A world that brings animals in while you play (Realm Kit S3c) asks which bodies a group WILL need,
// builds them off the main thread (birdMesh / critterMesh are pure — a worker imports birds.js / critters.js), and hands
// them in; the group then makes no body of its own.
//   const need = bodiesFor('bird', kind, { seed, looks, quality })     makeFlock / createFlock's bodies (createFlock = looks 1)
//   const need = bodiesFor('critter', kind, { seed, looks, quality })  makeCritter's
//   for (const n of need) if (!hasBody(n.key)) worker → { mesh: n.type === 'bird' ? birdMesh(n.spec, n.quality) : critterMesh(…) }
//   handBody(n, mesh)                                                  (mesh: { arrays, wingSpan, height, tilt, flyNeck, measure })
/** The bodies a group of this kind will draw: [{ key, type, kind, spec, quality }] (same choices as makeFlock / makeCritter). */
export function bodiesFor(type, kind, { seed = 1, looks = 1, look = null, quality = 'medium' } = {}) {
  const out = [];
  for (let v = 0; v < Math.max(1, looks); v++) {
    if (type === 'bird') {
      const spec = birdSpec(kind, { seed: seed + v * 101, look: look != null && v === 0 ? look : null });
      out.push({ key: `b:${spec.kind}:${spec.look}:${spec.crest ? 1 : 0}:${quality}`, type, kind, spec, quality });
    } else {
      const spec = critterSpec(kind, { seed: seed + v * 53 }), q = CRITTERS[kind].len < 0.03 ? 'low' : quality;
      out.push({ key: `c:${spec.kind}:${spec.look}:${q}`, type, kind, spec, quality: q });
    }
  }
  return out;
}
/**
 * Everything else the first group of a kind makes on the main thread, done now (a loading screen): each bird kind's
 * true-size fit (three test builds, 7–33 ms a kind; one more per look) and each kind's painted material (a canvas picture). With bodies
 * handed in (above) a new kind then costs well under a millisecond when it first shows up.
 */
export function prepareKinds({ birds = [], critters = [] } = {}) {
  for (const k of birds) if (BIRDS[k]) { birdCalibration(k); for (let li = 0; li < BIRDS[k].looks.length; li++) birdSpec(k, { look: li }); birdMaterial(k); }   // (each look has its own size fit: one more build)
  for (const k of critters) if (CRITTERS[k]) critterMaterial(k);
}
/** Is this body built already? */
export const hasBody = key => geoCache.has(key);
/** Hand in a body built elsewhere (birdMesh / critterMesh output, structured-cloned from a worker). */
export function handBody(n, m) {
  if (geoCache.has(n.key)) return;
  const g = geometryFrom(m.arrays);
  g.userData = n.type === 'bird' ? { triangles: m.arrays.triangles, wingSpan: m.wingSpan, height: m.height, tilt: m.tilt, flyNeck: m.flyNeck, length: m.measure?.length } : { triangles: m.arrays.triangles };
  geoCache.set(n.key, g);
}
// how far a gliding bird's hand curls up and its primaries part (fingered raptors and crows most, bats least)
const WING2 = { fingered: [0.32, 0.55], broad: [0.22, 0.3], pointed: [0.16, 0.12], round: [0.2, 0.2], membrane: [0.1, 0] };
export function birdMaterial(kind) {
  const key = 'b:' + kind;
  if (!matCache.has(key)) { const K = BIRDS[kind], w2 = WING2[K.wing.shape] || WING2.round; matCache.set(key, faunaMaterial({ instanced: true, kind: K.picture, wing: K.fly.wing, wing2: [ARM, w2[0], w2[1], 1], leg: [0, 0.6, 1], double: kind === 'bat', seed: kind.length + 3 })); }
  return matCache.get(key);
}
export function critterMaterial(kind) {
  const key = 'c:' + kind;
  if (!matCache.has(key)) { const K = CRITTERS[kind]; matCache.set(key, faunaMaterial({ instanced: true, kind: K.picture, wing: K.wing || [0, 0, 0], wiggle: K.wiggle || [0, 0, 0], leg: K.leg || [0, 0.5, 1], double: K.build === 'flutter' || K.build === 'ray', seed: kind.length + 11 })); }
  return matCache.get(key);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const ZERO4 = [0, 0, 0, 0];
/** One instanced body shape with the per-copy attributes the material reads (iCol, iAnim, iAnim2, iAnim3 — with the
 *  instance matrix that is WebGL 2's full 16 attributes, so nothing more can be added per copy). */
export class Instances {
  constructor(geometry, material, max) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = false;
    this.mesh.customDepthMaterial = material.userData.depth;
    const add = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); this.mesh.geometry.setAttribute(name, a); return a; };
    // the per-copy attributes live on a clone of the shared geometry, so two groups of one shape don't share them
    this.mesh.geometry = geometry.clone();
    this.col = add('iCol', 3); this.anim = add('iAnim', 4); this.anim2 = add('iAnim2', 4); this.anim3 = add('iAnim3', 4);
    this.count = 0; this.max = max;
  }
  colors(i, c) {
    const p = rgb => packRGB(rgb[0], rgb[1], rgb[2]);
    this.col.setXYZ(i, p(c.a), p(c.b || c.a), p(c.c || c.a));
    this.colDirty = true;
  }
  set(i, p, yaw, pitch, roll, scale, a, b, c = ZERO4) {
    _e.set(pitch, yaw, roll); _q.setFromEuler(_e); _p.set(p[0], p[1], p[2]); _s.setScalar(scale);
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    this.anim.setXYZW(i, a[0], a[1], a[2], a[3]); this.anim2.setXYZW(i, b[0], b[1], b[2], b[3]); this.anim3.setXYZW(i, c[0], c[1], c[2], c[3]);
  }
  commit(n) {
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true; this.anim2.needsUpdate = true; this.anim3.needsUpdate = true;
    if (this.colDirty) { this.col.needsUpdate = true; this.colDirty = false; }   // colours are set once: sent again only when changed (Wyrmroad R10.3)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose?.(); }
}

const COUNT_Q = { high: 1, medium: 0.8, low: 0.5 };
/** How far a sitting bird sinks (share of its standing height): the legs fold under the body. */
export const SIT_SINK = 0.36;

/**
 * A flock of one bird kind.
 *   kind, count, area { x, z, r }, perches [{ x, y, z }], groundAt(x, z), water { y }, seed, quality, style (override),
 *   looks: how many plumage looks to mix (1 = one look, e.g. a starling murmuration), look: the first look's index (BIRDS[kind].looks),
 *   scale (draw bigger — a top-down camera), wind { x, z } m/s (flyers drift with it), style 'roam' + waters [{ x, z, r, y }] (the valley idle, js/flock.js)
 * → { group, sim, birds, update(dt, camera), dispose(), stats }
 */
export function makeFlock(opts = {}) {
  const { kind = 'songbird', count = 20, quality = 'medium', seed = 1, looks = 1, wind = null, look = null, scale = 1 } = opts;
  const K = BIRDS[kind]; if (!K) throw new Error('faunakit: unknown bird ' + kind);
  const n = Math.max(1, Math.round(count * (COUNT_Q[quality] ?? 0.8)));
  const sim = createFlockSim({ ...opts, kind, count: n, fly: K.fly, water: opts.water || (K.swims ? { y: opts.groundAt ? opts.groundAt(opts.area?.x || 0, opts.area?.z || 0) : 0 } : null) });
  const group = new THREE.Group(); group.name = 'flock:' + kind;
  const variants = [];
  for (let v = 0; v < Math.max(1, looks); v++) {
    const base = birdSpec(kind, { seed: seed + v * 101, look: look != null && v === 0 ? look : null });
    const inst = new Instances(birdGeometry(base, quality), birdMaterial(kind), n);
    group.add(inst.mesh); variants.push({ base, inst, members: [] });
  }
  sim.birds.forEach((b, i) => {
    const v = variants[i % variants.length];
    const spec = birdSpec(kind, { seed: seed * 977 + i, look: v.base.look });
    b.size = spec.size / v.base.size * scale; v.members.push(b);
    v.inst.colors(v.members.length - 1, spec.colors);
  });
  const obj = {
    kind, group, sim, birds: sim.birds,
    stats: () => ({ kind, birds: n, draws: variants.length, triangles: variants.reduce((a, v) => a + v.inst.mesh.geometry.userData.triangles * v.members.length, 0) }),
    update(dt, camera) {
      sim.step(dt, camera ? camera.position : null);
      for (const v of variants) {
        const tilt = v.inst.mesh.geometry.userData.tilt || 0;
        v.members.forEach((b, i) => {
          if (wind && b.mode === 'fly') { b.p[0] += wind.x * 0.3 * dt; b.p[2] += wind.z * 0.3 * dt; }
          const f = flightDetail(b, dt, tilt, v.inst.mesh.geometry.userData.flyNeck);
          v.inst.set(i, f.at, b.yaw, f.pitch, b.bank, b.scale * b.size, [b.phase, b.amp, b.fold, b.gait * 0.6], [b.peck + (b.mode === 'swim' ? b.tail * 0.6 : 0) + f.headPitch, b.look + f.headYaw, b.glow, b.tail ? -0.5 : f.tailLift], f.c);
        });
        v.inst.commit(v.members.length);
      }
    },
    dispose() { live.delete(obj); for (const v of variants) v.inst.dispose(); group.removeFromParent(); },
  };
  live.add(obj);
  obj.update(0, null);
  return obj;
}

/**
 * One bird on its own, posed by hand (the review page's line-up, a perched bird in a scene, a farm game's hen).
 *   makeBird(kind, { seed, look, quality }) → { object, spec, pose({ mode: 'perch' | 'sit' | 'flap' | 'glide' | 'soar' | 'takeoff', t, at, yaw, pitch }), dispose() }
 *   'sit' = a hen sitting (laying / brooding): sinks by SIT_SINK of its height, legs folded under.
 */
export function makeBird(kind, { seed = 1, look = null, quality = 'medium' } = {}) {
  const spec = birdSpec(kind, { seed, look });
  const inst = new Instances(birdGeometry(spec, quality), birdMaterial(kind), 1);
  inst.colors(0, spec.colors);
  const F = BIRDS[kind].fly;
  const geo = inst.mesh.geometry.userData;
  const api = {
    object: inst.mesh, spec, triangles: geo.triangles, wingSpan: geo.wingSpan, height: geo.height,
    /** pose at time t (seconds): perch (folded, looks about, pecks), flap, glide (wings out, still), soar (raised, still), takeoff */
    pose({ mode = 'perch', t = 0, at = [0, 0, 0], yaw = 0, pitch = 0, bank = 0, scale = 1 } = {}) {
      const p = birdPose(kind, mode, t, seed, F);
      const air = mode !== 'perch' && mode !== 'sit', tilt = air ? (geo.tilt || 0) * 0.85 : 0;
      const bob = p.bob * geo.wingSpan * scale - (mode === 'sit' ? geo.height * SIT_SINK * scale : 0);
      inst.set(0, [at[0], at[1] + bob, at[2]], yaw, pitch + tilt + p.pitch, bank + p.bank, scale, [p.phase, p.amp, p.fold, 0], [p.peck + (air ? (geo.flyNeck || 0) - (pitch + p.pitch) * 0.6 : 0), p.look, 0.8 + 0.2 * Math.sin(t * 2), p.tailLift], [t + seed, bank + p.bank, p.fan, 0]);
      inst.commit(1);
    },
    dispose() { inst.dispose(); },
  };
  api.pose({});
  return api;
}

/**
 * How one bird moves at time t in a hand-posed mode (the line-up): perch (looks about, pecks), flap (down / up-stroke,
 * body bobbing), glide (still wings that keep flexing, slow turns with the body banked, a short burst of flaps now and
 * then), soar (a steady circling bank, wing tips curled, tail spread, a single flap rarely), takeoff (big fast strokes).
 * → { phase, amp, fold, peck, look, bank, pitch, fan, tailLift, bob } (radians / shares of the wingspan)
 */
export function birdPose(kind, mode, t, seed = 1, F = BIRDS[kind].fly) {
  const r = (seed * 0.618) % 1, out = { phase: 0, amp: 0, fold: 0, peck: 0, look: 0, bank: 0, pitch: 0, fan: 0.2, tailLift: 0, bob: 0 };
  const beat = t * Math.PI * 2 * F.flap;
  if (mode === 'perch') {
    out.fold = 1; out.peck = Math.max(0, Math.sin(t * 2.1 + seed)) ** 8 * 0.9; out.look = Math.sin(t * 0.9 + seed) * 0.6; out.fan = 0;
    return out;
  }
  if (mode === 'sit') {   // a hen sitting (laying, brooding, resting): legs folded under, feathers settled, a slow look about
    out.fold = 1; out.peck = -0.15 + 0.08 * Math.sin(t * 0.7 + seed); out.look = Math.sin(t * 0.35 + seed) * 0.5; out.fan = 0; out.tailLift = 0.1;
    return out;
  }
  if (mode === 'flap' || mode === 'takeoff') {
    const k = mode === 'takeoff' ? 1.3 : 1;
    out.phase = beat * k; out.amp = F.amp * (mode === 'takeoff' ? 1.25 : 1);
    out.bob = -Math.cos(out.phase) * 0.012 * out.amp; out.fan = mode === 'takeoff' ? 0.8 : 0.12;
    out.look = Math.sin(t * 0.5 + seed) * 0.15; out.tailLift = mode === 'takeoff' ? -0.25 : 0;
    out.pitch = mode === 'takeoff' ? 0 : Math.sin(out.phase) * 0.03;
    return out;
  }
  // glide / soar: never still — the turn and the trim keep changing, the head looks about and stays level
  const soar = mode === 'soar';
  const turn = soar ? 0.32 + 0.08 * Math.sin(t * 0.4 + seed) : 0.35 * Math.sin(t * 0.33 + seed) + 0.08 * Math.sin(t * 1.1 + r * 6);
  out.bank = turn; out.pitch = 0.04 * Math.sin(t * 0.7 + seed);
  out.look = (soar ? 0.35 : 0.25) * Math.sin(t * 0.45 + r * 5) + turn * 0.4;
  out.fan = soar ? 0.65 + 0.15 * Math.sin(t * 0.8) : 0.22 + Math.abs(turn) * 0.7;
  out.tailLift = -0.05 * Math.sin(t * 0.6 + seed);
  // a short burst of flaps: every ~7 s in a glide; every ~12 s when soaring, one slow beat to hold height
  const cyc = (t + r * 9) % (soar ? 12 : 7), burst = soar ? 1.2 / Math.max(1, F.flap) : Math.min(1.6, 3.2 / Math.max(1, F.flap) + 0.25);
  const on = cyc < burst ? Math.sin(Math.PI * cyc / burst) : 0;
  out.phase = beat; out.amp = 0.03 + on * F.amp * 0.85;
  out.bob = -Math.cos(beat) * 0.012 * on * F.amp;
  return out;
}

/** The flight details of a living-flock bird (flex clock, bank, tail fan, a level head, the body's tilt levelled in the air). */
export function flightDetail(b, dt, tilt = 0, flyNeck = 0) {
  b.flexT = (b.flexT ?? (b.seedR ?? 0.5) * 40) + dt;
  const air = b.mode === 'fly' || b.mode === 'land' || b.mode === 'takeoff';
  const want = b.mode === 'land' ? 0.9 : b.mode === 'takeoff' ? 0.7 : clamp01(0.18 + Math.abs(b.bank) * 0.8 + (b.amp < 0.1 ? 0.15 : 0));
  b.fan = (b.fan ?? want) + (want - (b.fan ?? want)) * Math.min(1, dt * 4);
  const air1 = air ? 1 - b.fold : 0;
  return {
    at: b.p, pitch: b.pitch + tilt * 0.85 * air1,
    headPitch: (flyNeck - b.pitch * 0.6) * air1, headYaw: air ? 0.2 * Math.sin(b.flexT * 0.45 + (b.seedR ?? 0) * 7) * air1 : 0,
    tailLift: air ? -0.08 * Math.sin(b.flexT * 0.6) - (b.mode === 'land' ? 0.3 : 0) : 0,
    c: [b.flexT, air ? b.bank : 0, air ? b.fan : 0, 0],
  };
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * A group of small animals of one kind.
 *   makeCritter(kind, { count, area { x, z, r }, groundAt, water { y }, seed, quality, looks, scale (draw bigger: a top-down camera), home, flowers (bees) })
 * → { group, sim, update(dt, camera), dispose(), stats }
 */
export function makeCritter(kind, opts = {}) {
  const { count = 8, quality = 'medium', seed = 1, looks = 1, scale = 1 } = opts;
  const K = CRITTERS[kind]; if (!K) throw new Error('faunakit: unknown critter ' + kind);
  const tiny = K.len < 0.03;
  const q = tiny ? 'low' : quality;
  const n = Math.max(1, Math.round(count * (COUNT_Q[quality] ?? 0.8)));
  const sim = createCritterSim({ ...opts, kind, count: n });
  const group = new THREE.Group(); group.name = 'critters:' + kind;
  const variants = [];
  for (let v = 0; v < Math.max(1, looks); v++) {
    const base = critterSpec(kind, { seed: seed + v * 53 });
    const inst = new Instances(critterGeometry(base, q), critterMaterial(kind), n);
    inst.mesh.castShadow = !tiny;
    group.add(inst.mesh); variants.push({ base, inst, members: [] });
  }
  sim.all.forEach((c, i) => {
    const v = variants[i % variants.length];
    const spec = critterSpec(kind, { seed: seed * 131 + i, look: v.base.look });
    c.size = spec.size / v.base.size * scale; v.members.push(c);
    v.inst.colors(v.members.length - 1, spec.colors);
  });
  const obj = {
    kind, group, sim,
    stats: () => ({ kind, animals: n, draws: variants.length, triangles: variants.reduce((a, v) => a + v.inst.mesh.geometry.userData.triangles * v.members.length, 0) }),
    update(dt, camera) {
      sim.step(dt, camera ? camera.position : null);
      for (const v of variants) {
        v.members.forEach((c, i) => v.inst.set(i, c.p, c.yaw, c.pitch, c.roll, c.hidden ? 0 : c.scale * c.size, [c.phase, c.amp, c.fold, c.gait], [c.head, c.yawHead, c.glow, c.throat ?? c.tail]));
        v.inst.commit(v.members.length);
      }
    },
    dispose() { live.delete(obj); for (const v of variants) v.inst.dispose(); group.removeFromParent(); },
  };
  live.add(obj);
  obj.update(0, null);
  return obj;
}

/** One small animal posed by hand (the review page's line-up). */
export function makeCritterOne(kind, { seed = 1, look = null, quality = 'high' } = {}) {
  const spec = critterSpec(kind, { seed, look });
  const inst = new Instances(critterGeometry(spec, quality), critterMaterial(kind), 1);
  inst.colors(0, spec.colors);
  const K = CRITTERS[kind];
  return {
    object: inst.mesh, spec, triangles: inst.mesh.geometry.userData.triangles,
    pose({ t = 0, at = [0, 0, 0], yaw = 0, moving = true, scale = 1 } = {}) {
      const f = K.flap || (K.move === 'swim' ? 3 : K.move === 'slither' ? 0.6 : 2);
      const ph = t * Math.PI * 2 * f, hop = K.move === 'hop' ? (t * 1.2) % 1 : 0;
      const lift = K.move === 'hop' ? Math.sin(Math.PI * hop) * K.len * 0.5 : 0;
      inst.set(0, [at[0], at[1] + lift, at[2]], yaw, K.move === 'hop' ? Math.sin(hop * Math.PI * 2) * 0.2 : 0, 0, scale,
        [K.move === 'hop' ? hop * Math.PI * 2 : ph, moving ? 1 : 0.3, 0, moving ? 1 : 0], [0, Math.sin(t) * 0.3, 0.6 + 0.4 * Math.sin(t * 2), Math.max(0, Math.sin(t * 3))]);
      inst.commit(1);
    },
    dispose() { inst.dispose(); },
  };
}

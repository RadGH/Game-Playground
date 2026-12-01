// Fauna Kit — the drawing half for birds and small animals (three.js). Every group is ONE instanced mesh per body shape
// (a flock of 300 starlings = one draw call), moved on the graphics card; the simulations (flock.js, critter-sim.js)
// are plain data. update(dt, camera) moves every live group (the page and a game call it once a frame).
import * as THREE from 'three';
import { BIRDS, birdSpec, birdMesh } from './birds.js';
import { CRITTERS, critterSpec, critterMesh } from './critters.js';
import { createFlockSim } from './flock.js';
import { createCritterSim } from './critter-sim.js';
import { faunaMaterial, geometryFrom, packRGB } from './material.js';

const live = new Set();
/** Move every live flock / critter group. Call once a frame. */
export function update(dt, camera) { for (const o of live) o.update(dt, camera); }
export function liveGroups() { return [...live]; }

const geoCache = new Map(), matCache = new Map();
function birdGeometry(spec, quality) {
  const key = `b:${spec.kind}:${spec.look}:${spec.crest ? 1 : 0}:${quality}`;
  if (!geoCache.has(key)) { const m = birdMesh(spec, quality); const g = geometryFrom(m.arrays); g.userData = { triangles: m.arrays.triangles, wingSpan: m.wingSpan, height: m.height }; geoCache.set(key, g); }
  return geoCache.get(key);
}
function critterGeometry(spec, quality) {
  const key = `c:${spec.kind}:${spec.look}:${quality}`;
  if (!geoCache.has(key)) { const m = critterMesh(spec, quality); const g = geometryFrom(m.arrays); g.userData = { triangles: m.arrays.triangles }; geoCache.set(key, g); }
  return geoCache.get(key);
}
function birdMaterial(kind) {
  const key = 'b:' + kind;
  if (!matCache.has(key)) { const K = BIRDS[kind]; matCache.set(key, faunaMaterial({ instanced: true, kind: K.picture, wing: K.fly.wing, leg: [0, 0.6, 1], double: kind === 'bat', seed: kind.length + 3 })); }
  return matCache.get(key);
}
function critterMaterial(kind) {
  const key = 'c:' + kind;
  if (!matCache.has(key)) { const K = CRITTERS[kind]; matCache.set(key, faunaMaterial({ instanced: true, kind: K.picture, wing: K.wing || [0, 0, 0], wiggle: K.wiggle || [0, 0, 0], leg: K.leg || [0, 0.5, 1], double: K.build === 'flutter' || K.build === 'ray', seed: kind.length + 11 })); }
  return matCache.get(key);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
/** One instanced body shape with the per-copy attributes the material reads. */
class Instances {
  constructor(geometry, material, max) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = false;
    this.mesh.customDepthMaterial = material.userData.depth;
    const add = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); this.mesh.geometry.setAttribute(name, a); return a; };
    // the per-copy attributes live on a clone of the shared geometry, so two groups of one shape don't share them
    this.mesh.geometry = geometry.clone();
    this.col = add('iCol', 3); this.anim = add('iAnim', 4); this.anim2 = add('iAnim2', 4);
    this.count = 0; this.max = max;
  }
  colors(i, c) {
    const p = rgb => packRGB(rgb[0], rgb[1], rgb[2]);
    this.col.setXYZ(i, p(c.a), p(c.b || c.a), p(c.c || c.a));
  }
  set(i, p, yaw, pitch, roll, scale, a, b) {
    _e.set(pitch, yaw, roll); _q.setFromEuler(_e); _p.set(p[0], p[1], p[2]); _s.setScalar(scale);
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    this.anim.setXYZW(i, a[0], a[1], a[2], a[3]); this.anim2.setXYZW(i, b[0], b[1], b[2], b[3]);
  }
  commit(n) {
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true; this.anim2.needsUpdate = true;
    this.col.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose?.(); }
}

const COUNT_Q = { high: 1, medium: 0.8, low: 0.5 };

/**
 * A flock of one bird kind.
 *   kind, count, area { x, z, r }, perches [{ x, y, z }], groundAt(x, z), water { y }, seed, quality, style (override),
 *   looks: how many plumage looks to mix (1 = one look, e.g. a starling murmuration), wind { x, z } m/s (flyers drift with it)
 * → { group, sim, birds, update(dt, camera), dispose(), stats }
 */
export function makeFlock(opts = {}) {
  const { kind = 'songbird', count = 20, quality = 'medium', seed = 1, looks = 1, wind = null } = opts;
  const K = BIRDS[kind]; if (!K) throw new Error('faunakit: unknown bird ' + kind);
  const n = Math.max(1, Math.round(count * (COUNT_Q[quality] ?? 0.8)));
  const sim = createFlockSim({ ...opts, kind, count: n, fly: K.fly, water: opts.water || (K.swims ? { y: opts.groundAt ? opts.groundAt(opts.area?.x || 0, opts.area?.z || 0) : 0 } : null) });
  const group = new THREE.Group(); group.name = 'flock:' + kind;
  const variants = [];
  for (let v = 0; v < Math.max(1, looks); v++) {
    const base = birdSpec(kind, { seed: seed + v * 101 });
    const inst = new Instances(birdGeometry(base, quality), birdMaterial(kind), n);
    group.add(inst.mesh); variants.push({ base, inst, members: [] });
  }
  sim.birds.forEach((b, i) => {
    const v = variants[i % variants.length];
    const spec = birdSpec(kind, { seed: seed * 977 + i, look: v.base.look });
    b.size = spec.size / v.base.size; v.members.push(b);
    v.inst.colors(v.members.length - 1, spec.colors);
  });
  const obj = {
    kind, group, sim, birds: sim.birds,
    stats: () => ({ kind, birds: n, draws: variants.length, triangles: variants.reduce((a, v) => a + v.inst.mesh.geometry.userData.triangles * v.members.length, 0) }),
    update(dt, camera) {
      sim.step(dt, camera ? camera.position : null);
      for (const v of variants) {
        v.members.forEach((b, i) => {
          if (wind && b.mode === 'fly') { b.p[0] += wind.x * 0.3 * dt; b.p[2] += wind.z * 0.3 * dt; }
          v.inst.set(i, b.p, b.yaw, b.pitch, b.bank, b.scale * b.size, [b.phase, b.amp, b.fold, b.gait * 0.6], [b.peck + (b.mode === 'swim' ? b.tail * 0.6 : 0), b.look, b.glow, b.tail ? -0.5 : 0]);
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
 * One bird on its own, posed by hand (the review page's line-up, a perched bird in a scene).
 *   makeBird(kind, { seed, look, quality }) → { object, spec, pose({ mode: 'perch' | 'flap' | 'glide' | 'soar', t, peck, look, phase }), dispose() }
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
      const flap = mode === 'flap' || mode === 'takeoff', still = mode === 'glide' || mode === 'soar';
      const phase = t * Math.PI * 2 * F.flap * (mode === 'takeoff' ? 1.3 : 1);
      const fold = mode === 'perch' ? 1 : 0, amp = flap ? F.amp * (mode === 'takeoff' ? 1.25 : 1) : still ? (mode === 'soar' ? 0.02 : 0.03) : 0;
      const peck = mode === 'perch' ? Math.max(0, Math.sin(t * 2.1 + seed)) ** 8 * 0.9 : 0, look = mode === 'perch' ? Math.sin(t * 0.9 + seed) * 0.6 : 0;
      const ph = still ? (mode === 'soar' ? Math.PI * 0.5 : 0) : phase;
      inst.set(0, at, yaw, pitch, bank, scale, [ph, mode === 'soar' ? 0.22 : amp, fold, 0], [peck, look, 0.8 + 0.2 * Math.sin(t * 2), 0]);
      inst.commit(1);
    },
    dispose() { inst.dispose(); },
  };
  api.pose({});
  return api;
}

/**
 * A group of small animals of one kind.
 *   makeCritter(kind, { count, area { x, z, r }, groundAt, water { y }, seed, quality, looks })
 * → { group, sim, update(dt, camera), dispose(), stats }
 */
export function makeCritter(kind, opts = {}) {
  const { count = 8, quality = 'medium', seed = 1, looks = 1 } = opts;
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
    c.size = spec.size / v.base.size; v.members.push(c);
    v.inst.colors(v.members.length - 1, spec.colors);
  });
  const obj = {
    kind, group, sim,
    stats: () => ({ kind, animals: n, draws: variants.length, triangles: variants.reduce((a, v) => a + v.inst.mesh.geometry.userData.triangles * v.members.length, 0) }),
    update(dt, camera) {
      sim.step(dt, camera ? camera.position : null);
      for (const v of variants) {
        v.members.forEach((c, i) => v.inst.set(i, c.p, c.yaw, c.pitch, c.roll, c.scale * c.size, [c.phase, c.amp, c.fold, c.gait], [c.head, c.yawHead, c.glow, c.throat ?? c.tail]));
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

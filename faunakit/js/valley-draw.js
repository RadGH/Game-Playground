// Fauna Kit — drawing a farm valley's birds (three.js; Larkfield round 3, F4). The plan is js/valley.js (pure).
//
//   import { planValleyBirds, perchesFromFences } from '<playground>/faunakit/js/valley.js';
//   import { makeValleyBirds, perchesFromRoofs, valleyLookNames } from '<playground>/faunakit/js/valley-draw.js';
//   const roofs = perchesFromRoofs(builtTown);                  // a House Kit build() result: points along every ridge
//   const plan = planValleyBirds({ area, ponds, roofs, fences: perchesFromFences(lines, { groundAt }), trees, season, time, seed, lookNames: valleyLookNames() });
//   const birds = makeValleyBirds(plan, { groundAt, quality, readable: true });  scene.add(birds.group)   (readable: drawn at VALLEY_LOOK
//                                      size for a top-down camera; false = true size)
//   every frame: update(dt, camera) (js/draw.js — moves every live flock)          birds.dispose() when the place unloads
import * as THREE from 'three';
import { BIRDS } from './birds.js';
import { makeFlock } from './draw.js';
import { createFlock } from './flocking.js';

/** Every kind's look names, for planValleyBirds({ lookNames }). */
export function valleyLookNames() { const o = {}; for (const [k, K] of Object.entries(BIRDS)) o[k] = K.looks.map(l => l.name); return o; }

/**
 * Perches along the roof ridges of a House Kit place: for each house in `built.houses` (at, facing, w, d), rays straight
 * down at points along its long axis through the middle find the roof's top (the ridge — chimneys and dormers too).
 * → [{ x, y, z, roof: true, house }]. `built` = what hk.build() returned (its group must be in its final place).
 */
export function perchesFromRoofs(built, { every = 1.4, max = 400 } = {}) {
  const out = [], ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3();
  built.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.group), top = box.max.y + 5;
  for (const h of built.houses || []) {
    const f = h.facing || 0, w = h.w || 6, d = h.d || 6;
    // the ridge runs along the longer side; the long axis is local x when w ≥ d
    const along = w >= d ? [Math.cos(f), -Math.sin(f)] : [Math.sin(f), Math.cos(f)], L = Math.max(w, d);
    const n = Math.max(2, Math.floor(L * 0.8 / every));
    for (let i = 0; i <= n && out.length < max; i++) {
      const u = (i / n - 0.5) * L * 0.8;
      o.set(h.at[0] + along[0] * u, top, h.at[1] + along[1] * u);
      ray.set(o, down); ray.far = top - box.min.y + 1;
      const hit = ray.intersectObject(built.group, true)[0];
      if (hit && hit.point.y > (h.floorY ?? 0) + 2) out.push({ x: +hit.point.x.toFixed(2), y: +hit.point.y.toFixed(2), z: +hit.point.z.toFixed(2), roof: true, house: h.id });
    }
  }
  return out;
}

/** Draw a planValleyBirds() plan: one living flock per entry (makeFlock), the geese V (createFlock) only if the plan has one. */
/** How much bigger to draw each kind for a top-down farm camera (a true-size sparrow is ~2 cells of Larkfield's pixel grid). */
export const VALLEY_LOOK = Object.freeze({ songbird: 2.2, crow: 1.6, duck: 1.8, goose: 1.4, heron: 1.25, hawk: 1.3, owl: 1.6, bat: 2.2 });

export function makeValleyBirds(plan, { groundAt = () => 0, quality = 'medium', wind = null, readable = true } = {}) {
  const group = new THREE.Group(); group.name = 'valley birds';
  const flocks = [];
  for (const f of plan.flocks) {
    const fl = makeFlock({ kind: f.kind, count: f.count, area: f.area, perches: f.perches, waters: f.waters, water: f.water, groundAt, seed: f.seed, quality, style: f.style, look: f.look, looks: 1, wind, scale: readable ? VALLEY_LOOK[f.kind] ?? 1 : 1 });
    fl.id = f.id; group.add(fl.group); flocks.push(fl);
  }
  let vee = null;
  if (plan.vee) { vee = createFlock({ kind: 'goose', preset: 'v', count: plan.vee.count, bounds: plan.vee.bounds, heightAt: groundAt, seed: plan.vee.seed, quality }); group.add(vee.group); }
  return {
    group, flocks, vee,
    stats: () => ({ flocks: flocks.length + (vee ? 1 : 0), birds: flocks.reduce((s, f) => s + f.birds.length, 0) + (vee ? plan.vee.count : 0), draws: flocks.reduce((s, f) => s + f.stats().draws, 0) + (vee ? 1 : 0) }),
    dispose() { for (const f of flocks) f.dispose(); vee?.dispose(); group.removeFromParent(); },
  };
}

// Biome Styles — the animals of the biome on screen, from the Fauna Kit (faunakit/js/kit.js + models.js, through their
// doors): planFauna on the biome's own plan → birds in flocks perching in its tree crowns, small animals by its water,
// flowers and rocks, and the large animals we have models for walking and grazing on the four-leg gait. Decoration only:
// "Creatures: Off" builds none (no cost).
//
//   const C = createCreatures(W)
//   await C.build({ seed, quality, phone })     after W.build; replaces what was there
//   C.clear()                                   none at all
//   C.update(dt, fleeFrom, heroPos)             every frame (fleeFrom = a { position } the skittish ones run from)
//   C.stats() → { groups, animals, large, kinds }
import * as THREE from 'three';
import { planFauna, faunaFor, makeFlock, makeCritter, update as faunaUpdate } from '../../faunakit/js/kit.js';
import { loadAnimal } from '../../faunakit/js/models.js';
import { damp, dampAngle, wrapAngle, pushOut, keepIn, separate } from './play-maths.js';

// which rigged model draws a large animal (fal.ai for the hunters, the free CC0 scenery animals for the rest — Fauna Kit
// README round 2); the 14 kinds without a good model are not drawn (no stand-ins — lessons rule 77)
export const MODEL_FOR = {
  deer: ['stag_quaternius', 'doe_cc0'], fox: ['fox_cc0'], horse: ['horse_cc0'], cow: ['cow_cc0'], bull: ['bull_cc0'], sheep: ['sheep_cc0'],
  pig: ['pig_cc0'], camel: ['camel_fal_plain'], wolf: ['wolf_fal'], bear: ['bear_fal'], boar: ['boar_fal'], mountain_lion: ['lion_fal'], shadow_hound: ['wolf_fal'],
};
const TINT = { shadow_hound: '#2a2238' };

/** A small seeded random (the same planting walks the same way in a test). */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createCreatures(W) {
  const root = new THREE.Group(); root.name = 'creatures'; root.userData.bsKind = 'animal';
  W.scene.add(root);
  let groups = [], beasts = [], token = 0, fauna = null;
  const C = { root, get beasts() { return beasts; } };

  C.clear = () => {
    token++;
    for (const g of groups) g.dispose(); groups = [];
    for (const b of beasts) b.group.removeFromParent(); beasts = [];
    fauna = null;
  };

  C.build = async ({ seed = 1, quality = 'medium', phone = false } = {}) => {
    C.clear();
    const my = token, plan = W.plan, groundAt = W.groundAt;
    if (!plan) return;
    const biomeId = W.built?.region ? null : W.built?.biome;
    fauna = planFauna(plan, { seed, time: 'day', groundAt, density: phone ? 0.7 : 1.1, maxGroups: phone ? 14 : 26 });
    // large animals: make sure one modelled kind is here when the biome has one (the dice may have placed none)
    const ids = biomeId ? [biomeId] : (plan.biomes || []).map(b => b.id);   // a region: its biomes, in order
    if (ids.length && !fauna.spawns.some(s => MODEL_FOR[s.kind])) {
      const f = ids.map(id => faunaFor(id, { time: 'day' }).find(x => MODEL_FOR[x.id])).find(Boolean);
      if (f) { const r = rng(seed * 31 + 7), x = (r() - 0.5) * 60, z = (r() - 0.5) * 60 + 10; fauna.spawns.push({ kind: f.id, drawn: 'model', count: Math.min(3, f.group?.[1] || 2), x, y: groundAt(x, z), z, radius: 8, seed: 7 }); }
    }
    const maxBeasts = phone ? 4 : 7, r = rng(seed * 977 + 3);
    for (const s of fauna.spawns) {
      if (my !== token) return;
      if (s.drawn === 'bird') {
        const f = makeFlock({ kind: s.kind, count: Math.min(s.count, phone ? 10 : 24), area: { x: s.x, z: s.z, r: Math.max(8, s.radius || 12) }, perches: s.perches || [], groundAt, seed: s.seed % 1000, quality, looks: s.kind === 'songbird' ? 2 : 1, water: s.water ? { y: s.y + 0.02 } : null });
        root.add(f.group); groups.push(f);
      } else if (s.drawn === 'critter') {
        const g = makeCritter(s.kind, { count: Math.min(s.count, phone ? 6 : 14), area: { x: s.x, z: s.z, r: Math.max(2, s.radius || 3) }, groundAt, seed: s.seed % 1000, quality, looks: 2, water: { y: s.y + 0.02 } });
        root.add(g.group); groups.push(g);
      } else if (MODEL_FOR[s.kind] && beasts.length < maxBeasts) {
        const n = Math.min(s.count || 1, 3, maxBeasts - beasts.length);
        for (let i = 0; i < n; i++) {
          const ids = MODEL_FOR[s.kind], id = ids[i % ids.length];
          let a;
          try { a = await loadAnimal(id, { groundAt, quality: quality === 'low' ? 'low' : 'high' }); } catch (e) { console.warn('creatures:', id, e.message); continue; }
          if (my !== token) return;
          if (TINT[s.kind]) a.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.set(TINT[s.kind]); } });
          const sa = r() * 6.283, sd = i ? 3 + r() * 3 : 0;          // a herd spread round its first animal, not in a line
          let x = s.x + Math.cos(sa) * sd, z = s.z + Math.sin(sa) * sd;
          [x, z] = pushOut(x, z, a.def.height * 0.45, plan.colliders || [], 10);
          a.group.position.set(x, groundAt(x, z), z);
          a.group.rotation.y = r() * Math.PI * 2;
          a.kind = s.kind; a.r = Math.max(0.35, a.def.height * 0.68);   // about half a body length: two cows never stand inside each other
          a.w = { home: [s.x, s.z], range: Math.max(6, (s.radius || 6) * 2), target: null, speed: 0, want: 0, t: i * 1.3 + r() * 2 };
          root.add(a.group); beasts.push(a);
        }
      }
    }
  };

  /** One large animal's wandering: pick a spot near home, walk / trot there, stand and graze a while. */
  function wander(a, dt, R) {
    const w = a.w, g = a.group; w.t -= dt;
    if (!w.target || w.t < 0) {
      const p = R(); w.want = p < 0.4 ? 0 : p < 0.88 ? 1.2 : 3.0; w.t = 4 + R() * 7;
      const ang = R() * 6.283, d = R() * w.range;
      w.target = [w.home[0] + Math.cos(ang) * d, w.home[1] + Math.sin(ang) * d];
    }
    const dx = w.target[0] - g.position.x, dz = w.target[1] - g.position.z, dist = Math.hypot(dx, dz);
    let want = dist < 0.8 ? 0 : w.want;
    // the gait faces +z; turn toward the target first, slow while turning (no spinning on the spot at speed)
    if (want > 0) {
      const target = Math.atan2(dx, dz);
      if (Math.abs(wrapAngle(target - g.rotation.y)) > 1) want *= 0.35;
      g.rotation.y = dampAngle(g.rotation.y, target, 2.2, dt);
    }
    w.speed = damp(w.speed, want, 2.5, dt);
    g.position.x += Math.sin(g.rotation.y) * w.speed * dt; g.position.z += Math.cos(g.rotation.y) * w.speed * dt;
  }

  let R = rng(11);
  C.update = (dt, fleeFrom, heroPos) => {
    if (!groups.length && !beasts.length) return;
    faunaUpdate(dt, fleeFrom);
    if (!beasts.length) return;
    const cols = W.plan?.colliders || [], half = W.built?.region ? 98 : 66;
    for (const a of beasts) wander(a, dt, R);
    // keep them apart (and off the ranger), out of trunks and rocks, on the land
    const bodies = beasts.map(a => ({ x: a.group.position.x, z: a.group.position.z, r: a.r }));
    if (heroPos) bodies.push({ x: heroPos.x, z: heroPos.z, r: 0.4, fixed: true });
    separate(bodies);
    beasts.forEach((a, i) => {
      // a long animal's head reaches past its body circle: keep the head point clear of the ranger too
      if (heroPos) {
        const yaw = a.group.rotation.y, reach = a.def.height * 0.62;
        const hx = bodies[i].x + Math.sin(yaw) * reach, hz = bodies[i].z + Math.cos(yaw) * reach;
        const dx = hx - heroPos.x, dz = hz - heroPos.z, d = Math.hypot(dx, dz), need = 1.0;
        if (d < need) { const k = (need - d) / Math.max(d, 1e-3); bodies[i].x += dx * k; bodies[i].z += dz * k; }
      }
      let [x, z] = pushOut(bodies[i].x, bodies[i].z, a.r * 0.8, cols);
      [x, z] = keepIn(x, z, half - 2);
      a.group.position.set(x, W.groundAt(x, z), z);
      a.update(dt);                       // the gait measures the speed from how the group moved (after moving it)
    });
  };

  C.stats = () => {
    let animals = 0;
    for (const g of groups) { const s = g.stats?.() || {}; animals += s.birds ?? s.animals ?? 0; }
    return { groups: groups.length, animals: animals + beasts.length, large: beasts.length, kinds: fauna ? [...new Set(fauna.spawns.map(s => s.kind))] : [] };
  };
  return C;
}

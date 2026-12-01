// Biome Styles — the animals of the biome on screen, from the Fauna Kit (faunakit/js/kit.js + models.js, through their
// doors): planFauna on the biome's own plan → birds in flocks perching in its tree crowns, small animals by its water,
// flowers and rocks, and the large animals we have models for walking and grazing on the four-leg gait. Decoration only:
// "Creatures: Off" builds none (no cost).
//
//   const C = createCreatures(W)
//   await C.build({ seed, quality, phone })     after W.build; replaces what was there
//   C.clear()                                   none at all
//   C.update(dt, fleeFrom, heroPos)             every frame (fleeFrom = a { position } the skittish ones run from)
//   C.stats() → { groups, animals, large, kinds, crowd }
// The large animals move through the Crowd Kit (shared/crowd.js, owner 2026-11-30): each group is a herd (wolves a
// pack) that grazes, moves on and runs from the ranger together; they steer round trunks, rocks and props on purpose
// (the plan's colliders) and never walk through each other or the ranger.
import * as THREE from 'three';
import { planFauna, faunaFor, makeFlock, makeCritter, update as faunaUpdate } from '../../faunakit/js/kit.js';
import { loadAnimal } from '../../faunakit/js/models.js';
import { pushOut } from './play-maths.js';
import { createCrowd } from '../../shared/crowd.js';

// which rigged model draws a large animal (fal.ai for the hunters, the free CC0 scenery animals for the rest — Fauna Kit
// README round 2); the 14 kinds without a good model are not drawn (no stand-ins — lessons rule 77)
export const MODEL_FOR = {
  deer: ['stag_quaternius', 'doe_cc0'], fox: ['fox_cc0'], horse: ['horse_cc0'], cow: ['cow_cc0'], bull: ['bull_cc0'], sheep: ['sheep_cc0'],
  pig: ['pig_cc0'], camel: ['camel_fal_plain'], wolf: ['wolf_fal'], bear: ['bear_fal'], boar: ['boar_fal'], mountain_lion: ['lion_fal'], shadow_hound: ['wolf_fal'],
};
const TINT = { shadow_hound: '#2a2238' };
const PACK = new Set(['wolf', 'shadow_hound']);
const RUN = { deer: 6, fox: 5, horse: 6.5, cow: 3, bull: 3.4, sheep: 3.2, pig: 3.2, camel: 4, wolf: 5.5, bear: 4.2, boar: 4.4, mountain_lion: 5, shadow_hound: 5.5 };   // top speed (m/s)
const SKITTISH = new Set(['deer', 'fox', 'horse', 'sheep', 'pig', 'boar', 'camel', 'cow']);   // run from the ranger

/** A small seeded random (the same planting walks the same way in a test). */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createCreatures(W) {
  const root = new THREE.Group(); root.name = 'creatures'; root.userData.bsKind = 'animal';
  W.scene.add(root);
  let groups = [], beasts = [], token = 0, fauna = null, crowd = null, ranger = null;
  const threat = { x: 0, z: 0, range: 0 };
  const C = { root, get beasts() { return beasts; } };

  C.clear = () => {
    token++;
    for (const g of groups) g.dispose(); groups = [];
    for (const b of beasts) b.group.removeFromParent(); beasts = [];
    fauna = null; crowd = null; ranger = null;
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
    const maxBeasts = phone ? 4 : 7, r = rng(seed * 977 + 3), half = W.built?.region ? 98 : 66;
    crowd = createCrowd({ seed, obstacles: plan.colliders || [], bounds: { minX: -half + 2, minZ: -half + 2, maxX: half - 2, maxZ: half - 2 }, threats: [threat] });
    ranger = crowd.add({ x: 0, z: 0, r: 0.4, fixed: true }); ranger.manual(0, 0);   // the ranger: a body they avoid, never pushed
    for (const s of fauna.spawns) {
      if (my !== token) return;
      if (s.drawn === 'bird') {
        const f = makeFlock({ kind: s.kind, count: Math.min(s.count, phone ? 10 : 24), area: { x: s.x, z: s.z, r: Math.max(8, s.radius || 12) }, perches: s.perches || [], groundAt, seed: s.seed % 1000, quality, looks: s.kind === 'songbird' ? 2 : 1, water: s.water ? { y: s.y + 0.02 } : null });
        root.add(f.group); groups.push(f);
      } else if (s.drawn === 'critter') {
        const g = makeCritter(s.kind, { count: Math.min(s.count, phone ? 6 : 14), area: { x: s.x, z: s.z, r: Math.max(2, s.radius || 3) }, groundAt, seed: s.seed % 1000, quality, looks: 2, water: { y: s.y + 0.02 } });
        root.add(g.group); groups.push(g);
      } else if (MODEL_FOR[s.kind] && beasts.length < maxBeasts) {
        const n = Math.min(s.count || 1, 3, maxBeasts - beasts.length), members = [];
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
          a.agent = crowd.add({ x, z, r: a.r, speed: RUN[s.kind] || 4, accel: 6, mass: a.r * a.r * 4, heading: a.group.rotation.y });
          root.add(a.group); beasts.push(a); members.push(a.agent);
        }
        if (members.length) (PACK.has(s.kind) ? crowd.pack : crowd.herd)(members, { home: [s.x, s.z], radius: Math.max(6, (s.radius || 6) * 2), spread: Math.max(2.4, members[0].r * 3), pace: PACK.has(s.kind) ? 0.4 : 0.3, scare: SKITTISH.has(s.kind) ? 8 : 0 });
      }
    }
  };

  C.update = (dt, fleeFrom, heroPos) => {
    if (!groups.length && !beasts.length) return;
    faunaUpdate(dt, fleeFrom);
    if (!beasts.length || !crowd) return;
    // the ranger is a body the animals step round (fixed: they never push it), and a threat the skittish herds run from
    if (heroPos) {
      const k = dt > 0 ? 1 / dt : 0;
      ranger.mvx = (heroPos.x - ranger.x) * k; ranger.mvz = (heroPos.z - ranger.z) * k;
      ranger.x = ranger.px = ranger.rx = heroPos.x; ranger.z = ranger.pz = ranger.rz = heroPos.z;
      threat.x = heroPos.x; threat.z = heroPos.z; threat.range = undefined;   // each herd's own scare distance (0: never runs)
    } else { ranger.x = ranger.z = 1e6; threat.range = 0; }
    crowd.update(dt);
    for (const a of beasts) {
      const ag = a.agent;
      // a long animal's head reaches past its body circle: keep the head point clear of the ranger too
      if (heroPos) {
        const reach = a.def.height * 0.62, hx = ag.x + Math.sin(ag.heading) * reach, hz = ag.z + Math.cos(ag.heading) * reach;
        const dx = hx - heroPos.x, dz = hz - heroPos.z, d = Math.hypot(dx, dz), need = 1.0;
        if (d < need) { const k = (need - d) / Math.max(d, 1e-3); ag.x += dx * k; ag.z += dz * k; ag.rx += dx * k; ag.rz += dz * k; }
      }
      a.group.position.set(ag.rx, W.groundAt(ag.rx, ag.rz), ag.rz);
      a.group.rotation.y = ag.heading;
      a.update(dt);                       // the gait measures the speed from how the group moved (after moving it)
    }
  };

  C.stats = () => {
    let animals = 0;
    for (const g of groups) { const s = g.stats?.() || {}; animals += s.birds ?? s.animals ?? 0; }
    return { groups: groups.length, animals: animals + beasts.length, large: beasts.length, kinds: fauna ? [...new Set(fauna.spawns.map(s => s.kind))] : [], crowd: crowd && beasts.length ? { minGap: Math.round(crowd.minGap() * 100) / 100, inTrunk: beasts.filter(b => crowd.obstacles?.hit(b.agent.x, b.agent.z, b.agent.r * 0.8)).length, herds: crowd.groups.map(g => g.state) } : null };
  };
  return C;
}

// Far Wilds — waystones and the young dragon's roost: where they stand on a world, from its number and its towns
// (F1). Pure: the ground and water come in as functions (the realm's, in the page and in tests), so every device puts
// them on the same spots. The ONE reader of data/wilds.json.
//
//   waystonesOf(D, seed, { towns, start, ground, water })   → [{ id, name, x, z, town?, ring }]
//       one in every town (beside the road out of its first gate) + `perRing` in the wilds of every ring after the first
//   dragonRoost(D, T, seed, { start, ground, water, towns }) → { x, z, level, ring, monster, name }
//   nearestStone(stones, x, z)                               → { stone, d } | null
//   lightNear(stones, lit, x, z, r)                          → the stone just lit (adds its id to `lit`), or null
//   travelRefusal(stones, lit, from, toId, r)                → null when a hero at `from` may travel to `toId`
import { ringAt, distanceOf, levelAt } from './bands.js';
import { hash01 } from './packs.js';

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** A compass word for a direction from the start (x east, z south). */
export const compassOf = (dx, dz) => COMPASS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];

/** The nearest dry, gentle spot to (x, z) (a spiral of tries), or the spot itself when none is found. */
export function drySpot(x, z, { ground, water, avoid = () => false, tries = 40, step = 6 }) {
  for (let k = 0; k < tries; k++) {
    const a = k * 2.399, r = Math.sqrt(k) * step, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (avoid(px, pz)) continue;
    const g = ground(px, pz), w = water ? water(px, pz) : null;
    if (w !== null && w !== undefined && w > g - 0.2) continue;
    const s = Math.max(Math.abs(ground(px + 2, pz) - g), Math.abs(ground(px, pz + 2) - g), Math.abs(ground(px - 2, pz) - g), Math.abs(ground(px, pz - 2) - g));
    if (s > 0.9) continue;
    return [px, pz];
  }
  return [x, z];
}

export function waystonesOf(D, seed, { towns = [], start, ground, water }) {
  const W = D.wilds.waystones, out = [];
  const nearTown = (x, z) => towns.some(t => Math.hypot(x - t.x, z - t.z) < (t.R || 90) + 12);
  for (const t of towns) {
    // beside the road just out of the town's first gate (the road keeps the ground open and gentle there)
    const g = t.gates?.[0];
    let x = t.x + (t.R || 90) * 0.8, z = t.z;
    if (g) { const ox = g.ox || 0, oz = g.oz || 0; x = g.x + ox * 10 - oz * 7; z = g.z + oz * 10 + ox * 7; }
    const [px, pz] = drySpot(x, z, { ground, water, avoid: (a, b) => Math.hypot(a - t.x, b - t.z) < (t.R || 90) * 0.75, step: 4 });
    out.push({ id: `ws-${t.id}`, name: `${t.name || 'Town'} waystone`, x: Math.round(px * 10) / 10, z: Math.round(pz * 10) / 10, town: t.id, ring: ringAt(D, distanceOf(px, pz, start)).id });
  }
  const rings = D.bands.rings;
  rings.forEach((ring, i) => {
    if (i === 0) return;
    const from = rings[i - 1].to, to = ring.to ?? from + 1400;
    for (let k = 0; k < W.perRing; k++) {
      const a = (k / W.perRing + 0.12 + 0.5 * hash01(seed, i, k, 71)) * Math.PI * 2;
      const r = from + (to - from) * (0.35 + 0.3 * hash01(seed, i, k, 72));
      const [px, pz] = drySpot(start[0] + Math.cos(a) * r, start[1] + Math.sin(a) * r, { ground, water, avoid: nearTown });
      const word = compassOf(px - start[0], pz - start[1]);
      out.push({ id: `ws-${ring.id}-${k}`, name: `${ring.name.replace(/^The /, '')} waystone, ${word}`, x: Math.round(px * 10) / 10, z: Math.round(pz * 10) / 10, ring: ring.id });
    }
  });
  return out;
}

export function dragonRoost(D, T, seed, { start, ground, water, towns = [] }) {
  const G = D.wilds.dragon;
  const a = hash01(seed, 91, 1, 1) * Math.PI * 2;
  const [x, z] = drySpot(start[0] + Math.cos(a) * G.distance, start[1] + Math.sin(a) * G.distance,
    { ground, water, step: 10, tries: 60, avoid: (px, pz) => towns.some(t => Math.hypot(px - t.x, pz - t.z) < (t.R || 90) + 200) });
  const d = distanceOf(x, z, start);
  return { x: Math.round(x), z: Math.round(z), level: levelAt(T, d), ring: ringAt(D, d).id, monster: G.monster, name: G.name };
}

export function nearestStone(stones, x, z) {
  let best = null, bd = Infinity;
  for (const s of stones) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
  return best ? { stone: best, d: bd } : null;
}

export function lightNear(stones, lit, x, z, r) {
  const n = nearestStone(stones, x, z);
  if (!n || n.d > r || lit.includes(n.stone.id)) return null;
  lit.push(n.stone.id);
  return n.stone;
}

export function travelRefusal(stones, lit, from, toId, r) {
  const to = stones.find(s => s.id === toId);
  if (!to) return 'There is no such waystone.';
  if (!lit.includes(toId)) return `${to.name} is not lit yet. Touch it once to light it.`;
  const n = from ? nearestStone(stones.filter(s => lit.includes(s.id)), from[0], from[1]) : null;
  if (!n || n.d > r) return 'Stand at a lit waystone to travel (every town has one).';
  if (n.stone.id === toId) return 'You are already here.';
  return null;
}

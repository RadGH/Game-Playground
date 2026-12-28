// Far Wilds F3 — boss fights. Pure. The ONE reader of data/bosses.json. The blows are Oathwild's own sim (its marked
// specials: a warning shape on the ground that fills, then lands where the shape was); this decides WHICH blows a boss
// uses as its health falls, when a dragon takes to the air (it perches on high ground out of reach and breathes fire
// down lanes marked on the ground), what it calls in, and the world's dragons beyond the young one.
//
//   installBosses(rules, D)                  Far Wilds' marked blows into Oathwild's specials table (in memory)
//   fightOf(D, kind)                         → the fight row ('dragon' | 'dungeonBoss')
//   phaseIndex(fight, share, was)            → the phase at this share of health (never goes back)
//   phaseSpecials(rules, fight, n, own)      → the special rows of phase n (`own` = the boss's own when the phase names none)
//   sayOf(P, name)                           → the phase's words with the boss's name
//   perchSpot(at, ground, water, seed, P)    → { x, z, y } the highest dry ground ringMin-ringMax m from `at`
//   breathLanes(perch, hero, n, P, rnd)      → [{ from: [x, z], dir: [dx, dz], length, width }] one at you, the rest beside
//   inLane(lane, x, z, pad)                  → is (x, z) on the lane?
//   dragonsOf(D, T, seed, { start, ground, water, towns }) → [{ key, name, monster, x, z, level, hp, dmg, xp, scale, recolour, young? }]
import { ringAt, distanceOf, levelAt } from './bands.js';
import { hash01 } from './packs.js';
import { drySpot } from './waystones.js';

const B = D => D.bosses;
const strip = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('_')));

export function installBosses(rules, D) {
  const S = rules.data.specials; if (!S || !B(D)) return;
  for (const [id, row] of Object.entries(strip(B(D).kinds))) S.kinds[id] = strip(row);
  // a dragon opens with its ground phase's blows (the fight changes them as it goes)
  const p0 = B(D).fights.dragon.phases[0];
  S.monsters.ashfang = { specials: [...p0.specials], every: p0.every, first: 2 };
}

export const fightOf = (D, kind) => B(D)?.fights?.[kind] || null;

export function phaseIndex(fight, share, was = 0) {
  let n = 0;
  fight.phases.forEach((p, i) => { if (share <= p.from + 1e-9) n = i; });
  return Math.max(was, n);
}

export function phaseSpecials(rules, fight, n, own = null) {
  const S = rules.data.specials, p = fight.phases[n];
  if (!p.specials) return own;
  return p.specials.filter(id => S.kinds[id]).map(id => ({ id, every: p.every ?? 5, first: 1, ...S.kinds[id] }));
}

export const sayOf = (P, name) => (P.say || '').replaceAll('{name}', String(name || '').split(',')[0]);

/** The highest dry ground in a ring round `at` (a dozen seeded tries) — where a dragon perches out of reach. */
export function perchSpot(at, ground, water, seed, P) {
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = k * 2.399 + hash01(seed, k, 61) * 0.5, r = P.ringMin + (P.ringMax - P.ringMin) * hash01(seed, k, 62);
    const x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r, g = ground(x, z), w = water ? water(x, z) : null;
    if (w != null && w > g - 0.3) continue;
    if (!best || g > best.y) best = { x, z, y: g };
  }
  best ||= { x: at[0] + P.ringMin, z: at[1], y: ground(at[0] + P.ringMin, at[1]) };
  return { x: Math.round(best.x * 10) / 10, z: Math.round(best.z * 10) / 10, y: best.y + (P.rise || 0) };
}

/** n lanes of fire from the perch: the first straight at you, the others fanned beside it (a step sideways is the way out). */
export function breathLanes(perch, hero, n, P, rnd = Math.random) {
  const L = P.lanes, dx = hero.x - perch.x, dz = hero.z - perch.z, l = Math.hypot(dx, dz) || 1;
  const base = Math.atan2(dx, dz), out = [];
  for (let i = 0; i < n; i++) {
    const off = i === 0 ? (rnd() - 0.5) * 0.06 : (i % 2 ? 1 : -1) * (0.18 + 0.1 * rnd()) * Math.ceil(i / 2);
    const a = base + off;
    out.push({ from: [perch.x, perch.z], dir: [Math.sin(a), Math.cos(a)], length: Math.max(L.length, l + 8), width: L.width });
  }
  return out;
}

export function inLane(lane, x, z, pad = 0.35) {
  const px = x - lane.from[0], pz = z - lane.from[1];
  const along = px * lane.dir[0] + pz * lane.dir[1], side = Math.abs(px * lane.dir[1] - pz * lane.dir[0]);
  return along >= 0 && along <= lane.length && side <= lane.width / 2 + pad;
}

/** The world's dragons: the young one (data/wilds.json dragon, at its roost) and the older ones farther out. */
export function dragonsOf(D, T, seed, { start, ground, water, towns = [], roost = null }) {
  const out = [];
  const G = D.wilds.dragon;
  if (roost) out.push({ key: 'dragon', name: G.name, monster: G.monster, x: roost.x, z: roost.z, level: roost.level, hp: G.hp, dmg: G.dmg, xp: G.xp, scale: G.scale, recolour: null, young: true });
  const avoid = (px, pz) => towns.some(t => Math.hypot(px - t.x, pz - t.z) < (t.R || 90) + 200);
  (B(D)?.dragons || []).forEach((g, i) => {
    const a = hash01(seed, 93, i, 1) * Math.PI * 2;
    const [x, z] = drySpot(start[0] + Math.cos(a) * g.distance, start[1] + Math.sin(a) * g.distance, { ground, water, step: 10, tries: 60, avoid });
    const d = distanceOf(x, z, start);
    const rc = typeof g.recolour === 'string' ? (D.recolours?.[g.recolour]?.recolour || null) : g.recolour;
    out.push({ key: g.key, name: g.name, monster: g.monster, x: Math.round(x), z: Math.round(z), level: levelAt(T, d), ring: ringAt(D, d).id, hp: g.hp, dmg: g.dmg, xp: g.xp, scale: g.scale, recolour: rc });
  });
  return out;
}

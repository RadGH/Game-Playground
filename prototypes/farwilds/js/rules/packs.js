// Far Wilds — who lives where. The world is cut into squares `packCell` metres wide; each square may hold one pack,
// decided only by the world seed and the square (same seed → the same packs in the same squares, every visit). The ring
// at the square picks the roster; the distance picks the level. Pure: the page checks the ground (dry, not a cliff,
// not in the village) and wakes a pack when the hero comes near (js/client/play.js).
//
//   cellOf(T, x, z)                               → [i, j]
//   packAt(D, T, seed, i, j, start)               → null | { id, cell, home: [x, z], ring, level, members: [{ monster, level, at, flees }] }
//   packsNear(D, T, seed, x, z, r, start)         → every pack whose home is within r metres
//   pickWeighted(list, r)                         → one entry by `weight` (r in 0..1)
import { ringAt, levelAt, distanceOf } from './bands.js';

/** A small hash of whole numbers → 0..1 (same input, same number, in every browser and in Node). */
export function hash01(...n) {
  let h = 0x811c9dc5;
  for (const v of n) { h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return (h >>> 0) / 4294967296;
}

export const cellOf = (T, x, z) => [Math.floor(x / T.packCell), Math.floor(z / T.packCell)];

export function pickWeighted(list, r) {
  const total = list.reduce((s, e) => s + (e.weight || 1), 0);
  let a = r * total;
  for (const e of list) { a -= e.weight || 1; if (a < 0) return e; }
  return list[list.length - 1];
}

export function packAt(D, T, seed, i, j, start) {
  const C = T.packCell;
  const hx = (i + 0.2 + 0.6 * hash01(seed, i, j, 1)) * C, hz = (j + 0.2 + 0.6 * hash01(seed, i, j, 2)) * C;
  const d = distanceOf(hx, hz, start);
  if (d < T.safeRadius) return null;
  const ring = ringAt(D, d);
  if (hash01(seed, i, j, 3) >= (ring.packChance ?? 0.45)) return null;
  const lead = pickWeighted(ring.roster, hash01(seed, i, j, 4));
  const L = levelAt(T, d);
  const [lo, hi] = lead.pack || [1, 2];
  const n = lo + Math.floor(hash01(seed, i, j, 5) * (hi - lo + 1));
  const kinds = [];
  for (let k = 0; k < n; k++) kinds.push(lead);
  // a "with" monster comes along with its leader kind (a shaman with goblins, an archer with thugs)
  const withRow = ring.roster.find(e => e.with === lead.monster);
  if (withRow && hash01(seed, i, j, 6) < 0.6) kinds.push(withRow);
  const ownWith = lead.with && ring.roster.find(e => e.monster === lead.with);
  if (ownWith) kinds.unshift(ownWith);
  // F1: near the start a pack is never more than two (owner's F0 note: three were too hard for a level-1 caster)
  if (L <= (T.smallPacksUntil ?? 0) && kinds.length > 2) kinds.length = 2;
  const members = kinds.map((e, k) => {
    const a = k * 2.399 + hash01(seed, i, j, 10 + k) * 0.6, r = k === 0 ? 0 : 2.2 + (k % 3) * 0.9;
    const lv = Math.max(1, L + (hash01(seed, i, j, 20 + k) < 0.25 ? 1 : hash01(seed, i, j, 30 + k) < 0.2 ? -1 : 0));
    return { monster: e.monster, level: lv, at: [hx + Math.cos(a) * r, hz + Math.sin(a) * r], flees: !!e.flees };
  });
  return { id: `p${i}_${j}`, cell: [i, j], home: [hx, hz], ring: ring.id, level: L, members };
}

export function packsNear(D, T, seed, x, z, r, start) {
  const C = T.packCell, out = [];
  const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const p = packAt(D, T, seed, i, j, start);
    if (p && Math.hypot(p.home[0] - x, p.home[1] - z) <= r) out.push(p);
  }
  return out;
}

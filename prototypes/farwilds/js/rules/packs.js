// Far Wilds — who lives where. The world is cut into squares `packCell` metres wide; each square may hold one pack,
// decided only by the world seed and the square (same seed → the same packs in the same squares, every visit). The ring
// at the square picks the roster; the distance picks the level. Pure: the page checks the ground (dry, not a cliff,
// not in the village) and wakes a pack when the hero comes near (js/client/play.js).
//
//   cellOf(T, x, z)                               → [i, j]
//   packAt(D, T, seed, i, j, start, sky)          → null | { id, cell, home: [x, z], ring, level, members: [{ monster, level, at, flees, elite?, name?, recolour? }], night?, weather? }
//   packsNear(D, T, seed, x, z, r, start, sky)    → every pack whose home is within r metres
//   sky (F3, optional) = { night: bool, weatherOf: ringId → weather (js/rules/sky.js weatherAt) [, C2: frontAt(x, z), season
//   (the month's theme), packBonus (its + chance)] }: at night packs are
//   stronger and elites come more often; a weather may send out its own kinds (js/rules/sky.js weatherPick)
//   pickWeighted(list, r)                         → one entry by `weight` (r in 0..1)
import { ringAt, levelAt, distanceOf } from './bands.js';
import { rollElite } from './elites.js';
import { weatherPick, nightBoost } from './sky.js';
import { blightMember } from './corruption.js';
import { seasonPick } from './seasons.js';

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

export function packAt(D, T, seed, i, j, start, sky = null) {
  const C = T.packCell;
  const hx = (i + 0.2 + 0.6 * hash01(seed, i, j, 1)) * C, hz = (j + 0.2 + 0.6 * hash01(seed, i, j, 2)) * C;
  const d = distanceOf(hx, hz, start);
  if (d < T.safeRadius) return null;
  const ring = ringAt(D, d);
  // C2: inside a corruption front packs are more common and every member is blighted (js/rules/corruption.js)
  const inFront = !!(D.corruption && sky?.frontAt?.(hx, hz));
  if (hash01(seed, i, j, 3) >= (ring.packChance ?? 0.45) + (inFront ? D.corruption.blight.packChance : 0) + (sky?.packBonus || 0)) return null;
  let lead = pickWeighted(ring.roster, hash01(seed, i, j, 4));
  const NB = nightBoost(D, !!sky?.night);
  const L = levelAt(T, d) + NB.levels;
  // F3: the weather here may send out its own kinds (rain brings water spirits, a blizzard rime wolves …)
  const w = sky?.weatherOf?.(ring.id) || null;
  const wp = w && D.sky ? weatherPick(D, seed, `${i}_${j}_${w.id}`, w) : null;
  if (wp) lead = { monster: wp.monster, pack: [1, 2], weight: 1, wName: wp.name, recolour: wp.recolour };
  // C2: the month's season sends its own kind out past the Greenfold (js/rules/seasons.js)
  const sp = !wp && ring.index > 0 && sky?.season ? seasonPick(D, sky.season, seed, i, j) : null;
  if (sp) lead = { monster: sp.monster, pack: sp.pack || [1, 3], weight: 1 };
  const [lo, hi] = lead.pack || [1, 2];
  const n = lo + Math.floor(hash01(seed, i, j, 5) * (hi - lo + 1)) + (inFront && hash01(seed, i, j, 8) < D.corruption.blight.extraMember ? 1 : 0);
  const kinds = [];
  for (let k = 0; k < n; k++) kinds.push(lead);
  // a "with" monster comes along with its leader kind (a shaman with goblins, an archer with thugs)
  const withRow = wp ? null : ring.roster.find(e => e.with === lead.monster);
  if (withRow && hash01(seed, i, j, 6) < 0.6) kinds.push(withRow);
  const ownWith = !wp && lead.with && ring.roster.find(e => e.monster === lead.with);
  if (ownWith) kinds.unshift(ownWith);
  // F1: near the start a pack is never more than two (owner's F0 note: three were too hard for a level-1 caster)
  if (L <= (T.smallPacksUntil ?? 0) && kinds.length > 2) kinds.length = 2;
  let members = kinds.map((e, k) => {
    const a = k * 2.399 + hash01(seed, i, j, 10 + k) * 0.6, r = k === 0 ? 0 : 2.2 + (k % 3) * 0.9;
    const lv = Math.max(1, L + (hash01(seed, i, j, 20 + k) < 0.25 ? 1 : hash01(seed, i, j, 30 + k) < 0.2 ? -1 : 0));
    // C1: a ring's roster may name a Model Library recolour variant (its base monster's rules, its own name and colours)
    const V = !e.wName && D.recolours?.[e.monster]?.monster ? D.recolours[e.monster] : null;
    if (V) return { monster: V.monster, level: lv, at: [hx + Math.cos(a) * r, hz + Math.sin(a) * r], flees: !!e.flees, name: V.name, recolour: V.recolour || null, kind: e.monster };
    return { monster: e.monster, level: lv, at: [hx + Math.cos(a) * r, hz + Math.sin(a) * r], flees: !!e.flees, ...(e.wName ? { name: e.wName, recolour: e.recolour } : {}) };
  });
  // F3: the lead may come out as an elite with named properties (js/rules/elites.js; more often at night)
  if (D.elites) {
    const props = rollElite(D, seed, `p${i}_${j}`, ring.id, L, { night: !!sky?.night });
    const li = members.findIndex(m => !m.flees);
    if (props && li >= 0) members[li].elite = props;
  }
  if (inFront) members = members.map(m => blightMember(D, m));
  return { id: `p${i}_${j}`, cell: [i, j], home: [hx, hz], ring: ring.id, level: L, members, ...(inFront ? { blight: true } : {}), ...(sky?.night ? { night: true } : {}), ...(wp ? { weather: w.id } : {}) };
}

export function packsNear(D, T, seed, x, z, r, start, sky = null) {
  const C = T.packCell, out = [];
  const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const p = packAt(D, T, seed, i, j, start, sky);
    if (p && Math.hypot(p.home[0] - x, p.home[1] - z) <= r) out.push(p);
  }
  return out;
}

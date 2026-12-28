// Far Wilds C2 — corruption fronts (data/corruption.json). Pure: the page gives the ground and water (for the heart's
// dry spot) and the world's clock; this says where each front is, how far it has crept, who is blighted inside it and
// what a beaten heart or a closed rift does to it. The ONE reader of data/corruption.json.
//
//   frontsOf(D, seed, { start, ground, water, towns })  → [{ id, ring, name, x, z, from, to }]   one per ring listed
//   frontState(fw)                                     → fw.fronts { [ring]: { base, since, quietUntil, hearts, rifts } }
//   radiusOf(D, fw, ring, clock)                       → metres (the front's reach now)
//   frontAt(D, fronts, fw, x, z, clock)                → { front, r, d, edge } | null   inside one (edge = metres to its rim)
//   nearFront(D, fronts, fw, x, z, clock, within)      → { front, r, d, edge } | null   its rim within `within` m
//   blightMember(D, m)                                 → the pack member blighted (levels, name, colours, flags)
//   heartBeaten(D, fw, ring, clock) · riftClosed(D, fw, ring, clock)   push the front back (saved in fw)
//   quietLeft(D, fw, ring, clock)                      → game seconds the front still holds still (0 = creeping)
//   frontWords(D, f, r, quiet)                         → a plain line for the map card
import { hash01 } from './packs.js';
import { drySpot } from './waystones.js';

const CX = D => D.corruption;
export const daySeconds = D => (CX(D)?.dayMinutes || 24) * 60;

export function frontsOf(D, seed, { start, ground = null, water = null, towns = [] } = {}) {
  const C = CX(D); if (!C) return [];
  const rings = D.bands.rings, out = [];
  rings.forEach((ring, i) => {
    const F = C.rings[ring.id]; if (!F) return;
    const from = i ? rings[i - 1].to : 0, to = ring.to ?? from + 1400;
    const a = hash01(seed, i, 909) * Math.PI * 2;
    const r = from + (to - from) * (0.35 + 0.3 * hash01(seed, i, 911));
    let x = start[0] + Math.cos(a) * r, z = start[1] + Math.sin(a) * r;
    const avoid = (px, pz) => towns.some(t => Math.hypot(px - t.x, pz - t.z) < (t.R || 90) + 140);
    // the heart stands on open, gentle, dry ground (its fight needs room): the flattest dry spot near the seeded one
    if (ground && water) [x, z] = flatSpot(x, z, { ground, water, avoid });
    out.push({ id: `front-${ring.id}`, ring: ring.id, name: `${ring.name.replace(/^The /, '')} Blight`, x: Math.round(x), z: Math.round(z), from, to, ...F });
  });
  return out;
}

/** The first dry spot (spiralling out 14 m a step) whose ground stays within 1.2 m 8 m off and 2.5 m 16 m off every way;
 *  else drySpot's. */
function flatSpot(x0, z0, { ground, water, avoid }) {
  for (let k = 0; k < 160; k++) {
    const a = k * 2.399, r = Math.sqrt(k) * 14, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
    if (avoid(x, z)) continue;
    const g = ground(x, z), w = water(x, z);
    if (w !== null && w !== undefined && w > g - 0.3) continue;
    let worst = 0;
    for (let q = 0; q < 16 && worst < 99; q++) { const b = q * Math.PI / 4, rr = q < 8 ? 8 : 16, px = x + Math.cos(b) * rr, pz = z + Math.sin(b) * rr, wq = water(px, pz); if (wq !== null && wq !== undefined && wq > ground(px, pz) - 0.3) { worst = 99; break; } worst = Math.max(worst, Math.abs(ground(px, pz) - g) * (q < 8 ? 1 : 0.48)); }
    if (worst < 1.2) return [x, z];
  }
  return drySpot(x0, z0, { ground, water, avoid, tries: 60, step: 10 });
}

export function frontState(fw) { return (fw.fronts ||= {}); }
function rowOf(fw, ring) { const S = frontState(fw); return (S[ring] ||= { base: null, since: 0, quietUntil: 0, hearts: 0, rifts: 0 }); }

export function radiusOf(D, fw, ring, clock = 0) {
  const F = CX(D)?.rings?.[ring]; if (!F) return 0;
  const st = frontState(fw)[ring];
  const base = st?.base ?? F.start, since = Math.max(st?.since || 0, st?.quietUntil || 0);
  const grown = Math.max(0, clock - since) / daySeconds(D) * F.grow * (CX(D).growK || 1);      // (growK: the season's pace)
  return Math.round(Math.min(F.max, base + grown) * 10) / 10;
}

export function frontAt(D, fronts, fw, x, z, clock = 0) {
  for (const f of fronts) {
    const d = Math.hypot(x - f.x, z - f.z), r = radiusOf(D, fw, f.ring, clock);
    if (d < r) return { front: f, r, d, edge: r - d };
  }
  return null;
}
export function nearFront(D, fronts, fw, x, z, clock = 0, within = 140) {
  let best = null;
  for (const f of fronts) {
    const d = Math.hypot(x - f.x, z - f.z), r = radiusOf(D, fw, f.ring, clock), edge = Math.abs(r - d);
    if (edge <= within && (!best || edge < best.edge)) best = { front: f, r, d, edge };
  }
  return best;
}

export function blightMember(D, m) {
  const B = CX(D).blight;
  const name = m.name || null;
  // (a member with no name of its own gets the prefix on its monster's name when it is spawned)
  return { ...m, level: m.level + B.levels, blight: true, name: name ? `${B.prefix} ${name}` : null, baseName: name, recolour: m.recolour ? { ...m.recolour, ...B.recolour, mix: Math.min(0.9, (m.recolour.mix || 0) * 0.4 + B.recolour.mix) } : B.recolour };
}

export function heartBeaten(D, fw, ring, clock) {
  const C = CX(D), F = C.rings[ring]; if (!F) return null;
  const st = rowOf(fw, ring);
  st.base = Math.round(F.start * (C.afterHeart ?? 0.5)); st.since = clock; st.quietUntil = clock + (C.quietDays || 0) * daySeconds(D); st.hearts++;
  return { radius: st.base, quietUntil: st.quietUntil };
}
export function riftClosed(D, fw, ring, clock) {
  const C = CX(D), F = C.rings[ring]; if (!F) return null;
  const r = radiusOf(D, fw, ring, clock), st = rowOf(fw, ring);
  st.base = Math.max(C.minRadius || 40, Math.round(r - (C.rift.push || 60))); st.since = Math.max(clock, st.quietUntil || 0); st.rifts++;
  return { radius: st.base };
}
export function quietLeft(D, fw, ring, clock) { return Math.max(0, (frontState(fw)[ring]?.quietUntil || 0) - clock); }

export function frontWords(D, f, r, quiet = 0) {
  const B = CX(D).blight;
  const grow = quiet > 0 ? `Held back for now (${Math.ceil(quiet / daySeconds(D) * 24)} game hours).` : `Creeping outward about ${f.grow} m a day.`;
  return [`Reaches ${Math.round(r)} m from its heart. ${grow}`, `Inside: monsters +${B.levels} levels and stronger, better loot.`, 'Destroy the Blight Heart at its middle to drive it back.'];
}

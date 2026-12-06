// Biome Kit ground cover (K11, 2026-12-05) — the pure half: which plants grow in a biome, the three distance layers per
// quality, the species tables the shader picks from, and the COVERAGE MODEL the ring check uses. No three.js, no DOM.
// The drawing half is js/groundcover.js; the data is data/groundcover.json (+ data/groundcover-atlas.json, made by
// tools/groundcover-atlas.py).
//
//   coverOf(biomeId)                  → { mix: { species: weight }, tone: [r,g,b], dens }   (data/groundcover.json biomes)
//   coverTiers(quality, foliage = 1)  → [{ radius, spacing, fade, grow }] × 3 (near, mid, far); foliage (Oathwild's
//                                       Sparse 0.5 … Lush 1.6) packs the slots closer and reaches a little further
//   speciesTable(mix, layer)          → Uint8Array(64): species index per 1/64 of a random number (cumulative weights,
//                                       only the species whose `reach` includes that layer)
//   coverColor(mix, tone)             → [r,g,b] sRGB 0..1: the average colour of the mix (paints the ground under it)
//   coverageProfile({ quality, mix, density, camHeight, step, to }) → [{ d, n, occ }]: at each distance d from the
//                                       camera: n = card area standing per m² of ground, occ = the share of the view's
//                                       ground band hidden by plants (1 - e^-(area · d / camHeight)) — what the eye sees
//   ringCheck(profile, { maxStep })   → { ok, worst, at, reach }: the largest fall of `occ` over one metre, as a share of its peak (a ring is a
//                                       sudden drop) and the distance where cover thins below a quarter
import { load } from './data.js';

export const GC = await load(new URL('../data/groundcover.json', import.meta.url));
export const GC_ATLAS = await load(new URL('../data/groundcover-atlas.json', import.meta.url));
export const SPECIES = Object.keys(GC.species);
export const LAYERS = ['near', 'mid', 'far'];
const REACH = { near: 0, mid: 1, far: 2 };
export const TABLE_BINS = 64;

/** Which plants grow in a biome (unknown or null → the default mix). */
export function coverOf(id) {
  const B = (id && GC.biomes[id]) || {};
  return { mix: GC.mixes[B.mix] || GC.mixes.default, tone: B.tone || [1, 1, 1], dens: B.dens ?? 1 };
}

/** The three layers for a quality; foliage > 1 packs slots closer and grows a little further. */
export function coverTiers(quality = 'medium', foliage = 1) {
  const T = GC.tiers[quality] || GC.tiers.medium, f = Math.max(0.3, Math.min(2, foliage));
  return T.map(L => ({ ...L, spacing: L.spacing / Math.sqrt(f), radius: L.radius * (f > 1 ? 1 + (f - 1) * 0.25 : 1) }));
}

/** 64 bins of species indices for one layer of a mix (a layer only draws the species that reach that far). */
export function speciesTable(mix, layer) {
  const ids = SPECIES.map((id, i) => [i, (REACH[GC.species[id].reach] >= layer ? mix[id] || 0 : 0)]).filter(([, w]) => w > 0);
  const out = new Uint8Array(TABLE_BINS).fill(255);   // 255 = nothing grows in this slot
  const tot = ids.reduce((a, [, w]) => a + w, 0);
  if (!tot) return out;
  let acc = 0, k = 0;
  for (const [i, w] of ids) { acc += w / tot; while (k < TABLE_BINS && (k + 0.5) / TABLE_BINS <= acc + 1e-9) out[k++] = i; }
  while (k < TABLE_BINS) out[k++] = ids[ids.length - 1][0];
  return out;
}

/** How much of a layer's slots are filled: the far layers carry fewer but bigger plants (shares of the mix that reach). */
export function layerShare(mix, layer) {
  let all = 0, reach = 0;
  for (const id of SPECIES) { const w = mix[id] || 0; all += w; if (REACH[GC.species[id].reach] >= layer) reach += w; }
  return all ? reach / all : 0;
}

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/** The average colour of a mix (sRGB 0..1), weighted by how much ground each plant covers. */
export function coverColor(mix, tone = [1, 1, 1]) {
  const c = [0, 0, 0]; let tot = 0;
  for (const id of SPECIES) {
    const w = mix[id] || 0; if (!w) continue;
    const S = GC.species[id], A = GC_ATLAS.species?.[id];
    const col = hex(A?.color || S.ground).map((v, k) => v * (S.tint?.[k] ?? 1)), h = (S.height[0] + S.height[1]) / 2, ww = w * h * (A?.aspect || 1) * (A?.cover || 0.5);
    for (let k = 0; k < 3; k++) c[k] += col[k] * ww; tot += ww;
  }
  return tot ? c.map((v, k) => Math.min(1, v / tot * tone[k])) : [0.4, 0.55, 0.25];
}

/** The shrink at distance d for a layer (1 inside, eased to 0 over the outer `fade` share) — the shader's own curve. */
export function layerShrink(L, d) {
  const a = L.radius * (1 - L.fade), t = Math.min(1, Math.max(0, (d - a) / (L.radius - a)));
  return 1 - t * t * (3 - 2 * t);
}
/** How much bigger a clump gets toward the edge of its layer (the far plants are bigger, so the view stays covered). */
export function layerGrow(L, d) { return 1 + L.grow * Math.min(1, Math.max(0, d / L.radius)); }

/**
 * The coverage model: card area per m² of ground at each distance, and what share of the view's ground it hides.
 * The ring check reads it; the shader uses the same layers, shrink and growth.
 */
export function coverageProfile({ quality = 'medium', foliage = 1, mix = GC.mixes.meadow, density = 1, camHeight = 3, step = 1, from = 2, to = null } = {}) {
  const L = coverTiers(quality, foliage), end = to ?? L[2].radius + 10, out = [];
  // the average card area (h × w × filled share of the card) of each layer's plants, at scale 1
  const area = L.map((_, k) => {
    let a = 0, tot = 0;
    for (const id of SPECIES) {
      const S = GC.species[id], w = REACH[S.reach] >= k ? mix[id] || 0 : 0; if (!w) continue;
      const A = GC_ATLAS.species?.[id] || {}, h = (S.height[0] + S.height[1]) / 2;
      a += w * h * h * (A.aspect || 0.9) * (A.cover || 0.45); tot += w;
    }
    return tot ? a / tot : 0;
  });
  for (let d = from; d <= end + 1e-9; d += step) {
    let n = 0;
    L.forEach((Lk, k) => {
      const s = layerShrink(Lk, d), g = layerGrow(Lk, d);
      // a plant's area scales with the square of its size; slots per m² = 1 / spacing²; filled share = density × layerShare
      n += (density * layerShare(mix, k) / (Lk.spacing * Lk.spacing)) * area[k] * (s * g) * (s * g);
    });
    out.push({ d, n, occ: 1 - Math.exp(-n * d / camHeight) });
  }
  return out;
}

/** A ring is a sudden drop: the largest fall of the hidden share over one metre, and where cover thins out. */
export function ringCheck(profile, { maxStep = 0.045 } = {}) {
  let worst = 0, at = null;
  const top = Math.max(1e-6, ...profile.map(p => p.occ));
  for (let i = 1; i < profile.length; i++) {
    const dd = profile[i].d - profile[i - 1].d, ch = (profile[i - 1].occ - profile[i].occ) / dd / top;   // only a DROP is a ring (share of the peak per metre)
    if (ch > worst) { worst = ch; at = profile[i].d; }
  }
  const peak = Math.max(...profile.map(p => p.occ));
  const thin = profile.find(p => p.d > 3 && p.occ < peak * 0.25);
  return { ok: worst <= maxStep, worst: Math.round(worst * 1000) / 1000, at, reach: thin ? thin.d : profile[profile.length - 1].d, peak: Math.round(peak * 1000) / 1000 };
}

/** The OLD grass (one layer, one radius) through the same model — for before / after numbers. */
export function oldGrassProfile({ radius = 27, spacing = 0.8, height = 0.45, inner = 0.55, camHeight = 3, step = 1, from = 2, to = 60 } = {}) {
  const out = [];
  for (let d = from; d <= to; d += step) {
    const a = radius * inner, t = Math.min(1, Math.max(0, (d - a) / (radius - a))), s = 1 - t * t * (3 - 2 * t);
    const n = (1 / (spacing * spacing)) * height * height * 0.6 * 0.45 * s * s;
    out.push({ d, n, occ: 1 - Math.exp(-n * d / camHeight) });
  }
  return out;
}

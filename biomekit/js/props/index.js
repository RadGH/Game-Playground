// Biome Kit — every prop kind behind one call. Builds the model of a kind's look at its reference size (data/props.json
// `ref`) and detail level, and measures a built model (height and colliders at body height) for tools/measure.mjs and
// the tests. needs three.js (works in node with the playground's three loader).
//
//   propGeometry(kind, { look = 0, lod = 0 }) → { geometry, kind, look, lod, ref, material, emissive }
//   measureModel(geometry | [geometries], ref) → { h, cols: [[x, z, r]] }   (divided by ref; several = one look at every level)
//   lookSeed(kind, look)                      the seed a look is built from (same look = same model at every level)
import { MeshBuilder, buildRock, buildProp, buildGroundDetail, makeRng } from './hd.js';
import { ROCKS } from './rocks.js';
import { CHUNKY } from './chunky.js';
import { PLANTS } from './plants.js';
import { REMAINS } from './remains.js';
import { RIVER } from './river.js';
import { PROPS } from '../data.js';

export const BUILDERS = { ...ROCKS, ...CHUNKY, ...PLANTS, ...REMAINS, ...RIVER };
export const lookSeed = (kind, look) => `biomekit:${kind}#${look}`;
const cache = new Map();

/** The model of one look of a kind (cached: the same look at the same level is one geometry, shared by every copy). */
export function propGeometry(kind, { look = 0, lod = 0, fresh = false } = {}) {
  const P = PROPS.kinds[kind];
  if (!P) throw new Error(`biomekit: no prop "${kind}" (propKinds() lists them)`);
  const key = `${kind}|${look}|${lod}`;
  if (!fresh && cache.has(key)) return cache.get(key);
  const rng = makeRng(lookSeed(kind, look));
  let geometry, emissive = false;
  if (P.from === 'hd-rock') { const r = buildRock(kind, { rng, lod, size: P.ref }); geometry = r.geometry; emissive = !!geometry.userData.emissiveMask; }
  else if (P.from === 'hd-prop') { geometry = buildProp(kind, { rng, lod }).geometry; emissive = !!geometry.userData.emissiveMask; }
  else if (P.from === 'hd-ground') { geometry = buildGroundDetail(kind, { rng, lod }).geometry; emissive = !!geometry.userData.emissiveMask; }
  else {
    const fn = BUILDERS[P.builder || kind];
    if (!fn) throw new Error(`biomekit: prop "${kind}" has no builder`);
    const m = new MeshBuilder();
    const info = fn(m, rng, lod, P.ref, P.opts || {}) || {};
    geometry = m.build({ smooth: !!P.smooth }); emissive = !!info.emissive;
  }
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.kind = kind;
  const out = { geometry, kind, look, lod, ref: P.ref, material: P.material, emissive };
  if (!fresh) cache.set(key, out);
  return out;
}

/** Forget the cached models (and free them). */
export function clearPropCache() { for (const v of cache.values()) v.geometry.dispose(); cache.clear(); }

/** The height a walker meets a thing at: everything below min(1.6 m, 60% of its height) is what you bump into. */
export const bodyHeight = (h) => Math.min(1.6, h * 0.6);

/**
 * Height and colliders of a built model (in its own metres, then divided by `ref`). Colliders are circles that hug the
 * parts below body height: one circle for a round thing; a chain of circles along a long thing (a wall, a fallen
 * column, a log) — and only where there is something, so an arch keeps its way through.
 */
export function measureModel(geometry, ref = 1) {
  // one model, or the same look at every level (the colliders then hold what every level draws: lessons rule 22b)
  const arrays = (Array.isArray(geometry) ? geometry : [geometry]).map(g => g.getAttribute('position').array);
  let h = 0; for (let i = 1; i < arrays[0].length; i += 3) h = Math.max(h, arrays[0][i]);
  const by = bodyHeight(h), pts = [];
  // every face below body height, sampled across its area (big flat faces have no corners in their middle)
  let ext0 = 0; for (const p of arrays) for (let i = 0; i < p.length; i += 3) if (p[i + 1] <= by) ext0 = Math.max(ext0, Math.abs(p[i]), Math.abs(p[i + 2]));
  const step = Math.max(0.04, ext0 / 40);
  for (const p of arrays) for (let t = 0; t < p.length; t += 9) {
    if (Math.min(p[t + 1], p[t + 4], p[t + 7]) > by) continue;
    const e = Math.max(Math.hypot(p[t] - p[t + 3], p[t + 2] - p[t + 5]), Math.hypot(p[t] - p[t + 6], p[t + 2] - p[t + 8]), Math.hypot(p[t + 3] - p[t + 6], p[t + 5] - p[t + 8]));
    const n = Math.min(24, Math.ceil(e / step));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const a = i / n || 0, b = j / n || 0, c = 1 - a - b;
      const y = p[t + 1] * c + p[t + 4] * a + p[t + 7] * b;
      if (y <= by) pts.push([p[t] * c + p[t + 3] * a + p[t + 6] * b, p[t + 2] * c + p[t + 5] * a + p[t + 8] * b]);
    }
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  if (!pts.length) return { h: r3(h / ref), cols: [] };
  const circle = (cx, cz, list) => { let r = 0; for (const [x, z] of list) r = Math.max(r, Math.hypot(x - cx, z - cz)); return [r3(cx / ref), r3(cz / ref), r3(r / ref)]; };
  // 1. separate pieces first (an arch's two legs, a block of rubble beside a wall): touching grid cells = one piece
  let ext = 0; for (const [x, z] of pts) ext = Math.max(ext, Math.abs(x), Math.abs(z));
  const g = Math.max(0.12, ext / 16), cells = new Map(), key = (i, j) => i + ',' + j;
  for (const p of pts) { const k = key(Math.floor(p[0] / g), Math.floor(p[1] / g)); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
  const seen = new Set(), pieces = [];
  for (const k0 of cells.keys()) {
    if (seen.has(k0)) continue;
    const stack = [k0], piece = []; seen.add(k0);
    while (stack.length) {
      const k = stack.pop(); piece.push(...cells.get(k));
      const [i, j] = k.split(',').map(Number);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const n = key(i + di, j + dj); if (cells.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); } }
    }
    pieces.push(piece);
  }
  // 2. each piece: one circle if roundish, else a chain of circles along its long axis, each hugging its own points
  const cols = [];
  for (const P of pieces) {
    let mx = 0, mz = 0; for (const [x, z] of P) { mx += x; mz += z; } mx /= P.length; mz /= P.length;
    let sxx = 0, szz = 0, sxz = 0; for (const [x, z] of P) { sxx += (x - mx) ** 2; szz += (z - mz) ** 2; sxz += (x - mx) * (z - mz); }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of P) { const a = (x - mx) * ux + (z - mz) * uz, b = (x - mx) * vx + (z - mz) * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const half = (b1 - b0) / 2, bm = (b0 + b1) / 2, L = a1 - a0;
    if (L <= half * 3.2) { const ca = (a0 + a1) / 2; cols.push(circle(mx + ux * ca + vx * bm, mz + uz * ca + vz * bm, P)); continue; }
    const n = Math.max(2, Math.min(12, Math.ceil(L / Math.max(half, 1e-3)))), step = L / n;
    for (let i = 0; i < n; i++) {
      const s0 = a0 + i * step, s1 = s0 + step, mine = P.filter(([x, z]) => { const a = (x - mx) * ux + (z - mz) * uz; return a >= s0 - 1e-6 && a <= s1 + 1e-6; });
      if (!mine.length) continue;
      let cb = 0, cu = 0; for (const [x, z] of mine) { cb += (x - mx) * vx + (z - mz) * vz; cu += (x - mx) * ux + (z - mz) * uz; } cb /= mine.length; cu /= mine.length;
      const ca = (cu + (s0 + s1) / 2) / 2;
      cols.push(circle(mx + ux * ca + vx * cb, mz + uz * ca + vz * cb, mine));
    }
  }
  return { h: r3(h / ref), cols };
}

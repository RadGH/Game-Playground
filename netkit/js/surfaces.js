// Net Kit — era road surfaces (2026-12-01, for Larkfield: "somewhat modern but before cell phones" — owner ruling 1).
// Pure, no three.js: what each road is paved with, the painted picture of that paving (made in code, so a road is never
// drawn untextured — lessons rule 77), and the ribbon a game draws it as (positions + texture coordinates in metres,
// the centre line's dashes, the grass strip of a farm track). A game's renderer turns the arrays into a mesh; a server
// or a 2D map reads the same numbers.
//
//   import { SURFACES, surfaceFor, paintSurface, roadRibbon, centreDashes } from '<path>/netkit/js/surfaces.js';
//   surfaceFor('road', { inTown: true })      → 'tarmac'    (highway → tarmac + centre line; road → tarmac in town,
//                                                            gravel outside; track → dirt with a grass strip; path → footpath)
//   SURFACES.tarmac                            → { label, base, speckle, line, strip, edge, metres, kind }
//   paintSurface('tarmac', 64)                 → { size, data: Uint8Array RGBA }  one repeat of the picture (seamless)
//   roadRibbon(pts, width, { heightAt, lift }) → { pos: Float32Array, uv: Float32Array, index: Uint32Array, length }
//                                                 u across (0..1 of the width), v along in metres / SURFACES[s].metres
//   centreDashes(pts, SURFACES.tarmac.line)    → [{ a:[x,z], b:[x,z] }]  the painted dashes (a game lays a decal strip)
//
// The kit's own planned roads carry the surface too: planNetwork's roads get `surface` from surfaceFor (their tier, and
// whether they are inside a town's radius).

/** Era surfaces. Colours are sRGB hex; `kind` is the material tag a pixel-art pass reads (lessons: one ink per kind). */
export const SURFACES = {
  tarmac: {
    label: 'Tarmac', kind: 'ground', metres: 4,
    base: '#4a4c50', speckle: ['#3c3e42', '#5c5e62', '#6a6a6c'], patch: '#404246', crack: '#2e3034',
    line: { colour: '#e8dcb0', width: 0.14, dash: 3, gap: 4.5 }, edge: { colour: '#7a7464', width: 0.25 },
  },
  gravel: {
    label: 'Gravel', kind: 'ground', metres: 3,
    base: '#a89a84', speckle: ['#8c806c', '#c0b49e', '#9a8e78', '#b4a890'], rut: '#94886f',
    edge: { colour: '#7f8a5a', width: 0.35 },
  },
  dirt: {
    label: 'Dirt track', kind: 'ground', metres: 3,
    base: '#8a6e4e', speckle: ['#7a6044', '#9a7c5a', '#6e5640'], rut: '#76603f',
    strip: { colour: '#6f8a44', width: 0.7, tuft: '#5d7a38' }, edge: { colour: '#6f8a44', width: 0.4 },
  },
  footpath: {
    label: 'Footpath', kind: 'ground', metres: 2,
    base: '#9c8466', speckle: ['#8a7458', '#ae9878', '#7e6a50'], edge: { colour: '#71894a', width: 0.3 },
  },
  cobbles: {
    label: 'Cobbles', kind: 'ground', metres: 2,
    base: '#9a948a', speckle: ['#b0a99c', '#868076', '#a49e92'], joint: '#6a645c', stone: 0.32,
  },
};

/** Which surface a road of this tier gets (owner ruling 1 era: tarmac roads, gravel lanes, dirt farm tracks, footpaths). */
export function surfaceFor(tier, { inTown = false, era = 'modern' } = {}) {
  if (era === 'medieval') return tier === 'path' ? 'footpath' : tier === 'track' ? 'dirt' : 'cobbles';
  if (tier === 'highway') return 'tarmac';
  if (tier === 'road') return inTown ? 'tarmac' : 'gravel';
  if (tier === 'track') return 'dirt';
  return 'footpath';
}

// a small seeded hash (no Math.random: same input → the same picture)
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** Value noise that wraps every `size` pixels (the picture repeats without a seam). */
function wrapNoise(x, y, cell, size, s) {
  const n = size / cell, gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const v = (i, k) => hash(((i % n) + n) % n, ((k % n) + n) % n, s);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
}

/**
 * One seamless repeat of a surface's picture: size × size RGBA (rows top to bottom). u runs ACROSS the road (0 = left
 * edge, size = right edge), v along it; one repeat covers SURFACES[id].metres along. Tarmac: speckled aggregate, darker
 * patches, a few hairline cracks; gravel: stones of four tones, two worn wheel ruts; dirt: ruts + the grass strip in the
 * middle; footpath: packed earth; cobbles: rounded setts with dark joints. Edges blend into a grass verge colour.
 */
export function paintSurface(id, size = 64, seed = 1) {
  const S = SURFACES[id];
  if (!S) throw new Error(`netkit: no surface "${id}"`);
  const data = new Uint8Array(size * size * 4), base = hex(S.base), sp = (S.speckle || []).map(hex);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size;                                  // across 0..1
    let c = base.slice();
    const big = wrapNoise(x, y, size / 4, size, seed), fine = hash(x, y, seed + 7);
    const shade = 0.9 + 0.2 * big;
    c = c.map(v => v * shade);
    if (sp.length && fine < 0.34) { const q = sp[Math.floor(hash(x, y, seed + 11) * sp.length)]; c = q.map((v, i) => v * 0.7 + c[i] * 0.3); }
    if (id === 'tarmac') {
      if (big > 0.72) c = hex(S.patch).map((v, i) => v * 0.6 + c[i] * 0.4);
      if (Math.abs(wrapNoise(x, y, size / 8, size, seed + 3) - 0.5) < 0.012) c = hex(S.crack);
    }
    if (S.rut) for (const r of [0.28, 0.72]) { const d = Math.abs(u - r); if (d < 0.07) c = hex(S.rut).map((v, i) => v * (1 - d / 0.07) * 0.7 + c[i] * (1 - (1 - d / 0.07) * 0.7)); }
    if (S.strip) { const half = S.strip.width / 2 / 3.5; if (Math.abs(u - 0.5) < half * (0.8 + 0.4 * big)) c = hex(fine < 0.3 ? S.strip.tuft : S.strip.colour).map(v => v * (0.9 + 0.2 * big)); }
    if (id === 'cobbles') {
      const n = Math.max(2, Math.round(S.metres / S.stone)), cu = (x / size * n) % 1, cv = ((y / size * n) + (Math.floor(x / size * n) % 2) * 0.5) % 1;
      const r = Math.hypot(cu - 0.5, cv - 0.5);
      if (r > 0.42) c = hex(S.joint); else c = c.map(v => v * (1.08 - r * 0.4));
    }
    if (S.edge) { const w = S.edge.width / 4; const d = Math.min(u, 1 - u); if (d < w) { const k = 1 - d / w; c = hex(S.edge.colour).map((v, i) => v * k * 0.8 + c[i] * (1 - k * 0.8)); } }
    const o = (y * size + x) * 4;
    data[o] = Math.max(0, Math.min(255, Math.round(c[0]))); data[o + 1] = Math.max(0, Math.min(255, Math.round(c[1]))); data[o + 2] = Math.max(0, Math.min(255, Math.round(c[2]))); data[o + 3] = 255;
  }
  return { size, data };
}

/**
 * A road ribbon: two vertices across every point (left, right), heights from heightAt (+ lift), texture coordinates
 * u = 0 left / 1 right, v = metres along / repeat. Points closer than 0.5 m are merged. Indexed triangles, upward faces.
 */
export function roadRibbon(pts, width, { heightAt = () => 0, lift = 0.04, metres = 4, ys = null } = {}) {
  const P = [];
  pts.forEach((p, i) => { const l = P[P.length - 1]; if (!l || Math.hypot(p[0] - l.p[0], p[1] - l.p[1]) >= 0.5 || i === pts.length - 1) P.push({ p, i }); });
  const n = P.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), index = new Uint32Array(Math.max(0, n - 1) * 6);
  let along = 0;
  for (let k = 0; k < n; k++) {
    const a = P[Math.max(0, k - 1)].p, b = P[Math.min(n - 1, k + 1)].p, tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
    const px = tz / tl, pz = -tx / tl, [x, z] = P[k].p;          // (px, pz) = the left side when facing along the road
    if (k) along += Math.hypot(x - P[k - 1].p[0], z - P[k - 1].p[1]);
    const y = (ys ? ys[P[k].i] : heightAt(x, z)) + lift;
    for (const [s, side] of [[1, 0], [-1, 1]]) {
      const lx = x + px * width / 2 * s, lz = z + pz * width / 2 * s;
      pos.set([lx, ys ? y : heightAt(lx, lz) + lift, lz], (k * 2 + side) * 3);
      uv.set([side, along / metres], (k * 2 + side) * 2);
    }
  }
  for (let k = 0; k < n - 1; k++) { const a = k * 2, b = a + 2; index.set([a, b, a + 1, a + 1, b, b + 1], k * 6); }
  // faces up: flip the winding when the first triangle points down
  if (n > 1) {
    const v = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], A = v(index[0]), B = v(index[1]), C = v(index[2]);
    const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    if (ny < 0) for (let t = 0; t < index.length; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; }
  }
  return { pos, uv, index, length: along };
}

/** The painted centre line's dashes along a polyline: [{ a, b }] (dash metres on, gap metres off, continuous through bends). */
export function centreDashes(pts, line = SURFACES.tarmac.line) {
  const out = [], period = line.dash + line.gap;
  let s = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const at = t => [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L];
    let t = 0;
    while (t < L) {
      const ph = (s + t) % period;
      if (ph < line.dash) { const e = Math.min(L, t + line.dash - ph); if (e - t > 0.05) out.push({ a: at(t), b: at(e) }); t = e; }
      else t = Math.min(L, t + period - ph);
    }
    s += L;
  }
  return out;
}

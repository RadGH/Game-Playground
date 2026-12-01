// Splat Town — the sampler (no DOM, no three.js; node-tested in tests/splats.test.mjs).
//
// Pixel Splats (avatar-3d/pixelsplat) turned a model's surface into square splats that each carry material data —
// colour, surface direction, how metal, how rough — so the light is worked out live and every splat lands on one cell
// of a fixed pixel grid. That demo sampled ONE model at random. A whole town needs two more things:
//
//   1. Even cover with few splats. Random points need ~4× the cells to close every hole; here each triangle gets its
//      share by area (a running remainder, so small triangles still get theirs) and its points are spread by a
//      low-discrepancy pattern (R2) instead of at random — about 2.2 splats per pixel cell close the surface.
//   2. Fewer splats where nobody looks. The camera never turns (an isometric town, like the 2000 classic it borrows
//      from), so a splat whose face looks away from it can never be seen: `keep` drops it at sampling time.
//
//   const buf = new SplatBuf({ skin: false });
//   sampleTriangles(tri, density, buf, { seed, keep, colour })   // one call per mesh; tri = { pos, nrm, index?, uv? }
//   buf.count; buf.arrays()  → { position, normal (Int8), albedo (Uint8 sRGB), material (Uint8 metal, rough, wind) [, skinIndex, skinWeight] }
//
// colour(t, a, b, c) → [r, g, b, alpha?, metal?, rough?, wind?] for barycentric (a, b, c) on triangle t, sRGB 0..1;
// alpha < 0.5 throws the splat away (hair strand edges, see-through cards).

export function rngOf(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Growable splat storage. Positions in float, the rest in bytes (a town holds millions of splats). */
export class SplatBuf {
  constructor({ skin = false, capacity = 4096 } = {}) {
    this.skin = skin; this.count = 0; this.cap = 0; this.grow(capacity);
  }
  grow(min) {
    const cap = Math.max(min, this.cap * 2), n = this.count;
    const cp = (Old, old, size) => { const a = new Old(cap * size); if (old) a.set(old.subarray(0, n * size)); return a; };
    this.position = cp(Float32Array, this.position, 3);
    this.normal = cp(Int8Array, this.normal, 3);
    this.albedo = cp(Uint8Array, this.albedo, 3);
    this.material = cp(Uint8Array, this.material, 3);
    if (this.skin) { this.skinIndex = cp(Uint16Array, this.skinIndex, 4); this.skinWeight = cp(Uint8Array, this.skinWeight, 4); }
    this.cap = cap;
  }
  /** one splat: position, unit normal, sRGB colour 0..1, metal, rough, wind (0 = still … 1 = a leaf tip) */
  push(x, y, z, nx, ny, nz, r, g, b, metal = 0, rough = 0.85, wind = 0) {
    if (this.count >= this.cap) this.grow(this.count + 1);
    const i = this.count++;
    this.position[i * 3] = x; this.position[i * 3 + 1] = y; this.position[i * 3 + 2] = z;
    this.normal[i * 3] = q8(nx); this.normal[i * 3 + 1] = q8(ny); this.normal[i * 3 + 2] = q8(nz);
    this.albedo[i * 3] = b8(r); this.albedo[i * 3 + 1] = b8(g); this.albedo[i * 3 + 2] = b8(b);
    this.material[i * 3] = b8(metal); this.material[i * 3 + 1] = b8(rough); this.material[i * 3 + 2] = b8(wind);
    return i;
  }
  setSkin(i, idx, w) {
    for (let k = 0; k < 4; k++) { this.skinIndex[i * 4 + k] = idx[k] || 0; this.skinWeight[i * 4 + k] = Math.round((w[k] || 0) * 255); }
  }
  arrays() {
    const n = this.count, o = {
      count: n, position: this.position.slice(0, n * 3), normal: this.normal.slice(0, n * 3),
      albedo: this.albedo.slice(0, n * 3), material: this.material.slice(0, n * 3),
    };
    if (this.skin) { o.skinIndex = this.skinIndex.slice(0, n * 4); o.skinWeight = this.skinWeight.slice(0, n * 4); }
    return o;
  }
}
const q8 = v => Math.max(-127, Math.min(127, Math.round(v * 127)));
const b8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));

// R2 low-discrepancy sequence (Roberts 2018): the most even 2D spread for a running count
const G2 = 1.32471795724474602596, A1 = 1 / G2, A2 = 1 / (G2 * G2);

/**
 * Splats over triangles, `density` per square metre, evenly spread.
 * tri: { pos: Float32Array (xyz per vertex), nrm: Float32Array, index?: Uint16/32Array (none = every 3 vertices) }
 * opts: seed, keep(nx, ny, nz) → false drops a splat (faces away from the fixed camera), colour(t, a, b, c) (above),
 *       matrix: optional 4×4 column-major (three.js .elements) applied to positions + normals before keep / storing,
 *       onSplat(i, t, a, b, c): after a splat is stored (skin weights)
 * returns how many splats were added.
 */
export function sampleTriangles(tri, density, buf, opts = {}) {
  const P = tri.pos, N = tri.nrm, I = tri.index || null;
  const tris = I ? I.length / 3 : P.length / 9;
  const rng = rngOf(opts.seed ?? 7), M = opts.matrix || null, keep = opts.keep || null, colour = opts.colour || null;
  let carry = rng(), added = 0;
  const v = [0, 0, 0], n = [0, 0, 0];
  for (let t = 0; t < tris; t++) {
    const i0 = I ? I[t * 3] : t * 3, i1 = I ? I[t * 3 + 1] : t * 3 + 1, i2 = I ? I[t * 3 + 2] : t * 3 + 2;
    const ax = P[i0 * 3], ay = P[i0 * 3 + 1], az = P[i0 * 3 + 2];
    const ex = P[i1 * 3] - ax, ey = P[i1 * 3 + 1] - ay, ez = P[i1 * 3 + 2] - az;
    const fx = P[i2 * 3] - ax, fy = P[i2 * 3 + 1] - ay, fz = P[i2 * 3 + 2] - az;
    const cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx;
    let area = Math.hypot(cx, cy, cz) / 2;
    if (M) area *= scaleOf(M) ** 2;
    carry += area * density;
    const k = Math.floor(carry); carry -= k;
    if (!k) continue;
    const o1 = rng(), o2 = rng();
    for (let j = 0; j < k; j++) {
      let a = (o1 + A1 * (j + 1)) % 1, b = (o2 + A2 * (j + 1)) % 1;
      if (a + b > 1) { a = 1 - a; b = 1 - b; }
      const c = 1 - a - b;
      for (let q = 0; q < 3; q++) {
        v[q] = P[i0 * 3 + q] * c + P[i1 * 3 + q] * a + P[i2 * 3 + q] * b;
        n[q] = N[i0 * 3 + q] * c + N[i1 * 3 + q] * a + N[i2 * 3 + q] * b;
      }
      if (M) { apply(M, v); applyDir(M, n); }
      const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
      if (keep && !keep(n[0], n[1], n[2], v)) continue;
      const col = colour ? colour(t, a, b, c, i0, i1, i2) : null;
      if (col && col.length > 3 && col[3] < 0.5) continue;
      const i = buf.push(v[0], v[1], v[2], n[0], n[1], n[2], col ? col[0] : 0.7, col ? col[1] : 0.7, col ? col[2] : 0.7, col?.[4] ?? 0, col?.[5] ?? 0.85, col?.[6] ?? 0);
      opts.onSplat?.(i, t, a, b, c, i0, i1, i2);
      added++;
    }
  }
  return added;
}
function apply(m, v) {
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}
function applyDir(m, v) {   // uniform scale + rotation only (what every model here uses): the normal turns like a direction
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0] * x + m[4] * y + m[8] * z; v[1] = m[1] * x + m[5] * y + m[9] * z; v[2] = m[2] * x + m[6] * y + m[10] * z;
}
const scaleOf = m => Math.hypot(m[0], m[1], m[2]);

/** Splats over a lumpy ball (a tree's leaf clump): `density` per m² of its outside, dropped where `inside(x,y,z)` (another clump hides it). */
export function sampleBall(cx, cy, cz, r, density, buf, opts = {}) {
  const area = 4 * Math.PI * r * r, n = Math.max(8, Math.round(area * density));
  const rng = rngOf(opts.seed ?? 11), keep = opts.keep || null;
  const ga = Math.PI * (3 - Math.sqrt(5)), turn = rng() * Math.PI * 2;
  let added = 0;
  for (let i = 0; i < n; i++) {
    // a Fibonacci sphere: every point the same share of the surface
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), th = i * ga + turn;
    const dx = Math.cos(th) * rr, dz = Math.sin(th) * rr, dy = y;
    const bump = opts.bump ? opts.bump(dx, dy, dz) : 1;
    const R = r * bump;
    const x = cx + dx * R, yy = cy + dy * R * (opts.squash ?? 1), z = cz + dz * R;
    // the face points out of the ball, leaning toward the whole crown's outside (a soft, rounded canopy)
    let nx = dx, ny = dy, nz = dz;
    if (opts.lean) { const L = opts.lean(x, yy, z); nx = nx * 0.65 + L[0] * 0.35; ny = ny * 0.65 + L[1] * 0.35; nz = nz * 0.65 + L[2] * 0.35; }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (keep && !keep(nx, ny, nz)) continue;
    if (opts.inside && opts.inside(x, yy, z)) continue;
    const c = opts.colour ? opts.colour(x, yy, z, dx, dy, dz, rng) : [0.3, 0.5, 0.2];
    buf.push(x, yy, z, nx, ny, nz, c[0], c[1], c[2], 0, c[3] ?? 0.9, c[4] ?? 0.8);
    added++;
  }
  return added;
}

/** Steel and gold shine, cloth and leather do not — the Pixel Splats guess (avatar-3d/pixelsplat/js/sample.js), the same rule. */
export function materialFromColour(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0, lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let h = 0;
  if (mx > mn) { h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h *= 60; if (h < 0) h += 360; }
  if (h >= 30 && h <= 58 && sat > 0.35 && lum > 0.3) return [1, 0.3];
  if (sat < 0.17 && lum > 0.42) return [0.92, 0.22 + (1 - lum) * 0.25];
  if (sat < 0.17 && lum > 0.18) return [0.6, 0.45];
  return [0, 0.78];
}

/** Read one texel of picture data { width, height, data } at uv (glTF / flipY=false: v = 0 is the top row), wrapping. */
export function texel(px, u, v) {
  const x = Math.min(px.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * px.width)));
  const y = Math.min(px.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * px.height)));
  const d = (y * px.width + x) * 4;
  return [px.data[d] / 255, px.data[d + 1] / 255, px.data[d + 2] / 255, px.data[d + 3] / 255];
}

/** Splats a pixel cell of `cell` metres needs per square metre: ~2.2 per cell close a surface with the even spread. */
export const densityFor = (cell, k = 2.2) => k / (cell * cell);

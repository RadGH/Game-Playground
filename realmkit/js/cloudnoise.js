// Realm Kit — the clouds' 3D noise pictures (2026-12-12, js/clouds3d.js): tiling, procedural, pure (Node tests + the
// worker js/cloudnoise-worker.js that makes them off the page's thread, ~0.4 s on a desktop).
/** Tiling 3D noise, pure (Node tests): { base: Uint8Array n³ × 2 (Perlin-Worley lumps, Worley fbm), detail: Uint8Array m³ (Worley fbm) }. */
export function cloudNoise3D(n = 64, m = 32, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // Worley: one feature point per cell of a c³ grid that wraps; 1 − the distance to the nearest (in cells)
  const worleyGrid = c => { const p = new Float32Array(c * c * c * 3); for (let k = 0; k < p.length; k++) p[k] = rnd(); return p; };
  const wraps = {};
  const wrapOf = c => (wraps[c] ||= Int32Array.from({ length: c + 2 }, (_, i) => ((i - 1) % c + c) % c));
  const worley = (x, y, z, c, P) => {
    const fx = x * c, fy = y * c, fz = z * c, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), wr = wrapOf(c), cc = c * c;
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) {
      const kz = wr[iz + dz + 1] * cc, ez0 = iz + dz - fz;
      for (let dy = -1; dy <= 1; dy++) {
        const ky = kz + wr[iy + dy + 1] * c, ey0 = iy + dy - fy;
        for (let dx = -1; dx <= 1; dx++) {
          const k = (ky + wr[ix + dx + 1]) * 3;
          const ex = ix + dx - fx + P[k], ey = ey0 + P[k + 1], ez = ez0 + P[k + 2], d = ex * ex + ey * ey + ez * ez;
          if (d < best) best = d;
        }
      }
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
  // Perlin (gradient) noise that wraps every c cells
  const grads = c => { const g = new Float32Array(c * c * c * 3); for (let k = 0; k < c * c * c; k++) { const a = rnd() * Math.PI * 2, z = rnd() * 2 - 1, r = Math.sqrt(1 - z * z); g[k * 3] = r * Math.cos(a); g[k * 3 + 1] = r * Math.sin(a); g[k * 3 + 2] = z; } return g; };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x, y, z, c, G) => {
    const fx = x * c, fy = y * c, fz = z * c, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), rx = fx - ix, ry = fy - iy, rz = fz - iz;
    const wr = wrapOf(c);
    const dot = (a, b, cc, ox, oy, oz) => { const k = (wr[iz + cc + 1] * c * c + wr[iy + b + 1] * c + wr[ix + a + 1]) * 3; return G[k] * (rx - ox) + G[k + 1] * (ry - oy) + G[k + 2] * (rz - oz); };
    const u = fade(rx), v = fade(ry), w = fade(rz);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(dot(0, 0, 0, 0, 0, 0), dot(1, 0, 0, 1, 0, 0), u), l(dot(0, 1, 0, 0, 1, 0), dot(1, 1, 0, 1, 1, 0), u), v),
      l(l(dot(0, 0, 1, 0, 0, 1), dot(1, 0, 1, 1, 0, 1), u), l(dot(0, 1, 1, 0, 1, 1), dot(1, 1, 1, 1, 1, 1), u), v), w);
  };
  const W4 = worleyGrid(4), W8 = worleyGrid(8), W16 = worleyGrid(16), W32 = worleyGrid(32), G4 = grads(4), G8 = grads(8), G16 = grads(16);
  const raw = [new Float32Array(n * n * n), new Float32Array(n * n * n)];
  for (let k = 0, z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k++) {
    const u = (x + 0.5) / n, v = (y + 0.5) / n, w = (z + 0.5) / n;
    const pf = (perlin(u, v, w, 4, G4) + perlin(u, v, w, 8, G8) * 0.5 + perlin(u, v, w, 16, G16) * 0.25) / 1.75 * 0.5 + 0.5;    // ~0..1
    const w8 = worley(u, v, w, 8, W8), w16 = worley(u, v, w, 16, W16);
    const wf = worley(u, v, w, 4, W4) * 0.625 + w8 * 0.25 + w16 * 0.125;
    // Perlin-Worley: the Perlin's soft lumps, their dips pushed down where the Worley cells part (billows)
    raw[0][k] = Math.max(0, (pf - (wf - 1)) / (2 - wf) * 1.6 - 0.45);
    raw[1][k] = w8 * 0.625 + w16 * 0.25 + worley(u, v, w, 32, W32) * 0.125;
  }
  const base = new Uint8Array(n * n * n * 2);
  raw.forEach((c, q) => { let lo = 1e9, hi = -1e9; for (const v of c) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let k = 0; k < c.length; k++) base[k * 2 + q] = Math.round((c[k] - lo) / Math.max(1e-6, hi - lo) * 255); });
  const D4 = worleyGrid(4), D8 = worleyGrid(8), D16 = worleyGrid(16);
  const dr = new Float32Array(m * m * m);
  for (let k = 0, z = 0; z < m; z++) for (let y = 0; y < m; y++) for (let x = 0; x < m; x++, k++) {
    const u = (x + 0.5) / m, v = (y + 0.5) / m, w = (z + 0.5) / m;
    dr[k] = worley(u, v, w, 4, D4) * 0.625 + worley(u, v, w, 8, D8) * 0.25 + worley(u, v, w, 16, D16) * 0.125;
  }
  const detail = new Uint8Array(m * m * m);
  { let lo = 1e9, hi = -1e9; for (const v of dr) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let k = 0; k < dr.length; k++) detail[k] = Math.round((dr[k] - lo) / Math.max(1e-6, hi - lo) * 255); }
  return { base, detail, n, m };
}


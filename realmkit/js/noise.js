// Realm Kit — seeded random numbers and 2D noise. Pure, no DOM; the same seed gives the same numbers in Node and in a
// browser. Everything the generator does goes through these, so a realm is the same everywhere.
//
//   rng(seed) → () => 0..1                      a small fast generator (mulberry32)
//   subSeed(seed, 'name') → a new seed            independent streams per job, so adding a job never shifts another
//   makeNoise(seed) → { n2(x, z) -1..1, fbm(x, z, oct, lac, gain), ridged(x, z, oct, lac, gain, sharp), warp(x, z, amp, f) }
//   worley(seed) → { f12(x, z) → [F1, F2, idHash] }   cell noise (Worley) on a unit grid

export function rng(seed) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const subSeed = (seed, name) => (Math.imul((seed >>> 0) ^ hashStr(name), 2654435761) ^ hashStr(name + '#')) >>> 0;

/** Integer hash of a lattice point → 0..1. */
export function hash2(i, j, seed) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = new Float32Array([1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1, 0.7071, 0.7071, -0.7071, 0.7071, 0.7071, -0.7071, -0.7071, -0.7071]);

/** 2D simplex noise and the usual sums of it, from one seed. */
export function makeNoise(seed) {
  const r = rng(seed);
  const p = new Uint8Array(512), pm = new Uint8Array(512);
  const base = new Uint8Array(256); for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = base[i]; base[i] = base[j]; base[j] = t; }
  for (let i = 0; i < 512; i++) { p[i] = base[i & 255]; pm[i] = p[i] % 12; }
  // a random rotation and offset per seed so two noises from different seeds never line up
  const ox = r() * 1000, oz = r() * 1000;

  function n2(xin, zin) {
    xin += ox; zin += oz;
    const s = (xin + zin) * F2;
    const i = Math.floor(xin + s), j = Math.floor(zin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = zin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) { const g = pm[ii + p[jj]] * 2; t0 *= t0; n += t0 * t0 * (GRAD[g] * x0 + GRAD[g + 1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) { const g = pm[ii + i1 + p[jj + j1]] * 2; t1 *= t1; n += t1 * t1 * (GRAD[g] * x1 + GRAD[g + 1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) { const g = pm[ii + 1 + p[jj + 1]] * 2; t2 *= t2; n += t2 * t2 * (GRAD[g] * x2 + GRAD[g + 1] * y2); }
    return 70 * n;
  }
  /** Fractal sum, -1..1 (roughly). */
  function fbm(x, z, oct = 4, lac = 2, gain = 0.5) {
    let a = 1, f = 1, s = 0, w = 0;
    for (let o = 0; o < oct; o++) { s += a * n2(x * f + o * 17.3, z * f - o * 9.1); w += a; a *= gain; f *= lac; }
    return s / w;
  }
  /** Ridged multifractal, 0..1: sharp crests (1) between soft valleys. Each octave is weighted by the one before, so
   *  detail gathers on the ridges and the valleys stay smooth — mountains, not bumps. */
  function ridged(x, z, oct = 5, lac = 2.1, gain = 0.5, sharp = 2) {
    let a = 1, f = 1, s = 0, w = 0, prev = 1;
    for (let o = 0; o < oct; o++) {
      let v = 1 - Math.abs(n2(x * f + o * 31.7, z * f + o * 11.3));
      v = Math.pow(v, sharp);
      s += v * a * prev; w += a;
      prev = Math.min(1, v * 1.6);
      a *= gain; f *= lac;
    }
    return s / w;
  }
  /** Domain warp: [x', z'] pushed about by low noise (organic borders and coasts). */
  function warp(x, z, amp, f) {
    return [x + amp * fbm(x * f, z * f, 3), z + amp * fbm(x * f + 51.7, z * f - 23.9, 3)];
  }
  return { n2, fbm, ridged, warp };
}

/** Worley (cell) noise on a unit grid: distance to the nearest and the second nearest jittered point, and a hash of
 *  the nearest cell (0..1) — mesa tops, karst towers, canyon mazes. */
export function worley(seed) {
  return {
    f12(x, z) {
      const xi = Math.floor(x), zi = Math.floor(z);
      let d1 = 9, d2 = 9, id = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = xi + i, cz = zi + j;
        const px = cx + hash2(cx, cz, seed), pz = cz + hash2(cx, cz, seed + 7);
        const d = Math.hypot(px - x, pz - z);
        if (d < d1) { d2 = d1; d1 = d; id = hash2(cx, cz, seed + 13); } else if (d < d2) d2 = d;
      }
      return [d1, d2, id];
    },
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

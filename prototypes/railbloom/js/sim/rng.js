// Seeded randomness and smooth noise for the sim. Pure: same seed → same numbers on every machine (worker, server, tests).
// No Math.random anywhere in js/sim.

/** mulberry32: a small fast seeded generator → () => [0, 1). */
export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (n) => Math.floor(r() * n);
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.state = () => a;
  r.setState = (s) => { a = s >>> 0; };
  return r;
}

/** Integer hash of up to three ints + a seed → [0, 1). */
export function hash01(x, z, seed = 0, w = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 2246822519) ^ Math.imul(w | 0, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = t => t * t * (3 - 2 * t);

/** Value noise in [0, 1], smooth, at any real x, z. */
export function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = fade(x - xi), fz = fade(z - zi);
  const a = hash01(xi, zi, seed), b = hash01(xi + 1, zi, seed), c = hash01(xi, zi + 1, seed), d = hash01(xi + 1, zi + 1, seed);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}

/** Fractal noise in ~[0, 1]: octaves of value noise, each twice as fine and half as strong. */
export function fbm(x, z, seed, octaves = 5, lac = 2, gain = 0.5) {
  let s = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) { s += valueNoise(x * f, z * f, seed + o * 1013) * amp; norm += amp; amp *= gain; f *= lac; }
  return s / norm;
}

/** Ridged noise in [0, 1]: sharp crests (mountain ranges). */
export function ridged(x, z, seed, octaves = 5) {
  let s = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) { const n = 1 - Math.abs(valueNoise(x * f, z * f, seed + o * 7919) * 2 - 1); s += n * n * amp; norm += amp; amp *= 0.5; f *= 2; }
  return s / norm;
}

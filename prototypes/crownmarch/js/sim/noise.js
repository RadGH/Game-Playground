// Crownmarch — seeded random numbers and smooth noise for the map builder and the sim. Pure (no DOM, no clocks, no
// Math.random): the page, the sim worker, node tests and (R4) the room server all get the same numbers from the same seed.

/** A seeded random number generator (mulberry32): rng() → [0, 1). */
export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  const r = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  /** weighted pick from [[value, weight], …] */
  r.weighted = list => { let s = 0; for (const [, w] of list) s += w; let x = r() * s; for (const [v, w] of list) { x -= w; if (x <= 0) return v; } return list[list.length - 1][0]; };
  return r;
}

/** A hash of two integers and a seed → [0, 1). */
export function hash2(i, j, seed = 0) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
/** Smooth value noise in [-1, 1] at (x, z) for a seed (lattice step 1). */
export function noise2(x, z, seed = 0) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fade(fx), v = fade(fz);
  const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * 2 - 1;
}

/** Layers of noise: [{ scale (m), amp (m) }] summed. */
export function layered(x, z, layers, seed = 0) {
  let s = 0;
  for (let k = 0; k < layers.length; k++) { const L = layers[k]; s += noise2(x / L.scale, z / L.scale, seed + k * 101) * L.amp; }
  return s;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const lerp = (a, b, t) => a + (b - a) * t;

// Tower City — maths that gives the same answer on every device.
//
// The simulation must turn the same seed and the same drop times into the same tower everywhere (a phone, a PC, a
// worker, the browser of the person you are racing on the leaderboard). JavaScript's + - * / and Math.sqrt are exact
// (IEEE 754, correctly rounded), but Math.sin, Math.cos, Math.exp, Math.pow, Math.atan2 and Math.hypot are only
// "approximately" defined and differ between engines. So the simulation uses only the exact operations, plus the sine
// and cosine below (a fixed polynomial after a fixed range reduction: the same steps, the same rounding, the same bits).
// Math.round, Math.floor, Math.abs, Math.min, Math.max and Math.imul are exact too.

export const PI = 3.141592653589793;
const HALF_PI = 1.5707963267948966;
// Cody-Waite split of pi/2 so the reduction stays exact for the angles a tower sees
const HP_HI = 1.5707963267341256, HP_LO = 6.077100506506192e-11;

function sinPoly(x) { const z = x * x; return x + x * z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800))))); }
function cosPoly(x) { const z = x * x; return 1 + z * (-0.5 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600)))))); }

/** sin(x) and cos(x) at once, from the same reduction. Error < 2e-12 for |x| < 1e4. */
export function sincos(x, out = [0, 0]) {
  const q = Math.round(x / HALF_PI), r = (x - q * HP_HI) - q * HP_LO, s = sinPoly(r), c = cosPoly(r), k = ((q % 4) + 4) % 4;
  if (k === 0) { out[0] = s; out[1] = c; } else if (k === 1) { out[0] = c; out[1] = -s; } else if (k === 2) { out[0] = -s; out[1] = -c; } else { out[0] = -c; out[1] = s; }
  return out;
}
const SC = [0, 0];
export const dsin = x => sincos(x, SC)[0];
export const dcos = x => sincos(x, SC)[1];
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** A seeded random generator (mulberry32): integers only, so every engine gives the same numbers. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.int = n => Math.floor(next() * n);
  next.pick = list => list[Math.floor(next() * list.length)];
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.state = () => a;
  return next;
}

/** A string -> a 32-bit seed (FNV-1a). "Sunny 42" and "sunny42" are different seeds; the UI lowercases first. */
export function seedOf(text) {
  let h = 0x811c9dc5; const s = String(text);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** Two integers -> a well mixed 32-bit integer (for noise lattices). */
export function hash2(a, b) {
  let h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x632BE5AB, 0xC2B2AE35);
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return h >>> 0;
}
/** Smooth value noise in -1..1 along t (lattice every 1 unit), from a seed. */
export function noise1(seed, t) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  const a = hash2(seed, i) / 4294967296 * 2 - 1, b = hash2(seed, i + 1) / 4294967296 * 2 - 1;
  return a + (b - a) * u;
}

/** A hash of numbers by their exact bits (FNV-1a over the float64 bytes): equal only when every bit is equal. */
export function bitsHash(values) {
  const buf = new DataView(new ArrayBuffer(8)); let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
  for (const v of values) {
    buf.setFloat64(0, v);
    for (let i = 0; i < 8; i++) { const c = buf.getUint8(i); h1 = Math.imul(h1 ^ c, 0x01000193); h2 = Math.imul(h2 ^ c, 0x0100019d); }
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

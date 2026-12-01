// Fauna Kit — seeded random numbers (pure). Same seed → same numbers, in a browser, in node, on a server.
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

/** mulberry32: a small fast generator. rng() → 0..1; rng.range(a, b); rng.int(a, b) (both ends included); rng.pick(list). */
export function makeRng(seed = 1) {
  let a = (typeof seed === 'string' ? hashStr(seed) : (Math.floor(seed) >>> 0)) || 0x9e3779b9;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  rng.pick = list => list[Math.floor(rng() * list.length)];
  rng.chance = p => rng() < p;
  return rng;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** '#rrggbb' → [r, g, b] 0..1 (sRGB). */
export function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
/** Shift a colour a little (same seed → same shift): hue-free, brightness ± b, warmth ± w. */
export function jitter(rgb, rng, b = 0.08, w = 0.03) {
  const k = 1 + (rng() * 2 - 1) * b, t = (rng() * 2 - 1) * w;
  return [clamp(rgb[0] * k + t, 0, 1), clamp(rgb[1] * k, 0, 1), clamp(rgb[2] * k - t, 0, 1)];
}

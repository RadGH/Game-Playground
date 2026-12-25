// Seeded randomness: same seed, same settlement, same people (pure).
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = {
    next,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    range: (a, b) => a + next() * (b - a),
    pick: list => list[Math.floor(next() * list.length)],
    chance: p => next() < p,
    weighted(list, w) { let t = 0; for (const x of list) t += w(x); let k = next() * t; for (const x of list) { k -= w(x); if (k <= 0) return x; } return list[list.length - 1]; },
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    get state() { return s; }, set state(v) { s = v >>> 0; },
  };
  return r;
}
export function hash(...xs) { let h = 2166136261 >>> 0; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0x9e37; } return h >>> 0; }
// smooth value noise in 2D / 3D (for terrain and seams)
export function noise2(seed) {
  const g = (x, z) => (hash(seed, x, z) % 10000) / 10000;
  const sm = t => t * t * (3 - 2 * t);
  return (x, z) => { const x0 = Math.floor(x), z0 = Math.floor(z), fx = sm(x - x0), fz = sm(z - z0);
    const a = g(x0, z0), b = g(x0 + 1, z0), c = g(x0, z0 + 1), d = g(x0 + 1, z0 + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
}

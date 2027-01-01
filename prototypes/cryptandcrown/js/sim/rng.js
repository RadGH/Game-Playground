// Seeded chance: the same seed always gives the same numbers.
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export class Rng {
  constructor(seed) { this.s = (typeof seed === 'number' ? seed : hash(seed)) >>> 0 || 1; }
  f() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + this.f() * (b - a); } int(a, b) { return Math.floor(this.range(a, b + 1)); } chance(p) { return this.f() < p; } pick(l) { return l[Math.floor(this.f() * l.length)]; }
  weighted(o, w = x => x) { const e = Array.isArray(o) ? o.map(x => [x, w(x)]) : Object.entries(o); let n = this.f() * e.reduce((s, x) => s + x[1], 0); for (const [k, v] of e) if ((n -= v) < 0) return k; return e[e.length - 1][0]; }
  shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
}
// Smooth noise 0..1
export function noise(seed) { const v = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }; const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b); return (v(i, j) * (1 - u) + v(i + 1, j) * u) * (1 - w) + (v(i, j + 1) * (1 - u) + v(i + 1, j + 1) * u) * w; }; return (x, y) => one(x, y) * .6 + one(x * 2.1 + 7, y * 2.1 + 3) * .28 + one(x * 4.3 + 1, y * 4.3 + 9) * .12; }
// Length of (a, b). Math.hypot is many times slower, and rounds differently from browser to browser
export const hyp = (a, b) => Math.sqrt(a * a + b * b);

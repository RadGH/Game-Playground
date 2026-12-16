// Map labels (tools overhaul T5): a small made-up land with its names in place — the region, its towns and villages,
// landmarks, a faction and its motto — all from one race's language, so a world's names can be judged on a map the
// way a player meets them. Pure (no DOM): planMap() lays the land out and names it; app.js draws it on a canvas.
//
//   const map = planMap(gen, { race: 'dwarf', seed: 42, w: 640, h: 420 })
//   map = { race, seed, w, h, land(x, y) → 0..1 height (≥ 0.5 = land), region, faction, motto,
//           places: [{ kind: 'city' | 'town' | 'village', name, gloss, x, y }], marks: [{ kind: 'landmark', name, gloss, x, y }] }
// Same race + seed = the same map and the same names.

function rng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function valueNoise(seed) {
  const r = rng(seed), N = 64, g = Float32Array.from({ length: N * N }, r);
  const at = (i, j) => g[((j % N + N) % N) * N + ((i % N + N) % N)];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** a land of one island-ish shape: noise in octaves, pulled down toward the edges so the sea frames it */
export function makeLand(seed, w, h) {
  const n = valueNoise(seed ^ 0x9e3779b9);
  return (x, y) => {
    const u = x / w, v = y / h;
    let f = 0, amp = 0.55, fr = 3.2;
    for (let o = 0; o < 4; o++) { f += n(u * fr + o * 17.3, v * fr + o * 9.1) * amp; amp *= 0.5; fr *= 2.1; }
    const dx = (u - 0.5) / 0.5, dy = (v - 0.5) / 0.5;
    const edge = Math.max(0, Math.hypot(dx * 0.92, dy * 1.05));
    return Math.max(0, Math.min(1, f + 0.42 - edge * edge * 0.62));
  };
}

const strHash = s => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** lay out and name one small land; spacing keeps every label clear of the others */
export function planMap(gen, { race = 'human', seed = 1, w = 640, h = 420 } = {}) {
  const base = (strHash(race) ^ Math.imul(seed >>> 0, 2654435761)) >>> 0;
  const r = rng(base), land = makeLand(base, w, h);
  const name = (cat, k) => { const g = gen.generate(cat, { race, seed: (base + k * 7919) >>> 0 }); return { name: g.text, gloss: (g.gloss || []).join(' + ') }; };
  const spots = [];
  const free = (x, y, gap) => spots.every(p => Math.abs(p.x - x) > gap * 1.6 || Math.abs(p.y - y) > gap * 0.55);
  const pick = (want, gap, tries = 400) => {
    for (let i = 0; i < tries; i++) {
      const x = w * (0.1 + r() * 0.8), y = h * (0.12 + r() * 0.76), ht = land(x, y);
      if (ht >= want[0] && ht <= want[1] && free(x, y, gap)) return { x, y };
    }
    return null;
  };
  const places = [], marks = [];
  const kinds = [['city', 1], ['town', 2], ['village', 4]];
  let k = 1;
  for (const [kind, count] of kinds) for (let i = 0; i < count; i++) {
    const at = pick([0.52, 0.72], kind === 'city' ? 70 : 58);
    if (!at) continue;
    const p = { kind, ...name('settlement', k++), ...at }; places.push(p); spots.push(p);
  }
  for (let i = 0; i < 3; i++) {
    const at = pick(i === 0 ? [0.7, 1] : [0.5, 1], 60);
    if (!at) continue;
    const m = { kind: 'landmark', ...name('landmark', k++), ...at }; marks.push(m); spots.push(m);
  }
  return { race, seed, w, h, land, region: name('region', 0), faction: name('faction', k++), motto: name('motto', k++).name, places, marks };
}

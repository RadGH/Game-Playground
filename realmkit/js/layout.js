// Realm Kit — the layout of a realm: regions, their provinces, and what stands between them.
//
// The realm is cut into regions (several km across) by a warped Voronoi diagram of seeds on a jittered grid that runs
// a few rings PAST the realm's edge (so the far view keeps going: more sea, more mountains). Each seed gets a climate
// from the brief (a cold side and a wet side) plus noise, then a province from the registry by fit, with a strong pull
// towards a neighbour's province — so provinces come out HUGE (several regions each) — and the brief's "must" list
// placed first. Then every pair of touching regions gets a border kind:
//   soft      a broad blend (two parts of one province, or neighbours of the same altitude)
//   cliff     an escarpment: the two altitudes meet in a sheer wall a few tens of metres wide
//   range     a mountain range along the border: peak height and width per range, crests from ridged noise, and one or
//             two passes (saddles) where the range drops low enough to cross
//   coast     land to sea over a shelf;  seacliff  a high province meeting the sea in a cliff
// The brief's "wall" edges get an extra great range along that side of the world.
//
//   const L = layoutRealm(brief, seed)     → { seeds, pairs, ranges, volcanoes, ... } (JSON-safe)
//   const W = regionWeights(L)             → (x, z, out) → fills out { n, id[4], b[4] } (nearest 4, border distances)
import { rng, subSeed, makeNoise, smooth, clamp } from './noise.js';
import { PROVINCES } from './provinces.js';

export const DEFAULT_BRIEF = {
  name: 'Realm', size: 32768, plan: 512, regionSize: 5200,
  edges: { west: 'sea', south: 'sea', north: 'wall', east: 'wall' },
  cold: 'north', wet: 'west', mountains: 0.5, rings: 3,
  must: ['alpine', 'dune-sea', 'red-canyons', 'green-lowlands', 'high-plateau', 'marshland', 'jungle', 'taiga', 'volcanic', 'savanna'],
  exclude: [], rivers: { threshold: 9, wash: 7 },
};
export function fillBrief(b = {}) {
  const out = { ...DEFAULT_BRIEF, ...b, edges: { ...DEFAULT_BRIEF.edges, ...(b.edges || {}) }, rivers: { ...DEFAULT_BRIEF.rivers, ...(b.rivers || {}) } };
  if (!(out.size >= 2048)) throw new Error('realmkit brief: size must be at least 2048 m');
  if (!(out.plan >= 64)) throw new Error('realmkit brief: plan must be at least 64 cells');
  for (const id of out.must) if (!PROVINCES[id]) throw new Error(`realmkit brief: "must" names an unknown province "${id}"`);
  return out;
}

const SIDES = ['west', 'east', 'north', 'south'];
/** Distance (m) from a point to one side of the world, positive inside. */
function sideDist(side, x, z, S) { return side === 'west' ? x : side === 'east' ? S - x : side === 'north' ? z : S - z; }

export function layoutRealm(brief0, seed) {
  const brief = fillBrief(brief0);
  const S = brief.size, RS = brief.regionSize;
  const r = rng(subSeed(seed, 'layout'));
  const nz = makeNoise(subSeed(seed, 'climate'));
  const rings = brief.rings;
  const cols = Math.max(2, Math.round(S / RS));
  const step = S / cols;
  const seeds = [];
  for (let j = -rings; j < cols + rings; j++) for (let i = -rings; i < cols + rings; i++) {
    const x = (i + 0.5 + (r() - 0.5) * 0.8) * step, z = (j + 0.5 + (r() - 0.5) * 0.8) * step;
    seeds.push({ id: seeds.length, i, j, x, z, inside: i >= 0 && j >= 0 && i < cols && j < cols });
  }
  // climate and sea per seed
  const coast = 0.13 * S;
  for (const s of seeds) {
    const t01 = (side, v) => clamp(sideDist(side, s.x, s.z, S) / S, -0.3, 1.3);
    const cold = brief.cold && SIDES.includes(brief.cold) ? t01(brief.cold) : 0.5;
    const wet = brief.wet && SIDES.includes(brief.wet) ? 1 - t01(brief.wet) : 0.5;
    s.temp = clamp(cold + 0.22 * nz.fbm(s.x / 14000, s.z / 14000, 3), 0, 1);
    s.moist = clamp(wet + 0.3 * nz.fbm(s.x / 11000 + 40, s.z / 11000 - 7, 3), 0, 1);
    let sea = -1, wall = -1;
    for (const side of SIDES) {
      const d = sideDist(side, s.x, s.z, S);
      if (brief.edges[side] === 'sea') sea = Math.max(sea, 1 - d / coast + 0.45 * nz.fbm(s.x / 9000 - 3, s.z / 9000 + 5, 2));
      if (brief.edges[side] === 'wall') wall = Math.max(wall, 1 - d / (RS * 0.6));
    }
    s.sea = sea > 0.5 || (!s.inside && sea > 0.2);
    s.wall = wall > 0.5 && !s.sea;
  }
  // a seed's neighbours: the 8 around it on the jittered grid (enough for Voronoi adjacency on a jittered grid)
  const W = cols + 2 * rings;
  const at = (i, j) => (i < -rings || j < -rings || i >= cols + rings || j >= cols + rings ? null : seeds[(j + rings) * W + (i + rings)]);
  for (const s of seeds) { s.nb = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj) { const o = at(s.i + di, s.j + dj); if (o) s.nb.push(o.id); } }

  // provinces: the must-list first (each at its best-fitting free seed), then the rest in a spreading order with a
  // strong pull towards neighbours' provinces (huge biomes), variety by a use penalty
  const allowed = Object.values(PROVINCES).filter(p => !p.sea && p.weight > 0 && !brief.exclude.includes(p.id));
  const fit = (p, s) => {
    const f = (v, [a, b]) => (v >= a && v <= b ? 1 : 1 - Math.min(1, (v < a ? a - v : v - b) * 4));
    let sc = f(s.temp, p.climate.temp) * 1.2 + f(s.moist, p.climate.moist) + 0.15 * p.weight;
    if (p.coastal) sc += s.nb.some(k => seeds[k].sea) ? 0.6 : -0.6;
    if (p.id === 'marshland' || p.id === 'jungle') sc += s.nb.some(k => seeds[k].sea) ? 0.25 : 0;   // low wet lands lie by the sea
    return sc;
  };
  const land = seeds.filter(s => !s.sea);
  for (const s of seeds) s.prov = s.sea ? 'ocean' : s.wall ? 'alpine' : null;
  const inside = land.filter(s => s.inside && !s.wall);
  const uses = {};
  for (const id of brief.must) {
    const p = PROVINCES[id];
    let best = null, bs = -1e9;
    for (const s of inside) if (!s.prov) { const sc = fit(p, s) + r() * 0.3; if (sc > bs) { bs = sc; best = s; } }
    if (best) { best.prov = id; best.must = true; uses[id] = 1; }
  }
  // spread: repeatedly assign the unassigned seed with the most assigned neighbours. Each province has a share of the
  // land (by weight) it may grow to inside the realm, so the biggest is a few regions and none swallows the map.
  const wsum = allowed.reduce((a, p) => a + p.weight, 0);
  const cap = p => Math.max(2, Math.round(inside.length * 1.35 * p.weight / wsum));
  for (let guard = 0; guard < land.length * 2; guard++) {
    let s = null, most = -1;
    for (const c of land) if (!c.prov) { const k = c.nb.filter(n => seeds[n].prov && !seeds[n].sea).length + r() * 0.5; if (k > most) { most = k; s = c; } }
    if (!s) break;
    let best = null, bs = -1e9;
    for (const p of allowed) {
      const nbSame = s.nb.filter(n => seeds[n].prov === p.id).length;
      const u = uses[p.id] || 0, full = s.inside && u >= cap(p);
      const sc = fit(p, s) + nbSame * 0.55 - u * 0.07 + r() * 0.35 - (full ? 4 : 0);
      if (sc > bs) { bs = sc; best = p; }
    }
    s.prov = best.id; if (s.inside) uses[best.id] = (uses[best.id] || 0) + 1;
  }
  // altitude per seed: within its province's range; wall seeds stand high
  for (const s of seeds) {
    const p = PROVINCES[s.prov];
    s.alt = p.alt[0] + (p.alt[1] - p.alt[0]) * r();
    if (s.wall) s.alt += 500;
  }
  // border kinds per touching pair
  const pairs = {};
  const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  const ranges = [];
  for (const s of seeds) for (const n of s.nb) {
    if (n < s.id) continue;
    const o = seeds[n], A = PROVINCES[s.prov], B = PROVINCES[o.prov];
    let kind;
    if (s.sea && o.sea) kind = 'sea';
    else if (s.sea || o.sea) { const L = s.sea ? B : A; kind = L.tier >= 3 || L.edge === 'cliff' ? 'seacliff' : 'coast'; }
    else if (s.wall && o.wall) kind = 'soft';
    else if (s.wall || o.wall) kind = 'range';
    else if (s.prov === o.prov) kind = A.relief.kind === 'alpine' ? 'soft' : r() < 0.08 ? 'range' : 'soft';
    else if (A.relief.kind === 'alpine' || B.relief.kind === 'alpine') kind = r() < 0.75 ? 'range' : 'soft';
    else if (Math.abs(A.tier - B.tier) >= 2 || A.edge === 'cliff' || B.edge === 'cliff') kind = r() < 0.25 ? 'range' : 'cliff';
    else kind = r() < brief.mountains ? 'range' : Math.abs(A.tier - B.tier) === 1 && r() < 0.35 ? 'cliff' : 'soft';
    const pr = { a: s.id, b: o.id, kind };
    if (kind === 'range') {
      const wallish = s.wall || o.wall;
      pr.peak = wallish ? 2300 + r() * 900 : 900 + r() * 1300;
      pr.half = wallish ? 3400 : 1700 + r() * 1500;
      pr.rough = 0.55 + r() * 0.45;
      pr.id = ranges.length; ranges.push(pr);
    }
    if (kind === 'cliff' || kind === 'seacliff') { pr.bands = 3 + Math.floor(r() * 3); pr.sheer = 0.3 + r() * 0.22; pr.rise = Math.abs(s.alt - o.alt); }
    pairs[key(s.id, o.id)] = pr;
  }
  // escarpments are as wide as the height they climb needs (each band's rock face ~55–70°, ledges between)
  for (const pr of Object.values(pairs)) if (pr.kind === 'cliff' || pr.kind === 'seacliff') {
    const rise = Math.abs(seeds[pr.a].alt - seeds[pr.b].alt);
    pr.rise = rise; pr.width = Math.max(220, rise * (0.85 + 0.5 * r()));
  }
  // passes: on each inner range one or two saddles near the middle of the shared border (the bisector point between
  // the two seeds, nudged along the border); the range drops to ~25% there over ~1.6 km
  for (const pr of ranges) {
    const A = seeds[pr.a], B = seeds[pr.b];
    if (A.wall && B.wall) { pr.passes = []; continue; }
    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz);
    const tx = -dz / L, tz = dx / L;          // along the border
    const n = (A.wall || B.wall) ? 0 : 1 + (r() < 0.45 ? 1 : 0);      // the edge walls are not crossed
    pr.passes = [];
    for (let k = 0; k < n; k++) { const off = (n === 1 ? (r() - 0.5) * 0.5 : (k ? 0.35 : -0.35) + (r() - 0.5) * 0.15) * L; pr.passes.push({ x: mx + tx * off, z: mz + tz * off, r: 1400 + r() * 600, depth: 0.72 + r() * 0.12 }); }
  }
  // volcanoes: one cone per volcanic region (inside the realm), set off its seed a little
  const volcanoes = [];
  for (const s of seeds) if (s.inside && PROVINCES[s.prov].features?.volcano) {
    volcanoes.push({ id: 'volcano' + volcanoes.length, x: s.x + (r() - 0.5) * 900, z: s.z + (r() - 0.5) * 900, h: 900 + r() * 700, r: 3600 + r() * 1400, crater: 260 + r() * 160, region: s.id });
  }
  return {
    brief, seed, size: S, step, cols, rings,
    seeds: seeds.map(({ id, i, j, x, z, inside, temp, moist, sea, wall, prov, alt, must, nb }) => ({ id, i, j, x, z, inside, temp, moist, sea, wall, prov, alt, must: !!must, nb })),
    pairs, ranges, volcanoes,
    warp: { amp: RS * 0.16, f: 1 / (RS * 0.75) },
  };
}

/** Nearest-four lookup into a layout (fast: a grid of seeds). Returns fill(x, z, out) where out = { n, id: Int32Array(4),
 *  b: Float64Array(4) — b[0] = 0, b[k] = distance (m, warped) from the point to the border between region id[0] and id[k],
 *  wx, wz — the warped point }. */
export function regionLookup(L, seed) {
  const nzw = makeNoise(subSeed(seed, 'warp'));
  const { seeds, step, cols, rings } = L, W = cols + 2 * rings;
  const amp = L.warp.amp, f = L.warp.f;
  const d2 = new Float64Array(4), ids = new Int32Array(4);
  return function fill(x, z, out) {
    const wx = x + amp * nzw.fbm(x * f, z * f, 3), wz = z + amp * nzw.fbm(x * f + 51.7, z * f - 23.9, 3);
    const ci = Math.floor(wx / step), cj = Math.floor(wz / step);
    d2[0] = d2[1] = d2[2] = d2[3] = 1e30;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = clamp(ci + di, -rings, cols + rings - 1), j = clamp(cj + dj, -rings, cols + rings - 1);
      if (i !== ci + di || j !== cj + dj) continue;
      const s = seeds[(j + rings) * W + (i + rings)];
      const dd = (s.x - wx) ** 2 + (s.z - wz) ** 2;
      if (dd >= d2[3]) continue;
      let k = 3; while (k > 0 && d2[k - 1] > dd) { d2[k] = d2[k - 1]; ids[k] = ids[k - 1]; k--; }
      d2[k] = dd; ids[k] = s.id;
    }
    // outside the seeded area entirely (very far past the edge): the nearest edge seed only
    if (d2[0] === 1e30) {
      const i = clamp(ci, -rings, cols + rings - 1), j = clamp(cj, -rings, cols + rings - 1);
      ids[0] = seeds[(j + rings) * W + (i + rings)].id; d2[0] = 0; out.n = 1;
    } else out.n = d2[3] < 1e30 ? 4 : d2[2] < 1e30 ? 3 : d2[1] < 1e30 ? 2 : 1;
    const s0 = seeds[ids[0]];
    out.id[0] = ids[0]; out.b[0] = 0;
    for (let k = 1; k < out.n; k++) {
      const s = seeds[ids[k]], sep = Math.hypot(s.x - s0.x, s.z - s0.z) || 1;
      out.id[k] = ids[k]; out.b[k] = (d2[k] - d2[0]) / (2 * sep);
    }
    out.wx = wx; out.wz = wz;
    return out;
  };
}
export const newLookupOut = () => ({ n: 0, id: new Int32Array(4), b: new Float64Array(4), wx: 0, wz: 0 });
export const pairOf = (L, a, b) => L.pairs[a < b ? a + ':' + b : b + ':' + a];

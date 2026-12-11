// Realm Kit — the layout of a realm: its regions and the province each one wears, DERIVED from the physics fields
// (W1, owner 2026-12-10: "This was supposed to be a generator. It looks like a custom built map when I zoom out").
//
// The realm is cut into regions (several km across) by a warped Voronoi diagram of seeds on a jittered grid that runs
// a few rings PAST the realm's edge (the far view keeps going). Nothing is placed by hand: js/fields.js works out the
// world's physics first (plates, colliding ranges, tablelands, sea level, wind and rain with rain shadow, temperature
// by latitude and height), and each region then takes the province whose climate and landform fit it best — a
// Whittaker-style table read off the province registry (data/provinces.json climate.temp / climate.moist, alt), plus
// landform rules: alpine only where plates push up ranges, plateau provinces only on tablelands, marsh only on low wet
// ground by water, volcanic only round a volcano, coasts by the sea. A strong pull toward a neighbour's province keeps
// provinces huge. The brief's "must" list (opt-in, empty by default) still forces a province onto its best region.
// Provinces are the LOOK of a climate (biomes, rock, river styles, relief detail), not the shape of the world.
//
//   const L = layoutRealm(brief, seed, fields)   → { seeds, pairs, ranges, volcanoes, ... } (JSON-safe)
//   const look = regionLookup(L, seed)            → (x, z, out) → fills out { n, id[4], b[4] } (nearest 4, border distances)
import { rng, subSeed, makeNoise, smooth, clamp } from './noise.js';
import { PROVINCES } from './provinces.js';
import { makeFields, PRESETS } from './fields.js';

export const DEFAULT_BRIEF = {
  name: 'Realm', size: 32768, plan: 512, regionSize: 6500, preset: 'random',
  rings: 3, must: [], exclude: [], rivers: { threshold: 4, wash: 5 }, lakes: 1,
};
export { PRESETS };
export function fillBrief(b = {}) {
  const out = { ...DEFAULT_BRIEF, ...b, rivers: { ...DEFAULT_BRIEF.rivers, ...(b.rivers || {}) } };
  if (b.edges) out.edges = { ...b.edges };
  if (!(out.size >= 2048)) throw new Error('realmkit brief: size must be at least 2048 m');
  if (!(out.plan >= 64)) throw new Error('realmkit brief: plan must be at least 64 cells');
  if (out.preset !== 'random' && !PRESETS[out.preset]) throw new Error(`realmkit brief: unknown preset "${out.preset}" (${Object.keys(PRESETS).join(', ')} or random)`);
  for (const id of out.must) if (!PROVINCES[id]) throw new Error(`realmkit brief: "must" names an unknown province "${id}"`);
  // the world heightfield: 16 m cells up to 2048² (32 km), 2048² beyond (32 m at 64 km); 'grid' sets it (1024 on phones)
  out.grid = out.grid || Math.min(2048, Math.max(256, 2 ** Math.round(Math.log2(out.size / 16))));
  return out;
}

export function layoutRealm(brief0, seed, F = null) {
  const brief = fillBrief(brief0);
  F = F || makeFields(brief, seed);
  const S = brief.size, RS = brief.regionSize;
  const r = rng(subSeed(seed, 'layout'));
  const nz = makeNoise(subSeed(seed, 'climate-patch'));
  const rings = brief.rings;
  const cols = Math.max(2, Math.round(S / RS));
  const step = S / cols;
  const seeds = [];
  for (let j = -rings; j < cols + rings; j++) for (let i = -rings; i < cols + rings; i++) {
    const x = (i + 0.5 + (r() - 0.5) * 0.8) * step, z = (j + 0.5 + (r() - 0.5) * 0.8) * step;
    seeds.push({ id: seeds.length, i, j, x, z, inside: i >= 0 && j >= 0 && i < cols && j < cols });
  }
  // what each region IS, physically: sampled at its seed and four points round it
  for (const s of seeds) {
    let e = 0, m = 0, tab = 0, T = 0, M = 0, seaN = 0, k = 0;
    for (const [dx, dz] of [[0, 0], [0.22, 0.1], [-0.2, 0.15], [0.1, -0.22], [-0.12, -0.2]]) {
      const x = s.x + dx * step, z = s.z + dz * step;
      const t = F.tableAt(x, z, 256), mm = Math.max(0, F.massAt(x, z));
      const h = F.lowAt(x, z) + 0.55 * mm + t.h;
      e += h; m += mm; tab += t.cap; T += F.tempAt(x, z, h); M += F.rainAt(x, z); if (h < 0) seaN++; k++;
    }
    s.alt = e / k; s.massH = m / k; s.table = tab / k; s.temp = T / k; s.moist = M / k;
    s.sea = seaN >= 3;
    s.volc = F.volcanoes.some(v => Math.hypot(v.x - s.x, v.z - s.z) < v.r * 0.9);
  }
  const W = cols + 2 * rings;
  const at = (i, j) => (i < -rings || j < -rings || i >= cols + rings || j >= cols + rings ? null : seeds[(j + rings) * W + (i + rings)]);
  for (const s of seeds) { s.nb = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj) { const o = at(s.i + di, s.j + dj); if (o) s.nb.push(o.id); } }
  for (const s of seeds) s.coast = !s.sea && s.nb.some(k => seeds[k].sea);

  // ------------------------------------------------------------------ provinces from climate + landform
  const allowed = Object.values(PROVINCES).filter(p => !p.sea && p.weight > 0 && !brief.exclude.includes(p.id));
  const band = (v, [a, b], k = 4) => (v >= a && v <= b ? 1 : 1 - Math.min(1.5, (v < a ? a - v : v - b) * k));
  const kindOf = p => p.relief.kind;
  const tableland = p => p.edge === 'cliff' || kindOf(p) === 'canyonlands' || kindOf(p) === 'plateau';
  const fit = (p, s) => {
    let sc = 1.2 * band(s.temp, p.climate.temp) + band(s.moist, p.climate.moist) + 0.15 * p.weight;
    // altitude: a province fits its own height band (generously: the fields decide the height, the province its look)
    const [a0, a1] = p.alt;
    sc += s.alt >= a0 - 120 && s.alt <= a1 + 400 ? 0.4 : -Math.min(1.6, Math.min(Math.abs(s.alt - a0), Math.abs(s.alt - a1)) / 500);
    // landforms the physics made
    if (kindOf(p) === 'alpine') sc += 2.4 * smooth(250, 750, s.massH) - 2.2 * (1 - smooth(120, 380, s.massH));
    else sc -= 2.2 * smooth(380, 900, s.massH);
    if (tableland(p)) sc += 2.2 * s.table - 2.4 * (1 - smooth(0.25, 0.6, s.table));
    else sc -= 1.4 * smooth(0.4, 0.8, s.table);
    if (kindOf(p) === 'marsh') sc += s.alt < 30 && (s.coast || s.moist > 0.75) ? 0.9 : -3;
    if (p.features?.volcano) sc += s.volc ? 3.2 : -5;
    else if (s.volc) sc -= 1.2;
    if (p.coastal) sc += s.coast ? 0.7 : -1.4;
    return sc;
  };
  for (const s of seeds) s.prov = s.sea ? 'ocean' : null;
  const land = seeds.filter(s => !s.sea), inside = land.filter(s => s.inside);
  const uses = {};
  for (const id of brief.must) {           // opt-in: a province the brief insists on, at its best-fitting free region
    const p = PROVINCES[id]; let best = null, bs = -1e9;
    for (const s of inside) if (!s.prov) { const sc = fit(p, s) + r() * 0.3; if (sc > bs) { bs = sc; best = s; } }
    if (best) { best.prov = id; best.must = true; uses[id] = 1; }
  }
  // first pick: the best fit everywhere (no neighbours yet)
  const scores = new Map();
  for (const s of land) if (!s.prov) {
    let best = null, bs = -1e9;
    for (const p of allowed) { const sc = fit(p, s) + r() * 0.25; if (sc > bs) { bs = sc; best = p; } }
    s.prov = best.id;
  }
  // then a few rounds of settling: each region weighs its own fit against its neighbours' provinces (huge provinces,
  // no speckle), never against the physics by much
  // (W1b: four rounds and a stronger pull — the lead: "biome regions are not huge")
  for (let round = 0; round < 4; round++) {
    for (const s of land) {
      if (s.must) continue;
      let best = s.prov, bs = -1e9;
      for (const p of allowed) {
        const nbSame = s.nb.filter(n => seeds[n].prov === p.id).length;
        const sc = fit(p, s) + 0.42 * nbSame;
        if (sc > bs) { bs = sc; best = p.id; }
      }
      s.prov = best;
    }
  }
  for (const s of inside) uses[s.prov] = (uses[s.prov] || 0) + 1;
  scores.clear();

  // ------------------------------------------------------------------ what lies between regions (named places, the
  // map): a range where colliding plates push up the border, an escarpment where a tableland meets lower ground,
  // a coast, or a soft change
  const pairs = {};
  const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  for (const s of seeds) for (const n of s.nb) {
    if (n < s.id) continue;
    const o = seeds[n];
    let kind = 'soft';
    const mx = (s.x + o.x) / 2, mz = (s.z + o.z) / 2;
    if (s.sea && o.sea) kind = 'sea';
    else if (s.sea || o.sea) kind = Math.max(s.alt, o.alt) > 260 ? 'seacliff' : 'coast';
    else if (Math.max(0, F.massAt(mx, mz)) > 450) kind = 'range';
    else if (Math.abs(s.table - o.table) > 0.45 && Math.abs(s.alt - o.alt) > 150) kind = 'cliff';
    const pr = { a: s.id, b: o.id, kind };
    if (kind === 'cliff' || kind === 'seacliff') { pr.rise = Math.abs(s.alt - o.alt); pr.bands = F.TL.bands; pr.width = Math.max(220, pr.rise); }
    pairs[key(s.id, o.id)] = pr;
  }
  return {
    brief, seed, size: S, step, cols, rings,
    seeds: seeds.map(({ id, i, j, x, z, inside, temp, moist, sea, prov, alt, must, nb, massH, table, coast }) => ({ id, i, j, x, z, inside, temp: +temp.toFixed(3), moist: +moist.toFixed(3), sea, wall: false, prov, alt: Math.round(alt), must: !!must, nb, mass: Math.round(massH), table: +table.toFixed(2), coast })),
    pairs, ranges: F.ranges.map(({ id, a, b, peak, half, passes }) => ({ id, a, b, peak: Math.round(peak), half: Math.round(half), passes: passes.map(p => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), r: Math.round(p.r), depth: +p.depth.toFixed(3) })) })),
    volcanoes: F.volcanoes, uses,
    world: { preset: F.preset, wind: +F.wind.toFixed(3), cold: +F.cold.toFixed(3), temp: +F.temp0.toFixed(3), wet: +F.wet0.toFixed(3), sea: F.P.sea, plates: F.plates.length },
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

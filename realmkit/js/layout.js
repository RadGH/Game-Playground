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
/** H0 (Farhaul, 2026-12-11): a SMALL realm (8 km by default for a game, size <= maxSize) gets these unless the brief
 *  says otherwise (`small: false` turns them all off). Bigger realms never see them, so they stay exactly as they were.
 *   - regionSize ~1 km (a 4-6.5 km region would make the whole realm two or three provinces), mostly land (inland);
 *   - zones: rings by distance from the middle that decide which provinces may appear (home 0-1.5 km, middle
 *     1.5-3 km, outer past 3 km); a zone's `only` provinces appear only there, each at least once, and only on
 *     regions lying wholly (with their 420 m blend) past the zone's inner edge — the fantasy lands;
 *   - start: a start-town slot within 300 m of the middle (js/network.js), named by the game if it likes;
 *   - towns: counts that suit 64 km² (a ring per kind), townGap: how far apart towns stand. */
export const SMALL_REALM = Object.freeze({
  maxSize: 12288,
  regionSize: 1000, preset: 'inland', calm: { r: [1300, 2900] },
  zones: [
    { id: 'home', to: 1500, provinces: ['green-lowlands', 'sunlit-coast', 'savanna'] },
    { id: 'middle', to: 3000, provinces: ['green-lowlands', 'old-forest', 'taiga', 'marshland', 'dune-sea', 'red-canyons', 'savanna', 'high-plateau', 'alpine', 'sunlit-coast'] },
    { id: 'outer', provinces: ['old-forest', 'taiga', 'alpine', 'high-plateau', 'red-canyons', 'dune-sea', 'frost-wastes'], only: ['crystal-fields', 'glowroot-wilds'] },
  ],
  start: { within: 300, preset: 'farming-village' },
  towns: { 'market-town': 0, 'farming-village': { count: 2, zone: 'middle' }, 'frontier-outpost': { count: 1, zone: 'outer', near: 'crystal-fields' }, farmstead: 4 },
  townGap: 1400,
  gateRoads: true,      // every town gate gets a road out (no paved street stopping in the grass at the town's edge)
});
export const ZONE_BLEND = 420;      // how far a province's look reaches over its border (js/shape.js provWeights)
export function fillBrief(b = {}) {
  const out = { ...DEFAULT_BRIEF, ...b, rivers: { ...DEFAULT_BRIEF.rivers, ...(b.rivers || {}) } };
  if (b.edges) out.edges = { ...b.edges };
  if (out.size <= SMALL_REALM.maxSize && b.small !== false) {
    for (const k of ['regionSize', 'preset', 'calm', 'zones', 'start', 'towns', 'townGap', 'gateRoads']) if (b[k] === undefined) out[k] = structuredClone(SMALL_REALM[k]);
    if (b.start && typeof b.start === 'object') out.start = { ...SMALL_REALM.start, ...b.start };      // e.g. { name: 'X' }
  }
  if (out.zones) for (const z of out.zones) for (const id of [...(z.provinces || []), ...(z.only || [])]) if (!PROVINCES[id]) throw new Error(`realmkit brief: zone "${z.id}" names an unknown province "${id}"`);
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
  const allowed = Object.values(PROVINCES).filter(p => !p.sea && p.weight > 0 && !p.zoneOnly && !brief.exclude.includes(p.id));
  // H0: zones (opt-in; small realms get them by default) — the ring a region's seed stands in decides which provinces
  // it may wear; a zone's `only` provinces only on regions lying wholly (+ the blend) past the zone's inner edge
  const Z = brief.zones ? zoneSetup(brief, seeds, { step, cols, rings, warp: { amp: RS * 0.16, f: 1 / (RS * 0.75) } }, seed) : null;
  const allowFor = s => (Z ? Z.allow[s.id] : allowed);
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
  // H0: each zone's `only` provinces at least once, on its best-fitting eligible region inside the realm
  if (Z) for (const id of Z.only) {
    const p = PROVINCES[id]; let best = null, bs = -1e9;
    for (const s of inside) if (!s.prov && Z.allow[s.id].includes(p)) { const sc = fit(p, s) + r() * 0.3; if (sc > bs) { bs = sc; best = s; } }
    if (best) { best.prov = id; best.must = true; uses[id] = 1; }
  }
  // first pick: the best fit everywhere (no neighbours yet)
  const scores = new Map();
  for (const s of land) if (!s.prov) {
    let best = null, bs = -1e9;
    for (const p of allowFor(s)) { const sc = fit(p, s) + (Z?.bias[p.id] || 0) + r() * 0.25; if (sc > bs) { bs = sc; best = p; } }
    s.prov = best.id;
  }
  // then a few rounds of settling: each region weighs its own fit against its neighbours' provinces (huge provinces,
  // no speckle), never against the physics by much
  // (W1b: four rounds and a stronger pull — the lead: "biome regions are not huge")
  for (let round = 0; round < 4; round++) {
    for (const s of land) {
      if (s.must) continue;
      let best = s.prov, bs = -1e9;
      for (const p of allowFor(s)) {
        const nbSame = s.nb.filter(n => seeds[n].prov === p.id).length;
        const sc = fit(p, s) + (Z?.bias[p.id] || 0) + 0.42 * nbSame;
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
    seeds: seeds.map(({ id, i, j, x, z, inside, temp, moist, sea, prov, alt, must, nb, massH, table, coast }) => ({ id, i, j, x, z, inside, temp: +temp.toFixed(3), moist: +moist.toFixed(3), sea, wall: false, prov, alt: Math.round(alt), must: !!must, nb, mass: Math.round(massH), table: +table.toFixed(2), coast, ...(Z ? { zone: Z.zone[id], near: Math.round(Z.minD[id]) } : {}) })),
    ...(Z ? { zones: { center: Z.center, list: brief.zones.map(z => ({ id: z.id, from: Z.from[z.id], to: z.to ?? null, ...(z.label ? { label: String(z.label) } : {}) })) } } : {}),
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

// ------------------------------------------------------------------ H0: zones (rings by distance from the middle)
/** brief.zones = [{ id, to (m, the last one open), provinces: [ids], only: [ids], bias: { id: n } }], brief.center =
 *  [x, z] (default the middle). Each seed's cell (the warped Voronoi the lookup draws, sampled every 32 m inside the
 *  realm) gives the nearest point to the centre where its province has any share of the look (its cell, and within
 *  the blend, ZONE_BLEND, of its border): a zone's `only` provinces are allowed on a seed only when that point lies in
 *  or past the zone's inner edge — so they never show inside it. */
function zoneSetup(brief, seeds, geo, seed) {
  const S = brief.size, center = brief.center || [S / 2, S / 2], zones = brief.zones;
  const from = {}; let f0 = 0; for (const z of zones) { from[z.id] = f0; f0 = z.to ?? Infinity; }
  const zoneIx = d => { for (let k = 0; k < zones.length; k++) if (zones[k].to === undefined || zones[k].to === null || d < zones[k].to) return k; return zones.length - 1; };
  const look = regionLookup({ seeds, ...geo }, seed), o = newLookupOut();
  const minD = new Float64Array(seeds.length).fill(Infinity);
  const STEP = 32;
  for (let z = STEP / 2; z < S; z += STEP) for (let x = STEP / 2; x < S; x += STEP) {
    look(x, z, o); const d = Math.hypot(x - center[0], z - center[1]) - STEP * 0.71;
    // a seed reaches every point where its province has any share of the look (its own cell, and within the blend)
    for (let k = 0; k < o.n; k++) if (k === 0 || o.b[k] < ZONE_BLEND) { const id = o.id[k]; if (d < minD[id]) minD[id] = d; }
  }
  const zone = [], allow = [], bias = {}, only = [];
  for (const z of zones) for (const id of z.only || []) { if (!only.includes(id)) only.push(id); bias[id] = z.bias?.[id] ?? 0.8; }
  for (const z of zones) for (const [id, b] of Object.entries(z.bias || {})) if (!(id in bias)) bias[id] = b;
  for (const s of seeds) {
    const dc = Math.hypot(s.x - center[0], s.z - center[1]);
    if (minD[s.id] === Infinity) minD[s.id] = Math.max(0, dc - geo.step);       // a cell wholly past the edge
    const k = zoneIx(dc), Zk = zones[k];
    zone[s.id] = Zk.id;
    const ids = [...(Zk.provinces || [])];
    // (2026-12-28, Far Wilds C1) a zone with `alone: true` wears only its own provinces: the fantasy lands of the zones
    // before it (their `only`) do not reach into it, so a ring past them looks like nothing nearer
    for (let q = 0; q <= k; q++) if (q === k || !Zk.alone) for (const id of zones[q].only || []) if (minD[s.id] >= from[zones[q].id] && !ids.includes(id)) ids.push(id);
    allow[s.id] = ids.map(id => PROVINCES[id]).filter(p => p && !p.sea && !brief.exclude.includes(p.id));
    if (!allow[s.id].length) allow[s.id] = Object.values(PROVINCES).filter(p => !p.sea && p.weight > 0 && !p.zoneOnly);
  }
  return { center, from, zone, allow, bias, only, minD };
}

/** The zone (ring) at a point of a realm made with zones, or null: { id, from, to, d } (d = metres from the centre). */
export function zoneAt(L, x, z) {
  if (!L.zones) return null;
  const d = Math.hypot(x - L.zones.center[0], z - L.zones.center[1]);
  for (const zn of L.zones.list) if (zn.to === null || d < zn.to) return { ...zn, d };
  return { ...L.zones.list.at(-1), d };
}

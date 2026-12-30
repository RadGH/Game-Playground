// Realm Kit — one call makes a realm; one more rebuilds it from its data (in a worker, or a game's server).
//
//   const realm = generateRealm(brief, seed, { onStage })   brief: {} for the default (see layout.js DEFAULT_BRIEF)
//   realm.heightAt(x, z, minWave = 2)    the ground (metres; sea level 0) — THE one height every part reads
//   realm.surfaceAt(x, z, h, steep, out) biome, ground layers, water surface (js/surface.js)
//   realm.groundAt(x, z)                 the WALKED ground: the drawn triangles of the finest ground mesh (2 m)
//   realm.waterAt(x, z) → surface height or null (sea, lakes, rivers, oases)
//   realm.waterLevel() → Float32Array(N²): the water-level field W on the world grid (sea 0, lakes at their spill
//                                        level, rivers' surface where their water covers a cell; NaN = dry)
//   realm.boatRoutes({ beam, draft, turn, margin }) → where a boat can sail (js/boats.js; cached per boat)
//   realm.settlements() / realm.roads() / realm.trails() / realm.bridges() / realm.fords()   W3 + S3: the towns (House
//                                        Kit presets, flattened), roads (polylines with heights and classes), trails
//                                        (worn footpaths), every crossing (js/network.js); realm.deckAt(x, z) a bridge
//                                        deck's walked height or null; realm.netAt(x, z) road / trail / town here
//   realm.world { N, cell, G, lake, sea } the world heightfield (js/heightfield.js) and its lakes and sea per cell
//   realm.fields / realm.L / realm.water / realm.features / realm.stats / realm.timings
//   realm.data() → { json, buffers }     everything needed to rebuild it, as JSON + typed arrays (transferable)
//   realmFromData(data)                  the same realm again, without redoing the slow parts
//
// W1 (owner 2026-12-10: "dwarf-fortress type of worlds but with better graphics"): physics first, then everything
// derived in physical order, on ONE world heightfield:
//   fields (plates, uplift, tablelands, sea level, wind, rain, temperature: js/fields.js)
//   → provinces from climate (js/layout.js)
//   → the world grid: base + uplift + province relief, stream-power erosion with hard rock layers, small pits filled
//     (js/heightfield.js)
//   → water ON that grid: priority flood (lakes at their spill height), flow, rivers with widths and styles, falls
//     (js/water.js findWater)
//   → channels and valleys carved into the grid, then re-filled (no dry hollow below a river beside it)
//   → the water-level field; named places
//   → NETWORKS (W3 / S3, js/network.js): towns placed by fit and flattened, roads (cost A*, bridges, fords, graded
//     profiles) and trails (worn by walkers) cut into the grid — before anything is planted.
// Same brief + seed → the same realm in any process (tests).
import { layoutRealm, fillBrief, zoneAt } from './layout.js';
import { makeFields } from './fields.js';
import { createWeather } from './weather.js';
import { createShape } from './shape.js';
import { buildHeightfield, priorityFill, provinceGrid } from './heightfield.js';
import { findWater, waterIndex, oasisRadius } from './water.js';
import { createSurface, newSurfaceOut } from './surface.js';
import { findFeatures } from './features.js';
import { boatRoutes } from './boats.js';
import { latticeHeights, latticeVersion } from './nodebuild.js';
import { PROVINCES } from './provinces.js';
import { planNetworks, createNetQuery } from './network.js';
import { createDecks } from './decks.js';
import { createGroundEdits } from './groundedits.js';

export const GROUND_STEP = 2;      // the finest drawn ground spacing (m): what you walk on
/** The generator's version: a realm kept in the browser (js/cache.js) is used only when it was made by this one.
 *  Bump it whenever a change makes the same brief + seed give a different realm. */
export const GEN_VERSION = 'v3-r7';      // R7 2026-12-11: road and trail crossings moved square to the river and short (js/network.js squareCrossings); was v3-r6. R6 2026-12-11: harbour basins a gentle bowl at the coast's sea depth, the lip to the sea opened (js/water.js HARBOUR_DEPTH); was v3-r5 (R5 basins at sea level)

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** The slow first stage alone (a worker can do it and hand the fields to the others). */
export function realmFields(brief0, seed) { const brief = fillBrief(brief0), F = makeFields(brief, seed); settleSea(F, brief, seed); return F; }

/** The sea level from the whole base formula (the provinces' relief too, which the fields' first estimate cannot know:
 *  the provinces come from the fields), so the realm's sea share is what was asked; then the coastal plain is laid
 *  along that coast (moving the level afterwards would put the coast on the steep sea floor — no gentle lower
 *  courses for the boats). Two rounds. */
function settleSea(F, brief, seed) {
  if (F.P.sea < 0.05) return;
  const S = brief.size, M = 72;
  for (let round = 0; round < 2; round++) {
    const L = layoutRealm(brief, seed, F), shape = createShape(L, seed, F), hs = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hs[j * M + i] = shape.baseAt((i + 0.5) * S / M, (j + 0.5) * S / M, 256);
    // W1b: the level at which the share of SEA (below it and joined to the edge) is what was asked (js/heightfield.js
    // settles it exactly on the world grid the same way)
    const seen = new Uint8Array(M * M), qq = new Int32Array(M * M);
    const share = lv => { seen.fill(0); let qh = 0, qt = 0;
      for (let i = 0; i < M; i++) for (const k of [i, (M - 1) * M + i, i * M, i * M + M - 1]) if (!seen[k] && hs[k] < lv) { seen[k] = 1; qq[qt++] = k; }
      while (qh < qt) { const k = qq[qh++], i = k % M, j = (k - i) / M; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= M || jj >= M) continue; const c = jj * M + ii; if (!seen[c] && hs[c] < lv) { seen[c] = 1; qq[qt++] = c; } } }
      return qt / (M * M); };
    let lo = -3000, hi = 3000;
    for (let it = 0; it < 24; it++) { const mid = (lo + hi) / 2; if (share(mid) < F.P.sea) lo = mid; else hi = mid; }
    const q = hi;
    if (Math.abs(q) < 2) break;
    F.settleSea(q);
  }
}

/** Rows j0..j1 of the world grid's first stage (base + uplift, rock hardness, rain) — for building it in several
 *  workers at once (js/page.js); generateRealm(brief, seed, { fields, base }) takes the assembled rows. */
let baseCtx = null;        // (a worker builds several bands of one realm: its fields, layout, shape and province grid once)
export function realmBaseRows(brief0, seed, fieldsData, j0, j1, o0 = 0, o1 = 0) {
  const key = seed + '|' + JSON.stringify(brief0);
  if (!baseCtx || baseCtx.key !== key || baseCtx.fd !== fieldsData.low.length + ':' + fieldsData.meta.seaShift) {
    const brief = fillBrief(brief0), F = makeFields(brief, seed, fieldsData), L = layoutRealm(brief, seed, F), shape = createShape(L, seed, F);
    baseCtx = { key, fd: fieldsData.low.length + ':' + fieldsData.meta.seaShift, brief, F, L, shape, region: null };
  }
  const { brief, F, L, shape } = baseCtx;
  const rows = buildHeightfield({ brief, seed, F, L, shape, rows: [j0, j1], region: baseCtx.region });
  baseCtx.region = rows.region;
  rows.outer = outerRows(brief, shape, o0, o1);
  return rows;
}

/** The far view past the realm's edge: shape.baseAt on a coarse grid over [−1.5, 2.5] realms (OUTER² cells). */
export const OUTER = 640;
function outerRows(brief, shape, o0, o1) {
  const S = brief.size, n = OUTER, x0 = -1.5 * S, cell = 4 * S / n, H = new Float32Array((o1 - o0) * n);
  for (let j = o0; j < o1; j++) for (let i = 0; i < n; i++) H[(j - o0) * n + i] = shape.baseAt(x0 + (i + 0.5) * cell, x0 + (j + 0.5) * cell, cell);
  return H;
}

export function generateRealm(brief0 = {}, seed = 1, { onStage = null, fields = null, base = null } = {}) {
  const t = {}; let t0 = now();
  const stage = (name, ms) => { const t1 = now(); t[name] = ms ?? Math.round(t1 - t0); t0 = t1; onStage?.(name, t[name]); };
  const brief = fillBrief(brief0);
  const F = makeFields(brief, seed, fields);
  if (!fields) settleSea(F, brief, seed);
  stage('fields');
  const L = layoutRealm(brief, seed, F); stage('layout');
  const shape = createShape(L, seed, F);
  const HF = buildHeightfield({ brief, seed, F, L, shape, base, onStage: (s, ms) => { t[s] = ms; onStage?.(s, ms); t0 = now(); } });
  const outer = { n: OUTER, x0: -1.5 * brief.size, cell: 4 * brief.size / OUTER, H: base?.outer || outerRows(brief, shape, 0, OUTER) };
  if (base?.outer && HF.seaShift) for (let k = 0; k < outer.H.length; k++) outer.H[k] += HF.seaShift;     // (built before the shift was known)
  shape.setOuter(outer); stage('far');
  const { N, cell, G } = HF;
  const water = findWater(shape, L, N, { H: G, regionGrid: HF.region, rain: HF.rainGrid }); stage('water');
  // carve the channels and valleys into the world grid, then re-fill: no hollow below a river's water beside it,
  // no new pit; lakes keep their spill levels
  const fine = { n: N, cell, lake: Int16Array.from(water.grid.lake), sea: water.grid.sea };
  water.fine = fine;
  waterIndex(water);
  const { W } = water.carveGrid(G, N, cell);
  for (let k = 0; k < N * N; k++) { if (fine.sea[k]) W[k] = 0; else { const id = fine.lake[k]; if (id >= 0 && !water.lakes[id].dry) W[k] = water.lakes[id].level; } }
  const surf = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) surf[k] = W[k] === W[k] && W[k] > G[k] ? W[k] : G[k];
  const filled = priorityFill(surf, N, 0, k => fine.sea[k] === 1);
  let raised = 0;
  for (let k = 0; k < N * N; k++) if (!(W[k] === W[k]) && fine.lake[k] < 0 && filled[k] > G[k] + 0.01) { G[k] = filled[k]; raised++; }
  // every lake gets a shore at least three cells (~50 m) wide at or above its level: a basin held by a one-cell rim
  // with the ground dropping away behind it reads as water hanging against a cliff (owner's shot 25); a river's
  // water (its outflow) is left open
  { const dist = new Uint8Array(N * N).fill(255), q = [];
    for (let k = 0; k < N * N; k++) if (fine.lake[k] >= 0 && !water.lakes[fine.lake[k]].dry) { dist[k] = 0; q.push(k); }
    const lvl = new Float32Array(N * N); for (const k of q) lvl[k] = water.lakes[fine.lake[k]].level;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], d = dist[k]; if (d >= 3) continue;
      const i = k % N, j = (k - i) / N;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const m = jj * N + ii; if (dist[m] !== 255) continue;
        dist[m] = d + 1; lvl[m] = lvl[k]; q.push(m);
        if (!(W[m] === W[m]) && !fine.sea[m] && G[m] < lvl[m] + 0.3) {
          const nr = water.near((ii + 0.5) * cell, (jj + 0.5) * cell);
          if (nr && nr.seg >= 0 && nr.d < nr.w + cell) continue;          // a channel in or out of the lake stays open
          G[m] = lvl[m] + 0.3 + 0.2 * d; raised++;
        }
      }
    }
  }
  stage('carve');
  const world = { N, cell, G, lake: fine.lake, sea: fine.sea, lakes: water.lakes, deltas: HF.deltas };
  shape.setWorld(world); shape.setWater(water);
  water.grid = coarseGrid(water.grid, G, N, cell, brief.plan, HF.region);
  // an oasis pool stands below the lowest ground round it (its ring of dunes holds it: no leak)
  for (const oa of water.oases) {
    let ring = Infinity;
    for (let k = 0; k < 32; k++) { const a = k / 32 * 6.2832, R = oasisRadius(oa, a); for (const d of [15, 40, 80]) ring = Math.min(ring, shape.macroAt(oa.x + Math.cos(a) * (R + d), oa.z + Math.sin(a) * (R + d))); }
    oa.level = +Math.min(shape.macroAt(oa.x, oa.z) - 1.1, ring - 0.8).toFixed(2);
  }
  const realm = assemble(brief, seed, F, L, shape, water, world);
  realm.outer = outer;
  realm.waterField = W; realm.carveStats = { raised };
  realm.features = findFeatures(realm); stage('features');
  // W3 / S3: towns, roads and trails on the finished ground and water (brief.networks = false: none)
  const net = brief.networks === false ? emptyNet() : planNetworks(realm);
  attachNet(realm, net);
  realm.features.push(...townFeatures(net, realm));
  stage('networks');
  realm.timings = t;
  return realm;
}

/** The plan grid the views and quick questions use (brief.plan², e.g. 512² = 64 m cells): the world grid averaged,
 *  sea / lake / river from the cell centres. */
function coarseGrid(g, G, N, cell, pn, PG) {
  const f = Math.max(1, Math.round(N / pn)), n = Math.floor(N / f), M = n * n;
  const H = new Float32Array(M), sea = new Uint8Array(M), lake = new Int32Array(M).fill(-1), acc = new Float32Array(M), kind = new Uint8Array(M), prov = new Uint8Array(M), F = new Float32Array(M);
  const c = f >> 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let s = 0, a = 0, kd = 0; const q = j * n + i;
    for (let b = 0; b < f; b++) for (let a2 = 0; a2 < f; a2++) { const k = (j * f + b) * N + i * f + a2; s += G[k]; if (g.acc[k] > a) a = g.acc[k]; if (g.kind[k] > kd) kd = g.kind[k]; }
    const kc = (j * f + c) * N + i * f + c;
    H[q] = s / (f * f); F[q] = Math.max(H[q], g.F[kc]); sea[q] = g.sea[kc]; lake[q] = g.lake[kc]; acc[q] = a; kind[q] = kd; prov[q] = g.prov[kc];
  }
  return { n, cell: cell * f, H, F, sea, lake, acc, kind, prov, provIds: g.provIds };
}

const emptyNet = () => ({ version: 1, towns: [], roads: [], trails: [], bridges: [], fords: [], stats: { towns: 0 } });
/** The towns as named places (kind 'town'; Name Forge names them with the rest). */
function townFeatures(net, realm) {
  const lk = realm.shape.lookup();
  return net.towns.map(t => { realm.shape.regionAt(t.x, t.z, lk); return { id: t.id, kind: 'town', preset: t.preset, province: realm.L.seeds[lk.id[0]]?.prov, x: t.x, z: t.z, y: t.level, size: t.pop, about: t.about, yaw: t.yaw, ...(t.start ? { start: true } : {}), ...(t.name ? { name: t.name } : {}) }; });
}
/** Hand a realm its networks: the one height reads the plateaus and corridors from now on. */
function attachNet(realm, net) {
  const q = createNetQuery(net, realm.size);
  realm.net = net; realm.netQuery = q;
  realm.shape.setNet(q);
  realm.settlements = () => net.towns; realm.roads = () => net.roads; realm.trails = () => net.trails;
  realm.bridges = () => net.bridges; realm.fords = () => net.fords;
  realm.deckAt = (x, z) => q.deckAt(x, z);
  let decks = null;                                                      // the bridges as walked (js/decks.js), made when first asked for
  Object.defineProperty(realm, 'decks', { get: () => (decks ||= createDecks(realm, { ramps: !!realm.brief.bridgeRamps })), enumerable: false, configurable: true });
  realm.netAt = (x, z, out) => q.at(x, z, out);
  realm.startTown = () => net.towns.find(t => t.start) || null;          // H0: the brief's start-town slot (or null)
  return realm;
}

function assemble(brief, seed, F, L, shape, water, world) {
  const realm = { brief, seed, size: brief.size, fields: F, L, shape, water, world, features: [], timings: {} };
  // H4: the player edits layer (pads, road corridors) — empty until a game adds to it; not part of realm.data() (a game
  // saves realm.edits.toJSON() with its world, the review page with the realm in its store)
  realm.edits = createGroundEdits();
  shape.setEdits(realm.edits);
  realm.heightAt = (x, z, minWave = 2) => shape.heightAt(x, z, minWave);
  realm.surfaceAt = createSurface(realm);
  realm.newSurfaceOut = newSurfaceOut;
  // H0: the ring at a point (realms made with zones; else null) and the province there with what it may hold
  realm.zoneAt = (x, z) => zoneAt(L, x, z);
  realm.provinceAt = (x, z) => {
    const lk = shape.lookup(); shape.regionAt(x, z, lk);
    const p = PROVINCES[L.seeds[lk.id[0]].prov] || {};
    return { id: p.id, label: p.label, zone: zoneAt(L, x, z)?.id ?? null, holds: p.holds || [], fantasy: !!p.fantasy };
  };
  /** The ground exactly as the finest mesh draws it: the 2 m lattice heights, split along the same diagonal. */
  // #319: its lattice points are kept (a point of the lattice alone is the same number as in a block: the filter reads
  // only the point and its four neighbours) — the walker, the weather, the water sound and Drive Kit ask the same few
  // points every frame, and each ask was 16 height samples (~1 ms a frame on foot). Forgotten when the ground is edited.
  const gpts = new Map(), g1 = new Float64Array(1);
  let gver = latticeVersion();
  const GP = (i, j) => {
    if (gver !== latticeVersion()) { gver = latticeVersion(); gpts.clear(); }
    const k = (i + 65536) * 262144 + (j + 65536); let v = gpts.get(k);
    if (v === undefined) { if (gpts.size > 60000) gpts.clear(); latticeHeights(realm, i * GROUND_STEP, j * GROUND_STEP, GROUND_STEP, 1, 1, g1); v = g1[0]; gpts.set(k, v); }
    return v;
  };
  realm.edits.onChange(() => gpts.clear());
  realm.groundAt = (x, z) => {
    const s = GROUND_STEP, i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j;
    // the same (prefiltered) lattice as the ground pieces
    const h00 = GP(i, j), h10 = GP(i + 1, j), h01 = GP(i, j + 1), h11 = GP(i + 1, j + 1);
    if (u >= v) return h00 + (h10 - h00) * u + (h11 - h10) * v;
    return h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
  /** The world grid's height, smooth between cells (quick questions: cameras, shadows; no detail, no channels). */
  realm.planH = (x, z) => shape.macroAt(x, z);
  /** How open the sky is above a point, 0..1: valley floors and cliff feet under higher ground get less sky light. */
  realm.openness = (x, z, h) => {
    let lift = 0;
    for (const [r, wgt] of [[140, 0.5], [420, 0.35], [1100, 0.15]]) {
      let s = 0; for (let k = 0; k < 6; k++) { const a = k * 1.047 + r; s += realm.planH(x + Math.cos(a) * r, z + Math.sin(a) * r); }
      lift += wgt * Math.max(0, s / 6 - h) / (r * 0.55);
    }
    return Math.max(0.35, 1 - lift);
  };
  const sOut = newSurfaceOut();
  realm.waterAt = (x, z) => {
    const h = shape.heightAt(x, z); realm.surfaceAt(x, z, h, 0, sOut);
    if (sOut.water > h) return sOut.water;
    // W2: a river mouth's low lip is drawn (and walked) under the sea (nodebuild.js latticeHeights): the sea is there too
    if (h < 2.9 && sOut.water < 0 && realm.groundAt(x, z) < -0.05) { realm.surfaceAt(x, z, -0.4, 0, sOut); if (sOut.still === 0) return 0; }
    return null;
  };
  /** The water-level field on the world grid (built once on demand in a rebuilt realm). */
  realm.waterLevel = () => {
    if (realm.waterField) return realm.waterField;
    const { N, cell } = world, G = Float32Array.from(world.G);
    const { W } = water.carveGrid(G, N, cell);             // the same channels on a copy: only W is kept
    for (let k = 0; k < N * N; k++) { if (world.sea[k]) W[k] = 0; else { const id = world.lake[k]; if (id >= 0 && !water.lakes[id].dry) W[k] = water.lakes[id].level; } }
    return (realm.waterField = W);
  };
  /** W5: the weather (js/weather.js), made on first use: fronts moving across the realm from its own climate fields.
   *  realm.weatherAt(x, z, t) — t in hours of realm time (t % 24 the time of day); same seed + t = same weather. */
  let wx = null;
  Object.defineProperty(realm, 'weather', { get: () => (wx ||= createWeather(realm)), enumerable: false });
  realm.weatherAt = (x, z, t, out) => realm.weather.at(x, z, t, out);
  const boatCache = new Map();
  realm.boatRoutes = (boat = {}) => { const k = JSON.stringify(boat); if (!boatCache.has(k)) boatCache.set(k, boatRoutes(realm, boat)); return boatCache.get(k); };
  const inside = L.seeds.filter(s => s.inside);
  realm.stats = { ...water.stats, regions: inside.length, provinces: [...new Set(inside.filter(s => !s.sea).map(s => s.prov))].length, ranges: L.ranges.length, passes: L.ranges.reduce((a, r) => a + r.passes.length, 0), preset: L.world.preset, sea: +(inside.filter(s => s.sea).length / Math.max(1, inside.length)).toFixed(2) };
  realm.data = () => {
    const g = water.grid, fd = F.data();
    const json = {
      brief, seed, L, fields: { FN: fd.FN, RN: fd.RN, meta: fd.meta }, seaShift: shape.seaShift,
      water: { size: water.size, rivers: water.rivers, lakes: water.lakes, oases: water.oases, falls: water.falls, reaches: water.reaches, spots: water.spots, riverLakes: water.riverLakes, stats: water.stats, grid: { n: g.n, cell: g.cell, provIds: g.provIds } },
      net: realm.net, world: { N: world.N, cell: world.cell, deltas: world.deltas || [] }, outer: { n: realm.outer.n, x0: realm.outer.x0, cell: realm.outer.cell }, features: realm.features, timings: realm.timings,
    };
    const buffers = { outer: realm.outer.H, low: fd.low, mass: fd.mass, coastD: fd.coastD, rain: fd.rain, G: world.G, lakeF: world.lake, seaF: world.sea, H: g.H, F: g.F, sea: g.sea, lake: g.lake, acc: g.acc, prov: g.prov, kind: g.kind };
    return { json, buffers };
  };
  return realm;
}

export function realmFromData({ json, buffers }) {
  const { brief, seed, L } = json;
  const F = makeFields(brief, seed, { ...json.fields, low: buffers.low, mass: buffers.mass, coastD: buffers.coastD, rain: buffers.rain });
  const shape = createShape(L, seed, F);
  shape.setSeaShift(json.seaShift || 0);
  const D = { ...json.water };
  D.grid = { ...D.grid, H: buffers.H, F: buffers.F, sea: buffers.sea, lake: buffers.lake, acc: buffers.acc, prov: buffers.prov, kind: buffers.kind };
  D.fine = { n: json.world.N, cell: json.world.cell, lake: buffers.lakeF, sea: buffers.seaF };
  const water = waterIndex(D);
  const world = { N: json.world.N, cell: json.world.cell, G: buffers.G, lake: buffers.lakeF, sea: buffers.seaF, lakes: D.lakes, deltas: json.world.deltas || [] };
  shape.setWorld(world); shape.setWater(water);
  realm_outer: { const o = { ...json.outer, H: buffers.outer }; shape.setOuter(o); json.__outer = o; }
  const realm = assemble(brief, seed, F, L, shape, water, world);
  realm.outer = json.__outer; delete json.__outer;
  realm.features = json.features; realm.timings = json.timings;
  attachNet(realm, json.net || emptyNet());
  return realm;
}

export { PROVINCES, provinceGrid };

// Realm Kit — one call makes a realm; one more rebuilds it from its data (in a worker, or a game's server).
//
//   const realm = generateRealm(brief, seed, { onStage })   brief: data/briefs/*.json (or {} for the default)
//   realm.heightAt(x, z, minWave = 2)    the ground (metres; sea level 0)
//   realm.surfaceAt(x, z, h, steep, out) biome, ground layers, water surface (js/surface.js)
//   realm.groundAt(x, z)                 the WALKED ground: the drawn triangles of the finest ground mesh (2 m)
//   realm.waterAt(x, z) → surface height or null (sea, lakes, rivers, oases)
//   realm.boatRoutes({ beam, draft, turn, margin }) → where a boat can sail (js/boats.js; cached per boat)
//   realm.L / realm.water / realm.features / realm.stats / realm.timings
//   realm.data() → { json, buffers }     everything needed to rebuild it, as JSON + typed arrays (transferable)
//   realmFromData(data)                  the same realm again, without redoing the slow parts
//
// Same brief + seed → the same realm, in any process (tests/realm.test.mjs).
import { layoutRealm, fillBrief } from './layout.js';
import { createShape } from './shape.js';
import { findWater, waterIndex } from './water.js';
import { createSurface, newSurfaceOut } from './surface.js';
import { findFeatures } from './features.js';
import { boatRoutes } from './boats.js';
import { latticeHeights } from './nodebuild.js';

export const GROUND_STEP = 2;      // the finest drawn ground spacing (m): what you walk on

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function generateRealm(brief0 = {}, seed = 1, { onStage = null } = {}) {
  const t = {}; let t0 = now();
  const stage = (name) => { const t1 = now(); t[name] = Math.round(t1 - t0); t0 = t1; onStage?.(name, t[name]); };
  const brief = fillBrief(brief0);
  const L = layoutRealm(brief, seed); stage('layout');
  const shape = createShape(L, seed);
  shape.buildMass(brief.plan); stage('mountains');
  // the broad shape on the plan grid, then eroded (js/erosion.js): the water is found on the eroded shape
  const G = shape.sampleMacro(brief.plan);
  if (brief.erosion !== false) {
    shape.erode(G, brief.erosion || {});
    for (let j = 0, n = G.n; j < n; j++) for (let i = 0; i < n; i++) G.H[j * n + i] += shape.erosionAt((i + 0.5) * G.cell, (j + 0.5) * G.cell);
  }
  stage('erosion');
  const water = findWater(shape, L, brief.plan, G); stage('water');
  shape.setWater(water);
  for (const oa of water.oases) oa.level = +(shape.macroAt(oa.x, oa.z) - 1.1).toFixed(2);
  const realm = assemble(brief, seed, L, shape, water);
  realm.features = findFeatures(realm); stage('features');
  realm.timings = t;
  return realm;
}

function assemble(brief, seed, L, shape, water) {
  const realm = { brief, seed, size: brief.size, L, shape, water, features: [], timings: {} };
  realm.heightAt = (x, z, minWave = 2) => shape.heightAt(x, z, minWave);
  realm.surfaceAt = createSurface(realm);
  realm.newSurfaceOut = newSurfaceOut;
  /** The ground exactly as the finest mesh draws it: the 2 m lattice heights, split along the same diagonal. */
  const gp = new Float64Array(4);
  realm.groundAt = (x, z) => {
    const s = GROUND_STEP, i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j;
    latticeHeights(realm, i * s, j * s, s, 2, 2, gp);          // the same (prefiltered) lattice as the ground pieces
    const h00 = gp[0], h10 = gp[1], h01 = gp[2], h11 = gp[3];
    // triangles (00, 10, 11) and (00, 11, 01) — js/nodebuild.js builds them the same way
    if (u >= v) return h00 + (h10 - h00) * u + (h11 - h10) * v;
    return h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
  /** Plan-grid height, smooth between cells (the broad shape, for quick questions). */
  const g = water.grid;
  realm.planH = (x, z) => {
    const fx = Math.max(0, Math.min(g.n - 1.001, x / g.cell - 0.5)), fz = Math.max(0, Math.min(g.n - 1.001, z / g.cell - 0.5));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = g.H, n = g.n;
    return (H[j * n + i] * (1 - u) + H[j * n + i + 1] * u) * (1 - v) + (H[(j + 1) * n + i] * (1 - u) + H[(j + 1) * n + i + 1] * u) * v;
  };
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
  realm.waterAt = (x, z) => { const h = shape.heightAt(x, z); realm.surfaceAt(x, z, h, 0, sOut); return sOut.water > h ? sOut.water : null; };
  const boatCache = new Map();
  realm.boatRoutes = (boat = {}) => { const k = JSON.stringify(boat); if (!boatCache.has(k)) boatCache.set(k, boatRoutes(realm, boat)); return boatCache.get(k); };
  realm.stats = { ...water.stats, regions: L.seeds.filter(s => s.inside).length, provinces: [...new Set(L.seeds.filter(s => s.inside).map(s => s.prov))].length, ranges: L.ranges.length, passes: L.ranges.reduce((a, r) => a + r.passes.length, 0) };
  realm.data = () => {
    const g = water.grid;
    const json = { brief, seed, L, water: { size: water.size, rivers: water.rivers, lakes: water.lakes, oases: water.oases, falls: water.falls, reaches: water.reaches, spots: water.spots, riverLakes: water.riverLakes, stats: water.stats, grid: { n: g.n, cell: g.cell, provIds: g.provIds } }, features: realm.features, timings: realm.timings, mass: { n: brief.plan } };
    const buffers = { mass: shape.massGrid, ...(shape.erosionGrid ? { ero: shape.erosionGrid } : {}), H: g.H, F: g.F, sea: g.sea, lake: g.lake, acc: g.acc, prov: g.prov, kind: g.kind };
    return { json, buffers };
  };
  return realm;
}

export function realmFromData({ json, buffers }) {
  const { brief, seed, L } = json;
  const shape = createShape(L, seed);
  shape.setMassGrid(buffers.mass, json.mass.n);
  if (buffers.ero) shape.setErosionGrid(buffers.ero, json.mass.n);
  const D = { ...json.water };
  D.grid = { ...D.grid, H: buffers.H, F: buffers.F, sea: buffers.sea, lake: buffers.lake, acc: buffers.acc, prov: buffers.prov, kind: buffers.kind };
  const water = waterIndex(D);
  shape.setWater(water);
  const realm = assemble(brief, seed, L, shape, water);
  realm.features = json.features; realm.timings = json.timings;
  return realm;
}

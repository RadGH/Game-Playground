#!/usr/bin/env node
// Larkfield — bake the valley (PLAN §5.2; helper A, A3). ONE heavy Node job: run it alone, never during browser tests.
//
//   node prototypes/larkfield/tools/bake-world.mjs [--out <dir>] [--quiet] [--check]   (--check: bake in memory, compare with disk)
//
// Reads data/world/brief.json (the pinned layout) + data/world/town.json (the House Kit settlements) and writes, into
// data/world/ (or --out):
//   map.json          bounds, grid, places, regions, roads (graded heights + era surfaces), crossings, rivers, lakes,
//                     settlements (origin, floor height), lamps, spawn points, shop doors, locked areas, `baked` (tiles)
//   places.json       Larkfield place ids → { name, lot, settlement, door, interior?, spots: { spot → anchor id |
//                     interior:<spot> }, anchors: { id → { at, facing, type, name } } }  (schedules + shops name these)
//   towns.json        per settlement: origin, floor y, lots, every collider box in world metres (what walk.js collides
//                     with — the same numbers the House Kit draws, lessons rule 22)
//   state-layer.json  every project site: kind, project, where, the piece and its params, what it blocks while `before`,
//                     its looks; the locked areas (polygons) and the crossing's bridge description
//   tiles/<tx>_<tz>.wbt   World Build's WBT1 tiles (worldbuild/js/export.js writeTile): height 2 m, water, water kind,
//                     biome 4 m, region / level / forest 8 m
//   scatter/<tx>_<tz>.json  trees, shrubs, deadwood, rocks, solid props (+ a thinned list of small props) and colliders
//   nav/<tx>_<tz>.bin  a 128 × 128 walk grid (2 m: 0 blocked, 1 ground, 2 road, 3 shallow water, 4 deep water, 5 steep)
//   nav/roads.json    the road graph (nodes + edges with lengths) for NPC paths between regions
//   hash.json         a short hash of every file (cache-busting)
// Same inputs → the same bytes (no Math.random, no clock; numbers rounded). Pure kits only: worldbuild (noise, tile
// format), netkit (surfaces), housekit (planSettlement, bridges), biomekit (planRegion) — the game never runs them.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeNoise2D, fbm, hashStr, makeRng } from '../../../worldgen/js/noise.js';
import { writeTile } from '../../../worldbuild/js/export.js';
import { planSettlement } from '../../../housekit/js/settlement.js';
import { describeBridge } from '../../../housekit/js/describe.js';
import { tradePropBoxes, TRADE_PROPS } from '../../../housekit/js/trades.js';
import { surfaceFor, SURFACES } from '../../../netkit/js/surfaces.js';
import { planRegion, planBiome } from '../../../biomekit/js/plan.js';
import { planOrchard } from '../../../treekit/js/orchard.js';
import { createPlaces } from '../js/world/places.js';
import { createNav, joinGraph } from '../js/world/nav.js';

const t0 = performance.now();
const args = process.argv.slice(2), quiet = args.includes('--quiet');
const HERE = new URL('../', import.meta.url);
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1].replace(/\\/g, '/').replace(/\/?$/, '/') : new URL('data/world/', HERE).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const J = u => JSON.parse(readFileSync(new URL(u, HERE), 'utf8'));
const JK = u => JSON.parse(readFileSync(new URL('../../../' + u, import.meta.url), 'utf8'));
const BRIEF = J('data/world/brief.json'), TOWN = J('data/world/town.json');
const S = JK('housekit/data/styles.json'), PRESETS = JK('housekit/data/settlements.json');
const log = (...a) => { if (!quiet) console.log(...a); };
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);

// ------------------------------------------------------------------ the grid (2 m vertices; World Build's layout)
const B = BRIEF.bounds, CELL = BRIEF.cell, TILE = 256;
const NX = Math.round((B.maxX - B.minX) / CELL) + 1, NZ = Math.round((B.maxZ - B.minZ) / CELL) + 1;
const RIVERNEAR = new Uint8Array(NX * NZ), ROADMASK = new Uint8Array(NX * NZ);   // masks: near a river (22 m); road (1 = its surface, 2 = within 3 m)
const H = new Float32Array(NX * NZ), WATER = new Float32Array(NX * NZ).fill(NaN), WKIND = new Uint8Array(NX * NZ);
const vx = i => B.minX + i * CELL, vz = k => B.minZ + k * CELL;
const G = BRIEF.ground, DATUM = G.datum, seed = BRIEF.seed >>> 0;
export const WATER_KIND = { dry: 0, river: 1, lake: 2, pond: 3 };

// ------------------------------------------------------------------ geometry helpers
function segClosest(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9;
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2, 0, 1);
  return { t, d: Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t), q: [a[0] + dx * t, a[1] + dz * t] };
}
/** closest point on a polyline: { d, u (arc length), seg, t, q } */
function lineClosest(pts, p, cum) {
  let best = null;
  for (let k = 0; k < pts.length - 1; k++) { const c = segClosest(p, pts[k], pts[k + 1]); if (!best || c.d < best.d) best = { ...c, seg: k, u: cum[k] + c.t * (cum[k + 1] - cum[k]) }; }
  return best;
}
const cumOf = pts => pts.reduce((a, p, k) => (a.push(k ? a[k - 1] + Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), a), []);
function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function polyEdgeDist(P, x, z) { let d = Infinity; for (let i = 0; i < P.length; i++) d = Math.min(d, segClosest([x, z], P[i], P[(i + 1) % P.length]).d); return d; }
const ellipse = (e, x, z) => { const [rx, rz] = Array.isArray(e.radius) ? e.radius : [e.radius, e.radius]; return Math.hypot((x - e.at[0]) / rx, (z - e.at[1]) / rz); };
/** a polyline resampled every `step` metres (corners rounded by two Chaikin passes first) */
function dense(pts, step = 2, round = true) {
  let P = pts.map(p => [p[0], p[1]]);
  if (round && P.length > 2) for (let pass = 0; pass < 2; pass++) { const Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (i > 0) Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]); if (i < P.length - 2) Q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(P[P.length - 1]); P = Q; }
  const out = [P[0]];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let s = 1; s <= n; s++) out.push([a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]);
  }
  return out.map(p => [r2(p[0]), r2(p[1])]);
}

// ------------------------------------------------------------------ 1. the ground's own shape
const N1 = makeNoise2D(hashStr('larkfield-roll') ^ seed), N2 = makeNoise2D(hashStr('larkfield-detail') ^ seed);
const tl = Math.hypot(...G.tiltTo), tdir = [G.tiltTo[0] / tl, G.tiltTo[1] / tl];
function baseGround(x, z) {
  let h = DATUM + G.base + G.tilt * (x * tdir[0] + z * tdir[1]) / 100;
  h += (fbm(N1, x / 240, z / 240, { octaves: 3 }) - 0.5) * 2 * G.roll + (fbm(N2, x / 40, z / 40, { octaves: 2 }) - 0.5) * 2 * G.detail;
  for (const hl of BRIEF.hills) {
    const [sx, sz] = hl.stretch || [1, 1], d = Math.hypot((x - hl.at[0]) / sx, (z - hl.at[1]) / sz) / hl.radius;
    if (d < 1) h += hl.height * smooth(1 - d) * (0.85 + 0.15 * fbm(N2, x / 90, z / 90, { octaves: 2 }));
  }
  const e = Math.min(x - B.minX, B.maxX - x, z - B.minZ, B.maxZ - z);
  if (e < G.edge.width) h += G.edge.height * smooth(1 - e / G.edge.width);
  for (const pl of BRIEF.plateaus) if (inPoly(pl.poly, x, z)) h += pl.height * smooth(clamp(polyEdgeDist(pl.poly, x, z) / pl.scarp, 0, 1));
  return Math.max(h, DATUM + 1.2);
}
for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) H[k * NX + i] = baseGround(vx(i), vz(k));
log(`ground ${(performance.now() - t0).toFixed(0)} ms`);
const idx = (x, z) => clamp(Math.round((z - B.minZ) / CELL), 0, NZ - 1) * NX + clamp(Math.round((x - B.minX) / CELL), 0, NX - 1);
function groundAt(x, z) {            // bilinear on the 2 m grid
  const fx = clamp((x - B.minX) / CELL, 0, NX - 1.0001), fz = clamp((z - B.minZ) / CELL, 0, NZ - 1.0001), i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k, j = k * NX + i;
  return (H[j] * (1 - u) + H[j + 1] * u) * (1 - v) + (H[j + NX] * (1 - u) + H[j + NX + 1] * u) * v;
}
/** run fn(i, k, x, z) over every vertex in a world box */
function box(x0, z0, x1, z1, fn) {
  const i0 = clamp(Math.floor((x0 - B.minX) / CELL), 0, NX - 1), i1 = clamp(Math.ceil((x1 - B.minX) / CELL), 0, NX - 1);
  const k0 = clamp(Math.floor((z0 - B.minZ) / CELL), 0, NZ - 1), k1 = clamp(Math.ceil((z1 - B.minZ) / CELL), 0, NZ - 1);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) fn(i, k, vx(i), vz(k));
}

// ------------------------------------------------------------------ 2. settlements: plan, level their ground
const settlements = {};
for (const [id, s] of Object.entries(TOWN.settlements)) {
  const P = planSettlement(s.preset, S, PRESETS, { seed });
  const flat = BRIEF.flats.find(f => f.settlement === id), [ox, oz] = s.origin, pad = flat.pad.map((v, q) => v + (q % 2 ? oz : ox));
  let sum = 0, n = 0;
  box(pad[0], pad[1], pad[2], pad[3], (i, k) => { sum += H[k * NX + i]; n++; });
  settlements[id] = { id, label: s.label, origin: s.origin, P, pad, blend: flat.blend, exact: !!flat.exact, y: r2(sum / n) };
}
for (const st of Object.values(settlements)) {
  const [x0, z0, x1, z1] = st.pad, b = st.blend;
  box(x0 - b, z0 - b, x1 + b, z1 + b, (i, k, x, z) => {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d = Math.hypot(dx, dz);
    const w = d <= 0 ? 1 : smooth(clamp(1 - d / b, 0, 1)), j = k * NX + i;
    H[j] = lerp(H[j], st.y, w);
  });
}
const inPad = (x, z, grow = 0) => Object.values(settlements).find(s => x >= s.pad[0] - grow && x <= s.pad[2] + grow && z >= s.pad[1] - grow && z <= s.pad[3] + grow) || null;

// ------------------------------------------------------------------ 3. water: rivers, lakes, ponds, islands
const rivers = BRIEF.rivers.map(rv => {
  const pts = dense(rv.pts, 4), cum = cumOf(pts), L = cum[cum.length - 1];
  return { ...rv, dense: pts, cum, length: L, surfaceAt: u => DATUM + rv.from + (rv.to - rv.from) * clamp(u / L, 0, 1) };
});
for (const rv of rivers) {
  const reach = rv.width / 2 + 60;
  const xs = rv.dense.map(p => p[0]), zs = rv.dense.map(p => p[1]);
  box(Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach, (i, k, x, z) => {
    const c = lineClosest(rv.dense, [x, z], rv.cum); if (c.d > reach) return;
    const s = rv.surfaceAt(c.u), half = rv.width / 2, j = k * NX + i;
    if (c.d < half + 22) RIVERNEAR[j] = 1;
    if (c.d <= half) {
      const q = c.d / half; H[j] = Math.min(H[j], s - rv.depth * (1 - q * q) - 0.15);
      WATER[j] = s; WKIND[j] = WATER_KIND.river;
    } else {
      // banks: never under the water line (it would spill), a gentle valley up from it
      const lo = s + 0.35 + Math.min(rv.bank, (c.d - half) * 0.6), hi = s + rv.bank + (c.d - half) * 0.22;
      if (!inPad(x, z)) H[j] = clamp(H[j], lo, Math.max(lo, hi));
      else H[j] = Math.max(H[j], lo);
    }
  });
}
const lakeLevel = l => l.level === 'river' ? (() => { const rv = rivers[0], c = lineClosest(rv.dense, l.at, rv.cum); return rv.surfaceAt(c.u); })()
  : l.level === 'ground' ? groundAt(...l.at) - 0.35 : DATUM + l.level;
const lakes = BRIEF.lakes.map(l => ({ ...l, surface: r2(lakeLevel(l)) }));
for (const l of lakes) {
  const [rx, rz] = l.radius, sh = l.shore;
  box(l.at[0] - rx - sh, l.at[1] - rz - sh, l.at[0] + rx + sh, l.at[1] + rz + sh, (i, k, x, z) => {
    const e = ellipse(l, x, z), j = k * NX + i;
    const wob = 1 + 0.06 * (fbm(N2, x / 60, z / 60, { octaves: 2 }) - 0.5) * 2;
    if (e <= wob) {
      const q = e / wob; H[j] = Math.min(H[j], l.surface - 0.2 - l.depth * smooth(1 - q));
      WATER[j] = l.surface; WKIND[j] = l.id === 'stillwater' ? WATER_KIND.lake : WATER_KIND.pond;
    } else {
      const d = (e - wob) * Math.min(rx, rz);        // metres past the shore (roughly)
      if (d < sh && Number.isNaN(WATER[j])) H[j] = clamp(H[j], l.surface + 0.3 + d * 0.05, l.surface + 0.3 + d * 0.35);
    }
  });
}
for (const is of BRIEF.islands) {
  const l = lakes.find(q => q.id === is.in);
  box(is.at[0] - is.radius[0], is.at[1] - is.radius[1], is.at[0] + is.radius[0], is.at[1] + is.radius[1], (i, k, x, z) => {
    const e = ellipse(is, x, z), j = k * NX + i; if (e > 1) return;
    const top = l.surface + is.height * smooth(clamp((1 - e) / 0.35, 0, 1)) + (e < 0.95 ? 0.3 : -0.4);
    H[j] = top; if (top > l.surface + 0.05) { WATER[j] = NaN; WKIND[j] = 0; }
  });
}
log(`water ${(performance.now() - t0).toFixed(0)} ms`);

// ------------------------------------------------------------------ 4. roads: graded, stamped into the ground; crossings
const TIER = { highway: { width: 7, grade: 0.07 }, road: { width: 5, grade: 0.1 }, track: { width: 3.5, grade: 0.14 }, path: { width: 2, grade: 0.22 } };
const wetAt = (x, z) => !Number.isNaN(WATER[idx(x, z)]);
const roads = BRIEF.roads.filter(r => r.id).map(r => ({ ...r, width: TIER[r.tier].width, grade: TIER[r.tier].grade, dense: dense(r.pts, 2) }));
// crossings: the run of a road over water becomes a bridge; its ends sit 3 m back on the banks
const crossings = [];
for (const c of BRIEF.crossings) {
  const rd = roads.find(r => r.id === c.road), P = rd.dense;
  const wet = P.map(p => wetAt(...p) || (lineClosest(rivers[0].dense, p, rivers[0].cum).d < rivers[0].width / 2 + 1));
  const i0 = wet.indexOf(true), i1 = wet.lastIndexOf(true);
  const a = Math.max(0, i0 - 2), b = Math.min(P.length - 1, i1 + 2);
  const ya = groundAt(...P[a]), yb = groundAt(...P[b]), rv = rivers.find(q => q.id === c.river), u = lineClosest(rv.dense, P[(a + b) >> 1], rv.cum).u;
  const y = r2(Math.max(ya, yb, rv.surfaceAt(u) + 1.4));
  const spec = { a: P[a], b: P[b], y, kind: c.kind, width: rd.width + 1.6, base: r2(rv.surfaceAt(u) - rv.depth) };
  crossings.push({ id: c.id, name: c.name, road: c.road, river: c.river, project: c.project, state: c.state, ia: a, ib: b, spec, deck: [[...P[a], y], [...P[b], y]], surface: r2(rv.surfaceAt(u)) });
}
// grade in dependency order: a road whose end lands on another road is graded after it (that end takes its height)
const endsOn = rd => roads.filter(o => o !== rd && [rd.dense[0], rd.dense[rd.dense.length - 1]].some(e => lineClosest(o.dense, e, cumOf(o.dense)).d < 2));
const order = [], left = [...roads];
while (left.length) { const i = Math.max(0, left.findIndex(rd => endsOn(rd).every(o => order.includes(o)))); order.push(left.splice(i, 1)[0]); }
for (const rd of order) {
  const P = rd.dense, n = P.length, ds = 2;
  const pin = new Array(n).fill(null);
  P.forEach((p, i) => { const s = inPad(p[0], p[1], -0.5); if (s) pin[i] = s.y; });
  for (const c of crossings.filter(c => c.road === rd.id)) for (let i = c.ia; i <= c.ib; i++) pin[i] = c.spec.y;
  // where two roads meet, the later one takes the earlier one's height there
  for (const o of roads) { if (o === rd || !o.y) continue; for (const e of [0, n - 1]) { const c = lineClosest(o.dense, P[e], cumOf(o.dense)); if (c.d < 2) pin[e] = o.y[Math.min(o.y.length - 1, Math.round(c.u / 2))]; } }
  // start from the ground smoothed over ~20 m, then relax under the grade with the pins held
  let y = P.map(p => groundAt(...p));
  const sm = y.map((_, i) => { let s = 0, m = 0; for (let q = Math.max(0, i - 5); q <= Math.min(n - 1, i + 5); q++) { s += y[q]; m++; } return s / m; });
  // both ends are held too: at a settlement's pad height when the end meets its pad, else on the ground there
  for (const e of [0, n - 1]) if (pin[e] == null) { const s = inPad(P[e][0], P[e][1], 3); pin[e] = s ? s.y : sm[e]; }
  y = sm.map((v, i) => pin[i] ?? v);
  for (let it = 0; it < 400; it++) {
    let moved = 0;
    for (const dir of [1, -1]) for (let s = dir > 0 ? 1 : n - 2; s >= 0 && s < n; s += dir) {
      if (pin[s] != null) continue;
      const prev = y[s - dir], lim = rd.grade * ds * 0.98, v = clamp(y[s], prev - lim, prev + lim);
      if (v !== y[s]) { moved++; y[s] = v; }
    }
    if (!moved) break;
  }
  rd.y = y.map(r2);
  rd.surface = rd.surface || surfaceFor(rd.tier, { inTown: false });
}
const best = new Map();      // each vertex takes the height of its NEAREST road segment (any road)
// stamp: the road's width + 0.6 m exactly at its height, a 4 m shoulder easing back to the ground; not on decks
for (const rd of roads) {
  const P = rd.dense, half = rd.width / 2 + 0.6, sh = 4;
  const onDeck = i => crossings.some(c => c.road === rd.id && i > c.ia && i < c.ib);
  for (let i = 0; i < P.length - 1; i++) {
    if (onDeck(i) || onDeck(i + 1)) continue;
    const a = P[i], b = P[i + 1];
    box(Math.min(a[0], b[0]) - half - sh, Math.min(a[1], b[1]) - half - sh, Math.max(a[0], b[0]) + half + sh, Math.max(a[1], b[1]) + half + sh, (ii, kk, x, z) => {
      const c = segClosest([x, z], a, b), j = kk * NX + ii; if (c.d > half + sh) return;
      if (!Number.isNaN(WATER[j])) return;
      if (best.has(j) && best.get(j).d <= c.d) return;
      if (!best.has(j)) best.set(j, { d: c.d, h0: H[j] }); else best.get(j).d = c.d;
      const h0 = best.get(j).h0;
      const ry = lerp(rd.y[i], rd.y[i + 1], c.t);
      if (c.d <= half) H[j] = ry; else { const w = smooth(1 - (c.d - half) / sh); H[j] = lerp(h0, ry, w); }
    });
  }
}
// the road masks (avoid / nav read them instead of measuring to every road)
for (const rd of roads) {
  const P = rd.dense, half = rd.width / 2;
  for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; box(Math.min(a[0], b[0]) - half - 3, Math.min(a[1], b[1]) - half - 3, Math.max(a[0], b[0]) + half + 3, Math.max(a[1], b[1]) + half + 3, (ii, kk, x, z) => { const d = segClosest([x, z], a, b).d, j = kk * NX + ii; if (d <= half) ROADMASK[j] = 1; else if (d <= half + 3 && !ROADMASK[j]) ROADMASK[j] = 2; }); }
}
// a settlement's own streets stay on its pad (re-level the pads: roads only came in at pad height)
for (const st of Object.values(settlements)) box(st.pad[0], st.pad[1], st.pad[2], st.pad[3], (i, k) => { const j = k * NX + i; if (Number.isNaN(WATER[j])) H[j] = st.y; });
// the farm pond is carved after the farm was levelled (the farm is flat everywhere else)
for (const l of lakes.filter(l => l.level === 'ground')) {
  const [rx, rz] = l.radius;
  box(l.at[0] - rx, l.at[1] - rz, l.at[0] + rx, l.at[1] + rz, (i, k, x, z) => { const e = ellipse(l, x, z), j = k * NX + i; if (e <= 1) { H[j] = Math.min(H[j], l.surface - 0.2 - l.depth * smooth(1 - e)); WATER[j] = l.surface; WKIND[j] = WATER_KIND.pond; } });
}
log(`roads ${(performance.now() - t0).toFixed(0)} ms`);

// ------------------------------------------------------------------ 5. regions, biomes, woods
const REGIONS = ['valley', 'lark_hollow', 'coldwell', 'larkfield', 'meadows', 'haskett_wood', 'upper_meadows', 'beacon_hill', 'orchard_rise', 'stillwater', 'heron_isle', 'lake_shore', 'sawmill', 'halt'];
const BIOME_IDS = ['none', 'meadow', 'temperate_mixed', 'temperate_deciduous', 'riparian', 'orchard', 'hills', 'fen', 'boreal_taiga'];
const placeArea = id => { const a = BRIEF.places[id]?.area; return a ? (a.length === 4 && typeof a[0] === 'number' ? a : null) : null; };
const inArea = (id, x, z) => { const a = placeArea(id); return a && x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]; };
const LOCKED = BRIEF.locked.filter(l => l.id);
function regionAt(x, z) {
  const s = inPad(x, z, 6);
  if (s) return { lark_hollow: 'lark_hollow', coldwell: 'coldwell', town: 'larkfield', lakeshore: 'lake_shore', millyard: 'sawmill', halt: 'halt', beacon: 'beacon_hill' }[s.id];
  if (inPoly(LOCKED.find(l => l.id === 'heron_isle').poly, x, z) && BRIEF.islands.some(is => ellipse(is, x, z) <= 1)) return 'heron_isle';
  if (ellipse(BRIEF.lakes[0], x, z) <= 1.05) return 'stillwater';
  if (inPoly(LOCKED.find(l => l.id === 'upper_meadows').poly, x, z)) return 'upper_meadows';
  if (inPoly(LOCKED.find(l => l.id === 'haskett').poly, x, z)) return 'haskett_wood';
  if (inPoly(LOCKED.find(l => l.id === 'east_bank').poly, x, z)) return x > 440 && z > -260 ? 'orchard_rise' : 'haskett_wood';
  if (Math.hypot(x - BRIEF.hills[0].at[0], z - BRIEF.hills[0].at[1]) < BRIEF.hills[0].radius) return 'beacon_hill';
  if (inArea('meadows', x, z)) return 'meadows';
  return 'valley';
}
const lh = settlements.lark_hollow, LHF = BRIEF.places.lark_hollow.farm, lhAt = (x, z) => [x - lh.origin[0], z - lh.origin[1]];
const inRect = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
const nearRiver = (x, z) => RIVERNEAR[idx(x, z)] === 1;
function biomeAt(x, z) {
  if (wetAt(x, z)) return 'none';
  const [fx, fz] = lhAt(x, z);
  if (inRect(LHF.woodlot, fx, fz)) return 'temperate_deciduous';
  if (inPad(x, z, 4)) return 'none';
  const reg = regionAt(x, z);
  if (reg === 'heron_isle') return 'riparian';
  if (nearRiver(x, z)) return 'riparian';
  if (reg === 'haskett_wood') return z < -820 && x > 520 ? 'boreal_taiga' : 'temperate_mixed';
  if (reg === 'orchard_rise') return 'orchard';
  if (reg === 'upper_meadows' || reg === 'beacon_hill') return 'hills';
  if (reg === 'stillwater') return 'riparian';
  if (reg === 'meadows') return 'meadow';
  // the open valley: meadow with copses (a noise field decides where small woods stand)
  return fbm(N1, x / 180 + 9, z / 180 - 4, { octaves: 2 }) > 0.62 ? 'temperate_deciduous' : 'meadow';
}
const BG = { minX: B.minX, minZ: B.minZ, nx: (B.maxX - B.minX) / 4, nz: (B.maxZ - B.minZ) / 4 };
BG.ids = new Uint8Array(BG.nx * BG.nz);
for (let k = 0; k < BG.nz; k++) for (let i = 0; i < BG.nx; i++) BG.ids[k * BG.nx + i] = BIOME_IDS.indexOf(biomeAt(B.minX + i * 4 + 2, B.minZ + k * 4 + 2));
const biomeOf = (x, z) => { const i = Math.floor((x - B.minX) / 4), k = Math.floor((z - B.minZ) / 4); return i < 0 || k < 0 || i >= BG.nx || k >= BG.nz ? 'none' : BIOME_IDS[BG.ids[k * BG.nx + i]]; };
const M = { minX: B.minX, minZ: B.minZ, nx: (B.maxX - B.minX) / 8 + 1, nz: (B.maxZ - B.minZ) / 8 + 1 };
M.region = new Uint8Array(M.nx * M.nz); M.level = new Uint8Array(M.nx * M.nz); M.forest = new Float32Array(M.nx * M.nz);
for (let k = 0; k < M.nz; k++) for (let i = 0; i < M.nx; i++) {
  const x = B.minX + i * 8, z = B.minZ + k * 8, b = biomeOf(x, z);
  M.region[k * M.nx + i] = REGIONS.indexOf(regionAt(x, z));
  M.forest[k * M.nx + i] = b === 'temperate_mixed' || b === 'boreal_taiga' ? 0.9 : b === 'temperate_deciduous' ? 0.7 : b === 'orchard' ? 0.4 : b === 'riparian' ? 0.3 : 0.05;
}
log(`biomes ${(performance.now() - t0).toFixed(0)} ms`);

// ------------------------------------------------------------------ 6. scatter (Biome Kit), the farm's oak, thickets on locked edges
const roadNear = (x, z, pad) => { const m = ROADMASK[idx(x, z)]; return pad > 0 ? m > 0 : m === 1; };
const bridgeNear = (x, z, pad) => crossings.some(c => segClosest([x, z], c.spec.a, c.spec.b).d < c.spec.width / 2 + pad);
const siteBoxes = [];                       // world colliders of every state-layer site piece (no scatter on them)
// orchard rows (round 3, Tree Kit planOrchard): planted instead of scatter inside their block
const orchards = (BRIEF.orchards || []).map(o => ({ ...o, plan: planOrchard({ at: o.at, yaw: o.yaw || 0, rows: o.rows, length: o.length, rowGap: o.rowGap, seed: o.seed ?? 1, hedge: o.hedge || null }) }));
const inOrchard = (x, z, pad = 4) => orchards.some(o => { const b = o.plan.box, c = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = x - b.at[0], dz = z - b.at[1]; return Math.abs(dx * c - dz * sn) < b.w / 2 + pad && Math.abs(dx * sn + dz * c) < b.d / 2 + pad; });
function avoid(x, z) {
  if (wetAt(x, z) || wetAt(x + 2, z) || wetAt(x - 2, z) || wetAt(x, z + 2) || wetAt(x, z - 2)) return true;
  const [fx, fz] = lhAt(x, z);
  if (inRect([-131, -111, 131, 111], fx, fz)) return !inRect([LHF.woodlot[0] + 2, LHF.woodlot[1] + 2, LHF.woodlot[2] - 2, LHF.woodlot[3] - 2], fx, fz);   // the farm stays open, but its woodlot
  if (inPad(x, z, 3)) return true;
  if (inOrchard(x, z)) return true;
  if (roadNear(x, z, 2.5) || bridgeNear(x, z, 3)) return true;
  if (siteBoxes.some(b => Math.hypot(x - b.at[0], z - b.at[1]) < Math.hypot(b.w, b.d) / 2 + 2)) return true;
  return false;
}
/** Tree Kit sizes stretched to Larkfield's rule 74: a grown tree 18-27 m (10-15× a 1.8 m person), giants above */
function bigTree(t, rng) {
  if (t.state === 'sapling' || t.state === 'young' || t.state === 'dead') return t;
  const want = t.giant ? Math.max(t.h, 32 + rng() * 14) : Math.max(t.h, 18 + rng() * 9), k = want / t.h;
  return { ...t, h: want, scale: r3((t.scale || 1) * k) };
}
const TILES = [];
for (let tx = Math.floor(B.minX / TILE); tx * TILE < B.maxX; tx++) for (let tz = Math.floor(B.minZ / TILE); tz * TILE < B.maxZ; tz++) TILES.push([tx, tz]);
const scatter = new Map();
const rt = v => Math.round(v * 100) / 100;
for (const [tx, tz] of TILES) {
  const x0 = tx * TILE, z0 = tz * TILE;
  const P = planRegion({ biomeAt: biomeOf, bounds: [x0, z0, x0 + TILE, z0 + TILE], seed: (seed * 7919 + (tx + 50) * 131 + (tz + 50)) >>> 0, groundAt, avoid, density: 1, blend: 8 });
  const rng = makeRng(hashStr(`trees ${tx} ${tz}`) ^ seed);
  const trees = P.trees.map(t => bigTree(t, rng));
  const colliders = P.colliders.map(c => { if (c.kind !== 'tree') return c; const t = trees.find(q => q.x === c.x && q.z === c.z); return t ? { ...c, r: c.r * (t.h / c.h), h: t.h } : c; });
  scatter.set(`${tx}_${tz}`, { trees, shrubs: P.shrubs, deadwood: P.deadwood, rocks: P.rocks, props: P.props, colliders });
}
// the farm's old oak and Coldwell's: one ancient tree each
const addTree = (x, z, t) => { const key = `${Math.floor(x / TILE)}_${Math.floor(z / TILE)}`, sc = scatter.get(key); sc.trees.push({ id: 'oak', x, z, y: r2(groundAt(x, z) - 0.04), rot: 1.2, state: 'ancient', h: t.h, scale: t.scale, giant: true, b: 'meadow', ...t.extra }); sc.colliders.push({ x, z, r: t.r, h: t.h, kind: 'tree', of: 'oak' }); };
addTree(lh.origin[0] + LHF.oak[0], lh.origin[1] + LHF.oak[1], { h: 30, scale: 1.8, r: 1.5, extra: { name: 'the old oak' } });
// the farm's woodlot (PLAN §5.1: ~60 trees on the east edge): planted thicker than the open-valley copses
{
  const wl = LHF.woodlot, x0 = lh.origin[0] + wl[0], z0 = lh.origin[1] + wl[1], x1 = lh.origin[0] + wl[2], z1 = lh.origin[1] + wl[3];
  const keep = (x, z) => x > x0 + 2 && x < x1 - 2 && z > z0 + 2 && z < z1 - 2;
  const P = planBiome('temperate_deciduous', { size: Math.max(x1 - x0, z1 - z0), center: [(x0 + x1) / 2, (z0 + z1) / 2], seed: seed ^ 0x5eed, groundAt, density: 3, keep });
  const rng = makeRng(hashStr('woodlot') ^ seed);
  for (const t0 of P.trees) {
    if (!keep(t0.x, t0.z)) continue;
    const sc = scatter.get(`${Math.floor(t0.x / TILE)}_${Math.floor(t0.z / TILE)}`);
    if (sc.trees.some(q => Math.hypot(q.x - t0.x, q.z - t0.z) < 4)) continue;
    const c0 = P.colliders.find(c => c.x === t0.x && c.z === t0.z), t = bigTree(t0, rng);
    sc.trees.push(t); if (c0) sc.colliders.push({ ...c0, r: c0.r * (t.h / c0.h), h: t.h });
  }
}
for (const o of orchards) {
  for (const t of o.plan.trees) { const sc = scatter.get(`${Math.floor(t.x / TILE)}_${Math.floor(t.z / TILE)}`); if (!sc) continue; (t.hedge ? sc.shrubs : sc.trees).push({ id: t.id, x: t.x, z: t.z, y: r2(groundAt(t.x, t.z) - 0.04), rot: t.rot, state: t.state, h: t.h, scale: t.scale, b: 'orchard' }); }
  for (const c of o.plan.colliders) { const sc = scatter.get(`${Math.floor(c.x / TILE)}_${Math.floor(c.z / TILE)}`); if (sc) sc.colliders.push(c); }
}
// thickets: every dry stretch of a locked area's edge (but the road through it, where its barrier stands)
for (const L of LOCKED) {
  const P = L.poly, rng = makeRng(hashStr('thicket ' + L.id) ^ seed);
  for (let e = 0; e < P.length; e++) {
    const a = P[e], b = P[(e + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < len; s += 5) {
      const x = a[0] + (b[0] - a[0]) * s / len, z = a[1] + (b[1] - a[1]) * s / len;
      if (x <= B.minX + 4 || x >= B.maxX - 4 || z <= B.minZ + 4 || z >= B.maxZ - 4) continue;
      if (wetAt(x, z) || roadNear(x, z, 3) || inPad(x, z, 2) || bridgeNear(x, z, 4)) continue;
      if (L.edge === 'scarp') continue;                  // the plateau's cliff is the edge
      const key = `${Math.floor(x / TILE)}_${Math.floor(z / TILE)}`, sc = scatter.get(key); if (!sc) continue;
      const id = rng() < 0.5 ? 'oak' : 'spruce', h = 18 + rng() * 8, r = 0.7 + rng() * 0.3;
      sc.trees.push({ id, x: rt(x), z: rt(z), y: r2(groundAt(x, z) - 0.04), rot: rt(rng() * 6.28), state: 'mature', h: rt(h), scale: 1, b: 'thicket' });
      sc.colliders.push({ x: rt(x), z: rt(z), r: rt(r), h: rt(h), kind: 'tree', of: id });
      const ox = x + (rng() - 0.5) * 3, oz = z + (rng() - 0.5) * 3;
      sc.shrubs.push({ id: 'bramble', x: rt(ox), z: rt(oz), y: r2(groundAt(ox, oz) - 0.04), rot: rt(rng() * 6.28), state: 'mature', h: rt(2 + rng()), b: 'thicket' });
      sc.colliders.push({ x: rt(ox), z: rt(oz), r: 1.1, h: 2.4, kind: 'shrub', of: 'bramble' });
    }
  }
}
log(`scatter ${(performance.now() - t0).toFixed(0)} ms`);

// ------------------------------------------------------------------ 7. state layer sites (placed in the world)
const W2 = (st, p) => [r3(st.origin[0] + p[0]), r3(st.origin[1] + p[1])];
const stateLayer = { _doc: 'Baked by tools/bake-world.mjs (helper A, A3) from brief.json sites + locked areas. A save keeps only { open: [site ids], looks: { site: state } } (§2.23). kind barrier: `boxes` block walk + drive while before; crossing: the bridge `bridge` (House Kit description; broken while before) — `deckOpen` false until its project; look: `piece` + params change (`looks.before` / `looks.after`). `locked`: polygons nobody may enter until `project` is done (js/world/state-layer.js).', sites: {}, locked: [] };
for (const [id, s] of Object.entries(BRIEF.sites)) {
  if (id.startsWith('_')) continue;
  const site = { id, project: s.project, kind: s.kind, name: s.name, piece: s.piece, looks: ['before', 'scaffold', 'after'] };
  if (s.kind === 'crossing') {
    const c = crossings.find(q => q.id === s.crossing);
    site.at = [r3((c.spec.a[0] + c.spec.b[0]) / 2), r3((c.spec.a[1] + c.spec.b[1]) / 2)]; site.crossing = c.id;
    site.bridge = { before: { ...c.spec, broken: true }, after: { ...c.spec } };
    const Bb = describeBridge({ ...c.spec, broken: true }, S);
    site.boxes = Bb.boxes.filter(b => b.kind === 'bridge barrier').map(b => ({ ...b, at: b.at.map(r3) }));
    site.blocks = { walk: true, drive: true }; site.deck = c.deck;
  } else if (s.settlement) {
    const st = settlements[s.settlement];
    if (s.lot) {
      const h = st.P.layout.houses.find(q => q.house.id === s.lot).house;
      const front = [h.at[0] - Math.sin(h.facing) * (h.d / 2), h.at[1] - Math.cos(h.facing) * (h.d / 2)];
      site.at = W2(st, front); site.yaw = r3(h.facing); site.house = s.lot; site.params = { w: h.w };
      if (s.piece === 'leaky-roof') { site.piece = null; site.houseLook = { before: { roofKind: 'barrel-worn' }, after: { roofKind: 'barrel' } }; }
    } else { site.at = W2(st, s.at); site.yaw = s.yaw || 0; }
    site.y = st.y;
    if (s.piece === 'flower-clock') site.params = { before: { look: 'bare' }, after: { look: 'planted' } };
    if (s.piece === 'radio-mast') site.params = { before: { look: 'old' }, after: { look: 'new' } };
    site.blocks = { walk: false, drive: false };
    if (site.piece && !['boarded'].includes(site.piece)) site.boxes = (tradePropBoxes({ kind: site.piece, at: site.at, facing: site.yaw }, site.y) || []).map(b => ({ ...b, at: b.at.map(r3) }));
  } else {
    site.at = s.at; site.yaw = s.yaw || 0; site.y = r2(groundAt(...s.at));
    site.boxes = (tradePropBoxes({ kind: s.piece, at: s.at, facing: site.yaw }, site.y) || []).map(b => ({ ...b, at: b.at.map(r3) }));
    site.blocks = { walk: s.kind === 'barrier', drive: s.kind === 'barrier' };
  }
  // round 3 (A10): the three looks — what stands before, the scaffold of the build days, what stands after — and the
  // colliders of each (js/world/state-layer.js blocks with the current look's boxes and lists its pieces to draw)
  {
    const LK = s.looks || {}, st = s.settlement ? settlements[s.settlement] : null, frame = p => (st ? W2(st, p) : p);
    const spec = (q, fallback) => q === null ? null : q ? { piece: q.piece, at: q.at ? frame(q.at) : site.at, yaw: r3(q.yaw ?? site.yaw ?? 0), params: q.params || {} } : fallback;
    const before = spec(LK.before, site.piece && s.kind !== 'crossing' ? { piece: site.piece, at: site.at, yaw: site.yaw || 0, params: site.params?.before ?? (site.params?.after ? {} : site.params || {}) } : null);
    const after = spec(LK.after, site.piece && site.params?.after ? { piece: site.piece, at: site.at, yaw: site.yaw || 0, params: site.params.after } : null);
    const pbox = q => q ? (tradePropBoxes({ kind: q.piece, at: q.at, facing: q.yaw, ...q.params }, site.y) || []).map(b => ({ ...b, at: b.at.map(r3) })) : [];
    // the scaffold: round the building (lot sites), else round the piece it builds (its colliders' extent in its own frame)
    let scaffold = null;
    const lotH = s.lot && st ? st.P.layout.houses.find(q => q.house.id === s.lot)?.house : null;
    if (s.interior || LK.scaffold === false) scaffold = null;          // an inside job, or pieces set out without one (lamps, tables)
    else if (lotH) scaffold = { piece: 'scaffold', at: W2(st, lotH.at), yaw: r3(lotH.facing), params: { w: lotH.w, d: lotH.d, h: Math.min(9, (lotH.storeys || 1) * 3 + 1.5) } };
    else {
      const q = after || before;
      if (q && s.kind !== 'barrier' && TRADE_PROPS[q.piece]) {
        const k = TRADE_PROPS[q.piece](() => 0.5, q.params);
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = 0;
        for (const b of k.boxes) { const c = Math.abs(Math.cos(b.yaw)), sn = Math.abs(Math.sin(b.yaw)), hw = (b.w * c + b.d * sn) / 2, hd = (b.w * sn + b.d * c) / 2; x0 = Math.min(x0, b.x - hw); x1 = Math.max(x1, b.x + hw); z0 = Math.min(z0, b.z - hd); z1 = Math.max(z1, b.z + hd); top = Math.max(top, b.h); }
        if (Number.isFinite(x0)) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cs = Math.cos(q.yaw), sn = Math.sin(q.yaw); scaffold = { piece: 'scaffold', at: [r3(q.at[0] + cx * cs + cz * sn), r3(q.at[1] - cx * sn + cz * cs)], yaw: q.yaw, params: { w: r2(Math.max(1.5, x1 - x0)), d: r2(Math.max(1.5, z1 - z0)), h: r2(Math.min(8, Math.max(3, top + 1))) } }; }
      }
    }
    site.pieces = { before, scaffold, after };
    const bb = s.kind === 'crossing' ? (site.boxes || []) : pbox(before);
    site.boxesBy = { before: bb, scaffold: s.kind === 'look' ? pbox(scaffold) : [...bb, ...pbox(scaffold)], after: s.kind === 'crossing' ? [] : pbox(after) };
    if (s.interior) site.interior = s.interior;
    if (s.settlement) site.settlement = s.settlement;
  }
  stateLayer.sites[id] = site;
  for (const k of ['before', 'scaffold', 'after']) siteBoxes.push(...site.boxesBy[k]);
  if (site.boxes) siteBoxes.push(...site.boxes);
}
for (const L of LOCKED) stateLayer.locked.push({ id: L.id, name: L.name, project: L.project, site: L.site, edge: L.edge, poly: L.poly });
// scatter must keep off every site (a site added after its tile was planned: drop what stands on it)
for (const sc of scatter.values()) {
  const off = q => !siteBoxes.some(b => Math.hypot(q.x - b.at[0], q.z - b.at[1]) < Math.hypot(b.w, b.d) / 2 + 1.5);
  for (const k of ['trees', 'shrubs', 'deadwood', 'rocks', 'props', 'colliders']) sc[k] = sc[k].filter(off);
}

// piers (round 3): a settlement prop of kind 'pier' is a deck you walk out over the water (walk.js decks, like a bridge)
const piers = [];
for (const [sid, sp] of Object.entries(TOWN.settlements)) for (const [kind, at, facing = 0, extra = {}] of sp.preset.props || []) if (kind === 'pier') {
  const st = settlements[sid], a = [st.origin[0] + at[0], st.origin[1] + at[1]], L = extra.len || 24, dir = [-Math.sin(facing), -Math.cos(facing)];
  const y = r2(groundAt(...a) + (extra.deck ?? 0.9)), b = [a[0] + dir[0] * L, a[1] + dir[1] * L];
  piers.push({ id: sid + '_pier', settlement: sid, deck: [[r2(a[0]), r2(a[1]), y], [r2(b[0]), r2(b[1]), y]], width: 2.6, end: [r2(a[0] + dir[0] * (L - 2.4)), r2(a[1] + dir[1] * (L - 2.4))] });
}
const onPier = (x, z) => piers.find(p => { const [[ax, az], [bx, bz]] = p.deck, L = Math.hypot(bx - ax, bz - az), u = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, v = Math.abs(-(x - ax) * (bz - az) + (z - az) * (bx - ax)) / L; return u >= 0 && u <= L && v <= p.width / 2; });
// ------------------------------------------------------------------ 8. places.json, towns.json, map.json
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const places = { _doc: 'Baked by tools/bake-world.mjs (helper A, A3) from the House Kit settlements (data/world/town.json): Larkfield place id → { name, settlement, lot, door (anchor id), interior? (data/interiors/<id>.json), spots: { spot → anchor id | "interior:<spot>" }, anchors: { anchor id → { at: [x, z] world, facing, type, name, hours? } } }. Schedules name "place:spot" (a bare place = its door); js/world/places.js resolves a spot to a world point.' };
// the furnished buildings: settlement:lot (or lot) → data/interiors/<id>.json (its size must equal the House Kit building's)
const INTERIOR = { 'lark_hollow:farmhouse': 'farmhouse', 'coldwell:farmhouse': 'coldwell_farmhouse', 'general-store': 'general_store', 'feed-store': 'feed_seed',
  // round 3 (A9): every closed town building (open-fronted workshops, barns and sheds stay solid: their keepers meet you at the bay)
  'post-office': 'post_office', kettle: 'kettle', bakery: 'bakery', library: 'library', tailor: 'tailor', clinic: 'clinic', 'market-hall': 'market_hall',
  'council-hall': 'council', inn: 'inn', 'dance-hall': 'dance_hall', chapel: 'chapel', creamery: 'creamery', nursery: 'nursery', school: 'school',
  'tackle-shop': 'tackle', 'halt:halt': 'halt', 'radio-shack': 'radio_shack', 'ranger-hut': 'ranger_hut',
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ['town:home-' + n, 'home_' + n])) };
const PLACE_ALIAS = { 'post-office': 'post_office', 'council-hall': 'council', 'general-store': 'general_store', 'feed-store': 'feed_seed', 'feed-pens': 'pens', 'market-hall': 'market_hall', 'dance-hall': 'dance_hall', 'building-yard': 'building_yard', 'tackle-shop': 'tackle', 'old-barn': 'old_barn', 'radio-shack': 'radio_shack', garage: 'pikes' };
const SETTLEMENT_PLACE = { lark_hollow: 'lark_hollow', coldwell: 'coldwell', town: 'square', lakeshore: 'lake_shore', millyard: 'millyard', halt: 'halt_yard', beacon: 'beacon_hill' };
const anchorOut = (st, a) => ({ at: W2(st, a.at), facing: r3(a.facing), type: a.type, name: a.name, ...(a.hours ? { hours: a.hours } : {}), ...(a.vehicle ? { vehicle: a.vehicle } : {}), ...(a.plot ? { plot: { ...a.plot, at: W2(st, a.plot.at) } } : {}), ...(a.route ? { route: a.route.map(p => W2(st, p)) } : {}) });
// both farmsteads come from the same preset, so their anchor ids are the same ("farmhouse.farmhouse-door"): Coldwell's take
// a 'coldwell.' prefix (round 1 sent Ezra home to Lark Hollow's door)
for (const st of Object.values(settlements)) if (st.id === 'coldwell') for (const a of st.P.anchors) a.id = 'coldwell.' + a.id;
for (const st of Object.values(settlements)) {
  const P = st.P;
  // the settlement itself is a place: its open anchors (no lot) are its spots
  const sp = SETTLEMENT_PLACE[st.id], open = P.anchors.filter(a => !a.lot || !P.lots.some(l => l.id === a.lot && !l.auto));
  places[sp] = { name: st.label, settlement: st.id, lot: null, door: null, spots: {}, anchors: {} };
  for (const a of open) { places[sp].anchors[a.id] = anchorOut(st, a); places[sp].spots[slug(a.name)] = a.id; }
  for (const lot of P.lots) {
    if (lot.auto) continue;
    const id = st.id === 'coldwell' ? 'coldwell_' + slug(lot.id) : PLACE_ALIAS[lot.id] || slug(lot.id), mine = P.anchors.filter(a => a.lot === lot.id);
    const door = mine.find(a => a.type === 'door' || a.type === 'home');
    const pl = { name: lot.label, settlement: st.id, lot: lot.id, role: lot.role, door: door?.id || null, ...(lot.hours ? { hours: lot.hours } : {}), spots: {}, anchors: {} };
    const iid = INTERIOR[st.id + ':' + lot.id] || INTERIOR[lot.id]; if (iid) pl.interior = iid;
    for (const a of mine) { pl.anchors[a.id] = anchorOut(st, a); pl.spots[a.type === 'door' || a.type === 'home' ? 'door' : slug(a.name)] = a.id; }
    places[id] = pl;
  }
}
// spots schedules already name (PLAN §2.18 examples) that are not anchors: interior spots and settlement spots
const addSpot = (place, spot, ref) => { if (places[place] && !places[place].spots[spot]) places[place].spots[spot] = ref; };
addSpot('post_office', 'counter', 'interior:counter'); addSpot('post_office', 'flat', 'interior:upstairs');
addSpot('kettle', 'booth_1', 'interior:booth_1'); addSpot('kettle', 'booth_2', 'interior:booth_2'); addSpot('kettle', 'counter', 'interior:counter');
addSpot('general_store', 'counter', 'interior:counter'); addSpot('feed_seed', 'counter', 'interior:counter');
addSpot('council', 'chair', 'interior:chair'); addSpot('chapel', 'choir', 'interior:choir'); addSpot('library', 'tea', 'interior:tea');
addSpot('inn', 'fireside', 'interior:fireside'); addSpot('farmhouse', 'bed', 'interior:bed'); addSpot('farmhouse', 'stove', 'interior:stove');
const firstOf = (place, type) => Object.entries(places[place].anchors).find(([, a]) => a.type === type)?.[0];
places.market = { name: 'Saturday market', settlement: 'town', lot: 'square', door: null, spots: { browse: firstOf('square', 'stall') }, anchors: Object.fromEntries(Object.entries(places.square.anchors).filter(([, a]) => a.type === 'stall' || a.type === 'water')) };
addSpot('square', 'flower_bed', Object.entries(places.square.anchors).find(([, a]) => /flower clock/i.test(a.name))?.[0]);
addSpot('coldwell', 'yard', Object.keys(places.coldwell.anchors).find(k => /farmyard/.test(k)));
addSpot('coldwell', 'field', Object.keys(places.coldwell.anchors).find(k => /field-gate/.test(k)));
addSpot('coldwell', 'porch', places.coldwell_farmhouse?.spots?.porch_bench || null);
addSpot('coldwell', 'barn', places.coldwell_barn?.spots?.barn_door || null);
addSpot('coldwell', 'house', places.coldwell_farmhouse?.door || null);
addSpot('lark_hollow', 'fence', Object.keys(places.lark_hollow.anchors).find(k => /east-fence/.test(k)));
// ---- the names data/schedules.json and people.json use (helper C, round 1) → these places and spots
const anchorBy = (place, re) => Object.entries(places[place]?.anchors || {}).find(([, a]) => re.test(a.name))?.[0] || null;
const alias = (id, from, extra = {}) => { places[id] = { ...places[from], spots: { ...places[from].spots, ...extra }, aliasOf: from }; };
alias('general', 'general_store', { back_room: 'interior:stock_room' });
places.general_store.spots.back_room = 'interior:stock_room';
addSpot('feed_seed', 'plot', anchorBy('nursery', /nursery beds/i));
addSpot('kettle', 'kitchen', 'interior:kitchen'); addSpot('inn', 'chess', 'interior:chess'); addSpot('bakery', 'counter', 'interior:counter');
addSpot('square', 'bench', anchorBy('council', /hall bench/i)); addSpot('square', 'rain_gauge', anchorBy('square', /rain gauge/i));
addSpot('lark_hollow', 'gate', anchorBy('lark_hollow', /mailbox/i));
places.coldwell.door = places.coldwell_farmhouse.door; places.coldwell.interior = places.coldwell_farmhouse.interior || null; places.coldwell.lot = places.coldwell_farmhouse.lot;
for (const [k, v] of [['fence', anchorBy('coldwell', /west field gate/i)], ['table', 'interior:table'], ['armchair', 'interior:armchair'], ['bed', 'interior:bed']]) addSpot('coldwell', k, v);
// townsfolk homes (people.json home = "<place>.<spot>"): the House Kit homes on Church road and the radio shack
const home = (id, from, extra = {}) => { alias(id, from, { house: places[from].door, table: 'interior:table', bed: 'interior:bed', desk: 'interior:desk', armchair: 'interior:armchair', ...extra }); };
home('mabel_house', 'home_1'); home('vance_house', 'home_2', { van: anchorBy('home_2', /driveway/i) }); home('pike_house', 'home_3');
home('otto_hut', 'radio_shack', { radio: 'interior:radio', hilltop: anchorBy('beacon_hill', /hilltop/i) });
// round 3 (A9): every furnished building's interior spots are its place's spots (the kettle's booths, the inn's darts…)
for (const [pid, p] of Object.entries(places)) if (p?.interior && existsSync(new URL('data/interiors/' + p.interior + '.json', HERE))) for (const sp of Object.keys(J('data/interiors/' + p.interior + '.json').spots || {})) addSpot(pid, sp, 'interior:' + sp);
// the homes C's people sheets asked for (C15): the Brennicks (Church road 4), Hollis's town cottage (Orchard lane 9) and
// his ranger hut at the millyard, the Holloways' rooms behind the inn's east wall, Fergus's rooms behind the tackle shop
home('brennick_house', 'home_4'); home('ranger_cottage', 'home_9');
alias('holloway_rooms', 'inn', { bed: 'interior:hol_bed', table: 'interior:hol_table', armchair: 'interior:hol_armchair', house: places.inn.door });
alias('fergus_rooms', 'tackle', { bed: 'interior:fergus_bed', table: 'interior:fergus_table', armchair: 'interior:fergus_armchair', house: places.tackle.door });
addSpot('ranger_hut', 'house', places.ranger_hut?.door); addSpot('ranger_hut', 'trail', anchorBy('ranger_hut', /trail head/i)); addSpot('sawmill', 'marking', anchorBy('sawmill', /timber marking/i));
// open-fronted workshops: the keeper stands at the bay
addSpot('pikes', 'counter', places.pikes?.door); addSpot('building_yard', 'workshop', places.building_yard?.door);
// a "home:<spot>" block lands in whoever's home place: every home has the same room spots
for (const id of ['post_office', 'coldwell', 'farmhouse']) for (const k of ['table', 'bed', 'desk', 'armchair']) addSpot(id, k, 'interior:' + k);
addSpot('post_office', 'house', places.post_office.door); addSpot('coldwell', 'house', places.coldwell.door);
// the lake (C's later schedules: pier, shore, picnic) — the pier comes with the lake shore's round-2 pieces
for (const pr of piers) { const pl = SETTLEMENT_PLACE[pr.settlement]; if (places[pl]) { places[pl].anchors['pier-end'] = { at: pr.end, y: pr.deck[0][2], facing: r3(Math.atan2(-(pr.deck[1][0] - pr.deck[0][0]), -(pr.deck[1][1] - pr.deck[0][1]))), type: 'fish', name: 'Pier end' }; places[pl].spots.pier_end = 'pier-end'; } }
alias('lake', 'lake_shore', { shore: anchorBy('lake_shore', /lake shore/i), pier: places.lake_shore.anchors['pier-end'] ? 'pier-end' : anchorBy('lake_shore', /lake shore/i), picnic: anchorBy('lake_shore', /picnic/i) });
places.lake.door = places.tackle.door;
for (const p of Object.values(places)) if (p && typeof p === 'object') for (const [k, v] of Object.entries(p.spots || {})) if (v == null) delete p.spots[k];

const towns = { _doc: 'Baked by tools/bake-world.mjs (helper A, A3): every settlement in world metres — origin, floor y (its levelled pad), lots, and every collider box (House Kit layout boxes moved by the origin: { kind, id?, at, w, d, yaw, y0, y1 }); the renderer builds the same place with hk.settlement / planSettlement from town.json at this origin.' };
for (const st of Object.values(settlements)) {
  const P = st.P, [ox, oz] = st.origin;
  towns[st.id] = {
    label: st.label, origin: st.origin, y: st.y, pad: st.pad,
    lots: P.lots.filter(l => !l.auto).map(l => ({ id: l.id, label: l.label, role: l.role, at: W2(st, l.at), facing: r3(l.facing), hours: l.hours })),
    houses: P.layout.houses.map(h => ({ id: h.house.id, at: W2(st, h.house.at), w: h.house.w, d: h.house.d, facing: r3(h.house.facing), door: h.house.door?.at ? W2(st, h.house.door.at) : null, kind: h.house.kind || null })),
    boxes: P.layout.boxes.filter(b => (b.y0 ?? 0) < 2.2).map(b => ({ kind: b.kind, ...(b.id ? { id: b.id } : {}), at: [r3(b.at[0] + ox), r3(b.at[1] + oz)], w: r3(b.w), d: r3(b.d), yaw: r3(b.yaw || 0), y0: r2((b.y0 ?? 0) + st.y), y1: r2((b.y1 ?? 2) + st.y) })),
    streets: P.layout.roads.streets.map(s => ({ id: s.id, width: s.width, pts: s.pts.map(p => W2(st, p)), surface: surfaceFor(s.tier === 'main' || s.tier === 'market' ? 'road' : s.tier === 'street' ? 'road' : 'track', { inTown: st.id === 'town' }) })),
  };
}
// ---- positions baked in (B's schedule resolver reads them as they are): place.at = its door, place.box = its building,
// spots.<spot> = { ref, at: [x, y, z], kind, facing, inside } (js/world/places.js resolves the same refs)
{
  const INTERIORS = Object.fromEntries([...new Set(Object.values(places).map(p => p?.interior).filter(Boolean))].map(id => [id, J('data/interiors/' + id + '.json')]));
  // a spot on a pier stands on its deck, not on the lake bed (onPier)
  const PL = createPlaces({ places, towns, interiors: INTERIORS, heightAt: (x, z) => onPier(x, z)?.deck[0][2] ?? groundAt(x, z) });
  for (const [pid, p] of Object.entries(places)) {
    if (pid.startsWith('_')) continue;
    const door = PL.resolve(pid); if (door) p.at = door.at.map(r2);
    else { const a0 = Object.values(p.anchors || {})[0]; if (a0) p.at = [r2(a0.at[0]), r2(onPier(...a0.at)?.deck[0][2] ?? groundAt(...a0.at)), r2(a0.at[1])]; }     // an open place (the square, a farm): its first anchor
    const h = p.lot && towns[p.settlement]?.houses.find(q => q.id === p.lot);
    if (h) { const c = Math.abs(Math.cos(h.facing)), s2 = Math.abs(Math.sin(h.facing)), hw = (h.w * c + h.d * s2) / 2, hd = (h.w * s2 + h.d * c) / 2; p.box = [r2(h.at[0] - hw), r2(h.at[1] - hd), r2(h.at[0] + hw), r2(h.at[1] + hd)]; }
    const out = {};
    for (const [spot, ref] of Object.entries(p.spots)) { const q = PL.resolve(pid, spot); out[spot] = q ? { ref, at: q.at.map(r2), kind: q.kind, facing: r3(q.facing), inside: !!q.inside, ...(q.exact === false ? { exact: false } : {}) } : { ref }; }
    p.spots = out;
  }
}
const navRoads = roads.map(r => ({ id: r.id, width: r.width, pts: r.dense.filter((_, i) => i % 5 === 0 || i === r.dense.length - 1) }));
/** every lamp the House Kit draws: street lanterns (world parts) and the lanterns on house fronts ('lantern glass'), deduped */
function lampsOf() {
  const out = [], seen = new Set();
  const push = (x, y, z, kind, st) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); if (seen.has(k)) return; seen.add(k); out.push({ at: [r2(x), r2(z)], y: r2(y), kind, settlement: st.id }); };
  for (const st of Object.values(settlements)) {
    const [ox, oz] = st.origin;
    for (const q of st.P.layout.world) if (q.tag === 'lantern' && q.p) push(q.p[0] + ox, st.y + q.p[1] + 2.2, q.p[2] + oz, 'street', st);
    for (const h of st.P.layout.houses) for (const q of h.parts) if (q.tag === 'lantern glass') {
      const H = h.house, c = Math.cos(H.facing), sn = Math.sin(H.facing), x = H.at[0] + q.p[0] * c + q.p[2] * sn, z = H.at[1] - q.p[0] * sn + q.p[2] * c;
      push(x + ox, st.y + q.p[1], z + oz, 'door', st);
    }
  }
  return out;
}
const map = {
  _doc: 'Baked by tools/bake-world.mjs (helper A, A3) from data/world/brief.json + town.json. World metres: x east, z SOUTH, y up. Read the ground with js/world/terrain.js (tiles/, WBT1).',
  id: BRIEF.id, name: BRIEF.name, seed, bounds: B, grid: { cell: CELL, biomeCell: 4, regionCell: 8 }, datum: DATUM,
  baked: { format: 'WBT1', tile: TILE, cell: CELL, verts: TILE / CELL + 1, path: 'tiles/', ext: '.wbt', biomes: BIOME_IDS, regions: REGIONS, waterKinds: WATER_KIND, tiles: TILES },
  places: Object.fromEntries(Object.entries(BRIEF.places).filter(([k]) => !k.startsWith('_')).map(([k, p]) => [k, { name: p.name, kind: p.kind, at: p.at, ...(p.area ? { area: p.area } : {}), ...(p.settlement ? { settlement: p.settlement } : {}) }])),
  farm: { id: 'lark_hollow', origin: lh.origin, y: lh.y, ...LHF },
  settlements: Object.fromEntries(Object.values(settlements).map(s => [s.id, { label: s.label, origin: s.origin, y: s.y, pad: s.pad }])),
  rivers: rivers.map(rv => ({ id: rv.id, name: rv.name, width: rv.width, depth: rv.depth, pts: rv.dense.filter((_, i) => i % 4 === 0 || i === rv.dense.length - 1), surface: rv.dense.filter((_, i) => i % 4 === 0 || i === rv.dense.length - 1).map(p => r2(rv.surfaceAt(lineClosest(rv.dense, p, rv.cum).u))) })),
  lakes: lakes.map(l => ({ id: l.id, name: l.name, at: l.at, radius: l.radius, surface: l.surface, depth: l.depth })),
  islands: BRIEF.islands,
  roads: roads.map(r => ({ id: r.id, name: r.name, tier: r.tier, width: r.width, surface: r.surface, centreLine: !!SURFACES[r.surface]?.line, pts: r.dense, y: r.y, ...(r.stop ? { stop: r.stop } : {}) })),
  crossings: crossings.map(c => ({ id: c.id, name: c.name, road: c.road, river: c.river, project: c.project, bridge: c.spec, deck: c.deck, surface: c.surface })),
  lamps: lampsOf(),
  piers: piers.map(({ id, settlement, deck, width }) => ({ id, settlement, deck, width })),
  spawn: { farm: places.lark_hollow.anchors[firstOf('lark_hollow', 'chat')]?.at, bed: 'farmhouse:bed', town: places.square.anchors[firstOf('square', 'chat')]?.at },
  shopDoors: Object.fromEntries(Object.entries(places).filter(([, p]) => p && p.door && (p.role === 'shop' || p.role === 'inn' || p.role === 'trade')).map(([k, p]) => [k, { lot: p.lot, at: p.anchors[p.door].at, facing: p.anchors[p.door].facing }])),
  locked: stateLayer.locked.map(l => ({ id: l.id, project: l.project, poly: l.poly })),
};

// ------------------------------------------------------------------ 9. nav grids + road graph
const NAV = { blocked: 0, ground: 1, road: 2, shallow: 3, deep: 4, steep: 5 };
const navTiles = new Map();
const staticBoxes = [...Object.values(towns).filter(t => t && t.boxes).flatMap(t => t.boxes)];
for (const [tx, tz] of TILES) {
  const n = TILE / 2, g = new Uint8Array(n * n), x0 = tx * TILE, z0 = tz * TILE, sc = scatter.get(`${tx}_${tz}`);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const x = x0 + i * 2 + 1, z = z0 + k * 2 + 1, j = idx(x, z), w = WATER[j];
    let v = NAV.ground;
    if (onPier(x, z)) v = NAV.ground;                      // a pier's deck (its rail and posts are colliders below)
    else if (!Number.isNaN(w)) v = w - H[j] < 0.5 ? NAV.shallow : NAV.deep;
    else {
      const hs = [groundAt(x - 1, z), groundAt(x + 1, z), groundAt(x, z - 1), groundAt(x, z + 1)];
      if (Math.max(...hs) - Math.min(...hs) > 0.6) v = NAV.steep;
      else if (roadNear(x, z, 0)) v = NAV.road;
    }
    g[k * n + i] = v;
  }
  // colliders: a cell whose centre stands inside one (grown by a person's 0.35 m) is blocked
  const mark = (cx, cz, r) => { for (let k = Math.max(0, Math.floor((cz - r - z0) / 2)); k <= Math.min(n - 1, Math.floor((cz + r - z0) / 2)); k++) for (let i = Math.max(0, Math.floor((cx - r - x0) / 2)); i <= Math.min(n - 1, Math.floor((cx + r - x0) / 2)); i++) if (Math.hypot(x0 + i * 2 + 1 - cx, z0 + k * 2 + 1 - cz) < r) g[k * n + i] = NAV.blocked; };
  for (const c of sc.colliders) mark(c.x, c.z, c.r + 0.35);
  for (const b of staticBoxes) {
    if (b.at[0] < x0 - 40 || b.at[0] > x0 + TILE + 40 || b.at[1] < z0 - 40 || b.at[1] > z0 + TILE + 40) continue;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ext = Math.hypot(b.w, b.d) / 2 + 1;
    for (let k = Math.max(0, Math.floor((b.at[1] - ext - z0) / 2)); k <= Math.min(n - 1, Math.floor((b.at[1] + ext - z0) / 2)); k++) for (let i = Math.max(0, Math.floor((b.at[0] - ext - x0) / 2)); i <= Math.min(n - 1, Math.floor((b.at[0] + ext - x0) / 2)); i++) {
      const dx = x0 + i * 2 + 1 - b.at[0], dz = z0 + k * 2 + 1 - b.at[1], lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < b.w / 2 + 0.35 && Math.abs(lz) < b.d / 2 + 0.35) g[k * n + i] = NAV.blocked;
    }
  }
  navTiles.set(`${tx}_${tz}`, g);
}
// the road graph: every valley road and settlement street as edges between nodes (shared ends / junctions join)
const nodes = [], edges = [], nodeAt = p => { let q = nodes.findIndex(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 2.5); if (q < 0) { nodes.push([r2(p[0]), r2(p[1])]); q = nodes.length - 1; } return q; };
// streets are densified (a node every ≤ 4 m) so a street ending on another street's middle finds a node there (the
// round-1 graph came in 3 pieces: church road ended mid-way along main street, whose only nodes were its two ends)
const denseLine = pts => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let s = 1; s <= n; s++) out.push([r2(a[0] + (b[0] - a[0]) * s / n), r2(a[1] + (b[1] - a[1]) * s / n)]); } return out; };
const lines = [...navRoads.map(r => ({ id: r.id, pts: r.pts })), ...Object.entries(towns).filter(([, t]) => t && t.streets).flatMap(([sid, t]) => t.streets.map(s => ({ id: sid + ':' + s.id, pts: denseLine(s.pts) })))];
for (const L of lines) for (let i = 0; i < L.pts.length - 1; i++) { const a = nodeAt(L.pts[i]), b = nodeAt(L.pts[i + 1]); if (a !== b) edges.push([a, b, r2(Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1])), L.id]); }
// junctions: a line end that lands on another line's middle gets an edge to its nearest node
// (never to a node of its own line: a densified line's next node is closer than the street it meets)
const lineNodes = new Map(lines.map(L => [L, new Set(L.pts.map(nodeAt))]));
for (const L of lines) for (const e of [L.pts[0], L.pts[L.pts.length - 1]]) { const a = nodeAt(e), own = lineNodes.get(L); let best = -1, bd = 6; nodes.forEach((p, q) => { if (q === a || own.has(q)) return; const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (d < bd) { bd = d; best = q; } }); if (best >= 0) edges.push([a, best, r2(bd), 'junction']); }
// one piece: any part still cut off joins the biggest by a walked 2 m grid path (js/world/nav.js joinGraph; 'join' edges)
const joined = joinGraph({ nodes, edges }, g => createNav({ map: { bounds: B, baked: { tile: TILE } }, graph: g, navTile: (tx, tz) => navTiles.get(`${tx}_${tz}`) || null }));
const navGraph = { _doc: 'The road graph (js/world/nav.js): nodes [x, z] world, edges [a, b, metres, line id]. Valley roads + every settlement street (densified to a node every ≤ 4 m), joined into ONE piece (edges named "join" walk the 2 m grid between pieces).', nodes: joined.nodes.map(p => [r2(p[0]), r2(p[1])]), edges: joined.edges.map(e => [e[0], e[1], r2(e[2]), e[3]]) };
log(`road graph: ${navGraph.nodes.length} nodes, ${joined.joins.length} joins`);
log(`nav ${(performance.now() - t0).toFixed(0)} ms`);

// ------------------------------------------------------------------ 10. write
const files = new Map();
const json = (o, pretty = false) => JSON.stringify(o, (k, v) => typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null) : v, pretty ? 1 : 0) + '\n';
files.set('map.json', json(map));
files.set('places.json', json(places, true));
files.set('towns.json', json(towns));
files.set('state-layer.json', json(stateLayer, true));
files.set('nav/roads.json', json(navGraph));
const Wt = { H, water: WATER, wkind: WKIND, nx: NX, nz: NZ, cell: CELL, bounds: B, T: { biomeGrid: BG }, macro: M };
for (const [tx, tz] of TILES) {
  const key = `${tx}_${tz}`;
  files.set(`tiles/${key}.wbt`, Buffer.from(writeTile(Wt, tx, tz)));
  const sc = scatter.get(key), num = v => Math.round(v * 10) / 10, KC = { tree: 't', shrub: 's', rock: 'r', prop: 'p' };
  const SMALL = 150;                                  // small non-solid props kept per tile (the rest are grass-level clutter a quality setting thins anyway)
  const small = sc.props.filter(p => !p.solid);
  files.set(`scatter/${key}.json`, json({
    trees: sc.trees.map(t => [t.id, num(t.x), num(t.z), num(t.y), num(t.rot), t.state, num(t.h), t.giant ? 1 : 0]),
    shrubs: sc.shrubs.map(t => [t.id, num(t.x), num(t.z), num(t.y), num(t.rot), t.state, num(t.h)]),
    deadwood: sc.deadwood.map(t => [t.id, num(t.x), num(t.z), num(t.y), num(t.rot), t.state, num(t.h ?? 0)]),
    rocks: sc.rocks.map(p => [p.kind, num(p.x), num(p.z), num(p.y), num(p.rot), num(p.scale), p.look, p.tone, p.solid ? 1 : 0]),
    props: sc.props.filter(p => p.solid).map(p => [p.kind, num(p.x), num(p.z), num(p.y), num(p.rot), num(p.scale), p.look, p.tone]),
    small: small.filter((_, i) => i % Math.max(1, Math.ceil(small.length / SMALL)) === 0).map(p => [p.kind, num(p.x), num(p.z), num(p.y), num(p.rot), num(p.scale), p.look]),
    colliders: sc.colliders.map(c => [num(c.x), num(c.z), Math.round(c.r * 100) / 100, num(c.h), KC[c.kind] || c.kind]),
    _fields: { trees: 'id x z y rot state h giant', shrubs: 'id x z y rot state h', rocks: 'kind x z y rot scale look tone solid', props: 'kind x z y rot scale look tone (solid)', small: 'kind x z y rot scale look (thinned, walk-through)', colliders: 'x z r h kind (t tree, s shrub, r rock, p prop)', units: 'metres to 0.1 m, rot radians to 0.1' },
  }));
  files.set(`nav/${key}.bin`, Buffer.from(navTiles.get(key)));
}
const hash = { _doc: 'Baked by tools/bake-world.mjs: a short hash per file (cache-busting: ask for file?v=<hash>).' };
for (const [k, v] of files) hash[k] = createHash('sha1').update(v).digest('hex').slice(0, 10);
files.set('hash.json', json(hash, true));
if (args.includes('--check')) {          // bake in memory and compare with what is on disk (nothing written)
  const diff = [...files].filter(([k, v]) => !existsSync(OUT + k) || !Buffer.from(v).equals(readFileSync(OUT + k))).map(([k]) => k);
  console.log(diff.length ? `differs from disk: ${diff.slice(0, 10).join(', ')}${diff.length > 10 ? ' …' : ''}` : `same bytes as on disk (${files.size} files) in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(diff.length ? 1 : 0);
}
for (const d of ['tiles', 'scatter', 'nav']) { if (existsSync(OUT + d)) rmSync(OUT + d, { recursive: true }); mkdirSync(OUT + d, { recursive: true }); }
let bytes = 0;
for (const [k, v] of files) { writeFileSync(OUT + k, v); bytes += v.length; }
log(`wrote ${files.size} files, ${(bytes / 1e6).toFixed(2)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s → ${OUT}`);

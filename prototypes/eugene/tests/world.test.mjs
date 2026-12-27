// Eugene Drive — the pure parts: the baked data, the road graph from it, the spawn on 5th & Pearl, chunk streaming,
// a square built the way the worker builds it.
//   node --test prototypes/eugene/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadWorld, loadChunk, DATA } from './helpers.mjs';
import { CHUNK, chunkOf, chunkKey, LAND, decodeLine, encodeLine, rle, unrle } from '../js/world/format.js';
import { chunkNetwork, buildChunk, groundIn, clipWays } from '../js/world/chunkbuild.js';
import { wanted, drops, squareDist } from '../js/world/streamer.js';
import { spawnPose, placeName } from '../js/world/places.js';
import { surfaceQuery } from '../../../roadkit/js/shape.js';
import { junctionGeometry } from '../../../roadkit/js/junction.js';
import { KINDS } from '../../../roadkit/js/kinds.js';
import { toLocal } from '../tools/area.mjs';
import { joinRuns, along } from '../js/world/rail.js';

const W = loadWorld();

test('bake output: the index, the grids, the squares and the size on disk are sane', () => {
  const { world, heights, land } = W;
  assert.equal(world.format, 'eugene-world/1');
  assert.equal(heights.length, world.height.w * world.height.h);
  assert.equal(land.length, world.land.w * world.land.h);
  // the area: Veneta in the west to east Eugene, ~28 × 13 km
  const B = world.bounds;
  assert.ok(B.x1 - B.x0 > 25000 && B.z1 - B.z0 > 12000, 'area ' + (B.x1 - B.x0) + ' × ' + (B.z1 - B.z0));
  const veneta = toLocal(44.0487, -123.3507);
  assert.ok(veneta[0] > B.x0 && veneta[1] > B.z0 && veneta[1] < B.z1, 'Veneta inside');
  // the ground: Eugene sits ~120-150 m up; nothing wild
  let lo = Infinity, hi = -Infinity; for (const h of heights) { lo = Math.min(lo, h / 10); hi = Math.max(hi, h / 10); }
  assert.ok(lo > 60 && hi < 800, `ground ${lo}..${hi} m`);
  assert.ok(Math.abs(W.groundAt(0, 0) - 130) < 15, 'downtown height ' + W.groundAt(0, 0));
  // every land class is known; some water and some built land
  const counts = new Map(); for (const v of land) counts.set(v, (counts.get(v) || 0) + 1);
  for (const k of counts.keys()) assert.ok(k < LAND.length, 'land class ' + k);
  // kinds are Road Kit kinds; names are strings
  for (const k of world.kinds) assert.ok(KINDS[k], 'kind ' + k);
  assert.ok(Object.keys(world.chunks).length > 1000, 'squares ' + Object.keys(world.chunks).length);
  // the committed data stays reasonable (a few tens of MB at most)
  const report = JSON.parse(readFileSync(join(DATA, 'bake-report.json'), 'utf8'));
  assert.ok(report.sizes.totalMB < 40, 'data ' + report.sizes.totalMB + ' MB');
  assert.ok(statSync(join(DATA, 'world.json')).size < 3e6);
});

test('format: lines, run lengths round-trip', () => {
  const P = [[10.1, 20.2, 130.3], [15.5, 21.1, 131], [-3.2, 40, 129.9]];
  const back = decodeLine(encodeLine(P, 3, 0, 0), 3);
  for (let i = 0; i < P.length; i++) for (let d = 0; d < 3; d++) assert.ok(Math.abs(back[i][d] - P[i][d]) < 0.051);
  const a = [0, 0, 0, 5, 5, 0, 7]; assert.deepEqual(Array.from(unrle(rle(a), a.length)), a);
});

test('spawn: 5th Avenue meets Pearl Street at the origin, in the map data', () => {
  const sp = W.world.spawn;
  assert.ok(Math.hypot(sp.x, sp.z) < 3, 'spawn at the origin: ' + sp.x + ',' + sp.z);
  assert.equal(sp.street, 'Pearl Street');
  const [i, j] = chunkOf(sp.x, sp.z), c = loadChunk(i, j);
  const names = new Set(c.roads.map(r => r.name));
  assert.ok(names.has('Pearl Street'));
  assert.ok([...names].some(n => /5th Avenue/.test(n)));
});

/** The squares round a point, built as the page builds them (network, ground, surface): a node stand-in for chunks.js. */
function nodeChunks(x, z) {
  const sq = new Map();
  for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const [i0, j0] = chunkOf(x, z), i = i0 + a, j = j0 + b, c = loadChunk(i, j); if (!c) continue;
    const nb = []; for (const [p, q] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { const n = loadChunk(i + p, j + q); if (n) nb.push(n); }
    const r = buildChunk(c, nb, { groundAt: W.groundAt, landAt: W.landAt, quality: 'low' });
    const g = (px, pz) => groundIn(r.ground, px, pz);
    const { net } = chunkNetwork(c, { groundAt: g });
    const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
    sq.set(chunkKey(i, j), { c, r, net, surface: surfaceQuery(net, g, { geos }), g });
  }
  const at = (px, pz) => sq.get(chunkKey(...chunkOf(px, pz)));
  return {
    sq,
    surfaceAt: (px, pz, y = null) => { const s = at(px, pz); return s ? s.surface.at(px, pz, y) : { y: W.groundAt(px, pz), on: 'ground' }; },
    groundAt: (px, pz) => { const s = at(px, pz); return s ? s.g(px, pz) : W.groundAt(px, pz); },
    nearestRoad(px, pz, within = 120, filter = e => e.kind !== 'path') {
      let best = null;
      for (const s of sq.values()) { const n = s.net.nearest(px, pz, best ? best.dist : within, filter); if (n && (!best || n.dist < best.dist)) { const e = s.net.edge(n.edge); best = { ...n, name: e.name, kind: e.kind, sec: e.sec }; } }
      return best;
    },
  };
}

test('road graph from the data: the downtown square has junctions with signals, every road meets its junctions', () => {
  const sp = W.world.spawn, c = loadChunk(...chunkOf(sp.x, sp.z));
  const { net, stats } = chunkNetwork(c, { groundAt: W.groundAt });
  assert.ok(stats.edges > 40, 'edges ' + stats.edges);
  const nodes = net.nodes();
  const at = nodes.filter(n => Math.hypot(n.x - sp.x, n.z - sp.z) < 3);
  assert.ok(at.length === 1 && at[0].legs >= 3, '5th & Pearl is one junction with ' + (at[0]?.legs) + ' legs');
  assert.ok(nodes.some(n => n.control === 'signal'), 'signals from the map');
  for (const e of net.edges()) {
    assert.ok([...e.ys].every(Number.isFinite), 'heights');
    const a = net.node(e.a), b = net.node(e.b);
    assert.ok(Math.hypot(e.pts[0].x - a.x, e.pts[0].z - a.z) < 0.05 && Math.hypot(e.pts.at(-1).x - b.x, e.pts.at(-1).z - b.z) < 0.05, 'ends on nodes ' + e.id);
  }
});

test('spawn pose: the car at the kerb on Pearl Street facing the traffic, you on the sidewalk beside it', () => {
  const sp = W.world.spawn, C = nodeChunks(sp.x, sp.z), P = spawnPose(C, sp);
  const road = C.nearestRoad(P.car.x, P.car.z, 20);
  assert.equal(road.name, 'Pearl Street');
  assert.ok(Math.hypot(P.car.x - sp.x, P.car.z - sp.z) < 45, 'near the junction');
  const s = C.surfaceAt(P.walker.x, P.walker.z, null);
  assert.ok(s.on === 'walk' || s.on === 'ground', 'on foot off the carriageway: ' + s.on + ' ' + s.band);
  assert.ok(Math.hypot(P.walker.x - P.car.x, P.walker.z - P.car.z) < 8, 'beside the car');
});

test('a square built like the worker builds it: finite geometry, buildings, ground pressed under the roads, trees off the roads', () => {
  const sp = W.world.spawn, C = nodeChunks(sp.x, sp.z), S = C.sq.get(chunkKey(...chunkOf(sp.x, sp.z)));
  const r = S.r;
  let verts = 0;
  for (const [, P] of r.roads) { for (const v of P.p) assert.ok(Number.isFinite(v)); verts += P.p.length / 3; }
  assert.ok(verts > 5000, 'road vertices ' + verts);
  assert.ok(r.buildings.stats.buildings > 20, 'buildings ' + r.buildings.stats.buildings);
  for (const v of r.ground.h) assert.ok(Number.isFinite(v));
  // the ground is just under the road where the road runs at grade
  let worst = 0;
  for (const e of S.net.edges()) { if (e.kind === 'path') continue; for (let k = 0; k < e.pts.length; k += 5) { if (e.kinds[k] !== 'ground' && e.kinds[k] !== 'fill' && e.kinds[k] !== 'cut') continue; const p = e.pts[k]; if (p.x < S.c.x0 + 8 || p.x > S.c.x0 + CHUNK - 8 || p.z < S.c.z0 + 8 || p.z > S.c.z0 + CHUNK - 8) continue; worst = Math.max(worst, groundIn(r.ground, p.x, p.z) - e.ys[k]); } }
  assert.ok(worst < 0.25, 'ground pokes through a road by ' + worst.toFixed(2) + ' m');
  for (const t of r.trees) { const near = S.net.nearest(t[0], t[2], 3); assert.ok(!near || near.dist > 2, 'tree on a road'); }
  // the ground meets its neighbour's at the border (no crack)
  const east = C.sq.get(chunkKey(...chunkOf(sp.x + CHUNK, sp.z)));
  if (east) { let gap = 0; for (let z = S.c.z0; z <= S.c.z0 + CHUNK; z += 4) gap = Math.max(gap, Math.abs(groundIn(r.ground, S.c.x0 + CHUNK, z) - groundIn(east.r.ground, S.c.x0 + CHUNK, z))); assert.ok(gap < 0.05, 'border step ' + gap.toFixed(3)); }
});

test('chunk streaming: squares within the radius nearest first, far ones dropped, nothing outside the map asked for', () => {
  const idx = W.world.chunks;
  const list = wanted(0, 0, 1000, idx);
  assert.ok(list.length >= 9 && list.length <= 30, 'squares ' + list.length);
  for (let k = 1; k < list.length; k++) assert.ok(list[k].d >= list[k - 1].d);
  assert.equal(list[0].d, 0);
  for (const s of list) assert.ok(idx[s.key] && squareDist(s.i, s.j, 0, 0) <= 1000);
  const held = new Set(list.map(s => s.key));
  assert.equal(wanted(0, 0, 1000, idx, k => held.has(k)).length, 0, 'nothing twice');
  assert.equal(drops(0, 0, 1000, held).length, 0);
  const moved = drops(6000, 0, 1000, held);
  assert.equal(moved.length, held.size, 'all dropped 6 km away');
  assert.equal(wanted(1e6, 1e6, 1000, idx).length, 0);
});

test('clipping keeps the parts inside a box with heights at the cut', () => {
  const out = clipWays([{ pts: [[-10, 0], [10, 0], [30, 0]], ys: [0, 2, 4] }], 0, -5, 20, 5);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].pts[0], [0, 0]); assert.ok(Math.abs(out[0].ys[0] - 1) < 1e-9);
  assert.deepEqual(out[0].pts.at(-1), [20, 0]); assert.ok(Math.abs(out[0].ys.at(-1) - 3) < 1e-9);
});

test('place names: the street under you and the part of town', () => {
  const sp = W.world.spawn, C = nodeChunks(sp.x, sp.z);
  const p = placeName({ chunks: C, world: W.world }, sp.x, sp.z + 20);
  assert.equal(p.street, 'Pearl Street');
  assert.ok(p.area && p.area.length > 2);
});

test('rail: the mapped main lines join into long runs (the line west through Veneta, the main line through town)', () => {
  const runs = joinRuns(W.world.rail.map(([, p]) => decodeLine(p, 3)));
  assert.ok(runs.length >= 2, 'runs ' + runs.length);
  assert.ok(runs[0].length > 15000, 'longest ' + runs[0].length);
  const veneta = toLocal(44.0487, -123.3507);
  assert.ok(runs.some(r => r.pts.some(p => Math.hypot(p[0] - veneta[0], p[1] - veneta[1]) < 3000)), 'a run reaches Veneta');
  // along: continuous, on the line
  const r = runs[0];
  for (let d = 0; d < r.length; d += 500) { const a = along(r, d), b = along(r, d + 4); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= 4.01); assert.ok(Number.isFinite(a.y)); }
});

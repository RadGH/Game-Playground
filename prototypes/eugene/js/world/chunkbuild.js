// Eugene Drive — one 512 m square of the map built from the baked data with Road Kit. Pure (no three.js, no DOM):
// it runs in the chunk worker (js/world/worker.js) and in node tests.
//
//   chunkNetwork(chunk, { groundAt }) → { net, stats }            the square's roads as a Road Kit network
//   buildChunk(chunk, neighbours, { groundAt, quality }) → {
//     roads: Map(material → { p, u, c, i }),   the road layer's geometry (Road Kit build.js)
//     items: [...],                            street furniture (Road Kit placeFurniture: lights, signs, signals, trees…)
//     buildings: { p, u, a, c, n, i },          buildings on their real footprints (Road Kit footprints.js)
//     ground: { n, step, h: Float32Array },     the ground at 4 m, pressed under the roads (Road Kit shapeGround)
//     trees: [[x, y, z, kind, size]…],          park, wood and yard trees by what covers the ground
//     water: Int16Array | null, stats }
import { createRoadNetwork } from '../../../../roadkit/js/network.js';
import { importWays, controlsFromMap } from '../../../../roadkit/js/osm.js';
import { junctionGeometry } from '../../../../roadkit/js/junction.js';
import { createParts, endsFor, buildEdge, buildJunction } from '../../../../roadkit/js/build.js';
import { placeFurniture } from '../../../../roadkit/js/furniture.js';
import { shapeGround } from '../../../../roadkit/js/shape.js';
import { buildFootprints } from '../../../../roadkit/js/footprints.js';
import { section } from '../../../../roadkit/js/kinds.js';
import { CHUNK, WSTEP, WN, LAND_ID } from './format.js';

export const GSTEP = 4, GN = CHUNK / GSTEP;          // ground points across a chunk: GN + 1
const MARGIN = 64;                                   // neighbours' roads this close shape this square's ground too

/** The square's roads (and paths) as a network. */
export function chunkNetwork(chunk, { groundAt, roads = chunk.roads } = {}) {
  const net = createRoadNetwork(null, { groundAt });
  const r = importWays(net, roads, { groundAt });
  controlsFromMap(net, { signals: chunk.signals || [], stops: chunk.stops || [], allStops: chunk.allStops || [] });
  return { net, stats: { edges: r.edges.length, nodes: r.nodes.size, skipped: r.skipped } };
}

/** Cut polylines (with heights) to a box; the pieces inside. */
export function clipWays(ways, x0, z0, x1, z1) {
  const out = [];
  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  for (const w of ways) {
    let cur = null;
    for (let i = 0; i < w.pts.length; i++) {
      const [x, z] = w.pts[i], y = w.ys[i];
      if (inside(x, z)) {
        if (!cur) { cur = { ...w, pts: [], ys: [] }; if (i > 0) { const c = enter(w, i - 1, i); if (c) { cur.pts.push([c[0], c[1]]); cur.ys.push(c[2]); } } }
        cur.pts.push([x, z]); cur.ys.push(y);
      } else if (cur) {
        const c = enter(w, i, i - 1); if (c) { cur.pts.push([c[0], c[1]]); cur.ys.push(c[2]); }
        if (cur.pts.length >= 2) out.push(cur); cur = null;
      }
    }
    if (cur && cur.pts.length >= 2) out.push(cur);
  }
  return out;
  /** Where the segment from outside point a to inside point b crosses the box edge. */
  function enter(w, a, b) {
    const [ax, az] = w.pts[a], [bx, bz] = w.pts[b];
    let t = 0;
    for (const [p, q, lo, hi] of [[ax, bx, x0, x1], [az, bz, z0, z1]]) {
      if (p < lo && q !== p) t = Math.max(t, (lo - p) / (q - p));
      if (p > hi && q !== p) t = Math.max(t, (hi - p) / (q - p));
    }
    return [ax + (bx - ax) * t, az + (bz - az) * t, w.ys[a] + (w.ys[b] - w.ys[a]) * t];
  }
}

/** The ground at 4 m for a square: the elevation, the river bed under water, pressed under the roads. */
export function chunkGround(chunk, shape, { groundAt }) {
  const n = GN + 1, h = new Float32Array(n * n);
  const W = chunk.water, wn = WN + 1;
  const lv = (a, b) => (W && a >= 0 && b >= 0 && a < wn && b < wn ? W[b * wn + a] : 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = chunk.x0 + i * GSTEP, z = chunk.z0 + j * GSTEP;
    let g = groundAt(x, z);
    if (W) {
      const a = Math.round(i * GSTEP / WSTEP), b = Math.round(j * GSTEP / WSTEP), here = lv(a, b);
      if (here) g = Math.min(g, here / 10 - 1.2);
      else { let near = 0; for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) near = Math.max(near, lv(a + da, b + db)); if (near) g = Math.max(g, near / 10 + 0.25); }
    }
    if (shape) g = shape.heightAt(x, z, g);
    h[j * n + i] = g;
  }
  return { n, step: GSTEP, x0: chunk.x0, z0: chunk.z0, h };
}
/** Bilinear height on a chunk ground grid (the drawn triangles split the same way within ~1 cm). */
export function groundIn(G, x, z) {
  const fx = (x - G.x0) / G.step, fz = (z - G.z0) / G.step;
  const i = Math.max(0, Math.min(G.n - 2, Math.floor(fx))), j = Math.max(0, Math.min(G.n - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j)), H = G.h, n = G.n;
  return (H[j * n + i] * (1 - tx) + H[j * n + i + 1] * tx) * (1 - tz) + (H[(j + 1) * n + i] * (1 - tx) + H[(j + 1) * n + i + 1] * tx) * tz;
}

/** Where a mapped rail line crosses a road at grade: Road Kit's level-crossing masts, gates and advance signs go there. */
export function railCrossings(net, rails) {
  const out = [];
  for (const r of rails) {
    if (r.bridge || r.tunnel) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      for (const e of net.edges()) {
        if (e.kind === 'path' || e.kinds.some(k => k === 'bridge')) continue;
        if (Math.max(ax, bx) < e.box[0] || Math.min(ax, bx) > e.box[2] || Math.max(az, bz) < e.box[1] || Math.min(az, bz) > e.box[3]) continue;
        for (let k = 0; k + 1 < e.pts.length; k++) {
          const p = e.pts[k], q = e.pts[k + 1], rx = bx - ax, rz = bz - az, sx = q.x - p.x, sz = q.z - p.z, den = rx * sz - rz * sx;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((p.x - ax) * sz - (p.z - az) * sx) / den, u = ((p.x - ax) * rz - (p.z - az) * rx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const sRoad = p.s + (q.s - p.s) * u;
          if (sRoad < 12 || sRoad > e.length - 12 || out.some(c => c.road === e.id && Math.abs(c.sRoad - sRoad) < 20)) continue;
          out.push({ id: 'X' + e.id + '_' + Math.round(sRoad), road: e.id, sRoad, x: ax + rx * t, z: az + rz * t });
        }
      }
    }
  }
  return out;
}
/** The real exits and where the through lanes go, for Road Kit's gantries and shields. */
export function highwaySigns(exits) {
  return {
    exitAt(x, z) { let best = null, bd = 380; for (const e of exits) { const d = Math.hypot(e.x - x, e.z - z); if (d < bd && e.ref) { bd = d; best = e; } } return best ? { ref: best.ref, name: best.name || null } : null; },
    through(name, h, route) { const north = Math.sin(h) < 0; if (route === 'I-5') return north ? 'Portland' : 'Roseburg'; if (route === 'I-105') return Math.cos(h) > 0 ? 'Springfield' : 'Downtown Eugene'; return name || null; },
    routeOf: e => (/^I-/.test(e.route || '') ? e.route : null),
  };
}
const rng = seed => { let s = (seed >>> 0) || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0, ((s >>> 0) % 1e9) / 1e9); };

/** Everything drawn in a square. `neighbours`: decoded chunks around it (their roads near the border shape the ground). */
export function buildChunk(chunk, neighbours, { groundAt, landAt, quality = 'high', exits = [] }) {
  const t0 = Date.now();
  const { net, stats } = chunkNetwork(chunk, { groundAt });
  const geos = new Map();
  for (const n of net.nodes()) geos.set(n.id, junctionGeometry(net, n.id));
  const ends = endsFor(net, geos);
  const B = createParts();
  for (const e of net.edges()) buildEdge(B, net, e, ends.get(e.id));
  for (const g of geos.values()) if (g) buildJunction(B, net, g);
  const t1 = Date.now();
  // the ground: shaped by this square's roads and the neighbours' roads near the border
  const x0 = chunk.x0 - MARGIN, z0 = chunk.z0 - MARGIN, x1 = chunk.x0 + CHUNK + MARGIN, z1 = chunk.z0 + CHUNK + MARGIN;
  const near = clipWays([...chunk.roads, ...neighbours.flatMap(c => c.roads)], x0, z0, x1, z1);
  const shapeNet = neighbours.length ? chunkNetwork(chunk, { groundAt, roads: near }).net : net;
  const shapeGeos = shapeNet === net ? geos : new Map(shapeNet.nodes().map(n => [n.id, junctionGeometry(shapeNet, n.id)]));
  const shape = shapeGround(shapeNet, { geos: shapeGeos });
  const ground = chunkGround(chunk, shape, { groundAt });
  const gAt = (x, z) => groundIn(ground, x, z);
  const t2 = Date.now();
  const items = placeFurniture(net, geos, { seed: chunk.i * 7349 + chunk.j * 31 + 5, ends, highway: highwaySigns(exits), crossings: railCrossings(net, chunk.rail || []) });
  const buildings = buildFootprints(chunk.buildings, { groundAt: gAt, seed: chunk.i * 131 + chunk.j });
  const t3 = Date.now();
  const trees = landAt ? scatterTrees(chunk, net, gAt, landAt, quality) : [];
  return { roads: B.parts, items, buildings, ground, trees, stats: { ...stats, ms: { roads: t1 - t0, ground: t2 - t1, furniture: t3 - t2, trees: Date.now() - t3 }, items: items.length, buildings: buildings.stats } };
}

/** Trees by what covers the ground: woods dense, parks and campuses in groups, yards a few; never on a road or a
 *  building. → [[x, y, z, kind, size]] kind 0 broadleaf (maple / oak), 1 conifer (Douglas fir), 2 small (birch). */
function scatterTrees(chunk, net, gAt, landAt, quality) {
  const C = 4, n = CHUNK / C, blocked = new Uint8Array(n * n);
  const mark = (x, z, r) => { const i0 = Math.floor((x - r - chunk.x0) / C), i1 = Math.floor((x + r - chunk.x0) / C), j0 = Math.floor((z - r - chunk.z0) / C), j1 = Math.floor((z + r - chunk.z0) / C); for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) blocked[j * n + i] = 1; };
  for (const e of net.edges()) { const r = e.sec.half + 2.5; for (let k = 0; k < e.pts.length; k += 2) mark(e.pts[k].x, e.pts[k].z, r); }
  for (const b of chunk.buildings) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of b.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } mark((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 3); }
  for (const r of chunk.rail || []) for (const [x, z] of r.pts) mark(x, z, 6);
  const W = chunk.water;
  const wet = (x, z) => { if (!W) return false; const a = Math.round((x - chunk.x0) / WSTEP), b = Math.round((z - chunk.z0) / WSTEP); return a >= 0 && b >= 0 && a <= WN && b <= WN && W[b * (WN + 1) + a] !== 0; };
  const rand = rng(chunk.i * 92821 + chunk.j * 68917 + 3);
  const out = [];
  const cap = quality === 'low' ? 500 : quality === 'medium' ? 1100 : 1800;
  const DENSITY = { [LAND_ID.forest]: 1 / 110, [LAND_ID.park]: 1 / 520, [LAND_ID.campus]: 1 / 700, [LAND_ID.residential]: 1 / 950, [LAND_ID.cemetery]: 1 / 500, [LAND_ID.golf]: 1 / 900, [LAND_ID.scrub]: 1 / 400, [LAND_ID.wetland]: 1 / 500, [LAND_ID.grass]: 1 / 2600, [LAND_ID.meadow]: 1 / 6000, [LAND_ID.farmland]: 1 / 40000, [LAND_ID.commercial]: 1 / 4000 };
  // 16 m cells: a count by density, then spots inside the cell
  for (let cz = 0; cz < CHUNK; cz += 16) for (let cx = 0; cx < CHUNK; cx += 16) {
    const x = chunk.x0 + cx + 8, z = chunk.z0 + cz + 8, L = landAt(x, z), d = DENSITY[L];
    if (!d) continue;
    let k = d * 256; const whole = Math.floor(k); k = whole + (rand() < k - whole ? 1 : 0);
    for (let q = 0; q < k; q++) {
      const tx = chunk.x0 + cx + rand() * 16, tz = chunk.z0 + cz + rand() * 16;
      const i = Math.floor((tx - chunk.x0) / C), j = Math.floor((tz - chunk.z0) / C);
      if (blocked[j * n + i] || wet(tx, tz)) continue;
      const conifer = L === LAND_ID.forest ? rand() < 0.6 : rand() < 0.22;
      const kind = conifer ? 1 : rand() < 0.15 ? 2 : 0;
      const size = kind === 1 ? 24 + rand() * 14 : kind === 2 ? 10 + rand() * 5 : 17 + rand() * 9;
      out.push([+tx.toFixed(1), +(gAt(tx, tz) - 0.1).toFixed(2), +tz.toFixed(1), kind, +size.toFixed(1)]);
      mark(tx, tz, kind === 2 ? 2 : 3.5);
    }
  }
  if (out.length > cap) { for (let k = out.length - 1; k > 0; k--) { const r = Math.floor(rand() * (k + 1)); [out[k], out[r]] = [out[r], out[k]]; } out.length = cap; }
  return out;
}
export { section };

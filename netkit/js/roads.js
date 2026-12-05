// Net Kit — roads between places, following the ground. Pure and seeded.
//
// Hierarchy (ROAD.tiers): highway (the trade route: the main town ↔ the castle ↔ the first way out), road (the other
// links between towns and villages + one loop), track (hamlets and the other ways out, to the nearest road), path (a
// mill, a shrine: to the nearest road). Each tier has its own width and steepest grade.
//
// Routing (World Build's way, worldbuild/js/roads.js): the cheapest path over the terrain's coarse grid with 16 move
// directions, so a hillside is climbed by slants and switchbacks, never straight up a slope steeper than the tier allows;
// every river cell costs a crossing (narrow places and square crossings are cheapest; walking ALONG water costs much
// more); stepping on a road already built is cheap, so roads share their way, and a new road that runs on an old one is
// cut there — its end is put ON the old road (lessons rule 65: a link needs both ends).
//
//   planRoads(T, rivers, places, exits, { seed, blocked, links }) → [road]
//     links (optional): [{ from, to, tier }] place / exit ids (to = null: the nearest road) routed INSTEAD of the usual
//     town-to-town links (pinned mode, network.js)
//     road = { id, tier, width, pts: [[x, z]…], ends: [{ place } | { road, at }, …two], name }
//   ROAD.tiers[tier] → { width, grade, surface }

import { makeHeap, smoothLine, simplify, evenPoints, segDist, clamp } from '../../worldbuild/js/core.js';
import { riverAt } from './rivers.js';
import { surfaceFor } from './surfaces.js';

const r2 = v => Math.round(v * 100) / 100;
export const ROAD = {
  tiers: {
    highway: { width: 7, grade: 0.07, cross: 260, rank: 4, label: 'Highway', surface: ['cobbles', '#c8c0b0'] },
    road: { width: 5, grade: 0.1, cross: 200, rank: 3, label: 'Road', surface: ['cobbles', '#c8b8a0'] },
    track: { width: 3.5, grade: 0.14, cross: 120, rank: 2, label: 'Track', surface: ['cobbles', '#b8a488'] },
    path: { width: 2, grade: 0.22, cross: 60, rank: 1, label: 'Path', surface: ['cobbles', '#b09c80'] },
  },
  reuse: 0.45,       // stepping on a road already built costs this share
  along: 4,          // walking along water costs this many crossings per cell
  steep: 1.45,       // a step steeper than this × the tier's grade is not allowed at all
};
const MOVES = (() => { const m = []; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]]) m.push([di, dk, Math.hypot(di, dk)]); return m; })();

export function planRoads(T, rivers, places, exits, { blocked = null, links = null } = {}) {
  const M = T.coarse, { nx, nz, cell } = M, N = nx * nz, H = M.H;
  const cx = j => M.minX + (j % nx) * cell, cz = j => M.minZ + Math.floor(j / nx) * cell;
  const cellOf = (x, z) => clamp(Math.round((z - M.minZ) / cell), 0, nz - 1) * nx + clamp(Math.round((x - M.minX) / cell), 0, nx - 1);
  // water per coarse cell: 0 dry, else the river's width there
  const wet = new Float32Array(N), block = new Uint8Array(N);
  for (let j = 0; j < N; j++) {
    const h = riverAt(rivers, cx(j), cz(j), 1);
    if (h) wet[j] = Math.max(1, h.width);
    if (blocked && blocked(cx(j), cz(j))) block[j] = 1;
  }
  // near water (2 cells): no junction is made there (a road never joins another on its bridge or its ramps)
  const nearWet = new Uint8Array(N);
  for (let j = 0; j < N; j++) if (wet[j]) { const i = j % nx, k = Math.floor(j / nx); for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) { const ii = i + di, kk = k + dk; if (ii >= 0 && kk >= 0 && ii < nx && kk < nz) nearWet[kk * nx + ii] = 1; } }
  const onRoad = new Int32Array(N).fill(-1);
  const roads = [];

  function route(from, isTarget, tier, zones = []) {
    const inZone = j => zones.some(z => Math.hypot(cx(j) - z.at[0], cz(j) - z.at[1]) < z.r);
    const P = ROAD.tiers[tier], maxG = P.grade;
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), heap = makeHeap(1 << 14);
    dist[from] = 0; heap.push(0, from);
    let hit = -1;
    while (heap.size) {
      const d = heap.topPri(), j = heap.pop();
      if (d > dist[j]) continue;
      if (j !== from && isTarget(j)) { hit = j; break; }
      const i = j % nx, k = (j - i) / nx;
      for (const [di, dk, len] of MOVES) {
        const ii = i + di, kk = k + dk;
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
        const jj = kk * nx + ii;
        if (block[jj] && !isTarget(jj)) continue;
        if (zones.length && inZone(jj)) continue;
        const L = len * cell, g = Math.abs(H[jj] - H[j]) / L;
        // a long knight's move must not jump a river: its middle cell counts too
        const mid = Math.abs(di) + Math.abs(dk) === 3 ? (k + Math.round(dk / 2)) * nx + (i + Math.round(di / 2)) : jj;
        const w = Math.max(wet[jj], wet[mid]);
        if (g > maxG * ROAD.steep && !w && !wet[j]) continue;
        let c = L * (1 + 7 * (g / maxG) ** 2);
        if (w) c += P.cross * (1 + w / 8) * (wet[j] ? ROAD.along : 1);
        if (onRoad[jj] >= 0 && onRoad[j] >= 0) c *= ROAD.reuse;
        const nd = d + c;
        if (nd < dist[jj]) { dist[jj] = nd; prev[jj] = j; heap.push(nd, jj); }
      }
    }
    if (hit < 0) return null;
    const path = []; for (let j = hit; j >= 0; j = prev[j]) path.push(j);
    return path.reverse();
  }

  /** Turn a cell path into roads: the stretches off the old roads become new roads, their ends ON the old ones. */
  function lay(path, tier, startEnd, endEnd, name, own = () => false) {
    const runs = [];
    let cur = null;
    for (let q = 0; q < path.length; q++) {
      const on = onRoad[path[q]] >= 0 && q > 0 && q < path.length - 1 && !own(path[q]);
      if (!on) { if (!cur) cur = { a: Math.max(0, q - 1), b: q }; else cur.b = q; }
      else if (cur) { cur.b = q; runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    const made = [];
    for (const run of runs) {
      const cells = path.slice(run.a, run.b + 1);
      const endA = run.a === 0 ? startEnd : snapEnd(cells[0]), endB = run.b === path.length - 1 ? endEnd : snapEnd(cells[cells.length - 1]);
      if (!endA || !endB) continue;
      const span = Math.hypot(endA.at[0] - endB.at[0], endA.at[1] - endB.at[1]);
      // a short hop between two DIFFERENT roads still joins them (the network stays one piece); a loop back onto the
      // same road, or a stub, is dropped
      if (span < 0.5 || (endA.road && endA.road === endB.road && run.b - run.a < 30) || (run.b - run.a < 2 && !endA.place && !endB.place && !(endA.road && endB.road && endA.road !== endB.road))) continue;
      // a hop between two roads that already meet near here is not needed
      if (endA.road && endB.road && run.b - run.a < 30 && roads.some(o => (o.id === endA.road && o.ends.some(e => e.road === endB.road && Math.hypot(e.at[0] - endA.at[0], e.at[1] - endA.at[1]) < 60)) || (o.id === endB.road && o.ends.some(e => e.road === endA.road && Math.hypot(e.at[0] - endB.at[0], e.at[1] - endB.at[1]) < 60)) || (o.ends.some(e => e.road === endA.road) && o.ends.some(e => e.road === endB.road) && Math.hypot(o.pts[0][0] - endA.at[0], o.pts[0][1] - endA.at[1]) < 60))) continue;
      const raw = cells.map(j => [cx(j), cz(j)]);
      raw[0] = endA.at; raw[raw.length - 1] = endB.at;
      let pts = smoothLine(evenPoints(simplify(raw, 3), 22, 5), 4).map(p => [r2(p.x), r2(p.z)]);
      pts[0] = [r2(endA.at[0]), r2(endA.at[1])]; pts[pts.length - 1] = [r2(endB.at[0]), r2(endB.at[1])];
      pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.3);
      const rd = { id: 'road' + (roads.length + 1), tier, width: ROAD.tiers[tier].width, surface: surfaceFor(tier), pts, ends: [strip(endA), strip(endB)], name };
      roads.push(rd); made.push(rd);
      for (const j of cells) if (onRoad[j] < 0) onRoad[j] = roads.length - 1;
      // the road's whole width on the grid (a later road finds it even when it steps beside the centre cell)
      for (const j of cells) for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = j % nx + di, k = Math.floor(j / nx) + dk; if (i >= 0 && k >= 0 && i < nx && k < nz && onRoad[k * nx + i] < 0 && ROAD.tiers[tier].width > cell * 0.6) onRoad[k * nx + i] = roads.length - 1; }
    }
    return made;
  }
  const strip = e => (e.place ? { place: e.place, at: e.at } : { road: e.road, at: e.at });
  /** The point ON the old road nearest a cell (a junction). */
  function snapEnd(j) {
    const rd = roads[onRoad[j]]; if (!rd) return null;
    const x = cx(j), z = cz(j); let best = null;
    for (let k = 0; k < rd.pts.length - 1; k++) { const a = rd.pts[k], b = rd.pts[k + 1], { d, t } = segDist(x, z, a[0], a[1], b[0], b[1]); if (!best || d < best.d) best = { d, k, at: [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)] }; }
    // never join a road by the water (its bridge or the ramp up to it): slide along it to dry ground, at most ~60 m
    if (riverAt(rivers, best.at[0], best.at[1], 14)) for (let o = 1; o < 40; o++) for (const kk of [best.k - o, best.k + 1 + o]) { const p = rd.pts[kk]; if (p && !riverAt(rivers, p[0], p[1], 14)) return { road: rd.id, at: p }; }
    return { road: rd.id, at: best.at };
  }
  const placeEnd = p => ({ place: p.id, at: p.at });

  // the links: big places by a spanning tree (shortest first), the trade route as highway, one loop
  const big = places.filter(p => ['town', 'castle', 'village'].includes(p.kind));
  const edges = [];
  for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) edges.push({ a: big[a], b: big[b], d: Math.hypot(big[a].at[0] - big[b].at[0], big[a].at[1] - big[b].at[1]) });
  edges.sort((p, q) => p.d - q.d);
  const comp = new Map(big.map(p => [p.id, p.id])), find = id => { while (comp.get(id) !== id) id = comp.get(id); return id; };
  const tree = [], spare = [];
  for (const e of edges) { const ra = find(e.a.id), rb = find(e.b.id); if (ra !== rb) { comp.set(ra, rb); tree.push(e); } else spare.push(e); }
  const isTrade = e => ['town', 'castle'].includes(e.a.kind) && ['town', 'castle'].includes(e.b.kind);
  const jobs = [];
  if (links) {
    // the caller says which places / exits are joined (pinned mode)
    const byId = new Map([...places, ...exits].map(p => [p.id, p]));
    for (const L of links) { const from = byId.get(L.from), to = L.to == null ? null : byId.get(L.to); if (from && (to || L.to == null)) jobs.push({ from, to, tier: L.tier || 'road' }); }
  } else {
  for (const e of tree) jobs.push({ from: e.a, to: e.b, tier: isTrade(e) ? 'highway' : 'road' });
  if (spare.length && big.length > 3) jobs.push({ from: spare[0].a, to: spare[0].b, tier: 'road' });
  // exits: the first runs as highway to the walled town, the rest as tracks to the nearest road
  const main = places.find(p => p.kind === 'town') || big[0];
  exits.forEach((x, i) => jobs.push(i === 0 && main ? { from: x, to: main, tier: 'highway' } : { from: x, to: null, tier: 'track' }));
  for (const p of places) if (p.kind === 'hamlet') jobs.push({ from: p, to: null, tier: 'track' });
  for (const p of places) if (p.kind === 'mill' || p.kind === 'shrine') jobs.push({ from: p, to: null, tier: 'path' });
  }
  const order = { highway: 0, road: 1, track: 2, path: 3 };
  jobs.sort((a, b) => order[a.tier] - order[b.tier]);
  const walled = places.filter(p => p.walled || p.kind === 'castle');
  const failed = [];
  for (const J of jobs) {
    const s = cellOf(J.from.at[0], J.from.at[1]);
    let path;
    // walled places and castles are walked round, not through, unless this road goes there (it then gets a gate)
    // (if that shuts a place in, the ring round a walled place shrinks, then goes)
    for (const grow of [50, 15, null]) {
      const zones = grow == null ? [] : walled.filter(p => p !== J.from && p !== J.to).map(p => ({ at: p.at, r: p.radius + grow }));
      if (J.to) { const t = cellOf(J.to.at[0], J.to.at[1]); path = route(s, j => j === t, J.tier, zones); }
      else path = route(s, j => onRoad[j] >= 0 && (!nearWet[j] || grow == null) && !zones.some(z => Math.hypot(cx(j) - z.at[0], cz(j) - z.at[1]) < z.r), J.tier, zones);
      if (path) break;
    }
    if (!path) { failed.push(J); continue; }
    const endB = J.to ? placeEnd(J.to) : snapEnd(path[path.length - 1]);
    // (inside a walled place this road goes to, it keeps its own line: straightEntries gives it its own gate or joins it outside)
    const mine = walled.filter(p => p === J.from || p === J.to).map(p => ({ at: p.at, r: p.radius + 60 }));
    lay(path, J.tier, placeEnd(J.from), endB, J.to ? `${J.from.name} – ${J.to.name}` : J.from.name, j => mine.some(z => Math.hypot(cx(j) - z.at[0], cz(j) - z.at[1]) < z.r));
  }
  roads.failed = failed.map(J => ({ from: J.from.id, to: J.to?.id ?? 'road', tier: J.tier }));
  return roads;
}

/** Length of a polyline and the arc length at each point. */
export function arc(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
/** The point at arc length u along pts (+ its segment index). */
export function pointAt(pts, s, u) {
  let k = 0; while (k < pts.length - 2 && s[k + 1] < u) k++;
  const L = s[k + 1] - s[k] || 1, t = clamp((u - s[k]) / L, 0, 1);
  return { p: [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t], k, t, dir: [(pts[k + 1][0] - pts[k][0]) / L, (pts[k + 1][1] - pts[k][1]) / L] };
}

/**
 * Roads that end at a walled place (or a castle) come in straight from the edge of its ground to its middle, so each
 * meets the wall square-on at its own gate; two that would meet the wall closer than gap m (and every one after the
 * first at a castle: a bailey has one gate) join the first one just outside instead. Run before crossings.
 */
export function straightEntries(roads, place, { reach = place.radius + 45, gap = 52, minAngle = 0.7, single = place.kind === 'castle' } = {}) {
  const ent = [];
  for (const rd of roads) rd.ends.forEach((e, ei) => { if (e.place === place.id) ent.push({ rd, ei }); });
  const rank = t => ROAD.tiers[t].rank;
  ent.sort((a, b) => rank(b.rd.tier) - rank(a.rd.tier) || b.rd.pts.length - a.rd.pts.length);
  const c = place.at, done = [];
  for (const { rd, ei } of ent) {
    const pts = ei === 0 ? rd.pts.slice().reverse() : rd.pts.slice();     // outside → place
    let k = pts.findIndex(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < reach);
    if (k <= 0) { if (done.length && rd.ends[1 - ei].road) rd.drop = true; continue; }   // (starts inside, on a road that already goes in)
    const a = pts[k - 1], b = pts[k], da = Math.hypot(a[0] - c[0], a[1] - c[1]), db = Math.hypot(b[0] - c[0], b[1] - c[1]), t = (da - reach) / ((da - db) || 1);
    const P = [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)];
    // (closeness is measured as the angle round the middle: the wall can stand much nearer the middle than reach, where
    // two roads gap m apart out here would meet it side by side)
    const ang = q => Math.atan2(q[1] - c[1], q[0] - c[0]), dA = (p, q) => { const d = Math.abs(ang(p) - ang(q)) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
    const join = done.find(d => single || Math.hypot(d.P[0] - P[0], d.P[1] - P[1]) < gap || dA(d.P, P) < minAngle);
    let line, end;
    if (join) {
      // on to the first road a little outside the wall: its last point at least reach + 8 m out (a point ON its line)
      const out = d => Math.hypot(d[0] - c[0], d[1] - c[1]) >= reach + 8;
      const J = [...join.head].reverse().find(out) || join.P;
      const own = pts.slice(0, k).filter(out);
      line = [...own, J];
      end = { road: join.rd.id, at: J };
    } else {
      const L = Math.hypot(c[0] - P[0], c[1] - P[1]), n = Math.max(1, Math.ceil(L / 4));
      line = [...pts.slice(0, k), P, ...Array.from({ length: n }, (_, i) => [r2(P[0] + (c[0] - P[0]) * (i + 1) / n), r2(P[1] + (c[1] - P[1]) * (i + 1) / n)])];
      end = { place: place.id, at: c };
    }
    line = line.filter((p, i, A) => i === 0 || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 0.3);
    if (line.length < 2 || (join && line.length < 3 && rd.ends[1 - ei].road === join.rd.id)) { rd.drop = true; continue; }
    rd.pts = ei === 0 ? line.reverse() : line;
    rd.ends[ei] = end;
    if (!join) done.push({ rd, P, head: pts.slice(0, k) });
  }
}

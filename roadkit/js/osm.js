// Road Kit — roads from map data (OpenStreetMap-style ways: polylines with tags). Pure: node, a Web Worker or the page.
//
//   kindFromTags(tags, { urban, divided }) → { kind, lanes, oneway (1 | -1 | 0), bridge, tunnel, layer, name, ref, path } | null
//     The kit kind and lane count for a map way's tags (highway=*, lanes, lanes:forward/backward, oneway, bridge,
//     tunnel, layer, surface, maxspeed). `urban` picks city kinds (curbs, sidewalks) over country ones; `divided` says
//     this one-way way is one side of a divided road (its other side runs beside it), not a one-way street.
//   solveHeights(lines, { groundAt, waterAt }) → Float32Array per line: a height at each of its vertices
//     lines: [{ pts: [[x, z]…], layer, bridge, tunnel, kind, rail? }]. Every line is fitted to the ground, shared
//     vertices (same x, z) get one height, a line drawn over another (a higher layer, or a bridge over a road or rail)
//     is lifted to clear it (7.2 m over a road, 7.5 m over rail) and the lift spreads along everything joined to it at
//     the kind's grade (approach embankments, ramps); a bridge deck spans its two ends and clears water by 5 m; a tunnel
//     is lowered under what passes over it instead. `report` (an array) gets every crossing and its clearance.
//   importWays(net, ways, { flowAngle }) → { nodes: Map(key → node id), edges: [ids], skipped }
//     ways: [{ pts: [[x, z]…], ys: [y…], kind, lanes, name?, route?, bridge?, tunnel? }] (one-way ways run along their
//     points). Junctions where ways share a vertex, every polyline bend rounded into an arc (no kinks: the road layer,
//     furniture and lane graph work on it as on any laid road), heights from `ys`, span kinds from the bridge / tunnel
//     tags and the ground. A Y where one-way roads split or merge at a shallow angle (a ramp leaving a freeway) is a
//     `flow` node (no junction pad: the ramp peels off). Nothing is re-planned: the map's shape is kept.
//   controlsFromMap(net, { signals: [[x, z]…], stops: [[x, z]…], allStops }) — map signals / stop signs onto junctions
//     (a junction with no signal in the data never gets one by itself: busy-busy becomes stops on the side road)
//   smoothPolyline(pts, { radius }) → pieces (lines + tangent arcs; the ends stay exactly on the first and last point)
import { STEP, sampleRoad, wrapPi } from './curve.js';
import { kindOf } from './kinds.js';
import { OVER_CLEAR } from './profile.js';

const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const yes = v => v != null && v !== 'no' && v !== '0' && v !== 'false';

// ------------------------------------------------------------------------------------------- tags → kind
export function kindFromTags(t = {}, { urban = true, divided = false } = {}) {
  const hw = t.highway;
  if (!hw) return null;
  const lanesAll = num(t.lanes), fwd = num(t['lanes:forward']), bwd = num(t['lanes:backward']);
  const onewayTag = t.oneway === '-1' || t.oneway === 'reverse' ? -1 : yes(t.oneway) && t.oneway !== 'alternating' && t.oneway !== 'reversible' ? 1 : 0;
  const isLink = /_link$/.test(hw);
  const oneway = onewayTag || (hw === 'motorway' || isLink || t.junction === 'roundabout' || t.junction === 'circular' ? 1 : 0);
  const mph = (() => { const m = /(\d+)\s*mph/.exec(t.maxspeed || ''); return m ? +m[1] : num(t.maxspeed) ? num(t.maxspeed) / 1.609 : null; })();
  const fast = mph != null && mph >= 45;
  const out = { kind: 'street', lanes: null, oneway, bridge: yes(t.bridge) && t.bridge !== 'abandoned', tunnel: yes(t.tunnel) && t.tunnel !== 'building_passage' ? true : false, layer: num(t.layer) ?? 0, name: t.name || '', ref: t.ref || '', path: false };
  const each = n => Math.max(1, Math.round(n));
  const twoWay = (kind, def) => { out.kind = kind; out.lanes = fwd && bwd ? [each(bwd), each(fwd)] : lanesAll ? each(lanesAll / 2) : def; };
  const oneWay = (kind, def) => { out.kind = kind; out.lanes = each(lanesAll ?? fwd ?? def); };
  switch (hw) {
    case 'motorway': case 'trunk':
      if (oneway) { if (hw === 'motorway' || fast || t.motorroad === 'yes') oneWay('motorway1', 2); else oneWay(urban ? 'carriage' : 'motorway1', 2); }
      else if ((lanesAll ?? 2) >= 4) twoWay(hw === 'motorway' ? 'freeway' : 'highway4', 2);
      else twoWay('rural', 1);
      break;
    case 'motorway_link': case 'trunk_link': case 'primary_link': case 'secondary_link': case 'tertiary_link':
      if (oneway) oneWay('ramp', 1); else twoWay(urban ? 'street' : 'rural', 1);
      break;
    case 'primary': case 'secondary': case 'tertiary': {
      if (oneway) { oneWay(divided ? 'carriage' : urban ? 'oneway' : 'motorway1', hw === 'tertiary' ? 1 : 2); if (out.kind === 'motorway1') out.kind = 'carriage'; break; }
      const n = lanesAll ?? (fwd && bwd ? fwd + bwd : hw === 'primary' ? 4 : 2);
      if (!urban || fast) { if (n >= 4) twoWay('highway4', 2); else twoWay('rural', 1); }
      else if (n >= 4) twoWay('avenue', 2);
      else twoWay('collector', 1);
      break;
    }
    case 'residential': case 'living_street': case 'unclassified': case 'road':
      if (!urban && hw === 'unclassified') twoWay('rural', 1);
      else if (oneway) oneWay('oneway', 1);
      else twoWay('street', 1);
      break;
    case 'service': out.kind = 'alley'; out.lanes = 1; break;
    case 'track': out.kind = /^(asphalt|paved|concrete)/.test(t.surface || '') ? 'alley' : /gravel|compacted|fine_gravel/.test(t.surface || '') || t.tracktype === 'grade1' || t.tracktype === 'grade2' ? 'gravel' : 'dirt'; out.lanes = 1; break;
    case 'footway': case 'path': case 'cycleway': case 'pedestrian': case 'steps': case 'bridleway':
      if (t.surface && /^(dirt|ground|grass|mud|sand|earth|woodchips)$/.test(t.surface) && !out.bridge) return null;   // dirt trails: not drawn as pavement
      out.kind = 'path'; out.lanes = 1; out.oneway = 0; out.path = true; break;
    default: return null;
  }
  if (out.oneway === 0 && kindOf(out.kind).oneway) out.oneway = 1;
  return out;
}

// ------------------------------------------------------------------------------------------- heights
class MaxHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i > 0) { const p = (i - 1) >> 1; if (k[p] >= k[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; } }
  pop() { const k = this.k, v = this.v, top = v[0], tk = k[0]; const lk = k.pop(), lv = v.pop(); if (k.length) { k[0] = lk; v[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < k.length && k[l] > k[m]) m = l; if (r < k.length && k[r] > k[m]) m = r; if (m === i) break; [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m; } } return [tk, top]; }
}
const keyOf = (x, z) => Math.round(x * 20) + ',' + Math.round(z * 20);    // 5 cm

export function solveHeights(lines, { groundAt, waterAt = () => false, densify = 14, cell = 64, report = null } = {}) {
  // vertices: shared by key for the given points, unique for the added ones
  const X = [], Z = [], ground = [], grade = [], free = [];
  const byKey = new Map();
  const adj = [];                        // per vertex: [neighbour, distance, …]
  const vertexOf = (x, z, shared) => {
    if (shared) { const k = keyOf(x, z); const v = byKey.get(k); if (v !== undefined) return v; byKey.set(k, X.length); }
    X.push(x); Z.push(z); ground.push(groundAt(x, z)); grade.push(1); free.push(false); adj.push([]);
    return X.length - 1;
  };
  const L = lines.map(line => {
    const g = line.rail ? 0.02 : kindOf(line.kind).maxGrade ?? 0.06;
    const vs = [], orig = [];
    for (let i = 0; i < line.pts.length; i++) {
      const [x, z] = line.pts[i];
      if (i > 0) {
        const [px, pz] = line.pts[i - 1], d = Math.hypot(x - px, z - pz), n = Math.floor(d / densify);
        for (let k = 1; k <= n; k++) { const f = k / (n + 1); vs.push(vertexOf(px + (x - px) * f, pz + (z - pz) * f, false)); }
      }
      orig.push(vs.length);
      vs.push(vertexOf(x, z, true));
    }
    for (const v of vs) grade[v] = Math.min(grade[v], g);
    for (let i = 1; i < vs.length; i++) { const a = vs[i - 1], b = vs[i], d = Math.hypot(X[a] - X[b], Z[a] - Z[b]); if (a !== b) { adj[a].push(b, d); adj[b].push(a, d); } }
    // a bridge's inner vertices are free of the ground (the deck spans); its ends stand on the approaches
    if (line.bridge) for (let i = 1; i < vs.length - 1; i++) free[vs[i]] = true;
    return { line, vs, orig, g };
  });
  // a vertex shared with a non-bridge line stands on the ground
  for (const l of L) if (!l.line.bridge) for (const v of l.vs) free[v] = false;
  const n = X.length;
  // the ground under each vertex, smoothed along the lines (the elevation data is lumpy at road scale)
  let y = Float64Array.from(ground);
  for (let pass = 0; pass < 8; pass++) {
    const nx = new Float64Array(y);
    for (let v = 0; v < n; v++) { const A = adj[v]; if (!A.length) continue; let s = y[v] * 2, w = 2; for (let k = 0; k < A.length; k += 2) { const q = 1 / (1 + A[k + 1] / 20); s += y[A[k]] * q; w += q; } nx[v] = s / w; }
    y = nx;
  }
  const base = Float64Array.from(y, (v, i) => Math.max(v, Math.min(ground[i], v + 0.8) - 0.8));   // stay within ~1 m of the ground
  // water under a bridge: the deck clears it
  const lo = new Float64Array(n).fill(-Infinity), hi = new Float64Array(n).fill(Infinity);
  for (let v = 0; v < n; v++) if (free[v]) { const w = waterAt(X[v], Z[v]); if (typeof w === 'number') lo[v] = Math.max(lo[v], w + 5); }
  // crossings between lines on different levels
  const grid = new Map();
  const segs = [];
  L.forEach((l, li) => { for (let i = 1; i < l.vs.length; i++) { const a = l.vs[i - 1], b = l.vs[i]; const si = segs.length; segs.push([li, a, b]); const i0 = Math.floor(Math.min(X[a], X[b]) / cell), i1 = Math.floor(Math.max(X[a], X[b]) / cell), j0 = Math.floor(Math.min(Z[a], Z[b]) / cell), j1 = Math.floor(Math.max(Z[a], Z[b]) / cell); for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) { const k = ii * 100003 + jj; let s = grid.get(k); if (!s) grid.set(k, s = []); s.push(si); } } });
  const crossings = [];
  const level = l => (l.line.layer || 0) * 2 + (l.line.bridge ? 1 : 0) - (l.line.tunnel ? 1 : 0);
  for (const list of grid.values()) for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
    const [la, a0, a1] = segs[list[p]], [lb, b0, b1] = segs[list[q]];
    if (la === lb) continue;
    if (a0 === b0 || a0 === b1 || a1 === b0 || a1 === b1) continue;
    const A = L[la], B = L[lb];
    if (level(A) === level(B)) continue;
    const rx = X[a1] - X[a0], rz = Z[a1] - Z[a0], sx = X[b1] - X[b0], sz = Z[b1] - Z[b0], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) continue;
    const qx = X[b0] - X[a0], qz = Z[b0] - Z[a0], t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const [up, upT, dn, dnT, upSeg, dnSeg] = level(A) > level(B) ? [A, t, B, u, [a0, a1], [b0, b1]] : [B, u, A, t, [b0, b1], [a0, a1]];
    const key = upSeg.join() + '|' + dnSeg.join();
    if (crossings.some(c => c.key === key)) continue;
    crossings.push({ key, up, dn, upSeg, dnSeg, upT, dnT, clear: dn.line.rail ? 7.5 : up.line.rail ? 6.8 : up.line.kind === 'path' ? 6.4 : OVER_CLEAR });
  }
  // relax: lift (or sink) at the crossings, spread at the grade along the network, repeat until it holds
  let out = Float64Array.from(base);
  const at = (seg, f) => out[seg[0]] + (out[seg[1]] - out[seg[0]]) * f;
  for (let iter = 0; iter < 6; iter++) {
    const L0 = Float64Array.from(lo), H0 = Float64Array.from(hi);
    for (const c of crossings) {
      if (c.up.line.tunnel || (c.dn.line.tunnel && !c.up.line.bridge)) { const need = at(c.upSeg, c.upT) - c.clear; for (const v of c.dnSeg) H0[v] = Math.min(H0[v], need); }
      else {
        // the road below at its own ground-fitted height (unless it is itself raised: a ramp under a flyover): measuring
        // it after the lift spread to it through a junction made a loop of paths climb 6 m a round (2026-12-27)
        const below = level(c.dn) > 0 ? at(c.dnSeg, c.dnT) : base[c.dnSeg[0]] + (base[c.dnSeg[1]] - base[c.dnSeg[0]]) * c.dnT;
        const need = below + c.clear; for (const v of c.upSeg) L0[v] = Math.max(L0[v], need);
      }
    }
    // max-plus spread of the lower bounds (cones at the grade), min-plus of the upper ones
    const up = Float64Array.from(base, (b, v) => Math.max(b, L0[v]));
    const hp = new MaxHeap();
    for (let v = 0; v < n; v++) if (L0[v] > base[v]) hp.push(up[v], v);
    while (hp.size) { const [k, v] = hp.pop(); if (k < up[v]) continue; const A = adj[v]; for (let j = 0; j < A.length; j += 2) { const w = A[j], cand = k - grade[w] * 0.92 * A[j + 1]; if (cand > up[w]) { up[w] = cand; hp.push(cand, w); } } }
    const dn = Float64Array.from(up, (u, v) => Math.min(u, H0[v]));
    const hq = new MaxHeap();
    for (let v = 0; v < n; v++) if (H0[v] < up[v]) hq.push(-dn[v], v);
    while (hq.size) { const [k, v] = hq.pop(); const cur = -k; if (cur > dn[v]) continue; const A = adj[v]; for (let j = 0; j < A.length; j += 2) { const w = A[j], cand = cur + grade[w] * 0.92 * A[j + 1]; if (cand < dn[w]) { dn[w] = cand; hq.push(-cand, w); } } }
    const before = out;
    out = dn;
    let moved = 0; for (let v = 0; v < n; v++) moved = Math.max(moved, Math.abs(out[v] - before[v]));
    if (moved < 0.05 && iter > 0) break;
  }
  // bridge decks: at least the straight line between their ends (a deck never sags to the river)
  for (const l of L) {
    if (!l.line.bridge || l.vs.length < 3) continue;
    const a = l.vs[0], b = l.vs[l.vs.length - 1];
    let s = 0; const S = [0];
    for (let i = 1; i < l.vs.length; i++) { s += Math.hypot(X[l.vs[i]] - X[l.vs[i - 1]], Z[l.vs[i]] - Z[l.vs[i - 1]]); S.push(s); }
    for (let i = 1; i < l.vs.length - 1; i++) { const v = l.vs[i], f = S[i] / (s || 1); out[v] = Math.max(out[v], out[a] + (out[b] - out[a]) * f, lo[v]); }
  }
  // how each crossing turned out (report: [{ x, z, clear, need, short, up, dn }])
  if (report) for (const c of crossings) {
    const ya = at(c.upSeg, c.upT), yb = at(c.dnSeg, c.dnT), x = X[c.upSeg[0]] + (X[c.upSeg[1]] - X[c.upSeg[0]]) * c.upT, z = Z[c.upSeg[0]] + (Z[c.upSeg[1]] - Z[c.upSeg[0]]) * c.upT;
    report.push({ x, z, clear: ya - yb, need: c.clear, short: Math.max(0, c.clear - (ya - yb)), up: c.up.line.name || '', dn: c.dn.line.name || '' });
  }
  return L.map(l => Float32Array.from(l.orig, i => out[l.vs[i]]));
}

// ------------------------------------------------------------------------------------------- polylines → pieces
export function smoothPolyline(pts, { radius = 40 } = {}) {
  const P = [];
  for (const p of pts) { const q = P[P.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) P.push(p); }
  if (P.length < 2) return [];
  const pieces = [];
  let cur = P[0];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    const turn = wrapPi(h2 - h1), th = Math.abs(turn);
    if (th < 0.004 || th > Math.PI * 0.97) { continue; }
    const L1 = Math.hypot(b[0] - cur[0], b[1] - cur[1]), L2 = Math.hypot(c[0] - b[0], c[1] - b[1]) / 2;
    const tmax = Math.min(L1, L2) * 0.98;
    const r = Math.min(radius, tmax / Math.tan(th / 2));
    if (r < 0.3) continue;
    const t = r * Math.tan(th / 2);
    const s = [b[0] - Math.cos(h1) * t, b[1] - Math.sin(h1) * t];
    if (Math.hypot(s[0] - cur[0], s[1] - cur[1]) > 0.01) pieces.push({ type: 'line', x0: cur[0], z0: cur[1], x1: s[0], z1: s[1] });
    const dir = turn > 0 ? 1 : -1;
    const cx = s[0] - dir * r * Math.sin(h1), cz = s[1] + dir * r * Math.cos(h1);
    const a0 = h1 - dir * Math.PI / 2;
    pieces.push({ type: 'arc', cx, cz, r, a0, a1: a0 + dir * th, dir });
    cur = [b[0] + Math.cos(h2) * t, b[1] + Math.sin(h2) * t];
  }
  const last = P[P.length - 1];
  if (Math.hypot(last[0] - cur[0], last[1] - cur[1]) > 0.01 || !pieces.length) pieces.push({ type: 'line', x0: cur[0], z0: cur[1], x1: last[0], z1: last[1] });
  return pieces;
}

// ------------------------------------------------------------------------------------------- ways → network
export function importWays(net, ways, { flowAngle = 22 * Math.PI / 180, groundAt = net.groundAt } = {}) {
  const uses = new Map();
  for (const w of ways) for (let i = 0; i < w.pts.length; i++) { const k = keyOf(w.pts[i][0], w.pts[i][1]); uses.set(k, (uses.get(k) || 0) + (i === 0 || i === w.pts.length - 1 ? 2 : 1)); }
  // runs between node vertices (ends, and vertices two ways share)
  const runs = [];
  for (const w of ways) {
    if (w.pts.length < 2) continue;
    let start = 0;
    for (let i = 1; i < w.pts.length; i++) {
      const k = keyOf(w.pts[i][0], w.pts[i][1]);
      if (i === w.pts.length - 1 || uses.get(k) >= 2) { runs.push({ w, i0: start, i1: i }); start = i; }
    }
  }
  // a run that starts and ends on the same vertex (a loop) is split in two
  const split = [];
  for (const r of runs) {
    const a = r.w.pts[r.i0], b = r.w.pts[r.i1];
    if (keyOf(a[0], a[1]) === keyOf(b[0], b[1]) && r.i1 - r.i0 >= 2) { const m = (r.i0 + r.i1) >> 1; split.push({ w: r.w, i0: r.i0, i1: m }, { w: r.w, i0: m, i1: r.i1 }); }
    else split.push(r);
  }
  // nodes: a node's height is its runs' end heights (the same vertex → the same height from solveHeights)
  const nodeAt = new Map(), ends = new Map();
  for (const r of split) for (const i of [r.i0, r.i1]) { const p = r.w.pts[i], k = keyOf(p[0], p[1]); if (!ends.has(k)) ends.set(k, { x: p[0], z: p[1], ys: [], legs: [] }); const E = ends.get(k); E.ys.push(r.w.ys ? r.w.ys[i] : groundAt(p[0], p[1])); }
  // headings of each run at each end (for the flow test)
  for (const r of split) {
    const P = r.w.pts, a = P[r.i0], a1 = P[r.i0 + 1], b = P[r.i1], b1 = P[r.i1 - 1];
    ends.get(keyOf(a[0], a[1])).legs.push({ h: Math.atan2(a1[1] - a[1], a1[0] - a[0]), kind: r.w.kind });
    ends.get(keyOf(b[0], b[1])).legs.push({ h: Math.atan2(b1[1] - b[1], b1[0] - b[0]), kind: r.w.kind });
  }
  for (const [k, E] of ends) {
    const y = E.ys.reduce((s, v) => s + v, 0) / E.ys.length;
    let type = null;
    if (E.legs.length === 3 && E.legs.every(l => kindOf(l.kind).oneway)) {
      // a shallow Y of one-way roads: a ramp peeling off or joining
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const d = Math.abs(wrapPi(E.legs[i].h - E.legs[j].h)); if (d < flowAngle) type = 'flow'; }
    }
    nodeAt.set(k, net.addNode({ x: E.x, z: E.z, y, type }));
  }
  const edges = [];
  let skipped = 0;
  for (const r of split) {
    const w = r.w, P = w.pts.slice(r.i0, r.i1 + 1), Y = w.ys ? Array.from(w.ys).slice(r.i0, r.i1 + 1) : P.map(p => groundAt(p[0], p[1]));
    const a = nodeAt.get(keyOf(P[0][0], P[0][1])), b = nodeAt.get(keyOf(P[P.length - 1][0], P[P.length - 1][1]));
    let polyLen = 0; const S = [0];
    for (let i = 1; i < P.length; i++) { polyLen += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); S.push(polyLen); }
    if (polyLen < 1 || a === b) { skipped++; continue; }
    const K = kindOf(w.kind);
    const pieces = smoothPolyline(P, { radius: Math.max(K.minRadius * 0.5, Math.min(K.designRadius, 60)) });
    if (!pieces.length) { skipped++; continue; }
    const pts = sampleRoad(pieces, STEP), Lp = pts[pts.length - 1].s;
    // heights: by share of length (arcs cut corners a little, so the smoothed line is a touch shorter)
    let j = 0;
    const ys = pts.map(p => { const s = p.s / Lp * polyLen; while (j < S.length - 2 && S[j + 1] < s) j++; const f = Math.max(0, Math.min(1, (s - S[j]) / ((S[j + 1] - S[j]) || 1))); return Y[j] + (Y[j + 1] - Y[j]) * f; });
    const kinds = pts.map((p, i) => {
      if (w.bridge) return 'bridge';
      if (w.tunnel) return 'tunnel';
      const d = ys[i] - groundAt(p.x, p.z);
      return d > 0.5 ? 'fill' : d < -0.5 ? 'cut' : 'ground';
    });
    edges.push(net.addEdgeRaw({ a, b, kind: w.kind, lanes: w.lanes ?? null, pieces, ys, kinds, name: w.name || '', route: w.route || null, layer: w.kind === 'ramp' || w.bridge ? 1 : 0 }));
  }
  return { nodes: nodeAt, edges, skipped };
}

// ------------------------------------------------------------------------------------------- controls from the map
export function controlsFromMap(net, { signals = [], stops = [], allStops = [], reach = 22 } = {}) {
  const near = (list, n, r) => list.some(([x, z]) => Math.abs(x - n.x) < r && Math.abs(z - n.z) < r && Math.hypot(x - n.x, z - n.z) < r);
  let sig = 0, stop = 0;
  for (const n of net.nodes()) {
    if (n.type !== 'junction' || n.legs < 3) continue;
    if (near(signals, n, reach)) { net.setControl(n.id, 'signal'); sig++; }
    else if (near(allStops, n, reach)) { net.setControl(n.id, 'allstop'); stop++; }
    else if (n.control === 'signal') { net.setControl(n.id, 'stop-minor'); stop++; }
    else if (near(stops, n, 12)) stop++;
  }
  return { signals: sig, stops: stop };
}

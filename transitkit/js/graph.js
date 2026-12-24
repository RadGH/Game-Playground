// Transit Kit — the track graph: nodes (track ends, joins and switches), edges (one double track each), stations.
// Pure (no three.js, no DOM). JSON-safe for saves and for sending over a network.
//
//   const g = createTrackGraph(json?)
//   g.addTrack({ pieces | samples, ys, kinds, kind, step }) → edge id
//      An end within `joinDist` (0.3 tiles) of a node joins it; an end within it of an edge's middle splits that edge in
//      two and makes a switch — both only when the directions agree within `joinAngle` (10°). g.lastAdd says what
//      happened: { id, a: 'node' | 'split' | 'new', b: …, refused: [why…] }. Only tracks of the same kind join (freight
//      counts as regional): a tram line laid over a regional one just crosses it.
//   g.nearest(x, z, maxDist) → { edge, s, x, z, y, heading, dist, node?, end? } | null   (node / end when s is at an end)
//   g.removeEdge(id), g.path(fromNode, toNode) → { length, steps: [{ edge, dir }] } | null
//   g.addStation({ edge, s, length, name, kind?, dry? }) → { ok, id?, s?, why? }  (only on a nearly straight stretch;
//      dry: true only asks — nothing is added)
//   g.stations(), g.station(id), g.removeStation(id), g.edges(), g.edge(id), g.nodes(), g.node(id), g.pointAt(edge, s)
//   g.version (bumped on every change), g.toJSON()
//
// Direction rules: each node has a heading; an edge end at a node is on side +1 when the edge leaves the node along
// that heading, −1 when it leaves against it. A train arriving through a side-σ end may leave only by a side −σ end
// (no reversing at a switch).

import { sampleTrack, splitPieces, wrapPi, axisDiff, pieceLength, piecePoint } from './track.js';
import { SPAN_KINDS } from './profile.js';

export const JOIN_DIST = 0.3, JOIN_ANGLE = 10 * Math.PI / 180;
const r5 = v => Math.round(v * 1e5) / 1e5;

export function createTrackGraph(json = null, { joinDist = JOIN_DIST, joinAngle = JOIN_ANGLE, straightTol = 4 * Math.PI / 180 } = {}) {
  const nodes = new Map(), edges = new Map(), stations = new Map();
  let next = { node: 1, edge: 1, station: 1 };
  const g = { version: 0, lastAdd: null };

  // ---------- edges ----------
  function makeEdge(id, a, b, kind, pieces, step, ys, kinds, pts = null) {
    pts = pts || sampleTrack(pieces, step);
    const n = pts.length;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const e = { id, a, b, kind, pieces, step, pts, ys: Float32Array.from(ys.length === n ? ys : resample(ys, n)), kinds: kinds.length === n ? kinds.slice() : resampleKinds(kinds, n), length: pts[n - 1].s, box: [x0, z0, x1, z1] };
    return e;
  }
  const resample = (arr, n) => { const out = new Float32Array(n); for (let i = 0; i < n; i++) { const f = n > 1 ? i * (arr.length - 1) / (n - 1) : 0, j = Math.floor(f), t = f - j; out[i] = arr[j] * (1 - t) + (arr[Math.min(arr.length - 1, j + 1)] ?? arr[j]) * t; } return out; };
  const resampleKinds = (arr, n) => Array.from({ length: n }, (_, i) => arr[Math.round(n > 1 ? i * (arr.length - 1) / (n - 1) : 0)] || 'ground');

  /** Index of the sample at or before s (samples are ascending in s). */
  function idx(e, s) {
    const p = e.pts;
    let lo = 0, hi = p.length - 1;
    if (s <= 0) return 0;
    if (s >= p[hi].s) return hi - 1 < 0 ? 0 : hi - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
    return lo;
  }
  /** Point on an edge at distance s: { x, z, y, heading, k, kind }. */
  function pointAt(edgeId, s) {
    const e = typeof edgeId === 'object' ? edgeId : edges.get(edgeId);
    if (!e) return null;
    s = Math.max(0, Math.min(e.length, s));
    const i = idx(e, s), j = Math.min(e.pts.length - 1, i + 1), a = e.pts[i], b = e.pts[j];
    const t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const dh = wrapPi(b.heading - a.heading);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: e.ys[i] + (e.ys[j] - e.ys[i]) * t, heading: wrapPi(a.heading + dh * t), k: t < 0.5 ? a.k : b.k, kind: t < 0.5 ? e.kinds[i] : e.kinds[j], s };
  }
  /** The heading leaving the node along this edge end. */
  const awayHeading = (e, end) => end === 'a' ? e.pts[0].heading : wrapPi(e.pts[e.pts.length - 1].heading + Math.PI);
  const sideOf = (e, end) => { const n = nodes.get(end === 'a' ? e.a : e.b); return Math.cos(awayHeading(e, end) - n.h) >= 0 ? 1 : -1; };
  function ends(nodeId) {
    const out = [];
    for (const e of edges.values()) {
      if (e.a === nodeId) out.push({ edge: e.id, end: 'a', side: sideOf(e, 'a') });
      if (e.b === nodeId) out.push({ edge: e.id, end: 'b', side: sideOf(e, 'b') });
    }
    return out;
  }

  // ---------- nodes ----------
  function newNode(x, z, y, h) { const id = 'n' + next.node++; nodes.set(id, { id, x, z, y, h: wrapPi(h) }); return id; }
  /** Kinds that may share a node: the same kind, or freight on regional track. */
  const sameTrack = (a, b) => (a === 'freight' ? 'regional' : a) === (b === 'freight' ? 'regional' : b);
  const nodeKindOk = (nid, kind) => !kind || ends(nid).every(en => sameTrack(edges.get(en.edge).kind, kind));
  function nearNode(x, z, h, kind = null) {
    let best = null, bd = joinDist;
    for (const n of nodes.values()) { const d = Math.hypot(n.x - x, n.z - z); if (d <= bd && axisDiff(n.h, h) <= joinAngle && nodeKindOk(n.id, kind)) { bd = d; best = n; } }
    return best;
  }

  /** Nearest point on any edge. */
  function nearest(x, z, maxDist = Infinity, filter = null) {
    let best = null;
    for (const e of edges.values()) {
      if (filter && !filter(e)) continue;
      const lim = best ? best.dist : maxDist;
      if (x < e.box[0] - lim || x > e.box[2] + lim || z < e.box[1] - lim || z > e.box[3] + lim) continue;
      const p = e.pts;
      for (let i = 0; i + 1 < p.length; i++) {
        const ax = p[i].x, az = p[i].z, bx = p[i + 1].x, bz = p[i + 1].z;
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0;
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
        if (d <= (best ? best.dist : maxDist)) best = { edge: e.id, s: p[i].s + (p[i + 1].s - p[i].s) * t, dist: d };
      }
    }
    if (!best) return null;
    const e = edges.get(best.edge), pt = pointAt(e, best.s);
    const out = { ...best, x: pt.x, z: pt.z, y: pt.y, heading: pt.heading, kind: pt.kind };
    if (best.s <= joinDist) { out.node = e.a; out.end = 'a'; }
    else if (best.s >= e.length - joinDist) { out.node = e.b; out.end = 'b'; }
    return out;
  }

  function stationsOn(edgeId) { return [...stations.values()].filter(st => st.edge === edgeId); }

  /** Split an edge at s: a new node there, two new edges, stations moved over. Returns the node id or null. */
  function split(edgeId, s) {
    const e = edges.get(edgeId);
    if (!e || s <= joinDist || s >= e.length - joinDist) return null;
    if (stationsOn(edgeId).some(st => Math.abs(st.s - s) < st.length / 2 + 0.2)) return null;
    const pt = pointAt(e, s);
    const nid = newNode(pt.x, pt.z, pt.y, pt.heading);
    const [p1, p2] = e.pieces ? splitPieces(e.pieces, s) : [null, null];
    const part = (sFrom, sTo, piecesPart) => {
      const pts = piecesPart ? sampleTrack(piecesPart, e.step) : slicePts(e, sFrom, sTo);
      const ys = pts.map(p => pointAt(e, p.s + sFrom).y);
      const kinds = pts.map(p => pointAt(e, p.s + sFrom).kind);
      return { pts, ys, kinds };
    };
    const A = part(0, s, p1), B = part(s, e.length, p2);
    const id1 = 'e' + next.edge++, id2 = 'e' + next.edge++;
    edges.delete(edgeId);
    edges.set(id1, makeEdge(id1, e.a, nid, e.kind, p1, e.step, A.ys, A.kinds, A.pts));
    edges.set(id2, makeEdge(id2, nid, e.b, e.kind, p2, e.step, B.ys, B.kinds, B.pts));
    for (const st of stationsOn(edgeId)) { if (st.s < s) st.edge = id1; else { st.edge = id2; st.s -= s; } }
    g.version++;
    return nid;
  }
  function slicePts(e, s0, s1) {
    const out = [pointAt(e, s0)];
    for (const p of e.pts) if (p.s > s0 + 1e-9 && p.s < s1 - 1e-9) out.push(p);
    out.push(pointAt(e, s1));
    return out.map(p => ({ x: p.x, z: p.z, heading: p.heading, k: p.k || 0, s: p.s - s0 }));
  }

  /** Where would a track end at (x, z) heading h join? (Used by addTrack and by a ghost before it is laid.) */
  function joinFor(x, z, h, { dryRun = true, kind = null } = {}) {
    const n = nearNode(x, z, h, kind);
    if (n) return { how: 'node', node: n.id, x: n.x, z: n.z, y: n.y };
    const near = nearest(x, z, joinDist, kind ? e => sameTrack(e.kind, kind) : null);
    if (near && !near.node) {
      if (axisDiff(near.heading, h) > joinAngle) return { how: 'new', refused: 'crosses a track at an angle (branches leave a track within 10° of its direction)' };
      if (dryRun) return { how: 'split', edge: near.edge, s: near.s, x: near.x, z: near.z, y: near.y };
      const nid = split(near.edge, near.s);
      if (!nid) return { how: 'new', refused: 'too close to a station or a track end to branch here' };
      const nn = nodes.get(nid);
      return { how: 'split', node: nid, x: nn.x, z: nn.z, y: nn.y };
    }
    if (near && near.node) {
      const nn = nodes.get(near.node);
      return { how: 'new', refused: axisDiff(nn.h, h) > joinAngle ? 'meets a track end at an angle' : 'near a track end' };
    }
    return { how: 'new' };
  }

  function addTrack({ pieces = null, samples = null, ys, kinds, kind = 'regional', step = 0.25 } = {}) {
    if (!pieces && samples) {
      pieces = [];
      for (let i = 0; i + 1 < samples.length; i++) pieces.push({ type: 'line', x0: samples[i].x, z0: samples[i].z, x1: samples[i + 1].x, z1: samples[i + 1].z });
      step = samples.length > 1 ? samples[1].s - samples[0].s : step;
    }
    if (!pieces || !pieces.length) throw new Error('addTrack needs pieces or samples');
    pieces = pieces.map(p => ({ ...p }));
    let pts = samples && !pieces.some(p => p.type === 'arc') ? samples.map(p => ({ x: p.x, z: p.z, heading: p.heading, s: p.s, k: p.k || 0 })) : sampleTrack(pieces, step);
    const n = pts.length;
    ys = ys ? Array.from(ys) : new Array(n).fill(0);
    kinds = kinds ? Array.from(kinds) : new Array(n).fill('ground');
    const refused = [];
    const p0 = pts[0], p1 = pts[n - 1];
    const ja = joinFor(p0.x, p0.z, p0.heading, { dryRun: false, kind });
    if (ja.refused) refused.push('start: ' + ja.refused);
    const a = ja.node || newNode(p0.x, p0.z, ys[0], p0.heading);
    const jb = joinFor(p1.x, p1.z, p1.heading, { dryRun: false, kind });
    if (jb.refused) refused.push('end: ' + jb.refused);
    const b = jb.node || newNode(p1.x, p1.z, ys[n - 1], p1.heading);
    // snap the ends onto the joined nodes (a few cm at most)
    // (plan from nearest() / joinFor()'s point for an exact join; this only mops up the last few cm)
    const snap = (end, node) => {
      const nd = nodes.get(node), first = end === 'a';
      const k = first ? 0 : pieces.length - 1, p = pieces[k];
      const pt = first ? piecePoint(p, 0) : piecePoint(p, pieceLength(p));
      const dx = nd.x - pt.x, dz = nd.z - pt.z;
      if (p.type === 'line') pieces[k] = first ? { ...p, x0: nd.x, z0: nd.z } : { ...p, x1: nd.x, z1: nd.z };
      else {
        // an arc keeps its radius and its tangent: shift it whole, and drag the neighbouring line's end with it
        pieces[k] = { ...p, cx: p.cx + dx, cz: p.cz + dz };
        const j = first ? 1 : pieces.length - 2, q = pieces[j];
        if (q && q.type === 'line' && j !== k) pieces[j] = first ? { ...q, x0: q.x0 + dx, z0: q.z0 + dz } : { ...q, x1: q.x1 + dx, z1: q.z1 + dz };
      }
      if (first) ys[0] = nd.y; else ys[n - 1] = nd.y;
    };
    if (ja.node) snap('a', a);
    if (jb.node) snap('b', b);
    if (ja.node || jb.node) pts = sampleTrack(pieces, step);
    const id = 'e' + next.edge++;
    edges.set(id, makeEdge(id, a, b, kind, pieces, step, ys, kinds, pts.length === n ? pts : null));
    g.version++;
    g.lastAdd = { id, a: ja.how, b: jb.how, refused };
    return id;
  }

  function removeEdge(id) {
    const e = edges.get(id);
    if (!e) return false;
    edges.delete(id);
    for (const st of stationsOn(id)) stations.delete(st.id);
    for (const nid of [e.a, e.b]) if (nodes.has(nid) && !ends(nid).length) nodes.delete(nid);
    g.version++;
    return true;
  }

  // ---------- routing ----------
  /**
   * Shortest way between two positions on the graph without reversing at a switch.
   * from: { edge, s }, dir: +1 / −1 (along / against the edge) or 0 (either); to: { edge, s }.
   * → { length, legs: [{ edge, dir, s0, s1 }], startDir, arriveDir } | null
   */
  function route(from, dir, to) {
    const fe = edges.get(from.edge), te = edges.get(to.edge);
    if (!fe || !te) return null;
    let best = null;
    const consider = c => { if (!best || c.length < best.length - 1e-9) best = c; };
    const dirs = dir ? [dir] : [1, -1];
    for (const d of dirs) {
      if (from.edge === to.edge && (d > 0 ? to.s >= from.s : to.s <= from.s)) consider({ length: Math.abs(to.s - from.s), legs: [{ edge: fe.id, dir: d, s0: from.s, s1: to.s }], startDir: d, arriveDir: d });
      // Dijkstra over (node, arrival side)
      const startNode = d > 0 ? fe.b : fe.a, startEnd = d > 0 ? 'b' : 'a';
      const first = { length: d > 0 ? fe.length - from.s : from.s, leg: { edge: fe.id, dir: d, s0: from.s, s1: d > 0 ? fe.length : 0 } };
      const dist = new Map(), prev = new Map(), open = [];
      const key0 = startNode + '|' + sideOf(fe, startEnd);
      dist.set(key0, first.length); prev.set(key0, null); open.push([first.length, startNode, sideOf(fe, startEnd), key0]);
      const legOf = new Map([[key0, first.leg]]);
      let targetBest = null;
      while (open.length) {
        open.sort((p, q) => p[0] - q[0]);
        const [dd, nid, side, key] = open.shift();
        if (dd > (dist.get(key) ?? Infinity) + 1e-12) continue;
        if (targetBest && dd >= targetBest.length) break;
        for (const en of ends(nid)) {
          if (en.side === side) continue;
          const e = edges.get(en.edge), ed = en.end === 'a' ? 1 : -1;
          if (e.id === to.edge) {
            const len = dd + (ed > 0 ? to.s : e.length - to.s);
            if (!targetBest || len < targetBest.length) targetBest = { length: len, key, leg: { edge: e.id, dir: ed, s0: ed > 0 ? 0 : e.length, s1: to.s }, arriveDir: ed };
          }
          const farEnd = ed > 0 ? 'b' : 'a', farNode = ed > 0 ? e.b : e.a, farSide = sideOf(e, farEnd);
          const nk = farNode + '|' + farSide, nd = dd + e.length;
          if (nd < (dist.get(nk) ?? Infinity) - 1e-12) {
            dist.set(nk, nd); prev.set(nk, key); legOf.set(nk, { edge: e.id, dir: ed, s0: ed > 0 ? 0 : e.length, s1: ed > 0 ? e.length : 0 });
            open.push([nd, farNode, farSide, nk]);
          }
        }
      }
      if (targetBest) {
        const legs = [targetBest.leg];
        let k = targetBest.key;
        while (k) { legs.unshift(legOf.get(k)); k = prev.get(k); }
        consider({ length: targetBest.length, legs: legs.filter(l => Math.abs(l.s1 - l.s0) > 1e-9), startDir: d, arriveDir: targetBest.arriveDir });
      }
    }
    return best;
  }

  /** Shortest way from one node to another (no reversing at switches). → { length, steps: [{ edge, dir }] } | null */
  function path(fromNode, toNode) {
    if (!nodes.has(fromNode) || !nodes.has(toNode)) return null;
    if (fromNode === toNode) return { length: 0, steps: [] };
    let best = null;
    for (const st of ends(fromNode)) {
      const e = edges.get(st.edge), from = { edge: e.id, s: st.end === 'a' ? 0 : e.length };
      for (const en of ends(toNode)) {
        const te = edges.get(en.edge), to = { edge: te.id, s: en.end === 'a' ? 0 : te.length };
        const r = route(from, st.end === 'a' ? 1 : -1, to);
        if (r && (!best || r.length < best.length)) best = r;
      }
    }
    return best && { length: best.length, steps: best.legs.map(l => ({ edge: l.edge, dir: l.dir })) };
  }

  // ---------- stations ----------
  function addStation({ edge, s, length = 6, name = '', kind = null, dry = false } = {}) {
    const e = edges.get(edge);
    if (!e) return { ok: false, why: 'no track there' };
    if (e.length < length) return { ok: false, why: 'this stretch of track is shorter than the platform (' + round1(length) + ' tiles)' };
    s = Math.max(length / 2, Math.min(e.length - length / 2, s));
    const mid = pointAt(e, s);
    let worst = 0;
    for (let t = s - length / 2; t <= s + length / 2 + 1e-9; t += Math.min(0.25, length / 8)) {
      const p = pointAt(e, t);
      worst = Math.max(worst, Math.abs(wrapPi(p.heading - mid.heading)));
      if (p.kind === 'tunnel' && (kind || e.kind) !== 'metro') return { ok: false, why: 'stations can’t go in a tunnel (only the metro’s can)' };
    }
    if (worst > straightTol) return { ok: false, why: 'a platform needs straight track: this stretch curves ' + Math.round(worst * 180 / Math.PI) + '° over ' + round1(length) + ' tiles' };
    for (const st of stationsOn(edge)) if (Math.abs(st.s - s) < (st.length + length) / 2 + 0.5) return { ok: false, why: 'too close to ' + (st.name || 'another station') };
    if (dry) return { ok: true, s };             // only asking (a ghost): nothing is added
    const id = 's' + next.station++;
    stations.set(id, { id, edge, s, length, name: name || 'Station ' + id.slice(1), kind: kind || e.kind });
    g.version++;
    return { ok: true, id, s };
  }
  const round1 = v => Math.round(v * 10) / 10;
  function stationView(st) { const p = pointAt(st.edge, st.s); return { ...st, x: p.x, z: p.z, y: p.y, heading: p.heading }; }

  // ---------- JSON ----------
  function toJSON() {
    const kindIx = k => Math.max(0, SPAN_KINDS.indexOf(k));
    return {
      format: 'transitkit-graph/1',
      next: { ...next },
      nodes: [...nodes.values()].map(n => [n.id, r5(n.x), r5(n.z), r5(n.y), r5(n.h)]),
      edges: [...edges.values()].map(e => {
        const ys = [];
        let prevQ = 0;
        for (let i = 0; i < e.ys.length; i++) { const q = Math.round(e.ys[i] * 1000); ys.push(q - prevQ); prevQ = q; }
        const kr = [];
        for (let i = 0; i < e.kinds.length; i++) if (!i || e.kinds[i] !== e.kinds[i - 1]) kr.push(kindIx(e.kinds[i]), i);
        return {
          id: e.id, a: e.a, b: e.b, kind: e.kind, step: e.step,
          pieces: e.pieces.map(p => p.type === 'line' ? [0, r5(p.x0), r5(p.z0), r5(p.x1), r5(p.z1)] : [1, r5(p.cx), r5(p.cz), r5(p.r), r5(p.a0), r5(p.a1), p.dir]),
          ys, kinds: kr,
        };
      }),
      stations: [...stations.values()].map(st => ({ id: st.id, edge: st.edge, s: r5(st.s), length: st.length, name: st.name, kind: st.kind })),
    };
  }
  function load(j) {
    if (!j) return;
    if (j.format !== 'transitkit-graph/1') throw new Error('not a transitkit graph');
    next = { ...j.next };
    for (const [id, x, z, y, h] of j.nodes) nodes.set(id, { id, x, z, y, h });
    for (const ej of j.edges) {
      const pieces = ej.pieces.map(p => p[0] === 0 ? { type: 'line', x0: p[1], z0: p[2], x1: p[3], z1: p[4] } : { type: 'arc', cx: p[1], cz: p[2], r: p[3], a0: p[4], a1: p[5], dir: p[6] });
      const ys = [];
      let q = 0;
      for (const d of ej.ys) { q += d; ys.push(q / 1000); }
      const kinds = new Array(ys.length);
      for (let k = 0; k < ej.kinds.length; k += 2) { const end = k + 3 < ej.kinds.length ? ej.kinds[k + 3] : ys.length; for (let i = ej.kinds[k + 1]; i < end; i++) kinds[i] = SPAN_KINDS[ej.kinds[k]]; }
      edges.set(ej.id, makeEdge(ej.id, ej.a, ej.b, ej.kind, pieces, ej.step, ys, kinds));
    }
    for (const st of j.stations || []) stations.set(st.id, { ...st });
  }
  load(json);

  Object.assign(g, {
    addTrack, removeEdge, nearest, joinFor, route, path, pointAt, ends, split,
    addStation,
    removeStation: id => { const ok = stations.delete(id); if (ok) g.version++; return ok; },
    stations: () => [...stations.values()].map(stationView),
    station: id => stations.has(id) ? stationView(stations.get(id)) : null,
    edges: () => [...edges.values()], edge: id => edges.get(id) || null,
    nodes: () => [...nodes.values()], node: id => nodes.get(id) || null,
    toJSON,
    pieceLength,
  });
  return g;
}

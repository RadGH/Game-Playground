// Road Kit — the road network: nodes (road ends, joins, junctions, roundabouts, merges), edges (one road each, any kind,
// any curve). Pure (no three.js, no DOM); JSON-safe for saves.
//
//   const net = createRoadNetwork(json?, { groundAt, waterAt })
//   net.preview(spec) → { ok, why?, pieces, samples, profile, ends: [A, B], crossings: [{ x, z, s, how: 'junction'|'over'|'under', edge }] }
//   net.addRoad(spec) → { ok, why?, edges: [ids], nodes: [ids] }
//     spec = { from: {x, z}, to: {x, z}, via?: {x, z}, kind, lanes?, name?, cross: 'auto' | 'junction' | 'over' | 'under' }
//     An end near a node joins it (a lone road end is continued smoothly: same heading); an end on a road's middle
//     splits that road (a T junction, at any angle down to 25°). Where the new road crosses another one it makes a
//     junction (both at grade, close in height) or passes over / under it on a bridge (`cross`, or always when a freeway
//     is involved). Its height profile follows the ground at the kind's grade.
//   net.removeEdge(id) — joins the two halves of a road again when a junction goes away.
//   net.addRoundabout({ x, z, r }) → node id   (legs laid to it later join its ring)
//   net.addNode({ x, z, y, type }) / net.addEdgeRaw({ a, b, kind, lanes, pieces, ys?, offA?, offB?, name? })  (interchanges)
//   net.nearest(x, z, maxDist, filter?) → { edge, s, x, z, y, heading, dist, node?, end? }
//   net.legs(nodeId) → [{ edge, end: 'a'|'b', h (outward heading), kind, sec, off }]
//   net.nodes(), net.edges(), net.node(id), net.edge(id), net.pointAt(edge, s), net.setControl(node, control | null)
//   net.version (bumped on every change), net.toJSON()
import { planRoad, sampleRoad, segCross, along, alongArr, wrapPi, axisDiff, pieceLength, piecePoint, splitPieces, reversePieces, STEP } from './curve.js';
import { roadProfile, OVER_CLEAR, spansOf, SPAN_KINDS } from './profile.js';
import { kindOf, section } from './kinds.js';
import { autoControl } from './control.js';

export const SNAP = 7, MIN_LEG_ANGLE = 25 * Math.PI / 180;
const r4 = v => Math.round(v * 1e4) / 1e4;
const SURFACE = new Set(['ground', 'cut', 'fill']);

export function createRoadNetwork(json = null, { groundAt = () => 0, waterAt = () => false } = {}) {
  // the legs at each node are indexed once per change of the edges (a network built from map data has thousands of
  // edges: legs() scanning all of them for every node was the slow part of sync)
  let legIndex = null;
  class EdgeMap extends Map { set(k, v) { legIndex = null; return super.set(k, v); } delete(k) { legIndex = null; return super.delete(k); } }
  const nodes = new Map(), edges = new EdgeMap();
  let next = { node: 1, edge: 1 };
  const net = { version: 0, groundAt, waterAt };

  // ------------------------------------------------------------------ edges
  function makeEdge(id, a, b, spec) {
    const { kind, lanes = null, pieces, name = '', offA = 0, offB = 0, route = null, layer = null } = spec;
    const pts = sampleRoad(pieces, STEP);
    let ys = spec.ys, kinds = spec.kinds;
    if (!ys || ys.length !== pts.length) {
      const A = nodes.get(a), B = nodes.get(b);
      const pr = roadProfile(pts, { groundAt, waterAt, kind, startY: A?.y, endY: B?.y });
      ys = pr.y; kinds = pr.kind;
    }
    if (!kinds || kinds.length !== pts.length) kinds = new Array(pts.length).fill('ground');
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const sec = section(kind, lanes);
    const pad = sec.half;
    return {
      id, a, b, kind, lanes: lanes ?? sec.lanesEach, pieces, pts, ys: Float32Array.from(ys), kinds: kinds.slice(), length: pts[pts.length - 1].s,
      box: [x0 - pad, z0 - pad, x1 + pad, z1 + pad], name, sec, offA, offB, route, layer: layer ?? (kind === 'ramp' ? 1 : 0),
      spans: spansOf(kinds, pts.map(p => p.s)),
    };
  }
  const pointAt = (edge, s) => {
    const e = typeof edge === 'object' ? edge : edges.get(edge);
    if (!e) return null;
    const p = along(e.pts, Math.max(0, Math.min(e.length, s)));
    const y = alongArr(e.pts, e.ys, s);
    const i = Math.max(0, Math.min(e.pts.length - 1, Math.round((p.i ?? 0) + (p.t ?? 0))));
    return { x: p.x, z: p.z, y, heading: p.heading, k: p.k || 0, s, span: e.kinds[i] };
  };

  // ------------------------------------------------------------------ nodes
  function addNode({ x, z, y = null, type = null, r = 0, control = null } = {}) {
    const id = 'n' + next.node++;
    nodes.set(id, { id, x, z, y: y ?? groundAt(x, z), type, r, control, controlSet: !!control });
    net.version++;
    return id;
  }
  /** Every road end at a node, outward heading first. */
  function legs(nodeId) {
    if (!legIndex) { legIndex = new Map(); for (const e of edges.values()) for (const id of e.a === e.b ? [e.a] : [e.a, e.b]) { let l = legIndex.get(id); if (!l) legIndex.set(id, l = []); l.push(e); } }
    const out = [];
    for (const e of legIndex.get(nodeId) || []) {
      if (e.a === nodeId) out.push({ edge: e.id, end: 'a', h: e.pts[0].heading, kind: e.kind, sec: e.sec, off: e.offA, e });
      if (e.b === nodeId) out.push({ edge: e.id, end: 'b', h: wrapPi(e.pts[e.pts.length - 1].heading + Math.PI), kind: e.kind, sec: e.sec, off: e.offB, e });
    }
    out.sort((p, q) => p.h - q.h);
    return out;
  }
  /** What a node is, from what meets there. */
  function typeOf(n) {
    if (n.type === 'roundabout' || n.type === 'flow') return n.type;
    const L = legs(n.id);
    if (L.length <= 1) return 'end';
    if (L.length === 2 && axisDiff(L[0].h, L[1].h) < 12 * Math.PI / 180 && Math.cos(L[0].h - L[1].h) < 0) {
      if (L[0].kind !== L[1].kind) return 'transition';
      // the same road with a lane more one way (an added or dropped lane): the extra lane tapers in or out
      return JSON.stringify(L[0].sec.lanesPair) === JSON.stringify(L[1].sec.lanesPair) || JSON.stringify(L[0].sec.lanesPair) === JSON.stringify(L[1].sec.lanesPair.slice().reverse()) && L[0].end !== L[1].end ? 'join' : 'taper';
    }
    return 'junction';
  }
  function nodeView(n) {
    const type = typeOf(n);
    const L = legs(n.id);
    const control = type === 'junction' || type === 'roundabout' ? (n.controlSet ? n.control : autoControl(L, type)) : null;
    return { ...n, type, control, legs: L.length };
  }

  // ------------------------------------------------------------------ nearest
  function nearest(x, z, maxDist = Infinity, filter = null) {
    let best = null;
    for (const e of edges.values()) {
      if (filter && !filter(e)) continue;
      const lim = best ? best.dist : maxDist;
      if (x < e.box[0] - lim || x > e.box[2] + lim || z < e.box[1] - lim || z > e.box[3] + lim) continue;
      const p = e.pts;
      for (let i = 0; i + 1 < p.length; i++) {
        const dx = p[i + 1].x - p[i].x, dz = p[i + 1].z - p[i].z, L2 = dx * dx + dz * dz;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - p[i].x) * dx + (z - p[i].z) * dz) / L2)) : 0;
        const d = Math.hypot(p[i].x + dx * t - x, p[i].z + dz * t - z);
        if (d <= (best ? best.dist : maxDist)) best = { edge: e.id, s: p[i].s + (p[i + 1].s - p[i].s) * t, dist: d };
      }
    }
    if (!best) return null;
    const e = edges.get(best.edge), pt = pointAt(e, best.s);
    const out = { ...best, x: pt.x, z: pt.z, y: pt.y, heading: pt.heading, span: pt.span, kind: e.kind };
    if (best.s <= SNAP) { out.node = e.a; out.end = 'a'; } else if (best.s >= e.length - SNAP) { out.node = e.b; out.end = 'b'; }
    return out;
  }
  function nearNode(x, z, reach = SNAP) {
    let best = null, bd = Infinity;
    for (const n of nodes.values()) {
      const d = Math.hypot(n.x - x, n.z - z), lim = Math.max(reach, (n.type === 'roundabout' ? n.r : 0));
      if (d <= lim && d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // ------------------------------------------------------------------ resolving the two ends of a new road
  function resolveEnd(p, which, kind, other = null) {
    const half = section(kind).half;
    // an explicit attachment (interchange ramps): this node, this pose, this sideways offset from the node
    if (p.node && nodes.has(p.node)) {
      const n = nodes.get(p.node);
      return { how: 'node', node: n.id, x: p.x ?? n.x, z: p.z ?? n.z, y: n.y, ...(p.heading != null ? { heading: p.heading } : {}), off: p.off || 0, attach: true };
    }
    const withHeading = out => (p.heading != null ? { ...out, heading: p.heading } : out);
    if (p.free) return withHeading({ how: 'new', x: p.x, z: p.z });
    const n = nearNode(p.x, p.z, SNAP + 2);
    if (n) {
      const L = legs(n.id);
      if (n.type === 'roundabout') {
        // a leg meets the ring square-on: aim at the centre
        const aim = other || p, h = Math.atan2(aim.z - n.z, aim.x - n.x);     // outward from the centre, toward the road's other end
        const rr = n.r + 2;
        const x = n.x + Math.cos(h) * rr, z = n.z + Math.sin(h) * rr;
        return { how: 'node', node: n.id, x, z, y: n.y, heading: which === 'start' ? h : wrapPi(h + Math.PI), ring: true, at: { x: n.x, z: n.z } };
      }
      const out = { how: 'node', node: n.id, x: n.x, z: n.z, y: n.y };
      if (L.length === 1) {
        // continue a lone road end: leave along its direction
        const away = wrapPi(L[0].h + Math.PI);
        out.heading = which === 'start' ? away : wrapPi(away + Math.PI);
        out.continues = L[0].edge;
      }
      if (p.heading != null) out.heading = p.heading;
      return out;
    }
    const near = nearest(p.x, p.z, Math.max(4, half * 0.8 + 3), p.onto ? (e => e.name === p.onto) : null);
    if (near && !near.node) {
      const e = edges.get(near.edge);
      if (p.split || (e.kinds && SURFACE.has(near.span || 'ground') && kindOf(e.kind).atGrade !== false && kindOf(kind).atGrade !== false))
        return withHeading({ how: 'split', edge: near.edge, s: near.s, x: near.x, z: near.z, y: near.y, along: near.heading });
      if (kindOf(e.kind).atGrade === false || kindOf(kind).atGrade === false) return { how: 'new', x: p.x, z: p.z, refused: 'a ' + kindOf(e.kind === 'freeway' ? e.kind : kind).label.toLowerCase() + ' has no level junctions: use an interchange' };
    }
    return withHeading({ how: 'new', x: p.x, z: p.z });
  }

  // ------------------------------------------------------------------ crossings of a new centre line with the network
  function findCrossings(pts, skip) {
    const out = [];
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    for (const e of edges.values()) {
      if (e.box[2] < x0 || e.box[0] > x1 || e.box[3] < z0 || e.box[1] > z1) continue;
      for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j + 1 < e.pts.length; j++) {
        const c = segCross(pts[i], pts[i + 1], e.pts[j], e.pts[j + 1]);
        if (!c) continue;
        const s = pts[i].s + (pts[i + 1].s - pts[i].s) * c.t, se = e.pts[j].s + (e.pts[j + 1].s - e.pts[j].s) * c.u;
        if (skip(e, se, s)) continue;
        if (out.some(o => o.edge === e.id && Math.abs(o.se - se) < 3)) continue;
        const angle = axisDiffFull(pts[i].heading, e.pts[j].heading);
        out.push({ edge: e.id, s, se, x: c.x, z: c.z, angle });
      }
    }
    return out.sort((a, b) => a.s - b.s);
  }
  const axisDiffFull = (a, b) => { const d = Math.abs(wrapPi(a - b)); return Math.min(d, Math.PI - d); };

  /** Everything about a road before it is laid. */
  function plan(spec) {
    const { from, to, via = null, kind = 'street', lanes = null, cross = 'auto' } = spec;
    const K = kindOf(kind);
    const A = resolveEnd(from, 'start', kind, via || to), B = resolveEnd(to, 'end', kind, via || from);
    const refused = [A.refused, B.refused].filter(Boolean);
    if (A.how === 'node' && B.how === 'node' && A.node === B.node) return { ok: false, why: 'both ends on the same junction' };
    if (A.how === 'split' && B.how === 'split' && A.edge === B.edge && Math.abs(A.s - B.s) < 30) return { ok: false, why: 'too short' };
    const fromP = { x: A.x, z: A.z, ...(A.heading != null ? { heading: A.heading } : {}) };
    const toP = { x: B.x, z: B.z, ...(B.heading != null ? { heading: B.heading } : {}) };
    let pl = spec.pieces ? { ok: true, pieces: spec.pieces, length: spec.pieces.reduce((a, q) => a + pieceLength(q), 0) } : planRoad({ from: fromP, to: toP, via, kind, radius: spec.radius || null });
    // a leg into a roundabout may arrive at any angle: the ring takes it
    if (!pl.ok && (A.ring || B.ring)) pl = planRoad({ from: A.ring ? { x: A.x, z: A.z } : fromP, to: B.ring ? { x: B.x, z: B.z } : toP, via, kind });
    if (!pl.pieces.length) return { ok: false, why: pl.why || 'too short', A, B };
    // roundabout legs: the leg ends on the ring's edge, the node is the centre
    const pts = sampleRoad(pl.pieces, STEP);
    const L = pts[pts.length - 1].s;
    // crossings: not where the road starts or ends on another road
    const nearEnds = (e, se, s) => {
      if (s < 12 || s > L - 12) return true;
      for (const R of [A, B]) {
        // roads leaving the same node split apart there: a crossing near it is part of the split, not a crossing
        // ramps leaving the same node split apart there: crossing each other near it is part of the split; a road
        // crossing the very road it left (a flyover) is a real crossing
        const near = (R.attach || nodes.get(R.node)?.type === 'flow') && e.kind === 'ramp' ? 90 : 25;
        if (R.how === 'node' && (e.a === R.node || e.b === R.node) && (e.a === R.node ? se < near : se > e.length - near) && (R === A ? s < near : s > L - near)) return true;
        if (R.how === 'split' && R.edge === e.id && Math.abs(se - R.s) < 20) return true;
      }
      return false;
    };
    let crossings = findCrossings(pts, nearEnds);
    const sec = section(kind, lanes);
    let profile = null;
    const startY = A.how !== 'new' ? A.y : undefined, endY = B.how !== 'new' ? B.y : undefined;
    for (let pass = 0; pass < 3; pass++) {
      const over = [], under = [];
      for (const c of crossings) {
        const e = edges.get(c.edge), ye = pointAt(e, c.se).y;
        const reach = (e.sec.half + 4) / Math.max(0.35, Math.sin(Math.max(0.35, c.angle))) + sec.half * Math.abs(Math.cos(c.angle)) + 2;
        const yn = profile ? alongArr(pts, profile.y, c.s) : groundAt(c.x, c.z);
        const atGradeOk = K.atGrade !== false && kindOf(e.kind).atGrade !== false && SURFACE.has(pointAt(e, c.se).span) && c.angle >= MIN_LEG_ANGLE;
        let how = cross;
        if (how === 'separate') how = yn >= ye - 1 ? 'over' : 'under';
        if (how === 'auto') how = atGradeOk && Math.abs(yn - ye) < 3.5 ? 'junction' : (yn >= ye - 1 ? 'over' : 'under');
        if (how === 'junction' && !atGradeOk) how = 'over';
        c.how = how; c.ye = ye; c.reach = reach;
        if (how === 'over') over.push({ s0: c.s - reach, s1: c.s + reach, y: ye + OVER_CLEAR });
        if (how === 'under') under.push({ s0: c.s - reach, s1: c.s + reach, y: ye - OVER_CLEAR });
      }
      profile = roadProfile(pts, { groundAt, waterAt, kind, startY, endY, over, under });
      if (!over.length && !under.length) break;
    }
    // angles at the ends
    for (const R of [A, B]) {
      const h = R === A ? pts[0].heading : wrapPi(pts[pts.length - 1].heading + Math.PI);
      if (R.how === 'node' && !R.ring && !R.attach) for (const lg of legs(R.node)) if (axisDiff(lg.h, h) < MIN_LEG_ANGLE && Math.cos(lg.h - h) > 0) refused.push('meets another road at too shallow an angle (25° at least)');
      if (R.how === 'split' && axisDiffFull(R.along, h) < MIN_LEG_ANGLE) refused.push('meets the road at too shallow an angle (25° at least)');
    }
    for (const c of crossings) if (c.how === 'junction' && c.angle < MIN_LEG_ANGLE) refused.push('crosses a road at too shallow an angle');
    const why = refused[0] || (!pl.ok ? pl.why : null) || (!profile.ok ? profile.why : null);
    return { ok: !why, ...(why ? { why } : {}), pieces: pl.pieces, samples: pts, profile, ends: [A, B], crossings, kind, lanes: sec.lanesEach, sec };
  }

  // ------------------------------------------------------------------ splitting an existing edge
  function split(edgeId, s) {
    const e = edges.get(edgeId);
    if (!e || s < 3 || s > e.length - 3) return null;
    const pt = pointAt(e, s);
    const nid = addNode({ x: pt.x, z: pt.z, y: pt.y });
    const [p1, p2] = splitPieces(e.pieces, s);
    const part = (pieces, s0) => {
      const pts = sampleRoad(pieces, STEP);
      return { ys: pts.map(p => alongArr(e.pts, e.ys, p.s + s0)), kinds: pts.map(p => e.kinds[Math.min(e.kinds.length - 1, Math.round((p.s + s0) / STEP))]) };
    };
    const A = part(p1, 0), B = part(p2, s);
    const id1 = 'e' + next.edge++, id2 = 'e' + next.edge++;
    edges.delete(edgeId);
    edges.set(id1, makeEdge(id1, e.a, nid, { ...e, pieces: p1, ys: A.ys, kinds: A.kinds, offB: 0 }));
    edges.set(id2, makeEdge(id2, nid, e.b, { ...e, pieces: p2, ys: B.ys, kinds: B.kinds, offA: 0 }));
    net.version++;
    return nid;
  }

  // ------------------------------------------------------------------ laying a road
  function addRoad(spec) {
    const p = plan(spec);
    if (!p.ok) return { ok: false, why: p.why, crossings: (p.crossings || []).map(c => ({ edge: c.edge, name: edges.get(c.edge)?.name, how: c.how, s: Math.round(c.s), ye: c.ye })), length: p.samples ? Math.round(p.samples[p.samples.length - 1].s) : 0, ends: (p.ends || []).map(e => ({ how: e.how, y: e.y })) };
    const [A, B] = p.ends;
    const made = { edges: [], nodes: [] };
    // nodes at both ends
    const endNode = R => {
      if (R.how === 'node') return R.node;
      if (R.how === 'split') { const id = split(R.edge, R.s); made.nodes.push(id); return id; }
      const id = addNode({ x: R.x, z: R.z, y: null }); made.nodes.push(id); return id;
    };
    const na = endNode(A);
    // B's edge may have been split by A: find it again by position
    let Bf = B;
    if (B.how === 'split' && !edges.has(B.edge)) { const nn = nearest(B.x, B.z, 2); Bf = { ...B, edge: nn.edge, s: nn.s }; }
    const nb = endNode(Bf);
    // junction crossings: split the old road there; the new road is cut into pieces between them
    const cuts = [];
    for (const c of p.crossings) {
      if (c.how !== 'junction') continue;
      const nn = nearest(c.x, c.z, 3, e => !made.edges.includes(e.id));
      if (!nn) continue;
      const nid = nn.node && Math.hypot(nodes.get(nn.node).x - c.x, nodes.get(nn.node).z - c.z) < 3 ? nn.node : split(nn.edge, nn.s);
      if (!nid) continue;
      if (!made.nodes.includes(nid)) made.nodes.push(nid);
      cuts.push({ s: c.s, node: nid });
    }
    cuts.sort((a, b) => a.s - b.s);
    // fix the start of each piece to its node exactly
    let rest = p.pieces, s0 = 0, from = na;
    const stops = [...cuts, { s: p.samples[p.samples.length - 1].s, node: nb }];
    for (const st of stops) {
      let pieces;
      if (st.node === nb) pieces = rest;
      else { const [a, b] = splitPieces(rest, st.s - s0); pieces = a; rest = b; s0 = st.s; }
      if (!pieces.length) continue;
      pieces = snapEnds(pieces, nodes.get(from), nodes.get(st.node), A.ring && from === na, B.ring && st.node === nb, A.attach && from === na, B.attach && st.node === nb);
      const id = 'e' + next.edge++;
      const name = spec.name || '';
      edges.set(id, makeEdge(id, from, st.node, { kind: p.kind, lanes: spec.lanes ?? null, pieces, name, route: spec.route || null, offA: from === na ? (A.off || 0) : 0, offB: st.node === nb ? (B.off || 0) : 0, layer: spec.layer ?? null }));
      made.edges.push(id);
      from = st.node;
    }
    // over / under crossings keep the profile we planned: re-apply it to the new edges
    if (p.crossings.some(c => c.how !== 'junction') && cuts.length === 0 && made.edges.length === 1) {
      const e = edges.get(made.edges[0]);
      if (e.pts.length === p.samples.length) { e.ys = Float32Array.from(p.profile.y); e.kinds = p.profile.kind.slice(); e.spans = spansOf(e.kinds, e.pts.map(q => q.s)); }
    }
    net.version++;
    return { ok: true, ...made };
  }
  /** Ends exactly on their nodes (a few cm at most; lines move their end, arcs shift whole). */
  function snapEnds(pieces, na, nb, ringA, ringB, keepA = false, keepB = false) {
    pieces = pieces.map(q => ({ ...q }));
    const fix = (first, nd) => {
      const k = first ? 0 : pieces.length - 1, q = pieces[k];
      const pt = first ? piecePoint(q, 0) : piecePoint(q, pieceLength(q));
      const dx = nd.x - pt.x, dz = nd.z - pt.z;
      if (Math.hypot(dx, dz) > 3) return;
      if (q.type === 'line') pieces[k] = first ? { ...q, x0: nd.x, z0: nd.z } : { ...q, x1: nd.x, z1: nd.z };
      else pieces[k] = { ...q, cx: q.cx + dx, cz: q.cz + dz };
    };
    if (!ringA && !keepA) fix(true, na);
    if (!ringB && !keepB) fix(false, nb);
    // a roundabout leg runs on straight into the centre (its last metres are hidden under the ring)
    if (ringA) { const q = piecePoint(pieces[0], 0); pieces.unshift({ type: 'line', x0: na.x, z0: na.z, x1: q.x, z1: q.z }); }
    if (ringB) { const last = pieces[pieces.length - 1], q = piecePoint(last, pieceLength(last)); pieces.push({ type: 'line', x0: q.x, z0: q.z, x1: nb.x, z1: nb.z }); }
    return pieces;
  }

  // ------------------------------------------------------------------ removing
  function removeEdge(id) {
    const e = edges.get(id);
    if (!e) return false;
    edges.delete(id);
    for (const nid of [e.a, e.b]) {
      const n = nodes.get(nid);
      if (!n) continue;
      const L = legs(nid);
      if (!L.length && n.type !== 'roundabout') nodes.delete(nid);
      else if (L.length === 2 && n.type !== 'roundabout' && n.type !== 'flow') heal(nid, L);
    }
    net.version++;
    return true;
  }
  /** Two halves of one road meeting straight at a node: one edge again. */
  function heal(nid, L) {
    const [p, q] = L;
    if (p.kind !== q.kind || JSON.stringify(p.e.lanes) !== JSON.stringify(q.e.lanes) || Math.cos(p.h - q.h) > -Math.cos(8 * Math.PI / 180)) return;
    const ep = p.e, eq = q.e;
    // order: ep runs INTO the node, eq runs OUT of it
    const inPieces = p.end === 'b' ? ep.pieces : reversePieces(ep.pieces);
    const outPieces = q.end === 'a' ? eq.pieces : reversePieces(eq.pieces);
    const inYs = p.end === 'b' ? Array.from(ep.ys) : Array.from(ep.ys).reverse();
    const outYs = q.end === 'a' ? Array.from(eq.ys) : Array.from(eq.ys).reverse();
    const inK = p.end === 'b' ? ep.kinds : ep.kinds.slice().reverse();
    const outK = q.end === 'a' ? eq.kinds : eq.kinds.slice().reverse();
    const a = p.end === 'b' ? ep.a : ep.b, b = q.end === 'a' ? eq.b : eq.a;
    if (a === b) return;
    const pieces = [...inPieces, ...outPieces];
    const pts = sampleRoad(pieces, STEP), Lin = inPieces.reduce((s, x) => s + pieceLength(x), 0);
    const ys = pts.map(pt => pt.s <= Lin ? interpArr(inYs, pt.s / STEP) : interpArr(outYs, (pt.s - Lin) / STEP));
    const kinds = pts.map(pt => pt.s <= Lin ? inK[Math.min(inK.length - 1, Math.round(pt.s / STEP))] : outK[Math.min(outK.length - 1, Math.round((pt.s - Lin) / STEP))]);
    edges.delete(ep.id); edges.delete(eq.id);
    const id = 'e' + next.edge++;
    edges.set(id, makeEdge(id, a, b, { kind: ep.kind, lanes: ep.lanes, pieces, ys, kinds, name: ep.name || eq.name, route: ep.route }));
    nodes.delete(nid);
  }
  const interpArr = (arr, f) => { const i = Math.max(0, Math.min(arr.length - 1, Math.floor(f))), j = Math.min(arr.length - 1, i + 1), t = Math.max(0, Math.min(1, f - i)); return arr[i] + (arr[j] - arr[i]) * t; };

  // ------------------------------------------------------------------ roundabouts and raw parts (interchanges)
  function addRoundabout({ x, z, r = 18, y = null } = {}) { return addNode({ x, z, y, type: 'roundabout', r }); }
  function addEdgeRaw({ a, b, kind, lanes = null, pieces, ys = null, kinds = null, offA = 0, offB = 0, name = '', route = null, layer = null }) {
    const id = 'e' + next.edge++;
    edges.set(id, makeEdge(id, a, b, { kind, lanes, pieces, ys, kinds, offA, offB, name, route, layer }));
    net.version++;
    return id;
  }
  function setNode(id, patch) { const n = nodes.get(id); if (!n) return false; Object.assign(n, patch); net.version++; return true; }
  function setControl(id, control) { const n = nodes.get(id); if (!n) return false; n.control = control; n.controlSet = !!control; net.version++; return true; }
  function setEdge(id, patch) {
    const e = edges.get(id); if (!e) return false;
    const fresh = makeEdge(id, e.a, e.b, { ...e, ...patch, ys: patch.kind || patch.lanes ? e.ys : (patch.ys || e.ys) });
    edges.set(id, fresh); net.version++; return true;
  }

  // ------------------------------------------------------------------ JSON
  function toJSON() {
    const kindIx = k => Math.max(0, SPAN_KINDS.indexOf(k));
    return {
      format: 'roadkit-net/1', next: { ...next },
      nodes: [...nodes.values()].map(n => ({ id: n.id, x: r4(n.x), z: r4(n.z), y: r4(n.y), ...(n.type ? { type: n.type } : {}), ...(n.r ? { r: n.r } : {}), ...(n.controlSet ? { control: n.control } : {}) })),
      edges: [...edges.values()].map(e => {
        const ys = []; let prev = 0;
        for (const v of e.ys) { const q = Math.round(v * 100); ys.push(q - prev); prev = q; }
        const kr = [];
        for (let i = 0; i < e.kinds.length; i++) if (!i || e.kinds[i] !== e.kinds[i - 1]) kr.push(kindIx(e.kinds[i]), i);
        return {
          id: e.id, a: e.a, b: e.b, kind: e.kind, lanes: e.lanes, name: e.name || undefined, route: e.route || undefined,
          offA: e.offA || undefined, offB: e.offB || undefined, layer: e.layer || undefined,
          pieces: e.pieces.map(p => p.type === 'line' ? [0, r4(p.x0), r4(p.z0), r4(p.x1), r4(p.z1)] : [1, r4(p.cx), r4(p.cz), r4(p.r), r4(p.a0), r4(p.a1), p.dir]),
          ys, kinds: kr,
        };
      }),
    };
  }
  function load(j) {
    if (!j) return;
    if (j.format !== 'roadkit-net/1') throw new Error('not a roadkit network');
    next = { ...j.next };
    for (const n of j.nodes) nodes.set(n.id, { id: n.id, x: n.x, z: n.z, y: n.y, type: n.type || null, r: n.r || 0, control: n.control || null, controlSet: !!n.control });
    for (const ej of j.edges) {
      const pieces = ej.pieces.map(p => p[0] === 0 ? { type: 'line', x0: p[1], z0: p[2], x1: p[3], z1: p[4] } : { type: 'arc', cx: p[1], cz: p[2], r: p[3], a0: p[4], a1: p[5], dir: p[6] });
      const ys = []; let q = 0;
      for (const d of ej.ys) { q += d; ys.push(q / 100); }
      const kinds = new Array(ys.length);
      for (let k = 0; k < ej.kinds.length; k += 2) { const end = k + 3 < ej.kinds.length ? ej.kinds[k + 3] : ys.length; for (let i = ej.kinds[k + 1]; i < end; i++) kinds[i] = SPAN_KINDS[ej.kinds[k]]; }
      edges.set(ej.id, makeEdge(ej.id, ej.a, ej.b, { kind: ej.kind, lanes: ej.lanes, pieces, ys, kinds, name: ej.name || '', route: ej.route || null, offA: ej.offA || 0, offB: ej.offB || 0, layer: ej.layer ?? null }));
    }
  }
  load(json);

  Object.assign(net, {
    preview: plan, addRoad, removeEdge, split, addRoundabout, addNode, addEdgeRaw, setNode, setControl, setEdge,
    nearest, nearNode, legs, pointAt, toJSON,
    nodes: () => [...nodes.values()].map(nodeView), node: id => nodes.has(id) ? nodeView(nodes.get(id)) : null,
    rawNode: id => nodes.get(id) || null,
    edges: () => [...edges.values()], edge: id => edges.get(id) || null,
  });
  return net;
}

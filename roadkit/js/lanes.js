// Road Kit — the lane graph: every lane of every road as a link, every way through every junction as a connector,
// merges and lane drops at flow nodes, the roundabout rings, and where connectors cross (conflicts). Pure.
//
//   const G = buildLaneGraph(net, geos)       geos: Map(node → junctionGeometry) (layer.geos)
//   G.links: [{ id, kind: 'lane' | 'conn' | 'ring', edge?, node?, dir, pts: Float32Array (x, y, z …), cum: Float32Array,
//               length, speed (m/s), next: [ids], left?, right? (neighbour lanes, same way), end: { node, rule, leg } |
//               null, move?: 'straight' | 'left' | 'right' | 'merge', conflicts: [{ link, at, theirAt, kind }] }]
//   G.byEdge: Map(edge → { fwd: [link ids kerb … median], back: [...] }), G.node(n) → { approaches, conns }
//   G.pointAt(link, s) → { x, y, z, h }        G.edgeLinks(edge, dir)
// Lane links on a road end at its stop bar where a junction controls it (or where the road meets the junction) and
// begin where the junction ends; a connector runs from one to the other along a smooth curve.
import { frame, endsFor } from './build.js';
import { legPoint } from './junction.js';
import { kindOf, speedOf } from './kinds.js';
import { wrapPi } from './curve.js';

const DEG = Math.PI / 180;

export function buildLaneGraph(net, geos) {
  const links = [];
  const add = l => { l.id = links.length; l.conflicts = []; l.next = l.next || []; links.push(l); return l; };
  const ends = endsFor(net, geos);
  const byEdge = new Map();
  // ------------------------------------------------------------------ lane links
  for (const e of net.edges()) {
    const E = ends.get(e.id) || {};
    e._ends = E;
    const ga = geos.get(e.a), gb = geos.get(e.b);
    const legA = ga?.legs.find(l => l.edge === e.id && l.end === 'a'), legB = gb?.legs.find(l => l.edge === e.id && l.end === 'b');
    // a lane begins / ends at the junction's edge (trim), or at the stop bar on the way in
    const startOf = (leg, approach) => !leg ? 0 : (approach ? (leg.stopAt ?? leg.trim) : leg.trim);
    const sp = speedOf(e.kind);
    const rec = { fwd: [], back: [] };
    for (const lane of e.sec.lanes) {
      const dir = lane.dir || 1;
      // along the edge (dir +1): from end a (leaving the a-junction) to end b (approaching the b-junction)
      let s0, s1;
      if (dir > 0) { s0 = startOf(legA, false); s1 = e.length - startOf(legB, true); }
      else { s0 = startOf(legA, true); s1 = e.length - startOf(legB, false); }
      if (s1 - s0 < 1) continue;
      const pts = [], step = 2;
      for (let s = s0; s < s1 + step - 1e-6; s += step) {
        const ss = Math.min(s, s1), f = frame(e, ss, E);
        const o = f.sq ? f.sq(lane.o) : lane.o;
        pts.push([f.x + f.Rx * o, f.y + 0.05, f.z + f.Rz * o]);
      }
      if (dir < 0) pts.reverse();
      const endNode = dir > 0 ? e.b : e.a, startNode = dir > 0 ? e.a : e.b;
      const endLeg = dir > 0 ? legB : legA;
      const l = add({ kind: 'lane', edge: e.id, dir, laneO: lane.o, ix: lane.ix, of: lane.of, ...packPts(pts), speed: sp, from: startNode, to: endNode, end: endLeg ? { node: endNode, rule: endLeg.rule || 'free', leg: geos.get(endNode).legs.indexOf(endLeg) } : { node: endNode, rule: 'free' } });
      rec[dir > 0 ? 'fwd' : 'back'].push(l.id);
    }
    // kerb → median order for each direction: the kerb lane is the driver's rightmost
    rec.fwd.sort((a, b) => links[b].laneO - links[a].laneO);
    rec.back.sort((a, b) => links[a].laneO - links[b].laneO);
    for (const list of [rec.fwd, rec.back]) list.forEach((id, k) => { links[id].kerbIx = k; links[id].right = k > 0 ? list[k - 1] : null; links[id].left = k + 1 < list.length ? list[k + 1] : null; });
    byEdge.set(e.id, rec);
  }
  // lanes into / out of a node
  const inLanes = new Map(), outLanes = new Map();
  for (const l of links) { if (!inLanes.has(l.to)) inLanes.set(l.to, []); inLanes.get(l.to).push(l); if (!outLanes.has(l.from)) outLanes.set(l.from, []); outLanes.get(l.from).push(l); }
  const nodeInfo = new Map();
  // ------------------------------------------------------------------ nodes
  for (const n of net.nodes()) {
    const ins = inLanes.get(n.id) || [], outs = outLanes.get(n.id) || [];
    const g = geos.get(n.id);
    const info = { node: n.id, type: n.type, control: n.control, conns: [], approaches: new Map() };
    nodeInfo.set(n.id, info);
    if (!ins.length || !outs.length) continue;
    if (n.type === 'junction' && g) junctionConnectors(net, g, ins, outs, info, add, links);
    else if (n.type === 'roundabout' && g) roundaboutConnectors(net, g, ins, outs, info, add, links);
    else flowConnectors(ins, outs, info, add, links);
  }
  // ------------------------------------------------------------------ conflicts between connectors at the same node
  for (const info of nodeInfo.values()) {
    const cs = info.conns.map(id => links[id]);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (a.fromLink === b.fromLink) continue;                      // one after the other, not across
      if (a.toLink === b.toLink) { a.conflicts.push({ link: b.id, at: a.length, theirAt: b.length, kind: 'merge' }); b.conflicts.push({ link: a.id, at: b.length, theirAt: a.length, kind: 'merge' }); continue; }
      const c = crossPolylines(a, b);
      if (c) { a.conflicts.push({ link: b.id, at: c.sa, theirAt: c.sb, kind: 'cross' }); b.conflicts.push({ link: a.id, at: c.sb, theirAt: c.sa, kind: 'cross' }); }
    }
  }
  const G = {
    links, byEdge, nodes: nodeInfo, geos,
    node: id => nodeInfo.get(id),
    pointAt: (link, s) => pointOn(typeof link === 'number' ? links[link] : link, s),
    edgeLinks: (edge, dir) => (byEdge.get(edge) || { fwd: [], back: [] })[dir > 0 ? 'fwd' : 'back'],
  };
  return G;
}

function packPts(pts) {
  const n = pts.length, P = new Float32Array(n * 3), cum = new Float32Array(n);
  for (let i = 0; i < n; i++) { P[i * 3] = pts[i][0]; P[i * 3 + 1] = pts[i][1]; P[i * 3 + 2] = pts[i][2]; if (i) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); }
  return { pts: P, cum, length: n ? cum[n - 1] : 0 };
}
export function pointOn(l, s) {
  const c = l.cum, n = c.length;
  if (n < 2) return { x: l.pts[0], y: l.pts[1], z: l.pts[2], h: 0 };
  s = Math.max(0, Math.min(l.length, s));
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const t = (s - c[lo]) / ((c[hi] - c[lo]) || 1), P = l.pts;
  const x0 = P[lo * 3], y0 = P[lo * 3 + 1], z0 = P[lo * 3 + 2], x1 = P[hi * 3], y1 = P[hi * 3 + 1], z1 = P[hi * 3 + 2];
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, h: Math.atan2(z1 - z0, x1 - x0) };
}
const endPose = l => { const n = l.cum.length, P = l.pts, a = (n - 2) * 3, b = (n - 1) * 3; return { x: P[b], y: P[b + 1], z: P[b + 2], h: Math.atan2(P[b + 2] - P[a + 2], P[b] - P[a]) }; };
const startPose = l => { const P = l.pts; return { x: P[0], y: P[1], z: P[2], h: Math.atan2(P[5] - P[2], P[3] - P[0]) }; };

/** A smooth connector (cubic Bézier, sampled every ~1 m) from the end of one lane to the start of another. */
function connector(a, b, extra) {
  const p0 = endPose(a), p1 = startPose(b);
  const d = Math.hypot(p1.x - p0.x, p1.z - p0.z), k = Math.max(1.5, d * 0.42);
  const c0 = [p0.x + Math.cos(p0.h) * k, p0.z + Math.sin(p0.h) * k], c1 = [p1.x - Math.cos(p1.h) * k, p1.z - Math.sin(p1.h) * k];
  const n = Math.max(3, Math.ceil(d / 1.0));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * u * p0.x + 3 * u * u * t * c0[0] + 3 * u * t * t * c1[0] + t * t * t * p1.x, p0.y + (p1.y - p0.y) * t, u * u * u * p0.z + 3 * u * u * t * c0[1] + 3 * u * t * t * c1[1] + t * t * t * p1.z]);
  }
  return { ...packPts(pts), fromLink: a.id, toLink: b.id, next: [b.id], ...extra };
}

function junctionConnectors(net, g, ins, outs, info, add, links) {
  const legOf = l => g.legs.findIndex(lg => lg.edge === links[l.id].edge);
  for (let i = 0; i < g.legs.length; i++) {
    const lg = g.legs[i];
    const inL = ins.filter(l => l.edge === lg.edge).sort((a, b) => a.kerbIx - b.kerbIx);   // kerb first
    if (!inL.length) continue;
    info.approaches.set(i, inL.map(l => l.id));
    const hin = wrapPi(lg.h + Math.PI);
    for (let j = 0; j < g.legs.length; j++) {
      if (j === i) continue;
      const out = g.legs[j];
      const outL = outs.filter(l => l.edge === out.edge).sort((a, b) => a.kerbIx - b.kerbIx);
      if (!outL.length) continue;
      const turn = wrapPi(out.h - hin);
      let move = Math.abs(turn) < 32 * DEG ? 'straight' : turn > 0 && turn < 150 * DEG ? 'right' : turn < 0 && turn > -150 * DEG ? 'left' : 'u';
      if (move === 'u') continue;
      if (move === 'left' && lg.noLeft) continue;
      const pairs = [];
      const nIn = inL.length, nOut = outL.length;
      if (move === 'right') pairs.push([inL[0], outL[0]]);
      else if (move === 'left') pairs.push([inL[nIn - 1], outL[nOut - 1]]);
      else {
        // straight: lanes map from the kerb; extra out lanes are reached from the median-most in lane
        for (let k = 0; k < Math.max(nIn, nOut); k++) pairs.push([inL[Math.min(k, nIn - 1)], outL[Math.min(k, nOut - 1)]]);
      }
      const seen = new Set();
      for (const [a, b] of pairs) {
        const key = a.id + '>' + b.id; if (seen.has(key)) continue; seen.add(key);
        const c = add({ kind: 'conn', node: g.node.id, move, inLeg: i, outLeg: j, speed: move === 'straight' ? Math.min(a.speed, b.speed) : Math.min(a.speed, move === 'right' ? 6.5 : 8.5), ...connector(a, b, {}) });
        a.next.push(c.id);
        info.conns.push(c.id);
      }
    }
    // a lane left with no way on (the middle lane at a T): it shares the turns of the nearest lane that has one
    for (const a of inL) {
      if (a.next.length) continue;
      const donor = inL.filter(b => b.next.length).sort((p, q) => Math.abs(p.kerbIx - a.kerbIx) - Math.abs(q.kerbIx - a.kerbIx))[0];
      if (!donor) continue;
      for (const cid of donor.next.slice()) {
        const dc = links[cid], outLanes = outs.filter(l => l.edge === links[dc.toLink].edge).sort((p, q) => p.kerbIx - q.kerbIx);
        const right = a.kerbIx < donor.kerbIx;
        const tgt = outLanes[Math.max(0, Math.min(outLanes.length - 1, links[dc.toLink].kerbIx + (right ? -1 : 1)))] || links[dc.toLink];
        const c = add({ kind: 'conn', node: g.node.id, move: dc.move, inLeg: i, outLeg: dc.outLeg, speed: dc.speed, ...connector(a, tgt, {}) });
        a.next.push(c.id); info.conns.push(c.id);
      }
    }
  }
  void legOf; void net;
}

function roundaboutConnectors(net, g, ins, outs, info, add, links) {
  const C = g.centre, rr = (g.island?.r || 10) + (g.island?.apron || 1.6) + 3.2;   // circulating lane's centre line
  // points on the ring: every leg's entry (just past it, the way the ring turns) and exit
  const pts = [];
  g.legs.forEach((lg, i) => {
    const th = Math.atan2(lg.d.z, lg.d.x), eps = Math.asin(Math.min(0.8, 5 / rr));
    pts.push({ phi: th - eps, kind: 'entry', leg: i }, { phi: th + eps, kind: 'exit', leg: i });
  });
  // the ring turns with the island on the driver's left: the angle decreases
  pts.sort((a, b) => b.phi - a.phi);
  const ringLinks = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length];
    let a1 = b.phi; while (a1 > a.phi) a1 -= Math.PI * 2;
    const n = Math.max(3, Math.ceil((a.phi - a1) * rr / 1.5)), P = [];
    for (let q = 0; q <= n; q++) { const ph = a.phi + (a1 - a.phi) * q / n; P.push([C.x + Math.cos(ph) * rr, C.y + 0.05, C.z + Math.sin(ph) * rr]); }
    const l = add({ kind: 'ring', node: g.node.id, speed: 7, ...packPts(P), startAt: a, endAt: b });
    ringLinks.push(l);
    info.conns.push(l.id);
  }
  for (let k = 0; k < ringLinks.length; k++) { const nx = ringLinks[(k + 1) % ringLinks.length].id; ringLinks[k].next.push(nx); ringLinks[k].toLink = nx; }
  g.legs.forEach((lg, i) => {
    const inL = ins.filter(l => l.edge === lg.edge), outL = outs.filter(l => l.edge === lg.edge);
    info.approaches.set(i, inL.map(l => l.id));
    const into = ringLinks.find(r => r.startAt.kind === 'entry' && r.startAt.leg === i);
    const from = ringLinks.find(r => r.endAt.kind === 'exit' && r.endAt.leg === i);
    for (const a of inL) {
      const c = add({ kind: 'conn', node: g.node.id, move: 'merge', inLeg: i, speed: 6, ...connector(a, into, {}), entry: true });
      a.next.push(c.id); info.conns.push(c.id);
    }
    for (const b of outL) {
      const c = add({ kind: 'conn', node: g.node.id, move: 'right', outLeg: i, speed: 7, ...connector(from, b, {}) });
      from.next.push(c.id); info.conns.push(c.id);
    }
  });
  void net;
}

/** Joins, tapers and flow nodes: lanes continue by where they are; a lane with nothing ahead must change lanes before its end. */
function flowConnectors(ins, outs, info, add, links) {
  for (const a of ins) {
    const pa = endPose(a);
    let best = null;
    for (const b of outs) {
      const pb = startPose(b);
      const d = Math.hypot(pb.x - pa.x, pb.z - pa.z), dh = Math.abs(wrapPi(pb.h - pa.h));
      if (dh > 40 * DEG) continue;
      if (!best || d < best.d) best = { b, d };
    }
    if (best && best.d < 1.6) {
      // the same lane carries on: join them directly (no connector)
      a.next.push(best.b.id);
      best.b.prevs = (best.b.prevs || []).concat(a.id);
    } else a.dropsAt = a.length;                // a lane drop: the driver must move over before the end
  }
  void info; void links; void add;
}

/** Where two connector polylines cross: distances along each. */
function crossPolylines(a, b) {
  const A = a.pts, B = b.pts, na = a.cum.length, nb = b.cum.length;
  for (let i = 0; i + 1 < na; i++) {
    const ax = A[i * 3], az = A[i * 3 + 2], bx = A[i * 3 + 3], bz = A[i * 3 + 5];
    for (let j = 0; j + 1 < nb; j++) {
      const cx = B[j * 3], cz = B[j * 3 + 2], dx = B[j * 3 + 3], dz = B[j * 3 + 5];
      const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = cx - ax, qz = cz - az, t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { sa: a.cum[i] + (a.cum[i + 1] - a.cum[i]) * t, sb: b.cum[j] + (b.cum[j + 1] - b.cum[j]) * u };
    }
  }
  return null;
}
void legPoint; void kindOf;

// Road Kit — junction geometry, built from what meets at a node. Pure.
//
//   junctionGeometry(net, nodeId) → {
//     node, type, control, centre: {x, y, z},
//     legs: [{ edge, end, h, d, R, wL, wR, half, trim, y, kind, urban, approach: [lane…], exit: [lane…], rule }],
//     outline: [{x, y, z}]           the road surface (fan from the centre)
//     corners: [{ i, j, arc: [{x, y, z}], C, r, straight, urban }]
//     curbs: [[{x, y, z}…]]          curb face lines (urban corners and straight runs)
//     walks: [[outer…], [inner…]]    sidewalk strips around corners
//     crosswalks: [{ leg, a: {x, z}, b: {x, z}, t0, t1 }], stopBars: [{ leg, a, b }], arrows: [{ x, z, h, kind }]
//     island: { r, apron } (roundabouts), splitters: [[{x, z}…]]
//   }
//   Lanes in a leg: o is the offset in the LEG's frame (+ = right of the outward direction).
import { wrapPi } from './curve.js';
import { kindOf } from './kinds.js';
import { approachRule } from './control.js';

const TAU = Math.PI * 2;
export const CROSSWALK = 3.0, CROSS_GAP = 0.6, STOP_GAP = 1.2;

export function legPoint(net, lg, t, o = 0) {
  const e = net.edge(lg.edge);
  const s = lg.end === 'a' ? Math.min(e.length, t) : Math.max(0, e.length - t);
  const p = net.pointAt(e, s);
  const h = lg.end === 'a' ? p.heading : p.heading + Math.PI;
  return { x: p.x - Math.sin(h) * o, z: p.z + Math.cos(h) * o, y: p.y, h };
}

function solve2(ax, az, bx, bz, cx, cz) {   // a·u + b·v = c
  const det = ax * bz - az * bx;
  if (Math.abs(det) < 1e-9) return null;
  return [(cx * bz - cz * bx) / det, (ax * cz - az * cx) / det];
}

export function junctionGeometry(net, nodeId) {
  const node = net.node(nodeId);
  if (!node) return null;
  const N = { x: node.x, z: node.z };
  const raw = net.legs(nodeId);
  const type = node.type, control = node.control;
  const legs = raw.map(lg => {
    const e = net.edge(lg.edge), sec = e.sec, K = kindOf(e.kind);
    const fa = lg.end === 'a';
    const wR = fa ? sec.edgeR : -sec.edgeL, wL = fa ? -sec.edgeL : sec.edgeR;
    const lanes = sec.lanes.map(l => ({ o: fa ? l.o : -l.o, w: l.w, dir: l.dir, ix: l.ix, of: l.of }));
    const toNode = fa ? -1 : 1;
    const approach = lanes.filter(l => l.dir === toNode).sort((a, b) => a.o - b.o);   // leg-frame: most negative o = the driver's right… see below
    const exit = lanes.filter(l => l.dir === -toNode).sort((a, b) => b.o - a.o);
    const turnBand = sec.bands.find(b => b.type === 'turn');
    return {
      edge: lg.edge, end: lg.end, h: lg.h, d: { x: Math.cos(lg.h), z: Math.sin(lg.h) }, R: { x: -Math.sin(lg.h), z: Math.cos(lg.h) },
      wL, wR, half: sec.half, kind: e.kind, K, urban: !!sec.sidewalk, curb: sec.curbs.length > 0, sec, length: e.length,
      approach, exit, turn: turnBand ? { o: fa ? turnBand.mid : -turnBand.mid, w: turnBand.w } : null,
      median: sec.median.map(([a, b, t]) => fa ? [a, b, t] : [-b, -a, t]),
      trim: 0, y: node.y,
    };
  });
  const out = { node, type, control, centre: { x: N.x, y: node.y, z: N.z }, legs, outline: [], corners: [], curbs: [], walks: [], crosswalks: [], stopBars: [], arrows: [], splitters: [], island: null };
  if (legs.length < 1) return out;
  legs.forEach((lg, i) => { lg.rule = approachRule(control, raw, i); });

  if (type === 'roundabout') return roundabout(net, out, node);
  if (type === 'flow' || type === 'join' || type === 'taper' || legs.length < 2) return out;

  // ---------------------------------------------------------------- corners
  const n = legs.length;
  const trims = legs.map(() => 0);
  const corners = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = legs[i], B = legs[j];
    let theta = wrapPi(B.h - A.h); if (theta <= 0) theta += TAU;
    if (n === 2 && i === 1) { theta = wrapPi(A.h - B.h); theta = TAU - (theta <= 0 ? theta + TAU : theta); }
    const urban = A.curb && B.curb;
    const r = Math.max(3, Math.min(A.K.corner, B.K.corner) * (urban ? 1 : 1.2));
    if (theta >= 170 * Math.PI / 180 || theta < 8 * Math.PI / 180) { corners.push({ i, j, straight: true, urban, r: 0 }); continue; }
    // A's right curb line: N + dA·a + RA·wR ;  B's left curb line: N + dB·b − RB·wL
    const cx = -B.R.x * B.wL - A.R.x * A.wR, cz = -B.R.z * B.wL - A.R.z * A.wR;
    const sol = solve2(A.d.x, A.d.z, -B.d.x, -B.d.z, cx, cz);
    if (!sol) { corners.push({ i, j, straight: true, urban, r: 0 }); continue; }
    const [a, b] = sol;
    const X = { x: N.x + A.d.x * a + A.R.x * A.wR, z: N.z + A.d.z * a + A.R.z * A.wR };
    const td = r / Math.tan(theta / 2);
    const bis = { x: A.d.x + B.d.x, z: A.d.z + B.d.z }, bl = Math.hypot(bis.x, bis.z) || 1;
    const C = { x: X.x + bis.x / bl * r / Math.sin(theta / 2), z: X.z + bis.z / bl * r / Math.sin(theta / 2) };
    const ta = a + td, tb = b + td;
    trims[i] = Math.max(trims[i], ta); trims[j] = Math.max(trims[j], tb);
    corners.push({ i, j, straight: false, urban, r, C, ta, tb, theta });
  }
  // the crosswalk (and its margin) sits past the curb return; a leg is never trimmed past half its length
  legs.forEach((lg, i) => {
    let t = Math.max(trims[i], Math.max(lg.wL, lg.wR) * 0.5) + 0.5;
    t = Math.min(t, lg.length * 0.45);
    lg.trim = t;
    const p = legPoint(net, lg, t);
    lg.y = p.y;
    lg.mouthL = { ...legPoint(net, lg, t, -lg.wL), y: p.y };
    lg.mouthR = { ...legPoint(net, lg, t, lg.wR), y: p.y };
  });
  // ---------------------------------------------------------------- outline + corner arcs + curbs + walks
  const yAt = (lg, t) => legPoint(net, lg, Math.min(t, lg.trim)).y;
  for (const c of corners) {
    const A = legs[c.i], B = legs[c.j];
    out.outline.push(A.mouthL, A.mouthR);
    if (c.straight) {
      c.arc = [A.mouthR, B.mouthL];
    } else {
      const TA = { x: N.x + A.d.x * c.ta + A.R.x * A.wR, z: N.z + A.d.z * c.ta + A.R.z * A.wR };
      const TB = { x: N.x + B.d.x * c.tb - B.R.x * B.wL, z: N.z + B.d.z * c.tb - B.R.z * B.wL };
      const a0 = Math.atan2(TA.z - c.C.z, TA.x - c.C.x), a1 = Math.atan2(TB.z - c.C.z, TB.x - c.C.x);
      let sweep = wrapPi(a1 - a0);
      const steps = Math.max(3, Math.ceil(Math.abs(sweep) * c.r / 1.2));
      const yA = yAt(A, c.ta), yB = yAt(B, c.tb);
      const arc = [];
      for (let k = 0; k <= steps; k++) {
        const f = k / steps, ang = a0 + sweep * f;
        arc.push({ x: c.C.x + Math.cos(ang) * c.r, z: c.C.z + Math.sin(ang) * c.r, y: yA + (yB - yA) * f });
      }
      // straight curb from the mouth back to where the return starts, then the return
      c.arc = [A.mouthR, ...arc, B.mouthL];
      c.a0 = a0; c.sweep = sweep;
    }
    for (const p of c.arc) out.outline.push(p);
    out.outline.push(B.mouthL);
    if (c.urban) out.curbs.push(c.arc);
    if (c.urban && (A.urban || B.urban)) {
      // sidewalk around the corner: the curb line offset into the block by the sidewalk depth
      const depth = Math.min(A.half - A.wR, B.half - B.wL);
      out.walks.push(offsetLine(c.arc, depth, c, A, B));
    }
    out.corners.push(c);
  }
  // remove consecutive duplicates
  out.outline = out.outline.filter((p, k, arr) => !k || Math.hypot(p.x - arr[k - 1].x, p.z - arr[k - 1].z) > 0.05);

  // ---------------------------------------------------------------- markings on each leg
  for (const lg of legs) {
    if (legs.length < 3) continue;
    const t0 = lg.trim + CROSS_GAP;
    if (lg.urban && (control === 'signal' || control === 'allstop' || control === 'stop-minor')) {
      const a = legPoint(net, lg, t0 + CROSSWALK / 2, -lg.wL + 0.3), b = legPoint(net, lg, t0 + CROSSWALK / 2, lg.wR - 0.3);
      out.crosswalks.push({ leg: legs.indexOf(lg), a, b, t0, t1: t0 + CROSSWALK, h: lg.h });
    }
    const crossed = lg.urban && (control === 'signal' || control === 'allstop' || control === 'stop-minor');
    const tStop = (crossed ? t0 + CROSSWALK + STOP_GAP : lg.trim + 1.0);
    lg.stopAt = tStop;
    if (lg.rule === 'signal' || lg.rule === 'stop') {
      if (lg.approach.length) {
        const oMin = Math.min(...lg.approach.map(l => l.o - l.w / 2)), oMax = Math.max(...lg.approach.map(l => l.o + l.w / 2));
        out.stopBars.push({ leg: legs.indexOf(lg), a: legPoint(net, lg, tStop, oMin + 0.1), b: legPoint(net, lg, tStop, oMax - 0.1), h: lg.h });
      }
    }
    // turn arrows on the approach lanes (pointing at the junction)
    const appr = lg.approach;
    appr.forEach((l, k) => {
      if (lg.length < tStop + 30) return;
      const fromRight = toRightIndex(lg, l);
      let kind = 'straight';
      if (appr.length === 1) kind = legs.length >= 4 ? 'all' : 'straight-right';
      else if (fromRight === 0) kind = 'straight-right';
      else if (fromRight === appr.length - 1) kind = 'left-straight';
      const p = legPoint(net, lg, tStop + 9, l.o);
      out.arrows.push({ x: p.x, z: p.z, y: p.y, h: lg.h + Math.PI, kind });
    });
    if (lg.turn && lg.length > tStop + 40) {
      const p = legPoint(net, lg, tStop + 9, lg.turn.o);
      out.arrows.push({ x: p.x, z: p.z, y: p.y, h: lg.h + Math.PI, kind: 'left' });
    }
  }
  return out;
}

/** Index of an approach lane counted from the driver's right (0 = kerb lane). */
function toRightIndex(lg, l) {
  // a driver coming IN along a leg faces −d; their right is −R, i.e. the most negative o in the leg frame… for lanes
  // heading to the node the right-hand (kerb) lane has the most negative o? Lanes approaching keep to the right of the
  // incoming driver: incoming heading = h+π, right = (−sin(h+π), cos(h+π)) = −R → kerb lane = most negative o.
  const sorted = lg.approach.slice().sort((a, b) => a.o - b.o);
  return sorted.indexOf(l);
}

function offsetLine(arc, depth, c, A, B) {
  // offset away from the road: for a corner, toward the fillet centre; for straight runs, along the legs' outward sides
  const outer = arc.map((p, k) => {
    let nx, nz;
    if (!c.straight && k > 0 && k < arc.length - 1) { const dx = c.C.x - p.x, dz = c.C.z - p.z, L = Math.hypot(dx, dz) || 1; nx = dx / L; nz = dz / L; }
    else if (k === 0) { nx = A.R.x; nz = A.R.z; }
    else if (k === arc.length - 1) { nx = -B.R.x; nz = -B.R.z; }
    else { const q = arc[k + 1], o = arc[k - 1], tx = q.x - o.x, tz = q.z - o.z, L = Math.hypot(tx, tz) || 1; nx = -tz / L; nz = tx / L; }
    const dd = !c.straight && k > 0 && k < arc.length - 1 ? Math.min(depth, c.r - 0.4) : depth;
    return { x: p.x + nx * dd, z: p.z + nz * dd, y: p.y };
  });
  return { inner: arc, outer };
}

// -------------------------------------------------------------------------------------------- roundabouts
function roundabout(net, out, node) {
  const N = { x: node.x, z: node.z }, r = node.r || 18, legs = out.legs, n = legs.length;
  const rf = 9;
  out.island = { r: Math.max(3, r - 7.5), apron: 1.6, y: node.y };
  const circ = [];
  const fil = (lg, side) => {
    // side +1: the leg's right curb line (offset +wR); −1: its left one (offset −wL)
    const w = side > 0 ? lg.wR : lg.wL;
    const tc = Math.sqrt(Math.max(0, (r + rf) ** 2 - (w + rf) ** 2));
    const C = { x: N.x + lg.d.x * tc + side * lg.R.x * (w + rf), z: N.z + lg.d.z * tc + side * lg.R.z * (w + rf) };
    const T = { x: N.x + lg.d.x * tc + side * lg.R.x * w, z: N.z + lg.d.z * tc + side * lg.R.z * w };
    const cl = Math.hypot(C.x - N.x, C.z - N.z);
    const Q = { x: N.x + (C.x - N.x) / cl * r, z: N.z + (C.z - N.z) / cl * r };
    return { C, T, Q, tc };
  };
  legs.forEach(lg => {
    const R = fil(lg, 1), L = fil(lg, -1);
    lg.fR = R; lg.fL = L;
    lg.trim = Math.min(lg.length * 0.6, Math.max(R.tc, L.tc) + 1.5);
    const p = legPoint(net, lg, lg.trim);
    lg.y = p.y;
    lg.mouthL = { ...legPoint(net, lg, lg.trim, -lg.wL), y: p.y };
    lg.mouthR = { ...legPoint(net, lg, lg.trim, lg.wR), y: p.y };
    lg.stopAt = lg.trim + 0.8;
  });
  const arcPts = (C, P0, P1, rad, y) => {
    const a0 = Math.atan2(P0.z - C.z, P0.x - C.x); let sw = wrapPi(Math.atan2(P1.z - C.z, P1.x - C.x) - a0);
    const k = Math.max(2, Math.ceil(Math.abs(sw) * rad / 1.2)), pts = [];
    for (let q = 0; q <= k; q++) { const a = a0 + sw * q / k; pts.push({ x: C.x + Math.cos(a) * rad, z: C.z + Math.sin(a) * rad, y }); }
    return pts;
  };
  for (let i = 0; i < n; i++) {
    const A = legs[i], B = legs[(i + 1) % n];
    out.outline.push(A.mouthL, A.mouthR);
    const run = [A.mouthR, { ...A.fR.T, y: A.y }, ...arcPts(A.fR.C, A.fR.T, A.fR.Q, rf, node.y)];
    // along the ring from A's right fillet to B's left fillet (heading increasing = the way the legs are sorted)
    const qa = Math.atan2(A.fR.Q.z - N.z, A.fR.Q.x - N.x);
    let qb = Math.atan2(B.fL.Q.z - N.z, B.fL.Q.x - N.x);
    let sw = qb - qa; while (sw <= 0) sw += TAU; if (n === 1) sw = TAU - 0.01;
    // two legs close together: their fillets meet before the ring shows between them
    let gap = B.h - A.h; while (gap <= 0) gap += TAU; if (n === 1) gap = TAU;
    if (sw > gap + 0.6) sw = 0;
    const k = Math.max(2, Math.ceil(sw * r / 1.5));
    for (let q = 1; q < k; q++) { const a = qa + sw * q / k; run.push({ x: N.x + Math.cos(a) * r, z: N.z + Math.sin(a) * r, y: node.y }); }
    run.push(...arcPts(B.fL.C, B.fL.Q, B.fL.T, rf, node.y), { ...B.fL.T, y: B.y }, B.mouthL);
    for (const p of run) out.outline.push(p);
    out.curbs.push(run);
    const depth = Math.min(A.half - A.wR, B.half - B.wL);
    if (A.urban || B.urban) out.walks.push({ inner: run, outer: offsetRun(run, depth, N) });
    out.corners.push({ i, j: (i + 1) % n, arc: run, straight: false, urban: A.curb && B.curb, ring: true });
    circ.push(...run);
  }
  out.outline = out.outline.filter((p, k, arr) => !k || Math.hypot(p.x - arr[k - 1].x, p.z - arr[k - 1].z) > 0.05);
  // splitter islands: a raised teardrop between the way in and the way out of each leg
  for (const lg of legs) {
    const tipT = lg.trim + 14, baseT = r + 1.2;
    const half = Math.min(1.6, Math.max(0.9, (lg.wL + lg.wR) * 0.12));
    const pts = [];
    for (let k = 0; k <= 6; k++) { const t = baseT + (tipT - baseT) * k / 6, w = half * (1 - k / 6) ** 0.7 + 0.15; pts.push(legPoint(net, lg, t, -w)); }
    for (let k = 6; k >= 0; k--) { const t = baseT + (tipT - baseT) * k / 6, w = half * (1 - k / 6) ** 0.7 + 0.15; pts.push(legPoint(net, lg, t, w)); }
    out.splitters.push(pts);
  }
  return out;
}
function offsetRun(run, depth, N) {
  return run.map((p, k) => {
    const q = run[Math.min(run.length - 1, k + 1)], o = run[Math.max(0, k - 1)];
    const tx = q.x - o.x, tz = q.z - o.z, L = Math.hypot(tx, tz) || 1;
    // the outside of the road: away from the ring's centre side of the travel
    let nx = tz / L, nz = -tx / L;
    if ((p.x - N.x) * nx + (p.z - N.z) * nz < 0) { nx = -nx; nz = -nz; }
    return { x: p.x + nx * depth, z: p.z + nz * depth, y: p.y };
  });
}

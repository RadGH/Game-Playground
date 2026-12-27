// Road Kit — bridges and tunnels as geometry (pure arrays, like build.js).
//
//   bridgePlan(edge, span, { groundAt, waterAt }) → { type, length, height, overWater, piers: [s], towers: [s], … }
//     type by span (changeable per road: edge.bridge = 'girder' | 'box' | 'truss' | 'arch' | 'suspension'):
//     under 70 m → steel girders on piers every ~32 m; over water 70–260 m → a steel through-truss; a deep valley
//     110–300 m → a concrete arch; otherwise → a concrete box girder on tall piers every ~48 m; 300 m and more over
//     water or a valley → a suspension bridge (two towers, main cables, hangers)
//   buildBridge(B, net, edge, span, plan) · buildTunnel(B, net, edge, span) · buildJunctionDeck(B, g, groundAt)
import { frame } from './build.js';
import { RAISED } from './kinds.js';

export const BRIDGE_TYPES = ['girder', 'box', 'truss', 'arch', 'suspension'];
export const BRIDGE_LABEL = { girder: 'Steel girders', box: 'Concrete box girder', truss: 'Steel truss', arch: 'Concrete arch', suspension: 'Suspension bridge' };

function vtx(P, x, y, z, u, v) { P.p.push(x, y, z); P.u.push(u, v); P.c.push(1, 1, 1); return P.p.length / 3 - 1; }
/** A box from point a to point b (its long axis), w wide (sideways, kept level) and h high. Flat shaded. */
export function beam(P, a, b, w, h, { up = null, uvs = 2 } = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6;
  const fx = dx / L, fy = dy / L, fz = dz / L;
  // side: horizontal, perpendicular to the axis (or to x when the axis is vertical)
  let sx = -fz, sy = 0, sz = fx, sl = Math.hypot(sx, sz);
  if (sl < 1e-6) { sx = 1; sz = 0; sl = 1; } sx /= sl; sz /= sl;
  if (up) { sx = up[0]; sy = up[1]; sz = up[2]; }
  // top = f × side … (perpendicular to both)
  let tx = fy * sz - fz * sy, ty = fz * sx - fx * sz, tz = fx * sy - fy * sx;
  const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
  if (ty < 0) { tx = -tx; ty = -ty; tz = -tz; }
  const c = (p, s, t) => [p[0] + sx * s + tx * t, p[1] + sy * s + ty * t, p[2] + sz * s + tz * t];
  const hw = w / 2, hh = h / 2;
  const A = [c(a, -hw, -hh), c(a, hw, -hh), c(a, hw, hh), c(a, -hw, hh)], Bq = [c(b, -hw, -hh), c(b, hw, -hh), c(b, hw, hh), c(b, -hw, hh)];
  const face = (q, uL) => {
    const base = P.p.length / 3;
    q.forEach((v, k) => vtx(P, v[0], v[1], v[2], (k === 1 || k === 2) ? uL / uvs : 0, (k >= 2) ? 1 : 0));
    // orient outward: compare the normal with the vector from the box's middle
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const n = cross(sub(q[1], q[0]), sub(q[2], q[0])), out = sub(q[0], m);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) P.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else P.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; face([A[k], A[k2], Bq[k2], Bq[k]], L); }
  face([A[0], A[1], A[2], A[3]], w); face([Bq[0], Bq[1], Bq[2], Bq[3]], w);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pt = (f, o, dy = 0) => { if (f.sq) o = f.sq(o); return [f.x + f.Rx * o, f.y + dy, f.z + f.Rz * o]; };

export function bridgePlan(e, span, { groundAt, waterAt = () => false } = {}) {
  const L = span.s1 - span.s0;
  let height = 0, wet = 0, lowest = Infinity;
  for (let s = span.s0; s <= span.s1; s += 4) {
    const f = frame(e, s), g = groundAt(f.x, f.z), w = waterAt(f.x, f.z);
    height = Math.max(height, f.y - g); lowest = Math.min(lowest, g);
    if (typeof w === 'number') wet += 4;
  }
  const overWater = wet > 12;
  let type = e.bridge && e.bridge !== 'auto' ? e.bridge : null;
  if (!type && e.kind === 'ramp') type = overWater && L > 70 ? 'truss' : L < 70 ? 'girder' : 'box';     // flyovers and ramps: on piers
  if (!type) {
    if (L >= 300 && (overWater || height > 25)) type = 'suspension';
    else if (L < 70) type = 'girder';
    else if (overWater && L <= 260) type = 'truss';
    else if (height > 22 && L >= 110 && L <= 300) type = 'arch';
    else type = 'box';
  }
  const out = { type, length: L, height, overWater, piers: [], towers: [], lowest };
  const pierStep = { girder: 32, box: 48, truss: 70, arch: 0, suspension: 0 }[type];
  if (pierStep) { const n = Math.max(1, Math.round(L / pierStep)); for (let k = 1; k < n; k++) out.piers.push(span.s0 + L * k / n); }
  if (type === 'suspension') out.towers = [span.s0 + L * 0.22, span.s0 + L * 0.78];
  if (type === 'arch') out.piers = [];
  return out;
}

export function buildBridge(B, net, e, span, plan) {
  const sec = e.sec, L = sec.left, R = sec.right, w = R - L, mid = (L + R) / 2;
  const groundAt = net.groundAt, waterAt = net.waterAt;
  const D = B.get('deck'), S = B.get('steel'), Cc = B.get('barrier');
  const bed = s => { const f = frame(e, s), g = groundAt(f.x, f.z), wl = waterAt(f.x, f.z); return { f, g, wl: typeof wl === 'number' ? wl : null }; };
  // abutments at each end: a wall from under the deck into the ground, with wing walls
  for (const s of [span.s0, span.s1]) {
    const { f, g } = bed(s);
    if (f.y - g > 7 || g - f.y > 3) continue;            // the bridge carries on into the next road piece: no abutment here
    const top = f.y - 0.3, bot = Math.min(g, f.y - 1.5) - 2;
    const midY = (top + bot) / 2 - f.y;                   // pt() takes heights relative to the road
    beam(D, pt(f, L - 0.6, midY), pt(f, R + 0.6, midY), 1.6, top - bot, { uvs: 4 });
    for (const o of [L - 0.4, R + 0.4]) { const ff = frame(e, s + (s === span.s0 ? -6 : 6)); beam(D, pt(f, o, -0.6), [pt(ff, o, -0.6)[0], Math.min(ff.y - 1, groundAt(ff.x, ff.z)) + 0.0, pt(ff, o)[2]], 0.6, 2.4); }
  }
  // the deck's girders / box under the slab
  const step = 8, under = -1.25;
  const rows = []; for (let s = span.s0; s <= span.s1 + 1e-6; s += step) rows.push(Math.min(s, span.s1));
  if (plan.type === 'girder' || plan.type === 'truss' || plan.type === 'suspension') {
    const n = Math.max(3, Math.round(w / 2.6));
    for (let k = 0; k < n; k++) {
      const o = L + 0.8 + (w - 1.6) * k / (n - 1);
      for (let r = 0; r + 1 < rows.length; r++) beam(S, pt(frame(e, rows[r]), o, under - 0.6), pt(frame(e, rows[r + 1]), o, under - 0.6), 0.4, 1.2);
    }
  } else {
    // a concrete box girder: one wide trapezoid box under the slab
    for (let r = 0; r + 1 < rows.length; r++) beam(D, pt(frame(e, rows[r]), mid, under - 1.1), pt(frame(e, rows[r + 1]), mid, under - 1.1), Math.max(4, w * 0.55), 2.2, { uvs: 4 });
  }
  // piers: columns from under the deck to the ground (or the river bed), a cap across
  for (const s of plan.piers) {
    const { f, g } = bed(s);
    const capY = f.y + under - (plan.type === 'box' ? 2.2 : 1.2);
    beam(D, pt(f, L + 0.5, capY - 0.6 - f.y), pt(f, R - 0.5, capY - 0.6 - f.y), 1.6, 1.2, { uvs: 4 });
    const cols = w > 20 ? [L + w * 0.2, mid, R - w * 0.2] : [L + w * 0.3, R - w * 0.3];
    for (const o of plan.type === 'box' ? [mid] : cols) {
      const top = pt(f, o, capY - f.y - 1.2), foot = [top[0], g - 1.5, top[2]];
      if (top[1] - foot[1] < 0.5) continue;
      beam(D, foot, top, plan.type === 'box' ? 3.2 : 1.4, plan.type === 'box' ? 2.0 : 1.4, { uvs: 4 });
    }
  }
  if (plan.type === 'truss') {
    // a through truss over each pier-to-pier span: top chords, verticals and diagonals each side, bracing overhead
    const H = 7.5, stops = [span.s0, ...plan.piers, span.s1];
    for (let k = 0; k + 1 < stops.length; k++) {
      const a = stops[k] + 1, b = stops[k + 1] - 1, n = Math.max(4, Math.round((b - a) / 7));
      for (const o of [L - 0.2, R + 0.2]) {
        const P0 = i => pt(frame(e, a + (b - a) * i / n), o, 0.2), P1 = i => pt(frame(e, a + (b - a) * i / n), o, H);
        for (let i = 0; i < n; i++) {
          beam(S, P0(i), P0(i + 1), 0.45, 0.55);
          if (i > 0 && i < n) beam(S, P1(i), P1(i + 1 > n - 1 ? n - 1 : i + 1), 0.5, 0.6);
          if (i > 0) beam(S, P0(i), P1(i), 0.3, 0.3);
          if (i === 0) beam(S, P0(0), P1(1), 0.5, 0.55); else if (i === n - 1) beam(S, P1(n - 1), P0(n), 0.5, 0.55);
          else beam(S, i < n / 2 ? P0(i) : P1(i), i < n / 2 ? P1(i + 1) : P0(i + 1), 0.25, 0.25);
        }
      }
      for (let i = 1; i < n; i++) { const f = frame(e, a + (b - a) * i / n); beam(S, pt(f, L - 0.2, H), pt(f, R + 0.2, H), 0.25, 0.3); }
    }
  }
  if (plan.type === 'arch') {
    // one concrete arch springing from the valley sides, spandrel columns carrying the deck
    const a = span.s0 + plan.length * 0.08, b = span.s1 - plan.length * 0.08, n = 24;
    const fa = frame(e, a), fb = frame(e, b);
    const springY = Math.max(groundAt(fa.x, fa.z), groundAt(fb.x, fb.z)) + 1;
    const crown = Math.min(fa.y, fb.y) - 3.2;
    const archAt = t => { const s = a + (b - a) * t, f = frame(e, s); return { f, y: springY + (crown - springY) * (1 - (2 * t - 1) ** 2) }; };
    for (const o of [L + w * 0.25, R - w * 0.25]) {
      for (let i = 0; i < n; i++) {
        const p = archAt(i / n), q = archAt((i + 1) / n);
        beam(D, pt(p.f, o, p.y - p.f.y), pt(q.f, o, q.y - q.f.y), 1.4, 1.8, { uvs: 4 });
      }
    }
    for (let i = 1; i < n; i += 2) {
      const p = archAt(i / n);
      if (p.f.y + under - 1 - p.y < 1) continue;
      for (const o of [L + w * 0.25, R - w * 0.25]) beam(D, pt(p.f, o, p.y - p.f.y), pt(p.f, o, under - 0.4), 0.9, 0.9, { uvs: 4 });
    }
    // the arch's footings
    for (const p of [archAt(0), archAt(1)]) beam(D, pt(p.f, L, p.y - p.f.y - 1), pt(p.f, R, p.y - p.f.y - 1), 3, 3);
  }
  if (plan.type === 'suspension') {
    const towerH = Math.max(30, plan.length * 0.11) + 10;
    const tops = plan.towers.map(s => { const f = frame(e, s); return { s, f, top: f.y + towerH }; });
    for (const t of tops) {
      const { f } = t, g = Math.min(groundAt(f.x, f.z), f.y - 4) - 3;
      for (const o of [L - 1.2, R + 1.2]) beam(D, [pt(f, o)[0], g, pt(f, o)[2]], pt(f, o, towerH), 2.2, 3.2, { uvs: 4 });
      for (const dy of [towerH - 1.5, towerH * 0.55, -2.5]) beam(D, pt(f, L - 1.2, dy), pt(f, R + 1.2, dy), 1.8, 2.0, { uvs: 4 });
    }
    // main cables: anchor → tower → sag → tower → anchor; hangers every 10 m
    const [t0, t1] = tops, sagLow = 3.5;
    const cableY = s => {
      if (s <= t0.s) { const k = (s - span.s0) / (t0.s - span.s0); return frame(e, span.s0).y + 1 + (towerH - 1) * k ** 1.3; }
      if (s >= t1.s) { const k = (span.s1 - s) / (span.s1 - t1.s); return frame(e, span.s1).y + 1 + (towerH - 1) * k ** 1.3; }
      const k = (s - t0.s) / (t1.s - t0.s), base = t0.f.y + (t1.f.y - t0.f.y) * k;
      return base + sagLow + (towerH - sagLow) * (2 * k - 1) ** 2;
    };
    for (const o of [L - 1.2, R + 1.2]) {
      let prev = null;
      for (let s = span.s0; s <= span.s1 + 1e-6; s += 6) {
        const f = frame(e, Math.min(s, span.s1)), p = [pt(f, o)[0], cableY(Math.min(s, span.s1)), pt(f, o)[2]];
        if (prev) beam(S, prev, p, 0.55, 0.55);
        prev = p;
      }
      for (let s = t0.s - 60; s <= t1.s + 60; s += 10) {
        if (s < span.s0 + 8 || s > span.s1 - 8) continue;
        const f = frame(e, s), top = cableY(s);
        if (top - f.y < 2) continue;
        beam(S, pt(f, o, 0.4), [pt(f, o)[0], top, pt(f, o)[2]], 0.08, 0.08);
      }
    }
  }
  void Cc; void RAISED;
}

/** Tunnel: walls and an arched ceiling over the road (tiled), a light strip, jet fans; portals at both mouths. */
export function buildTunnel(B, net, e, span, { portals = [true, true] } = {}) {
  const sec = e.sec, L = sec.left - 0.6, R = sec.right + 0.6, w = R - L, mid = (L + R) / 2, H = 5.6, rise = Math.min(3.2, w * 0.18);
  const T = B.get('tunnel'), D = B.get('deck'), S = B.get('steel'), Lp = B.get('lamp');
  const rows = []; for (let s = span.s0; s <= span.s1 + 1e-6; s += 6) rows.push(Math.min(s, span.s1));
  if (rows[rows.length - 1] < span.s1) rows.push(span.s1);
  // the tube's profile (inside faces), from the left wall foot round to the right
  const prof = [[L, 0], [L, H]];
  for (let k = 1; k < 8; k++) { const t = k / 8; prof.push([L + w * t, H + rise * Math.sin(Math.PI * t)]); }
  prof.push([R, H], [R, 0]);
  let acc = 0;
  for (let k = 0; k + 1 < prof.length; k++) {
    const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], len = Math.hypot(o1 - o0, y1 - y0);
    const base = T.p.length / 3;
    for (const s of rows) { const f = frame(e, s), a = pt(f, o0, y0), b = pt(f, o1, y1); vtx(T, ...a, acc / 1.2, s / 1.2); vtx(T, ...b, (acc + len) / 1.2, s / 1.2); }
    // faces point into the tube (toward the road)
    for (let r = 0; r + 1 < rows.length; r++) { const a = base + r * 2; T.i.push(a, a + 3, a + 1, a, a + 2, a + 3); }
    acc += len;
  }
  // a light strip along the crown and one along each wall top
  for (const o of [mid - w * 0.2, mid + w * 0.2]) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const f0 = frame(e, rows[r]), f1 = frame(e, rows[r + 1]);
      const y0 = H + rise * 0.95 - 0.12;
      beam(Lp, pt(f0, o, y0), pt(f1, o, y0), 0.35, 0.08);
    }
  }
  // jet fans every 110 m, in pairs under the crown
  for (let s = span.s0 + 40; s < span.s1 - 30; s += 110) {
    const f = frame(e, s), f2 = frame(e, s + 3.6);
    for (const o of [mid - 2.4, mid + 2.4]) { beam(S, pt(f, o, H + rise - 1.1), pt(f2, o, H + rise - 1.1), 1.1, 1.1); beam(S, pt(f, o, H + rise - 0.4), pt(f, o, H + rise + 0.3), 0.1, 0.1); }
  }
  // portals: a concrete headwall with the arched opening cut through it, a raised band round the opening, a coping
  // along the top, pilasters at the ends and wing walls that step down along the cutting's slopes. The ground keeps
  // the hill over the tube (shape.js) and is not drawn inside the opening (view.js), so the road runs into the tube.
  const W = D, WW = B.get('wall');
  [span.s0, span.s1].forEach((s, i) => {
    if (!portals[i]) return;
    const dir = i === 0 ? -1 : 1;                         // −1: outside is toward smaller s
    const f = frame(e, s), top = H + rise + 2.4, ext = 6.5, thick = 1.0;
    // the face: a ring of quads from the opening's outline out to a rectangle, front and back, and its edges
    const outer = [[L - ext, -1.2], [L - ext, top]];
    for (let k = 1; k < 8; k++) outer.push([L + w * k / 8, top]);
    outer.push([R + ext, top], [R + ext, -1.2]);
    const inner = prof.map(([o, y], k) => [o, k === 0 || k === prof.length - 1 ? -1.2 : y]);
    for (const [ds, flip] of [[dir * -0.15, false], [dir * thick, true]]) {
      const ff = frame(e, s + ds);
      const base = W.p.length / 3;
      for (let k = 0; k < inner.length; k++) { const p = pt(ff, inner[k][0], inner[k][1]), q = pt(ff, outer[k][0], outer[k][1]); vtx(W, ...p, inner[k][0] / 3, inner[k][1] / 3); vtx(W, ...q, outer[k][0] / 3, outer[k][1] / 3); }
      for (let k = 0; k + 1 < inner.length; k++) {
        const a0 = base + k * 2, a1 = a0 + 2;
        void flip; W.i.push(a0, a0 + 1, a1 + 1, a0, a1 + 1, a1, a0, a1 + 1, a0 + 1, a0, a1, a1 + 1);   // both sides
      }
    }
    // the reveal: the opening's edge through the wall's thickness (faces toward the road)
    { const f0 = frame(e, s + dir * -0.15), f1 = frame(e, s + dir * thick); const base = W.p.length / 3;
      for (let k = 0; k < inner.length; k++) { vtx(W, ...pt(f0, inner[k][0], inner[k][1]), k / 3, 0); vtx(W, ...pt(f1, inner[k][0], inner[k][1]), k / 3, 0.4); }
      for (let k = 0; k + 1 < inner.length; k++) { const a0 = base + k * 2; W.i.push(a0, a0 + 2, a0 + 3, a0, a0 + 3, a0 + 1, a0, a0 + 3, a0 + 2, a0, a0 + 1, a0 + 3); } }
    // a raised band round the arch, a coping along the top, pilasters at the ends
    const fb = frame(e, s + dir * -0.35);
    for (let k = 1; k + 2 < prof.length; k++) { const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], n0 = k === 1 ? 0 : 0.5, n1 = k + 2 === prof.length - 1 ? 0 : 0.5; beam(D, pt(fb, o0 - (k === 1 ? 0.55 : 0), y0 + n0), pt(fb, o1 + (k + 2 === prof.length - 1 ? 0.55 : 0), y1 + n1), 0.45, 1.0, { uvs: 4 }); }
    for (const o of [L - 0.55, R + 0.55]) beam(D, pt(fb, o, -0.5), pt(fb, o, H + 0.2), 0.45, 1.0, { uvs: 4 });
    const fc = frame(e, s + dir * (thick / 2 - 0.3));
    beam(D, pt(fc, L - ext - 0.3, top + 0.25), pt(fc, R + ext + 0.3, top + 0.25), thick + 0.9, 0.5, { uvs: 4 });
    for (const o of [L - ext + 0.4, R + ext - 0.4]) beam(D, pt(fb, o, -1.2), pt(fb, o, top), 0.5, 0.9, { uvs: 4 });
    // wing walls: from the headwall's ends out along the cutting, stepping down with its slopes
    for (const side of [-1, 1]) {
      const o0 = side < 0 ? L - ext : R + ext;
      for (let k = 0; k < 4; k++) {
        const s0 = s + dir * (-0.3 - k * 4.2), s1 = s + dir * (-0.3 - (k + 1) * 4.2);
        const fa = frame(e, s0), fz = frame(e, s1), oa = o0 + side * k * 1.6, oz = o0 + side * (k + 1) * 1.6, ht = top * (1 - k * 0.24);
        beam(WW, pt(fa, oa, ht / 2 - 1.2), pt(fz, oz, ht / 2 - 1.2), 0.7, ht + 2.4, { uvs: 4 });
        beam(D, pt(fa, oa, ht + 0.05), pt(fz, oz, ht + 0.05), 0.95, 0.3, { uvs: 4 });
      }
    }
    // the tube's lining starts dark grey and the first metres are washed with light (the threshold lights)
    for (const o of [L + 0.6, R - 0.6]) for (let k = 0; k < 6; k++) { const ff = frame(e, s - dir * (3 + k * 3)); beam(Lp, pt(ff, o, H - 0.4), pt(frame(e, s - dir * (4.4 + k * 3)), o, H - 0.4), 0.25, 0.22); }
  });
}

/** A junction whose pad stands high (a single-point interchange over a freeway): a slab under it and a few piers. */
export function buildJunctionDeck(B, g, groundAt) {
  const c = g.centre, h = c.y - groundAt(c.x, c.z);
  if (h < 4.5) return;
  const D = B.get('deck');
  const out = g.outline;
  for (let k = 0; k < out.length; k++) {
    const a = out[k], b = out[(k + 1) % out.length];
    const base = D.p.length / 3;
    vtx(D, a.x, a.y - 0.05, a.z, 0, 0); vtx(D, b.x, b.y - 0.05, b.z, 1, 0); vtx(D, b.x, b.y - 1.6, b.z, 1, 1); vtx(D, a.x, a.y - 1.6, a.z, 0, 1);
    D.i.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const ci = vtx(D, c.x, c.y - 1.6, c.z, 0.5, 0.5);
  const ids = out.map(p => vtx(D, p.x, p.y - 1.6, p.z, p.x / 4, p.z / 4));
  for (let k = 0; k < ids.length; k++) D.i.push(ci, ids[k], ids[(k + 1) % ids.length]);
  const r = 7;
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; beam(D, [x, groundAt(x, z) - 1, z], [x, c.y - 1.6, z], 1.8, 1.8, { uvs: 4 }); }
}

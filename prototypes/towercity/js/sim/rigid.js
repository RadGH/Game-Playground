// Tower City — the loose things: a small 2D rigid-body solver for pieces in the air, pieces sliding on the tower, and
// chunks that broke off. A port of Erin Catto's Box2D-Lite (zlib licence: boxes, clipped contact points, sequential
// impulses with warm starting and friction), extended to bodies made of several boxes (an L-shaped piece, a chunk of
// several pieces). The tower itself is not simulated here: each of its pieces is a KINEMATIC box group that moves where
// the structural model (frame.js) puts it, so a sliding piece rides the sway. Only exact arithmetic and fmath's
// sine/cosine are used, so every device steps the same bits (see fmath.js).
import { sincos } from './fmath.js';

const SC = [0, 0];
export const KIN = 'kin', FREE = 'free', STATIC = 'static';

/** A body: { id, kind, x, y, a, vx, vy, w, invM, invI, friction, boxes: [{ hx, hy, ox, oy, piece }] } — boxes in the
 *  body's frame (axis-aligned in it). For a free body (x, y) is its centre of mass. */
export function makeBody(id, kind, boxes, { x = 0, y = 0, a = 0, density = 1, mass = null, friction = 0.5 } = {}) {
  const b = { id, kind, x, y, a, vx: 0, vy: 0, w: 0, invM: 0, invI: 0, m: 0, I: 0, friction, boxes, c: 1, s: 0, still: 0, touchKin: 0, touchStatic: 0, age: 0, hitImpulse: 0 };
  if (kind === FREE) {
    let m = 0; for (const q of boxes) m += 4 * q.hx * q.hy * (q.density ?? density);
    const scale = mass != null ? mass / m : 1; let I = 0;
    for (const q of boxes) { const mq = 4 * q.hx * q.hy * (q.density ?? density) * scale; I += mq * ((4 * q.hx * q.hx + 4 * q.hy * q.hy) / 12 + q.ox * q.ox + q.oy * q.oy); }
    b.m = m * scale; b.I = I; b.invM = 1 / b.m; b.invI = 1 / I;
  }
  setAngle(b, a);
  return b;
}
export function setAngle(b, a) { b.a = a; sincos(a, SC); b.s = SC[0]; b.c = SC[1]; }

/** World pose of a body's box: [x, y, c, s, hx, hy] */
function boxPose(b, q, out) {
  out.x = b.x + b.c * q.ox - b.s * q.oy; out.y = b.y + b.s * q.ox + b.c * q.oy; out.c = b.c; out.s = b.s; out.hx = q.hx; out.hy = q.hy;
  // (a box's own half sizes along its axes; the world extent for the broad phase)
  out.ex = Math.abs(b.c) * q.hx + Math.abs(b.s) * q.hy; out.ey = Math.abs(b.s) * q.hx + Math.abs(b.c) * q.hy;
  return out;
}

// ---------- Box2D-Lite collide (box against box), normal from A to B
const NO_EDGE = 0, EDGE1 = 1, EDGE2 = 2, EDGE3 = 3, EDGE4 = 4;
const cv = () => ({ x: 0, y: 0, in1: 0, out1: 0, in2: 0, out2: 0 });
const copyCv = (d, s) => { d.x = s.x; d.y = s.y; d.in1 = s.in1; d.out1 = s.out1; d.in2 = s.in2; d.out2 = s.out2; return d; };
const INC = [cv(), cv()], CP1 = [cv(), cv(), cv()], CP2 = [cv(), cv(), cv()];

function incidentEdge(c, hx, hy, px, py, rc, rs, nx, ny) {
  // the normal in the incident box's frame, flipped
  const n0 = -(rc * nx + rs * ny), n1 = -(-rs * nx + rc * ny);
  if (Math.abs(n0) > Math.abs(n1)) {
    if (n0 > 0) { c[0].x = hx; c[0].y = -hy; c[0].in2 = EDGE3; c[0].out2 = EDGE4; c[1].x = hx; c[1].y = hy; c[1].in2 = EDGE4; c[1].out2 = EDGE1; }
    else { c[0].x = -hx; c[0].y = hy; c[0].in2 = EDGE1; c[0].out2 = EDGE2; c[1].x = -hx; c[1].y = -hy; c[1].in2 = EDGE2; c[1].out2 = EDGE3; }
  } else if (n1 > 0) { c[0].x = hx; c[0].y = hy; c[0].in2 = EDGE4; c[0].out2 = EDGE1; c[1].x = -hx; c[1].y = hy; c[1].in2 = EDGE1; c[1].out2 = EDGE2; }
  else { c[0].x = -hx; c[0].y = -hy; c[0].in2 = EDGE2; c[0].out2 = EDGE3; c[1].x = hx; c[1].y = -hy; c[1].in2 = EDGE3; c[1].out2 = EDGE4; }
  for (let i = 0; i < 2; i++) { const x = c[i].x, y = c[i].y; c[i].x = px + rc * x - rs * y; c[i].y = py + rs * x + rc * y; c[i].in1 = NO_EDGE; c[i].out1 = NO_EDGE; }
}
function clip(out, inp, nx, ny, offset, edge) {
  let n = 0;
  const d0 = nx * inp[0].x + ny * inp[0].y - offset, d1 = nx * inp[1].x + ny * inp[1].y - offset;
  if (d0 <= 0) copyCv(out[n++], inp[0]);
  if (d1 <= 0) copyCv(out[n++], inp[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1), o = out[n];
    o.x = inp[0].x + t * (inp[1].x - inp[0].x); o.y = inp[0].y + t * (inp[1].y - inp[0].y);
    if (d0 > 0) { o.in1 = edge; o.in2 = NO_EDGE; o.out1 = inp[0].out1; o.out2 = inp[0].out2; }
    else { o.in1 = inp[1].in1; o.in2 = inp[1].in2; o.out1 = edge; o.out2 = NO_EDGE; }
    n++;
  }
  return n;
}
/** Contacts between two posed boxes A and B (up to 2): [{ x, y, nx, ny, sep, key }] pushed onto out. */
export function collideBoxes(A, B, out) {
  const dpx = B.x - A.x, dpy = B.y - A.y;
  const dAx = A.c * dpx + A.s * dpy, dAy = -A.s * dpx + A.c * dpy;
  const dBx = B.c * dpx + B.s * dpy, dBy = -B.s * dpx + B.c * dpy;
  // C = RotA^T * RotB
  const c11 = A.c * B.c + A.s * B.s, c12 = -A.c * B.s + A.s * B.c, c21 = -A.s * B.c + A.c * B.s, c22 = A.s * B.s + A.c * B.c;
  const a11 = Math.abs(c11), a12 = Math.abs(c12), a21 = Math.abs(c21), a22 = Math.abs(c22);
  const faceAx = Math.abs(dAx) - A.hx - (a11 * B.hx + a12 * B.hy), faceAy = Math.abs(dAy) - A.hy - (a21 * B.hx + a22 * B.hy);
  if (faceAx > 0 || faceAy > 0) return 0;
  const faceBx = Math.abs(dBx) - (a11 * A.hx + a21 * A.hy) - B.hx, faceBy = Math.abs(dBy) - (a12 * A.hx + a22 * A.hy) - B.hy;
  if (faceBx > 0 || faceBy > 0) return 0;
  // best axis
  let axis = 0, sep = faceAx, nx = dAx > 0 ? A.c : -A.c, ny = dAx > 0 ? A.s : -A.s;
  const rel = 0.95, abs = 0.01;
  if (faceAy > rel * sep + abs * A.hy) { axis = 1; sep = faceAy; nx = dAy > 0 ? -A.s : A.s; ny = dAy > 0 ? A.c : -A.c; }
  if (faceBx > rel * sep + abs * B.hx) { axis = 2; sep = faceBx; nx = dBx > 0 ? B.c : -B.c; ny = dBx > 0 ? B.s : -B.s; }
  if (faceBy > rel * sep + abs * B.hy) { axis = 3; sep = faceBy; nx = dBy > 0 ? -B.s : B.s; ny = dBy > 0 ? B.c : -B.c; }
  let fnx, fny, front, snx, sny, negSide, posSide, negEdge, posEdge;
  if (axis === 0) { fnx = nx; fny = ny; front = A.x * fnx + A.y * fny + A.hx; snx = -A.s; sny = A.c; const side = A.x * snx + A.y * sny; negSide = -side + A.hy; posSide = side + A.hy; negEdge = EDGE3; posEdge = EDGE1; incidentEdge(INC, B.hx, B.hy, B.x, B.y, B.c, B.s, fnx, fny); }
  else if (axis === 1) { fnx = nx; fny = ny; front = A.x * fnx + A.y * fny + A.hy; snx = A.c; sny = A.s; const side = A.x * snx + A.y * sny; negSide = -side + A.hx; posSide = side + A.hx; negEdge = EDGE2; posEdge = EDGE4; incidentEdge(INC, B.hx, B.hy, B.x, B.y, B.c, B.s, fnx, fny); }
  else if (axis === 2) { fnx = -nx; fny = -ny; front = B.x * fnx + B.y * fny + B.hx; snx = -B.s; sny = B.c; const side = B.x * snx + B.y * sny; negSide = -side + B.hy; posSide = side + B.hy; negEdge = EDGE3; posEdge = EDGE1; incidentEdge(INC, A.hx, A.hy, A.x, A.y, A.c, A.s, fnx, fny); }
  else { fnx = -nx; fny = -ny; front = B.x * fnx + B.y * fny + B.hy; snx = B.c; sny = B.s; const side = B.x * snx + B.y * sny; negSide = -side + B.hx; posSide = side + B.hx; negEdge = EDGE2; posEdge = EDGE4; incidentEdge(INC, A.hx, A.hy, A.x, A.y, A.c, A.s, fnx, fny); }
  if (clip(CP1, INC, -snx, -sny, negSide, negEdge) < 2) return 0;
  if (clip(CP2, CP1, snx, sny, posSide, posEdge) < 2) return 0;
  let n = 0;
  for (let i = 0; i < 2; i++) {
    const p = CP2[i], s = fnx * p.x + fny * p.y - front;
    if (s <= 0) {
      let in1 = p.in1, out1 = p.out1, in2 = p.in2, out2 = p.out2;
      if (axis >= 2) { const t1 = in1; in1 = in2; in2 = t1; const t2 = out1; out1 = out2; out2 = t2; }
      out.push({ x: p.x - s * fnx, y: p.y - s * fny, nx, ny, sep: s, key: in1 | (out1 << 4) | (in2 << 8) | (out2 << 12), pn: 0, pt: 0 });
      n++;
    }
  }
  return n;
}

// ---------- the world of loose bodies
/** opts: { gravity, iterations, bias, slop } */
export function createWorld(opts = {}) {
  const W = { bodies: [], gravity: opts.gravity ?? 9.81, iterations: opts.iterations ?? 12, bias: opts.bias ?? 0.2, slop: opts.slop ?? 0.01, maxBias: opts.maxBias ?? 1.2, maxSpeed: opts.maxSpeed ?? 30, maxSpin: opts.maxSpin ?? 6, arbiters: new Map(), nextId: 1, contactsWith: null };
  W.add = b => { W.bodies.push(b); return b; };
  W.remove = b => { const i = W.bodies.indexOf(b); if (i >= 0) W.bodies.splice(i, 1); for (const k of [...W.arbiters.keys()]) { const a = W.arbiters.get(k); if (a.b1 === b || a.b2 === b) W.arbiters.delete(k); } };
  return W;
}

const PA = { x: 0, y: 0, c: 1, s: 0, hx: 0, hy: 0, ex: 0, ey: 0 }, PB = { x: 0, y: 0, c: 1, s: 0, hx: 0, hy: 0, ex: 0, ey: 0 };
/** One fixed step: forces, contacts (warm started), impulses, positions. Free bodies only move; kinematic bodies were
 *  posed by the caller (with their velocities), static ones never move. */
export function stepWorld(W, dt, { forceOn = null } = {}) {
  const inv = 1 / dt, bodies = W.bodies, g = W.gravity;
  // forces
  for (const b of bodies) {
    if (b.kind !== FREE) continue;
    b.vy -= g * dt;
    if (forceOn) { const f = forceOn(b); if (f) { b.vx += dt * f[0] * b.invM; b.vy += dt * f[1] * b.invM; b.w += dt * (f[2] || 0) * b.invI; } }
    b.touchKin = 0; b.touchStatic = 0; b.touchFree = 0; b.hitImpulse = 0;
  }
  // contacts: every free body against every other body (free bodies are few; the broad phase is per box)
  const fresh = new Map();
  for (let i = 0; i < bodies.length; i++) {
    const b1 = bodies[i];
    for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue;
      const b2 = bodies[j];
      if (b1.kind !== FREE && b2.kind !== FREE) continue;
      if (b1.kind === FREE && b2.kind === FREE && j < i) continue;          // (each free pair once)
      if (b2.kind === FREE && b1.kind !== FREE) continue;                    // (free body always first)
      for (let qi = 0; qi < b1.boxes.length; qi++) {
        boxPose(b1, b1.boxes[qi], PA);
        for (let qj = 0; qj < b2.boxes.length; qj++) {
          boxPose(b2, b2.boxes[qj], PB);
          if (Math.abs(PA.x - PB.x) > PA.ex + PB.ex + 0.05 || Math.abs(PA.y - PB.y) > PA.ey + PB.ey + 0.05) continue;
          const cs = [];
          if (!collideBoxes(PA, PB, cs)) continue;
          const key = `${b1.id}:${qi}|${b2.id}:${qj}`, old = W.arbiters.get(key);
          if (old) for (const c of cs) { const o = old.contacts.find(x => x.key === c.key); if (o) { c.pn = o.pn; c.pt = o.pt; } }
          fresh.set(key, { b1, b2, contacts: cs, friction: Math.min(b1.friction, b2.friction) });
        }
      }
    }
  }
  W.arbiters = fresh;
  // pre-step + warm start
  for (const arb of fresh.values()) {
    const { b1, b2 } = arb;
    for (const c of arb.contacts) {
      const r1x = c.x - b1.x, r1y = c.y - b1.y, r2x = c.x - b2.x, r2y = c.y - b2.y;
      const rn1 = r1x * c.nx + r1y * c.ny, rn2 = r2x * c.nx + r2y * c.ny;
      c.mn = 1 / (b1.invM + b2.invM + b1.invI * (r1x * r1x + r1y * r1y - rn1 * rn1) + b2.invI * (r2x * r2x + r2y * r2y - rn2 * rn2));
      const tx = c.ny, ty = -c.nx, rt1 = r1x * tx + r1y * ty, rt2 = r2x * tx + r2y * ty;
      c.mt = 1 / (b1.invM + b2.invM + b1.invI * (r1x * r1x + r1y * r1y - rt1 * rt1) + b2.invI * (r2x * r2x + r2y * r2y - rt2 * rt2));
      // (pushing out of an overlap is capped: a deep overlap is undone over several steps, never by a launch)
      c.bias = Math.min(W.maxBias, -W.bias * inv * Math.min(0, c.sep + W.slop));
      c.r1x = r1x; c.r1y = r1y; c.r2x = r2x; c.r2y = r2y;
      const px = c.pn * c.nx + c.pt * tx, py = c.pn * c.ny + c.pt * ty;
      b1.vx -= b1.invM * px; b1.vy -= b1.invM * py; b1.w -= b1.invI * (r1x * py - r1y * px);
      b2.vx += b2.invM * px; b2.vy += b2.invM * py; b2.w += b2.invI * (r2x * py - r2y * px);
    }
  }
  // impulses
  for (let it = 0; it < W.iterations; it++) {
    for (const arb of fresh.values()) {
      const { b1, b2 } = arb;
      for (const c of arb.contacts) {
        let dvx = b2.vx - b2.w * c.r2y - b1.vx + b1.w * c.r1y, dvy = b2.vy + b2.w * c.r2x - b1.vy - b1.w * c.r1x;
        const vn = dvx * c.nx + dvy * c.ny;
        let dPn = c.mn * (-vn + c.bias);
        const pn0 = c.pn; c.pn = Math.max(pn0 + dPn, 0); dPn = c.pn - pn0;
        let px = dPn * c.nx, py = dPn * c.ny;
        b1.vx -= b1.invM * px; b1.vy -= b1.invM * py; b1.w -= b1.invI * (c.r1x * py - c.r1y * px);
        b2.vx += b2.invM * px; b2.vy += b2.invM * py; b2.w += b2.invI * (c.r2x * py - c.r2y * px);
        dvx = b2.vx - b2.w * c.r2y - b1.vx + b1.w * c.r1y; dvy = b2.vy + b2.w * c.r2x - b1.vy - b1.w * c.r1x;
        const tx = c.ny, ty = -c.nx, vt = dvx * tx + dvy * ty;
        let dPt = c.mt * (-vt);
        const maxPt = arb.friction * c.pn, pt0 = c.pt; c.pt = Math.max(-maxPt, Math.min(pt0 + dPt, maxPt)); dPt = c.pt - pt0;
        px = dPt * tx; py = dPt * ty;
        b1.vx -= b1.invM * px; b1.vy -= b1.invM * py; b1.w -= b1.invI * (c.r1x * py - c.r1y * px);
        b2.vx += b2.invM * px; b2.vy += b2.invM * py; b2.w += b2.invI * (c.r2x * py - c.r2y * px);
      }
    }
  }
  // who touches what (for settling, landing sounds and the hit on the tower)
  for (const arb of fresh.values()) {
    let p = 0; for (const c of arb.contacts) p += c.pn;
    if (arb.b2.kind === KIN) { arb.b1.touchKin++; arb.b1.hitImpulse = Math.max(arb.b1.hitImpulse, p); arb.kinHit = p; }
    else if (arb.b2.kind === STATIC) arb.b1.touchStatic++;
    else { arb.b1.touchFree = (arb.b1.touchFree || 0) + 1; arb.b2.touchFree = (arb.b2.touchFree || 0) + 1; }
  }
  // positions
  for (const b of bodies) {
    if (b.kind !== FREE) continue;
    // (a safety net: nothing on a building site flies faster than a falling storey, or spins like a propeller)
    const sp = Math.hypot(b.vx, b.vy); if (sp > W.maxSpeed) { b.vx *= W.maxSpeed / sp; b.vy *= W.maxSpeed / sp; }
    if (b.w > W.maxSpin) b.w = W.maxSpin; else if (b.w < -W.maxSpin) b.w = -W.maxSpin;
    b.x += dt * b.vx; b.y += dt * b.vy; setAngle(b, b.a + dt * b.w); b.age++;
  }
  return fresh;
}

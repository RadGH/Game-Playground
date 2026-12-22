// Ages (Railbloom) — the geometry builder. A Kit collects flat-shaded faces straight into one buffer PER MATERIAL, so a
// finished model is a Group of a handful of meshes (one per material) — already what the game instances. UVs are in
// world units (material.userData.su / sv, ages-paint.js), so windows line up across every block of a building and one
// material fits every size. Faces are never built underneath things (no bottoms on boxes that stand on something),
// and anything that caps or frames another piece stands proud of it (lessons rule 83: no two faces in one plane).
import * as THREE from 'three';
import { FLOOR } from '../iso.js';

/** Height of a lot's ground (the thin yard / paving slab every model stands on). Storeys start here. */
export const G0 = 0.012;

export class Kit {
  constructor({ flip = false } = {}) {
    this.parts = new Map();   // material → { pos, nor, uv, idx }
    this.flip = flip;         // mirror x (variety): winding is reversed so faces still point out
    this.tf = { c: 1, s: 0, x: 0, z: 0 };
    this.stack = [];
  }
  /** Move + turn everything added until pop() (nested). */
  push(x = 0, z = 0, ry = 0) {
    this.stack.push(this.tf);
    const p = this.tf, c = Math.cos(ry), s = Math.sin(ry);
    // world = parent(local): rotate by parent, then translate
    this.tf = { c: p.c * c - p.s * s, s: p.s * c + p.c * s, x: p.x + p.c * x + p.s * z, z: p.z - p.s * x + p.c * z };
    return this;
  }
  pop() { this.tf = this.stack.pop(); return this; }
  _pt([x, y, z]) { const t = this.tf; const wx = t.x + t.c * x + t.s * z, wz = t.z - t.s * x + t.c * z; return [this.flip ? -wx : wx, y, wz]; }
  _dir([x, y, z]) { const t = this.tf; const wx = t.c * x + t.s * z, wz = -t.s * x + t.c * z; return [this.flip ? -wx : wx, y, wz]; }

  /** One convex face (local points, per-point uv). hint: any vector pointing out of the solid — the winding follows it. */
  face(mat, pts, uvs, hint) {
    let P = pts.map(p => this._pt(p)); let U = uvs;
    const n = newell(P), h = this._dir(hint);
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) { P = P.slice().reverse(); U = U.slice().reverse(); n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    const len = Math.hypot(...n); if (len < 1e-12) return;
    const nn = n.map(v => v / len);
    let b = this.parts.get(mat); if (!b) this.parts.set(mat, b = { pos: [], nor: [], uv: [], idx: [] });
    const base = b.pos.length / 3;
    P.forEach((p, i) => { b.pos.push(p[0], p[1], p[2]); b.nor.push(nn[0], nn[1], nn[2]); b.uv.push(U[i][0], U[i][1]); });
    for (let i = 1; i < P.length - 1; i++) b.idx.push(base, base + i, base + i + 1);
  }

  /** Side-face UV for a point at horizontal position `along` (units) and height y. */
  _suv(mat, along, y, v0, fitU, fitV) {
    const u = mat.userData;
    if (u.fit) return [fitU, fitV];
    return [along / (u.su || 1), (y - v0) / (u.sv || 1)];
  }
  _tuv(mat, x, z, fx, fz) { const u = mat.userData; if (u.fit) return [fx, fz]; if (u.fitV) return [x / (u.su || 1), fz]; return [x / (u.su || 1), -z / (u.sv || 1)]; }

  /**
   * A box, bottom at y. o: { side (mat), top (mat | false), bottom (mat), skip: '+x-z…' faces to leave out, v0 (window
   * line origin, default G0), ry (turn about its own centre) }.
   */
  box(w, h, d, x, y, z, o) {
    if (o.ry) { this.push(x, z, o.ry); this.box(w, h, d, 0, y, 0, { ...o, ry: 0 }); return this.pop(); }
    const side = o.side, top = o.top === undefined ? side : o.top, v0 = o.v0 ?? G0, skip = o.skip || '';
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const sf = (pts, along, hint) => this.face(side, pts, [
      this._suv(side, along[0], y, v0, 0, 0), this._suv(side, along[1], y, v0, 1, 0), this._suv(side, along[1], y1, v0, 1, 1), this._suv(side, along[0], y1, v0, 0, 1)], hint);
    if (side) {
      if (!skip.includes('+z')) sf([[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], [x0, x1], [0, 0, 1]);
      if (!skip.includes('-z')) sf([[x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]], [-x1, -x0], [0, 0, -1]);
      if (!skip.includes('+x')) sf([[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], [-z1, -z0], [1, 0, 0]);
      if (!skip.includes('-x')) sf([[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], [z0, z1], [-1, 0, 0]);
    }
    if (top) this.face(top, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
      [this._tuv(top, x0, z1, 0, 0), this._tuv(top, x1, z1, 1, 0), this._tuv(top, x1, z0, 1, 1), this._tuv(top, x0, z0, 0, 1)], [0, 1, 0]);
    if (o.bottom) this.face(o.bottom, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, -1, 0]);
    return y1;
  }

  /**
   * An n-sided prism / frustum / elliptic tower, bottom at y. rb, rt radii (sx, sz stretch it), seg sides, a0 start angle.
   * o: { side, top (mat | false), sx, sz, a0, v0, arc ([from, to] radians: an open part-ring, no top) }.
   */
  frustum(rb, rt, h, seg, x, y, z, o) {
    const side = o.side, top = o.top === undefined ? side : o.top, sx = o.sx ?? 1, sz = o.sz ?? 1, v0 = o.v0 ?? G0;
    const [A0, A1] = o.arc || [o.a0 || 0, (o.a0 || 0) + Math.PI * 2];
    const ring = (r, yy) => Array.from({ length: seg + 1 }, (_, i) => { const a = A0 + (A1 - A0) * i / seg; return [x + Math.cos(a) * r * sx, yy, z + Math.sin(a) * r * sz]; });
    const B = ring(rb, y), T = ring(rt, y + h);
    let along = 0;
    for (let i = 0; i < seg; i++) {
      const L = Math.hypot(B[i + 1][0] - B[i][0], B[i + 1][2] - B[i][2]);
      const mid = [(B[i][0] + B[i + 1][0]) / 2 - x, 0, (B[i][2] + B[i + 1][2]) / 2 - z];
      if (side) this.face(side, [B[i], B[i + 1], T[i + 1], T[i]], [
        this._suv(side, along, y, v0, i / seg, 0), this._suv(side, along + L, y, v0, (i + 1) / seg, 0),
        this._suv(side, along + L, y + h, v0, (i + 1) / seg, 1), this._suv(side, along, y + h, v0, i / seg, 1)], mid);
      along += L;
    }
    if (top && rt > 1e-4 && !o.arc) {
      const P = T.slice(0, seg);
      const rr = rt * Math.max(sx, sz);
      this.face(top, P, P.map(p => this._tuv(top, p[0], p[2], (p[0] - x) / (2 * rr) + 0.5, (p[2] - z) / (2 * rr) + 0.5)), [0, 1, 0]);
    }
    return y + h;
  }

  /** A gable roof over a w × d block whose walls end at y: ridge along x (ridgeX) or z, h tall, eaves overhang oh.
   *  Slopes in `roof`, the two gable triangles in `end` (the wall's own material, no windows). */
  gable(w, d, h, x, y, z, { roof, end, ridgeX = true, oh = 0.03, endSkip = '' }) {
    if (!ridgeX) { this.push(x, z, Math.PI / 2); this.gable(d, w, h, 0, y, 0, { roof, end, ridgeX: true, oh, endSkip }); return this.pop(); }
    const L = w / 2 + oh, S = d / 2 + oh, top = y + h, su = roof.userData.su, sv = roof.userData.sv, slope = Math.hypot(S, h);
    for (const s of [1, -1]) {
      const pts = [[-L, y, s * S], [L, y, s * S], [L, top, 0], [-L, top, 0]].map(p => [p[0] + x, p[1], p[2] + z]);
      this.face(roof, pts, [[-L / su, 0], [L / su, 0], [L / su, slope / sv], [-L / su, slope / sv]], [0, S, s * h]);
    }
    if (end) {
      const eh = h * oh / S, hw = d / 2;   // the wall-plane triangle under the overhanging slopes
      for (const s of [1, -1]) {
        if (endSkip.includes(s > 0 ? '+' : '-')) continue;
        const ex = x + s * w / 2;
        const pts = [[ex, y, z - hw], [ex, y, z + hw], [ex, y + eh, z + hw], [ex, top, z], [ex, y + eh, z - hw]];
        this.face(end, pts, pts.map(p => this._suv(end, p[2], p[1], G0, 0, 0)), [s, 0, 0]);
      }
    }
    return top;
  }

  /** A hip roof (four slopes, ridge along the long side, a pyramid when square), eaves at y. */
  hip(w, d, h, x, y, z, { roof, oh = 0.03 }) {
    const W = w / 2 + oh, D = d / 2 + oh, top = y + h, su = roof.userData.su;
    const r = Math.abs(W - D);
    const P = (px, py, pz) => [x + px, py, z + pz], uv = (a, b) => [a / su, b / su];
    if (W >= D) {
      for (const s of [1, -1]) this.face(roof, r > 1e-4 ? [P(-W, y, s * D), P(W, y, s * D), P(r, top, 0), P(-r, top, 0)] : [P(-W, y, s * D), P(W, y, s * D), P(0, top, 0)],
        r > 1e-4 ? [uv(-W, 0), uv(W, 0), uv(r, D), uv(-r, D)] : [uv(-W, 0), uv(W, 0), uv(0, D)], [0, D, s * h]);
      for (const s of [1, -1]) this.face(roof, [P(s * W, y, D), P(s * W, y, -D), P(s * r, top, 0)], [uv(D, 0), uv(-D, 0), uv(0, D)], [s * h, D, 0]);
    } else {
      for (const s of [1, -1]) this.face(roof, [P(s * W, y, -D), P(s * W, y, D), P(s * W - s * W, top, r), P(0, top, -r)], [uv(-D, 0), uv(D, 0), uv(r, W), uv(-r, W)], [s * h, W, 0]);
      for (const s of [1, -1]) this.face(roof, [P(-W, y, s * D), P(W, y, s * D), P(0, top, s * r)], [uv(-W, 0), uv(W, 0), uv(0, W)], [0, W, s * h]);
    }
    return top;
  }

  /** A block whose top slopes (mono-pitch): low edge h0 at −z, high edge h1 at +z (alongX: low at −x). Walls `side`,
   *  sloped top `roof`. */
  wedge(w, d, h0, h1, x, y, z, { side, roof, alongX = false, v0 = G0 }) {
    if (alongX) { this.push(x, z, Math.PI / 2); this.wedge(d, w, h0, h1, 0, y, 0, { side, roof, v0 }); return this.pop(); }
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, ya = y + h0, yb = y + h1;
    if (side) {
      this.face(side, [[x0, y, z1], [x1, y, z1], [x1, yb, z1], [x0, yb, z1]], [this._suv(side, x0, y, v0), this._suv(side, x1, y, v0), this._suv(side, x1, yb, v0), this._suv(side, x0, yb, v0)], [0, 0, 1]);
      this.face(side, [[x1, y, z0], [x0, y, z0], [x0, ya, z0], [x1, ya, z0]], [this._suv(side, -x1, y, v0), this._suv(side, -x0, y, v0), this._suv(side, -x0, ya, v0), this._suv(side, -x1, ya, v0)], [0, 0, -1]);
      for (const s of [1, -1]) {
        const xx = s > 0 ? x1 : x0;
        this.face(side, [[xx, y, z0], [xx, y, z1], [xx, yb, z1], [xx, ya, z0]], [this._suv(side, z0, y, v0), this._suv(side, z1, y, v0), this._suv(side, z1, yb, v0), this._suv(side, z0, ya, v0)], [s, 0, 0]);
      }
    }
    const su = roof.userData.su, sv = roof.userData.sv, f = roof.userData.fit;
    this.face(roof, [[x0, yb, z1], [x1, yb, z1], [x1, ya, z0], [x0, ya, z0]], f ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[x0 / su, 0], [x1 / su, 0], [x1 / su, Math.hypot(d, h1 - h0) / sv], [x0 / su, Math.hypot(d, h1 - h0) / sv]], [0, d, -(h1 - h0)]);
    return Math.max(ya, yb);
  }

  /** A half-cylinder (barrel) roof or hall along x: len long, radius r (squash flattens), its flat side at y.
   *  `roof` on the curve, `end` on the two half-disc ends. */
  barrel(len, r, x, y, z, { roof, end, seg = 6, squash = 1, ridgeX = true }) {
    if (!ridgeX) { this.push(x, z, Math.PI / 2); this.barrel(len, r, 0, y, 0, { roof, end, seg, squash }); return this.pop(); }
    const pt = (i, xx) => { const a = Math.PI * i / seg; return [xx, y + Math.sin(a) * r * squash, z + Math.cos(a) * r]; };
    const su = roof.userData.su, sv = roof.userData.sv; let along = 0;
    for (let i = 0; i < seg; i++) {
      const a = pt(i, x - len / 2), b = pt(i + 1, x - len / 2), c = pt(i + 1, x + len / 2), d = pt(i, x + len / 2);
      const L = Math.hypot(b[1] - a[1], b[2] - a[2]);
      const m = (Math.PI * (i + 0.5)) / seg;
      this.face(roof, [a, d, c, b], [[(x - len / 2) / su, along / sv], [(x + len / 2) / su, along / sv], [(x + len / 2) / su, (along + L) / sv], [(x - len / 2) / su, (along + L) / sv]], [0, Math.sin(m), Math.cos(m)]);
      along += L;
    }
    if (end) for (const s of [1, -1]) {
      const P = Array.from({ length: seg + 1 }, (_, i) => pt(i, x + s * len / 2));
      this.face(end, P, P.map(p => this._suv(end, p[2], p[1], G0)), [s, 0, 0]);
    }
    return y + r * squash;
  }

  /** A low-poly dome (rings × seg), base at y. */
  dome(r, x, y, z, { mat, seg = 8, rings = 3, squash = 1, a0 = 0 }) {
    const P = (i, j) => { const lat = (Math.PI / 2) * j / rings, a = a0 + Math.PI * 2 * i / seg; return [x + Math.cos(a) * Math.cos(lat) * r, y + Math.sin(lat) * r * squash, z + Math.sin(a) * Math.cos(lat) * r]; };
    const su = mat.userData.su, sv = mat.userData.sv;
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      const mid = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y, (a[2] + c[2]) / 2 - z];
      const uv = p => mat.userData.fit ? [(p[0] - x) / (2 * r) + 0.5, (p[2] - z) / (2 * r) + 0.5] : [Math.atan2(p[2] - z, p[0] - x) * r / su, (p[1] - y) / sv];
      if (j === rings - 1) this.face(mat, [a, b, c], [uv(a), uv(b), uv(c)], mid); else this.face(mat, [a, b, c, d], [uv(a), uv(b), uv(c), uv(d)], mid);
    }
    return y + r * squash;
  }

  /** A low-poly blob (a squashed octahedron-ish 8 + 8 faces): tree canopies, shrubs, hedges. Centre at (x, y, z). */
  blob(r, x, y, z, { mat, squash = 0.8, seg = 6 }) {
    const top = [x, y + r * squash, z], bot = [x, y - r * squash * 0.6, z];
    const ring = Array.from({ length: seg }, (_, i) => { const a = Math.PI * 2 * i / seg + 0.3; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
    const su = mat.userData.su;
    const uv = p => [(p[0] + p[1] * 0.5) / su, (p[2] + p[1] * 0.3) / su];
    for (let i = 0; i < seg; i++) {
      const a = ring[i], b = ring[(i + 1) % seg];
      const mx = (a[0] + b[0]) / 2 - x, mz = (a[2] + b[2]) / 2 - z;
      this.face(mat, [a, b, top].reverse(), [uv(a), uv(b), uv(top)].reverse(), [mx, r * 0.6, mz]);
      this.face(mat, [b, a, bot], [uv(b), uv(a), uv(bot)], [mx, -r * 0.4, mz]);
    }
    return y + r * squash;
  }

  /** A round rod from a to b (pipes, struts, cables, the tether), seg sides, no end caps. */
  rod(a, b, r, mat, seg = 4) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); const n = d.map(v => v / L);
    const up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(n, up)), v = cross(n, u);
    const at = (p, i) => { const t = Math.PI * 2 * i / seg + Math.PI / 4; return [p[0] + (u[0] * Math.cos(t) + v[0] * Math.sin(t)) * r, p[1] + (u[1] * Math.cos(t) + v[1] * Math.sin(t)) * r, p[2] + (u[2] * Math.cos(t) + v[2] * Math.sin(t)) * r]; };
    const su = mat.userData.su, sv = mat.userData.sv;
    for (let i = 0; i < seg; i++) {
      const t = Math.PI * 2 * (i + 0.5) / seg + Math.PI / 4;
      const hint = [u[0] * Math.cos(t) + v[0] * Math.sin(t), u[1] * Math.cos(t) + v[1] * Math.sin(t), u[2] * Math.cos(t) + v[2] * Math.sin(t)];
      this.face(mat, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], [[i * 0.1 / su, 0], [(i + 1) * 0.1 / su, 0], [(i + 1) * 0.1 / su, L / sv], [i * 0.1 / su, L / sv]], hint);
    }
  }

  /** The finished model: one mesh per material. */
  toGroup(name) {
    const g = new THREE.Group(); if (name) g.name = name;
    let tris = 0;
    for (const [mat, b] of this.parts) {
      if (!b.idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx); geo.computeBoundingBox(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
      tris += b.idx.length / 3;
    }
    g.userData.tris = tris;
    return g;
  }
}

function newell(P) {
  const n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

export { FLOOR };

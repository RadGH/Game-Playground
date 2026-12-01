// Fauna Kit — the mesh builder (pure: plain arrays, no three.js), so a test in node can build every animal and check it.
// A body is made of smooth lofted tubes (a path + an oval cross-section that changes along it), ovals and thin blades
// (feathers, fins, wings, ears). Every point carries, besides where it is:
//   paint  [a, b, c, fixed]  how much of the animal's three colour slots (back, belly, accent) and of its fixed colour
//   col    [r, g, b]         the fixed colour (beak, eye, claws) — the same on every copy
//   anim   [part, s, side, k] what moves it on the graphics card (see PART), s = 0..1 along a wing / tail / body, side ±1
//   pivot  [x, y, z]         the joint it turns about
//   fold   [x, y, z]         where it sits with the wings folded (birds), = itself for everything else
//   glow   0..1              how much it glows (in the accent colour)
//   shade  ~0.6..1.15        painted light and shadow baked in (bright on top, dark underneath, darker in the creases)
// Animals face +Z, up is +Y, the left side is +X. Units are metres.
import { clamp } from './rng.js';

export const PART = Object.freeze({ body: 0, wing: 1, head: 2, tail: 3, leg: 4, ear: 5, throat: 6, claw: 7, feeler: 8, eye: 9 });

export class MeshData {
  constructor() {
    this.pos = []; this.skinI = []; this.skinW = []; this.paint = []; this.col = []; this.anim = []; this.pivot = []; this.fold = []; this.glow = []; this.uv = []; this.idx = [];
    this.ctx = { part: 0, side: 0, k: 0, pivot: [0, 0, 0], s: null, fold: null, paint: null, glow: 0, col: [0, 0, 0] };
    this.count = 0;
  }
  /** Set what the next points are (part, side, k, pivot, s(p), fold(p), paint(info) → { paint, col, glow }). */
  with(ctx, fn) { const old = this.ctx; this.ctx = { ...old, ...ctx }; fn(); this.ctx = old; return this; }
  vert(p, info = {}) {
    const c = this.ctx;
    const pt = c.paint ? c.paint({ ...info, p }) : null;
    const paint = pt?.paint || info.paint || [1, 0, 0, 0];
    this.pos.push(p[0], p[1], p[2]);
    this.paint.push(paint[0], paint[1], paint[2], paint[3]);
    const col = pt?.col || c.col; this.col.push(col[0], col[1], col[2]);
    const s = c.s ? c.s(p, info) : (info.s ?? 0);
    this.anim.push(c.part, s, c.side, c.k);
    this.pivot.push(c.pivot[0], c.pivot[1], c.pivot[2]);
    const f = c.fold ? c.fold(p, info) : p; this.fold.push(f[0], f[1], f[2]);
    this.glow.push(pt?.glow ?? c.glow ?? 0);
    this.uv.push(info.u ?? 0, info.v ?? 0);
    if (c.skin) {   // skinned bodies: up to 4 bones per point, weights summing to 1
      const sw = c.skin(p, info).filter(x => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const tot = sw.reduce((a, x) => a + x[1], 0) || 1;
      for (let i = 0; i < 4; i++) { this.skinI.push(sw[i] ? sw[i][0] : 0); this.skinW.push(sw[i] ? sw[i][1] / tot : 0); }
    }
    return this.count++;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  /** Smooth normals (from the faces, per primitive — primitives don't share points) + the baked painted shading. */
  finish({ shadeTop = 1.1, shadeBottom = 0.66, crease = 0.18, weld = false } = {}) {
    const n = new Float32Array(this.pos.length), P = this.pos, I = this.idx;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
    }
    // weld: points at exactly the same place whose normals roughly agree share one smooth normal (a loft's seam, two
    // lofts that share a ring — the birds' body and neck), so no shading line shows where the pieces meet
    if (weld) {
      const groups = new Map();
      for (let v = 0; v < this.count; v++) {
        const k = `${P[v * 3].toFixed(6)},${P[v * 3 + 1].toFixed(6)},${P[v * 3 + 2].toFixed(6)}`;
        const g = groups.get(k); if (g) g.push(v); else groups.set(k, [v]);
      }
      for (const g of groups.values()) {
        if (g.length < 2) continue;
        const a = g[0] * 3, la = Math.hypot(n[a], n[a + 1], n[a + 2]) || 1;
        const same = g.filter(v => { const b = v * 3, lb = Math.hypot(n[b], n[b + 1], n[b + 2]) || 1; return (n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2]) / (la * lb) > 0.3; });
        if (same.length < 2) continue;
        let sx = 0, sy = 0, sz = 0;
        for (const v of same) { sx += n[v * 3]; sy += n[v * 3 + 1]; sz += n[v * 3 + 2]; }
        for (const v of same) { n[v * 3] = sx; n[v * 3 + 1] = sy; n[v * 3 + 2] = sz; }
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
      if (!Number.isFinite(n[i])) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    }
    // the painted light: top bright, underside dark, and a soft dark in the lower half of the whole animal (contact shade)
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < P.length; i += 3) { y0 = Math.min(y0, P[i]); y1 = Math.max(y1, P[i]); }
    const h = Math.max(1e-6, y1 - y0);
    const shade = new Float32Array(this.count);
    for (let v = 0; v < this.count; v++) {
      const ny = n[v * 3 + 1], hy = (P[v * 3 + 1] - y0) / h;
      const top = ny * 0.5 + 0.5;
      shade[v] = clamp(shadeBottom + (shadeTop - shadeBottom) * (0.65 * top + 0.35 * hy) - crease * Math.max(0, 0.3 - hy), 0.45, 1.25);
    }
    this.normal = n; this.shade = shade;
    return this;
  }
  /** Plain typed arrays, ready for a BufferGeometry (or a test). */
  arrays() {
    if (!this.normal) this.finish();
    return {
      position: new Float32Array(this.pos), normal: this.normal, uv: new Float32Array(this.uv), paint: new Float32Array(this.paint),
      col: new Float32Array(this.col), anim: new Float32Array(this.anim), pivot: new Float32Array(this.pivot), fold: new Float32Array(this.fold),
      glow: new Float32Array(this.glow), shade: this.shade, index: this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
      skinIndex: this.skinI.length ? new Uint16Array(this.skinI) : null, skinWeight: this.skinW.length ? new Float32Array(this.skinW) : null,
      vertices: this.count, triangles: this.idx.length / 3,
    };
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, add, mul, cross, norm };

/**
 * A smooth tube along a path. path(t) → centre [x,y,z] (t 0..1); radius(t, a) → [half-width, half-height] of the oval
 * (a = angle round the tube: 0 = the +side, π/2 = up). rings × segs points; ends closed with a point.
 * The oval's "up" is the world's up turned to lie across the path (or `up` if given — e.g. sideways for a flat fish).
 */
export function loft(md, { path, radius, rings = 12, segs = 12, capStart = true, capEnd = true, up = [0, 1, 0], uScale = 1, vScale = 1, shift = null }) {
  const start = md.count;
  const frames = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, c = path(t);
    const e = 1e-3, a = path(Math.max(0, t - e)), b = path(Math.min(1, t + e));
    let tan = norm(sub(b, a)); if (!Number.isFinite(tan[0])) tan = [0, 0, 1];
    // the first ring's side comes from `up`; after that it is carried along the path (no flip when the path turns past
    // straight up, e.g. a camel's neck or a heron's S)
    let side;
    if (!frames.length) { side = cross(up, tan); if (Math.hypot(...side) < 1e-4) side = [1, 0, 0]; }
    else { const ps = frames[frames.length - 1].side, d = ps[0] * tan[0] + ps[1] * tan[1] + ps[2] * tan[2]; side = sub(ps, mul(tan, d)); if (Math.hypot(...side) < 1e-6) side = ps; }
    side = norm(side);
    const u = norm(cross(tan, side));
    frames.push({ t, c, side, u });
  }
  for (const f of frames) {
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const [rw, rh] = radius(f.t, a);
      let p = add(f.c, add(mul(f.side, Math.cos(a) * rw), mul(f.u, Math.sin(a) * rh)));
      if (shift) p = add(p, shift(f.t, a));
      md.vert(p, { t: f.t, a, u: (j / segs) * uScale, v: f.t * vScale, ca: Math.cos(a), sa: Math.sin(a) });
    }
  }
  const row = segs + 1;
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = start + i * row + j, b = a + row;
    md.quad(a, a + 1, b + 1, b);
  }
  if (capStart) {
    const f = frames[0], c = md.vert(f.c, { t: 0, a: 0, u: 0.5, v: 0, ca: 0, sa: 0, cap: true });
    for (let j = 0; j < segs; j++) md.tri(c, start + j + 1, start + j);
  }
  if (capEnd) {
    const f = frames[rings], c = md.vert(f.c, { t: 1, a: 0, u: 0.5, v: vScale, ca: 0, sa: 0, cap: true });
    const base = start + rings * row;
    for (let j = 0; j < segs; j++) md.tri(c, base + j, base + j + 1);
  }
}

/** An oval (ellipsoid) at c with half-sizes r = [x, y, z] — a loft along Z. */
export function oval(md, c, r, { rings = 10, segs = 12, squash = null } = {}) {
  loft(md, {
    rings, segs,
    path: t => [c[0], c[1], c[2] - r[2] + 2 * r[2] * t],
    radius: (t, a) => { const k = Math.sin(Math.PI * t) ** 0.85; const s = squash ? squash(t, a) : 1; return [r[0] * k * s, r[1] * k * s]; },
    capStart: true, capEnd: true,
  });
}

/**
 * A thin blade (a feather, fin, petal, ear, insect wing): from `root` along `dir`, its flat face turned to `normal`.
 * width(t) = full width at t (0 root … 1 tip); bend(t) → [across, out-of-plane] offsets; both faces drawn (top + bottom),
 * a little apart (thickness). info passed to paint: { t, w (−1..1 across), face (1 top, −1 bottom) }.
 */
export function blade(md, { root, dir, normal = [0, 1, 0], length, width, rings = 4, cols = 2, thickness = 0.004, bend = null, ridge = 0.25 }) {
  const d = norm(dir), nn = norm(sub(normal, mul(d, d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2])));
  const across = norm(cross(nn, d));
  for (const face of [1, -1]) {
    const start = md.count;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, w = width(t) / 2;
      const [bx, by] = bend ? bend(t) : [0, 0];
      for (let j = 0; j <= cols; j++) {
        const s = (j / cols) * 2 - 1;
        const lift = (1 - s * s) * w * ridge;                              // a raised middle (the shaft)
        let p = add(root, mul(d, t * length));
        p = add(p, mul(across, s * w + bx));
        p = add(p, mul(nn, by + lift + face * thickness * 0.5));
        md.vert(p, { t, w: s, face, u: (j / cols), v: t });
      }
    }
    const row = cols + 1;
    for (let i = 0; i < rings; i++) for (let j = 0; j < cols; j++) {
      const a = start + i * row + j, b = a + row;
      if (face > 0) md.quad(a, b, b + 1, a + 1); else md.quad(a, a + 1, b + 1, b);
    }
  }
}

/** A flat outline (wing membrane, ray wing) as a grid between a leading edge lead(s) and a trailing edge trail(s), s 0..1. */
export function sheet(md, { lead, trail, rings = 8, cols = 4, thickness = 0.004, normal = [0, 1, 0], camber = 0 }) {
  for (const face of [1, -1]) {
    const start = md.count;
    for (let i = 0; i <= rings; i++) {
      const s = i / rings, A = lead(s), B = trail(s);
      for (let j = 0; j <= cols; j++) {
        const c = j / cols;
        let p = [A[0] + (B[0] - A[0]) * c, A[1] + (B[1] - A[1]) * c, A[2] + (B[2] - A[2]) * c];
        p = add(p, mul(normal, face * thickness * 0.5 + camber * Math.sin(Math.PI * c)));
        md.vert(p, { t: s, s, c, face, u: c, v: s });
      }
    }
    const row = cols + 1;
    for (let i = 0; i < rings; i++) for (let j = 0; j < cols; j++) {
      const a = start + i * row + j, b = a + row;
      if (face > 0) md.quad(a, a + 1, b + 1, b); else md.quad(a, b, b + 1, a + 1);
    }
  }
}

/** Quadratic / cubic Bezier helpers for curved paths. */
export function bez(p0, p1, p2, p3) {
  return t => {
    const u = 1 - t;
    if (!p3) return [0, 1, 2].map(i => u * u * p0[i] + 2 * u * t * p1[i] + t * t * p2[i]);
    return [0, 1, 2].map(i => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]);
  };
}

/** Blend helpers for paint: smooth step and a weights builder (a/b/c/fixed sum to 1). */
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function mix3(wb, wc = 0, wf = 0) {
  const f = clamp(wf, 0, 1), c = clamp(wc, 0, 1) * (1 - f), b = clamp(wb, 0, 1) * (1 - f - c);
  return [Math.max(0, 1 - f - c - b), b, c, f];
}

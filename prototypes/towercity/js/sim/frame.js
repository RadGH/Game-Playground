// Tower City — the tower as a structure. Every fused piece is a rigid block with three ways to move (sideways, up and
// down, turning); every joint between two blocks (or a block and the ground) is a line of mortar modelled as springs
// at its two Gauss points, stiff along the joint's normal and across it. That is the stiffness method of a 2D frame:
// K u = F, solved here with a Cholesky factorisation in "envelope" storage (blocks are numbered bottom to top, so each
// row only reaches a few rows back). The factorisation is kept: wind, gravity and ground settling are separate load
// cases, and the tower's state at any moment is a sum of them (it is linear), so a gust costs almost nothing.
//
// From the solution come: how far each block has moved (the sway that is drawn and collided with), and each joint's
// force at both Gauss points — from which the stress overlay and the breaking rule read tension, compression and shear
// against the joint's strength. Only exact arithmetic (+ - * / sqrt): the same bits on every device.

const GAUSS = 0.28867513459481287;                 // 1 / (2 sqrt 3): the two Gauss points sit at mid +- L * GAUSS
const HALF_SQRT3 = 0.8660254037844386;

/** nodes: [{ id, x, y, m, ... }] (rest centre of mass, mass in t); bonds: [{ a: node index or -1 (ground), b: node index,
 *  p1: [x, y], p2: [x, y], n: [nx, ny] (unit, from a to b), kn, ks (per metre of joint) }].
 *  Returns a frame: { ok, n (dofs), solve(F) -> u, gauss: per bond { pts, len } } or { ok: false, why }. */
export function buildFrame(nodes, bonds) {
  const N = nodes.length, dofs = 3 * N;
  // numbering: bottom to top (then left to right, then by id) keeps the envelope narrow
  const order = nodes.map((_, i) => i).sort((i, j) => nodes[i].y - nodes[j].y || nodes[i].x - nodes[j].x || nodes[i].id - nodes[j].id);
  const pos = new Int32Array(N); order.forEach((i, k) => { pos[i] = k; });
  // per bond: its two Gauss points and the 2x3 maps from each block's motion to the point's motion
  const gauss = bonds.map(b => {
    const tx = b.p2[0] - b.p1[0], ty = b.p2[1] - b.p1[1], len = Math.sqrt(tx * tx + ty * ty), mx = (b.p1[0] + b.p2[0]) / 2, my = (b.p1[1] + b.p2[1]) / 2;
    const ux = len > 0 ? tx / len : -b.n[1], uy = len > 0 ? ty / len : b.n[0];
    return { len, t: [ux, uy], pts: [[mx - ux * len * GAUSS, my - uy * len * GAUSS], [mx + ux * len * GAUSS, my + uy * len * GAUSS]] };
  });
  // envelope: the first column each row reaches
  const first = new Int32Array(dofs); for (let r = 0; r < dofs; r++) first[r] = r;
  const touch = (i, j) => { if (i < 0 || j < 0) return; const a = Math.min(pos[i], pos[j]) * 3, bb = Math.max(pos[i], pos[j]) * 3; for (let k = 0; k < 3; k++) if (first[bb + k] > a) first[bb + k] = a; };
  for (const b of bonds) touch(b.a, b.b);
  for (let i = 0; i < N; i++) touch(i, i);
  const start = new Int32Array(dofs + 1); for (let r = 0; r < dofs; r++) start[r + 1] = start[r] + (r - first[r] + 1);
  const L = new Float64Array(start[dofs]);
  const at = (r, c) => start[r] + (c - first[r]);                   // (c <= r, c >= first[r])
  const add = (r, c, v) => { if (c > r) { const t = r; r = c; c = t; } L[at(r, c)] += v; };
  // assemble K
  const G = (node, px, py) => [[1, 0, -(py - node.y)], [0, 1, px - node.x]];
  for (let bi = 0; bi < bonds.length; bi++) {
    const b = bonds[bi], g = gauss[bi], n = b.n, t = [n[1], -n[0]], w = g.len / 2;
    const kn = b.kn * w, ks = b.ks * w;
    const D = [[kn * n[0] * n[0] + ks * t[0] * t[0], kn * n[0] * n[1] + ks * t[0] * t[1]], [kn * n[1] * n[0] + ks * t[1] * t[0], kn * n[1] * n[1] + ks * t[1] * t[1]]];
    for (const [px, py] of g.pts) {
      const ends = []; if (b.a >= 0) ends.push([b.a, -1, G(nodes[b.a], px, py)]); ends.push([b.b, 1, G(nodes[b.b], px, py)]);
      for (const [i, si, Gi] of ends) for (const [j, sj, Gj] of ends) {
        if (pos[j] > pos[i]) continue;                                // lower triangle: row block i, column block j
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
          if (i === j && c > r) continue;
          // (Gi^T D Gj)[r][c]
          const v = Gi[0][r] * (D[0][0] * Gj[0][c] + D[0][1] * Gj[1][c]) + Gi[1][r] * (D[1][0] * Gj[0][c] + D[1][1] * Gj[1][c]);
          add(pos[i] * 3 + r, pos[j] * 3 + c, si * sj * v);
        }
      }
    }
  }
  // Cholesky in place (envelope)
  for (let r = 0; r < dofs; r++) {
    const fr = first[r];
    for (let c = fr; c <= r; c++) {
      const fc = first[c], k0 = Math.max(fr, fc);
      let s = L[at(r, c)];
      for (let k = k0; k < c; k++) s -= L[at(r, k)] * L[at(c, k)];
      if (c === r) {
        if (!(s > 1e-9)) return { ok: false, why: 'loose', row: r, node: nodes[order[Math.floor(r / 3)]].id };
        L[at(r, r)] = Math.sqrt(s);
      } else L[at(r, c)] = s / L[at(c, c)];
    }
  }
  /** F: Float64Array(dofs) in NODE order ([fx, fy, moment] per node) -> u in node order. */
  function solve(F) {
    const y = new Float64Array(dofs);
    for (let k = 0; k < N; k++) for (let d = 0; d < 3; d++) y[pos[k] * 3 + d] = F[k * 3 + d];
    for (let r = 0; r < dofs; r++) { let s = y[r]; for (let k = first[r]; k < r; k++) s -= L[at(r, k)] * y[k]; y[r] = s / L[at(r, r)]; }
    for (let r = dofs - 1; r >= 0; r--) { y[r] /= L[at(r, r)]; const yr = y[r]; for (let k = first[r]; k < r; k++) y[k] -= L[at(r, k)] * yr; }
    const u = new Float64Array(dofs);
    for (let k = 0; k < N; k++) for (let d = 0; d < 3; d++) u[k * 3 + d] = y[pos[k] * 3 + d];
    return u;
  }
  return { ok: true, n: dofs, solve, gauss, size: start[dofs] };
}

/** The forces in one joint for a displacement field u: normal force at each Gauss point (+ tension), and the total
 *  shear. -> { n1, n2, shear } */
export function bondForces(frame, nodes, bonds, bi, u) {
  const b = bonds[bi], g = frame.gauss[bi], n = b.n, t = [n[1], -n[0]], w = g.len / 2, out = { n1: 0, n2: 0, shear: 0 };
  for (let k = 0; k < 2; k++) {
    const [px, py] = g.pts[k];
    let dx = 0, dy = 0;
    if (b.b >= 0) { const B = nodes[b.b], o = b.b * 3; dx += u[o] - u[o + 2] * (py - B.y); dy += u[o + 1] + u[o + 2] * (px - B.x); }
    if (b.a >= 0) { const A = nodes[b.a], o = b.a * 3; dx -= u[o] - u[o + 2] * (py - A.y); dy -= u[o + 1] + u[o + 2] * (px - A.x); }
    const nn = b.kn * w * (n[0] * dx + n[1] * dy), ss = b.ks * w * (t[0] * dx + t[1] * dy);
    if (k === 0) out.n1 = nn; else out.n2 = nn;
    out.shear += ss;
  }
  return out;
}

/** Stress along a joint from its Gauss forces (per metre): the most tension, the most compression (as a positive
 *  number), and the mean shear. */
export function bondStress(f, len) {
  const L = Math.max(0.1, len), s1 = f.n1 / (L / 2), s2 = f.n2 / (L / 2), m = (s1 + s2) / 2, k = (s2 - s1) * HALF_SQRT3;
  const hi = Math.max(m + k, m - k), lo = Math.min(m + k, m - k);
  return { tension: Math.max(0, hi), compression: Math.max(0, -lo), shear: Math.abs(f.shear) / L };
}

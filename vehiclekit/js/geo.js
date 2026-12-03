// Vehicle Kit — a tiny pure mesh builder (no three.js). Every primitive writes triangles with position, normal, atlas uv
// (box-projected into ONE cell of js/atlas.js), a colour role and a tint, and records itself in a part list (name, kind,
// size) so the review page and the tests can read what a vehicle is made of.
//
//   const g = createGeo();
//   g.part('hood');                                   names the next primitives
//   g.box({ size: [w, h, d], at, rot, cell, cells: { top, bottom, side, front, back }, role, tint })
//   g.prism({ profile: [[a, b]…] convex, plane: 'zy' | 'xy' | 'xz', depth, bevel, at, rot, cell, capCell, role, tint })
//   g.cyl({ r, r2, len, axis: 'x' | 'y' | 'z', segs, at, rot, cell, capCell, caps, role, tint, smooth })
//   g.tube(p0, p1, r, { segs, cell, role, tint })     a round bar between two points
//   g.disc({ r, axis, at, rot, cell, both, segs })    a flat round face (lamps, rims, spoked wheels)
//   g.quad([p0, p1, p2, p3], { cell, both, role })    a flat face (windows, number plates)
//   g.torus({ R, r, axis, at, segs, tube, cell })     steering wheels, bicycle tyres
//   g.out() → { position, normal, uv, color, role, parts, tris }  (Float32Arrays; role: 0 fixed, 1 paint, 2 trim paint)
// Coordinates: metres, y up, +z = the vehicle's front, +x = its left side. Faces are turned outward automatically for
// solid primitives (each is convex), so a builder never has to think about winding.
import { CELLS, cellUV } from './atlas.js';

const ROLE = { paint: 1, trim: 2 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Rotation (three.js 'XYZ' order: R = Rx · Ry · Rz) as a function on vectors. */
export function rotator(rot) {
  if (!rot || (!rot[0] && !rot[1] && !rot[2])) return v => v;
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rot[0]), Math.sin(rot[0]), Math.cos(rot[1]), Math.sin(rot[1]), Math.cos(rot[2] || 0), Math.sin(rot[2] || 0)];
  return v => {
    let [x, y, z] = v;
    [x, y] = [x * cz - y * sz, x * sz + y * cz];          // Rz
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];         // Ry
    [y, z] = [y * cx - z * sx, y * sx + z * cx];          // Rx
    return [x, y, z];
  };
}

export function createGeo() {
  const P = [], N = [], U = [], C = [], R = [], parts = [];
  let name = 'part', cur = null;
  const cellId = c => (typeof c === 'number' ? c : CELLS[c] ?? CELLS.paint);
  function begin(kind, size, o) { cur = { name, kind, size: size.map(v => Math.round(v * 1000) / 1000), cell: o.cell, tris: 0 }; parts.push(cur); }
  function vert(p, n, uv, o) {
    P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); U.push(uv[0], uv[1]);
    const t = o.tint || [1, 1, 1]; C.push(t[0], t[1], t[2]); R.push(ROLE[o.role] || 0);
  }
  /** one triangle in world space; n0..n2 per-vertex normals (or null = the face normal); uv in atlas space */
  function tri(a, b, c, uva, uvb, uvc, o, na = null, nb = null, nc = null) {
    const fn = norm(cross(sub(b, a), sub(c, a)));
    vert(a, na || fn, uva, o); vert(b, nb || fn, uvb, o); vert(c, nc || fn, uvc, o);
    cur.tris++;
  }
  /** a convex polygon (world points) fanned from its first point; turned to face away from `centre` when given */
  function poly(pts, uvs, o, centre = null, normals = null) {
    if (centre) {
      const fn = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      const mid = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0]);
      if (dot(fn, sub(mid, centre)) < 0) { pts = pts.slice().reverse(); uvs = uvs.slice().reverse(); if (normals) normals = normals.slice().reverse(); }
    }
    for (let i = 1; i < pts.length - 1; i++) tri(pts[0], pts[i], pts[i + 1], uvs[0], uvs[i], uvs[i + 1], o, normals?.[0], normals?.[i], normals?.[i + 1]);
  }
  const place = (o) => { const r = rotator(o.rot), at = o.at || [0, 0, 0]; return p => { const q = r(p); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; }; };
  const turn = (o) => rotator(o.rot);

  /** an axis-aligned box (before `rot`), centre at `at`; each face box-projected into its cell */
  function box(o) {
    const [w, h, d] = o.size; begin('box', o.size, o);
    const T = place(o), hx = w / 2, hy = h / 2, hz = d / 2, centre = T([0, 0, 0]);
    const cs = o.cells || {}, base = o.cell ?? 'paint';
    const faces = [
      ['top', [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]], p => [(p[0] + hx) / w, (p[2] + hz) / d]],
      ['bottom', [[-hx, -hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz]], p => [(p[0] + hx) / w, (p[2] + hz) / d]],
      ['front', [[-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz]], p => [(hx - p[0]) / w, (p[1] + hy) / h]],
      ['back', [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz]], p => [(p[0] + hx) / w, (p[1] + hy) / h]],
      ['left', [[hx, -hy, -hz], [hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz]], p => [(p[2] + hz) / d, (p[1] + hy) / h]],
      ['right', [[-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, hz]], p => [(hz - p[2]) / d, (p[1] + hy) / h]],
    ];
    for (const [f, pts, uvf] of faces) {
      if (o.skip?.includes(f)) continue;
      const cell = cellId(cs[f] ?? (f === 'left' || f === 'right' ? cs.side : null) ?? base);
      poly(pts.map(T), pts.map(p => cellUV(cell, ...uvf(p))), o, centre);
    }
  }

  /**
   * A convex profile extruded through `depth`, optionally with bevelled edges (the caps shrink by `bevel` and a slanted
   * ring joins them): rounded-looking car bodies, cabs, hoods and fenders from a side (zy) or front (xy) outline.
   * plane 'zy': profile [z, y], extruded along x · 'xy': [x, y] along z · 'xz': [x, z] along y.
   */
  function prism(o) {
    const prof = o.profile, depth = o.depth, b = Math.min(o.bevel || 0, depth / 2 - 1e-3);
    const ax = { zy: [2, 1, 0], xy: [0, 1, 2], xz: [0, 2, 1] }[o.plane || 'zy'];
    const mk = (a, c, e) => { const p = [0, 0, 0]; p[ax[0]] = a; p[ax[1]] = c; p[ax[2]] = e; return p; };
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const [a, c] of prof) { minA = Math.min(minA, a); maxA = Math.max(maxA, a); minB = Math.min(minB, c); maxB = Math.max(maxB, c); }
    const ca = (minA + maxA) / 2, cb = (minB + maxB) / 2, sa = maxA - minA, sb = maxB - minB;
    begin('prism', [sa, sb, depth], o);
    const T = place(o), centre = T(mk(ca, cb, 0));
    // the inset outline for the caps: each point pulled toward the centre by `b` metres (a good approximation on convex shapes)
    const inset = prof.map(([a, c]) => { const da = a - ca, dc = c - cb, l = Math.hypot(da / sa, dc / sb) || 1; const k = b / Math.max(1e-6, Math.hypot(da, dc)); return [a - da * Math.min(k, 0.5), c - dc * Math.min(k, 0.5)]; });
    const capCell = cellId(o.capCell ?? o.cell ?? 'paint'), sideCell = cellId(o.cell ?? 'paint');
    const cap = (pts, e) => poly(pts.map(([a, c]) => T(mk(a, c, e))), pts.map(([a, c]) => cellUV(capCell, (a - minA) / sa, (c - minB) / sb)), o, centre);
    const h = depth / 2;
    cap(b ? inset : prof, h); cap(b ? inset : prof, -h);
    // the ring: perimeter u, depth v
    const per = []; let L = 0;
    for (let i = 0; i < prof.length; i++) { per.push(L); const n = prof[(i + 1) % prof.length]; L += Math.hypot(n[0] - prof[i][0], n[1] - prof[i][1]); }
    const sideCells = o.sideCells || null;   // optional cell per ring edge (e.g. glass on the windscreen edge)
    for (let i = 0; i < prof.length; i++) {
      const j = (i + 1) % prof.length, u0 = per[i] / L, u1 = j ? per[j] / L : 1;
      const cell = sideCells?.[i] != null ? cellId(sideCells[i]) : sideCell;
      const uvA = (u, v) => sideCells?.[i] != null ? cellUV(cell, v, u === u0 ? 0 : 1) : cellUV(cell, u, v);
      if (!b) {
        poly([T(mk(...prof[i], -h)), T(mk(...prof[j], -h)), T(mk(...prof[j], h)), T(mk(...prof[i], h))], [uvA(u0, 0), uvA(u1, 0), uvA(u1, 1), uvA(u0, 1)], o, centre);
      } else {
        const e = h - b;
        poly([T(mk(...prof[i], -e)), T(mk(...prof[j], -e)), T(mk(...prof[j], e)), T(mk(...prof[i], e))], [uvA(u0, b / depth), uvA(u1, b / depth), uvA(u1, 1 - b / depth), uvA(u0, 1 - b / depth)], o, centre);
        for (const s of [1, -1]) poly([T(mk(...prof[i], s * e)), T(mk(...prof[j], s * e)), T(mk(...inset[j], s * h)), T(mk(...inset[i], s * h))],
          [uvA(u0, s > 0 ? 1 - b / depth : b / depth), uvA(u1, s > 0 ? 1 - b / depth : b / depth), uvA(u1, s > 0 ? 1 : 0), uvA(u0, s > 0 ? 1 : 0)], o, centre);
      }
    }
  }

  const AX = { x: (u, v, w) => [w, u, v], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] };
  /** a cylinder (or a cone with r2) along an axis, centred at `at`; side wraps `cell` once round, caps use `capCell` */
  function cyl(o) {
    const r = o.r, r2 = o.r2 ?? r, len = o.len, segs = o.segs || 12, f = AX[o.axis || 'y'];
    begin('cyl', [r * 2, len, r2 * 2], o);
    const T = place(o), Rn = turn(o), centre = T([0, 0, 0]), h = len / 2, cell = cellId(o.cell ?? 'paint'), capCell = cellId(o.capCell ?? o.cell ?? 'paint');
    const ring = (rad, w) => Array.from({ length: segs }, (_, i) => { const a = (i / segs) * Math.PI * 2 + (o.phase || 0); return f(Math.cos(a) * rad, Math.sin(a) * rad, w); });
    const lo = ring(r, -h), hi = ring(r2, h);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs, u0 = i / segs, u1 = (i + 1) / segs;
      const pts = [lo[i], lo[j], hi[j], hi[i]].map(T);
      const nrm = o.smooth === false ? null : [lo[i], lo[j], hi[j], hi[i]].map(p => { const q = f(0, 0, 0); const radial = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const ax = f(0, 0, 1); const along = dot(radial, ax); return norm(Rn([radial[0] - ax[0] * along, radial[1] - ax[1] * along, radial[2] - ax[2] * along])); });
      poly(pts, [cellUV(cell, u0, 0), cellUV(cell, u1, 0), cellUV(cell, u1, 1), cellUV(cell, u0, 1)], o, centre, nrm);
    }
    if (o.caps !== false) for (const [rg, rad] of [[lo, r], [hi, r2]]) {
      if (rad <= 0) continue;
      poly(rg.map(T), rg.map((_, i) => { const a = (i / segs) * Math.PI * 2 + (o.phase || 0); return cellUV(capCell, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); }), o, centre);
    }
  }

  /** a round bar from p0 to p1 */
  function tube(p0, p1, r, o = {}) {
    const d = sub(p1, p0), len = Math.hypot(...d); if (len < 1e-6) return;
    const yaw = Math.atan2(d[0], d[2]), pitch = Math.atan2(Math.hypot(d[0], d[2]), d[1]);
    // a 'y' cylinder turned so its axis runs p0 → p1: tilt about x by the pitch, then turn about y by the yaw
    const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    const R1 = rotator([pitch, 0, 0]), R2 = rotator([0, yaw, 0]);
    const g0 = { ...o, at: [0, 0, 0], rot: null };
    // build in place with a custom transform
    const saveCur = name;
    begin('tube', [r * 2, len, r * 2], o);
    const segs = o.segs || 6, cell = cellId(o.cell ?? 'bars'), h = len / 2;
    const T = p => { const q = R2(R1(p)); return [q[0] + mid[0], q[1] + mid[1], q[2] + mid[2]]; };
    const centre = mid;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const q = [[Math.cos(a0) * r, -h, Math.sin(a0) * r], [Math.cos(a1) * r, -h, Math.sin(a1) * r], [Math.cos(a1) * r, h, Math.sin(a1) * r], [Math.cos(a0) * r, h, Math.sin(a0) * r]];
      const nr = q.map(p => norm(R2(R1([p[0], 0, p[2]]))));
      poly(q.map(T), [cellUV(cell, i / segs, 0), cellUV(cell, (i + 1) / segs, 0), cellUV(cell, (i + 1) / segs, 1), cellUV(cell, i / segs, 1)], g0, centre, nr);
    }
    name = saveCur;
  }

  /** a flat disc facing +axis (both = also the back face) */
  function disc(o) {
    const segs = o.segs || 16, f = AX[o.axis || 'z'], r = o.r, cell = cellId(o.cell ?? 'headlamp');
    begin('disc', [r * 2, r * 2, 0], o);
    const T = place(o);
    const pts = Array.from({ length: segs }, (_, i) => { const a = (i / segs) * Math.PI * 2; return f(Math.cos(a) * r, Math.sin(a) * r, 0); });
    const uvs = pts.map((_, i) => { const a = (i / segs) * Math.PI * 2; return cellUV(cell, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); });
    const nAx = f(0, 0, 1), behind = T([-nAx[0], -nAx[1], -nAx[2]]);
    poly(pts.map(T), uvs, o, behind);
    if (o.both) poly(pts.map(T), uvs, o, T(nAx));
  }

  /** a flat four-point face; `out` = a point it should face (default: its own normal as given, counter-clockwise) */
  function quad(pts, o = {}) {
    begin('quad', [Math.hypot(...sub(pts[1], pts[0])), Math.hypot(...sub(pts[3], pts[0])), 0], o);
    const cell = cellId(o.cell ?? 'glass');
    const uvs = [cellUV(cell, 0, 0), cellUV(cell, 1, 0), cellUV(cell, 1, 1), cellUV(cell, 0, 1)];
    if (o.facing) { const n = o.facing, c = pts[0]; poly(pts, uvs, o, [c[0] - n[0], c[1] - n[1], c[2] - n[2]]); }
    else poly(pts, uvs, o);
    if (o.both) poly(pts.slice().reverse(), uvs.slice().reverse(), o);
  }

  /** a flat convex polygon (world points), its picture spread over the cell by its bounding box; facing = the way it looks */
  function flat(pts, o = {}) {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), an = n.map(Math.abs);
    const drop = an[0] >= an[1] && an[0] >= an[2] ? 0 : an[1] >= an[2] ? 1 : 2, [a, b] = [0, 1, 2].filter(i => i !== drop);
    const mins = [Math.min(...pts.map(p => p[a])), Math.min(...pts.map(p => p[b]))], maxs = [Math.max(...pts.map(p => p[a])), Math.max(...pts.map(p => p[b]))];
    begin('flat', [maxs[0] - mins[0], maxs[1] - mins[1], 0], o);
    const cell = cellId(o.cell ?? 'paint');
    const uvs = pts.map(p => cellUV(cell, (p[a] - mins[0]) / ((maxs[0] - mins[0]) || 1), (p[b] - mins[1]) / ((maxs[1] - mins[1]) || 1)));
    const f = o.facing; const c = pts[0];
    poly(pts, uvs, o, f ? [c[0] - f[0], c[1] - f[1], c[2] - f[2]] : null);
    if (o.both) { const fl = f ? [c[0] + f[0], c[1] + f[1], c[2] + f[2]] : null; if (fl) poly(pts, uvs, o, fl); else poly(pts.slice().reverse(), uvs.slice().reverse(), o); }
  }

  /** a ring tube: steering wheels, bicycle tyres (axis = the wheel's axle) */
  function torus(o) {
    const segs = o.segs || 16, tseg = o.tube || 5, f = AX[o.axis || 'x'], R0 = o.R, r = o.r, cell = cellId(o.cell ?? 'rubber');
    begin('torus', [R0 * 2 + r * 2, R0 * 2 + r * 2, r * 2], o);
    const T = place(o), Rn = turn(o);
    const pt = (i, k) => { const a = (i / segs) * Math.PI * 2, b = (k / tseg) * Math.PI * 2; const c = R0 + r * Math.cos(b); return [f(Math.cos(a) * c, Math.sin(a) * c, r * Math.sin(b)), f(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b))]; };
    for (let i = 0; i < segs; i++) for (let k = 0; k < tseg; k++) {
      const q = [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)];
      const uvs = [cellUV(cell, i / segs, k / tseg), cellUV(cell, (i + 1) / segs, k / tseg), cellUV(cell, (i + 1) / segs, (k + 1) / tseg), cellUV(cell, i / segs, (k + 1) / tseg)];
      const pts = q.map(x => T(x[0])), ns = q.map(x => norm(Rn(x[1])));
      // outward = along the vertex normal
      const fn = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      if (dot(fn, ns[0]) < 0) poly(pts.slice().reverse(), uvs.slice().reverse(), o, null, ns.slice().reverse()); else poly(pts, uvs, o, null, ns);
    }
  }

  return {
    part(n) { name = n; return this; },
    box, prism, cyl, tube, disc, quad, torus, flat,
    out() {
      return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(U), color: new Float32Array(C), role: new Uint8Array(R), parts: parts.slice(), tris: P.length / 9 };
    },
  };
}

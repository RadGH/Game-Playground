// Build Kit — closed shapes from code (no three.js): boxes, polygons extruded (with holes: window openings), and any
// closed shape given by its faces. Every part is a closed shell with its own UVs in METRES (the atlas shader wraps them
// inside the part's atlas cell), so the pieces pass Tabard's mesh rules (avatar-3d/tabard/tests/qa-mesh.mjs) by
// construction: parts overlap ("sunk into each other") but never share a face plane.
//
//   const M = createMeshBuilder()
//   M.box([x0, y0, z0, x1, y1, z1], look)              look: { cell, tint: [r, g, b], stretch } (stretch: the
//                                                     part's v grows with the instance's height scale: foundation bodies)
//   M.extrude(axis, outer, holes, a0, a1, look, { seg }?)   a polygon in the plane across `axis` ('x': points [z, y];
//                                                     'z': points [x, y]), any winding, extruded from a0 to a1
//   M.solid(faces, look)                               faces: [[p, p, p, (p)]] outward (counter-clockwise seen from outside)
//   M.data() → { pos, nrm, uv, cell, col, idx }        plain arrays (Float32Array / Uint32Array)
//
// Shading baked per vertex (the painted look, no light cost): a part is a little darker at its foot than its top, faces
// turned down darker, and its tint; nothing goes under 0.45 (no black).

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Signed area of a 2D polygon (positive = counter-clockwise). */
export const area2 = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

function pointInTri(p, a, b, c) {
  const d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
  const d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]);
  const d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]);
  const neg = d1 < -1e-12 || d2 < -1e-12 || d3 < -1e-12, pos = d1 > 1e-12 || d2 > 1e-12 || d3 > 1e-12;
  return !(neg && pos);
}

/** Triangulate a simple polygon (counter-clockwise) with optional holes (clockwise) → index triples into the merged
 *  point list it returns. Holes are joined to the outline by a bridge from each hole's right-most point. */
export function triangulate(outer, holes = []) {
  let poly = outer.map((p, i) => ({ p, i }));
  const pts = outer.slice();
  // holes, right-most first
  const hs = holes.map(h => { const base = pts.length; h.forEach(p => pts.push(p)); return h.map((p, i) => ({ p, i: base + i })); })
    .sort((a, b) => Math.max(...b.map(v => v.p[0])) - Math.max(...a.map(v => v.p[0])));
  for (const h of hs) {
    let m = 0; for (let i = 1; i < h.length; i++) if (h[i].p[0] > h[m].p[0]) m = i;
    const M = h[m].p;
    // the outline point to bridge to: the nearest one to the right that the bridge can see (no edge crossed)
    let best = -1, bd = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i].p; if (P[0] < M[0] - 1e-9) continue;
      const d = Math.hypot(P[0] - M[0], P[1] - M[1]); if (d >= bd) continue;
      let blocked = false;
      for (let k = 0; k < poly.length && !blocked; k++) { const a = poly[k].p, b = poly[(k + 1) % poly.length].p; if (a === P || b === P) continue; if (segX(M, P, a, b)) blocked = true; }
      for (let k = 0; k < h.length && !blocked; k++) { const a = h[k].p, b = h[(k + 1) % h.length].p; if (a === M || b === M) continue; if (segX(M, P, a, b)) blocked = true; }
      if (!blocked) { best = i; bd = d; }
    }
    if (best < 0) throw new Error('buildkit geom: no bridge for a hole');
    const ring = []; for (let k = 0; k <= h.length; k++) ring.push(h[(m + k) % h.length]);
    poly = [...poly.slice(0, best + 1), ...ring, poly[best], ...poly.slice(best + 1)];
  }
  // ear clipping
  const out = [];
  const V = poly.slice();
  let guard = 0;
  // each step cuts the ear whose smallest angle is largest (no long needles: the mesh rules count angles under 3°)
  while (V.length > 3 && guard++ < 10000) {
    let best = -1, bq = -1;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length];
      const cr = (b.p[0] - a.p[0]) * (c.p[1] - a.p[1]) - (b.p[1] - a.p[1]) * (c.p[0] - a.p[0]);
      if (cr <= 1e-12) continue;
      let inside = false;
      for (const q of V) { if (q === a || q === b || q === c) continue; if (q.p === a.p || q.p === b.p || q.p === c.p) continue; if (pointInTri(q.p, a.p, b.p, c.p)) { inside = true; break; } }
      if (inside) continue;
      const q = minAngle(a.p, b.p, c.p); if (q > bq) { bq = q; best = i; }
    }
    if (best < 0) throw new Error('buildkit geom: polygon would not triangulate');
    const a = V[(best + V.length - 1) % V.length], b = V[best], c = V[(best + 1) % V.length];
    out.push([a.i, b.i, c.i]); V.splice(best, 1);
  }
  if (V.length === 3) out.push([V[0].i, V[1].i, V[2].i]);
  return { pts, tris: out };
}
function minAngle(a, b, c) {
  const e = [Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(a[0] - b[0], a[1] - b[1])];
  const s = e.indexOf(Math.min(...e)), o1 = e[(s + 1) % 3], o2 = e[(s + 2) % 3];
  return Math.acos(Math.max(-1, Math.min(1, (o1 * o1 + o2 * o2 - e[s] * e[s]) / (2 * o1 * o2 || 1))));
}
/** Long edges split so no edge is over `seg` metres (the caps then triangulate without needles). */
export function splitEdges(P, seg) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / seg - 1e-9));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
const minEdge = P => { let m = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; m = Math.min(m, Math.hypot(b[0] - a[0], b[1] - a[1])); } return m; };
const ASPECT = 10;     // a face is cut into cells no longer than 10 × their width (smallest angle ≥ 5.7°)
function segX(p1, p2, p3, p4) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
}

export function createMeshBuilder() {
  const pos = [], nrm = [], uv = [], cell = [], col = [], idx = [];
  const parts = [];              // per part: { tri0, tri1, look, kind } (for tests: each part is a closed shell)
  let partLo = 0, partHi = 0;    // the current part's height range (shading)

  function shade(p, n, look) {
    const t = partHi > partLo ? (p[1] - partLo) / (partHi - partLo) : 0.5;
    let s = 0.86 + 0.16 * t;                       // a little darker at the foot
    if (n[1] < -0.5) s *= 0.78;                    // faces turned down
    const tint = look.tint || [1, 1, 1];
    return [Math.max(0.45, s * tint[0]), Math.max(0.45, s * tint[1]), Math.max(0.45, s * tint[2])];
  }
  /** One flat face (3 or 4 points, outward counter-clockwise) with UVs from its own plane in metres. */
  function face(P, look, uvOf = null) {
    const n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0])));
    const base = pos.length / 3;
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    for (const p of P) {
      pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]);
      let u, v;
      if (uvOf) [u, v] = uvOf(p, n);
      else if (ay >= ax && ay >= az) { u = p[0]; v = p[2]; }               // tops and bottoms: x, z
      else if (ax >= az) { u = p[2]; v = p[1]; }                           // faces across x: z, y
      else { u = p[0]; v = p[1]; }                                          // faces across z: x, y
      uv.push(u, v); cell.push(look.cell, look.stretch ? 1 : 0);
      const c = shade(p, n, look); col.push(c[0], c[1], c[2]);
    }
    idx.push(base, base + 1, base + 2); if (P.length === 4) idx.push(base, base + 2, base + 3);
  }
  /** A flat face from corner o along u (nu cells) and v (nv cells); u × v points outward. */
  let xf = null;
  const turner = (yaw, cx, cz) => { const C = Math.cos(yaw), S = Math.sin(yaw); return p => { const dx = p[0] - cx, dz = p[2] - cz; return [cx + dx * C + dz * S, p[1], cz - dx * S + dz * C]; }; };
  function grid(o, u, v, nu, nv, look) {
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const P0 = (s, t) => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t];
      const P = xf ? (s, t) => xf(P0(s, t)) : P0;
      face([P(a / nu, b / nv), P((a + 1) / nu, b / nv), P((a + 1) / nu, (b + 1) / nv), P(a / nu, (b + 1) / nv)], look);
    }
  }
  const begin = (lo, hi) => { partLo = lo; partHi = hi; return idx.length / 3; };
  const end = (t0, look, kind, extra = {}) => parts.push({ tri0: t0, tri1: idx.length / 3, look, kind, ...extra });

  return {
    /** opts.yaw turns the box about y round its own middle (a gate's open leaves). */
    box(b, look, opts = null) {
      const [x0, y0, z0, x1, y1, z1] = b;
      xf = opts?.yaw ? turner(opts.yaw, (x0 + x1) / 2, (z0 + z1) / 2) : null;
      const t0 = begin(y0, y1);
      // cells per axis, the same on every face that shares the axis (no T-joints between faces)
      const lx = x1 - x0, ly = y1 - y0, lz = z1 - z0;
      const nx = Math.max(1, Math.ceil(lx / (ASPECT * Math.min(ly, lz)) - 1e-9)), ny = Math.max(1, Math.ceil(ly / (ASPECT * Math.min(lx, lz)) - 1e-9)), nz = Math.max(1, Math.ceil(lz / (ASPECT * Math.min(lx, ly)) - 1e-9));
      grid([x0, y0, z1], [lx, 0, 0], [0, ly, 0], nx, ny, look);        // +z
      grid([x1, y0, z0], [-lx, 0, 0], [0, ly, 0], nx, ny, look);       // −z
      grid([x1, y0, z1], [0, 0, -lz], [0, ly, 0], nz, ny, look);       // +x
      grid([x0, y0, z0], [0, 0, lz], [0, ly, 0], nz, ny, look);        // −x
      grid([x0, y1, z1], [lx, 0, 0], [0, 0, -lz], nx, nz, look);       // +y
      grid([x0, y0, z0], [lx, 0, 0], [0, 0, lz], nx, nz, look);        // −y
      xf = null;
      end(t0, look, 'box', { box: b.slice(), yaw: opts?.yaw || 0 });
    },
    /** A polygon extruded along `axis` from a0 to a1. axis 'x': points [z, y]; axis 'z': points [x, y]. */
    extrude(axis, outer0, holes0, a0, a1, look, opts = null) {
      const ccw = P => (area2(P) > 0 ? P.slice() : P.slice().reverse());
      const cw = P => (area2(P) < 0 ? P.slice() : P.slice().reverse());
      let outer = ccw(outer0), holes = (holes0 || []).map(cw);
      const seg = opts?.seg || ASPECT * Math.min(minEdge(outer), ...holes.map(minEdge));
      outer = splitEdges(outer, seg); holes = holes.map(h => splitEdges(h, seg));
      const me = Math.min(minEdge(outer), ...holes.map(minEdge)), nd = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (ASPECT * me) - 1e-9));
      // 2D (s, t) → 3D: axis 'z': (x = s, y = t, z = a); axis 'x': (x = a, y = t, z = s)
      const to3 = (q, a) => (axis === 'z' ? [q[0], q[1], a] : [a, q[1], q[0]]);
      let lo = Infinity, hi = -Infinity; for (const q of outer) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
      const t0 = begin(lo, hi);
      const { pts, tris } = triangulate(outer, holes);
      // in 2D (s, t) counter-clockwise faces +a when axis 'z' (x × y = +z); for axis 'x', (z, y) ccw faces −x
      const capHi = axis === 'z' ? 1 : -1;
      const uvCap = (p) => (axis === 'z' ? [p[0], p[1]] : [p[2], p[1]]);
      for (const [i, j, k] of tris) {
        const A = pts[i], B = pts[j], C = pts[k];
        // the cap at a1 faces +axis, the cap at a0 −axis
        if (capHi > 0) { face([to3(A, a1), to3(B, a1), to3(C, a1)], look, uvCap); face([to3(A, a0), to3(C, a0), to3(B, a0)], look, uvCap); }
        else { face([to3(A, a0), to3(B, a0), to3(C, a0)], look, uvCap); face([to3(A, a1), to3(C, a1), to3(B, a1)], look, uvCap); }
      }
      // the sides: one quad per outline edge (outer ccw, holes cw: the outward side is to the right of travel)
      for (const ring of [outer, ...holes]) {
        let run = 0;
        for (let i = 0; i < ring.length; i++) {
          const A = ring[i], B = ring[(i + 1) % ring.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const r0 = run, r1 = run + L; run = r1;
          const uvSide = p => { const along = Math.hypot(p[axis === 'z' ? 0 : 2] - A[0], p[1] - A[1]) <= 1e-6 ? r0 : r1; return [axis === 'z' ? p[2] : p[0], along]; };
          for (let k = 0; k < nd; k++) {
            const b0 = a0 + (a1 - a0) * k / nd, b1 = a0 + (a1 - a0) * (k + 1) / nd;
            if (capHi > 0) face([to3(A, b0), to3(B, b0), to3(B, b1), to3(A, b1)], look, uvSide);
            else face([to3(A, b1), to3(B, b1), to3(B, b0), to3(A, b0)], look, uvSide);
          }
        }
      }
      end(t0, look, 'extrude');
    },
    /** Any closed shape from its faces (each 3 or 4 points, outward counter-clockwise). */
    solid(faces, look) {
      let lo = Infinity, hi = -Infinity; for (const f of faces) for (const p of f) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
      const t0 = begin(lo, hi);
      for (const f of faces) face(f, look);
      end(t0, look, 'solid');
    },
    parts,
    data() {
      return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), cell: Float32Array.from(cell), col: Float32Array.from(col), idx: Uint32Array.from(idx), parts: parts.slice() };
    },
  };
}

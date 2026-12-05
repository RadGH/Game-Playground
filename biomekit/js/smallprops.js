// Biome Kit — small held / table props: the shared builder and ONE code-painted atlas (2026-12-02, Larkfield A7). Used
// by js/fish.js, js/forage.js and js/food.js. Every piece is a handful of triangles on a 4 × 4 atlas painted in code
// (scales, spots, fins, skin, bumps, leaf, petal, feather, wood, ceramic, crust, cloth, glass, metal, shell) and tinted
// by vertex colours — never untextured (lessons rule 77); a Codex paint-over can replace the picture cell for cell.
// One material for all three modules, so a table of dishes, a bag of fish and a basket of finds share one shader.
//
//   import { SMALL_CELLS, paintSmallAtlas, smallMaterial, makeBuilder, buildParts, toGeometry, GOLD } from '<path>/biomekit/js/smallprops.js';
//   buildParts(B, parts)   parts = [{ k: 'lathe' | 'ball' | 'disc' | 'box' | 'stem' | 'leaf' | 'card' | 'arc' | 'tri', …,
//                                     at, rot: [rx, ry, rz], s, count, ring, step, dy }] (see each primitive below)
//   toGeometry(B)          → BufferGeometry (position, normal, uv, color) with userData.triangles
import * as THREE from 'three';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

export const GOLD = 2.39996;
export const SMALL_CELLS = { scales: 0, spots: 1, spots_light: 2, fin: 3, skin: 4, bumpy: 5, leaf: 6, petal: 7, feather: 8, wood: 9, ceramic: 10, crust: 11, cloth: 12, glass: 13, metal: 14, shell: 15 };
export const ALPHA_CELLS = ['fin', 'leaf', 'petal', 'feather'];
const GRID = 4;
function hash(x, y, s = 1) { let h = (x * 374761393 + y * 668265263 + s * 974634917) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

/** Paint the small-props atlas: size × size RGBA, rows bottom-up. Near-white pictures (vertex colours tint them), alpha
 *  edges on fin / leaf / petal / feather. Same bytes every time. */
export function paintSmallAtlas(size = 256) {
  const data = new Uint8Array(size * size * 4), C = size / GRID;
  const put = (x, y, c) => { const o = (y * size + x) * 4; data[o] = Math.max(0, Math.min(255, c[0])); data[o + 1] = Math.max(0, Math.min(255, c[1])); data[o + 2] = Math.max(0, Math.min(255, c[2])); data[o + 3] = c[3] ?? 255; };
  const grey = k => [250 * k, 250 * k, 246 * k, 255];
  const scale = (u, v) => { const su = u * 10, sv = v * 6 + (Math.floor(su) % 2) * 0.5; const fu = su % 1, fv = sv % 1; const r = Math.hypot(fu - 0.5, (fv - 0.5) * 1.2); return r > 0.42 ? 0.82 : 1 - r * 0.25; };
  const paint = {
    scales: (u, v, px, py) => grey(scale(u, v) * (0.95 + 0.05 * hash(px, py, 1))),
    spots: (u, v, px, py) => { const s = hash(Math.floor(u * 9), Math.floor(v * 7), 2) < 0.35 && Math.hypot((u * 9) % 1 - 0.5, (v * 7) % 1 - 0.5) < 0.3; return grey(scale(u, v) * (s ? 0.45 : 1) * (0.95 + 0.05 * hash(px, py, 2))); },
    spots_light: (u, v, px, py) => { const s = hash(Math.floor(u * 9), Math.floor(v * 7), 3) < 0.4 && Math.hypot((u * 9) % 1 - 0.5, (v * 7) % 1 - 0.5) < 0.28; return s ? [255, 252, 236, 255] : grey(0.62 * scale(u, v) * (0.95 + 0.05 * hash(px, py, 3))); },
    fin: (u, v, px, py) => { const inside = v < 0.96 - 0.12 * Math.abs(Math.sin(u * Math.PI * 7)); if (!inside) return [220, 220, 220, 0]; const ray = Math.abs(((u * 9) % 1) - 0.5) < 0.12; return grey((ray ? 0.78 : 0.97) * (0.95 + 0.05 * hash(px, py, 4))); },
    skin: (u, v, px, py) => grey((0.93 + 0.07 * hash(px, py, 5)) * (hash(px >> 1, py >> 1, 6) < 0.05 ? 0.86 : 1)),
    bumpy: (u, v, px, py) => { const b = Math.hypot(((u * 8) % 1) - 0.5, ((v * 8 + Math.floor(u * 8) * 0.5) % 1) - 0.5); return grey((b < 0.38 ? 1 - b * 0.35 : 0.8) * (0.94 + 0.06 * hash(px, py, 7))); },
    leaf: (u, v, px, py) => { const x = u - 0.5, w = 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.75); if (Math.abs(x) >= w || v < 0.02) return [200, 220, 180, 0]; const vein = Math.abs(x) < 0.02 + 0.015 * (1 - v) || (Math.abs(((v * 7 + Math.abs(x) * 5) % 1) - 0.5) < 0.05 && Math.abs(x) < w * 0.85); const k = 0.92 + 0.08 * hash(px, py, 8); return vein ? [250 * k, 252 * k, 236 * k, 255] : [236 * k, 244 * k, 226 * k, 255]; },
    petal: (u, v, px, py) => { const x = u - 0.5, w = 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)), 0.6); if (Math.abs(x) >= w) return [240, 240, 240, 0]; const k = (0.86 + 0.14 * v) * (0.94 + 0.06 * hash(px, py, 9)); return grey(k); },
    feather: (u, v, px, py) => { const x = u - 0.5, w = 0.4 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)), 0.5); if (Math.abs(x) >= w) return [240, 240, 240, 0]; const shaft = Math.abs(x) < 0.018, barb = Math.abs(((v * 22 - Math.abs(x) * 9) % 1) - 0.5) < 0.12; return grey(shaft ? 1 : (barb ? 0.84 : 0.96) * (0.95 + 0.05 * hash(px, py, 10))); },
    wood: (u, v, px, py) => { const g = Math.abs(Math.sin(u * Math.PI * 9 + Math.sin(v * 7) * 0.8)); return grey((0.74 + 0.22 * g) * (0.95 + 0.05 * hash(px, py, 11))); },
    ceramic: (u, v, px, py) => { const rim = v > 0.9 || v < 0.06 ? 0.86 : 1, fleck = hash(px, py, 12) < 0.03 ? 0.85 : 1; return grey(rim * fleck * (0.97 + 0.03 * hash(px >> 2, py >> 2, 13))); },
    crust: (u, v, px, py) => { const b = hash(Math.floor(u * 6), Math.floor(v * 6), 14), d = Math.hypot((u * 6) % 1 - 0.5, (v * 6) % 1 - 0.5); return grey((0.82 + 0.18 * b) * (d < 0.25 && b > 0.6 ? 0.8 : 1) * (0.93 + 0.07 * hash(px, py, 15))); },
    cloth: (u, v, px, py) => { const w = ((px >> 1) + (py >> 1)) % 2 ? 0.9 : 1; return grey(w * (0.92 + 0.08 * hash(px, py, 16))); },
    glass: (u, v, px, py) => { const hl = Math.abs(u - 0.3) < 0.05 ? 1.12 : 1; return grey(0.88 * hl * (0.97 + 0.03 * hash(px, py, 17))); },
    metal: (u, v, px, py) => { const brush = 0.9 + 0.1 * hash(px, py >> 3, 18); return grey(brush * (Math.abs(v - 0.7) < 0.04 ? 1.08 : 0.94)); },
    shell: (u, v, px, py) => { const ridge = Math.abs(Math.sin(u * Math.PI * 12)); return grey((0.78 + 0.2 * ridge) * (0.9 + 0.1 * v) * (0.95 + 0.05 * hash(px, py, 19))); },
  };
  for (const [name, cell] of Object.entries(SMALL_CELLS)) {
    const cx = cell % GRID, cy = Math.floor(cell / GRID), fn = paint[name];
    for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) put(cx * C + px, cy * C + py, fn((px + 0.5) / C, (py + 0.5) / C, px, py));
  }
  return { size, data, cells: SMALL_CELLS };
}
const cellUV = (cell, u, v) => { const cx = cell % GRID, cy = Math.floor(cell / GRID), pad = 0.03; const cu = Math.min(1, Math.max(0, u)), cv = Math.min(1, Math.max(0, v)); return [(cx + pad + cu * (1 - 2 * pad)) / GRID, (cy + pad + cv * (1 - 2 * pad)) / GRID]; };

let MAT = null;
/** The one material for every small prop: the painted atlas, vertex tints, alpha-tested fins / leaves, both sides. */
export function smallMaterial() {
  if (MAT) return MAT;
  const A = paintSmallAtlas(256), tex = new THREE.DataTexture(A.data, A.size, A.size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true; markPainted(tex);
  MAT = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  MAT.name = 'biomekit small props'; MAT.userData.kind = 'prop';
  return MAT;
}

// ------------------------------------------------------------------ the builder
const COL = new THREE.Color();
export const rgb = c => Array.isArray(c) ? c : (COL.set(c ?? '#ffffff'), [COL.r, COL.g, COL.b]);
export const shade = (c, k) => { const a = rgb(c); return [a[0] * k, a[1] * k, a[2] * k]; };
export const mixc = (a, b, t) => { const x = rgb(a), y = rgb(b); return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; };
const cellOf = c => typeof c === 'number' ? c : (SMALL_CELLS[c] ?? SMALL_CELLS.skin);

/** A triangle collector with a transform (scale → rotate x, z, y → translate) applied to every point. */
export function makeBuilder() {
  const pos = [], uv = [], col = [];
  let X = p => p;
  return {
    pos, uv, col,
    tri(cell, p, t, k) { const c = cellOf(cell); for (let i = 0; i < 3; i++) { pos.push(...X(p[i])); uv.push(...cellUV(c, t[i][0], t[i][1])); col.push(...rgb(k[i])); } },
    /** run fn with a transform for its points */
    with({ at = [0, 0, 0], rot = [0, 0, 0], s = 1 } = {}, fn) {
      const prev = X, sv = Array.isArray(s) ? s : [s, s, s];
      const [cx, sx] = [Math.cos(rot[0]), Math.sin(rot[0])], [cy, sy] = [Math.cos(rot[1]), Math.sin(rot[1])], [cz, sz] = [Math.cos(rot[2]), Math.sin(rot[2])];
      X = p => { let [x, y, z] = [p[0] * sv[0], p[1] * sv[1], p[2] * sv[2]];
        [y, z] = [y * cx - z * sx, y * sx + z * cx];          // about x
        [x, y] = [x * cz - y * sz, x * sz + y * cz];          // about z
        [x, z] = [x * cy + z * sy, -x * sy + z * cy];         // about y (yaw)
        return prev([x + at[0], y + at[1], z + at[2]]); };
      try { fn(); } finally { X = prev; }
    },
  };
}

// ------------------------------------------------------------------ primitives (local space; `at`/`rot`/`s` place them)
/** lathe: prof [[r, y]…] bottom → top, n around; cols per profile point (or col, top = last ring's colour); sx / sz ovals */
function lathe(B, { prof, n = 8, cell = 'ceramic', col = '#ffffff', cols = null, top = null, sx = 1, sz = 1, arc = 1 }) {
  const ring = k => { const [r, y] = prof[k], out = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2 * arc; out.push([Math.cos(a) * r * sx, y, Math.sin(a) * r * sz]); } return out; };
  const R = prof.map((_, k) => ring(k)), m = prof.length - 1;
  const kc = k => cols ? cols[Math.min(k, cols.length - 1)] : (top && k === m ? top : col);
  for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) {
    const a = R[k][i], b = R[k][i + 1], c = R[k + 1][i + 1], d = R[k + 1][i], u0 = i / n, u1 = (i + 1) / n, v0 = k / m, v1 = (k + 1) / m;
    if (prof[k][0] > 1e-6) B.tri(cell, [a, b, c], [[u0, v0], [u1, v0], [u1, v1]], [kc(k), kc(k), kc(k + 1)]);
    if (prof[k + 1][0] > 1e-6) B.tri(cell, [a, c, d], [[u0, v0], [u1, v1], [u0, v1]], [kc(k), kc(k + 1), kc(k + 1)]);
  }
}
/** ball: r, n around × m rings, sx / sy / sz squash */
function ball(B, { r = 0.03, n = 6, m = 4, sx = 1, sy = 1, sz = 1, cell = 'skin', col = '#ffffff', top = null }) {
  const prof = []; for (let k = 0; k <= m; k++) { const ph = Math.PI * k / m; prof.push([Math.sin(ph) * r, -Math.cos(ph) * r * sy]); }
  lathe(B, { prof, n, cell, col, top, sx, sz });
}
/** disc: a flat n-gon facing up at y */
function disc(B, { r = 0.05, y = 0, n = 8, cell = 'skin', col = '#ffffff', sx = 1, sz = 1 }) {
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; B.tri(cell, [[0, y, 0], [Math.cos(b) * r * sx, y, Math.sin(b) * r * sz], [Math.cos(a) * r * sx, y, Math.sin(a) * r * sz]], [[0.5, 0.5], [0.5 + Math.cos(b) / 2, 0.5 + Math.sin(b) / 2], [0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2]], [col, col, col]); }
}
/** box: size [x, y, z] standing on y = 0; top = top face colour; open = leave the bottom out */
function box(B, { size = [0.1, 0.1, 0.1], cell = 'wood', col = '#ffffff', top = null, bottom = false }) {
  const [hx, h, hz] = [size[0] / 2, size[1], size[2] / 2];
  const P = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const faces = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]; if (bottom) faces.push([3, 2, 1, 0]);
  faces.forEach((f, i) => { const c = i === 4 && top ? top : (i < 4 ? shade(col, 0.92 + 0.04 * (i % 2)) : col); B.tri(cell, [P[f[0]], P[f[1]], P[f[2]]], [[0, 0], [1, 0], [1, 1]], [c, c, c]); B.tri(cell, [P[f[0]], P[f[2]], P[f[3]]], [[0, 0], [1, 1], [0, 1]], [c, c, c]); });
}
/** stem: a 4-sided (or `sides`) tube from a to b */
function stem(B, { a = [0, 0, 0], b = [0, 0.1, 0], r = 0.005, r2 = null, cell = 'wood', col = '#8a6a48', sides = 4 }) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, dn = d.map(x => x / L);
  const ref = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(dn, ref)), v = cross(dn, u);
  const ring = (c, rr) => Array.from({ length: sides }, (_, i) => { const t = i / sides * Math.PI * 2; return [c[0] + (u[0] * Math.cos(t) + v[0] * Math.sin(t)) * rr, c[1] + (u[1] * Math.cos(t) + v[1] * Math.sin(t)) * rr, c[2] + (u[2] * Math.cos(t) + v[2] * Math.sin(t)) * rr]; });
  const A = ring(a, r), Bv = ring(b, r2 ?? r * 0.75);
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, u0 = i / sides, u1 = (i + 1) / sides; B.tri(cell, [A[i], A[j], Bv[j]], [[u0, 0], [u1, 0], [u1, 1]], [col, col, col]); B.tri(cell, [A[i], Bv[j], Bv[i]], [[u0, 0], [u1, 1], [u0, 1]], [col, col, col]); }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
/** leaf: a folded card along a bending curve (8 triangles), pointing along +z then yawed */
function leaf(B, { len = 0.06, wid = 0.03, rise = 0.6, droop = 0.4, cell = 'leaf', col = '#5a9a3a', dark = null, fold = 0.18 }) {
  const dk = dark ?? shade(col, 0.7);
  let p = [0, 0, 0]; const ctr = [p];
  for (let i = 1; i < 3; i++) { const t = i / 2, a = rise - droop * t * t, seg = len / 2; p = [0, p[1] + Math.sin(a) * seg, p[2] + Math.cos(a) * seg]; ctr.push(p); }
  const w = [wid * 0.2, wid * 0.5, wid * 0.05];
  const pts = ctr.map((c, i) => [-1, 0, 1].map(s => [s * w[i], c[1] + (s ? -fold * w[i] : 0), c[2]]));
  const cols = [0, 0.5, 1].map(t => mixc(dk, col, Math.min(1, t * 1.3)));
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const u0 = j * 0.5, u1 = u0 + 0.5, v0 = i * 0.5, v1 = v0 + 0.5, a = pts[i][j], b = pts[i][j + 1], c = pts[i + 1][j + 1], d = pts[i + 1][j];
    B.tri(cell, [a, b, c], [[u0, v0], [u1, v0], [u1, v1]], [cols[i], cols[i], cols[i + 1]]);
    B.tri(cell, [a, c, d], [[u0, v0], [u1, v1], [u0, v1]], [cols[i], cols[i + 1], cols[i + 1]]);
  }
}
/** card: a flat quad w × h in x-z (lying), or standing when rot tilts it; base edge at z = 0 when `base` */
function card(B, { w = 0.05, h = 0.05, cell = 'petal', col = '#ffffff', base = false, col2 = null }) {
  const z0 = base ? 0 : -h / 2, z1 = z0 + h, c2 = col2 ?? col;
  const P = [[-w / 2, 0, z0], [w / 2, 0, z0], [w / 2, 0, z1], [-w / 2, 0, z1]];
  B.tri(cell, [P[0], P[1], P[2]], [[0, 0], [1, 0], [1, 1]], [col, col, c2]); B.tri(cell, [P[0], P[2], P[3]], [[0, 0], [1, 1], [0, 1]], [col, c2, c2]);
}
/** arc: a bent bar (horseshoe, ring, rim) of `seg` boxes-as-quads round y, radius r, from a0 to a1 */
function arc(B, { r = 0.05, a0 = 0, a1 = Math.PI * 2, seg = 8, thick = 0.008, high = 0.008, cell = 'metal', col = '#a0a0a0' }) {
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + (a1 - a0) * i / seg, t1 = a0 + (a1 - a0) * (i + 1) / seg;
    const P = (t, rr, y) => [Math.cos(t) * rr, y, Math.sin(t) * rr];
    const ri = r - thick / 2, ro = r + thick / 2;
    const q = (a, b, c, d) => { B.tri(cell, [a, b, c], [[0, 0], [1, 0], [1, 1]], [col, col, col]); B.tri(cell, [a, c, d], [[0, 0], [1, 1], [0, 1]], [col, col, col]); };
    q(P(t0, ri, high), P(t1, ri, high), P(t1, ro, high), P(t0, ro, high));          // top
    q(P(t0, ro, 0), P(t1, ro, 0), P(t1, ro, high), P(t0, ro, high));                // outside
  }
}
/** tri: one free triangle (an arrowhead, a fin) */
function tri1(B, { p, cell = 'fin', col = '#ffffff' }) { B.tri(cell, p, [[0, 0], [1, 0], [0.5, 1]], [col, col, col]); }

const PRIM = { lathe, ball, disc, box, stem, leaf, card, arc, tri: tri1 };
/**
 * Build a list of parts. Each part: { k, …primitive options, at, rot, s } plus repetition: count (copies), ring (radius
 * they stand round the centre), step (radians between copies; golden angle by default), dy (height step), fill (spread
 * inside the ring instead of on it), yawEach (turn each copy to face out). Parts may also be nested lists.
 */
export function buildParts(B, parts) {
  for (const P of parts) {
    if (!P) continue;
    if (Array.isArray(P)) { buildParts(B, P); continue; }
    const fn = PRIM[P.k]; if (!fn) throw new Error(`biomekit smallprops: no part kind "${P.k}"`);
    const n = P.count ?? 1, at = P.at ?? [0, 0, 0], rot = P.rot ?? [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = (P.a0 ?? 0) + i * (P.step ?? GOLD), rr = (P.ring ?? 0) * (P.fill ? Math.sqrt((i + 0.5) / n) : 1);
      const off = [Math.cos(a) * rr, (P.dy ?? 0) * i, Math.sin(a) * rr];
      const r = P.yawEach === false || n === 1 ? rot : [rot[0], rot[1] - a + (P.yawEach === 'in' ? Math.PI : 0) + Math.PI / 2, rot[2]];
      B.with({ at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], rot: r, s: P.s ?? 1 }, () => fn(B, P));
    }
  }
}

/** The collected triangles as a BufferGeometry (flat normals, nudged up a little so cards light alike both sides). */
export function toGeometry(B, userData = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData = { ...userData, triangles: B.pos.length / 9 };
  return g;
}

/** Load a JSON data file in node (file system) or the browser (fetch) — top-level await in each module. */
export async function fetchJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  return (await fetch(url)).json();
}

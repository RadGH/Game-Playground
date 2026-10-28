// Kestrel kit — the no-clip measurements behind tests/clothes.test.js and tools/clothes-clip.mjs (batch 4).
//
// A look is built with `globalThis.__kestrelGrid = true`, so geo.js remembers which surface every vertex came from. Then,
// skinning the mesh on the CPU at several frames of every clip:
//
//   LAYERS  every drawn vertex of a lower layer (skin < underwear < trousers < boots < top < greaves < collars, pauldrons,
//           cuffs < belts) that lies UNDER a garment in the bind pose (its nearest garment triangle is within 6 cm, the
//           foot of the perpendicular inside the triangle, the vertex on the inner side) must still be on the inner side
//           of that triangle (signed distance along its posed normal ≤ TOL) in every frame.
//   SKIRT   every drawn leg / foot vertex (skin, trousers, stockings, boots, greaves) must be inside the skirt surface
//           at its height and direction in the hips' frame, wherever the skirt hangs below that height — a point under
//           the hem is allowed (a foot under a robe's hem is what a robe looks like), and a point in a coat's front split
//           or beside a flap is outside the cloth's arc and allowed.
import * as THREE from 'three';
import { createKestrelCharacter } from '../js/kestrel.js';

export const TOL = 0.0025;
const RANK = [
  [/^(torso|neck|arm[LR]|leg[LR]|palm|index|middle|ring|pinky|thumb|foot[LR]|toe\d)/, 0],
  [/^(briefs|bra$|strap$)/, 1],
  [/^(pantsTorso|pantsLeg|stocking|skirt$|loinFlap)/, 2],
  [/^(shaft|shoe[LR]|sandal)/, 2.5],
  [/^(top$|sleeve|wrapBand|armWrap|harnessStrap|glove(?!Cuff))/, 3],
  [/^(greave|kneeCop|cuisse)/, 3.5],
  [/^(collar|pauldron|bracer|gCuff|gloveCuff)/, 4],
  [/^(belt|sashTail|apron)/, 5],
];
export const rankOf = name => { for (const [re, r] of RANK) if (re.test(name)) return r; return null; };
/** Which body part a surface covers / belongs to: a vertex is only checked against the garments of its own part. */
const GROUPS = [
  ['hand', /^(palm|index|middle|ring|pinky|thumb|glove(?!Cuff))/],
  ['foot', /^(foot[LR]|toe\d|shoe[LR]|sandalSole|sandalStrap)/],
  ['arm', /^(arm[LR]|sleeve|pauldron|bracer|gCuff|gloveCuff|armWrap)/],
  ['leg', /^(leg[LR]|briefsLeg|pantsLeg|stocking|shaft|greave|kneeCop|cuisse|sandalTie)/],
  ['torso', /^(torso|neck|briefsTorso|bra$|strap$|pantsTorso|top$|collar|belt|sashTail|apron|wrapBand|harnessStrap|skirt$|loinFlap)/],
];
export const groupOf = name => { for (const [g, re] of GROUPS) if (re.test(name)) return g; return null; };
const LEGISH = /^(leg[LR]|foot[LR]|toe\d|pantsLeg|stocking|shaft|shoe[LR]|greave|kneeCop|cuisse|sandal|briefsLeg)/;
const SKIRTS = /^(top|skirt|loinFlap\d|apron)$/;

/** Per final vertex: the surface it came from, and the grid (i, j) it sat at. */
function vertexInfo(geometry) {
  const G = geometry.userData.kestrelGrid;
  if (!G) throw new Error('build with globalThis.__kestrelGrid = true');
  const n = geometry.attributes.position.count, name = new Array(n).fill(null), gi = new Int32Array(n).fill(-1), gj = new Int32Array(n).fill(-1);
  const mask = new Int32Array(n);
  for (let v = 0; v < G.remap.length; v++) { const r = G.remap[v]; if (r < 0) continue; const m = G.meta[v]; if (!m) continue; name[r] = m.name; gi[r] = m.i; gj[r] = m.j; mask[r] = G.masks[v]; }
  return { name, gi, gj, G, mask, hide: G.hide || 0 };
}

/** CPU skinning of every vertex for the current pose (mesh-local = bind space × holder). */
export function skin(mesh, out) {
  const sk = mesh.skeleton; sk.update();
  const M = sk.boneMatrices, g = mesh.geometry, p = g.attributes.position.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
  const n = p.length / 3;
  for (let v = 0; v < n; v++) {
    const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw[v * 4 + k]; if (!w) continue;
      const b = si[v * 4 + k] * 16;
      ox += w * (M[b] * x + M[b + 4] * y + M[b + 8] * z + M[b + 12]);
      oy += w * (M[b + 1] * x + M[b + 5] * y + M[b + 9] * z + M[b + 13]);
      oz += w * (M[b + 2] * x + M[b + 6] * y + M[b + 10] * z + M[b + 14]);
    }
    out[v * 3] = ox; out[v * 3 + 1] = oy; out[v * 3 + 2] = oz;
  }
  return out;
}

/** The bind-pose pairs: (inner vertex, garment triangle, barycentric) for every garment. */
function layerPairs(geometry, info) {
  const P = geometry.attributes.position.array, N = geometry.attributes.normal.array, I = geometry.index.array;
  const nV = P.length / 3, rank = info.name.map(nm => (nm ? rankOf(nm) : null));
  const byG = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], nm = info.name[a];
    if (!nm || nm !== info.name[b] || nm !== info.name[c] || rank[a] == null || rank[a] < 1.5) continue;
    (byG.get(nm) || byG.set(nm, []).get(nm)).push(a, b, c);
  }
  const V = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const pairs = [];
  const D = 0.06, cell = 0.05, key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (const [nm, tris] of byG) {
    const r = rankOf(nm), hash = new Map();
    for (let t = 0; t < tris.length; t += 3) {
      const ps = [V(tris[t]), V(tris[t + 1]), V(tris[t + 2])];
      const lo = [0, 1, 2].map(k => Math.min(ps[0][k], ps[1][k], ps[2][k]) - D), hi = [0, 1, 2].map(k => Math.max(ps[0][k], ps[1][k], ps[2][k]) + D);
      for (let x = Math.floor(lo[0] / cell); x <= Math.floor(hi[0] / cell); x++) for (let y = Math.floor(lo[1] / cell); y <= Math.floor(hi[1] / cell); y++) for (let z = Math.floor(lo[2] / cell); z <= Math.floor(hi[2] / cell); z++) {
        const kk = `${x},${y},${z}`; (hash.get(kk) || hash.set(kk, []).get(kk)).push(t);
      }
    }
    const skirtG = SKIRTS.test(nm), grp = groupOf(nm);
    for (let v = 0; v < nV; v++) {
      if (rank[v] == null || rank[v] >= r || info.name[v] === nm) continue;
      if (groupOf(info.name[v]) !== grp && !(skirtG && LEGISH.test(info.name[v]))) continue;   // its own part's garments only
      if (skirtG && LEGISH.test(info.name[v])) continue;                 // legs under a skirt: the skirt check's (they slide)
      // only what the garment is meant to cover: a vertex its cover bits say is covered, or one well inside (a neck in a
      // collar); hands and feet come out of sleeves and hems on their own
      const declared = (info.mask[v] & info.hide) !== 0;
      if (!declared && /^(palm|index|middle|ring|pinky|thumb|foot[LR]|toe\d)/.test(info.name[v])) continue;
      const p = V(v), cand = hash.get(key(...p)); if (!cand) continue;
      let best = null;
      for (const t of cand) {
        const a = V(tris[t]), b = V(tris[t + 1]), c = V(tris[t + 2]);
        const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(...n); if (l < 1e-12) continue; n = n.map(x => x / l);
        // orient by the stored (smooth, outward) vertex normals
        const sn = [0, 1, 2].map(k => N[tris[t] * 3 + k] + N[tris[t + 1] * 3 + k] + N[tris[t + 2] * 3 + k]);
        const sgn = n[0] * sn[0] + n[1] * sn[1] + n[2] * sn[2] < 0 ? -1 : 1; n = n.map(x => x * sgn);
        const d = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] + (p[2] - a[2]) * n[2];
        if (d > 0.0005 || d < -D) continue;
        const q = [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d];
        // barycentric of q
        const v0 = e1, v1 = e2, v2 = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
        const d00 = v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2], d01 = v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2], d11 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2];
        const d20 = v2[0] * v0[0] + v2[1] * v0[1] + v2[2] * v0[2], d21 = v2[0] * v1[0] + v2[1] * v1[1] + v2[2] * v1[2], den = d00 * d11 - d01 * d01;
        if (Math.abs(den) < 1e-18) continue;
        const bv = (d11 * d20 - d01 * d21) / den, bw = (d00 * d21 - d01 * d20) / den, bu = 1 - bv - bw;
        if (bu < 0.06 || bv < 0.06 || bw < 0.06) continue;       // well inside (at an edge the next triangle answers)
        if (!best || -d < best.dist) best = { dist: -d, tri: [tris[t], tris[t + 1], tris[t + 2]], bary: [bu, bv, bw], sgn };
      }
      if (best && best.dist > 0.0015 && (declared || best.dist > 0.003)) pairs.push({ v, g: nm, inner: info.name[v], ...best });
    }
  }
  return pairs;
}

/** Signed distance of every pair at the current skinned positions `S` (> 0 = the inner vertex is OUT through the garment). */
function layerDepths(pairs, S) {
  const out = new Float32Array(pairs.length);
  for (let k = 0; k < pairs.length; k++) {
    const { v, tri: [a, b, c], bary: [u, w1, w2], sgn } = pairs[k];
    const ax = S[a * 3], ay = S[a * 3 + 1], az = S[a * 3 + 2];
    const e1x = S[b * 3] - ax, e1y = S[b * 3 + 1] - ay, e1z = S[b * 3 + 2] - az, e2x = S[c * 3] - ax, e2y = S[c * 3 + 1] - ay, e2z = S[c * 3 + 2] - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1;
    nx *= sgn / l; ny *= sgn / l; nz *= sgn / l;
    const qx = u * ax + w1 * S[b * 3] + w2 * S[c * 3], qy = u * ay + w1 * S[b * 3 + 1] + w2 * S[c * 3 + 1], qz = u * az + w1 * S[b * 3 + 2] + w2 * S[c * 3 + 2];
    const d = (S[v * 3] - qx) * nx + (S[v * 3 + 1] - qy) * ny + (S[v * 3 + 2] - qz) * nz;
    // only a vertex still UNDER the triangle can have come out through it: one the garment has lifted away from (a coat's
    // panel swinging off the trousers) is uncovered, not clipped
    if (d > 0) {
      const px = S[v * 3] - nx * d - ax, py = S[v * 3 + 1] - ny * d - ay, pz = S[v * 3 + 2] - nz * d - az;
      const d00 = e1x * e1x + e1y * e1y + e1z * e1z, d01 = e1x * e2x + e1y * e2y + e1z * e2z, d11 = e2x * e2x + e2y * e2y + e2z * e2z;
      const d20 = px * e1x + py * e1y + pz * e1z, d21 = px * e2x + py * e2y + pz * e2z, den = d00 * d11 - d01 * d01 || 1;
      const bv = (d11 * d20 - d01 * d21) / den, bw = (d00 * d21 - d01 * d20) / den;
      if (bv < -0.15 || bw < -0.15 || bv + bw > 1.15) { out[k] = 0; continue; }
    }
    out[k] = d;
  }
  return out;
}

/** The skirt grids (rows u < 1 of a skirt-bearing surface) as columns of final vertex indices, top → bottom. */
function skirtGrids(info) {
  const out = [];
  for (const g of info.G.grids) {
    if (!SKIRTS.test(g.name)) continue;
    const rows = g.us.map((u, i) => [u, i]).filter(([u]) => u < 1.0001);
    if (rows.length < 2) continue;
    const cols = [];
    for (let j = 0; j < g.idx[0].length; j++) {
      const col = [];
      for (let r = rows.length - 1; r >= 0; r--) { const v = info.G.remap[g.idx[rows[r][1]][j]]; col.push(v); }
      cols.push(col);
    }
    out.push({ name: g.name, cols, wrap: g.wrap });
  }
  return out;
}

/** Möller–Trumbore: does segment p→q cross triangle abc? → the crossing's share along p→q, or -1. */
function segTri(px, py, pz, qx, qy, qz, S, a, b, c) {
  const ax = S[a * 3], ay = S[a * 3 + 1], az = S[a * 3 + 2];
  const e1x = S[b * 3] - ax, e1y = S[b * 3 + 1] - ay, e1z = S[b * 3 + 2] - az, e2x = S[c * 3] - ax, e2y = S[c * 3 + 1] - ay, e2z = S[c * 3 + 2] - az;
  const dx = qx - px, dy = qy - py, dz = qz - pz;
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
  if (Math.abs(det) < 1e-14) return -1;
  const f = 1 / det, sx = px - ax, sy = py - ay, sz = pz - az, u = f * (sx * hx + sy * hy + sz * hz);
  if (u < 0 || u > 1) return -1;
  const qx2 = sy * e1z - sz * e1y, qy2 = sz * e1x - sx * e1z, qz2 = sx * e1y - sy * e1x, v = f * (dx * qx2 + dy * qy2 + dz * qz2);
  if (v < 0 || u + v > 1) return -1;
  const t = f * (e2x * qx2 + e2y * qy2 + e2z * qz2);
  return t >= 0 && t <= 1 ? t : -1;
}
/**
 * Which leg vertices go THROUGH a skirt at the skinned positions S (world space). A leg is "through" the cloth when its
 * own path out of the skirt crosses the cloth surface: the vertex → the nearest point on its bones (its own thickness),
 * and the bones themselves (toe → ankle → knee → hip). A leg that leaves a robe under its hem crosses nothing; one through
 * the front of it does. Only cloth below the hip joint counts (above it is the torso shell: the layer check's).
 */
function skirtDepths(grids, legVerts, S, joints, names, tol, hipY, groin, bindY, restJ) {
  const res = [];
  const cell = 0.06, key = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + (Math.floor(z / cell) + 512);
  for (const sg of grids) {
    const tris = [];
    const nc = sg.cols.length, jn = sg.wrap ? nc : nc - 1;
    for (let j = 0; j < jn; j++) {
      const A = sg.cols[j], B = sg.cols[(j + 1) % nc];
      for (let i = 1; i < A.length; i++) { const a = A[i - 1], b = A[i], c = B[i - 1], d = B[i]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; tris.push(a, b, d, a, d, c); }
    }
    const hash = new Map();
    for (let t = 0; t < tris.length; t += 3) {
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { const v = S[tris[t + k] * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
      for (let x = Math.floor(lo[0] / cell); x <= Math.floor(hi[0] / cell); x++) for (let y = Math.floor(lo[1] / cell); y <= Math.floor(hi[1] / cell); y++) for (let z = Math.floor(lo[2] / cell); z <= Math.floor(hi[2] / cell); z++) {
        const kk = (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512); (hash.get(kk) || hash.set(kk, []).get(kk)).push(t);
      }
    }
    const hits = (p, q) => {
      const seen = new Set(), n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / (cell * 0.5)));
      for (let s2 = 0; s2 <= n; s2++) {
        const f = s2 / n, cand = hash.get(key(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f));
        if (!cand) continue;
        for (const t of cand) { if (seen.has(t)) continue; seen.add(t); const u = segTri(p[0], p[1], p[2], q[0], q[1], q[2], S, tris[t], tris[t + 1], tris[t + 2]); if (u >= 0) return u; }
      }
      return -1;
    };
    // the bones themselves — the thigh from GROIN on: within it the leg comes out of the body (it crosses the torso's own
    // skin there too, in a seated pose), which no garment can or should cover
    for (const sd of ['L', 'R']) {
      const J = joints[sd];
      for (let b = 0; b < 3; b++) {
        let A = J[b];
        if (b === 0) { const ab = J[1].clone().sub(J[0]), l = ab.length(); if (l <= groin) continue; A = J[0].clone().addScaledVector(ab, groin / l); }
        const P0 = J[b + 1].toArray(), P1 = A.toArray(), u = hits(P0, P1);
        // (a knee raised above the hip — seated cross-legged — leaves the cloth at the waist, above where any skirt hangs)
        if (u >= 0 && P0[1] + (P1[1] - P0[1]) * u < hipY.value - 0.04) res.push({ v: -1, bone: sd + b, skirt: sg.name, d: 0.05 });
      }
    }
    for (const v of legVerts) {
      const p = [S[v * 3], S[v * 3 + 1], S[v * 3 + 2]];
      if (p[1] > hipY.value) continue;
      const side = /L$/.test(names[v]) ? 'L' : 'R', J = joints[side];
      let best = null, bd = Infinity, nearHip = false;
      // its own bone, by where it sat in the bind pose (a shin tucked under a thigh is still a shin)
      const yb = bindY[v], own = yb > restJ[side][1] ? 0 : yb > restJ[side][2] ? 1 : 2;
      for (let b = own; b <= own; b++) {
        const A = J[b].toArray(), B = J[b + 1].toArray(), ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
        const tt = Math.max(0, Math.min(1, ((p[0] - A[0]) * ab[0] + (p[1] - A[1]) * ab[1] + (p[2] - A[2]) * ab[2]) / l2));
        const c = [A[0] + ab[0] * tt, A[1] + ab[1] * tt, A[2] + ab[2] * tt], d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
        if (d < bd) { bd = d; best = c; nearHip = b === 0 && tt * Math.sqrt(l2) < groin; }
      }
      if (bd < tol || nearHip) continue;
      // the vertex end pulled in by the tolerance
      const k2 = tol / bd, p2 = [p[0] + (best[0] - p[0]) * k2, p[1] + (best[1] - p[1]) * k2, p[2] + (best[2] - p[2]) * k2];
      const u = hits(p2, best);
      if (u >= 0 && p2[1] + (best[1] - p2[1]) * u < hipY.value - 0.04) res.push({ v, skirt: sg.name, d: tol + u * (bd - tol), dbg: globalThis.__skirtDbg ? { p: p.map(x => +x.toFixed(3)), bone: best.map(x => +x.toFixed(3)), hip: joints[side][0].toArray().map(x => +x.toFixed(3)) } : null });   // (crossing at the waist: see above)
    }
  }
  return res;
}

/**
 * Build `look` and measure it in `clips` at `samples` points through each clip. Returns { layer: worst list, skirt: worst
 * list, pairs, stats } — each worst entry { clip, t, inner, garment, depth }.
 */
export async function measureLook(look, { clips = ['idle', 'walk', 'run', 'attack', 'cast', 'jump'], samples = [0.12, 0.37, 0.62, 0.87], tol = TOL } = {}) {
  globalThis.__kestrelGrid = true;
  let actor;
  try { actor = await createKestrelCharacter(look, { anims: ['idle', ...clips] }); }
  finally { globalThis.__kestrelGrid = false; }
  const mesh = actor.group.getObjectByName('kestrel-lod0');
  const g = mesh.geometry, info = vertexInfo(g);
  const pairs = layerPairs(g, info);
  const grids = skirtGrids(info);
  const nBody = g.userData.kestrelGrid.bodyVertices ?? g.attributes.position.count;
  const legVerts = []; for (let v = 0; v < nBody; v++) if (info.name[v] && LEGISH.test(info.name[v])) legVerts.push(v);
  const S = new Float32Array(g.attributes.position.count * 3);
  const bindY = (v => v.filter((_, i) => i % 3 === 1))(Array.from(g.attributes.position.array));
  const restJ = {}; for (const sd of ['L', 'R']) restJ[sd] = ['leg', 'knee', 'foot'].map(b => actor.group.getObjectByName(b + sd).userData.world[1]);
  const hips = actor.group.getObjectByName('hips'), skirt0 = actor.group.getObjectByName('skirt0');
  const worstL = [], worstS = [];
  let maxL = -1, maxS = -1, countL = 0, countS = 0;
  for (const clip of clips) {
    actor.setAnim(clip, 0, true); actor.update(0.001);
    const dur = actor.clipDuration();
    for (const f of samples) {
      actor.freeze(f * dur); actor.update(0.001);
      actor.group.updateMatrixWorld(true);
      skin(mesh, S);
      const dl = layerDepths(pairs, S);
      for (let k = 0; k < dl.length; k++) if (dl[k] > tol) { countL++; if (dl[k] > maxL) maxL = dl[k]; if (worstL.length < 400) worstL.push({ clip, t: f, inner: pairs[k].inner, garment: pairs[k].g, depth: +dl[k].toFixed(4), dbg: globalThis.__skirtDbg ? { v: pairs[k].v, bind: [0, 1, 2].map(c => +g.attributes.position.array[pairs[k].v * 3 + c].toFixed(3)), dist: +pairs[k].dist.toFixed(4), meta: info.gi[pairs[k].v] + ',' + info.gj[pairs[k].v], tri: pairs[k].tri.map(t => info.gi[t] + ',' + info.gj[t]) } : null }); }
      if (grids.length && skirt0) {
        const joints = {};
        for (const sd of ['L', 'R']) joints[sd] = ['leg', 'knee', 'foot', 'toe'].map(b => actor.group.getObjectByName(b + sd).getWorldPosition(new THREE.Vector3()));
        const hipY = { value: (joints.L[0].y + joints.R[0].y) / 2 };
        // the groin (where the leg comes out of the body) and the waist margin, in this body's own size
        const scale = actor.metrics().height / 1.75;
        for (const r of skirtDepths(grids, legVerts, S, joints, info.name, tol, { value: hipY.value + 0.04 - 0.06 * scale }, 0.22 * scale, bindY, restJ)) if (r.d > tol) { countS++; if (r.d > maxS) maxS = r.d; if (worstS.length < 400) worstS.push({ clip, t: f, inner: r.v >= 0 ? info.name[r.v] : 'bone' + r.bone, garment: r.skirt, depth: +r.d.toFixed(4), dbg: r.dbg }); }
      }
    }
    actor.freeze(null);
  }
  const stats = actor.stats();
  actor.dispose();
  worstL.sort((a, b) => b.depth - a.depth); worstS.sort((a, b) => b.depth - a.depth);
  return { layer: worstL, skirt: worstS, maxLayer: maxL, maxSkirt: maxS, countLayer: countL, countSkirt: countS, pairs: pairs.length, skirtGrids: grids.length, legVerts: legVerts.length, stats };
}


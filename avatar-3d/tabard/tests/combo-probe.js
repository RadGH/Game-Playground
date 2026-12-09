// O18 combo sweep — the in-page measures for tests/qa-combos.mjs (a browser module: the dressing room imports it).
//
// One character wears a combination (cape / cloak, long hair, a hair extra, a quiver or a weapon on the back, a head
// item open or closed, a beard, a scarf, shoulder pieces). At one moment of a clip, every worn PART is snapshotted in
// world space (the hair layer split into head hair / beard / extras; each prop holder; the cape's cloth; the body for
// support), then every pair of parts is measured:
//   through  — the qa-hair rule generalised: a ray from inside the character (the skull's middle near the head, else the
//              nearest point of the spine line pelvis → head) to each point of A; a point past B's last surface on that
//              ray is a candidate, and an edge of A from it that passes THROUGH a triangle of B is a real crossing (an
//              edge going round B's rim is not). Its depth is the SMALLER side of that edge: how far one end is past B
//              against how far the other end is under B (a piece lying over B with one edge dipping into it counts the dip,
//              not its whole height). Both ways (A through B, B through A); `mm` = the larger.
//   flicker  — z-fighting: points of A within FLICK_MM of a triangle of B that faces the same way (|cos| > 0.9).
//   gap      — a cape's standoff: from each cape point inward to the first surface under it (body or any other part).
//   stretch  — swinging meshes (hair, cloth): the longest edge of a triangle over its length at rest.
//   holes    — the hair layer's blanked swinging triangles (trimmed this frame).
import * as THREE from 'three';

export const FLICK_MM = 0.6;
const CELL = 0.04;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

// ---------------------------------------------------------------------------------------------------------- parts
/** The worn parts of actor `a` at this moment, in world space. D = window.__tabard.data. */
export function snapshot(a, D, { withBody = true } = {}) {
  a.group.updateMatrixWorld(true);
  const parts = [];
  const worn = a.worn, slotOf = new Map();
  for (const [slot, id] of Object.entries(worn)) {
    const it = D.items.items[id]; if (!it) continue;
    for (const pid of [].concat(it.attach || [])) slotOf.set(pid, slot);
    if (it.fal) slotOf.set('fal:' + it.fal, slot);
  }
  // the body (support for gaps; never a crossing partner)
  if (withBody) {
    a.group.traverse(o => {
      if (!o.isSkinnedMesh || o.name === 'face_layer' || !visible(o, a.group)) return;
      parts.push(meshPart(o, o.name.startsWith('geo_') ? 'body:' + o.name : 'body', 'body', { skinned: true }));
    });
  }
  // the hair layer: head hair / beard / extras
  const H = a.layers.hair, hm = H?.mesh;
  if (hm && visible(hm, a.group)) {
    const n = hm.geometry.attributes.position.count, br = hm.userData.beardRange || [], dy = hm.userData.dyed || [];
    const inR = (rs, i) => rs.some(([s, e]) => i >= s && i < e);
    const kindOf = new Uint8Array(n);   // 0 hair 1 beard 2 extra
    for (let i = 0; i < n; i++) kindOf[i] = inR(br, i) ? 1 : inR(dy, i) ? 2 : 0;
    const col = hm.geometry.attributes.color;
    for (const [k, name] of [[0, 'hair'], [1, 'beard'], [2, 'extra']]) {
      const p = meshPart(hm, name, name, { keep: i => kindOf[i] === k && (!col || col.itemSize < 4 || col.getW(i) >= 0.6) });
      if (p.tri.length) parts.push(p);
    }
  }
  // every prop holder (a cape's cloth, its rigid cowl / fur roll, a quiver, shoulder pieces, a scarf, the head item…)
  a.group.traverse(o => {
    if (!o.isGroup || !o.name.includes('@') || o.parent?.isBone !== true) return;
    if (!visible(o, a.group)) return;
    const pid = o.name.split('@')[0].split(':')[0] === 'fal' ? o.name.split('@')[0] : o.name.split('@')[0];
    const slot = slotOf.get(pid) || slotOf.get(pid.replace(/:(front|back)$/, '')) || '?';
    const bone = o.parent.name;
    let cls = slot;
    if (slot === 'mainhand' || slot === 'offhand') {
      if (/^(spine|pelvis)/.test(bone) || /quiver/.test(pid)) cls = 'backgear';
      else return;   // held in a hand: not part of this sweep
    }
    const ms = []; o.traverse(m => { if (m.isMesh && visible(m, a.group)) ms.push(m); });
    const rigid = [], cloth = [];
    for (const m of ms) ((m.userData.clothSrc && m.name !== 'rigid' && m.parent?.name !== 'rigid') ? cloth : rigid).push(m);
    if (cloth.length) parts.push(merge(cloth.map(m => meshPart(m, pid + ':cloth', cls, {})), pid + ':cloth', cls, true));
    if (rigid.length) parts.push(merge(rigid.map(m => meshPart(m, pid, cls, {})), pid + (cloth.length ? ':rigid' : ''), cls, false));
  });
  for (const p of parts) p.box = boxOf(p);
  return parts;
}
function visible(o, top) { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === top) break; } return true; }

function meshPart(m, name, cls, { skinned = false, keep = null }) {
  const g = m.geometry, pos = g.attributes.position, n = pos.count;
  const P = new Float32Array(n * 3), use = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (keep && !keep(i)) continue;
    use[i] = 1;
    if (skinned) m.getVertexPosition(i, _v); else _v.fromBufferAttribute(pos, i);
    _v.applyMatrix4(m.matrixWorld); P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z;
  }
  const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i), tri = [];
  let holes = 0;
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a === b || b === c || a === c) { if (use[a]) holes++; continue; }   // a blanked (trimmed) swinging triangle
    if (use[a] && use[b] && use[c]) tri.push(a, b, c);
  }
  // rest lengths for the stretch measure: the hair's own rest (taken when the layer was built) / the modelled cloth sheet
  let rest = null;
  const src = m.userData.clothSrc || m.userData.__restPos;
  if (src) rest = src.attributes ? src.attributes.position.array : src;
  return { name, cls, P, use, tri: Uint32Array.from(tri), holes, rest, local: rest ? Float32Array.from(pos.array) : null, mesh: m };
}
function merge(list, name, cls, cloth) {
  if (list.length === 1) return Object.assign(list[0], { name, cls, cloth });
  let n = 0; for (const p of list) n += p.use.length;
  const P = new Float32Array(n * 3), use = new Uint8Array(n), tri = []; let o = 0, holes = 0;
  for (const p of list) { P.set(p.P, o * 3); use.set(p.use, o); for (const i of p.tri) tri.push(i + o); o += p.use.length; holes += p.holes; }
  return { name, cls, cloth, P, use, tri: Uint32Array.from(tri), holes, parts: list };
}
function boxOf(p) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.use.length; i++) if (p.use[i]) for (let k = 0; k < 3; k++) { const x = p.P[i * 3 + k]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; }
  return b;
}
const near = (b, x, y, z, e) => x >= b[0] - e && x <= b[3] + e && y >= b[1] - e && y <= b[4] + e && z >= b[2] - e && z <= b[5] + e;
const overlap = (a, b, e) => a[0] - e <= b[3] && b[0] - e <= a[3] && a[1] - e <= b[4] && b[1] - e <= a[4] && a[2] - e <= b[5] && b[2] - e <= a[5];

// ---------------------------------------------------------------------------------------------------------- grid
function grid(p) {
  if (p.grid) return p.grid;
  const map = new Map(), P = p.P, t = p.tri;
  for (let k = 0; k < t.length; k += 3) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let e = 0; e < 3; e++) { const i = t[k + e] * 3; x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const key = cellKey(x, y, z); let l = map.get(key); if (!l) map.set(key, l = []); l.push(k);
    }
  }
  p.grid = { map, stamp: new Uint32Array(t.length / 3 + 1), gen: 1 };
  return p.grid;
}
const cellKey = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
/** every triangle (index k into p.tri) whose cells the segment a→b passes (3D DDA over the grid) */
function along(p, ax, ay, az, bx, by, bz, fn) {
  const G = grid(p); const gen = ++G.gen;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let x = Math.floor(ax / CELL), y = Math.floor(ay / CELL), z = Math.floor(az / CELL);
  const X = Math.floor(bx / CELL), Y = Math.floor(by / CELL), Z = Math.floor(bz / CELL);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = sx ? Math.abs(CELL / dx) : Infinity, tdy = sy ? Math.abs(CELL / dy) : Infinity, tdz = sz ? Math.abs(CELL / dz) : Infinity;
  let tx = sx ? ((sx > 0 ? (x + 1) * CELL - ax : ax - x * CELL) / Math.abs(dx)) : Infinity;
  let ty = sy ? ((sy > 0 ? (y + 1) * CELL - ay : ay - y * CELL) / Math.abs(dy)) : Infinity;
  let tz = sz ? ((sz > 0 ? (z + 1) * CELL - az : az - z * CELL) / Math.abs(dz)) : Infinity;
  for (let guard = 0; guard < 400; guard++) {
    const l = G.map.get(cellKey(x, y, z));
    if (l) for (const k of l) { const s = k / 3; if (G.stamp[s] !== gen) { G.stamp[s] = gen; fn(k); } }
    if (x === X && y === Y && z === Z) break;
    if (tx <= ty && tx <= tz) { x += sx; tx += tdx; } else if (ty <= tz) { y += sy; ty += tdy; } else { z += sz; tz += tdz; }
    if (Math.min(tx, ty, tz) > 1 + 1e-9 && x === X && y === Y && z === Z) { const l2 = G.map.get(cellKey(x, y, z)); if (l2) for (const k of l2) { const s = k / 3; if (G.stamp[s] !== gen) { G.stamp[s] = gen; fn(k); } } break; }
  }
}
// Möller–Trumbore, both faces: t along (d) or -1
function rayTri(P, k0, k1, k2, ox, oy, oz, dx, dy, dz) {
  const ax = P[k0], ay = P[k0 + 1], az = P[k0 + 2];
  const e1x = P[k1] - ax, e1y = P[k1 + 1] - ay, e1z = P[k1 + 2] - az, e2x = P[k2] - ax, e2y = P[k2 + 1] - ay, e2z = P[k2 + 2] - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

// ---------------------------------------------------------------------------------------------------------- frame
/** The inside of the character this moment: the skull's middle + its reach, and the spine line. */
export function frame(a) {
  const H = a.layers.hair, sh = H?._shape;
  const skull = new THREE.Vector3();
  if (sh) skull.applyMatrix4(_m.copy(a.bones.Head.matrixWorld).multiply(sh.M)); else a.bones.Head.getWorldPosition(skull);
  const line = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map(n => a.bones[n]).filter(Boolean).map(b => b.getWorldPosition(new THREE.Vector3()));
  return { skull: [skull.x, skull.y, skull.z], skullR: 0.135, line: line.map(v => [v.x, v.y, v.z]) };
}
function refPoint(F, x, y, z, out) {
  const s = F.skull;
  if (Math.hypot(x - s[0], y - s[1], z - s[2]) < F.skullR) { out[0] = s[0]; out[1] = s[1]; out[2] = s[2]; return out; }
  let best = Infinity;
  for (let i = 0; i + 1 < F.line.length; i++) {
    const A = F.line[i], B = F.line[i + 1], ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2];
    const t = Math.max(0, Math.min(1, ((x - A[0]) * ex + (y - A[1]) * ey + (z - A[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1)));
    const qx = A[0] + ex * t, qy = A[1] + ey * t, qz = A[2] + ez * t, d = (x - qx) ** 2 + (y - qy) ** 2 + (z - qz) ** 2;
    if (d < best) { best = d; out[0] = qx; out[1] = qy; out[2] = qz; }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------- measures
const REACH = 0.06;   // an edge crossing B has a corner within this of B's box
// O19 (2026-12-08): how far beyond a point to look for B's next surface ("under B by"). The old search stopped at REACH and
// a point with nothing beyond it read as under B by 1e9, so an edge with one end just inside a guard's hollow and the
// other end OUTSIDE (not under anything) counted the far end's 200 mm "past" in full: every cape beside a shoulder guard
// read 150-200 mm through it while the cape only tucked 1-20 mm behind the rim. Now an end with nothing beyond it is
// not under B (that side counts 0), and the search reaches 30 cm so a point deep inside a thick piece still counts.
const UNDER_REACH = 0.3;
/** A's points past B (mm) where an edge of A goes through B. { mm, edges, at: [x,y,z] } */
export function through(A, B, F) {
  if (!overlap(A.box, B.box, REACH)) return { mm: 0, edges: 0 };
  const PA = A.P, PB = B.P, tb = B.tri, n = A.use.length, past = new Float32Array(n), under = new Float32Array(n).fill(1e9), C = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (!A.use[i]) continue;
    const x = PA[i * 3], y = PA[i * 3 + 1], z = PA[i * 3 + 2];
    if (!near(B.box, x, y, z, REACH)) continue;
    refPoint(F, x, y, z, C);
    const dx = x - C[0], dy = y - C[1], dz = z - C[2], L = Math.hypot(dx, dy, dz); if (L < 1e-6) continue;
    let last = -1, next = Infinity;   // B's last surface before the point, its first one after (within REACH)
    const Lr = L + UNDER_REACH, ex = C[0] + dx / L * Lr, ey = C[1] + dy / L * Lr, ez = C[2] + dz / L * Lr;
    along(B, C[0], C[1], C[2], ex, ey, ez, k => { const t = rayTri(PB, tb[k] * 3, tb[k + 1] * 3, tb[k + 2] * 3, C[0], C[1], C[2], dx / L, dy / L, dz / L); if (t > 0 && t < L && t > last) last = t; if (t >= L && t < next) next = t; });
    if (last > 0) past[i] = (L - last) * 1000;
    if (next < Infinity) under[i] = (next - L) * 1000;
  }
  const ta = A.tri, seen = new Set(); let worst = 0, edges = 0, at = null;
  for (let k = 0; k < ta.length; k += 3) for (let e = 0; e < 3; e++) {
    const i = ta[k + e], j = ta[k + (e + 1) % 3];
    if (!(past[i] > 0.5 || past[j] > 0.5)) continue;
    const key = i < j ? i * 4194304 + j : j * 4194304 + i; if (seen.has(key)) continue; seen.add(key);
    const ax = PA[i * 3], ay = PA[i * 3 + 1], az = PA[i * 3 + 2], dx = PA[j * 3] - ax, dy = PA[j * 3 + 1] - ay, dz = PA[j * 3 + 2] - az, L = Math.hypot(dx, dy, dz);
    if (L < 1e-6) continue;
    let hit = false;
    along(B, ax, ay, az, ax + dx, ay + dy, az + dz, kk => { if (!hit) { const t = rayTri(PB, tb[kk] * 3, tb[kk + 1] * 3, tb[kk + 2] * 3, ax, ay, az, dx / L, dy / L, dz / L); if (t >= 0 && t <= L) hit = true; } });
    // the edge pokes through B: the part that shows is its SMALLER side — how far one end is past B against how far the
    // other is under it (a piece lying over B with one edge dipping in counts the dip, not its whole height)
    if (hit) { edges++; const a1 = under[j] < 1e8 ? Math.min(past[i], under[j]) : 0, a2 = under[i] < 1e8 ? Math.min(past[j], under[i]) : 0, mm = Math.max(a1, a2), w = a1 >= a2 ? i : j; if (mm > worst) { worst = mm; at = [PA[w * 3], PA[w * 3 + 1], PA[w * 3 + 2]]; } if (F.hits && mm > 3) F.hits.push({ a: A.name, b: B.name, mm, p: [PA[w * 3], PA[w * 3 + 1], PA[w * 3 + 2]], L, pi: past[i], pj: past[j], ui: under[i], uj: under[j] }); }   // F.hits: every crossing (debug pictures)
  }
  return { mm: worst, edges, at };
}
/** both ways (each already the smaller side of its crossing edges): mm = the larger of the two, big = the same */
export function crossing(A, B, F) {
  const ab = through(A, B, F); if (!ab.edges) return { mm: 0, big: 0, edges: 0 };
  const ba = through(B, A, F);
  const w = ba.edges && ba.mm > ab.mm ? ba : ab;
  return { mm: w.mm, big: w.mm, edges: ab.edges + ba.edges, at: w.at, outer: null };
}
/** z-fighting: A's points within FLICK_MM of a B triangle facing the same way */
export function flicker(A, B) {
  if (!overlap(A.box, B.box, 0.002)) return 0;
  const PA = A.P, PB = B.P, tb = B.tri, N = normals(A), e = FLICK_MM / 1000;
  let n = 0;
  for (let i = 0; i < A.use.length; i++) {
    if (!A.use[i]) continue;
    const x = PA[i * 3], y = PA[i * 3 + 1], z = PA[i * 3 + 2];
    if (!near(B.box, x, y, z, 0.002)) continue;
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; if (!nx && !ny && !nz) continue;
    let hit = false;
    along(B, x - nx * e, y - ny * e, z - nz * e, x + nx * e, y + ny * e, z + nz * e, k => {
      if (hit) return;
      const t = rayTri(PB, tb[k] * 3, tb[k + 1] * 3, tb[k + 2] * 3, x - nx * e, y - ny * e, z - nz * e, nx, ny, nz);
      if (t < 0 || t > 2 * e) return;
      const c = triNormalDot(PB, tb[k] * 3, tb[k + 1] * 3, tb[k + 2] * 3, nx, ny, nz); if (Math.abs(c) > 0.9) hit = true;
    });
    if (hit) n++;
  }
  return n;
}
function triNormalDot(P, a, b, c, nx, ny, nz) {
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return (x * nx + y * ny + z * nz) / l;
}
function normals(p) {
  if (p.N) return p.N;
  const N = new Float32Array(p.P.length), P = p.P, t = p.tri;
  for (let k = 0; k < t.length; k += 3) {
    const a = t[k] * 3, b = t[k + 1] * 3, c = t[k + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } }
  return (p.N = N);
}
/** A cape's standoff (mm): from each cloth point inward (toward the spine line) to the first surface of any other part.
 *  { p50, p90 } over the points that have something under them within 30 cm. */
export function standoff(A, others, F) {
  const PA = A.P, C = [0, 0, 0], d = [];
  for (let i = 0; i < A.use.length; i += 2) {
    if (!A.use[i]) continue;
    const x = PA[i * 3], y = PA[i * 3 + 1], z = PA[i * 3 + 2];
    refPoint(F, x, y, z, C);
    const dx = C[0] - x, dy = C[1] - y, dz = C[2] - z, L = Math.hypot(dx, dy, dz); if (L < 1e-4) continue;
    let best = Infinity;
    for (const B of others) {
      if (!near(B.box, x, y, z, 0.3)) continue;
      const PB = B.P, tb = B.tri;
      along(B, x, y, z, C[0], C[1], C[2], k => { const t = rayTri(PB, tb[k] * 3, tb[k + 1] * 3, tb[k + 2] * 3, x, y, z, dx / L, dy / L, dz / L); if (t > 0 && t < best) best = t; });
    }
    if (best < 0.3) d.push(best * 1000);
  }
  d.sort((a, b) => a - b);
  return { p50: d.length ? d[Math.floor(d.length * 0.5)] : 0, p90: d.length ? d[Math.floor(d.length * 0.9)] : 0, n: d.length };
}
/** the longest edge of any triangle over its rest length (swinging meshes only) */
export function stretch(p) {
  const list = p.parts || [p]; let worst = 1, n = 0;
  for (const q of list) {
    if (!q.rest || !q.local) continue;
    const R = q.rest, L = q.local, t = q.tri;
    for (let k = 0; k < t.length; k += 3) for (let e = 0; e < 3; e++) {
      const i = t[k + e] * 3, j = t[k + (e + 1) % 3] * 3;
      const r = Math.hypot(R[i] - R[j], R[i + 1] - R[j + 1], R[i + 2] - R[j + 2]); if (r < 0.004) continue;
      const l = Math.hypot(L[i] - L[j], L[i + 1] - L[j + 1], L[i + 2] - L[j + 2]), s = l / r;
      if (s > worst) worst = s; if (s > 1.6) n++;
    }
  }
  return { worst, n };
}
/** extras (ribbon, beads…) off the hair / head: the farthest extra point from any hair or head-item point (mm) */
export function extraGap(E, supports) {
  let worst = 0;
  const pts = []; for (const S of supports) for (let i = 0; i < S.use.length; i++) if (S.use[i]) pts.push(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]);
  const map = new Map(); const c = 0.02;
  for (let i = 0; i < pts.length; i += 3) { const k = cellKey(Math.floor(pts[i] / c), Math.floor(pts[i + 1] / c), Math.floor(pts[i + 2] / c)); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
  for (let i = 0; i < E.use.length; i += 3) {
    if (!E.use[i]) continue;
    const x = E.P[i * 3], y = E.P[i * 3 + 1], z = E.P[i * 3 + 2], cx = Math.floor(x / c), cy = Math.floor(y / c), cz = Math.floor(z / c);
    let best = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
      const l = map.get(cellKey(cx + a, cy + b, cz + d)); if (l) for (const q of l) best = Math.min(best, Math.hypot(pts[q] - x, pts[q + 1] - y, pts[q + 2] - z));
    }
    if (best === Infinity) best = 2 * c * 1000 / 1000;
    worst = Math.max(worst, best);
  }
  return worst * 1000;
}

/** Everything for one moment: crossings + flicker between every pair of parts (not the body), the cape's standoff,
 *  stretch, the hair's holes. Returns a compact row. */
export function measure(a, D, opts = {}) {
  const F = frame(a), parts = snapshot(a, D, { withBody: false }); if (opts.hits) F.hits = opts.hits;   // debug: every crossing edge
  if (parts.some(p => p.cloth || p.cls === 'hair')) parts.unshift(...snapshot(a, D, { withBody: true }).filter(p => p.cls === 'body'));
  const body = parts.filter(p => p.cls === 'body'), worn = parts.filter(p => p.cls !== 'body');
  const pairs = [];
  for (let i = 0; i < worn.length; i++) for (let j = i + 1; j < worn.length; j++) {
    const A = worn[i], B = worn[j];
    if (A.cls === B.cls && A.name.split(':')[0] === B.name.split(':')[0] && A.cls !== 'hair' && A.cls !== 'beard' && A.cls !== 'extra') continue;   // a cape's cloth and its own cowl
    if ((A.cls === 'hair' || A.cls === 'beard' || A.cls === 'extra') && (B.cls === 'hair' || B.cls === 'beard' || B.cls === 'extra')) continue;   // one mesh
    if ((A.cls === 'head' && ['hair', 'beard', 'extra'].includes(B.cls)) || (B.cls === 'head' && ['hair', 'beard', 'extra'].includes(A.cls))) continue;   // qa-hair / qa-beard own these
    const c = crossing(A, B, F), fl = opts.flicker === false ? 0 : flicker(A, B) + flicker(B, A);
    if (c.edges || fl) pairs.push({ a: A.name, ac: A.cls, b: B.name, bc: B.cls, mm: +c.mm.toFixed(1), big: +c.big.toFixed(1), edges: c.edges, flick: fl, at: c.at?.map(v => +v.toFixed(3)), outer: c.outer });
  }
  // body through worn parts (the swinging parts only: hair / cloth — the rigid props have their own checks)
  for (const A of worn) if (A.cloth || A.cls === 'hair') for (const Bd of body) {
    const t = through(Bd, A, F); if (t.edges) pairs.push({ a: Bd.name, ac: 'body', b: A.name, bc: A.cls, mm: +t.mm.toFixed(1), big: +t.mm.toFixed(1), edges: t.edges, flick: 0, at: t.at?.map(v => +v.toFixed(3)), dir: 'body-out' });
  }
  const capes = worn.filter(p => p.cloth && p.cls === 'back');
  const gap = capes.length ? standoff(capes[0], parts.filter(p => p !== capes[0] && p.cls !== 'head' && !(p.cls === 'back' && p.name.split(':')[0] === capes[0].name.split(':')[0])), F) : null;
  const st = {}; for (const p of worn) if (p.cloth || p.cls === 'hair' || p.cls === 'beard') { const s = stretch(p); if (s.worst > 1) st[p.name] = { worst: +s.worst.toFixed(2), n: s.n }; }
  const ex = worn.find(p => p.cls === 'extra'), hairP = worn.filter(p => p.cls === 'hair' || p.cls === 'head');
  const exGap = ex && hairP.length ? +extraGap(ex, hairP.concat(body)).toFixed(1) : null;
  const holes = worn.filter(p => p.cls === 'hair' || p.cls === 'beard').reduce((s, p) => s + p.holes, 0);
  return { pairs, gap: gap && { p50: +gap.p50.toFixed(0), p90: +gap.p90.toFixed(0) }, stretch: st, extraGap: exGap, holes, parts: worn.map(p => p.name) };
}

/** Keep the hair layer's rest shape (bone-local positions as built) for the stretch measure. */
export function keepRest(a) {
  const m = a.layers.hair?.mesh; if (!m) return;
  if (m.userData.__restFor !== m.geometry.uuid) { m.userData.__restPos = Float32Array.from(m.geometry.attributes.position.array); m.userData.__restFor = m.geometry.uuid; }
}

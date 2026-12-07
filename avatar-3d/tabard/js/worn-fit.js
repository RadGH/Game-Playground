// O18 (2026-12-07): the worn pieces as simple shapes, so the swinging layers keep out of each other.
//
// Every per-item check passes alone, but a combo sweep (tests/qa-combos.mjs) found the swinging layers passing through
// the RIGID pieces worn with them: a cape through a quiver or a weapon sheathed on the back, long hair and beards
// through shoulder guards, the scarf, a quiver and a hooded cloak's cowl. The cape already slid over shoulder guards
// (spheres, tabard.js shoulderSpheres); this generalises it. Each rigid worn piece near the body is fitted ONCE (in its
// holder's own frame, cached per holder) to a capsule (long things: a quiver, a staff, a sword, a bow) or to a few
// spheres (round things: a cowl + lowered hood, a scarf round the neck, a pauldron), and each frame those shapes are
// placed in the world and handed to the cape cloth and the hair layer as extra colliders (js/cloth.js collide()).
//
//   fitShapes(holder)  -> [{ a: Vector3, b?: Vector3, r }] in the holder's frame
//   placeShapes(holder, shapes, out)   pushes { a: [x,y,z], b?: [x,y,z], r } in world space onto `out`
//
// window.__tabardO18Off = 1 turns the O18 rules off (before pictures / numbers).
import * as THREE from 'three';

export const o18Off = () => !!globalThis.__tabardO18Off;
const cache = new WeakMap();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** The holder's meshes' points in the holder's frame (a few hundred are plenty: every k-th). */
function pointsOf(holder) {
  holder.updateWorldMatrix(true, true);
  const inv = holder.matrixWorld.clone().invert(), pts = [];
  holder.traverse(m => {
    if (!m.isMesh || m.userData.clothSrc && m.name !== 'rigid' && m.parent?.name !== 'rigid') return;   // a cape's cloth is not rigid
    const rel = inv.clone().multiply(m.matrixWorld), pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 600));
    for (let i = 0; i < pos.count; i += step) pts.push(_v.fromBufferAttribute(pos, i).applyMatrix4(rel).clone());
  });
  return pts;
}

/** The main axis of a point cloud (power iteration on the covariance) + its centre and the variances along / across. */
function axisOf(pts) {
  const c = new THREE.Vector3(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
  const C = [0, 0, 0, 0, 0, 0];   // xx xy xz yy yz zz
  for (const p of pts) { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
  let d = new THREE.Vector3(1, 0.7, 0.3).normalize();
  for (let i = 0; i < 40; i++) d = new THREE.Vector3(C[0] * d.x + C[1] * d.y + C[2] * d.z, C[1] * d.x + C[3] * d.y + C[4] * d.z, C[2] * d.x + C[4] * d.y + C[5] * d.z).normalize();
  let along = 0, across = 0;
  for (const p of pts) { const t = _w.subVectors(p, c).dot(d); along += t * t; across += _w.lengthSq() - t * t; }
  return { c, d, along: along / pts.length, across: across / pts.length / 2 };
}
const pct = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * f)))]; };

/**
 * Fit a rigid worn piece. kind: 'auto' (long → capsule, else spheres), 'capsule', 'spheres'. opts.k: spheres wanted.
 * The capsule runs between the 4th and 96th percentile along the main axis; its radius is the 80th percentile of the
 * distance from the axis (so arrows' feathers or a sword's guard do not blow it up). Spheres: k-means on the points,
 * radius = the 85th percentile of each group's distance to its middle.
 */
export function fitShapes(holder, kind = 'auto', opts = {}) {
  const key = kind + (opts.k || '');
  let rec = cache.get(holder);
  const sig = []; holder.traverse(m => { if (m.isMesh) sig.push(m.geometry.uuid); });
  const s = sig.join(',') + key;
  if (rec && rec.sig === s) return rec.shapes;
  const pts = pointsOf(holder); let shapes = [];
  if (pts.length >= 8) {
    const ax = axisOf(pts), long = ax.along > 6 * ax.across;
    if (kind === 'capsule' || (kind === 'auto' && long)) {
      const ts = pts.map(p => _w.subVectors(p, ax.c).dot(ax.d)), t0 = pct(ts, 0.04), t1 = pct(ts, 0.96);
      const rs = pts.map((p, i) => _w.subVectors(p, ax.c).addScaledVector(ax.d, -ts[i]).length());
      const r = pct(rs, 0.8);
      shapes = [{ a: ax.c.clone().addScaledVector(ax.d, t0 + r * 0.5), b: ax.c.clone().addScaledVector(ax.d, t1 - r * 0.5), r }];
    } else {
      const k = Math.max(1, Math.min(6, opts.k || 3));
      // k-means, seeded along the main axis (the same fit every time)
      const ts = pts.map(p => _w.subVectors(p, ax.c).dot(ax.d)), lo = Math.min(...ts), hi = Math.max(...ts);
      let cs = Array.from({ length: k }, (_, i) => ax.c.clone().addScaledVector(ax.d, lo + (hi - lo) * (i + 0.5) / k));
      let grp = new Int32Array(pts.length);
      for (let it = 0; it < 12; it++) {
        pts.forEach((p, i) => { let b = 0, bd = Infinity; cs.forEach((c, j) => { const dd = p.distanceToSquared(c); if (dd < bd) { bd = dd; b = j; } }); grp[i] = b; });
        cs = cs.map((c, j) => { const m = new THREE.Vector3(); let n = 0; pts.forEach((p, i) => { if (grp[i] === j) { m.add(p); n++; } }); return n ? m.multiplyScalar(1 / n) : c; });
      }
      shapes = cs.map((c, j) => { const ds = []; pts.forEach((p, i) => { if (grp[i] === j) ds.push(p.distanceTo(c)); }); return ds.length > 3 ? { a: c, r: pct(ds, 0.85) * (opts.shrink ?? 1) } : null; }).filter(Boolean);
    }
  }
  cache.set(holder, { sig: s, shapes });
  return shapes;
}

/** Place a holder's shapes in the world (this frame) onto `out` as cloth.js colliders { a, b?, r }. */
export function placeShapes(holder, shapes, out, grow = 0) {
  const M = holder.matrixWorld, sc = M.getMaxScaleOnAxis();
  const rec = cache.get(holder), placed = rec ? (rec.placed ||= []) : [];   // reused every frame (no garbage in a crowd)
  shapes.forEach((s, i) => {
    const c = placed[i] || (placed[i] = { a: [0, 0, 0], r: 0, o18: true, tight: true, owner: holder });   // tight: cloth.js keeps only a small margin off it
    _v.copy(s.a).applyMatrix4(M); c.a[0] = _v.x; c.a[1] = _v.y; c.a[2] = _v.z; c.r = s.r * sc + grow;
    if (s.b) { _w.copy(s.b).applyMatrix4(M); c.b ||= [0, 0, 0]; c.b[0] = _w.x; c.b[1] = _w.y; c.b[2] = _w.z; } else delete c.b;
    out.push(c);
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ rigid stacking
// A rigid piece worn OVER another (a hood's drape, a coif, a helm's tail or a hat's brim over shoulder guards; the scarf
// under shoulder guards' rims; a helm over a scarf or a cloak's cowl) is pushed out of the shapes of the pieces under it,
// every frame, as they stand in this pose: each of its points inside a shape (closer than its radius + MARGIN to its
// middle / axis) moves straight out to that surface. Continuous (the push is 0 at the surface), so the piece wraps over
// the one under it instead of being cut by it. Points deep inside (under DEEP of the radius) stay: they are hidden.
// Only the meshes that need it get their own copy of the geometry; the base (as built and draped) is kept.
const MARGIN = 0.006, DEEP = 0.3, MAX_PUSH = 0.09;
const _p = new THREE.Vector3(), _i = new THREE.Matrix4(), _ca = new THREE.Vector3(), _cb = new THREE.Vector3();
/** Make a stack entry for one outer holder: its meshes' base points. */
export function stackOf(holder) {
  const list = [];
  holder.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.userData.clothSrc) return;
    if (!m.userData.o18base || m.userData.o18geo !== m.geometry) {   // a new geometry (re-drape / re-attach): own copy
      const g = m.geometry.clone(); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
      m.userData.o18src = m.geometry; m.geometry = g; m.userData.o18geo = g; m.userData.o18base = Float32Array.from(g.attributes.position.array); m.userData.o18moved = false; delete m.userData.o18weld;
    }
    list.push(m);
  });
  return { holder, meshes: list };
}
/** Push the stack's meshes out of `shapes` (world { a, b?, r }) for this frame. */
export function pushOut(entry, shapes) {
  for (const m of entry.meshes) {
    const base = m.userData.o18base, pos = m.geometry.attributes.position, arr = pos.array;
    if (!shapes.length) { if (m.userData.o18moved) { arr.set(base); pos.needsUpdate = true; m.userData.o18moved = false; } continue; }
    _i.copy(m.matrixWorld).invert();
    const sc = 1 / m.matrixWorld.getMaxScaleOnAxis();
    const loc = shapes.map(s => {
      _ca.set(s.a[0], s.a[1], s.a[2]).applyMatrix4(_i);
      if (s.b) _cb.set(s.b[0], s.b[1], s.b[2]).applyMatrix4(_i);
      return { ax: _ca.x, ay: _ca.y, az: _ca.z, bx: s.b ? _cb.x - _ca.x : 0, by: s.b ? _cb.y - _ca.y : 0, bz: s.b ? _cb.z - _ca.z : 0, cap: !!s.b, R: (s.r + MARGIN) * sc, mx: MAX_PUSH * sc };
    });
    let moved = false;
    for (let i = 0; i < base.length; i += 3) {
      let x = base[i], y = base[i + 1], z = base[i + 2];
      for (const c of loc) {
        let cx = c.ax, cy = c.ay, cz = c.az;
        if (c.cap) { const L2 = c.bx * c.bx + c.by * c.by + c.bz * c.bz || 1e-9; let t = ((x - c.ax) * c.bx + (y - c.ay) * c.by + (z - c.az) * c.bz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; cx += c.bx * t; cy += c.by * t; cz += c.bz * t; }
        const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= c.R || d < c.R * DEEP) continue;
        const k = Math.min(c.R - d, c.mx) / d; x += dx * k; y += dy * k; z += dz * k; moved = true;
      }
      arr[i] = x; arr[i + 1] = y; arr[i + 2] = z;
    }
    if (moved || m.userData.o18moved) { pos.needsUpdate = true; m.userData.o18moved = moved; }
  }
}
/** Put the meshes back as they were built (the piece is taken off, or O18 is switched off). */
export function unstack(entry) {
  for (const m of entry.meshes) if (m.userData.o18src) { m.geometry.dispose(); m.geometry = m.userData.o18src; delete m.userData.o18src; delete m.userData.o18base; delete m.userData.o18geo; }
}

// ------------------------------------------------------------------------------------------------ rigid stacking v2
// The spheres above are too round for a shoulder guard's shell (the after-sweep left half the hems through them), so
// rigid stacking uses the INNER piece's own triangles, the same rule the combo measure uses (tests/combo-probe.js): a
// ray from the character's middle line (pelvis → head) to each point of the outer piece; when the inner piece's surface
// lies beyond the point on that ray (within REACH), the point is under it and moves out along the ray to just past its
// outer surface. The pushes are then spread to the neighbouring points (fading), so the outer piece wraps smoothly over
// the inner one instead of growing spikes at its rim. Each inner piece's triangles are kept in its own frame (cached),
// so a guard riding the arm costs only a change of frame per ray.
const REACH = 0.15, GRID = 0.03, SPREAD = +(globalThis.__o18spread ?? 8);
const _r0 = new THREE.Vector3(), _r1 = new THREE.Vector3(), _hm = new THREE.Matrix4();
function innerGrid(holder) {
  const sig = []; holder.traverse(m => { if (m.isMesh && !(m.userData.clothSrc && m.name !== 'rigid' && m.parent?.name !== 'rigid')) sig.push(m.geometry.uuid); });
  const s = sig.join(',');
  if (holder.userData.o18grid?.sig === s) return holder.userData.o18grid;
  holder.updateWorldMatrix(true, true);
  const inv = holder.matrixWorld.clone().invert(), T = [];
  holder.traverse(m => {
    if (!m.isMesh || (m.userData.clothSrc && m.name !== 'rigid' && m.parent?.name !== 'rigid')) return;
    const rel = inv.clone().multiply(m.matrixWorld), pos = m.geometry.attributes.position, idx = m.geometry.index ? m.geometry.index.array : null, n = idx ? idx.length : pos.count;
    for (let t = 0; t + 2 < n; t += 3) for (let e = 0; e < 3; e++) { _v.fromBufferAttribute(pos, idx ? idx[t + e] : t + e).applyMatrix4(rel); T.push(_v.x, _v.y, _v.z); }
  });
  const tri = Float32Array.from(T), map = new Map(), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = 0; k < tri.length; k += 9) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let e = 0; e < 9; e += 3) { x0 = Math.min(x0, tri[k + e]); x1 = Math.max(x1, tri[k + e]); y0 = Math.min(y0, tri[k + e + 1]); y1 = Math.max(y1, tri[k + e + 1]); z0 = Math.min(z0, tri[k + e + 2]); z1 = Math.max(z1, tri[k + e + 2]); }
    box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], y0); box[2] = Math.min(box[2], z0); box[3] = Math.max(box[3], x1); box[4] = Math.max(box[4], y1); box[5] = Math.max(box[5], z1);
    for (let x = Math.floor(x0 / GRID); x <= Math.floor(x1 / GRID); x++) for (let y = Math.floor(y0 / GRID); y <= Math.floor(y1 / GRID); y++) for (let z = Math.floor(z0 / GRID); z <= Math.floor(z1 / GRID); z++) {
      const key = ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512); let l = map.get(key); if (!l) map.set(key, l = []); l.push(k);
    }
  }
  let cx = 0, cy = 0, cz = 0; for (let k = 0; k < tri.length; k += 3) { cx += tri[k]; cy += tri[k + 1]; cz += tri[k + 2]; }
  const nv = tri.length / 3 || 1;
  const g = { sig: s, tri, map, box, mid: [cx / nv, cy / nv, cz / nv], stamp: new Uint32Array(tri.length / 9 + 1), gen: 1 };
  holder.userData.o18grid = g;
  return g;
}
/** the farthest hit (t, local units) of the segment o + d·t, t ∈ [0, L], with the grid's triangles; -1 if none */
function farHit(g, ox, oy, oz, dx, dy, dz, L) {
  const gen = ++g.gen, T = g.tri; let best = -1;
  // the cells the segment passes, in order (3D DDA): a triangle is listed in every cell its box touches
  let x = Math.floor(ox / GRID), y = Math.floor(oy / GRID), z = Math.floor(oz / GRID);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz), X = Math.floor((ox + dx * L) / GRID), Y = Math.floor((oy + dy * L) / GRID), Z = Math.floor((oz + dz * L) / GRID);
  const tdx = sx ? GRID / Math.abs(dx) : Infinity, tdy = sy ? GRID / Math.abs(dy) : Infinity, tdz = sz ? GRID / Math.abs(dz) : Infinity;
  let tx = sx ? ((sx > 0 ? (x + 1) * GRID - ox : ox - x * GRID) / Math.abs(dx)) : Infinity, ty = sy ? ((sy > 0 ? (y + 1) * GRID - oy : oy - y * GRID) / Math.abs(dy)) : Infinity, tz = sz ? ((sz > 0 ? (z + 1) * GRID - oz : oz - z * GRID) / Math.abs(dz)) : Infinity;
  for (let guard = 0; guard < 200; guard++) {
    {
      const l = g.map.get(((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512));
      if (l)
      for (const k of l) {
        const q = k / 9; if (g.stamp[q] === gen) continue; g.stamp[q] = gen;
        const ax = T[k], ay = T[k + 1], az = T[k + 2], e1x = T[k + 3] - ax, e1y = T[k + 4] - ay, e1z = T[k + 5] - az, e2x = T[k + 6] - ax, e2y = T[k + 7] - ay, e2z = T[k + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t >= 0 && t <= L && t > best) best = t;
      }
    }
    if (x === X && y === Y && z === Z) break;
    if (tx <= ty && tx <= tz) { if (tx > L) break; x += sx; tx += tdx; } else if (ty <= tz) { if (ty > L) break; y += sy; ty += tdy; } else { if (tz > L) break; z += sz; tz += tdz; }
  }
  return best;
}
function nearestOnLine(line, x, y, z, out) {
  let bd = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const A = line[i], B = line[i + 1], ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2];
    const t = Math.max(0, Math.min(1, ((x - A[0]) * ex + (y - A[1]) * ey + (z - A[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1)));
    const qx = A[0] + ex * t, qy = A[1] + ey * t, qz = A[2] + ez * t, d = (x - qx) ** 2 + (y - qy) ** 2 + (z - qz) ** 2;
    if (d < bd) { bd = d; out[0] = qx; out[1] = qy; out[2] = qz; }
  }
  return out;
}
function welded(m) {
  if (m.userData.o18weld) return m.userData.o18weld;
  const base = m.userData.o18base, n = base.length / 3, wk = new Map(), grp = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(base[i * 3] * 1e4)},${Math.round(base[i * 3 + 1] * 1e4)},${Math.round(base[i * 3 + 2] * 1e4)}`; let g = wk.get(k); if (g == null) wk.set(k, g = wk.size); grp[i] = g; }
  const G = wk.size, first = new Int32Array(G).fill(-1); for (let i = 0; i < n; i++) if (first[grp[i]] < 0) first[grp[i]] = i;
  const nb = Array.from({ length: G }, () => new Set()), idx = m.geometry.index?.array, tc = idx ? idx.length : n;
  for (let t = 0; t + 2 < tc; t += 3) { const a = grp[idx ? idx[t] : t], b = grp[idx ? idx[t + 1] : t + 1], c = grp[idx ? idx[t + 2] : t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const off = new Int32Array(G + 1), flat = []; for (let g = 0; g < G; g++) { off[g] = flat.length; for (const q of nb[g]) if (q !== g) flat.push(q); } off[G] = flat.length;
  return (m.userData.o18weld = { grp, first, G, off, nbr: Int32Array.from(flat), D: new Float32Array(G * 3), D2: new Float32Array(G * 3), need: new Float32Array(G * 3) });
}
/** Push the stack's meshes out of the inner holders' own surfaces (rays from each inner piece's middle). */
export function pushOutMesh(entry, inners, line, margin = 0.004) {
  const live = inners.filter(h => h.parent);
  for (const m of entry.meshes) {
    const base = m.userData.o18base, pos = m.geometry.attributes.position, arr = pos.array;
    if (!live.length) { if (m.userData.o18moved) { arr.set(base); pos.needsUpdate = true; m.userData.o18moved = false; } continue; }
    const W = welded(m), { grp, first, G, off, nbr, D, D2, need } = W, me = m.matrixWorld.elements;
    need.fill(0); let any = false;
    const grids = live.map(h => {
      const g = innerGrid(h); _hm.copy(h.matrixWorld).invert();
      const sc = h.matrixWorld.getMaxScaleOnAxis();
      // the inner piece's box in the world (its local box's corners), grown by REACH
      const b = g.box, wb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let c = 0; c < 8; c++) { _v.set(c & 1 ? b[3] : b[0], c & 2 ? b[4] : b[1], c & 4 ? b[5] : b[2]).applyMatrix4(h.matrixWorld); wb[0] = Math.min(wb[0], _v.x); wb[1] = Math.min(wb[1], _v.y); wb[2] = Math.min(wb[2], _v.z); wb[3] = Math.max(wb[3], _v.x); wb[4] = Math.max(wb[4], _v.y); wb[5] = Math.max(wb[5], _v.z); }
      _v.set(...g.mid).applyMatrix4(h.matrixWorld);
      const sp = placeShapes(h, fitShapes(h, 'spheres', { k: 1 }), [])[0];   // + the round fit: deep points the rays miss
      return { g, inv: _hm.clone(), sc, wb, mid: [_v.x, _v.y, _v.z], sp };
    });
    const C = [0, 0, 0];
    for (let q = 0; q < G; q++) {
      const i = first[q] * 3, lx = base[i], ly = base[i + 1], lz = base[i + 2];
      const x = me[0] * lx + me[4] * ly + me[8] * lz + me[12], y = me[1] * lx + me[5] * ly + me[9] * lz + me[13], z = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      let push = 0, dxw = 0, dyw = 0, dzw = 0;
      for (const G_ of grids) {
        const wb = G_.wb; if (x < wb[0] - REACH || x > wb[3] + REACH || y < wb[1] - REACH || y > wb[4] + REACH || z < wb[2] - REACH || z > wb[5] + REACH) continue;
        // outward from the inner piece's middle; a point within 2 cm of that middle goes outward from the body line
        let ux = x - G_.mid[0], uy = y - G_.mid[1], uz = z - G_.mid[2], ul = Math.hypot(ux, uy, uz);
        if (ul < 0.02) { nearestOnLine(line, x, y, z, C); ux = x - C[0]; uy = y - C[1]; uz = z - C[2]; ul = Math.hypot(ux, uy, uz); }
        if (ul < 1e-5) continue;
        ux /= ul; uy /= ul; uz /= ul;
        // the inner piece's farthest surface beyond the point on that ray (within REACH): the point is under it
        _r0.set(x, y, z).applyMatrix4(G_.inv); _r1.set(x + ux * REACH, y + uy * REACH, z + uz * REACH).applyMatrix4(G_.inv);
        const ddx = _r1.x - _r0.x, ddy = _r1.y - _r0.y, ddz = _r1.z - _r0.z, Ll = Math.hypot(ddx, ddy, ddz); if (Ll < 1e-6) continue;
        const t = farHit(G_.g, _r0.x, _r0.y, _r0.z, ddx / Ll, ddy / Ll, ddz / Ll, Ll);
        if (t * G_.sc > 0.0005) { const want = t * G_.sc + margin; if (want > push) { push = want; dxw = ux; dyw = uy; dzw = uz; } }
        // + the round fit (its surface along the same ray): points the shell's triangles miss
        const sp = G_.sp; if (sp) {
          const sx = x - sp.a[0], sy = y - sp.a[1], sz = z - sp.a[2], d2 = sx * sx + sy * sy + sz * sz, R = sp.r + margin;
          if (d2 < R * R) { const b = sx * ux + sy * uy + sz * uz, want = Math.min(-b + Math.sqrt(b * b - (d2 - R * R)), MAX_PUSH); if (want > push) { push = want; dxw = ux; dyw = uy; dzw = uz; } }
        }
      }
      if (push > 0) { need[q * 3] = dxw * push; need[q * 3 + 1] = dyw * push; need[q * 3 + 2] = dzw * push; any = true; }
    }
    if (!any) { if (m.userData.o18moved) { arr.set(base); pos.needsUpdate = true; m.userData.o18moved = false; } continue; }
    // spread: each point takes its neighbours' mean push (fading), never less than its own — only round the pushed points
    D.set(need);
    const act = W.act ||= new Uint8Array(G); act.fill(0); let list = [];
    for (let q = 0; q < G; q++) if (need[q * 3] || need[q * 3 + 1] || need[q * 3 + 2]) { act[q] = 1; list.push(q); }
    for (let it = 0; it < SPREAD; it++) {
      const grow = []; for (const q of list) for (let j = off[q]; j < off[q + 1]; j++) { const r = nbr[j]; if (!act[r]) { act[r] = 1; grow.push(r); } }
      list = list.concat(grow);
      for (const q of list) {
        let sx = 0, sy = 0, sz = 0; const a = off[q], b = off[q + 1];
        for (let j = a; j < b; j++) { const r = nbr[j] * 3; sx += D[r]; sy += D[r + 1]; sz += D[r + 2]; }
        const k = b > a ? 0.85 / (b - a) : 0; let x = sx * k, y = sy * k, z = sz * k;
        const nx = need[q * 3], ny = need[q * 3 + 1], nz = need[q * 3 + 2], nl = Math.hypot(nx, ny, nz);
        if (nl > 0) { const along = (x * nx + y * ny + z * nz) / nl; if (along < nl) { const f = (nl - along) / nl; x += nx * f; y += ny * f; z += nz * f; } }
        D2[q * 3] = x; D2[q * 3 + 1] = y; D2[q * 3 + 2] = z;
      }
      for (const q of list) { D[q * 3] = D2[q * 3]; D[q * 3 + 1] = D2[q * 3 + 1]; D[q * 3 + 2] = D2[q * 3 + 2]; }
    }
    // world push -> the mesh's own frame (its linear part inverted)
    _i.copy(m.matrixWorld).invert(); const ie = _i.elements;
    const n = base.length / 3;
    for (let v = 0; v < n; v++) {
      const q = grp[v] * 3, px = D[q], py = D[q + 1], pz = D[q + 2], k = v * 3;
      arr[k] = base[k] + ie[0] * px + ie[4] * py + ie[8] * pz; arr[k + 1] = base[k + 1] + ie[1] * px + ie[5] * py + ie[9] * pz; arr[k + 2] = base[k + 2] + ie[2] * px + ie[6] * py + ie[10] * pz;
    }
    pos.needsUpdate = true; m.userData.o18moved = true;
  }
}

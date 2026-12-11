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
/** O19 (cape cloth over guards and back gear): window.__tabardO19Off = 1 = before (O18 off turns it off too) */
export const o19Off = () => !!globalThis.__tabardO19Off || o18Off();
/** O19 knobs: guard spheres (k, shell percentile, collider margin m) for a mantle (guard*) and a long cape (cape*: bigger —
 *  on a mantle they flipped it up behind the head in idle), rest-shape lift margin past the shell (m), grow;
 *  liftMix = share of the spine's outward direction in the lift (the rest: out from the shoulder line); liftUp = the most
 *  the lift's direction may point up (sine): over a guard a mantle widens instead of standing its corners up; liftMax (m);
 *  pushSpine: the dynamic push's "toward the body" measured from the spine (off: from the shoulder line — the spine
 *  version threw a mantle flap hanging under a guard's rim up over its top) */
export const O19_TUNE = Object.assign({ guards: true, guardK: 2, guardPct: 0.85, guardM: 0.02, capePct: 0.95, capeM: 0.035, guardLift: 0.06, guardGrow: 0, liftSpine: true, liftMix: 0.3, liftUp: 0.35, pushSpine: false, liftMax: 0.07 }, globalThis.__o19Tune || {});   // __o19Tune: experiments (tests KNOBS)
/** S5 (2026-12-11, back gear over capes): window.__tabardS5Off = 1 = before (O18 off turns it off too).
 *  The gear is a SLAB (fitSlab): its footprint seen from the body (an axis in the back's plane, its length and half width)
 *  and how deep it reaches toward the body — a capsule or k-means spheres round a flat sword or a crossbow were 25-30 cm
 *  wide. A quiver or a weapon on the back is SEATED over the cape as it hangs (moved straight out from the back until its shape
 *  clears the hanging sheet, its sewn-on top and a hood's cowl by seatM; at most seatMax), and then STRAPS the cape down:
 *  the cloth under the gear and in its shadow behind it (seen from the body, up to reach) goes back under it, with a
 *  margin m and a wider strip (wide) so the coarse sheet's neighbours come along; only a point past the gear's middle
 *  (`under`, m toward the body) and below the plane `neck` m under the neck moves. Knobs: window.__s5Tune before load. */
export const s5Off = () => !!globalThis.__tabardS5Off || o18Off();
export const S5_TUNE = Object.assign({ seat: true, strap: false, seatM: 0.02, seatMax: 0.15, seatReach: 0.25, m: 0.012, wide: 0.02, reach: 0.35, under: 0, neck: 0.04, hip: 0, step: 1, backFloor: -0.25, restPose: true, tilt: false, seatFit: true, seatWin: 0.3, seatClip: 0.012, seatTurn: 25, seatIn: 0.2, cowlGive: 0, guardM: 0.04, seatHalf: 0.06 }, globalThis.__s5Tune || {});
const cache = new WeakMap();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** The holder's meshes' points in the holder's frame (a few hundred are plenty: every k-th). */
function pointsOf(holder) {
  holder.updateWorldMatrix(true, true);
  const inv = holder.matrixWorld.clone().invert(), pts = [];
  holder.traverse(m => {
    if (!m.isMesh || m.userData.clothSrc && m.name !== 'rigid' && m.parent?.name !== 'rigid') return;   // a cape's cloth is not rigid
    const rel = inv.clone().multiply(m.matrixWorld), base = m.userData.o18base, pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 600));
    for (let i = 0; i < pos.count; i += step) pts.push((base ? _v.fromArray(base, i * 3) : _v.fromBufferAttribute(pos, i)).applyMatrix4(rel).clone());   // a stacked copy: its base
  });
  return pts;
}

/** S5: a holder's rigid points (a hood's cowl, a fur roll) in WORLD space (a fresh array of [x, y, z]). */
export function rigidPointsWorld(holder) {
  const M = holder.matrixWorld, out = [];
  for (const p of pointsOf(holder)) { const q = p.clone().applyMatrix4(M); out.push(q.x, q.y, q.z); }
  return out;
}

/** S5: a rigid worn piece as a STRIP seen along `uLocal` (toward the body, in the holder's frame): an axis `a` → `d`
 *  (square to u) of length L, cut into SLAB_BINS slices; per slice the footprint across the axis (lo..hi along `side`,
 *  in the back's plane) and how far it reaches toward the body from the axis (T). Per slice, because a quiver leans out
 *  from the back (its foot deeper than its top), a sword has a crossguard, a crossbow a prod: one width / depth for the
 *  whole piece was 25 cm wide on a greatsword. Percentiles keep a feather or a crossguard tip from blowing it up. */
export const SLAB_BINS = 10;
export function fitSlab(holder, uLocal) {
  const pts = pointsOf(holder); if (pts.length < 8) return null;
  const u = uLocal.clone().normalize(), flat = pts.map(p => p.clone().addScaledVector(u, -p.dot(u)));
  const ax = axisOf(flat), d = ax.d.clone().addScaledVector(u, -ax.d.dot(u)).normalize(), side = new THREE.Vector3().crossVectors(d, u).normalize();
  const c = new THREE.Vector3(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
  const ts = pts.map(p => _w.subVectors(p, c).dot(d)), t0 = pct(ts, 0.02), t1 = pct(ts, 0.98), L = Math.max(0.01, t1 - t0);
  const per = Array.from({ length: SLAB_BINS }, () => ({ s: [], n: [] }));
  pts.forEach((p, i) => { const b = Math.min(SLAB_BINS - 1, Math.max(0, Math.floor((ts[i] - t0) / L * SLAB_BINS))); _w.subVectors(p, c); per[b].s.push(_w.dot(side)); per[b].n.push(_w.dot(u)); });
  const bins = per.map(b => b.s.length < 3 ? null : { lo: pct(b.s, 0.05), hi: pct(b.s, 0.95), T: pct(b.n, 0.95), O: -pct(b.n, 0.05) });   // O: how far it stands out (away from the body)
  for (let i = 0; i < SLAB_BINS; i++) if (!bins[i]) bins[i] = bins[i - 1] || bins.slice(i).find(Boolean) || { lo: 0, hi: 0, T: 0, O: 0 };
  return { a: c.clone().addScaledVector(d, t0), d, u, side, L, bins };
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
  const key = kind + (opts.k || '') + (opts.pct ? '@' + opts.pct : '');
  // one record per holder AND kind (the scarf is fitted with 8 spheres for hair and 1 for stacking: a single record
  // re-fitted it twice a frame); the holder's own geometry ids are its signature (a re-drape / re-attach refits)
  // fitted once per holder: a holder's pieces never change shape after it is put on (a re-attach is a new holder; a
  // stacked copy is read from its base)
  let all = cache.get(holder); if (!all) cache.set(holder, all = new Map());
  const rec = all.get(key);
  if (rec) return rec.shapes;
  const pts = pointsOf(holder); let shapes = [];
  if (pts.length >= 8) {
    const ax = axisOf(pts), long = ax.along > 6 * ax.across;
    if (kind === 'capsule' || (kind === 'auto' && long)) {
      const ts = pts.map(p => _w.subVectors(p, ax.c).dot(ax.d)), t0 = pct(ts, 0.04), t1 = pct(ts, 0.96);
      const rs = pts.map((p, i) => _w.subVectors(p, ax.c).addScaledVector(ax.d, -ts[i]).length());
      const r = pct(rs, opts.pct ?? 0.8);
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
      shapes = cs.map((c, j) => { const ds = []; pts.forEach((p, i) => { if (grp[i] === j) ds.push(p.distanceTo(c)); }); return ds.length > 3 ? { a: c, r: pct(ds, opts.pct ?? 0.85) * (opts.shrink ?? 1) } : null; }).filter(Boolean);
    }
  }
  all.set(key, { shapes });
  return shapes;
}

/** Place a holder's shapes in the world (this frame) onto `out` as cloth.js colliders { a, b?, r }. */
export function placeShapes(holder, shapes, out, grow = 0) {
  const M = holder.matrixWorld, sc = M.getMaxScaleOnAxis();
  const placed = shapes.placed ||= [];   // reused every frame (no garbage in a crowd)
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
const REACH = 0.15, GRID = 0.03;
/** tuning (tests): spread passes; planMargin (m) — read per call */
export const O18_TUNE = { spread: 8, planMargin: 0.12, rays: true, still: 0.003, rr: 4 };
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
  // each group's own vertices (a group = the points welded at one place): writes touch only the groups that moved
  const voff = new Int32Array(G + 1), vl = new Int32Array(n); for (let i = 0; i < n; i++) voff[grp[i] + 1]++; for (let g = 0; g < G; g++) voff[g + 1] += voff[g];
  const fill = voff.slice(0, G); for (let i = 0; i < n; i++) vl[fill[grp[i]]++] = i;
  return (m.userData.o18weld = { grp, first, G, off, nbr: Int32Array.from(flat), voff, vl, D: new Float32Array(G * 3), D2: new Float32Array(G * 3), need: new Float32Array(G * 3), act: new Uint8Array(G), prev: [] });
}

// ---- the plan (once per outfit, O18b): which points of the outer piece may move at all, and which are near enough an
// inner piece to be tested. Only SOFT lower parts bend (a hood's or coif's drape, a mail curtain, a turban's tail, a
// bandana, the scarf) and only below the skull (θ ≥ SOFT_THETA from the head's up); hat brims and metal shells never
// bend — the guard simply hides a brim's lower edge (lead review: a sheared brim read as broken, worse than the clip).
// Candidates: soft points within the inner piece's round fit + PLAN_MARGIN (the guard rides the arm) of it now.
// An outfit with no candidate costs nothing per frame (most outfits).
// which items are soft: data/item-traits.json softHems (tabard.js softItem)
const SOFT_THETA = 100, PLAN_MARGIN = 0.12;
/** entry: stackOf(holder); soft: may this item bend; inners: holders under it; head: { C: [x,y,z], U: [x,y,z] } (skull
 *  middle + up, world, this pose) or null (every soft point may bend: the scarf). Sets entry.plan. */
export function planStack(entry, soft, inners, head) {
  const plan = { cand: new Map(), soft: new Map(), any: false, key: inners.map(h => h.uuid).join(',') };
  entry.plan = plan;
  if (!soft || !inners.length) return plan;
  const spheres = inners.map(h => placeShapes(h, fitShapes(h, 'spheres', { k: 1 }), [])[0]).filter(Boolean).map(s => ({ a: [...s.a], r: s.r }));
  for (const m of entry.meshes) {
    const W = welded(m), base = m.userData.o18base, me = m.matrixWorld.elements;
    W.rel = null; W.fresh = true; if (W.ray) W.ray.fill(0); if (W.prev.length) { restoreGroups(m, W, W.prev); W.prev = []; m.geometry.attributes.position.needsUpdate = true; }   // a new plan: solve again from the base
    const softG = new Uint8Array(W.G), cand = new Uint8Array(W.G); let nc = 0;
    for (let q = 0; q < W.G; q++) {
      const i = W.first[q] * 3, lx = base[i], ly = base[i + 1], lz = base[i + 2];
      const x = me[0] * lx + me[4] * ly + me[8] * lz + me[12], y = me[1] * lx + me[5] * ly + me[9] * lz + me[13], z = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      if (head) { const dx = x - head.C[0], dy = y - head.C[1], dz = z - head.C[2], d = Math.hypot(dx, dy, dz) || 1; if (Math.acos(Math.max(-1, Math.min(1, (dx * head.U[0] + dy * head.U[1] + dz * head.U[2]) / d))) * 57.2958 < SOFT_THETA) continue; }
      softG[q] = 1;
      for (const s of spheres) if (Math.hypot(x - s.a[0], y - s.a[1], z - s.a[2]) < s.r + O18_TUNE.planMargin) { cand[q] = 1; nc++; break; }
    }
    if (nc) { plan.cand.set(m, cand); plan.soft.set(m, softG); plan.any = true; }
  }
  return plan;
}
function restoreGroups(m, W, list) {
  const base = m.userData.o18base, arr = m.geometry.attributes.position.array;
  for (const q of list) for (let j = W.voff[q]; j < W.voff[q + 1]; j++) { const k = W.vl[j] * 3; arr[k] = base[k]; arr[k + 1] = base[k + 1]; arr[k + 2] = base[k + 2]; }
}
/** Push the stack's planned points out of the inner holders' own surfaces (rays from each inner piece's middle). Only the
 *  candidate points are tested, nothing is done while the inner pieces have not moved against this one, and only the
 *  points that move (or moved last time) are written. */
export function pushOutMesh(entry, inners, line, margin = 0.004) {
  const live = inners.filter(h => h.parent), plan = entry.plan;
  for (const m of entry.meshes) {
    const pos = m.geometry.attributes.position, W = m.userData.o18weld;
    const cand = plan?.cand.get(m);
    if (!live.length || !cand) { if (W?.prev.length) { restoreGroups(m, W, W.prev); W.prev = []; pos.needsUpdate = true; } continue; }
    // the inner pieces against this one: unchanged since the last solve (≤ 3 mm / ~0.6°) -> keep what is drawn
    _i.copy(m.matrixWorld).invert();
    const rel = live.map(h => _hm.multiplyMatrices(_i, h.matrixWorld).elements.slice());
    if (W.rel && W.rel.length === rel.length && rel.every((r, k) => { const o = W.rel[k]; const st = O18_TUNE.still; for (let e = 0; e < 12; e++) if (Math.abs(r[e] - o[e]) > st * 3) return false; return Math.abs(r[12] - o[12]) < st && Math.abs(r[13] - o[13]) < st && Math.abs(r[14] - o[14]) < st; })) continue;
    W.rel = rel;
    const base = m.userData.o18base, arr = pos.array, softG = plan.soft.get(m);
    const { first, off, nbr, D, D2, need, act } = W, me = m.matrixWorld.elements;
    const grids = live.map(h => {
      const g = innerGrid(h); _hm.copy(h.matrixWorld).invert();
      _v.set(...g.mid).applyMatrix4(h.matrixWorld);
      const sp = placeShapes(h, fitShapes(h, 'spheres', { k: 1 }), [])[0];
      return { g, inv: _hm.clone(), sc: h.matrixWorld.getMaxScaleOnAxis(), mid: [_v.x, _v.y, _v.z], sp };
    });
    const C = [0, 0, 0]; let list = [];
    // rays are the cost: each solve casts them for a quarter of the candidates (round robin) and reuses the others' last
    // ray push, kept in this mesh's own frame (the pieces move a few mm between solves); the round fit runs for all
    const RR = O18_TUNE.rr, rr = W.rr = ((W.rr ?? -1) + 1) % RR, ray = W.ray ||= new Float32Array(W.G * 3), ie0 = _i.elements;
    for (let q = 0; q < W.G; q++) {
      if (!cand[q]) continue;
      const castNow = q % RR === rr || W.fresh;
      const i = first[q] * 3, lx = base[i], ly = base[i + 1], lz = base[i + 2];
      const x = me[0] * lx + me[4] * ly + me[8] * lz + me[12], y = me[1] * lx + me[5] * ly + me[9] * lz + me[13], z = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      let push = 0, dxw = 0, dyw = 0, dzw = 0, rayPush = 0, rx = 0, ry = 0, rz = 0;
      for (const G_ of grids) {
        const sp = G_.sp; if (sp && Math.hypot(x - sp.a[0], y - sp.a[1], z - sp.a[2]) > sp.r + REACH) continue;   // far from this piece
        let ux = x - G_.mid[0], uy = y - G_.mid[1], uz = z - G_.mid[2], ul = Math.hypot(ux, uy, uz);
        if (ul < 0.02) { nearestOnLine(line, x, y, z, C); ux = x - C[0]; uy = y - C[1]; uz = z - C[2]; ul = Math.hypot(ux, uy, uz); }
        if (ul < 1e-5) continue;
        ux /= ul; uy /= ul; uz /= ul;
        _r0.set(x, y, z).applyMatrix4(G_.inv); _r1.set(x + ux * REACH, y + uy * REACH, z + uz * REACH).applyMatrix4(G_.inv);
        const ddx = _r1.x - _r0.x, ddy = _r1.y - _r0.y, ddz = _r1.z - _r0.z, Ll = Math.hypot(ddx, ddy, ddz); if (Ll < 1e-6) continue;
        const t = O18_TUNE.rays && castNow ? farHit(G_.g, _r0.x, _r0.y, _r0.z, ddx / Ll, ddy / Ll, ddz / Ll, Ll) : -1;
        if (t * G_.sc > 0.0005) { const want = t * G_.sc + margin; if (want > rayPush) { rayPush = want; rx = ux; ry = uy; rz = uz; } }
        if (sp) {
          const sx = x - sp.a[0], sy = y - sp.a[1], sz = z - sp.a[2], d2 = sx * sx + sy * sy + sz * sz, R = sp.r + margin;
          if (d2 < R * R) { const b = sx * ux + sy * uy + sz * uz, want = Math.min(-b + Math.sqrt(b * b - (d2 - R * R)), MAX_PUSH); if (want > push) { push = want; dxw = ux; dyw = uy; dzw = uz; } }
        }
      }
      if (castNow) {   // keep this ray push in the mesh's frame for the next solves
        const wx = rx * rayPush, wy = ry * rayPush, wz = rz * rayPush;
        ray[q * 3] = ie0[0] * wx + ie0[4] * wy + ie0[8] * wz; ray[q * 3 + 1] = ie0[1] * wx + ie0[5] * wy + ie0[9] * wz; ray[q * 3 + 2] = ie0[2] * wx + ie0[6] * wy + ie0[10] * wz;
      } else if (ray[q * 3] || ray[q * 3 + 1] || ray[q * 3 + 2]) {
        const lx2 = ray[q * 3], ly2 = ray[q * 3 + 1], lz2 = ray[q * 3 + 2];
        const wx = me[0] * lx2 + me[4] * ly2 + me[8] * lz2, wy = me[1] * lx2 + me[5] * ly2 + me[9] * lz2, wz = me[2] * lx2 + me[6] * ly2 + me[10] * lz2;
        rayPush = Math.hypot(wx, wy, wz); if (rayPush > 0) { rx = wx / rayPush; ry = wy / rayPush; rz = wz / rayPush; }
      }
      if (rayPush > push) { push = rayPush; dxw = rx; dyw = ry; dzw = rz; }
      if (push > 0) { need[q * 3] = dxw * push; need[q * 3 + 1] = dyw * push; need[q * 3 + 2] = dzw * push; act[q] = 1; list.push(q); }
    }
    // spread round the pushed points, over soft points only (a brim / shell never moves)
    for (const q of list) { D[q * 3] = need[q * 3]; D[q * 3 + 1] = need[q * 3 + 1]; D[q * 3 + 2] = need[q * 3 + 2]; }
    const pushed = list.length;
    for (let it = 0; it < O18_TUNE.spread && pushed; it++) {
      const grow = []; for (const q of list) for (let j = off[q]; j < off[q + 1]; j++) { const r = nbr[j]; if (!act[r] && softG[r]) { act[r] = 1; grow.push(r); D[r * 3] = D[r * 3 + 1] = D[r * 3 + 2] = 0; } }
      list = list.concat(grow);
      for (const q of list) {
        let sx = 0, sy = 0, sz = 0; const a = off[q], b = off[q + 1];
        for (let j = a; j < b; j++) { const r = nbr[j]; if (!act[r]) continue; sx += D[r * 3]; sy += D[r * 3 + 1]; sz += D[r * 3 + 2]; }
        const k = b > a ? 0.85 / (b - a) : 0; let x = sx * k, y = sy * k, z = sz * k;
        const nx = need[q * 3], ny = need[q * 3 + 1], nz = need[q * 3 + 2], nl = Math.hypot(nx, ny, nz);
        if (nl > 0) { const along = (x * nx + y * ny + z * nz) / nl; if (along < nl) { const f = (nl - along) / nl; x += nx * f; y += ny * f; z += nz * f; } }
        D2[q * 3] = x; D2[q * 3 + 1] = y; D2[q * 3 + 2] = z;
      }
      for (const q of list) { D[q * 3] = D2[q * 3]; D[q * 3 + 1] = D2[q * 3 + 1]; D[q * 3 + 2] = D2[q * 3 + 2]; }
    }
    // write: groups that moved last time but not now go back to base; the moved ones take base + push (mesh frame)
    const stale = W.prev.filter(q => !act[q]); if (stale.length) restoreGroups(m, W, stale);
    const ie = _i.elements;
    for (const q of list) {
      const px = D[q * 3], py = D[q * 3 + 1], pz = D[q * 3 + 2];
      for (let j = W.voff[q]; j < W.voff[q + 1]; j++) { const k = W.vl[j] * 3; arr[k] = base[k] + ie[0] * px + ie[4] * py + ie[8] * pz; arr[k + 1] = base[k + 1] + ie[1] * px + ie[5] * py + ie[9] * pz; arr[k + 2] = base[k + 2] + ie[2] * px + ie[6] * py + ie[10] * pz; }
    }
    for (const q of list) { act[q] = 0; need[q * 3] = need[q * 3 + 1] = need[q * 3 + 2] = 0; }
    if (list.length || stale.length) pos.needsUpdate = true;
    W.prev = list; W.fresh = false;
  }
}
/** Can this outer holder clash with the inner ones at all (the plan's rule, on the item's own points — no copy made)? */
export function mayClash(holder, inners, head) {
  const spheres = inners.map(h => placeShapes(h, fitShapes(h, 'spheres', { k: 1 }), [])[0]).filter(Boolean).map(s => ({ a: [...s.a], r: s.r }));
  if (!spheres.length) return false;
  let hit = false;
  holder.updateWorldMatrix(true, true);
  holder.traverse(m => {
    if (hit || !m.isMesh || m.isSkinnedMesh || m.userData.clothSrc) return;
    const pos = (m.userData.o18src || m.geometry).attributes.position, me = m.matrixWorld.elements;
    for (let i = 0; i < pos.count && !hit; i++) {
      const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
      const x = me[0] * lx + me[4] * ly + me[8] * lz + me[12], y = me[1] * lx + me[5] * ly + me[9] * lz + me[13], z = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      if (head) { const dx = x - head.C[0], dy = y - head.C[1], dz = z - head.C[2], d = Math.hypot(dx, dy, dz) || 1; if (Math.acos(Math.max(-1, Math.min(1, (dx * head.U[0] + dy * head.U[1] + dz * head.U[2]) / d))) * 57.2958 < SOFT_THETA) continue; }
      for (const s of spheres) if (Math.hypot(x - s.a[0], y - s.a[1], z - s.a[2]) < s.r + O18_TUNE.planMargin) { hit = true; break; }
    }
  });
  return hit;
}

// ------------------------------------------------------------------------------------------------ O19: rays out of a piece
const _xo = new THREE.Vector3(), _xe = new THREE.Vector3(), _xm = new THREE.Matrix4();
/** How far (world m) a point must move along the unit direction (dx, dy, dz) to be past the holder's LAST surface within
 *  `reach` (its own triangles, the same grid as rigid stacking): 0 when nothing of it lies ahead. O19: the cape's rest
 *  shape lifted over a guard's real shell (a sphere round a pauldron dome stood the mantle's sides straight up). */
export function exitAlong(holder, x, y, z, dx, dy, dz, reach = 0.25) {
  const g = innerGrid(holder); _xm.copy(holder.matrixWorld).invert();
  _xo.set(x, y, z).applyMatrix4(_xm); _xe.set(x + dx * reach, y + dy * reach, z + dz * reach).applyMatrix4(_xm);
  const ex = _xe.x - _xo.x, ey = _xe.y - _xo.y, ez = _xe.z - _xo.z, L = Math.hypot(ex, ey, ez); if (L < 1e-6) return 0;
  const t = farHit(g, _xo.x, _xo.y, _xo.z, ex / L, ey / L, ez / L, L);
  return t > 0 ? t * reach / L : 0;
}

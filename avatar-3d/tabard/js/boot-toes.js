// Tabard O11 (owner 2026-12-05, ref agent/refs/owner-female-belt-2026-12-05.png): painted boots and shoes showed the
// body's bare toes — the body mesh has five modelled toes and a painted-only boot followed them (a scalloped toe, clefts
// between the toes). Boots and shoes now wear a BOOT FOOT: the same body mesh with the toe part smoothed into one rounded
// toe box. No new file and no extra draw: one changed copy of the body's positions + normals per body (made on the first
// shod character, shared by every one after), swapped in for the body's own while a boot or shoe is worn. Bare feet,
// sandals and foot-wraps keep the toes (items.json `toes: true`, or no feet item at all).
//
// How: the vertices weighted to the toe bones (ball_* / ball_leaf_*) are welded by position and smoothed with Taubin
// smoothing (a shrink step and a grow step each round, so the toe box keeps its size while the toes and the clefts
// between them melt into one shape); a point goes at most 5 mm into the foot (the toe tips round off a little) and at
// most 2 cm from where it was. (Kept strictly outside, the big toe's tip stayed a point and the step at the little toes
// stayed: the boot still read as toes.) How much each vertex moves follows its toe weight (smoothstep), so the instep
// above is untouched and there is no seam; the sole never drops below where it was. The UVs stay, so the painted boot
// lies over the new shape exactly as before.

const TOE_BONES = /^ball(_leaf)?_[lr]$/;
/** BOOT_FOOT.on = false shows the bare toes under every shoe again (before / after shots; takes effect on the next paint). */
export const BOOT_FOOT = { on: true };

/** Does this feet item cover the toes? (false = bare toes: sandals, wraps, no item) */
export function coversToes(item) {
  return BOOT_FOOT.on && !!item && item.toes !== true;
}

/**
 * The boot-foot positions + normals for a body geometry. Pure arrays in, arrays out (tests run it in node).
 * pos: Float32Array (xyz), index: Uint16/32Array, toeW: Float32Array (0..1, the toe bones' summed weight per vertex),
 * up: the up axis index (1 = y up, the three.js / glTF frame). Returns { pos, moved } (moved = vertex count changed).
 */
export function bootFootPositions(pos, index, toeW, { up = 1, rounds = 40, lambda = 0.55, mu = -0.58, maxMove = 0.02, maxIn = 0.005, normal = null, hull = 0 } = {}) {
  const n = pos.length / 3;
  // weld by position (UV seams split vertices; they must move together)
  const key = new Map(), weld = new Int32Array(n), reps = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[3 * i] * 1e5)},${Math.round(pos[3 * i + 1] * 1e5)},${Math.round(pos[3 * i + 2] * 1e5)}`;
    let w = key.get(k); if (w === undefined) { w = reps.length; key.set(k, w); reps.push(i); }
    weld[i] = w;
  }
  const m = reps.length;
  const W = new Float32Array(m);
  for (let i = 0; i < n; i++) W[weld[i]] = Math.max(W[weld[i]], toeW[i]);
  const ss = x => { const t = Math.min(1, Math.max(0, (x - 0.03) / (0.4 - 0.03))); return t * t * (3 - 2 * t); };
  const k = Float32Array.from(W, ss);
  // neighbours (welded), only around the toes
  const nb = Array.from({ length: m }, () => null);
  const tri = index || Uint32Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < tri.length; t += 3) {
    const a = weld[tri[t]], b = weld[tri[t + 1]], c = weld[tri[t + 2]];
    if (!(W[a] > 0.02 || W[b] > 0.02 || W[c] > 0.02)) continue;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      if (p === q) continue;
      (nb[p] ||= new Set()).add(q); (nb[q] ||= new Set()).add(p);
    }
  }
  const P = new Float64Array(m * 3);
  for (let w = 0; w < m; w++) for (let c = 0; c < 3; c++) P[3 * w + c] = pos[3 * reps[w] + c];
  const P0 = P.slice();
  const live = []; for (let w = 0; w < m; w++) if (k[w] > 0 && nb[w]) live.push(w);
  const step = f => {
    const D = new Float64Array(live.length * 3);
    live.forEach((w, j) => {
      const s = nb[w]; let x = 0, y = 0, z = 0;
      for (const q of s) { x += P[3 * q]; y += P[3 * q + 1]; z += P[3 * q + 2]; }
      const L = s.size;
      D[3 * j] = x / L - P[3 * w]; D[3 * j + 1] = y / L - P[3 * w + 1]; D[3 * j + 2] = z / L - P[3 * w + 2];
    });
    live.forEach((w, j) => { for (let c = 0; c < 3; c++) P[3 * w + c] += f * k[w] * D[3 * j + c]; });
  };
  // the boot goes OVER the toes, hardly into them: each round, a move into the foot (against the vertex's outward normal,
  // from the file or from the faces) past maxIn is taken back, so the clefts fill and the toe tips keep about their size
  const N0 = new Float64Array(m * 3);
  if (normal) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) N0[3 * weld[i] + c] += normal[3 * i + c];
  else for (let t = 0; t < tri.length; t += 3) {
    const a = weld[tri[t]], b = weld[tri[t + 1]], c = weld[tri[t + 2]];
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const w of [a, b, c]) { N0[3 * w] += nx; N0[3 * w + 1] += ny; N0[3 * w + 2] += nz; }
  }
  for (let w = 0; w < m; w++) { const l = Math.hypot(N0[3 * w], N0[3 * w + 1], N0[3 * w + 2]) || 1; for (let c = 0; c < 3; c++) N0[3 * w + c] /= l; }
  // (at most maxIn into it), and no point travels more than maxMove from where it was (the toe box may round off, not
  // grow): Taubin's grow step alone slid points up to 3 cm over the surface and lengthened the toe; kept only along the
  // normal, the clefts hardly filled — the middle way: free to slide, at most 2 cm
  const outward = () => { for (const w of live) {
    const d = (P[3 * w] - P0[3 * w]) * N0[3 * w] + (P[3 * w + 1] - P0[3 * w + 1]) * N0[3 * w + 1] + (P[3 * w + 2] - P0[3 * w + 2]) * N0[3 * w + 2];
    if (d < -maxIn) for (let c = 0; c < 3; c++) P[3 * w + c] -= (d + maxIn) * N0[3 * w + c];
    const l = Math.hypot(P[3 * w] - P0[3 * w], P[3 * w + 1] - P0[3 * w + 1], P[3 * w + 2] - P0[3 * w + 2]);
    if (l > maxMove) for (let c = 0; c < 3; c++) P[3 * w + c] = P0[3 * w + c] + (P[3 * w + c] - P0[3 * w + c]) * maxMove / l;
  } };
  for (let r = 0; r < rounds; r++) { step(lambda); if (mu) step(mu); outward(); }
  // O12 (owner 2026-12-05: the woman's boots still showed a faint two-lobe toe from some angles): seen from above, a boot's
  // toe box is the CONVEX outline of the toes, but the smoothed toes kept a step between the big toe's point and the
  // smaller toes. `hull` (metres): per foot, the top-view convex hull of the toe points; a toe point on the outline (its
  // normal facing the hull edge) that lies inside the hull by up to `hull` moves out onto it, then a few smoothing rounds.
  const fw = up === 1 ? 2 : 1, sd = 0;                      // forward = z (the glTF / three.js frame), side = x
  const toHull = () => {
    for (const side of [-1, 1]) {
      const ws = live.filter(w => Math.sign(P[3 * w + sd]) === side && k[w] > 0.3);
      if (ws.length < 4) continue;
      const pts = ws.map(w => [P[3 * w + sd], P[3 * w + fw]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
      const H = lo.slice(0, -1).concat(hi.slice(0, -1));   // counter-clockwise
      for (const w of live) {
        if (Math.sign(P[3 * w + sd]) !== side || !(k[w] > 0)) continue;
        const x = P[3 * w + sd], z = P[3 * w + fw];
        let best = Infinity, qx = 0, qz = 0, inside = true;
        for (let i = 0; i < H.length; i++) {
          const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez || 1e-12;
          if (ex * (z - a[1]) - ez * (x - a[0]) < 0) inside = false;
          const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / L2)), px = a[0] + ex * t, pz = a[1] + ez * t, d = Math.hypot(x - px, z - pz);
          if (d < best) { best = d; qx = px; qz = pz; }
        }
        if (!inside || best > hull || best < 1e-5) continue;
        const nx = N0[3 * w + sd], nz = N0[3 * w + fw], nl = Math.hypot(nx, nz) || 1, face = (nx * (qx - x) + nz * (qz - z)) / (nl * best);
        if (face < 0.3 || nz / nl < 0.25) continue;          // not on the front outline facing that edge (the top, the sole, the inner side)
        const f = k[w] * Math.min(1, (face - 0.3) / 0.4);
        P[3 * w + sd] += (qx - x) * f; P[3 * w + fw] += (qz - z) * f;
      }
    }
  };
  if (hull > 0) {   // a few rounds of: onto the hull, then smooth; the last step is onto the hull (a convex line stays smooth)
    for (let r = 0; r < 4; r++) { toHull(); for (let q = 0; q < 4; q++) { step(lambda * 0.6); if (mu) step(mu * 0.6); } }
    toHull();
  }
  // the sole stays on the ground: nothing drops below the lowest point it had
  let floor = Infinity; for (const w of live) floor = Math.min(floor, P0[3 * w + up]);
  for (const w of live) if (P[3 * w + up] < Math.min(P0[3 * w + up], floor + 0.002)) P[3 * w + up] = Math.min(P0[3 * w + up], Math.max(P[3 * w + up], floor));
  const out = Float32Array.from(pos); let moved = 0;
  for (let i = 0; i < n; i++) {
    const w = weld[i]; if (!(k[w] > 0)) continue;
    for (let c = 0; c < 3; c++) out[3 * i + c] = P[3 * w + c];
    moved++;
  }
  return { pos: out, moved };
}

/** The toe-bone weight per vertex of a skinned mesh (three.js): skinIndex / skinWeight against the skeleton's bone names. */
export function toeWeights(mesh) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones;
  const toe = bones.map(b => TOE_BONES.test(b.name));
  const out = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) for (let c = 0; c < si.itemSize; c++) if (toe[si.getComponent(i, c)]) out[i] += sw.getComponent(i, c);
  return out;
}

const CACHE = new WeakMap();   // the body's own geometry -> Map(params -> its boot-foot copy)
/** O12: per body, extra boot-foot settings (bootFootPositions options): the woman's toe box is made convex from above.
 *  BOOT_FOOT.off = true uses the O11 settings for every body (before shots). */
export const BOOT_PARAMS = { female: { hull: 0.012 } };
/** The boot-foot copy of a skinned body mesh's geometry (THREE passed in: games bring their own three). */
export function bootGeometry(THREE, mesh, base = mesh.geometry, body = '') {
  const opts = BOOT_FOOT.off ? {} : (BOOT_PARAMS[body] || {}), ck = JSON.stringify(opts);
  let per = CACHE.get(base); if (!per) CACHE.set(base, per = new Map());
  let g = per.get(ck);
  if (g) return g;
  const { pos } = bootFootPositions(base.attributes.position.array, base.index?.array, toeWeights({ geometry: base, skeleton: mesh.skeleton }), { normal: base.attributes.normal?.array, ...opts });
  g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr);   // shared: uv, skin, colours, brand
  g.setIndex(base.index);
  for (const gr of base.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // normals: the moved part gets fresh ones (the rest keeps the file's own, so the seams elsewhere stay as built)
  const tmp = new THREE.BufferGeometry(); tmp.setAttribute('position', g.attributes.position); tmp.setIndex(base.index);
  tmp.computeVertexNormals();
  const N = Float32Array.from(base.attributes.normal.array), NT = tmp.attributes.normal.array, P0 = base.attributes.position.array;
  for (let i = 0; i < pos.length; i++) if (pos[i] !== P0[i]) { const v = (i / 3) | 0; for (let c = 0; c < 3; c++) N[3 * v + c] = NT[3 * v + c]; }
  // a vertex on a UV seam: its welded twins got different fresh normals (each side of the seam): average them
  const seen = new Map();
  for (let v = 0; v < pos.length / 3; v++) {
    if (pos[3 * v] === P0[3 * v] && pos[3 * v + 1] === P0[3 * v + 1] && pos[3 * v + 2] === P0[3 * v + 2]) continue;
    const kk = `${Math.round(pos[3 * v] * 1e5)},${Math.round(pos[3 * v + 1] * 1e5)},${Math.round(pos[3 * v + 2] * 1e5)}`;
    (seen.get(kk) || seen.set(kk, []).get(kk)).push(v);
  }
  for (const vs of seen.values()) if (vs.length > 1) {
    const s = [0, 0, 0]; for (const v of vs) for (let c = 0; c < 3; c++) s[c] += N[3 * v + c];
    const l = Math.hypot(...s) || 1; for (const v of vs) for (let c = 0; c < 3; c++) N[3 * v + c] = s[c] / l;
  }
  tmp.dispose();
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (base.boundingSphere) g.boundingSphere = base.boundingSphere.clone();
  if (base.boundingBox) g.boundingBox = base.boundingBox.clone();
  g.userData = { ...base.userData, bootFoot: true };
  per.set(ck, g);
  return g;
}

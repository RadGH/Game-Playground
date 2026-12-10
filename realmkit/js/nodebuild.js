// Realm Kit — one piece ("node") of the drawn ground as plain arrays. Runs in the build workers and in Node tests;
// never needs three.js.
//
//   buildNode(realm, { level, i, j, size, x0, z0, N }) → {
//     key, level, x0, z0, size, N, minH, maxH,
//     position  Float32 ×3   (x − x0, height, z − z0); skirt vertices hang below every edge
//     morph     Float32 ×2   (height of the PARENT piece's surface here − height, level): the shader slides each vertex
//                            onto its parent's surface with distance, so a split or a merge never changes the picture
//     normal / normalP  Int8 ×4             this piece's normal (xyz + 0) / the parent's (xyz + this vertex's flatness:
//                                            the up-share of its steepest edge, for the rock / snow / soil mapping)
//     w0, w1    Uint8 ×4    the eight ground layer weights BEFORE the slope rules (surface.js wf; R3: the shader puts
//                            rock on steep ground and lifts snow off it per pixel, from rule)
//     rule      Uint8 ×4    (where steep rock starts ÷ 0.5, the sandstone share of that rock, the slope-ruled rock
//                            share at this vertex, 0) — the third for tools / tests; the shader works it out per pixel
//     tint      Uint8 ×4    soil tint (÷ 2.5) + forest canopy share
//     rock      Uint8 ×4    rock tint (÷ 2.5) + sky openness (valleys and cliff feet darker)
//     water     Float32     the water surface over this point (−10000: none) — the far view draws it; on a skirt
//                            vertex −10000 − its drop
//   }
// The triangles split every square along the diagonal from its (i, j) corner to (i+1, j+1) — the same split
// realm.groundAt() walks on, so what you stand on is what is drawn.
export const SKIRT_VERTS = N => 4 * (N + 1);
export const nodeVertexCount = N => (N + 1) * (N + 1) + SKIRT_VERTS(N);

/** Triangle indices shared by every node of this N (grid + skirts). */
export function nodeIndices(N) {
  const V = N + 1, idx = [];
  const at = (a, b) => b * V + a;
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
    const A = at(a, b), B = at(a + 1, b), C = at(a + 1, b + 1), D = at(a, b + 1);
    idx.push(A, C, B, A, D, C);
  }
  // skirts: each edge's vertices get a copy below; both windings so nothing shows through from any side
  const ring = perimeter(N), base = V * V;
  for (let k = 0; k < ring.length - 1; k++) {
    if (ring[k][2] !== ring[k + 1][2]) continue;
    const t0 = at(ring[k][0], ring[k][1]), t1 = at(ring[k + 1][0], ring[k + 1][1]), s0 = base + k, s1 = base + k + 1;
    idx.push(t0, s0, t1, t1, s0, s1, t0, t1, s0, t1, s1, s0);
  }
  return new (V * V + ring.length > 65535 ? Uint32Array : Uint16Array)(idx);
}
/** The edge vertices in order, each side separately (side id in [2]). */
export function perimeter(N) {
  const r = [];
  for (let a = 0; a <= N; a++) r.push([a, 0, 0]);
  for (let b = 0; b <= N; b++) r.push([N, b, 1]);
  for (let a = N; a >= 0; a--) r.push([a, N, 2]);
  for (let b = N; b >= 0; b--) r.push([0, b, 3]);
  return r;
}

/** The drawn ground's lattice: W × H heights at (x0 + a·s, z0 + b·s), asked with the spacing's own detail cut (2·s),
 *  then PREFILTERED where the lattice cannot draw the ground (S2c, owner 2026-12-10: "a mess of triangles", cliffs as
 *  picket fences, far faces as curtains): a lattice point whose step to a neighbour is steeper than ~50° takes the
 *  mean of the ground over its own cell (itself + four taps half a spacing away, diagonally), so a sharp step crossing
 *  the lattice at a slant reads as one clean face instead of a saw-tooth; flat ground is untouched. The rule uses only
 *  the lattice point and its four neighbours (all on the global lattice), so every caller (ground pieces, the walked
 *  ground, the ground detail, the trees) gets the very same numbers. */
export const LATTICE_STEEP = 1.2;
export function latticeHeights(realm, x0, z0, s, W, H, out = new Float64Array(W * H)) {
  const minWave = Math.max(2, s * 2), GW = W + 2, raw = new Float64Array(GW * (H + 2));
  for (let b = 0; b < H + 2; b++) for (let a = 0; a < GW; a++) raw[b * GW + a] = realm.heightAt(x0 + (a - 1) * s, z0 + (b - 1) * s, minWave);
  const lim = LATTICE_STEEP * s, q = s * 0.5;
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const c = (b + 1) * GW + a + 1, h = raw[c];
    if (!LATTICE_FILTER || Math.max(Math.abs(raw[c - 1] - h), Math.abs(raw[c + 1] - h), Math.abs(raw[c - GW] - h), Math.abs(raw[c + GW] - h)) <= lim) { out[b * W + a] = h; continue; }
    const x = x0 + a * s, z = z0 + b * s;
    out[b * W + a] = (2 * h + realm.heightAt(x - q, z - q, minWave) + realm.heightAt(x + q, z - q, minWave) + realm.heightAt(x - q, z + q, minWave) + realm.heightAt(x + q, z + q, minWave)) / 6;
  }
  return out;
}
let LATTICE_FILTER = true;
/** Tools only (tools/lodgap.mjs before / after). */
export const setLatticeFilter = on => { LATTICE_FILTER = on; };

export function buildNode(realm, { level, i, j, size, x0, z0, N }) {
  const s = size / N, V = N + 1, B = 1;
  const G = V + 2 * B;                         // child grid with a one-vertex border (normals)
  const hc = latticeHeights(realm, x0 - B * s, z0 - B * s, s, G, G);
  // the parent's grid (every other vertex, twice the spacing, its own detail cut), with a border too
  const PN = N / 2, PV = PN + 1, PG = PV + 2;
  const hp = latticeHeights(realm, x0 - 2 * s, z0 - 2 * s, 2 * s, PG, PG);
  const nrm = (grid, W, a, b, sp, out) => {
    const dx = (grid[b * W + a + 1] - grid[b * W + a - 1]) / (2 * sp), dz = (grid[(b + 1) * W + a] - grid[(b - 1) * W + a]) / (2 * sp);
    const l = Math.hypot(dx, 1, dz); out[0] = -dx / l; out[1] = 1 / l; out[2] = -dz / l; return out;
  };
  const nv = V * V + SKIRT_VERTS(N);
  const position = new Float32Array(nv * 3), morph = new Float32Array(nv * 2);
  const normal = new Int8Array(nv * 4), normalP = new Int8Array(nv * 4);
  const w0 = new Uint8Array(nv * 4), w1 = new Uint8Array(nv * 4), tint = new Uint8Array(nv * 4), rock = new Uint8Array(nv * 4), rule = new Uint8Array(nv * 4);
  const water = new Float32Array(nv);
  const so = realm.newSurfaceOut();
  const n1 = [0, 0, 0], n2 = [0, 0, 0], n3 = [0, 0, 0];
  let minH = 1e9, maxH = -1e9;
  const pH = (pa, pb) => hp[(pb + 1) * PG + pa + 1];
  const pNorm = (pa, pb, out) => nrm(hp, PG, pa + 1, pb + 1, 2 * s, out);
  const openness = realm.openness;
  const q8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
    const k = b * V + a, x = x0 + a * s, z = z0 + b * s;
    const h = hc[(b + B) * G + a + B];
    // the parent's surface at this vertex: an even vertex is a parent vertex; an odd one lies on the parent's edge or
    // diagonal, so it takes the mean of that edge's two ends (and their normals)
    let hP;
    const ea = a % 2 === 0, eb = b % 2 === 0, pa = a >> 1, pb = b >> 1;
    if (ea && eb) { hP = pH(pa, pb); pNorm(pa, pb, n2); }
    else if (!ea && eb) { hP = (pH(pa, pb) + pH(pa + 1, pb)) / 2; pNorm(pa, pb, n2); pNorm(pa + 1, pb, n3); }
    else if (ea && !eb) { hP = (pH(pa, pb) + pH(pa, pb + 1)) / 2; pNorm(pa, pb, n2); pNorm(pa, pb + 1, n3); }
    else { hP = (pH(pa, pb) + pH(pa + 1, pb + 1)) / 2; pNorm(pa, pb, n2); pNorm(pa + 1, pb + 1, n3); }
    if (!(ea && eb)) { n2[0] = (n2[0] + n3[0]) / 2; n2[1] = (n2[1] + n3[1]) / 2; n2[2] = (n2[2] + n3[2]) / 2; const l = Math.hypot(n2[0], n2[1], n2[2]); n2[0] /= l; n2[1] /= l; n2[2] /= l; }
    nrm(hc, G, a + B, b + B, s, n1);
    position[k * 3] = a * s; position[k * 3 + 1] = h; position[k * 3 + 2] = b * s;
    morph[k * 2] = hP - h; morph[k * 2 + 1] = level;
    normal[k * 4] = n1[0] * 127; normal[k * 4 + 1] = n1[1] * 127; normal[k * 4 + 2] = n1[2] * 127;
    normalP[k * 4] = n2[0] * 127; normalP[k * 4 + 1] = n2[1] * 127; normalP[k * 4 + 2] = n2[2] * 127;
    // flatness: the up-share of the STEEPEST of the four edges from this vertex (not the smoothed normal), so the
    // shader never maps a sheer face from above (that stretched pictures into vertical streaks on cliffs)
    { const c = (b + B) * G + a + B, h0 = hc[c];
      const sl = Math.max(Math.abs(hc[c + 1] - h0), Math.abs(hc[c - 1] - h0), Math.abs(hc[c + G] - h0), Math.abs(hc[c - G] - h0)) / s;
      normalP[k * 4 + 3] = 127 / Math.sqrt(1 + sl * sl); }
    realm.surfaceAt(x, z, h, 1 - n1[1], so);
    for (let q = 0; q < 4; q++) { w0[k * 4 + q] = q8(so.wf[q]); w1[k * 4 + q] = q8(so.wf[q + 4]); }
    rule[k * 4] = q8(so.r0 / 0.5); rule[k * 4 + 1] = q8(so.sand); rule[k * 4 + 2] = q8(so.w[5] + so.w[6] - so.wf[5] - so.wf[6]);
    tint[k * 4] = q8(so.tint[0] / 2.5); tint[k * 4 + 1] = q8(so.tint[1] / 2.5); tint[k * 4 + 2] = q8(so.tint[2] / 2.5); tint[k * 4 + 3] = q8(so.canopy);
    rock[k * 4] = q8(so.rock[0] / 2.5); rock[k * 4 + 1] = q8(so.rock[1] / 2.5); rock[k * 4 + 2] = q8(so.rock[2] / 2.5); rock[k * 4 + 3] = q8(openness ? openness(x, z, h) : 1);
    water[k] = so.water;
    if (h < minH) minH = h; if (h > maxH) maxH = h;
    if (so.water > maxH) maxH = so.water;
  }
  // S2c (owner 2026-12-10: stair-step shores): a dry vertex beside water takes the water's level too (its ground is
  // above it), so the far view's shore is where the ground meets the level inside each triangle — a smooth line — not
  // the edge of the wet triangles
  { const W0 = water.slice(0, V * V);
    for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
      const k = b * V + a; if (W0[k] > -9999) continue;
      let lv = -1e4;
      for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) { const aa = a + da, bb = b + db; if (aa < 0 || bb < 0 || aa >= V || bb >= V) continue; if (W0[bb * V + aa] > lv) lv = W0[bb * V + aa]; }
      if (lv > -9999 && position[k * 3 + 1] >= lv) water[k] = lv;
    } }
  // skirts: copies of the edge vertices hanging well below (deeper for coarse pieces)
  const ring = perimeter(N), drop = 4 + s * 3;
  for (let r = 0; r < ring.length; r++) {
    const [a, b] = ring[r], src = b * V + a, dst = V * V + r;
    position[dst * 3] = position[src * 3]; position[dst * 3 + 1] = position[src * 3 + 1] - drop; position[dst * 3 + 2] = position[src * 3 + 2];
    morph[dst * 2] = morph[src * 2]; morph[dst * 2 + 1] = level;
    for (let q = 0; q < 4; q++) { normal[dst * 4 + q] = normal[src * 4 + q]; normalP[dst * 4 + q] = normalP[src * 4 + q]; w0[dst * 4 + q] = w0[src * 4 + q]; w1[dst * 4 + q] = w1[src * 4 + q]; tint[dst * 4 + q] = tint[src * 4 + q]; rock[dst * 4 + q] = rock[src * 4 + q]; rule[dst * 4 + q] = rule[src * 4 + q]; }
    water[dst] = -1e4 - drop;               // no water; how far this skirt vertex hangs (the shadow maps lift it back)
  }
  return { key: `${level}:${i}:${j}`, level, i, j, x0, z0, size, N, minH, maxH, position, morph, normal, normalP, w0, w1, tint, rock, rule, water };
}
export const NODE_BUFFERS = ['position', 'morph', 'normal', 'normalP', 'w0', 'w1', 'tint', 'rock', 'rule', 'water'];

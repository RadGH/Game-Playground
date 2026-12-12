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
//     water     Float32 ×2  W2: the STILL water's surface here (sea, lakes, oasis pools; −10000: none) and the parent
//                            piece's (for the slide). The water pass draws these same triangles at that level and
//                            drops every pixel where it is under the ground (js/water3d.js), so the shore is the drawn
//                            ground's own contour at every distance. A dry vertex beside water carries the level when
//                            its ground is above it (the shore crosses inside the triangle), else a level just under
//                            its ground. On a skirt vertex −10000 − its drop. Rivers are ribbons, not in here.
//     wlook     Uint8 ×4    (the still water's style: js/waterlook.js index, its swell 0..255, the sea's warmth 1..255 (0: not
//                            sea) — S7: the sea's colours blend by it instead of stepping at a temperature line, 0)
//     wet       number      how many vertices are under still water (0: the piece gets no water mesh)
//   }
// The triangles split every square along the diagonal from its (i, j) corner to (i+1, j+1) — the same split
// realm.groundAt() walks on, so what you stand on is what is drawn.
import { SWELL } from './waterlook.js';
import { BRAID_WATER } from './surface.js';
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
  // W2: a river narrower than the lattice can draw sat under the triangles spanning it (bank to bank), so its ribbon was
  // hidden and the bed read as dry at mid distance. On the coarser lattices (4–16 m) a point within ¾ spacing of a
  // channel's water is held 0.3 m under that water — the drawn ground always opens a trough for the river at every
  // level; the 2 m lattice (what you walk on) has the real channel already. Gentle banks only (a canyon's rim stays).
  // Also at a river's MOUTH (owner 2026-12-10: "a river mouth that doesn't meet the ocean, a trace outline of land
  // around it"): the low lip the banks keep between a river still a little above the sea and the sea itself goes under
  // the sea (every lattice, the walked one too), so the river opens into the sea.
  const wd = realm.world, near = realm.water?.near;
  if (near) for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const k = b * W + a; if (out[k] > 2.8 && (s < 4 || s > 16)) continue;
    const x = x0 + a * s, z = z0 + b * s, nr = near(x, z);
    if (!nr || nr.seg < 0 || !nr.wet) continue;
    const half = nr.valley === 1 ? nr.w * BRAID_WATER : nr.w, top = nr.s - 0.3;
    if (s >= 4 && s <= 16 && nr.d < half + 0.75 * s && out[k] > top && out[k] - top < 3 * s + 5) out[k] = top;
    if (nr.s < 1.5 && out[k] < nr.s + 1.4 && out[k] > -0.4 && nr.d < half + Math.max(30, half * 0.6) && wd && seaBy(wd, x, z)) out[k] = -0.4;
  }
  return out;
}
let LATTICE_FILTER = true;
/** Sea within three world cells (W2: river mouths). */
function seaBy(wd, x, z) {
  const i = Math.floor(x / wd.cell), j = Math.floor(z / wd.cell), N = wd.N;
  if (i < 0 || j < 0 || i >= N || j >= N) return true;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < N && jj < N && wd.sea[jj * N + ii]) return true; }
  return false;
}
/** Tools only (tools/lodgap.mjs before / after). */
export const setLatticeFilter = on => { LATTICE_FILTER = on; latticeVer++; };
let latticeVer = 0;
/** Bumped when the lattice rule changes (setLatticeFilter): a cache of lattice heights (realm.groundAt) starts again. */
export const latticeVersion = () => latticeVer;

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
  const water = new Float32Array(nv * 2), wlook = new Uint8Array(nv * 4);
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
    water[k * 2] = so.still; wlook[k * 4] = so.stillStyle; wlook[k * 4 + 1] = Math.round(SWELL[so.stillStyle] * (1 - so.calm) * 255); wlook[k * 4 + 2] = so.seaT >= 0 ? 1 + Math.round(Math.min(1, so.seaT) * 254) : 0;
    if (h < minH) minH = h; if (h > maxH) maxH = h;
    if (so.water > maxH) maxH = so.water;
  }
  // S2c (owner 2026-12-10: stair-step shores): a dry vertex beside water takes the water's level too (its ground is
  // above it), so the far view's shore is where the ground meets the level inside each triangle — a smooth line — not
  // the edge of the wet triangles
  // W2: a dry vertex with no level of its own beside a WET one takes that level when its ground is above it, else a
  // level 0.25 m under its own ground — so every triangle touching wet water has a level at all three corners (no
  // −10000 to blend with) and the shore crosses inside the triangle
  let wet = 0;
  { const W0 = new Float32Array(V * V), H0 = new Float32Array(V * V);
    for (let k = 0; k < V * V; k++) { W0[k] = water[k * 2]; H0[k] = position[k * 3 + 1]; if (W0[k] > H0[k]) wet++; }
    for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
      const k = b * V + a; if (W0[k] > -9999) continue;
      let lv = -1e4, st = 0;
      for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) { const aa = a + da, bb = b + db; if (aa < 0 || bb < 0 || aa >= V || bb >= V) continue; const m = bb * V + aa; if (W0[m] > H0[m] && W0[m] > lv) { lv = W0[m]; st = m; } }
      if (lv < -9999) continue;
      water[k * 2] = H0[k] >= lv ? lv : H0[k] - 0.25;
      wlook[k * 4] = wlook[st * 4]; wlook[k * 4 + 1] = wlook[st * 4 + 1]; wlook[k * 4 + 2] = wlook[st * 4 + 2];
    }
    // the parent's level at each vertex (the slide): an odd vertex takes the mean of its parent edge's two ends, as the
    // ground does — the depth slides with the ground, so the shore never jumps
    for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
      const k = b * V + a, w0 = water[k * 2]; let wp = w0;
      if (w0 > -9999) {
        const ea = a % 2 === 0, eb = b % 2 === 0;
        const e1 = ea && eb ? k : (!ea && eb ? k - 1 : (ea && !eb ? k - V : k - V - 1)), e2 = ea && eb ? k : (!ea && eb ? k + 1 : (ea && !eb ? k + V : k + V + 1));
        const u = water[e1 * 2], v = water[e2 * 2];
        if (u > -9999 && v > -9999) wp = (u + v) / 2;
      }
      water[k * 2 + 1] = wp;
    } }
  // skirts: copies of the edge vertices hanging well below (deeper for coarse pieces)
  const ring = perimeter(N), drop = 4 + s * 3;
  for (let r = 0; r < ring.length; r++) {
    const [a, b] = ring[r], src = b * V + a, dst = V * V + r;
    position[dst * 3] = position[src * 3]; position[dst * 3 + 1] = position[src * 3 + 1] - drop; position[dst * 3 + 2] = position[src * 3 + 2];
    morph[dst * 2] = morph[src * 2]; morph[dst * 2 + 1] = level;
    for (let q = 0; q < 4; q++) { wlook[dst * 4 + q] = wlook[src * 4 + q]; normal[dst * 4 + q] = normal[src * 4 + q]; normalP[dst * 4 + q] = normalP[src * 4 + q]; w0[dst * 4 + q] = w0[src * 4 + q]; w1[dst * 4 + q] = w1[src * 4 + q]; tint[dst * 4 + q] = tint[src * 4 + q]; rock[dst * 4 + q] = rock[src * 4 + q]; rule[dst * 4 + q] = rule[src * 4 + q]; }
    water[dst * 2] = water[dst * 2 + 1] = -1e4 - drop;    // no water; how far this skirt vertex hangs (the shadow maps lift it back)
  }
  return { key: `${level}:${i}:${j}`, level, i, j, x0, z0, size, N, minH, maxH, position, morph, normal, normalP, w0, w1, tint, rock, rule, water, wlook, wet };
}
export const NODE_BUFFERS = ['position', 'morph', 'normal', 'normalP', 'w0', 'w1', 'tint', 'rock', 'rule', 'water', 'wlook'];

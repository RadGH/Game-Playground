// O17 (2026-12-06): the clothes' collar carried up the throat.
//
// The body's texture layout gives the neck to the HEAD box (data/regions.json: head = Head + neck_01), and the head box
// is always drawn from the plain skin painting (tools/head_clean.py; no item paints it). The painters' high collars
// (a quilted gambeson up to the jaw, a red arming collar) end at the torso box's top edge, so under the chin a flat
// skin-coloured block showed with straight edges (owner 2026-12-06, Highmoor set: a skin rectangle under the beard).
//
// Here, once per body: every head-box texel on the front and sides of the neck, up to COLLAR above the seam, gets the
// torso texel mirrored below the seam (same angle round the neck, as far below the seam as the texel is above it,
// folded back and forth inside the BAND under the seam so a collar's own band repeats and never the armour below it).
// The face layer lies over the chin and jaw, so what climbs past the throat under it never shows.
// At paint time (js/tabard.js composePaint) a texel takes that colour only where the worn painting there is NOT bare
// skin (it differs from the skin painting by the skin tint's own tolerance), so bare necks and low necklines stay skin
// and only real collars climb the throat: every outfit and every recolour, no repainting.
//
// map = { n, size, dst: Int32Array (pixel index in a size² atlas), src: Int32Array, a: Float32Array (0..1 fade) }
const MAPS = new Map();
const COLLAR = 0.035;    // how far up the neck above the seam (to just under the jaw at the front, under the ear lobes)
const FADE = 0.006;      // its soft top edge
const BAND = 0.012;      // the pattern is taken from the 1.2 cm under the seam
const BACK = 0.6;        // round to 127° from the front (+Z), easing out from 100° (the nape keeps its painting)

/** The throat map for this body mesh (bind pose), cached by geometry. regions = data/regions.json. */
export function throatMap(geo, neckJoint, regions) {
  if (MAPS.has(geo.uuid)) return MAPS.get(geo.uuid);
  let m = null;
  try { m = build(geo, neckJoint, regions); } catch (e) { console.warn('tabard throat map', e); }
  MAPS.set(geo.uuid, m);
  return m;
}

export function build(geo, neckJ, regions) {
  const S = regions.size, HB = regions.regions.head.rect, TB = regions.regions.torso_upper.rect;
  const pos = geo.attributes.position, uv = geo.attributes.uv, idx = geo.index ? geo.index.array : [...Array(pos.count).keys()];
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  // the neck's axis: the middle of the points that follow neck_01 most
  let ax = 0, az = 0, n = 0, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === neckJ) w += sw.getComponent(i, k);
    if (w > 0.6) { ax += pos.getX(i); az += pos.getZ(i); n++; y0 = Math.min(y0, pos.getY(i)); y1 = Math.max(y1, pos.getY(i)); }
  }
  if (n < 6) return null;
  ax /= n; az /= n;
  const lo = y0 - 0.08, hi = y1 + 0.06;
  // triangles round the neck, with their texture points in pixels
  const T = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ys = [pos.getY(a), pos.getY(b), pos.getY(c)];
    if (Math.max(...ys) < lo || Math.min(...ys) > hi) continue;
    T.push({ p: [a, b, c].map(q => [pos.getX(q), pos.getY(q), pos.getZ(q)]), u: [a, b, c].map(q => [uv.getX(q) * S, uv.getY(q) * S]) });
  }
  // buckets by angle (10°) and height (1 cm), so a ray only tests the triangles round it (~0.5 s -> a few ms)
  const NB = 36, YB = 0.01, NY = Math.ceil((hi - lo) / YB) + 1, grid = Array.from({ length: NB * NY }, () => []);
  T.forEach((tr, ti) => {
    const as = tr.p.map(q => Math.atan2(q[0] - ax, q[2] - az)), ys = tr.p.map(q => q[1]);
    let a0 = Math.min(...as), a1 = Math.max(...as);
    if (a1 - a0 > Math.PI) { const w = as.map(x => x < 0 ? x + Math.PI * 2 : x); a0 = Math.min(...w); a1 = Math.max(...w); }
    const b0 = Math.floor((a0 + Math.PI) / (Math.PI * 2) * NB) - 1, b1 = Math.floor((a1 + Math.PI) / (Math.PI * 2) * NB) + 1;
    const y0b = Math.max(0, Math.floor((Math.min(...ys) - lo) / YB)), y1b = Math.min(NY - 1, Math.floor((Math.max(...ys) - lo) / YB));
    const span = a1 - a0 > Math.PI * 0.9;   // round the axis (a cap): in every bucket
    for (let b = span ? 0 : b0; b <= (span ? NB - 1 : b1); b++) for (let yb = y0b; yb <= y1b; yb++) grid[(((b % NB) + NB) % NB) * NY + yb].push(ti);
  });
  const inBox = (u, [x, y, w, h]) => u[0] >= x && u[0] < x + w && u[1] >= y && u[1] < y + h;
  /** a level ray out from the axis at height y, angle a (radians round +Y from +Z): the nearest hit's texture point */
  const cast = (y, a) => {
    const d = [Math.sin(a), 0, Math.cos(a)], o = [ax, y, az];
    let best = Infinity, bu = null;
    const yb = Math.floor((y - lo) / YB); if (yb < 0 || yb >= NY) return null;
    const ab = ((Math.floor((a + Math.PI) / (Math.PI * 2) * NB) % NB) + NB) % NB;
    for (const ti of grid[ab * NY + yb]) {
      const tr = T[ti];
      const [A, B, C] = tr.p;
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - A[0], o[1] - A[1], o[2] - A[2]], f = 1 / det;
      const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * f; if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * f; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const tt = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * f;
      if (tt > 1e-4 && tt < best) { best = tt; const w = 1 - u - v; bu = [tr.u[0][0] * w + tr.u[1][0] * u + tr.u[2][0] * v, tr.u[0][1] * w + tr.u[1][1] * u + tr.u[2][1] * v]; }
    }
    return bu;
  };
  // per 3°: the seam (the highest level ray that still lands in the torso box)
  const NA = 120, STEP = 0.002, seam = new Float32Array(NA).fill(NaN), keep = new Float32Array(NA);
  for (let k = 0; k < NA; k++) {
    const a = k / NA * Math.PI * 2, c = Math.cos(a);
    if (c < -BACK) continue;
    keep[k] = Math.min(1, (c + BACK) / (BACK - 0.17));
    for (let y = lo; y <= hi; y += STEP) { const u = cast(y, a); if (u && inBox(u, TB)) seam[k] = y; }
  }
  // the probes: the torso texel just under the seam every 3° across the front (±30°): a collar is carried up only when
  // the clothing closes round the front of the neck there (an open shirt collar or a neckline would leave odd bits)
  const probe = [];
  for (let k = -10; k <= 10; k++) {
    const kk = (k + NA) % NA, ys = seam[kk]; if (ys !== ys) continue;
    const u = cast(ys - STEP * 2, kk / NA * Math.PI * 2); if (u && inBox(u, TB)) probe.push(Math.floor(u[1]) * S + Math.floor(u[0]));
  }
  const bin = a => ((Math.round(a / (Math.PI * 2) * NA) % NA) + NA) % NA;
  // every head-box texel on the neck: its 3D point (the head-box triangles rasterised in texture space)
  const dst = [], src = [], al = [], seen = new Set();
  for (const tr of T) {
    if (!tr.u.every(u => inBox(u, HB))) continue;
    const U = tr.u, x0 = Math.floor(Math.min(U[0][0], U[1][0], U[2][0])) - 1, x1 = Math.ceil(Math.max(U[0][0], U[1][0], U[2][0])) + 1;
    const yA = Math.floor(Math.min(U[0][1], U[1][1], U[2][1])) - 1, yB = Math.ceil(Math.max(U[0][1], U[1][1], U[2][1])) + 1;
    const den = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1]); if (Math.abs(den) < 1e-9) continue;
    for (let py = yA; py <= yB; py++) for (let px = x0; px <= x1; px++) {
      const cx = px + 0.5, cy = py + 0.5;
      const l1 = ((U[1][1] - U[2][1]) * (cx - U[2][0]) + (U[2][0] - U[1][0]) * (cy - U[2][1])) / den;
      const l2 = ((U[2][1] - U[0][1]) * (cx - U[2][0]) + (U[0][0] - U[2][0]) * (cy - U[2][1])) / den, l3 = 1 - l1 - l2;
      if (l1 < -0.08 || l2 < -0.08 || l3 < -0.08) continue;   // a pixel's margin round the island too
      const key = py * S + px; if (seen.has(key) || !inBox([px, py], HB)) continue;
      const P = [0, 1, 2].map(c => tr.p[0][c] * l1 + tr.p[1][c] * l2 + tr.p[2][c] * l3);
      const a = Math.atan2(P[0] - ax, P[2] - az), k = bin(a), ys = seam[k];
      if (ys !== ys || P[1] < ys - 0.004 || P[1] > ys + COLLAR) continue;
      seen.add(key);
      const d = Math.max(0, P[1] - ys) % (2 * BAND), u = cast(ys - (d > BAND ? 2 * BAND - d : d) - STEP, a);
      if (!u || !inBox(u, TB)) continue;
      const sx = Math.min(TB[0] + TB[2] - 1, Math.max(TB[0], Math.floor(u[0]))), sy = Math.min(TB[1] + TB[3] - 1, Math.max(TB[1], Math.floor(u[1])));
      dst.push(key); src.push(sy * S + sx); al.push(Math.min(1, (ys + COLLAR - P[1]) / FADE) * keep[k]);
    }
  }
  return dst.length ? { n: dst.length, size: S, probe: Int32Array.from(probe), dst: Int32Array.from(dst), src: Int32Array.from(src), a: Float32Array.from(al) } : null;
}

/**
 * Carry the worn collar up the throat on a painted atlas (RGBA px, S²) given the skin painting's px of the same size.
 * tol: a torso pixel differing from the skin painting by at least this much (sum of |RGB|) is clothing (tintSkin's).
 * Only a collar closed round the front of the neck (80% of the probes across ±30° clothing) climbs the throat.
 */
export function paintThroat(px, skin, S, map, tol = 34) {
  if (!map || !skin) return false;
  const k = S / map.size, at = q => (Math.floor(Math.floor(q / map.size) * k) * S + Math.floor((q % map.size) * k)) * 4;
  const cloth = j => Math.abs(px[j] - skin[j]) + Math.abs(px[j + 1] - skin[j + 1]) + Math.abs(px[j + 2] - skin[j + 2]) >= tol;
  let shut = 0; for (const q of map.probe) if (cloth(at(q))) shut++;
  if (!map.probe.length || shut < map.probe.length * 0.8) return false;   // open at the front: the neck stays as painted
  let n = 0;
  for (let i = 0; i < map.n; i++) {
    const d0 = map.dst[i], s0 = map.src[i];
    const di = (Math.floor(Math.floor(d0 / map.size) * k) * S + Math.floor((d0 % map.size) * k)) * 4;
    const sj = (Math.floor(Math.floor(s0 / map.size) * k) * S + Math.floor((s0 % map.size) * k)) * 4;
    const diff = Math.abs(px[sj] - skin[sj]) + Math.abs(px[sj + 1] - skin[sj + 1]) + Math.abs(px[sj + 2] - skin[sj + 2]);
    if (diff < tol) continue;
    const w = map.a[i] * Math.min(1, (diff - tol) / tol + 0.35);
    for (let c = 0; c < 3; c++) px[di + c] += (px[sj + c] - px[di + c]) * w;
    n++;
  }
  return n > 0;
}

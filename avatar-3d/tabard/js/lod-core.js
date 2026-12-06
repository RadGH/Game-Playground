// Tabard far LOD (P2, 2026-12-05): the plain parts — tiers, options, the far mesh's vertex clustering — no three.js
// (tests/lod.test.js). js/lod.js is the rest.
export const LOD_TIERS = { low: { far: 25 }, medium: { far: 30 }, high: { far: 35 } };
export function lodOptions(o) {
  if (!o) return null;
  const base = typeof o === 'string' ? LOD_TIERS[o] : o;
  if (!base) return null;
  return { far: 30, band: 3, fade: 0.3, minProp: 0.05, cell: 0.025, ...base };
}

/**
 * Fewer triangles for a figure ~50-150 px tall: points of the same part closer than `cell` (m, a grid in bind space) and
 * on the same patch of the atlas (32 px buckets, so a seam between two painted islands stays a seam) become one point (the
 * first one's weights, picture place and colour; the mean position); triangles that collapse are dropped, and so are
 * duplicates. Vertex clustering: fast (a few ms a body), never moves a point more than one cell.
 */
export function simplify(P, cell) {
  const n = P.pos.length / 3, map = new Int32Array(n), key = new Map(), sum = [];
  let m = 0;
  for (let i = 0; i < n; i++) {
    // one number: 10 bits a grid axis (±12 m at 2.5 cm), 7 bits the part, 8 bits the atlas bucket (< 2^53)
    const gx = (Math.floor(P.pos[i * 3] / cell) + 512) & 1023, gy = (Math.floor(P.pos[i * 3 + 1] / cell) + 512) & 1023, gz = (Math.floor(P.pos[i * 3 + 2] / cell) + 512) & 1023;
    const bu = Math.min(15, Math.floor(P.uv[i * 2] * 16)), bv = Math.min(15, Math.floor(P.uv[i * 2 + 1] * 16));
    const k = ((gx * 1024 + gy) * 1024 + gz) * 32768 + (P.part[i] & 127) * 256 + bu * 16 + bv;
    let j = key.get(k);
    if (j === undefined) { j = m++; key.set(k, j); sum.push([i, 0, 0, 0, 0]); }
    const s = sum[j]; s[1] += P.pos[i * 3]; s[2] += P.pos[i * 3 + 1]; s[3] += P.pos[i * 3 + 2]; s[4]++;
    map[i] = j;
  }
  if (m > n * 0.9) return;                                      // nothing to gain
  const Q = { pos: new Array(m * 3), nor: new Array(m * 3), uv: new Array(m * 2), col: new Array(m * 3), si: new Array(m * 4), sw: new Array(m * 4), idx: [], part: new Array(m) };
  for (let j = 0; j < m; j++) {
    const [i, x, y, z, c] = sum[j];
    Q.pos[j * 3] = x / c; Q.pos[j * 3 + 1] = y / c; Q.pos[j * 3 + 2] = z / c;
    for (let q = 0; q < 3; q++) { Q.nor[j * 3 + q] = P.nor[i * 3 + q]; Q.col[j * 3 + q] = P.col[i * 3 + q]; }
    for (let q = 0; q < 4; q++) { Q.si[j * 4 + q] = P.si[i * 4 + q]; Q.sw[j * 4 + q] = P.sw[i * 4 + q]; }
    Q.uv[j * 2] = P.uv[i * 2]; Q.uv[j * 2 + 1] = P.uv[i * 2 + 1]; Q.part[j] = P.part[i];
  }
  const seen = new Set();
  for (let t = 0; t < P.idx.length; t += 3) {
    const a = map[P.idx[t]], b = map[P.idx[t + 1]], c = map[P.idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
    const k = (lo * 131072 + mid) * 131072 + hi;                // < 2^51 with fewer than 131072 points
    if (seen.has(k)) continue; seen.add(k);
    Q.idx.push(a, b, c);
  }
  Object.assign(P, Q);
}

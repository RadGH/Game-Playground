// Realm Kit W1b — the world's numbers the W1b tuning is judged by (tests/w1b.test.mjs and tools/w1b-stats.mjs):
//   worldStats(realm) → { land, sea, lake, lakes: { n, km2: [...], small, mid, big }, islets, coastKm,
//                         range: { km, peak, n }, high, regions: { n, meanKm2, medianKm2, bigShare }, boat, falls, rivers }
import { deflateSync } from 'node:zlib';

export function png(w, h, rgba) {
  const crcT = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c; }
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Connected pieces (4-neighbours) of cells where inside(k); returns arrays of cell ids. */
function pieces(n, inside) {
  const N = n * n, lab = new Uint8Array(N), q = new Int32Array(N), out = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (lab[k0] || !inside(k0)) continue;
    let qh = 0, qt = 0; q[qt++] = k0; lab[k0] = 1;
    while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (!lab[m] && inside(m)) { lab[m] = 1; q[qt++] = m; } } }
    out.push(q.slice(0, qt));
  }
  return out;
}
/** The longest straight extent (m) of a set of cells: the major axis of its spread (≈ length of a long belt). */
function extent(cells, n, cell) {
  let sx = 0, sz = 0; for (const k of cells) { sx += k % n; sz += Math.floor(k / n); }
  const mx = sx / cells.length, mz = sz / cells.length; let xx = 0, zz = 0, xz = 0;
  for (const k of cells) { const dx = k % n - mx, dz = Math.floor(k / n) - mz; xx += dx * dx; zz += dz * dz; xz += dx * dz; }
  const a = Math.atan2(2 * xz, xx - zz) / 2, ux = Math.cos(a), uz = Math.sin(a);
  let lo = 1e9, hi = -1e9; for (const k of cells) { const t = (k % n - mx) * ux + (Math.floor(k / n) - mz) * uz; if (t < lo) lo = t; if (t > hi) hi = t; }
  return (hi - lo + 1) * cell;
}

export function worldStats(realm) {
  const { N, cell, G, sea, lake } = realm.world, NN = N * N, ck = cell * cell / 1e6;
  let seaC = 0, lakeC = 0; for (let k = 0; k < NN; k++) { if (sea[k]) seaC++; else if (lake[k] >= 0 && !realm.water.lakes[lake[k]].dry) lakeC++; }
  const lakesKm2 = realm.water.lakes.filter(l => !l.dry).map(l => +(l.area / 1e6).toFixed(2)).sort((a, b) => b - a);
  // on a coarser copy (4 × the cell) for the shape questions
  const f = Math.max(1, Math.round(64 / cell)), n = Math.floor(N / f), c2 = cell * f;
  const at = (A, i, j) => A[(j * f + (f >> 1)) * N + i * f + (f >> 1)];
  const seaC2 = new Uint8Array(n * n), H2 = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { seaC2[j * n + i] = at(sea, i, j); H2[j * n + i] = at(G, i, j); }
  const isl = pieces(n, k => !seaC2[k]);
  const islets = isl.filter(p => p.length * c2 * c2 < 1e6).length;
  let coast = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n - 1; i++) { if (seaC2[j * n + i] !== seaC2[j * n + i + 1]) coast++; if (j < n - 1 && seaC2[j * n + i] !== seaC2[(j + 1) * n + i]) coast++; }
  // ranges: where the plates push the ground up by 500 m+ (the fields' mountain mass), joined — the longest one's
  // length (passes included: a range is the belt, not its summits) — and the highest peak
  const M2 = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) M2[j * n + i] = realm.fields.massAt((i + 0.5) * c2, (j + 0.5) * c2);
  const mt = pieces(n, k => M2[k] > 500).filter(p => p.length * c2 * c2 > 4e6);
  const rangeKm = mt.length ? Math.max(...mt.map(p => extent(p, n, c2))) / 1000 : 0;
  let peak = -1e9; for (let k = 0; k < NN; k++) if (G[k] > peak) peak = G[k];
  // above the tree line (the fields' temperature at the ground < 0.15 = bare rock and snow) and open plains (flat over ±256 m)
  let high = 0, flat = 0, land = 0;
  for (let j = 4; j < n - 4; j += 2) for (let i = 4; i < n - 4; i += 2) {
    const k = j * n + i; if (seaC2[k]) continue; land++;
    const x = (i + 0.5) * c2, z = (j + 0.5) * c2;
    if (realm.fields.tempAt(x, z, H2[k]) < 0.15) high++;
    let mx = -1e9, mn = 1e9; for (const [a, b] of [[-4, 0], [4, 0], [0, -4], [0, 4], [0, 0]]) { const h = H2[(j + b) * n + i + a]; mx = Math.max(mx, h); mn = Math.min(mn, h); }
    if (mx - mn < 25) flat++;
  }
  // province regions: joined cells of one province on the plan grid (land only)
  const g = realm.water.grid, pn = g.n, pc = g.cell * g.cell / 1e6;
  const regs = []; { const lab = new Int32Array(pn * pn).fill(-1), q = new Int32Array(pn * pn);
    for (let k0 = 0; k0 < pn * pn; k0++) { if (lab[k0] >= 0 || g.sea[k0]) continue; const pv = g.prov[k0]; let qh = 0, qt = 0; q[qt++] = k0; lab[k0] = regs.length;
      while (qh < qt) { const k = q[qh++], i = k % pn, j = (k - i) / pn; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= pn || jj >= pn) continue; const m = jj * pn + ii; if (lab[m] < 0 && !g.sea[m] && g.prov[m] === pv) { lab[m] = regs.length; q[qt++] = m; } } }
      regs.push(qt * pc); } }
  regs.sort((a, b) => b - a);
  const tot = regs.reduce((a, b) => a + b, 0);
  const big = regs.filter(a => a >= 50).reduce((a, b) => a + b, 0);
  const awMean = regs.reduce((a, b) => a + b * b, 0) / Math.max(1, tot);
  const boat = realm.boatRoutes().stats;
  const falls = realm.water.falls;
  return {
    preset: realm.L.world.preset, land: +(1 - (seaC + lakeC) / NN).toFixed(3), sea: +(seaC / NN).toFixed(3), lake: +(lakeC / NN).toFixed(4),
    lakes: { n: lakesKm2.length, km2: lakesKm2.slice(0, 12), small: lakesKm2.filter(a => a < 0.5).length, mid: lakesKm2.filter(a => a >= 0.5 && a < 3).length, big: lakesKm2.filter(a => a >= 3).length },
    islets, landPieces: isl.length, coastKm: Math.round(coast * c2 / 1000),
    range: { km: +rangeKm.toFixed(1), peak: Math.round(peak), n: mt.length }, high: +(high / Math.max(1, land)).toFixed(3), flat: +(flat / Math.max(1, land)).toFixed(3),
    regions: { n: regs.length, over1: regs.filter(a => a >= 1).length, awMeanKm2: Math.round(awMean), bigShare: +(big / Math.max(1e-9, tot)).toFixed(2), top: regs.slice(0, 6).map(a => Math.round(a)) },
    boat: { km: boat.km, fromSea: boat.kmFromSea, furthest: boat.furthestKm, routes: boat.routes, spots: boat.spots, portages: boat.portages },
    falls: { n: falls.length, over15: falls.filter(f2 => f2.top - f2.bottom >= 15).length, maxH: Math.round(Math.max(0, ...falls.map(f2 => f2.top - f2.bottom))) },
    rivers: { km: realm.water.stats.km, trunks: realm.water.stats.trunks, maxWidth: realm.water.stats.maxWidth },
  };
}

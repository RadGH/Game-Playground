// Realm Kit R5 — measure each solid rock's drawn shape, so its collider is what shows above the ground (owner
// 2026-12-11: "some rocks have much bigger collision than it seems"). Writes data/rockfit.json:
//   kinds[kind][look][lod] = { y0, dy, nb, ns, cols: [[x, z]], r: base64 bytes }   (model metres, as built at ref size)
// The rock is cut into nb height bands (dy tall from y0 up: about BAND_M at the biggest size the kind is placed at)
// and ns slices round each Biome Kit col centre (from +x toward +z, about ARC_M wide at the rim). Cell
// (k * cols + c) * ns + s holds 3
// bytes: the farthest drawn point from col c inside band k and slice s — its reach in UNIT steps rounded up (0 =
// nothing of that col there), where it sits across the slice and up the band (0..255 each). Real points, so the
// ground under each side of a rock sunk into a slope can be measured exactly; per detail level, as each tier draws
// its own shape. js/detail.js (fitCols) places every point where the instance draws it and keeps the ones between
// the ground under them and RIDE_H above.
// Run after a Biome Kit rock builder or its props.json changes:  node realmkit/tools/measure-rockfit.mjs
// tests/r5.test.mjs re-measures a sample and fails if the saved numbers drift.
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { propGeometry } = await import('../../biomekit/js/props/index.js');
const { PROPS, LOOKS } = await import('../../biomekit/js/data.js');

export const BAND_M = 0.2, ARC_M = 0.8, UNIT = 0.02;

/** Points of every triangle's surface (sampled across its area), in model metres: [x, y, z]. */
export function surfacePoints(arrays, step = 0.05) {
  const pts = [];
  for (const p of arrays) for (let t = 0; t + 8 < p.length; t += 9) {
    const e = Math.max(Math.hypot(p[t] - p[t + 3], p[t + 1] - p[t + 4], p[t + 2] - p[t + 5]), Math.hypot(p[t] - p[t + 6], p[t + 1] - p[t + 7], p[t + 2] - p[t + 8]), Math.hypot(p[t + 3] - p[t + 6], p[t + 4] - p[t + 7], p[t + 5] - p[t + 8]));
    const n = Math.max(1, Math.min(24, Math.ceil(e / step)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const a = i / n, b = j / n, c = 1 - a - b;
      pts.push(p[t] * c + p[t + 3] * a + p[t + 6] * b, p[t + 1] * c + p[t + 4] * a + p[t + 7] * b, p[t + 2] * c + p[t + 5] * a + p[t + 8] * b);
    }
  }
  return pts;
}
/** A geometry's triangles as a flat array (an indexed one expanded). */
export function triangles(g) {
  const a = g.getAttribute('position').array; if (!g.index) return a;
  const ix = g.index.array, o = new Float32Array(ix.length * 3);
  for (let i = 0; i < ix.length; i++) { o[i * 3] = a[ix[i] * 3]; o[i * 3 + 1] = a[ix[i] * 3 + 1]; o[i * 3 + 2] = a[ix[i] * 3 + 2]; }
  return o;
}

/** The fit of one look at one detail level. */
export function measureFit(kind, look, lod = 1) {
  const P = PROPS.kinds[kind], L = P.looks[look % LOOKS];
  const g = propGeometry(kind, { look, lod, fresh: true }).geometry, pts = surfacePoints([triangles(g)]);
  g.dispose();
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 1; i < pts.length; i += 3) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
  const big = P.sizeIs === 'scale' ? P.size[1] : P.size[1] / P.ref;
  const nb = Math.max(8, Math.min(64, Math.ceil((y1 - y0) * big / BAND_M))), dy = (y1 - y0) / nb || 1;
  const cols = L.cols.map(([x, z, r]) => [x * P.ref, z * P.ref, r * P.ref]);
  // slices about ARC_M wide round the rim at the biggest size (16 … 64)
  const rim = Math.max(...cols.map(c => c[2])) * 1.3 * big, SECTORS = Math.max(16, Math.min(64, Math.ceil(2 * Math.PI * rim / ARC_M)));
  const R = new Array(nb * cols.length * SECTORS).fill(0), A = R.slice(), Y = R.slice();
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], z = pts[i + 2];
    // the col this point belongs to: the one it is deepest inside (or least outside), relative to its size
    let best = 0, bd = Infinity;
    for (let c = 0; c < cols.length; c++) { const d = Math.hypot(x - cols[c][0], z - cols[c][1]) / cols[c][2]; if (d < bd) { bd = d; best = c; } }
    const k = Math.min(nb - 1, Math.floor((y - y0) / dy)), dx = x - cols[best][0], dz = z - cols[best][1], d = Math.hypot(dx, dz);
    // the slice (0 … SECTORS), and where in its slice / band this point sits (0..1)
    const u = ((Math.atan2(dz, dx) / (2 * Math.PI) + 1) % 1) * SECTORS, sec = Math.min(SECTORS - 1, Math.floor(u)), o = (k * cols.length + best) * SECTORS + sec;
    if (d > R[o]) { R[o] = d; A[o] = u - sec; Y[o] = Math.min(1, (y - y0) / dy - k); }
  }
  const r4 = v => Math.round(v * 10000) / 10000;
  const bytes = R.flatMap((v, i) => {
    const q = Math.ceil(v / UNIT - 1e-6);
    if (q > 255) throw new Error(`${kind}: reach ${v.toFixed(2)} m is past what a byte holds`);
    return [q, Math.round(A[i] * 255), Math.round(Y[i] * 255)];
  });
  return { y0: r4(y0), dy: r4(dy), nb, ns: SECTORS, cols: cols.map(([x, z]) => [r4(x), r4(z)]), r: Buffer.from(bytes).toString('base64') };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/measure-rockfit.mjs')) {
  const kinds = {};
  for (const [kind, P] of Object.entries(PROPS.kinds)) {
    if (!P.solid || P.group !== 'rocks') continue;            // rocks only: trunks, cacti and stems keep Biome Kit's cols
    kinds[kind] = [];
    for (let look = 0; look < LOOKS; look++) kinds[kind].push([0, 1, 2].map(lod => measureFit(kind, look, lod)));
  }
  const about = 'Realm Kit R5: every solid Biome Kit rock look measured per detail level by height band and direction (tools/measure-rockfit.mjs explains the layout). js/detail.js fitCols turns it into the collider of the part above the ground.';
  const head = JSON.stringify({ _about: about, unit: UNIT, bandM: BAND_M, arcM: ARC_M }, null, 2).slice(0, -2);
  const lines = Object.entries(kinds).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  fs.writeFileSync(new URL('../data/rockfit.json', import.meta.url), `${head},\n  "kinds": {\n${lines.join(',\n')}\n  }\n}\n`);
  console.log(`rockfit.json: ${Object.keys(kinds).length} solid rock kinds × ${LOOKS} looks × 3 detail levels`);
}

#!/usr/bin/env node
// A picture of the March as the sim sees it (no browser): cell kinds with hill shading, trees, lairs (hard ones ringed),
// the six waystones, the towns, and the walked way from the Crossing to the Black Keep's door. Prints the map's measures
// (blocked share, water, woods, walk lengths) — the numbers PLAN "The map" holds it to.
//   node prototypes/crownmarch/tools/march-preview.mjs [--out prototypes/crownmarch/tests/shots/r1/march-plan.png] [--scale 2]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
import { createFlows, UNREACHED } from '../js/sim/flow.js';
import { KIND } from '../js/sim/grid.js';
import { marchMeasures } from './measures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = flag('--out', join(HERE, '../tests/shots/r1/march-plan.png'));
const S = +flag('--scale', 2);

const spec = JSON.parse(readFileSync(join(HERE, '../data/march.json'), 'utf8'));
await loadMarchKits();
const t0 = Date.now();
const M = buildMarch(spec);
const buildMs = Date.now() - t0;
const { grid, nx, nz } = M;
const W = nx * S, H = nz * S;
const px = new Uint8Array(W * H * 3);
const COL = {
  [KIND.OPEN]: [122, 150, 84], [KIND.WOOD]: [84, 118, 64], [KIND.RIDGE]: [128, 118, 104], [KIND.WATER]: [64, 108, 150],
  [KIND.SHALLOW]: [110, 156, 172], [KIND.BRIDGE]: [176, 140, 96], [KIND.KEEP]: [46, 40, 44], [KIND.TOWN]: [200, 176, 120],
  [KIND.CLIFF]: [104, 96, 88], [KIND.BURNT]: [112, 96, 82], [KIND.CROSSING]: [214, 190, 130],
};
const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const k = (y * W + x) * 3; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; };
const CX = nx + 1;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const c = j * nx + i, col = COL[grid.kind[c]] || [255, 0, 255];
  // light from the north-west
  const h = M.heights, dzdx = (h[j * CX + i + 1] - h[j * CX + i]) / 4, dzdz = (h[(j + 1) * CX + i] - h[j * CX + i]) / 4;
  const shade = Math.max(0.55, Math.min(1.35, 1 - 0.35 * (dzdx + dzdz)));
  const blocked = grid.block[c] && grid.kind[c] !== KIND.WATER && grid.kind[c] !== KIND.RIDGE && grid.kind[c] !== KIND.CLIFF && grid.kind[c] !== KIND.KEEP;
  const cc = col.map(v => Math.min(255, Math.round(v * shade)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) set(i * S + x, j * S + y, blocked ? [36, 62, 34] : cc);
}
const toPx = (x, z) => [Math.round((x - M.minX) / 4 * S), Math.round((z - M.minZ) / 4 * S)];
const disc = (x, z, r, c) => { const [cx, cy] = toPx(x, z); for (let y = -r; y <= r; y++) for (let x2 = -r; x2 <= r; x2++) if (x2 * x2 + y * y <= r * r) set(cx + x2, cy + y, c); };
const ring = (x, z, r, c) => { const [cx, cy] = toPx(x, z); for (let a = 0; a < 64; a++) set(Math.round(cx + Math.cos(a / 64 * 6.283) * r), Math.round(cy + Math.sin(a / 64 * 6.283) * r), c); };
for (const l of M.lairs) { disc(l.x, l.z, 3, [150, 60, 190]); if (l.hard) ring(l.x, l.z, 6, [240, 240, 240]); }
for (const w of M.places.waystones) disc(w.at[0], w.at[1], 5, [90, 220, 220]);
for (const t of M.places.towns) ring(t.at[0], t.at[1], 14, [255, 220, 90]);
disc(...M.places.crossing.at, 6, [255, 230, 80]);
disc(...M.places.keep.at, 8, [220, 40, 40]);

const ms = marchMeasures(M);
// the walked way to the keep
const F = createFlows(grid);
const f = F.field([ms.keepDoorCell]);
let c = grid.cellAt(...M.places.crossing.at);
for (let g = 0; g < 4000 && c >= 0; g++) { const [x, z] = grid.centre(c); disc(x, z, 1, [255, 255, 0]); const n = F.next(f, c); if (n < 0) break; c = n; }

function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const crcT = []; for (let n = 0; n < 256; n++) { let k = n; for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; crcT[n] = k >>> 0; }
  const crc = b => { let x = 0xffffffff; for (const v of b) x = crcT[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(w, 0); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = 2; hdr[10] = 0; hdr[11] = 0; hdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, png(W, H, px));
console.log(JSON.stringify({ buildMs, ...ms, out: OUT }, null, 1));

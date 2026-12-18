#!/usr/bin/env node
// R8: a picture of the Black Keep's land as the sim sees it (no browser): the crag, the curtain, the gorge, the Burnt Fields,
// and every garrison spot laid by js/sim/keep.js (the Iron Regent's people red, the Rebels orange, stationary guards and
// catapults ringed, the Iron Regent the big gold disc), plus the walked way from the Crossing to his spot.
//   node prototypes/crownmarch/tools/keep-plan.mjs [--out prototypes/crownmarch/tests/shots/r8/keep-plan.png] [--scale 4]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
import { createFlows } from '../js/sim/flow.js';
import { KIND } from '../js/sim/grid.js';
import { layKeep } from '../js/sim/keep.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = flag('--out', join(HERE, '../tests/shots/r8/keep-plan.png'));
const S = +flag('--scale', 4);
const read = p => JSON.parse(readFileSync(join(HERE, p), 'utf8'));
const spec = read('../data/march.json'), KD = read('../data/keep.json'), rules = read('../data/combat.json'), foes = read('../data/foes.json');
await loadMarchKits();
const M = buildMarch(spec), { grid, nx } = M;
const K = M.places.keep, L = layKeep(M, KD, rules);
// the crop: the Keep's land (crag + Burnt Fields)
const x0 = M.minX, z0 = M.minZ, x1 = -150, z1 = -150;
const i0 = Math.floor((x0 - M.minX) / 4), j0 = Math.floor((z0 - M.minZ) / 4), i1 = Math.floor((x1 - M.minX) / 4), j1 = Math.floor((z1 - M.minZ) / 4);
const W = (i1 - i0) * S, H = (j1 - j0) * S, px = new Uint8Array(W * H * 3);
const COL = { [KIND.OPEN]: [122, 150, 84], [KIND.WOOD]: [84, 118, 64], [KIND.RIDGE]: [128, 118, 104], [KIND.WATER]: [64, 108, 150], [KIND.SHALLOW]: [110, 156, 172], [KIND.BRIDGE]: [176, 140, 96], [KIND.KEEP]: [86, 80, 84], [KIND.TOWN]: [200, 176, 120], [KIND.CLIFF]: [104, 96, 88], [KIND.BURNT]: [132, 112, 92], [KIND.CROSSING]: [214, 190, 130] };
const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const k = (y * W + x) * 3; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; };
for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
  const c = j * nx + i, col = COL[grid.kind[c]] || [255, 0, 255];
  const blocked = grid.block[c] && grid.kind[c] !== KIND.WATER && grid.kind[c] !== KIND.RIDGE && grid.kind[c] !== KIND.CLIFF;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) set((i - i0) * S + x, (j - j0) * S + y, blocked ? [40, 34, 38] : col);
}
const toPx = (x, z) => [Math.round((x - x0) / 4 * S), Math.round((z - z0) / 4 * S)];
const disc = (x, z, r, c) => { const [cx, cy] = toPx(x, z); for (let y = -r; y <= r; y++) for (let x2 = -r; x2 <= r; x2++) if (x2 * x2 + y * y <= r * r) set(cx + x2, cy + y, c); };
const ring = (x, z, r, c) => { const [cx, cy] = toPx(x, z); for (let a = 0; a < 96; a++) set(Math.round(cx + Math.cos(a / 96 * 6.283) * r), Math.round(cy + Math.sin(a / 96 * 6.283) * r), c); };
// the walked way to the Iron Regent
const F = createFlows(grid), f = F.field([grid.cellAt(L.boss[0], L.boss[1])]);
let c = grid.cellAt(...M.places.crossing.at), steps = 0;
for (; steps < 4000 && c >= 0; steps++) { const [x, z] = grid.centre(c); if (x < x1 && z < z1) disc(x, z, 1, [255, 255, 0]); const n = F.next(f, c); if (n < 0) break; c = n; }
for (const s of L.spots) {
  const fixed = (foes[s.kind]?.speed ?? 1) <= 0.02;
  disc(s.at[0], s.at[1], 2, s.side === 'rebels' ? [255, 150, 40] : [230, 40, 50]);
  if (fixed) ring(s.at[0], s.at[1], 4, [255, 255, 255]);
}
disc(L.boss[0], L.boss[1], 7, [255, 210, 60]); ring(L.boss[0], L.boss[1], 9, [0, 0, 0]);
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const crcT = []; for (let n = 0; n < 256; n++) { let k = n; for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; crcT[n] = k >>> 0; }
  const crc = b => { let x = 0xffffffff; for (const v of b) x = crcT[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(w, 0); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, png(W, H, px));
console.log(JSON.stringify({ out: OUT, spots: L.spots.length, keep: L.spots.filter(s => s.side === 'keep').length + 1, rebels: L.spots.filter(s => s.side === 'rebels').length, walkToBoss: Math.round(steps * 4), boss: L.boss.map(Math.round) }));

// Draws a generated region as a PNG (for looking at the map generator without a browser).
//   node tools/map-png.mjs <seed> <kind> <out.png>
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { generateRegion, N, LAND, WATER, PARCEL } from '../js/sim/worldgen.js';

export function png(w, h, rgb) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const [seed = 1, kind = 'valley', out = 'map.png'] = process.argv.slice(2);
const t0 = Date.now();
const W = generateRegion({ seed: +seed, kind });
console.log('ms', Date.now() - t0, 'rivers', JSON.stringify(W.rivers), 'lakes', JSON.stringify(W.lakes), 'links', JSON.stringify(W.edgeLinks));
const S = 3, img = Buffer.alloc(N * S * N * S * 3);
const cnt = {};
for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
  const i = z * N + x, h = (W.H[z * (N + 1) + x]);
  let c;
  if (W.water[i] === WATER.SEA) c = [40, 80, 140]; else if (W.water[i] === WATER.LAKE) c = [60, 110, 170]; else if (W.water[i] === WATER.RIVER) c = [70, 130, 190];
  else {
    const l = W.land[i]; cnt[l] = (cnt[l] || 0) + 1;
    c = l === LAND.FOREST ? [50, 100, 50] : l === LAND.FARM ? [170, 170, 90] : l === LAND.ROCK ? [130, 120, 115] : l === LAND.SAND ? [220, 205, 150] : l === LAND.ORE ? [150, 90, 70] : [110, 150, 80];
    const k = 0.75 + Math.min(1, h / 200) * 0.5; c = c.map(v => Math.min(255, v * k));
  }
  if (x % PARCEL === 0 || z % PARCEL === 0) c = c.map(v => v * 0.7);
  for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const o = ((z * S + dy) * N * S + x * S + dx) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; }
}
console.log('land counts', JSON.stringify(cnt), 'traits', W.parcels.map(p => p.trait[0]).join(''));
writeFileSync(out, png(N * S, N * S, img));

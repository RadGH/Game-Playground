// Realm Kit — write a realm's map as PNG pictures (land, provinces, height) and print its numbers.
//   node realmkit/tools/map.mjs [--seed N] [--size M] [--plan N] [--px N] [--out dir] [--preset P] [--grid N]
//                               [--modes land,provinces,height] [--win x0,z0,span[,tag]]… [brief.json]
//   --win: extra close-ups (metres), each written as seedN-<tag>-<mode>.png
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { generateRealm } from '../js/realm.js';
import { renderMap } from '../js/mapimage.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const briefFile = process.argv.slice(2).find(a => a.endsWith('.json'));
const brief = briefFile ? JSON.parse(readFileSync(briefFile, 'utf8')) : {};
if (arg('size')) brief.size = +arg('size');
if (arg('plan')) brief.plan = +arg('plan');
if (arg('preset')) brief.preset = arg('preset');
if (arg('grid')) brief.grid = +arg('grid');
const seed = +arg('seed', 1), px = +arg('px', 512), out = arg('out', 'realmkit/shots/map');
mkdirSync(out, { recursive: true });

export function png(w, h, rgba) {
  const crcT = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c; }
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const t0 = Date.now();
const realm = generateRealm(brief, seed, { onStage: (s, ms) => console.log(`  ${s}: ${ms} ms`) });
console.log('generated in', Date.now() - t0, 'ms', JSON.stringify(realm.stats));
const wins = [[0, 0, realm.size, '']];
process.argv.forEach((a, i) => { if (a === '--win') { const [x0, z0, span, tag] = process.argv[i + 1].split(','); wins.push([+x0, +z0, +span, tag || `${x0}_${z0}_${span}`]); } });
for (const [x0, z0, span, tag] of wins) for (const mode of (arg('modes', 'land,provinces')).split(',')) {
  const t1 = Date.now();
  const img = renderMap(realm, px, { mode, x0, z0, span });
  writeFileSync(`${out}/seed${seed}${tag ? '-' + tag : ''}-${mode}.png`, png(px, px, img));
  console.log(mode, tag, Date.now() - t1, 'ms');
}
const kinds = {}; for (const f of realm.features) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
console.log('features', JSON.stringify(kinds));
console.log('lands', realm.features.filter(f => f.kind === 'land').map(f => `${f.province}:${f.size}km2`).join(' '));

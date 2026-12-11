// Realm Kit W1b: a contact sheet of PNG maps (no browser). node realmkit/tools/w1b-sheet.mjs out.png cols a.png b.png …
// (labels: the file names). Uses the same PNG writer as the maps; decodes our own PNGs (8-bit RGBA, filter 0).
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { png } from './w1b-measure.mjs';
const [out, cols0, ...files] = process.argv.slice(2), cols = +cols0;
const dec = f => { const b = readFileSync(f); let o = 8, w = 0, h = 0; const id = [];
  while (o < b.length) { const len = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); } if (t === 'IDAT') id.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = inflateSync(Buffer.concat(id)), px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) raw.copy(px, y * w * 4, y * (w * 4 + 1) + 1, (y + 1) * (w * 4 + 1)); return { w, h, px }; };
const ims = files.map(dec), W = ims[0].w, H = ims[0].h, gap = 4, rows = Math.ceil(ims.length / cols);
const OW = cols * W + (cols - 1) * gap, OH = rows * H + (rows - 1) * gap, o = new Uint8Array(OW * OH * 4).fill(30);
ims.forEach((im, t) => { const ox = (t % cols) * (W + gap), oy = Math.floor(t / cols) * (H + gap); for (let y = 0; y < Math.min(H, im.h); y++) o.set(im.px.subarray(y * im.w * 4, y * im.w * 4 + Math.min(W, im.w) * 4), ((oy + y) * OW + ox) * 4); });
for (let k = 3; k < o.length; k += 4) o[k] = 255;
writeFileSync(out, png(OW, OH, o));

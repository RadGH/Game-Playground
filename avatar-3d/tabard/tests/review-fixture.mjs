// Tabard art review test fixture: a "returned" kit made from the newest review kit, as the artist would send it back.
//   one changed texture: the man's Highmoor painting with a red stripe across the chest box
//   one changed prop:   the sallet reshaped (8% bigger), still pointing at its PNG by name
//   one untouched file, the manifest, and a .psd the game does not use
// node tests/review-fixture.mjs → build/review-test/return.zip (also used by tests/review.spec.js and review.test.js)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { writeZip } from '../js/zip.js';
import { parseGlb, buildGlb } from '../js/glb.js';
import { T, pyImages, zipFiles, readJSON } from '../tools/review-lib.mjs';

export const STRIPE = { box: [40, 150, 430, 36], color: [220, 30, 30] };   // inside torso_upper [0, 0, 512, 288]

/** Scale a .glb's POSITION data (and min / max) by k: a stand-in for an artist's reshaped mesh. */
export function scaleGlb(bytes, k) {
  const g = parseGlb(bytes); const J = g.json; const dv = new DataView(g.bin.buffer, g.bin.byteOffset, g.bin.byteLength);
  const done = new Set();
  for (const m of J.meshes) for (const p of m.primitives) {
    const ai = p.attributes.POSITION; if (done.has(ai)) continue; done.add(ai);
    const a = J.accessors[ai], bv = J.bufferViews[a.bufferView], base = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || 12;
    for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) { const o = base + i * stride + c * 4; dv.setFloat32(o, dv.getFloat32(o, true) * k, true); }
    a.min = a.min.map(v => v * k); a.max = a.max.map(v => v * k);
  }
  return buildGlb(g);
}

export async function makeFixture({ out = path.join(T, 'build/review-test/return.zip'), folder = true } = {}) {
  const latest = readJSON(path.join(T, 'review-kit/latest.json'));
  const files = await zipFiles(fs.readFileSync(path.join(T, 'review-kit', latest.file)));
  const tmp = path.join(T, 'build/review-test'); fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'orig.png'), files.get('body-paintings/male/highmoor.png'));
  pyImages([{ op: 'rect', in: path.join(tmp, 'orig.png'), out: path.join(tmp, 'edited.png'), ...STRIPE }]);
  const root = folder ? 'tabard-review-kit-returned/' : '';
  const pick = new Map([
    ['manifest.json', files.get('manifest.json')],
    ['body-paintings/male/highmoor.png', new Uint8Array(fs.readFileSync(path.join(tmp, 'edited.png')))],
    ['props/sallet_highmoor.glb', scaleGlb(files.get('props/sallet_highmoor.glb'), 1.08)],
    ['props/belt_highmoor.png', files.get('props/belt_highmoor.png')],            // sent back unchanged
    ['body-paintings/male/highmoor.psd', new TextEncoder().encode('8BPS layered file')],   // not used by the game
  ]);
  const zip = writeZip([...pick].map(([p, d]) => ({ name: root + p, data: d })), { deflate: u8 => new Uint8Array(zlib.deflateRawSync(u8)) });
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, zip);
  return { out, kit: latest };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('review-fixture.mjs')) {
  const r = await makeFixture(); console.log('RES', r.out, fs.statSync(r.out).size, 'bytes');
}

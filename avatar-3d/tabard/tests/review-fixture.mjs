// Tabard art review test fixture: a "returned" kit made from the newest review kit (v2), as the artist would send it back.
//   one changed texture:     the man's Highmoor body texture with a red stripe across the chest box
//   one changed paint sheet: the belt's sheet (paint-sheets/belt_highmoor.jpg) with a red band painted on the figures
//                            only (inside its outline), saved as JPEG like the kit's own
//   one changed prop:        the sallet reshaped (8% bigger), still pointing at its PNG by name
//   one untouched texture, the manifest, and a .psd the game does not use
// node tests/review-fixture.mjs → build/review-test/return.zip (also used by tests/review.spec.js and review.test.js)
// makeFixture({ sheet: 'helmet_sallet_highmoor', reshape: null, sheetAs: 'png' }) makes other returns (the importer
// trial runs in a scratch tree, tools/review-import.mjs).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { writeZip } from '../js/zip.js';
import { parseGlb, buildGlb } from '../js/glb.js';
import { T, pyImages, zipFiles, readJSON } from '../tools/review-lib.mjs';

export const STRIPE = { box: [40, 150, 430, 36], color: [220, 30, 30] };   // inside torso_upper [0, 0, 512, 288]
export const SHEET_BAND = { box: [0, 430, 1536, 60], color: [200, 20, 160] }; // across every view; only on the figures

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

export async function makeFixture({ out = path.join(T, 'build/review-test/return.zip'), folder = true, sheet = 'belt_highmoor', sheetAs = 'jpg',
  reshape = 'sallet_highmoor', texture = 'textures/bodies/male/highmoor.png', extra = [] } = {}) {
  const latest = readJSON(path.join(T, 'review-kit/latest.json'));
  const files = await zipFiles(fs.readFileSync(path.join(T, 'review-kit', latest.file)));
  const tmp = path.join(T, 'build/review-test'); fs.mkdirSync(tmp, { recursive: true });
  const pick = new Map([['manifest.json', files.get('manifest.json')]]);
  if (texture) {
    fs.writeFileSync(path.join(tmp, 'orig.png'), files.get(texture));
    pyImages([{ op: 'rect', in: path.join(tmp, 'orig.png'), out: path.join(tmp, 'edited.png'), ...STRIPE }]);
    pick.set(texture, new Uint8Array(fs.readFileSync(path.join(tmp, 'edited.png'))));
  }
  if (sheet) {
    fs.writeFileSync(path.join(tmp, 'sheet.jpg'), files.get(`paint-sheets/${sheet}.jpg`));
    fs.writeFileSync(path.join(tmp, 'sheet_outline.png'), files.get(`paint-sheets/${sheet}_outline.png`));
    const o = path.join(tmp, `sheet_edited.${sheetAs}`);
    pyImages([{ op: 'rect', in: path.join(tmp, 'sheet.jpg'), out: o, only: path.join(tmp, 'sheet_outline.png'), ...SHEET_BAND }]);
    pick.set(`paint-sheets/${sheet}.${sheetAs}`, new Uint8Array(fs.readFileSync(o)));
  }
  if (reshape) pick.set(`props/${reshape}.glb`, scaleGlb(files.get(`props/${reshape}.glb`), 1.08));
  pick.set('textures/props/belt_highmoor.png', files.get('textures/props/belt_highmoor.png'));          // sent back unchanged
  pick.set('textures/bodies/male/highmoor.psd', new TextEncoder().encode('8BPS layered file'));      // not used by the game
  for (const [p, d] of extra) pick.set(p, d);
  const root = folder ? 'tabard-review-kit-returned/' : '';
  const zip = writeZip([...pick].map(([p, d]) => ({ name: root + p, data: d })), { deflate: u8 => new Uint8Array(zlib.deflateRawSync(u8)) });
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, zip);
  return { out, kit: latest };
}

if (process.argv[1] && (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('review-fixture.mjs'))) {
  const a = process.argv.slice(2), o = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
  const r = await makeFixture({ ...(o('out') ? { out: path.resolve(o('out')) } : {}), ...(o('sheet') ? { sheet: o('sheet') } : {}), ...(o('as') ? { sheetAs: o('as') } : {}),
    ...(a.includes('--no-reshape') ? { reshape: null } : {}) });
  console.log('RES', r.out, fs.statSync(r.out).size, 'bytes');
}

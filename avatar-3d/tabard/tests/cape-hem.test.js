// Cape see-through checks (owner F14, 2026-12-03: the Tattered Wayfarer's torn hem showed solid black).
// A prop marked `seeThrough` must carry an alpha channel in its painting (tabard.js cuts at alphaTest 0.5), and so must its
// emblem-free copy (`plain`, shown while a banner is on). The bake used to save the painting without one (tb_project.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROPS = JSON.parse(readFileSync(join(T, 'data/props.json'), 'utf8')).props;
const AREAS = JSON.parse(readFileSync(join(T, 'data/brand-areas.json'), 'utf8'));

/** The glb's first embedded image (bytes). */
function glbImage(file) {
  const b = readFileSync(file), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), off = 20 + jl + 8;
  const bv = J.bufferViews[J.images[0].bufferView], o = off + (bv.byteOffset || 0);
  return { bytes: b.subarray(o, o + bv.byteLength), mime: J.images[0].mimeType };
}
/** Does a WebP / PNG carry an alpha channel? (WebP: VP8X alpha flag or VP8L alpha bit; PNG: colour type 4 or 6.) */
function hasAlpha(bytes) {
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') {
    const kind = bytes.subarray(12, 16).toString();
    if (kind === 'VP8X') return !!(bytes[20] & 0x10);
    if (kind === 'VP8L') return !!((bytes.readUInt32LE(21) >>> 28) & 1);
    return false;   // plain VP8: never an alpha
  }
  if (bytes.readUInt32BE(0) === 0x89504e47) return [4, 6].includes(bytes[25]);
  return false;
}

test('see-through props carry an alpha in their painting and in their banner copy', () => {
  const see = Object.keys(PROPS).filter(id => PROPS[id].seeThrough);
  assert.ok(see.length >= 2, 'the tattered capes are marked seeThrough');
  for (const id of see) {
    const f = join(T, 'models/props', id + '.glb');
    if (!existsSync(f)) continue;
    assert.ok(hasAlpha(glbImage(f).bytes), `${id}.glb: painting has no alpha — its torn hem shows black (re-bake: tb_prop.py -- bake ${id})`);
    const plain = AREAS.props?.[id]?.plain;
    if (plain) assert.ok(hasAlpha(readFileSync(join(T, 'models/props', plain))), `${plain}: no alpha (re-run tools/plain_emblem.py ${id})`);
  }
});

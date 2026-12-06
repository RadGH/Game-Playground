// Reports #274 / #275 (owner 2026-12-05): "The distance LOD for humans is unrecognizable"; "LOD corpses are still
// standing up". The far tier's own mip chain keeps thin things (a spear a pixel wide) and never darkens edges; the card
// bake frames the soldier from the ground; the dead lie flat and sink away; the baked tier reaches further on computers.
// The pictures themselves: tools/check-lod.mjs (shots/lod/, before / after at 20 / 50 / 100 / 200 m).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cutoutMips, MIP_MIN } from '../js/render/cutout-mips.js';

const src = p => readFileSync(new URL('../js/render/' + p, import.meta.url), 'utf8');

/** A 2-cell atlas (cells 32 × 48): a bright one-pixel spear down cell 0, nothing else; the normal atlas all "up". */
function atlas() {
  const cw = 32, ch = 48, W = cw * 2, H = ch;
  const col = new Uint8Array(W * H * 4), nrm = new Uint8Array(W * H * 4);
  for (let y = 4; y < 44; y++) { const i = (y * W + 15) * 4; col[i] = 240; col[i + 1] = 220; col[i + 2] = 200; col[i + 3] = 255; nrm[i] = 128; nrm[i + 1] = 255; nrm[i + 2] = 128; nrm[i + 3] = 200; }
  return { col, nrm, W, H, cw, ch };
}

test('#274 the mip chain keeps a one-pixel spear at every level, at full colour (no dark halo)', () => {
  const A = atlas();
  const L = cutoutMips(A.col, A.nrm, A.W, A.H, A.cw, A.ch);
  assert.ok(L.length >= 3, 'a few levels: ' + L.length);
  for (const lv of L) {
    let best = 0, rgb = null;
    for (let y = 0; y < lv.height; y++) for (let x = 0; x < lv.width / 2; x++) { const i = (y * lv.width + x) * 4; if (lv.col[i + 3] > best) { best = lv.col[i + 3]; rgb = [lv.col[i], lv.col[i + 1], lv.col[i + 2]]; } }
    assert.ok(best >= 128, `level ${lv.width}×${lv.height}: the spear still passes the cut-out test (alpha ${best})`);
    assert.ok(rgb[0] >= 230, `level ${lv.width}×${lv.height}: its colour is not averaged with the empty black (${rgb})`);
  }
  // nothing leaks into the empty neighbour cell
  const last = L.at(-1);
  for (let y = 0; y < last.height; y++) for (let x = last.width / 2; x < last.width; x++) assert.equal(last.col[(y * last.width + x) * 4 + 3], 0);
});

test('#274 the chain stops before a cell is smaller than the empty border round it', () => {
  const A = atlas();
  const L = cutoutMips(A.col, A.nrm, A.W, A.H, A.cw, A.ch);
  const k = A.W / L.at(-1).width;
  assert.ok(A.cw / k >= MIP_MIN && A.ch / k >= MIP_MIN);
});

test('#274 the card bake frames the whole soldier from the ground, lit later by the battle\'s own lights', () => {
  const far = src('army-far.js');
  assert.doesNotMatch(far, /cam\.position\.set\(0, h \* 0\.18/, 'no camera lifted to 18 % of the height (it cut the feet off)');
  assert.match(far, /vat\.reach/, 'framed for the reach of every frame (spear tips)');
  assert.match(far, /uAlbedoOut: 1/); assert.match(far, /uNormalOut: 1/);
  assert.match(far, /uSunDir/); assert.match(src('army.js'), /readLights\(scene, lights\)/);
  assert.match(src('army-mid.js'), /uAlbedoOut > 0\.5/);
});

test('#275 the dead lie flat far away and sink away later; #274 the baked tier reaches further on computers', () => {
  const army = src('army.js');
  assert.match(army, /flat \? v\.imp\.columns\.dead/, 'a dead far soldier uses the lying-flat picture');
  assert.match(src('army-far.js'), /iAnim\.y < 0\.0/, 'the card shader lays it on the ground');
  const q = name => { const m = new RegExp(name + ":\\s*\\{([^}]*)\\}").exec(army); return Object.fromEntries(m[1].split(',').map(p => p.split(':').map(x => x.trim())).map(([k, v]) => [k, Number(v)])); };
  const D = q('desktop'), P = q('phone');
  for (const Q of [D, P]) { assert.ok(Q.corpseLinger >= 8 && Q.corpseSink >= 2, 'the dead lie a while, then sink'); }
  assert.ok(D.farR >= 75, 'computers: baked soldiers out to ' + D.farR + ' m');
  assert.ok(P.farR >= 34, 'phones: ' + P.farR + ' m');
});

// Tree Kit — T1 colour pass (js/grade.js): node --test treekit/tests/grade.test.mjs
// No texel below the value floor, darks keep a colour (and turn toward the profile's shadow hue), lights barely move,
// species keep their own hue, transparent edges padded with colour. The real painted atlases are measured in a browser
// by treekit/tests/t1-shots.mjs (the same floor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradePixels, padPixels, GRADES, valueOf } from '../js/grade.js';

const hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx / 255]; };
/** every colour of an 8-bit cube (step 15) as one picture, fully opaque, plus a black and an ink line */
function cube() {
  const cols = [];
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) cols.push([r, g, b]);
  cols.push([0, 0, 0], [8, 10, 6], [21, 35, 14], [26, 20, 16]);
  const px = new Uint8ClampedArray(cols.length * 4);
  cols.forEach((c, i) => { px.set(c, i * 4); px[i * 4 + 3] = 255; });
  return { px, w: cols.length, cols };
}

for (const name of Object.keys(GRADES)) {
  test(`${name}: no texel under the value floor (${GRADES[name].floor}), black included`, () => {
    const { px, w } = cube();
    gradePixels(px, w, 1, name);
    let min = 1;
    for (let i = 0; i < w; i++) min = Math.min(min, valueOf(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]));
    assert.ok(min >= GRADES[name].floor - 1 / 255, `darkest value ${min.toFixed(3)}`);
  });
}

test('leaf darks are deep colours toward blue-green, not grey; lights barely move; hues kept', () => {
  const samples = { inkGreen: [21, 35, 14], darkGreen: [30, 60, 25], midGreen: [70, 120, 45], light: [170, 210, 120], red: [190, 50, 40], black: [0, 0, 0] };
  const keys = Object.keys(samples), px = new Uint8ClampedArray(keys.length * 4);
  keys.forEach((k, i) => { px.set(samples[k], i * 4); px[i * 4 + 3] = 255; });
  gradePixels(px, keys.length, 1, 'leaf');
  const out = Object.fromEntries(keys.map((k, i) => [k, hsv(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])]));
  for (const k of ['inkGreen', 'darkGreen', 'black']) {
    assert.ok(out[k][1] >= 0.3, `${k} keeps colour (saturation ${out[k][1].toFixed(2)})`);
    assert.ok(out[k][0] > 110 && out[k][0] < 190, `${k} hue ${out[k][0].toFixed(0)} is green to blue-green`);
  }
  assert.ok(out.inkGreen[0] > hsv(...samples.inkGreen)[0], 'the ink green turned toward blue-green');
  const [, , vl] = out.light; assert.ok(vl >= 210 / 255 && vl - 210 / 255 < 0.08, `a light leaf is lifted only a little (${vl.toFixed(3)})`);
  assert.ok(out.red[0] < 20 || out.red[0] > 340, `a red leaf stays red (hue ${out.red[0].toFixed(0)})`);
  assert.ok(out.midGreen[2] > 120 / 255, 'mid greens are lifted');
});

test('bark darks turn warm brown / plum; birch stays pale', () => {
  const px = new Uint8ClampedArray([26, 20, 16, 255, 0, 0, 0, 255, 201, 195, 184, 255, 58, 53, 51, 255]);
  const bk = px.slice(0, 8), bi = px.slice(8);
  gradePixels(bk, 2, 1, 'bark'); gradePixels(bi, 2, 1, 'birch');
  for (let i = 0; i < 2; i++) {
    const [h, s] = hsv(bk[i * 4], bk[i * 4 + 1], bk[i * 4 + 2]);
    assert.ok((h > 300 || h < 40) && s > 0.25, `bark dark ${i}: hue ${h.toFixed(0)}, saturation ${s.toFixed(2)}`);
  }
  assert.ok(valueOf(bi[0], bi[1], bi[2]) > 0.78, 'birch paper stays pale');
  const [h2, s2] = hsv(bi[4], bi[5], bi[6]); assert.ok((h2 > 250 || h2 < 40) && s2 >= 0.15, `birch lenticel a warm or plum grey, not neutral (hue ${h2.toFixed(0)}, saturation ${s2.toFixed(2)})`);
});

test('transparent texels around a leaf take its colour (no black in the mipmaps), alpha untouched', () => {
  const w = 16, h = 16, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) px.set([60, 140, 50, 255], (y * w + x) * 4);
  padPixels(px, w, h, 4);
  for (const [x, y] of [[5, 5], [3, 8], [2, 2], [13, 13]]) {
    const o = (y * w + x) * 4;
    assert.equal(px[o + 3], 0, 'still transparent');
    assert.deepEqual([px[o], px[o + 1], px[o + 2]], [60, 140, 50], `(${x}, ${y}) padded with the leaf colour`);
  }
  // a pad stays inside its cell rect
  const q = new Uint8ClampedArray(8 * 4 * 4); q.set([200, 0, 0, 255], 0);
  padPixels(q, 8, 4, 8, [4, 0, 4, 4]);
  assert.equal(q[(0 * 8 + 4) * 4], 0, 'the next cell is not painted from this one');
});

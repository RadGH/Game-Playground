// Realm Kit — the volumetric clouds' 3D noise (2026-12-12, js/cloudnoise.js): it tiles (no seam where it repeats), uses
// its whole range, is the same for the same seed; and the R6 slab of copied slices is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cloudNoise3D } from '../js/cloudnoise.js';

const R = cloudNoise3D(32, 16);
const at = (arr, n, ch, stride, x, y, z) => arr[((z * n + y) * n + x) * stride + ch];

test('the cloud noise tiles: across the repeat it changes no more than between neighbours', () => {
  for (const [arr, n, stride, chs] of [[R.base, R.n, 2, [0, 1]], [R.detail, R.m, 1, [0]]]) for (const ch of chs) {
    let seam = 0, inner = 0, k = 0;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) {
      seam += Math.abs(at(arr, n, ch, stride, n - 1, y, z) - at(arr, n, ch, stride, 0, y, z));
      inner += Math.abs(at(arr, n, ch, stride, n >> 1, y, z) - at(arr, n, ch, stride, (n >> 1) + 1, y, z)); k++;
    }
    assert.ok(seam / k < inner / k * 1.6 + 2, `channel ${ch}: seam ${(seam / k).toFixed(1)} vs neighbours ${(inner / k).toFixed(1)}`);
  }
});

test('the cloud noise uses its range and is not flat', () => {
  for (const [arr, stride] of [[R.base, 2], [R.detail, 1]]) {
    let lo = 255, hi = 0, sum = 0, sq = 0, n = 0;
    for (let k = 0; k < arr.length; k += stride) { const v = arr[k]; lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; sq += v * v; n++; }
    const sd = Math.sqrt(sq / n - (sum / n) ** 2);
    assert.equal(lo, 0); assert.equal(hi, 255);
    assert.ok(sd > 20, 'spread ' + sd.toFixed(1));
  }
});

test('same seed, same noise; another seed, other noise', () => {
  const a = cloudNoise3D(16, 8, 3), b = cloudNoise3D(16, 8, 3), c = cloudNoise3D(16, 8, 4);
  assert.deepEqual(a.base, b.base);
  assert.notDeepEqual(a.base, c.base);
});

test('the clouds are a ray-marched volume, not stacked copies of one layer', () => {
  const src = readFileSync(new URL('../js/clouds3d.js', import.meta.url), 'utf8');
  assert.ok(!/uSlice|SLICES/.test(src), 'R6 slices still there');
  assert.ok(/sampler3D/.test(src) && /groundUnder/.test(src), 'the march reads 3D noise and stops at the ground');
});

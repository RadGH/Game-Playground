// Net Kit era surfaces (js/surfaces.js, 2026-12-01): every tier gets the era's paving, every surface paints a seamless,
// non-flat picture (never untextured: lessons rule 77), ribbons follow the line at its width facing up, the centre line's
// dashes keep their rhythm, and the same input gives the same bytes.
//   node --test netkit/tests/surfaces.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURFACES, surfaceFor, paintSurface, roadRibbon, centreDashes } from '../js/surfaces.js';

test('each tier gets its era surface (tarmac highway, tarmac road in town / gravel outside, dirt track, footpath)', () => {
  assert.equal(surfaceFor('highway'), 'tarmac');
  assert.equal(surfaceFor('road', { inTown: true }), 'tarmac');
  assert.equal(surfaceFor('road'), 'gravel');
  assert.equal(surfaceFor('track'), 'dirt');
  assert.equal(surfaceFor('path'), 'footpath');
  assert.equal(surfaceFor('road', { era: 'medieval' }), 'cobbles');
  assert.ok(SURFACES.tarmac.line, 'tarmac has a centre line');
  assert.ok(SURFACES.dirt.strip, 'the track has a grass strip');
});

test('every surface paints a textured, seamless picture, the same every time', () => {
  for (const id of Object.keys(SURFACES)) {
    const a = paintSurface(id, 64), b = paintSurface(id, 64);
    assert.deepEqual(a.data, b.data, id + ' same bytes');
    const tones = new Set();
    for (let i = 0; i < a.data.length; i += 4) tones.add(a.data[i] << 16 | a.data[i + 1] << 8 | a.data[i + 2]);
    assert.ok(tones.size > 40, `${id}: ${tones.size} tones (a picture, not a flat colour)`);
    // seamless along the road: the first and last rows differ about as much as any two neighbouring rows
    let edge = 0, inner = 0;
    for (let x = 0; x < 64; x++) for (let c = 0; c < 3; c++) {
      edge += Math.abs(a.data[(63 * 64 + x) * 4 + c] - a.data[x * 4 + c]);
      inner += Math.abs(a.data[(31 * 64 + x) * 4 + c] - a.data[(32 * 64 + x) * 4 + c]);
    }
    assert.ok(edge < inner * 2.5 + 64 * 3 * 12, `${id}: seam ${edge} vs inner ${inner}`);
  }
  // the dirt track's middle is the grass strip (greener than its ruts)
  const d = paintSurface('dirt', 64), at = (x, y) => [...d.data.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3)];
  let mid = 0, side = 0;
  for (let y = 0; y < 64; y++) { const m = at(32, y), s = at(18, y); mid += m[1] - m[0]; side += s[1] - s[0]; }
  assert.ok(mid > side, 'grass strip in the middle');
});

test('a ribbon follows the line at its width, faces up, and its v runs in metres', () => {
  const pts = [[0, 0], [20, 0], [40, 10], [60, 10]];
  const R = roadRibbon(pts, 5, { heightAt: (x) => x * 0.05, metres: 4, lift: 0 });
  assert.equal(R.pos.length / 3, pts.length * 2);
  for (let k = 0; k < pts.length; k++) {
    const l = [R.pos[k * 6], R.pos[k * 6 + 2]], r = [R.pos[k * 6 + 3], R.pos[k * 6 + 5]];
    assert.ok(Math.abs(Math.hypot(l[0] - r[0], l[1] - r[1]) - 5) < 1e-3, 'width');
    assert.ok(Math.abs(R.pos[k * 6 + 1] - l[0] * 0.05) < 1e-4, 'on the ground');
  }
  for (let t = 0; t < R.index.length; t += 3) {
    const v = i => [R.pos[i * 3], R.pos[i * 3 + 1], R.pos[i * 3 + 2]], A = v(R.index[t]), B = v(R.index[t + 1]), C = v(R.index[t + 2]);
    const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    assert.ok(ny > 0, 'faces up');
  }
  assert.ok(Math.abs(R.uv[R.uv.length - 1] - R.length / 4) < 1e-4);
});

test('centre-line dashes keep their rhythm through a bend and stay on the line', () => {
  const pts = [[0, 0], [10, 0], [10, 30]];
  const D = centreDashes(pts, { dash: 3, gap: 4.5 });
  assert.ok(D.length >= 5);
  let painted = 0;
  for (const d of D) painted += Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
  assert.ok(Math.abs(painted / 40 - 3 / 7.5) < 0.12, `painted share ${painted / 40}`);
  for (const d of D) for (const p of [d.a, d.b]) assert.ok(p[1] === 0 || p[0] === 10, 'on the line');
});

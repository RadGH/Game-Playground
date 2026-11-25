// The chimney finder (js/client/render/chimney.js): a chimney is found on a house, not on a plain gabled roof, and a
// flag pole is too thin to count. Shapes are built as point clouds the way the finder sees a model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChimney } from '../../js/client/render/chimney.js';

function box(out, x0, y0, z0, x1, y1, z1, step = 0.1) {
  for (let x = x0; x <= x1 + 1e-9; x += step) for (let z = z0; z <= z1 + 1e-9; z += step) out.push(x, y1, z, x, y0, z);
  return out;
}
// walls 6 × 4 m, 3 m high; a gable roof along x, ridge 5.5 m
function house() {
  const p = box([], -3, 0, -2, 3, 3, 2);
  for (let x = -3; x <= 3; x += 0.1) for (let z = -2; z <= 2; z += 0.1) p.push(x, 3 + 2.5 * (1 - Math.abs(z) / 2), z);
  return p;
}

test('a chimney standing off the roof is found near its top centre', () => {
  const p = box(house(), 1.5, 3, 0.6, 2.2, 6.6, 1.3);
  const c = findChimney(p);
  assert.ok(c, 'found');
  assert.ok(Math.abs(c.x - 1.85) < 0.4 && Math.abs(c.z - 0.95) < 0.4, `at ${c.x.toFixed(2)},${c.z.toFixed(2)}`);
  assert.ok(Math.abs(c.y - 6.6) < 0.05);
});

test('a plain gabled roof has no chimney (the ridge is not a spike)', () => {
  assert.equal(findChimney(house()), null);
});

test('a flag pole is too thin to be a chimney', () => {
  const p = house(); for (let y = 5.5; y <= 7.5; y += 0.05) p.push(0.02, y, 0.01);
  assert.equal(findChimney(p), null);
});

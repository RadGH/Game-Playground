// Splat Town sampler (js/splats.js) + walk map (js/world.js walkMap): even cover, back faces dropped, colours and
// see-through texels honoured, skin hook called, same seed = same splats; paths go round a house, never through it.
//   node --test splat-town/tests/splats.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { SplatBuf, sampleTriangles, sampleBall, densityFor, materialFromColour, texel } = await import('../js/splats.js');

// a 1 m × 1 m square at y = 0 facing up (two triangles, not indexed)
const square = () => ({
  pos: new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1]),
  nrm: new Float32Array(Array(6).fill([0, 1, 0]).flat()),
});

test('density gives about area × density splats, spread evenly (at least 95 of 100 cells get one)', () => {
  const buf = new SplatBuf(), cell = 0.1;
  const n = sampleTriangles(square(), densityFor(cell), buf, { seed: 3 });
  assert.ok(Math.abs(n - densityFor(cell)) <= 2, `${n} splats for ${densityFor(cell)} wanted`);
  const hit = new Set();
  const A = buf.arrays();
  for (let i = 0; i < A.count; i++) hit.add(Math.floor(A.position[i * 3] / cell) + ',' + Math.floor(A.position[i * 3 + 2] / cell));
  // 2.2 a cell covers ~98 % (worst of 40 seeds: 95 %); 3 a cell would close the rest for ~40 % more splats — not worth it
  assert.ok(hit.size >= 95, `${hit.size} of 100 cells covered`);
});

test('keep drops splats facing away; normals are stored as bytes', () => {
  const buf = new SplatBuf();
  assert.equal(sampleTriangles(square(), 500, buf, { keep: (nx, ny) => ny < 0 }), 0);
  sampleTriangles(square(), 500, buf);
  assert.equal(buf.arrays().normal[1], 127);
});

test('colour: picks the colour, alpha < 0.5 throws the splat away, material + wind stored', () => {
  const buf = new SplatBuf();
  const n = sampleTriangles(square(), 400, buf, { colour: (t, a, b, c, i0) => (t === 0 ? [1, 0, 0, 1, 1, 0.2, 0.5] : [0, 0, 1, 0.2]) });
  const A = buf.arrays();
  assert.ok(n > 150 && n < 250, 'only the first triangle (the other is see-through)');
  assert.deepEqual([...A.albedo.slice(0, 3)], [255, 0, 0]);
  assert.deepEqual([...A.material.slice(0, 3)], [255, 51, 128]);
});

test('same seed = same splats; a matrix moves and scales them (density stays per world m²)', () => {
  const a = new SplatBuf(), b = new SplatBuf(), c = new SplatBuf();
  sampleTriangles(square(), 300, a, { seed: 9 }); sampleTriangles(square(), 300, b, { seed: 9 });
  assert.deepEqual(a.arrays().position, b.arrays().position);
  const m = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 10, 0, 0, 1];    // ×2, then +10 in x
  const n = sampleTriangles(square(), 300, c, { seed: 9, matrix: m });
  assert.ok(Math.abs(n - 1200) < 3, 'four times the area');
  const P = c.arrays().position;
  for (let i = 0; i < n; i++) assert.ok(P[i * 3] >= 10 && P[i * 3] <= 12);
});

test('onSplat gets each splat for its skin weights', () => {
  const buf = new SplatBuf({ skin: true });
  sampleTriangles(square(), 100, buf, { onSplat: i => buf.setSkin(i, [3, 0, 0, 0], [1, 0, 0, 0]) });
  const A = buf.arrays();
  assert.equal(A.skinIndex[0], 3); assert.equal(A.skinWeight[0], 255);
});

test('a leaf ball: splats on its outside, hidden ones (inside another ball) never made', () => {
  const buf = new SplatBuf();
  const all = sampleBall(0, 5, 0, 2, 50, buf, { seed: 1 });
  assert.ok(Math.abs(all - Math.round(4 * Math.PI * 4 * 50)) <= 1);
  const P = buf.arrays().position;
  for (let i = 0; i < 20; i++) assert.ok(Math.abs(Math.hypot(P[i * 3], P[i * 3 + 1] - 5, P[i * 3 + 2]) - 2) < 1e-4);
  const half = sampleBall(0, 5, 0, 2, 50, new SplatBuf(), { seed: 1, inside: x => x > 0 });
  assert.ok(half < all * 0.55 && half > all * 0.45);
});

test('material guess + texel read', () => {
  assert.equal(materialFromColour(0.8, 0.8, 0.82)[0], 0.92);
  assert.equal(materialFromColour(0.5, 0.2, 0.1)[0], 0);
  const px = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 0]) };
  assert.deepEqual(texel(px, 0.25, 0.5), [1, 0, 0, 1]);
  assert.deepEqual(texel(px, 1.75, 0.5), [0, 0, 1, 0]);   // wraps
});

test('walk map: a house blocks, the path goes round it', async () => {
  const { walkMap } = await import('../js/world.js');
  const W = walkMap([{ at: [0, 0], w: 6, d: 6, yaw: 0 }], [{ x: 10, z: 10, r: 0.6 }]);
  assert.ok(W.blocked(0, 0)); assert.ok(!W.blocked(0, 8)); assert.ok(W.blocked(10, 10));
  const p = W.path([-8, 0], [8, 0]);
  assert.ok(p && p.length >= 2, 'a way round');
  let at = [-8, 0];
  for (const q of p) { assert.ok(W.clear(at[0], at[1], q[0], q[1]), 'every leg is clear'); at = q; }
  assert.deepEqual(p[p.length - 1], [8, 0]);
  const [x, z] = W.push(0.5, 0.5); assert.ok(Math.max(Math.abs(x), Math.abs(z)) >= 3.3, 'pushed out of the wall');
});

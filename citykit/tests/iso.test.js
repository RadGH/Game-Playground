// The view math every sprite depends on: 2:1 diamonds, rotations that undo, screen directions that match headings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toScreen, toWorld, headingOfDir, dirOfHeading, TILE_W, TILE_H, PX_PER_UNIT, PX_PER_HEIGHT, turnXZ } from '../js/iso.js';
import { rng } from '../js/kit/rng.js';

test('a tile is a 2:1 diamond on screen', () => {
  const a = toScreen(1, 0), b = toScreen(0, 1);
  assert.equal(a.sx - b.sx, TILE_W); assert.equal(a.sy + b.sy, TILE_H);
  assert.ok(Math.abs(PX_PER_UNIT * Math.SQRT2 - TILE_W) < 1e-9);
  assert.ok(Math.abs(toScreen(0, 0, 1).sy + PX_PER_HEIGHT) < 1e-9);
});

test('screen → world undoes world → screen at every view turn', () => {
  for (let rot = 0; rot < 4; rot++) for (const [x, z] of [[0, 0], [3, -2], [-5.5, 7.25]]) {
    const { sx, sy } = toScreen(x, z, 0, rot); const [wx, wz] = toWorld(sx, sy, rot);
    assert.ok(Math.abs(wx - x) < 1e-9 && Math.abs(wz - z) < 1e-9, `rot ${rot} (${x},${z}) → (${wx},${wz})`);
  }
});

test('four view turns bring the map back', () => {
  let p = [2, 5]; for (let i = 0; i < 4; i++) p = turnXZ(p[0], p[1], 1);
  assert.deepEqual(p.map(v => v + 0), [2, 5]);
});

test('a heading for screen direction d really moves that way on screen', () => {
  for (const n of [8, 16]) for (let rot = 0; rot < 4; rot++) for (let d = 0; d < n; d++) {
    const h = headingOfDir(d, n, rot);
    assert.equal(dirOfHeading(h, n, rot), d);
    const { sx, sy } = toScreen(Math.cos(h), Math.sin(h), 0, rot);
    const want = -Math.PI / 2 + d * 2 * Math.PI / n;
    const got = Math.atan2(sy, sx);
    const diff = Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want)));
    assert.ok(diff < 1e-6, `n ${n} rot ${rot} dir ${d}: off by ${diff}`);
  }
  // direction 0 is straight up the screen
  const { sx, sy } = toScreen(Math.cos(headingOfDir(0)), Math.sin(headingOfDir(0)));
  assert.ok(Math.abs(sx) < 1e-9 && sy < 0);
});

test('the same seed gives the same numbers', () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 50; i++) assert.equal(a(), b());
  assert.notEqual(rng(1)(), rng(2)());
});

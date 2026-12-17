// R5: hip props and the belt lantern HANG (js/render/hang.js) — a pendulum under the hang point, never the hip's tilt.
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSwing } from '../../js/render/hang.js';

const run = (sw, path, dt = 1 / 60) => { let a = { fwd: 0, side: 0 }; for (const p of path) a = sw.step(dt, p.at, p.yaw || 0); return a; };
const still = (n, at = [0, 1, 0]) => Array.from({ length: n }, () => ({ at }));

test('at rest it hangs straight down', () => {
  const a = run(createSwing(), still(120));
  assert.ok(Math.abs(a.fwd) < 1e-6 && Math.abs(a.side) < 1e-6);
});

test('setting off forward leaves the weight behind; a stop swings it forward; then it settles', () => {
  const sw = createSwing({ length: 0.22 });
  const path = still(10);
  let x = 0, v = 0, min = 0, max = 0;
  for (let i = 0; i < 30; i++) { v = Math.min(4, v + 0.4); x += v / 60; path.push({ at: [0, 1, x], yaw: 0 }); }   // body facing +z (yaw 0) speeds up
  for (const p of path) { const a = sw.step(1 / 60, p.at, p.yaw); min = Math.min(min, a.fwd); }
  assert.ok(min < -0.08, `the prop lags behind as the walk starts (${min.toFixed(3)} rad)`);
  for (let i = 0; i < 12; i++) { const a = sw.step(1 / 60, [0, 1, x], 0); max = Math.max(max, a.fwd); }        // a sudden stop
  assert.ok(max > 0.05, `the stop swings it forward (${max.toFixed(3)} rad)`);
  let a; for (let i = 0; i < 240; i++) a = sw.step(1 / 60, [0, 1, x], 0);
  assert.ok(Math.abs(a.fwd) < 0.01 && Math.abs(a.side) < 0.01, 'four seconds later it hangs still again');
});

test('a sideways shove swings it to the side, in the body frame (yaw matters)', () => {
  const sw = createSwing();
  let side = 0;
  // the body faces +x (yaw π/2): moving along +x is FORWARD for it, so the side angle stays ~0 and fwd moves
  for (let i = 0; i < 20; i++) { const a = sw.step(1 / 60, [i * 0.05, 1, 0], Math.PI / 2); side = Math.max(side, Math.abs(a.side)); }
  assert.ok(side < 0.02, 'moving along its facing does not swing it sideways');
  const sw2 = createSwing(); let s2 = 0;
  for (let i = 0; i < 20; i++) { const a = sw2.step(1 / 60, [0, 1, i * 0.05], Math.PI / 2); s2 = Math.max(s2, Math.abs(a.side)); }
  assert.ok(s2 > 0.05, 'moving across its facing swings it to the side');
});

test('never past its limit, never NaN; a teleport starts it again at rest', () => {
  const sw = createSwing({ max: 0.9 });
  let a;
  for (let i = 0; i < 300; i++) a = sw.step(1 / 60, [Math.sin(i * 0.9) * 0.4, 1, Math.cos(i * 1.3) * 0.4], i * 0.1);
  assert.ok(Number.isFinite(a.fwd) && Number.isFinite(a.side));
  assert.ok(Math.abs(a.fwd) <= 0.9 && Math.abs(a.side) <= 0.9);
  a = sw.step(1 / 60, [100, 1, 100], 0);
  assert.equal(a.fwd, 0); assert.equal(a.side, 0);
  assert.deepEqual(sw.step(0, [100, 1, 100], 0), { fwd: 0, side: 0 }, 'a zero step changes nothing');
});

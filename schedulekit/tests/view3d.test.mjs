// Schedule Kit — the pure half of the 3D town (js/sun.js; tools overhaul T4): the clock's sun and the poses drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, posesOf } from '../js/sun.js';

test('sunAt: up at noon, down at midnight, on the horizon at 06:00 and 18:00, east in the morning', () => {
  const noon = sunAt(12 * 60), night = sunAt(0), six = sunAt(6 * 60), eight = sunAt(8 * 60), four = sunAt(16 * 60);
  assert.ok(noon.dir[1] > 0.9 && noon.day === 1);
  assert.ok(night.dir[1] < -0.9 && night.day === 0);
  assert.ok(Math.abs(six.height) < 1e-9 && Math.abs(sunAt(18 * 60).height) < 1e-9);
  assert.ok(eight.dir[0] < 0 && four.dir[0] > 0, 'rises on one side, sets on the other');
  for (let m = 0; m < 1440; m += 37) { const s = sunAt(m); assert.ok(Math.abs(Math.hypot(...s.dir) - 1) < 1e-9 && s.day >= 0 && s.day <= 1); }
});

test('posesOf: indoors = hidden, the rest walk or stand where the plan puts them', () => {
  const P = posesOf([{ x: 1, z: 2, heading: 3, moving: true, inside: false }, { x: 0, z: 0, heading: 0, moving: false, inside: true }]);
  assert.deepEqual(P[0], { x: 1, z: 2, heading: 3, moving: true, hidden: false, speed: 1.3 });
  assert.equal(P[1].hidden, true);
});

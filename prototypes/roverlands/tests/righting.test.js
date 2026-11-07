// Report #5 (iPhone, 2026-10-25): "I wrecked and my vehicle doesn't flip over". js/game/righting.js decides when the
// vehicle you drive goes back on its wheels: by itself after 3 s lying still on its side / roof, at once on FLIP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRighting, AUTO_AFTER } from '../js/game/righting.js';

const steps = (r, s, sec, dt = 1 / 60) => { let out; for (let t = 0; t < sec - 1e-9; t += dt) { out = r.step({ dt, ...s }); if (out.right) return { ...out, at: t + dt }; } return out; };

test('on its roof and still: rights itself after 3 s, shows FLIP meanwhile', () => {
  const r = createRighting();
  const mid = steps(r, { up: -0.9, speed: 0.2 }, 1);
  assert.equal(mid.tipped, true); assert.equal(mid.right, false);
  const end = steps(r, { up: -0.9, speed: 0.2 }, 3);
  assert.equal(end.right, true);
  assert.ok(Math.abs(1 + end.at - AUTO_AFTER) < 0.05, `after ${1 + end.at} s`);
});

test('on its side too; FLIP rights it at once', () => {
  const r = createRighting();
  assert.equal(r.step({ up: 0.1, speed: 0.5, dt: 0.016 }).right, false);
  assert.equal(r.step({ up: 0.1, speed: 0.5, dt: 0.016, press: true }).right, true);
});

test('upright, or still tumbling / sliding: left alone (and FLIP does nothing)', () => {
  const r = createRighting();
  assert.deepEqual(r.step({ up: 0.95, speed: 0, dt: 0.016, press: true }), { tipped: false, right: false });
  assert.equal(steps(r, { up: -1, speed: 6 }, 5).right, false, 'a car still rolling is let finish');
  assert.equal(steps(r, { up: 0.7, speed: 0 }, 5).right, false, 'leaning on a slope is not tipped');
});

test('tipping, then landing back on its wheels, starts the clock again', () => {
  const r = createRighting();
  steps(r, { up: -1, speed: 0 }, 2);
  r.step({ up: 1, speed: 0, dt: 0.016 });
  assert.equal(steps(r, { up: -1, speed: 0 }, 2).right, false);
});

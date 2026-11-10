import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, setInput, step, snapshot, STEP_HZ } from '../../js/sim/world.js';
import { walk, resolve } from '../../js/sim/move.js';

test('same seed, same field', () => {
  const a = createWorld({ seed: 9 }), b = createWorld({ seed: 9 });
  assert.deepEqual(a.area.props, b.area.props);
});
test('walking north for one second moves ~WALK_SPEED metres toward -z', () => {
  const w = createWorld({ seed: 3 }); addPlayer(w, 'p1', { name: 'A' });
  const z0 = w.players.get('p1').z;
  setInput(w, 'p1', { mx: 0, mz: -1 });
  for (let i = 0; i < STEP_HZ; i++) step(w);
  const z1 = w.players.get('p1').z;
  assert.ok(z0 - z1 > 4.5 && z0 - z1 < 5.5, `moved ${z0 - z1}`);
});
test('nobody ends inside a blocker or outside the bounds after a long random walk', () => {
  const w = createWorld({ seed: 5 }); addPlayer(w, 'p', {});
  const p = w.players.get('p');
  for (let i = 0; i < 4000; i++) { if (i % 40 === 0) setInput(w, 'p', { mx: Math.sin(i * 1.7), mz: Math.cos(i * 0.9) }); step(w); }
  for (const b of w.area.blockers) assert.ok(Math.hypot(p.x - b.x, p.z - b.z) >= b.r + p.r - 1e-6);
  const B = w.area.bounds; assert.ok(p.x >= B.x0 && p.x <= B.x1 && p.z >= B.z0 && p.z <= B.z1);
});
test('client prediction and server agree exactly (same function)', () => {
  const w = createWorld({ seed: 11 }); addPlayer(w, 'p', {});
  const ghost = { ...w.players.get('p') };
  setInput(w, 'p', { mx: 0.7, mz: -0.7 });
  for (let i = 0; i < 100; i++) { step(w); walk(w.area, ghost, 0.7, -0.7, 1 / STEP_HZ); }
  const p = w.players.get('p'); assert.equal(p.x, ghost.x); assert.equal(p.z, ghost.z);
});
test('bad input is clamped, not trusted', () => {
  const w = createWorld({ seed: 1 }); addPlayer(w, 'p', {});
  setInput(w, 'p', { mx: 1e9, mz: NaN }); step(w);
  assert.ok(snapshot(w).players[0]);
  assert.equal(w.players.get('p').input.mz, 0);
});
test('resolve pushes a circle out of a blocker', () => {
  const area = { blockers: [{ x: 0, z: 0, r: 1 }], bounds: { x0: -9, z0: -9, x1: 9, z1: 9 } };
  const [x, z] = resolve(area, 0.1, 0, 0.5); assert.ok(Math.hypot(x, z) >= 1.5 - 1e-9);
});

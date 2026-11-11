import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, setInput, step, snapshot, STEP_HZ } from '../../js/sim/world.js';
import { walk, resolve, WALK_SPEED } from '../../js/sim/move.js';

test('same seed, same field', () => {
  const a = createWorld({ seed: 9 }), b = createWorld({ seed: 9 });
  assert.deepEqual(a.area.props, b.area.props);
});
test('walking north for one second moves ~WALK_SPEED metres toward -z', () => {
  const w = createWorld({ seed: 3 }); addPlayer(w, 'p1', { name: 'A' });
  const z0 = w.players.get('p1').z;
  for (let i = 0; i < STEP_HZ; i++) { setInput(w, 'p1', { mx: 0, mz: -1, seq: i + 1 }); step(w); }
  const z1 = w.players.get('p1').z;
  assert.ok(Math.abs(z0 - z1 - WALK_SPEED) < 0.3, `moved ${z0 - z1}`);
});
test('nobody ends inside a blocker or outside the bounds after a long random walk', () => {
  const w = createWorld({ seed: 5 }); addPlayer(w, 'p', {});
  const p = w.players.get('p');
  let mx = 0, mz = 0;
  for (let i = 0; i < 4000; i++) { if (i % 40 === 0) { mx = Math.sin(i * 1.7); mz = Math.cos(i * 0.9); } setInput(w, 'p', { mx, mz, seq: i + 1 }); step(w); }
  for (const b of w.area.blockers) assert.ok(Math.hypot(p.x - b.x, p.z - b.z) >= b.r + p.r - 1e-6);
  const B = w.area.bounds; assert.ok(p.x >= B.x0 && p.x <= B.x1 && p.z >= B.z0 && p.z <= B.z1);
});
test('client prediction and server agree exactly (same function)', () => {
  const w = createWorld({ seed: 11 }); addPlayer(w, 'p', {});
  const ghost = { ...w.players.get('p') };
  // bursty delivery: inputs arrive 0, 1 or 2 per step, yet every input is used exactly once
  let seq = 0;
  for (let i = 0; i < 100; i++) { const n = i % 3; for (let k = 0; k < n; k++) setInput(w, 'p', { mx: 0.7, mz: -0.7, seq: ++seq }); step(w); }
  for (let i = 0; i < 40; i++) step(w);
  for (let i = 0; i < seq; i++) walk(w.area, ghost, 0.7, -0.7, 1 / STEP_HZ);
  const p = w.players.get('p'); assert.equal(p.x, ghost.x); assert.equal(p.z, ghost.z);
});
test('bad input is clamped, not trusted', () => {
  const w = createWorld({ seed: 1 }); addPlayer(w, 'p', {});
  setInput(w, 'p', { mx: 1e9, mz: NaN, seq: 1 }); step(w);
  assert.ok(snapshot(w).players[0]);
  assert.equal(w.players.get('p').input.mz, 0);
});
test('resolve pushes a circle out of a blocker', () => {
  const area = { blockers: [{ x: 0, z: 0, r: 1 }], bounds: { x0: -9, z0: -9, x1: 9, z1: 9 } };
  const [x, z] = resolve(area, 0.1, 0, 0.5); assert.ok(Math.hypot(x, z) >= 1.5 - 1e-9);
});

test('a stalled browser stands still (the server never guesses a step)', () => {
  const w = createWorld({ seed: 2 }); addPlayer(w, 'p', {});
  setInput(w, 'p', { mx: 1, mz: 0, seq: 1 }); step(w);
  const x1 = w.players.get('p').x; for (let i = 0; i < 20; i++) step(w);
  assert.equal(w.players.get('p').x, x1); assert.equal(w.players.get('p').moving, false);
});
test('a backed-up queue catches up without dropping an input', () => {
  const w = createWorld({ seed: 2 }); addPlayer(w, 'p', {});
  for (let s = 1; s <= 8; s++) setInput(w, 'p', { mx: 1, mz: 0, seq: s });
  const x0 = w.players.get('p').x; let steps = 0;
  while (w.players.get('p').seq < 8) { step(w); steps++; }
  assert.ok(steps < 8, 'caught up'); assert.ok(Math.abs(w.players.get('p').x - x0 - 8 * WALK_SPEED / 20) < 1e-9);
});
test('mud slows whoever walks through it', async () => {
  const { slowAt, walk } = await import('../../js/sim/move.js');
  const zone = { surfaces: [{ s: 'mud', circle: [0, 0, 6] }] };
  const area = { bounds: { x0: -20, z0: -20, x1: 20, z1: 20 }, blockers: [], zone };
  assert.equal(slowAt(area, 0, 0), 0.7); assert.equal(slowAt(area, 15, 15), 1);
  const a = { x: -2, z: 0, r: 0.4 }, b = { x: 12, z: 0, r: 0.4 };
  walk(area, a, 1, 0, 0.5, 5); walk(area, b, 1, 0, 0.5, 5);
  assert.ok(Math.abs((a.x + 2) - 1.75) < 0.01 && Math.abs((b.x - 12) - 2.5) < 0.01, `${a.x} ${b.x}`);
});
test('a dungeon whose whole floor is mud is not slow; only painted patches are', async () => {
  const { slowAt } = await import('../../js/sim/move.js');
  const area = { bounds: { x0: -20, z0: -20, x1: 20, z1: 20 }, blockers: [], zone: { base: 'mud', surfaces: [{ s: 'stone', circle: [0, 0, 2] }] } };
  assert.equal(slowAt(area, 10, 10), 1);
});

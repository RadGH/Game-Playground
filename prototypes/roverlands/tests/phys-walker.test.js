import test from 'node:test';
import assert from 'node:assert/strict';
import { makePhys, run, vdef } from './phys-helpers.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { createWalker, WALK } from '../js/phys/walker.js';

test('walker walks, runs and jumps on flat ground', () => {
  const phys = makePhys();
  const me = createWalker(phys, { p: [0, 0.5, 0] });
  run(phys, 1);
  assert.ok(Math.abs(me.feet[1]) < 0.1, `on the ground: ${me.feet[1]}`);
  me.input.mz = 1; run(phys, 2);
  assert.ok(Math.abs(me.feet[2] - 2 * WALK.walk) < 0.8, `walked ${me.feet[2]}`);
  me.input.run = true; const z0 = me.feet[2]; run(phys, 1);
  assert.ok(me.feet[2] - z0 > WALK.run * 0.8, 'runs faster');
  me.input.mz = 0; me.input.jump = true; let top = 0;
  run(phys, 1, t => { top = Math.max(top, me.feet[1]); if (t > 0.05) me.input.jump = false; });
  assert.ok(top > 0.5, `jumped ${top}`);
});

test('standing on the jeep deck while it drives and turns: stays aboard', () => {
  const phys = makePhys();
  const jeep = createVehicle(phys, vdef('trail_jeep'), { id: 5, p: [0, 1.5, 0] });
  jeep.driver = true;
  run(phys, 1.5);
  const deck = jeep.toWorld({ x: 0, y: 0.6, z: -1.25 });
  const me = createWalker(phys, { p: [deck.x, deck.y, deck.z] });
  run(phys, 1);
  assert.equal(me.platform, jeep, 'standing on the jeep');
  jeep.input.throttle = 0.8;
  run(phys, 4);
  jeep.input.steer = 0.5;
  run(phys, 3);
  assert.ok(jeep.speed() > 8, `jeep moving ${jeep.speed()}`);
  assert.equal(me.platform, jeep, 'still on the jeep');
  const rel = jeep.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] });
  assert.ok(Math.abs(rel.z + 1.25) < 0.6 && Math.abs(rel.x) < 0.7, `still on the deck: ${JSON.stringify(rel)}`);
  // and the network form names the platform
  const s = me.state();
  assert.equal(s.on, 5);
  assert.ok(Array.isArray(s.rel));
});

test('thrown out: tumbles with the crash speed, then stands back up', () => {
  const phys = makePhys();
  const me = createWalker(phys, { p: [0, 0.5, 0] });
  run(phys, 0.5);
  me.throwOut([0, 4, 15], [3, 0, 1], [0, 1.5, 0]);
  run(phys, 0.5);
  assert.equal(me.anim, 'rag');
  assert.ok(me.feet[2] > 3, `flew forward ${me.feet[2]}`);
  run(phys, 8);
  assert.ok(!me.isRag(), 'stood up');
  me.input.mz = 1; const z = me.feet[2]; run(phys, 1);
  assert.ok(me.feet[2] > z + 1, 'walks again');
});

test('jetpack: hold jump to fly up, steer across, run out of fuel, refill on the ground', () => {
  const phys = makePhys();
  const me = createWalker(phys, { p: [0, 0.5, 0] });
  me.jetpack = { fuel: 1, secs: 3, refill: 2 };
  run(phys, 1);
  me.input.jump = true;
  let top = 0; run(phys, 2.5, () => { top = Math.max(top, me.feet[1]); });
  assert.ok(top > 8, `flew up ${top} m`);
  me.input.mz = 1; run(phys, 1);
  assert.ok(me.feet[2] > 3, `flew forward: ${me.feet[2]}`);
  let low = 1; run(phys, 4, () => { low = Math.min(low, me.jetpack.fuel); });
  assert.ok(low < 0.01, `ran out of fuel: ${low}`);
  me.input.jump = false; me.input.mz = 0; run(phys, 6);
  assert.ok(me.grounded && me.jetpack.fuel > 0.9, `landed and refilled: ${me.jetpack.fuel}`);
});

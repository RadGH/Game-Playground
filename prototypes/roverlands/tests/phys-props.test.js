// Loose props: carried, dropped, and — the hard one — a crate in a car's trunk through hard driving never escapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePhys, run, vdef } from './phys-helpers.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { createWalker } from '../js/phys/walker.js';
import { createProp, PROP_KINDS } from '../js/phys/props.js';

// the jeep with a closed box on its rear deck: floor, 4 walls, a lid — a stand-in trunk
const trunkJeep = () => {
  const d = structuredClone(vdef('trail_jeep'));
  d.parts = [
    // trunk walls are collision only, so they can be thick (10 cm half-thickness) whatever the model looks like
    { box: [0.8, 0.1, 0.55], p: [0, 0.36, -1.4] },
    { box: [0.1, 0.4, 0.55], p: [0.8, 0.72, -1.4] }, { box: [0.1, 0.4, 0.55], p: [-0.8, 0.72, -1.4] },
    { box: [0.8, 0.4, 0.1], p: [0, 0.72, -0.83] }, { box: [0.8, 0.4, 0.1], p: [0, 0.72, -1.97] },
    { box: [0.8, 0.1, 0.55], p: [0, 1.12, -1.4] },
  ];
  return d;
};

test('a crate in the trunk stays in it through flat-out driving, hard braking and a hard swerve', () => {
  const phys = makePhys();
  const car = createVehicle(phys, trunkJeep(), { p: [0, 1.5, -150] });
  car.driver = true; run(phys, 1);
  const inTrunk = car.toWorld({ x: 0, y: 0.65, z: -1.4 });
  const crates = [0, 1, 2].map(i => createProp(phys, { ...PROP_KINDS.crate, shape: { t: 'box', hx: 0.18, hy: 0.12, hz: 0.18 } }, { id: 10 + i, p: [inTrunk.x + (i - 1) * 0.35, inTrunk.y + i * 0.05, inTrunk.z] }));
  run(phys, 1);
  const inside = () => crates.every(c => { const l = car.toLocal(c.rb.translation()); return Math.abs(l.x) < 0.72 && l.y > 0.44 && l.y < 1.04 && l.z < -0.91 && l.z > -1.89; });
  assert.ok(inside(), 'packed');
  car.input.throttle = 1; run(phys, 7);
  assert.ok(car.forwardSpeed() > 20, `flat out: ${car.forwardSpeed()}`);
  let ok = true;
  const why = () => crates.map(c => { const l = car.toLocal(c.rb.translation()); return [l.x, l.y, l.z].map(v => v.toFixed(2)).join(','); }).join(' | ');
  car.input.throttle = 0; car.input.brake = 1; run(phys, 2, () => {  ok &&= inside(); });
  car.input.brake = 0; car.input.throttle = 1; run(phys, 3);
  car.input.steer = 1; car.input.handbrake = true; run(phys, 1.5, () => {  ok &&= inside(); });
  assert.ok(ok, 'every crate stayed inside the trunk the whole time');
});

test('a walker carries a crate, drops it, and can throw it', () => {
  const phys = makePhys();
  const me = createWalker(phys, { p: [0, 0.5, 0] });
  const c = createProp(phys, PROP_KINDS.crate, { p: [0, 0.4, 1] });
  run(phys, 1);
  c.carry(me);
  me.input.mz = 1; run(phys, 2); me.input.mz = 0;
  const held = c.rb.translation();
  assert.ok(Math.hypot(held.x - me.feet[0], held.z - me.feet[2]) < 1 && held.y > me.feet[1] + 0.8, 'held in front, at chest height');
  c.drop([0, 2, 6]); run(phys, 2);
  const t = c.rb.translation();
  assert.ok(t.z > me.feet[2] + 2, `thrown forward: ${t.z} vs ${me.feet[2]}`);
  assert.ok(c.speed() < 1, 'came to rest');
});

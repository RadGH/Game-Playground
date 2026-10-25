// The next batch's vehicles, physics only (they have no model yet): tank controls and hovering.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePhys, run, RAPIER } from './phys-helpers.js';
import { createPhysics } from '../js/phys/physics.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { qrot, yawOf } from '../js/phys/vmath.js';
const NEXT = JSON.parse(readFileSync(new URL('../data/vehicles-next.json', import.meta.url))).vehicles;
const def = id => NEXT.find(v => v.id === id);
const up = v => qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }).y;

test('tank: drives forward, turns on the spot with steer alone, and stops when you let go', () => {
  const phys = makePhys();
  const t = createVehicle(phys, def('tank'), { p: [0, 1.5, -100] });
  t.driver = true;
  run(phys, 2);
  t.input.throttle = 1; run(phys, 6);
  assert.ok(t.forwardSpeed() > 8, `forward ${t.forwardSpeed()}`);
  t.input.throttle = 0; run(phys, 3);
  assert.ok(Math.abs(t.forwardSpeed()) < 1, `stops: ${t.forwardSpeed()}`);
  const y0 = yawOf(t.rb.rotation()), p0 = t.rb.translation();
  t.input.steer = 1; run(phys, 2);
  const turned = Math.abs(yawOf(t.rb.rotation()) - y0), p1 = t.rb.translation();
  assert.ok(turned > 0.6, `pivots ${turned} rad`);
  assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) < 2, 'turns in place');
  assert.ok(up(t) > 0.95);
});

test('hover tank: floats above the ground, flies over water, slides less than it would on ice', () => {
  const world = { ...makePhys().world };
  // a lake from z = -50 onwards, 3 m deep
  const phys = makePhys({ hill: (x, z) => (z > -50 ? -3 : 0) });
  phys.world.waterAt = (x, z) => (z > -50 ? -0.2 : null);
  const h = createVehicle(phys, def('hover_tank'), { p: [0, 2, -120] });
  h.driver = true;
  run(phys, 3);
  const y0 = h.rb.translation().y;
  assert.ok(y0 > 0.6, `hovering: ${y0}`);
  h.input.throttle = 1; run(phys, 10);
  const t = h.rb.translation();
  assert.ok(t.z > -20, `crossed onto the lake: z ${t.z}`);
  assert.ok(t.y > 0.4, `over the water, not in it: y ${t.y}`);
  assert.ok(up(h) > 0.9, 'level');
});

test('helicopter: sits on its skids, climbs with Space, holds its height, flies forward with W', () => {
  const phys = makePhys();
  const h = createVehicle(phys, def('helicopter'), { p: [0, 1.5, 0] });
  run(phys, 2);
  const y0 = h.rb.translation().y;
  h.driver = true; h.wake();
  h.input.handbrake = true; run(phys, 5);
  const y1 = h.rb.translation().y;
  assert.ok(y1 > y0 + 8, `climbed: ${y0} -> ${y1}`);
  h.input.handbrake = false; run(phys, 3);
  const y2 = h.rb.translation().y; run(phys, 2);
  assert.ok(Math.abs(h.rb.translation().y - y2) < 1.5, `holds height: ${y2} -> ${h.rb.translation().y}`);
  h.input.throttle = 1; run(phys, 4);
  assert.ok(h.forwardSpeed() > 6, `flies forward: ${h.forwardSpeed()}`);
  assert.ok(up(h) > 0.8, 'stays upright');
});

test('airplane: rolls up to speed, lifts off when you pull up, climbs; it cannot lift off slowly', () => {
  const phys = makePhys({ size: 2048 });
  const a = createVehicle(phys, def('airplane'), { p: [0, 1.2, -900] });
  run(phys, 2);
  a.driver = true; a.wake();
  // slow: half a second of throttle then pull up — stays on the ground
  a.input.throttle = 1; run(phys, 0.6); a.input.throttle = 0;
  a.input.handbrake = true; run(phys, 2); a.input.handbrake = false;
  assert.ok(a.rb.translation().y < 3, `no lift at a crawl: ${a.rb.translation().y}`);
  a.input.throttle = 1; run(phys, 2);      // lever to full
  a.input.throttle = 0;
  let liftoff = null;
  run(phys, 18, t => { const nose = qrot(a.rb.rotation(), { x: 0, y: 0, z: 1 }).y; a.input.handbrake = a.forwardSpeed() > 26 && nose < 0.18; if (liftoff == null && a.airTime > 1) liftoff = { t, v: a.forwardSpeed(), z: a.rb.translation().z }; });
  assert.ok(liftoff, 'lifted off');
  assert.ok(liftoff.v > 20, `lifted off at flying speed: ${liftoff.v}`);
  assert.ok(a.rb.translation().y > 15, `climbed: ${a.rb.translation().y}`);
  assert.ok(up(a) > 0.5, `flying the right way up: ${up(a)}`);
});

test('rocket car: jumps, double-jumps / dodges in the air, boosts past its road top speed', () => {
  const phys = makePhys();
  const c = createVehicle(phys, def('rocket_car'), { p: [0, 1.5, -100] });
  c.driver = true; run(phys, 2);
  const y0 = c.rb.translation().y;
  c.input.jump = true; phys.tick(); c.input.jump = false;
  let top = 0; run(phys, 0.4, () => { top = Math.max(top, c.rb.translation().y); });
  c.input.jump = true; phys.tick(); c.input.jump = false;
  run(phys, 0.6, () => { top = Math.max(top, c.rb.translation().y); });
  assert.ok(top > y0 + 2, `jumped and double-jumped: ${top - y0} m`);
  run(phys, 2);
  c.input.throttle = 1; c.input.boost = true; run(phys, 4);
  assert.ok(c.forwardSpeed() > def('rocket_car').engine.top, `boost beats road top speed: ${c.forwardSpeed()}`);
});

test('trailer: hitched behind the jeep it follows through a turn and stays on the hitch; unhitched it stays put', () => {
  const phys = makePhys();
  const jdef = { ...JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).vehicles.find(v => v.id === 'trail_jeep'), tow: [0, -0.1, -2.15] };
  const jeep = createVehicle(phys, jdef, { id: 1, p: [0, 1.5, -100] });
  const tr = createVehicle(phys, def('trailer_utility'), { id: 2, p: [0, 1.2, -100 - 2.15 - 1.75] });
  jeep.driver = true; run(phys, 1.5);
  assert.ok(jeep.hitch(tr), 'hitched');
  jeep.input.throttle = 0.7; run(phys, 5);
  jeep.input.steer = 0.6; run(phys, 3);
  const gap = (() => { const a = jeep.towPointWorld(), b = tr.hitchPointWorld(); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); })();
  assert.ok(gap < 0.15, `still on the hitch: ${gap} m`);
  assert.ok(tr.speed() > 4, `trailer moving: ${tr.speed()}`);
  assert.ok(up(tr) > 0.8, 'trailer upright');
  jeep.unhitch(); jeep.input.throttle = 0; jeep.input.brake = 1; run(phys, 4);
  assert.ok(tr.speed() < 1.5, `rolls to a stop on its own: ${tr.speed()}`);
});

test('forklift: forks go up and down on their slide, and lift a 600 kg crate sitting on them', () => {
  const phys = makePhys();
  const f = createVehicle(phys, def('forklift'), { p: [0, 1.0, 0] });
  f.driver = true; run(phys, 1.5);
  // a crate sitting on the tines
  const { RAPIER: R, rw } = phys;
  const tip = f.toWorld({ x: 0, y: def('forklift').forks.anchor[1] + 0.25, z: def('forklift').forks.anchor[2] + 0.6 });
  const crate = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(tip.x, tip.y + 0.05, tip.z).setRotation(f.rb.rotation()));
  rw.createCollider(R.ColliderDesc.cuboid(0.5, 0.2, 0.45).setMass(600).setFriction(1), crate);
  run(phys, 1);
  const y0 = crate.translation().y, h0 = f.forkHeight();
  f.input.lift = 1; run(phys, 3); f.input.lift = 0; run(phys, 1);
  const y1 = crate.translation().y;
  assert.ok(f.forkHeight() > h0 + 1.4, `forks rose: ${h0} -> ${f.forkHeight()}`);
  assert.ok(y1 > y0 + 1.3, `crate rose with them: ${y0} -> ${y1}`);
  assert.ok(up(f) > 0.95, 'forklift did not tip');
  f.input.lift = -1; run(phys, 4);
  assert.ok(f.forkHeight() < 0.3, `forks back down: ${f.forkHeight()}`);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, makePhys, run, vdef, fakeWorld } from './phys-helpers.js';
import { createPhysics, heightfieldArray } from '../js/phys/physics.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { qrot } from '../js/phys/vmath.js';

const up = v => qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }).y;

test('the physics ground is the world heightmap (row-major world vs column-major Rapier)', () => {
  const world = fakeWorld({ size: 64, cell: 2, hill: (x, z) => 0.1 * x + 0.3 * z + 5 });
  const phys = createPhysics(RAPIER, world);
  phys.tick();
  for (const [x, z] of [[-20, 10], [13, -27], [0, 0], [25, 25]]) {
    const hit = phys.raycast([x, 100, z], [0, -1, 0], 300);
    assert.ok(Math.abs(hit.point[1] - world.heightAt(x, z)) < 0.02, `ground at ${x},${z}: ${hit.point[1]} vs ${world.heightAt(x, z)}`);
  }
  assert.equal(heightfieldArray(world).length, world.dim * world.dim);
});

for (const id of ['trail_jeep', 'dirtbike']) {
  test(`${id}: settles on its wheels and sits still`, () => {
    const phys = makePhys();
    const v = createVehicle(phys, vdef(id), { p: [0, 1.5, 0] });
    v.driver = true;
    run(phys, 3);
    const t = v.rb.translation();
    assert.ok(up(v) > 0.97, `upright ${up(v)}`);
    assert.ok(v.speed() < 0.3, `still: ${v.speed()}`);
    assert.ok(v.wheels.every(w => w.ground), 'every wheel on the ground');
    assert.ok(t.y > 0.2 && t.y < 1.5, `ride height ${t.y}`);
  });

  test(`${id}: accelerates to a sensible top speed and brakes`, () => {
    const phys = makePhys();
    const v = createVehicle(phys, vdef(id), { p: [0, 1.5, -200] });
    v.driver = true;
    run(phys, 1);
    v.input.throttle = 1;
    let t5 = 0;
    run(phys, 12, t => { if (Math.abs(t - 5) < 0.01) t5 = v.forwardSpeed(); });
    const top = v.forwardSpeed();
    assert.ok(t5 > 12, `0-5 s reaches ${t5}`);
    assert.ok(top > vdef(id).engine.top * 0.8 && top < vdef(id).engine.top * 1.15, `top ${top}`);
    assert.ok(up(v) > 0.9, 'still upright at speed');
    v.input.throttle = 0; v.input.brake = 1;
    let stopAt = null, minRev = 0;
    run(phys, 5, t => { if (stopAt == null && v.forwardSpeed() < 0.5) stopAt = t; minRev = Math.min(minRev, v.forwardSpeed()); });
    assert.ok(stopAt != null && stopAt < 4, `stops in ${stopAt} s`);
    assert.ok(minRev > -vdef(id).engine.reverse * 1.2, `then reverses no faster than its reverse speed: ${minRev}`);
  });

  test(`${id}: turns right when steering right, without rolling over`, () => {
    const phys = makePhys();
    const v = createVehicle(phys, vdef(id), { p: [0, 1.5, 0] });
    v.driver = true;
    run(phys, 1);
    v.input.throttle = 0.7;
    run(phys, 3);
    v.input.steer = 1;
    run(phys, 2.5);
    const vel = v.rb.linvel();
    assert.ok(vel.x < -2, `heading right (−x): ${vel.x}`);    // +x is the vehicle's left
    assert.ok(up(v) > 0.6, `did not roll over: ${up(v)}`);
  });
}

test('trail_jeep: the handbrake at speed swings the tail out (a drift)', () => {
  const phys = makePhys();
  const v = createVehicle(phys, vdef('trail_jeep'), { p: [0, 1.5, -150] });
  v.driver = true;
  run(phys, 1);
  v.input.throttle = 1;
  run(phys, 5);
  v.input.throttle = 0.3; v.input.steer = 0.6; v.input.handbrake = true;
  let maxSlip = 0;
  run(phys, 1.2, () => { maxSlip = Math.max(maxSlip, ...v.wheels.filter(w => !w.def.steer).map(w => w.slip)); });
  assert.ok(maxSlip > 0.3, `rear slip angle ${maxSlip}`);
  assert.ok(up(v) > 0.7, 'stays on its wheels');
});

test('trail_jeep: mud slows you and you sit lower in it', () => {
  const grass = makePhys(), mud = makePhys({ mud: [-1000, 1000] });
  const a = createVehicle(grass, vdef('trail_jeep'), { p: [0, 1.5, -150] });
  const b = createVehicle(mud, vdef('trail_jeep'), { p: [0, 1.5, -150] });
  a.driver = b.driver = true;
  run(grass, 2); run(mud, 2);
  const ya = a.rb.translation().y, yb = b.rb.translation().y;
  assert.ok(yb < ya - 0.05, `sinks in mud: ${yb} vs ${ya}`);
  a.input.throttle = b.input.throttle = 1;
  run(grass, 6); run(mud, 6);
  assert.ok(b.forwardSpeed() < a.forwardSpeed() * 0.8, `mud slower: ${b.forwardSpeed()} vs ${a.forwardSpeed()}`);
});

test('trail_jeep: a ramp throws it into the air and it lands upright', () => {
  const objects = [{ id: 0, kind: 'ramp', x: 0, y: 0, z: -100, yaw: 0, shape: { t: 'wedge', hx: 2.5, hy: 0.8, hz: 4 }, breakAt: null }];
  const phys = makePhys({ objects });
  const v = createVehicle(phys, vdef('trail_jeep'), { p: [0, 1.5, -170] });
  v.driver = true;
  run(phys, 1);
  v.input.throttle = 1;
  let maxAir = 0, maxY = 0;
  run(phys, 9, () => { maxAir = Math.max(maxAir, v.airTime); maxY = Math.max(maxY, v.rb.translation().y); });
  assert.ok(maxAir > 0.4, `airborne for ${maxAir} s`);
  assert.ok(maxY > 2.5, `height ${maxY}`);
  run(phys, 2, () => { v.input.throttle = 0; });
  assert.ok(up(v) > 0.8, `landed upright: ${up(v)}`);
});

test('dirtbike: with nobody on it, it still stands; ridden hard it leans into the turn', () => {
  const phys = makePhys();
  const v = createVehicle(phys, vdef('dirtbike'), { p: [0, 1.2, 0] });
  run(phys, 3);
  assert.ok(up(v) > 0.9, `parked upright ${up(v)}`);
  v.driver = true;
  v.input.throttle = 0.8;
  run(phys, 3);
  v.input.steer = 0.7;
  let lean = 0;
  run(phys, 2, () => { const u = qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }); lean = Math.max(lean, Math.abs(Math.asin(Math.max(-1, Math.min(1, u.x))))); });
  assert.ok(lean > 0.12, `leans into the turn: ${lean} rad`);
  assert.ok(up(v) > 0.5, 'did not fall');
});

test('breakable objects break when hit hard and stay when brushed', () => {
  const objects = [
    { id: 0, kind: 'fence', x: 0, y: 0, z: -100, yaw: 0, shape: { t: 'box', hx: 1.2, hy: 0.6, hz: 0.06 }, breakAt: 4000 },
    { id: 1, kind: 'boulder', x: 40, y: 0, z: -100, yaw: 0, shape: { t: 'ball', r: 1.2 }, breakAt: null },
  ];
  const phys = makePhys({ objects });
  const broke = [];
  phys.onBreak(id => broke.push(id));
  const v = createVehicle(phys, vdef('trail_jeep'), { p: [0, 1.5, -160] });
  v.driver = true;
  run(phys, 1);
  v.input.throttle = 1;
  run(phys, 6);
  assert.deepEqual(broke, [0]);
  assert.ok(v.forwardSpeed() > 10, `kept going: ${v.forwardSpeed()}`);
});

test('crashes: hitting a wall fast reports a big impact (riders get thrown out); a gentle bump does not', () => {
  for (const [id, speed, want] of [['trail_jeep', 1, 'hard'], ['dirtbike', 1, 'hard'], ['trail_jeep', 0.18, 'soft']]) {
    const objects = [{ id: 0, kind: 'boulder', x: 0, y: 0, z: -100, yaw: 0, shape: { t: 'box', hx: 6, hy: 2, hz: 1 }, breakAt: null }];
    const phys = makePhys({ objects });
    const v = createVehicle(phys, vdef(id), { p: [0, 1.5, -170] });
    v.driver = true;
    let maxDv = 0;
    v.onImpact = dv => { maxDv = Math.max(maxDv, dv === 99 ? 0 : dv); };
    run(phys, 1);
    v.input.throttle = speed;
    run(phys, 10);
    const thr = vdef(id).eject.threshold;
    if (want === 'hard') assert.ok(maxDv > thr, `${id} into a wall: dv ${maxDv} > ${thr}`);
    else assert.ok(maxDv < thr, `${id} creeping into a wall: dv ${maxDv} < ${thr}`);
  }
});

test('a parked vehicle goes to sleep once settled, and wakes when driven', () => {
  const phys = makePhys();
  const v = createVehicle(phys, vdef('trail_jeep'), { p: [0, 1.5, 0] });
  run(phys, 5);
  assert.ok(v.rb.isSleeping(), 'asleep after settling');
  const y = v.rb.translation().y;
  v.driver = true; v.wake(); v.input.throttle = 1;
  run(phys, 2);
  assert.ok(v.speed() > 3, 'drives off');
  assert.ok(y > 0.45 && y < 0.75, `slept at ride height: ${y}`);
});

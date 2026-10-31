// A real Rapier car on the real world: Roverlands' physics, unchanged, on Oddhaven's ground. The autopilot is the same
// one the phone soak test uses, so if this passes the soak can drive itself, and a player can make that trip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import RAPIER from '../../../vendor/rapier/rapier.mjs';
import { createPhysics } from '../../roverlands/js/phys/physics.js';
import { createVehicle } from '../../roverlands/js/phys/vehicle.js';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork } from '../js/world/routes.js';
import { createAutopilot } from '../js/world/autopilot.js';
import { chooseTier } from '../js/client/gfx-tier.js';

const DEFS = JSON.parse(fs.readFileSync(new URL('../../roverlands/data/vehicles.json', import.meta.url))).vehicles;
const yawOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
await RAPIER.init();
const world = buildWorld(FIRST_MAP), net = buildNetwork(world);

test('a sedan drives Oddhaven to Brackenford by itself, over the bridge, on the road all the way', () => {
  const phys = createPhysics(RAPIER, world), def = DEFS.find(v => v.id === 'sedan');
  const L = net.byId.get('county-road:f'), start = net.lanes[L.prev[0]];        // a town lane that feeds the county road
  const k = start.n - 20;
  const v = createVehicle(phys, def, { id: 1, p: [start.x[k], start.y[k] + 0.7, start.z[k]], yaw: Math.atan2(start.x[k + 1] - start.x[k], start.z[k + 1] - start.z[k]), local: true });
  v.driver = true;
  const ap = createAutopilot(net, { lane: start.index, seed: 1, cruise: 19, prefer: (l, b) => b.county });
  let t = 0, deckHits = 0, off = 0, top = 0;
  const end = world.towns[1];
  while (t < 200) {
    const p = v.rb.translation(), a = ap.drive({ x: p.x, z: p.z, yaw: yawOf(v.rb.rotation()), speed: Math.abs(v.forwardSpeed()) });
    Object.assign(v.input, { throttle: a.throttle, brake: a.brake, steer: a.steer });
    phys.tick(); t += 1 / 60; top = Math.max(top, Math.abs(v.forwardSpeed()));
    if (world.roadDistance(p.x, p.z) > world.lane.halfW + 1) off++;
    if (Math.hypot(p.x - world.bridge.cx, p.z - world.bridge.cz) < 20) { deckHits++; assert.ok(Math.abs(p.y - world.bridge.deck) < 1.6, `at ${p.y} on the bridge`); }
    if (Math.hypot(p.x - end.x, p.z - end.z) < end.radius) break;
  }
  const p = v.rb.translation();
  assert.ok(Math.hypot(p.x - end.x, p.z - end.z) < end.radius, `stopped at ${p.x}, ${p.z} after ${t} s`);
  assert.ok(deckHits > 30, 'it should have crossed the deck');
  assert.ok(off / (t * 60) < 0.01, `off the road ${(off / (t * 60) * 100).toFixed(1)}% of the time`);
  assert.ok(t > 80 && t < 170, `the trip took ${t} s`);
  assert.ok(top > 15, `top speed ${top}`);
});

test('you can drive off the road, and the edge of the map stops you', () => {
  const phys = createPhysics(RAPIER, world), def = DEFS.find(v => v.id === 'sedan');
  const v = createVehicle(phys, def, { id: 1, p: [1400, world.heightAt(1400, 900) + 1, 900], yaw: Math.PI / 2, local: true });
  v.driver = true; v.input.throttle = 1;
  for (let i = 0; i < 60 * 40; i++) phys.tick();
  const p = v.rb.translation();
  assert.ok(p.x < world.size / 2, `escaped to ${p.x}`);
  assert.ok(p.y > world.heightAt(p.x, p.z) - 1);
});

test('graphics tier: phones and small machines start low, a setting wins', () => {
  assert.equal(chooseTier('auto', { mobile: true, cores: 8, memory: 8 }), 'low');
  assert.equal(chooseTier('auto', { mobile: false, cores: 4, memory: 16 }), 'low');
  assert.equal(chooseTier('auto', { mobile: false, cores: 12, memory: 16 }), 'high');
  assert.equal(chooseTier('high', { mobile: true }), 'high');
  assert.equal(chooseTier('low', { cores: 16 }), 'low');
});

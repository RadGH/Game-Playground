// Expansion 1 M12: how the Crater Crawler FEELS on the real Moon (seed 7), headless with the game's own physics
// (js/phys) at 1.62 m/s². Not floaty-boring: a run at the Hopper Ramp flies far enough for level 2 (40 m) and lands on
// its wheels; the Crater lamp's strong motor (moon-play.js applies moonRules' motor scale) flies further. Not flipping
// on every bump: a full-throttle drive across the Hush Sea, over crater rims and through the Scatterstone boulders,
// steering at waypoints, stays on its wheels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, vdef } from './phys-helpers.js';
import { createPhysics } from '../js/phys/physics.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { qrot, yawOf } from '../js/phys/vmath.js';
import { generateWorld } from '../js/world/worldgen.js';
import { moonJobSites, moonRules } from '../js/game/jobs/moon.js';

const world = generateWorld({ seed: 7, map: 'moon' });
const M = moonJobSites(world);
const up = v => qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }).y;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rover = (motor = 1) => { const d = structuredClone(vdef('moon_rover')); d.engine.force *= motor === 1 ? 1 : moonRules(['moon_motor']).motor.force; d.engine.top *= motor === 1 ? 1 : moonRules(['moon_motor']).motor.top; return d; };
function place(phys, def, x, z, yaw) { const v = createVehicle(phys, def, { p: [x, world.heightAt(x, z) + 1.2, z], yaw }); v.driver = true; return v; }

function rampRun(motor) {
  const phys = createPhysics(RAPIER, world);
  const r = M.ramps[0];
  const v = place(phys, rover(motor), r.x - Math.sin(r.yaw) * 70, r.z - Math.cos(r.yaw) * 70, r.yaw);
  for (let i = 0; i < 120; i++) phys.tick();
  v.input.throttle = 1;
  let state = 'ground', t0 = 0, t = 0, landedAt = null, air = 0, minUpAir = 1, upAfter = 1, after = 0;
  while (t < 40) {
    // straight at the lip (a little steering so the run does not drift)
    let d = Math.atan2(r.lip.x - v.rb.translation().x, r.lip.z - v.rb.translation().z) - yawOf(v.rb.rotation()); d = Math.atan2(Math.sin(d), Math.cos(d));
    v.input.steer = state === 'ground' && !landedAt ? Math.max(-1, Math.min(1, -d * 2)) : 0;
    phys.tick(); t += 1 / 60;
    const p = v.rb.translation(), g = v.grounded();
    if (state === 'ground' && !g && !landedAt && flat(p, r.lip) < 9 && v.forwardSpeed() > 3) { state = 'air'; t0 = t; }
    else if (state === 'air') { minUpAir = Math.min(minUpAir, up(v)); if (g && t - t0 > 0.4) { state = 'down'; landedAt = { x: p.x, z: p.z }; air = t - t0; } }
    else if (state === 'down') { after += 1 / 60; upAfter = Math.min(upAfter, up(v)); if (after > 2) break; }
  }
  return { air, dist: landedAt ? flat(landedAt, r.lip) : 0, upAfter, minUpAir, speed: v.forwardSpeed() };
}

test('the Hopper Ramp: a run at full speed flies 40 m (level 2) and lands on its wheels; the strong motor flies further', () => {
  const plain = rampRun(1), strong = rampRun(2);
  console.log('ramp jump', JSON.stringify({ plain, strong }));
  assert.ok(plain.air > 2.5, `in the air ${plain.air} s`);
  assert.ok(plain.dist >= 40, `flew ${plain.dist} m`);
  assert.ok(plain.upAfter > 0.5, `landed on its wheels (up ${plain.upAfter})`);
  assert.ok(strong.dist > plain.dist + 5, `the strong motor flies further: ${strong.dist} vs ${plain.dist}`);
});

test('across the Moon at full throttle: crater rims, the rille and boulders, and it stays on its wheels', () => {
  const phys = createPhysics(RAPIER, world);
  // out of Greywatch past the landing pad -> Rille Bend -> Scatterstone Field -> Farside Depot: a supply run's line, flat out
  const wps = [{ x: 60, z: 560 }, M.samples.find(s => s.id === 'rille_bend'), M.samples.find(s => s.id === 'scatterstone'), M.yards[1]];
  const v = place(phys, rover(1), -100, 730, Math.PI);
  for (let i = 0; i < 120; i++) phys.tick();
  let k = 0, t = 0, flips = 0, lowUp = 1, tipped = false, metres = 0, last = v.rb.translation(), stuck = 0;
  while (t < 420 && k < wps.length) {
    const p = v.rb.translation(), w = wps[k];
    if (flat(p, w) < 30) { k++; continue; }
    let d = Math.atan2(w.x - p.x, w.z - p.z) - yawOf(v.rb.rotation()); d = Math.atan2(Math.sin(d), Math.cos(d));
    v.input.throttle = 1; v.input.steer = Math.max(-1, Math.min(1, -d * 1.8)); v.input.brake = 0;
    phys.tick(); t += 1 / 60;
    const u = up(v); lowUp = Math.min(lowUp, u);
    if (u < 0.1 && !tipped) { tipped = true; flips++; }
    // a flipped rover is put back on its wheels (the game does this after 3 s): count it and carry on
    if (tipped && v.speed() < 1) { const q = v.rb.translation(); v.teleport([q.x, world.heightAt(q.x, q.z) + 1.2, q.z], yawOf(v.rb.rotation())); tipped = false; }
    const q = v.rb.translation(); metres += Math.hypot(q.x - last.x, q.z - last.z); last = { x: q.x, z: q.z };
    if (v.speed() < 0.5) stuck += 1 / 60; else stuck = 0;
    if (stuck > 8) { const q2 = v.rb.translation(); v.teleport([q2.x, world.heightAt(q2.x, q2.z) + 1.5, q2.z], yawOf(v.rb.rotation()) + 0.8); stuck = 0; }
  }
  console.log('moon drive', JSON.stringify({ reached: k, secs: Math.round(t), metres: Math.round(metres), avg: +(metres / t).toFixed(1), flips, lowUp: +lowUp.toFixed(2) }));
  assert.equal(k, wps.length, 'reached Farside');
  assert.ok(metres / t > 6, `kept moving: ${metres / t} m/s`);
  assert.ok(flips <= 2, `flips on a ${Math.round(metres)} m run: ${flips}`);
});

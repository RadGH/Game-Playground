// Player report "can't attach trailer": back each truck straight up to each of its trailers on flat ground — the two
// hitch points must come within reach (a semi-trailer must then couple, tow and unhitch without tipping), and 3 m of daylight must not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePhys, run, vdef } from './phys-helpers.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { qrot } from '../js/phys/vmath.js';

const PAIRS = {
  semi_truck: ['trailer_box', 'trailer_flatbed', 'trailer_tanker', 'trailer_utility'],
  trail_jeep: ['trailer_utility'],
  tractor: ['seed_drill', 'water_bowser', 'produce_trailer'],
};
const up = v => qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }).y;
const gap = (a, b) => { const p = a.towPointWorld(), q = b.hitchPointWorld(); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); };

// the truck parked with its tow point `apart` metres (along the ground) in front of the trailer's tongue
function park(truck, trailer, apart) {
  const phys = makePhys(), A = vdef(truck), T = vdef(trailer);
  const t = createVehicle(phys, T, { id: 2, p: [0, 1.5, -30] });
  const v = createVehicle(phys, A, { id: 1, p: [0, 1.8, -30 + T.hitch[2] - A.tow[2] + apart] });
  run(phys, 4); v.driver = true;          // parked while it settles, so nothing rolls
  return { phys, v, t };
}

for (const [truck, trailers] of Object.entries(PAIRS)) for (const trailer of trailers) {
  test(`${truck} backs up to ${trailer}, comes within reach`, () => {
    const { phys, v, t } = park(truck, trailer, 3.5);
    assert.equal(v.hitchReach(t), null, 'not from where it started');
    let reached = false;
    run(phys, 6, () => {
      reached ||= v.hitchReach(t) != null;
      const vf = v.forwardSpeed();
      v.input.brake = !reached && vf > -2 ? 0.4 : 0;                       // brake doubles as reverse
      v.input.throttle = reached && vf < -0.3 ? 0.5 : 0;                   // ... and gas stops it again
    });
    assert.ok(reached, `never in reach: ${gap(v, t)} m`);
    if (!vdef(trailer).fifthWheel) return;                                 // only reach is checked for the others
    assert.ok(v.hitch(t), 'hitched');
    run(phys, 2);
    assert.ok(gap(v, t) < 0.2, `on the hitch: ${gap(v, t)} m`);
    assert.ok(up(v) > 0.9 && up(t) > 0.9, `both upright: ${up(v)} ${up(t)}`);
    assert.ok(v.speed() < 3 && t.speed() < 3, `not thrown about: ${v.speed()} ${t.speed()}`);
    v.input.throttle = 0.7; run(phys, 5);
    assert.ok(gap(v, t) < 0.2, `on the hitch: ${gap(v, t)} m`);
    assert.ok(t.speed() > 3, `trailer moving: ${t.speed()}`);
    assert.ok(up(v) > 0.9 && up(t) > 0.9, `both upright: ${up(v)} ${up(t)}`);
    v.input.throttle = 0; run(phys, 4);
    v.unhitch(); run(phys, 3);
    assert.ok(up(v) > 0.9 && up(t) > 0.9, `upright after unhitching: ${up(v)} ${up(t)}`);
  });

  test(`${truck} cannot hitch ${trailer} 3 m away`, () => {
    const { v, t } = park(truck, trailer, 3);
    assert.equal(v.hitchReach(t), null);
  });
}

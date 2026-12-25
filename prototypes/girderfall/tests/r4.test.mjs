// Girderfall R4 (2026-12-25): the crane turns the way the screen says (report #329), the replay is the run that
// happened (owner: "sometimes replays don't match what happened"), and the online board's rules.
//   node --test prototypes/girderfall/tests/r4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, newSim, siteOf, run } from './helpers.mjs';
import { slewForScreen } from '../js/rules/crane.js';

// ---- #329 "Crane is inverted. Left arrow rotates to the right etc" (Boiler House)
// A camera at `yaw` round its target (view.js placeCamera) has its right vector at [cos yaw, 0, -sin yaw].
const rightOf = yaw => [Math.cos(yaw), 0, -Math.sin(yaw)];
const screenX = (p, yaw) => { const r = rightOf(yaw); return p[0] * r[0] + p[2] * r[2]; };

test('Left turns the jib to the screen\'s left from every side of the crane (#329)', async () => {
  const level = jobs.find(j => j.id === 'power-boiler'), sim = await newSim();
  sim.load(siteOf(level)); sim.drain();
  const tip = () => sim.extras().cranes[0].ball;
  // four camera sides, and the jib pointing towards, away from and across each of them
  for (const yaw of [0.6, 0.6 + Math.PI / 2, 0.6 + Math.PI, 0.6 - Math.PI / 2]) for (const dir of [-1, 1]) {
    const c = sim.extras().cranes[0], before = screenX(tip(), yaw);
    const slew = slewForScreen(dir, c.angle, rightOf(yaw));
    sim.act({ type: 'crane', id: c.id, slew }); run(sim, 0.8); sim.act({ type: 'crane', id: c.id, slew: 0 }); run(sim, 0.5);
    const moved = screenX(tip(), yaw) - before;
    assert.ok(Math.sign(moved) === dir, `camera yaw ${yaw.toFixed(2)}, pressed ${dir < 0 ? 'Left' : 'Right'}: the jib moved ${moved.toFixed(2)} m across the screen`);
  }
});

test('the turn rule on its own: tip towards and away from the camera', () => {
  // jib along +x, camera on +z looking at -z (right = +x): a positive slew moves the tip to +z (towards the camera) -> 0 across; take a slanted case
  for (const ang of [0, 0.7, 2, 3.5, 5]) for (const yaw of [0, 1, 2.5, 4]) for (const dir of [-1, 1]) {
    const s = slewForScreen(dir, ang, rightOf(yaw)), d = 0.01, tip = a => [Math.cos(a), 0, Math.sin(a)];
    const moved = screenX(tip(ang + s * d), yaw) - screenX(tip(ang), yaw);
    if (Math.abs(moved) > 1e-4) assert.equal(Math.sign(moved), dir, `angle ${ang} yaw ${yaw}`);
  }
});

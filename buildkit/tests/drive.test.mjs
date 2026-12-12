// Build Kit × Drive Kit: a base's pieces as Jolt statics — a jeep drives up a ramp onto a deck of tall foundations, and
// a wall stops it. (The statics come from base.driveStatics: the same colliders the walker uses.)
//   node --test buildkit/tests/drive.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createBase, loadPieces } from '../js/base.js';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { createDrive } = await import('../../drivekit/js/drive.js');

const P = await loadPieces();
const ground = { heightAt: () => 0, waterAt: () => null };
const run = (d, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { each?.(i); d.step(1 / 60); } };

/** A ramp (squares (0, 0) … (0, −2), up toward −z) onto a deck of 3 m foundations at storey 1, and the statics. */
async function rampBase() {
  const b = createBase({ at: [0, 0, 0], pieces: P, ground });
  for (const [i, j] of [[0, -3], [0, -4], [-1, -3], [1, -3], [-1, -4], [1, -4]]) assert.ok(b.add([i, j, 1, 0, 'foundation-tall', 'stone']).ok);
  const r = b.add([0, 0, 0, 0, 'ramp', 'alloy']); assert.ok(r.ok, r.reason);
  const d = await createDrive({ ground });
  const added = b.driveStatics(0, -6, 60).map(s => d.addStatic('box', { at: s.at, half: s.half, quat: s.quat, friction: 0.9 }));
  return { b, d, added };
}

test('a jeep drives up the ramp onto the deck (slope 0.25)', async () => {
  const { d, added } = await rampBase();
  assert.ok(added.length >= 8);
  const v = d.addVehicle('jeep', null, { at: [0, 9], yaw: Math.PI });       // facing −z, the ramp ahead
  d.enter(v, 'me', 0); run(d, 1);
  let onDeck = null, worstTilt = 0;
  run(d, 8, () => {
    v.drive({ throttle: 0.55, steer: 0, handbrake: 0 });
    const p = v.state.pos;
    if (p[2] > -12) worstTilt = Math.max(worstTilt, d.tilt(v));
    if (!onDeck && p[2] < -12) onDeck = p.slice();
  });
  assert.ok(onDeck, 'reached the deck');
  assert.ok(onDeck[1] > 2.8, 'up a storey: y ' + onDeck[1].toFixed(2));
  assert.ok(worstTilt < 20, 'never tipped more than the slope: ' + worstTilt.toFixed(1) + '°');
  d.dispose();
});

test('a wall stops a jeep; taken away (removeStatic), the jeep passes', async () => {
  const b = createBase({ at: [0, 0.5, 0], pieces: P, ground });
  b.add([0, 0, 0, 0, 'foundation-low', 'stone']);
  b.add([0, 0, 0, 0, 'wall', 'stone']);                   // across z = −2 at x −2 … 2
  const d = await createDrive({ ground });
  const added = b.driveStatics(0, 0, 40).map(s => d.addStatic('box', { at: s.at, half: s.half, quat: s.quat }));
  const v = d.addVehicle('jeep', null, { at: [0, 12], yaw: Math.PI });
  d.enter(v, 'me', 0); run(d, 1);
  run(d, 6, () => v.drive({ throttle: 0.6, steer: 0, handbrake: 0 }));
  assert.ok(v.state.pos[2] > -2, 'held by the wall: z ' + v.state.pos[2].toFixed(2));
  for (const o of added) assert.ok(d.removeStatic(o));
  run(d, 6, () => v.drive({ throttle: 0.6, steer: 0, handbrake: 0 }));
  assert.ok(v.state.pos[2] < -4, 'through once it is gone: z ' + v.state.pos[2].toFixed(2));
  d.dispose();
});

// shared/folk3d.js (tools overhaul T4, 2026-12-15): the pure helpers behind the Crowd Kit's and Schedule Kit's 3D people —
// a person's look (same seed = same look), who wears a Tabard body (nearest, capped, kept to a wider ring), the pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { folkLook, pickNear, folkPose, FOLK_CLOTHES, FOLK_TABARD } from '../shared/folk3d.js';

test('folkLook: by job, then role, then villager; same seed same look; children small', () => {
  const smith = folkLook({ seed: 12345, role: 'worker', job: 'smith' });
  assert.ok(FOLK_CLOTHES.smith.includes(smith.cloth));
  assert.deepEqual(folkLook({ seed: 12345, role: 'worker', job: 'smith' }), smith);
  assert.ok(FOLK_CLOTHES.elder.includes(folkLook({ seed: 9, role: 'elder' }).cloth));
  assert.ok(FOLK_CLOTHES.villager.includes(folkLook({ seed: 9, role: 'nobody-knows' }).cloth));
  assert.equal(folkLook({ seed: 3, role: 'child' }).small, true);
  const looks = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(folkLook({ seed: (i * 2654435761 + 7) >>> 0, role: 'villager' }))));
  assert.ok(looks.size > 15, 'a crowd is not all alike: ' + looks.size);
});

test('pickNear: the nearest few within the ring, never the hidden; a wearer keeps it out to the wider ring', () => {
  const poses = [{ x: 1, z: 0 }, { x: 5, z: 0 }, { x: 9, z: 0 }, { x: 2, z: 0, hidden: true }, { x: 30, z: 0 }];
  assert.deepEqual([...pickNear(poses, [0, 0], 2, 10)].sort(), [0, 1]);
  assert.deepEqual([...pickNear(poses, [0, 0], 5, 10)].sort(), [0, 1, 2]);
  assert.equal(pickNear(poses, [0, 0], 5, 10).has(3), false, 'hidden (indoors) never');
  assert.equal(pickNear(poses, [0, 0], 5, 10).has(4), false, 'out of the ring');
  assert.equal(pickNear([{ x: 11, z: 0 }], [0, 0], 1, 10, 14, new Set([0])).has(0), true, 'kept out to the outer ring');
  assert.equal(pickNear([{ x: 11, z: 0 }], [0, 0], 1, 10, 14).has(0), false);
  assert.equal(pickNear(poses, null, 3, 10).size, 0);
  assert.ok(FOLK_TABARD.low.max < FOLK_TABARD.medium.max && FOLK_TABARD.medium.max <= FOLK_TABARD.high.max, 'phones get fewer bodies');
});

test('folkPose: feet on the ground, turned to the heading, a child at 0.72', () => {
  const p = folkPose({ x: 3, z: -2, heading: 1.2 }, (x, z) => x + z, true);
  assert.deepEqual(p, { x: 3, y: 1, z: -2, yaw: 1.2, scale: 0.72 });
  assert.equal(folkPose({ x: 0, z: 0 }).scale, 1);
});

// What a phone tap picks (js/client/play/tap-pick.js): what's under the finger wins.
//   node --test prototypes/oathwild/tests/rules/tap-pick.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { capsuleGap, pickTap, TAP, steerAround } from '../../js/client/play/tap-pick.js';

// an upright capsule on screen: feet at (x, y), `tall` px high, `r` px half width, `depth` m from the camera
const cap = (id, kind, x, y, tall, r, depth) => ({ id, kind, a: { x, y }, b: { x, y: y - tall }, r, depth });

test('capsuleGap: inside is negative, the edge is 0, outside is the px to the edge', () => {
  const c = cap('c', 'thing', 100, 200, 40, 10, 5);
  assert.ok(capsuleGap(c, 100, 180) < 0);
  assert.equal(Math.round(capsuleGap(c, 110, 180)), 0);
  assert.equal(Math.round(capsuleGap(c, 125, 180)), 15);
  assert.equal(Math.round(capsuleGap(c, 100, 225)), 15);   // below the feet: distance from the bottom cap
});

test('the bug: a chest under the finger beats a rat beside it whose shape does not cover the tap', () => {
  const chest = cap('chest', 'thing', 270, 345, 25, 18, 9);
  const rat = cap('rat', 'foe', 245, 340, 18, 10, 9.5);      // standing just left of the chest
  const got = pickTap([rat, chest], 272, 330);
  assert.equal(got.id, 'chest');
  assert.ok(got.gap <= 0);
});

test('a foe directly under the finger is still picked', () => {
  const chest = cap('chest', 'thing', 270, 345, 25, 18, 9);
  const rat = cap('rat', 'foe', 245, 340, 18, 10, 9.5);
  assert.equal(pickTap([chest, rat], 245, 332).id, 'rat');
});

test('both under the finger: the nearer one wins, unless a thing and a foe stand at about the same depth', () => {
  const chest = cap('chest', 'thing', 200, 300, 30, 25, 12);
  const wolfFront = cap('wolf', 'foe', 205, 310, 50, 20, 6);   // well in front of the chest, covering it
  assert.equal(pickTap([chest, wolfFront], 203, 290).id, 'wolf');
  const ratOn = cap('rat', 'foe', 205, 300, 15, 10, 12 - TAP.tieM / 2);   // on the chest: same depth
  assert.equal(pickTap([ratOn, chest], 204, 292).id, 'chest');
  const npcBack = cap('npc', 'thing', 200, 260, 80, 15, 20);
  const wolf2 = cap('wolf2', 'foe', 200, 300, 50, 20, 6);
  assert.equal(pickTap([npcBack, wolf2], 200, 270).id, 'wolf2');   // the wolf stands in front of the person
});

test('a near miss goes to the closest edge, with a small lean towards things over foes', () => {
  const chest = cap('chest', 'thing', 100, 100, 20, 10, 8);
  const rat = cap('rat', 'foe', 160, 100, 20, 10, 8);
  assert.equal(pickTap([chest, rat], 125, 95).id, 'chest');   // 15 px from each edge: the chest
  assert.equal(pickTap([chest, rat], 140, 95).id, 'rat');     // 30 from the chest, 10 from the rat
  assert.equal(pickTap([chest, rat], 130 + TAP.slop + 50, 95), null);   // past the rat's slop: nothing
});

test('nothing within reach: null; bad candidates are skipped', () => {
  assert.equal(pickTap([], 10, 10), null);
  assert.equal(pickTap([null, { kind: 'thing' }], 10, 10), null);
  assert.equal(pickTap([cap('far', 'thing', 300, 300, 20, 10, 5)], 10, 10), null);
});

// ---------------------------------------------------------------- walking to what was tapped (steerAround)
// a hedge across the way: z = 0 from x = x0 to x = x1 (a body can't cross it); settle stops at it like ground.js
const hedge = (x0, x1) => (a, b) => {
  const crosses = (a.z > 0) !== (b.z > 0) || b.z === 0;
  if (!crosses) return { ...b };
  const t = (0 - a.z) / ((b.z - a.z) || 1e-9), x = a.x + (b.x - a.x) * t;
  return x >= x0 && x <= x1 ? { x: a.x, z: a.z } : { ...b };
};
const walkTo = (settle, from, to, steps = 300) => {
  let p = { ...from }, side = 0, far = 0;
  for (let i = 0; i < steps; i++) {
    const d = Math.hypot(to.x - p.x, to.z - p.z); if (d < 0.5) return { p, i, far };
    const w = steerAround(settle, p, to, { side }); if (!w) return { p, i, stuck: true };
    side = w.side; p = settle(p, { x: p.x + w.x * 0.25, z: p.z + w.z * 0.25 }); far = Math.max(far, Math.abs(p.x));
  }
  return { p, stuck: true };
};

test('steerAround: the straight way when it is open', () => {
  const w = steerAround(hedge(-3, 3), { x: 0, z: 5 }, { x: 0, z: 8 });
  assert.deepEqual([+w.x.toFixed(3), +w.z.toFixed(3), w.side], [0, 1, 0]);
});

test('steerAround: a fence in the way is walked round and the chest behind it is reached', () => {
  const r = walkTo(hedge(-3, 3), { x: 0.3, z: 3 }, { x: 0, z: -4 });
  assert.ok(!r.stuck, `stuck at ${JSON.stringify(r.p)}`);
  assert.ok(r.p.z < -3);
});

test('steerAround: a long hedge on one side, its end close on the other: goes round the short way (both ways)', () => {
  for (const [x0, x1, endX] of [[-40, 2, 2], [-2, 40, -2]]) {
    const r = walkTo(hedge(x0, x1), { x: 0, z: 3 }, { x: 0, z: -4 });
    assert.ok(!r.stuck, `stuck at ${JSON.stringify(r.p)}`);
    assert.ok(r.far < Math.abs(endX) + 2, `went ${r.far.toFixed(1)} m out (end at ${endX})`);
    assert.ok(r.i < 60, `took ${r.i} steps`);
  }
});

test('steerAround: boxed in on every side gives null', () => {
  const wall = a => ({ x: a.x, z: a.z });
  assert.equal(steerAround(wall, { x: 0, z: 0 }, { x: 1, z: 0 }), null);
});

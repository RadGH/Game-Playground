// Larkfield round 3, F2: chicks and ducklings (true size, baby proportions), bees (the forage loop from the hive),
// the farm-animal pose clips on the four-leg rig (js/poses.js) and the hen's sit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { BIRDS, birdSpec, birdMesh } = await import('../js/birds.js');
const { CRITTERS, critterSpec, critterMesh } = await import('../js/critters.js');
const { createCritterSim } = await import('../js/critter-sim.js');
const { createGait, QUAD_RIG } = await import('../js/gait.js');
const { createPoser, POSE_CLIPS } = await import('../js/poses.js');
const { birdPose } = await import('../js/draw.js');
const { buildQuad } = await import('./quad-fixture.mjs');
// the gait's idle look-about starts from Math.random(): seed it so every run poses the same
let seedR = 7; Math.random = () => (seedR = seedR * 16807 % 2147483647) / 2147483647;

test('chick and duckling: true size, a big head and a stub of a tail next to the adult', () => {
  for (const [baby, adult] of [['chick', 'hen'], ['duckling', 'duck']]) {
    for (let l = 0; l < BIRDS[baby].looks.length; l++) {
      const m = birdMesh(birdSpec(baby, { seed: 2, look: l }), 'high');
      const want = BIRDS[baby].real.cm[l] / 100;
      assert.ok(Math.abs(m.measure.length - want) / want < 0.08, `${baby}/${l}: ${m.measure.length.toFixed(3)} m long, want ${want}`);
    }
    // head size against body length, tail against body length: a baby's head is relatively bigger and its tail shorter
    const K = BIRDS[baby], A = BIRDS[adult];
    assert.ok(K.head > A.head * 1.4, `${baby}: head not big enough for a baby`);
    assert.ok(K.tail.len < A.tail.len * 0.4, `${baby}: tail too long`);
    assert.ok(BIRDS[baby].real.length < BIRDS[adult].real.length * 0.35, `${baby}: too big`);
  }
});

test('bees: out of the hive, hover at flowers, home again — and never lost', () => {
  const hive = { x: 2, y: 0.55, z: -1 }, flowers = [];
  for (let i = 0; i < 12; i++) flowers.push({ x: -4 + (i % 4) * 2.2, y: 0.45, z: 3 + Math.floor(i / 4) * 1.5 });
  const s = createCritterSim({ kind: 'bee', count: 10, area: { x: 0, z: 2, r: 8 }, seed: 4, home: hive, flowers });
  const sipped = new Set(), home = new Set(), atFlower = new Set();
  for (let i = 0; i < 30 * 120; i++) {
    s.step(1 / 30);
    for (const c of s.all) {
      assert.ok(c.p.every(Number.isFinite));
      if (c.state === 'sip') { sipped.add(c.i); if (flowers.some(f => Math.hypot(f.x - c.p[0], f.y - c.p[1], f.z - c.p[2]) < 0.15)) atFlower.add(c.i); }
      if (c.state === 'in' && sipped.has(c.i)) { home.add(c.i); assert.ok(Math.hypot(c.p[0] - hive.x, c.p[2] - hive.z) < 0.15, 'inside away from the hive'); }
      assert.ok(Math.hypot(c.p[0], c.p[2] - 2) < 12, 'a bee wandered off');
    }
  }
  assert.ok(sipped.size >= 9 && atFlower.size >= 9, `${sipped.size} bees sipped, ${atFlower.size} on a flower`);
  assert.ok(home.size >= 7, `only ${home.size} bees came home in 2 minutes`);
  const m = critterMesh(critterSpec('bee', { seed: 1 }), 'low').arrays;
  assert.ok(m.triangles < 600 && m.position.every(Number.isFinite), `bee triangles ${m.triangles}`);
});

// ---- pose clips on the stick-figure quad (our rig's bone names), layered after the gait
function rigged() {
  const { group } = buildQuad(THREE);
  const gait = createGait(group, QUAD_RIG);
  const pose = createPoser(group, QUAD_RIG);
  const w = (n, v = new THREE.Vector3()) => group.getObjectByName(n).getWorldPosition(v);
  const frame = dt => { gait.update(dt, { speed: 0 }); pose.update(dt); group.updateMatrixWorld(true); };
  return { group, gait, pose, w, frame };
}

test('pose clips: lie lowers the body with the legs folded, eat / drink put the head down, sleep turns it round', () => {
  const ref = rigged(); for (let i = 0; i < 60; i++) ref.frame(1 / 30);
  const hips0 = ref.w('hips').y, head0 = ref.w('head').clone();
  for (const [clip, check] of [
    ['lie', r => { assert.ok(r.w('hips').y < hips0 * 0.55, `lie: hips at ${r.w('hips').y.toFixed(2)} of ${hips0.toFixed(2)}`); const fl = r.w('leg_fl_3'); assert.ok(fl.y < hips0 * 0.45, 'lie: fore foot not folded under'); }],
    ['sleep', r => { assert.ok(r.w('hips').y < hips0 * 0.55); assert.ok(Math.abs(r.w('head').x - r.w('neck').x) > 0.15 && r.w('head').y < head0.y - 0.5, 'sleep: head not down and round to the flank'); }],
    ['eat', r => assert.ok(r.w('head').y < head0.y - 0.4, `eat: head at ${r.w('head').y.toFixed(2)} vs ${head0.y.toFixed(2)}`)],
    ['eat_trough', r => assert.ok(r.w('head').y < head0.y - 0.15 && r.w('head').y > ref.w('hips').y * 0.3, `eat_trough: head at ${r.w('head').y.toFixed(2)} vs ${head0.y.toFixed(2)}`)],
    ['drink', r => assert.ok(r.w('head').y < head0.y - 0.35)],
    ['lean', r => assert.ok(Math.abs(r.w('head').x - r.w('neck').x) > 0.08, `lean: head not turned to the person (${(r.w('head').x - r.w('neck').x).toFixed(3)})`)],
    ['stand', r => assert.ok(r.w('hips').y > hips0 * 0.95, 'stand: not standing')],
  ]) {
    const r = rigged(); r.pose.play(clip); for (let i = 0; i < 60; i++) r.frame(1 / 30);
    check(r);
    for (const b of ['hips', 'head', 'leg_fl_3', 'leg_bl_3', 'tail_4']) assert.ok(r.w(b).toArray().every(Number.isFinite), `${clip}: NaN at ${b}`);
  }
});

test('pose clips: blending is smooth (no jumps), one-shots end by themselves, play(null) gives the gait back', () => {
  const r = rigged(); r.pose.play('eat');
  let last = null, worst = 0;
  const watch = () => { const h = r.w('head').clone(); if (last) worst = Math.max(worst, h.distanceTo(last)); last = h; };
  for (let i = 0; i < 45; i++) { r.frame(1 / 30); watch(); }
  r.pose.play('lie'); for (let i = 0; i < 60; i++) { r.frame(1 / 30); watch(); }
  r.pose.play('shake'); assert.ok(r.pose.busy);
  for (let i = 0; i < 60; i++) { r.frame(1 / 30); watch(); }
  assert.ok(!r.pose.busy && r.pose.clip === 'lie', 'shake did not end and go back to lying');
  r.pose.play('startle'); for (let i = 0; i < 40; i++) r.frame(1 / 30);
  assert.ok(!r.pose.busy);
  assert.ok(worst < 0.12, `(a shake swings the head ~3 m/s, like a real one) the head jumped ${worst.toFixed(3)} m in one frame`);
  r.pose.play(null); for (let i = 0; i < 90; i++) r.frame(1 / 30);
  const ref = rigged(); for (let i = 0; i < 225; i++) ref.frame(1 / 30);
  assert.ok(r.w('hips').distanceTo(ref.w('hips')) < 0.02, 'play(null) did not give the plain pose back');
  // the hop-up raises the body while it runs, then hands the height to the game (lift) and ends
  const g = rigged(); g.pose.play('hop_up'); let top = 0;
  for (let i = 0; i < 40; i++) { g.frame(1 / 30); top = Math.max(top, g.pose.lift); }
  assert.ok(top > 0.5 && !g.pose.busy, `hop-up lift ${top.toFixed(2)}`);
  assert.equal(Object.keys(POSE_CLIPS).length, 10);
});

test('the hen sits: folded, head settled, sunk onto its legs', () => {
  const p = birdPose('hen', 'sit', 3, 1), q = birdPose('hen', 'perch', 3, 1);
  assert.equal(p.fold, 1); assert.equal(p.amp, 0);
  assert.ok(Math.abs(p.peck) < 0.3 && p.peck !== q.peck);
});

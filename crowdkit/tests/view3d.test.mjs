// Crowd Kit — the pure half of the 3D view (js/place3d.js; tools overhaul T4): every tree drawn has exactly the trunk the
// crowd steers round (lessons rule 25: drawn = measured), and an agent's pose. node --test crowdkit/tests/view3d.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { treeForRadius, agentPose, TREE_FOR } from '../js/place3d.js';
import { trunkHit } from '../../biomekit/js/plan.js';
import { crowdRng } from '../../shared/crowd.js';

test('treeForRadius: the drawn trunk IS the obstacle (the herd wood\'s 27 trees), at a believable height', () => {
  const r = crowdRng(5), obs = [];
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 6 + r() * 18; obs.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0.35 + r() * (i % 7 === 0 ? 1.6 : 0.5), kind: i % 5 === 0 ? 'rock' : 'tree' }); }
  obs.push({ r: 2.4, kind: 'tree' });
  for (const o of obs.filter(o => o.kind === 'tree')) {
    const t = treeForRadius(o.r);
    assert.ok(TREE_FOR.includes(t.id));
    assert.ok(Math.abs(trunkHit(t.id, t.h) - o.r) < 1e-9, `${t.id} ${t.h.toFixed(1)} m: trunk ${trunkHit(t.id, t.h).toFixed(2)} vs ${o.r.toFixed(2)}`);
    assert.ok(t.h >= 12 && t.h <= 34, `${t.id} ${t.h.toFixed(1)} m for r ${o.r.toFixed(2)}`);
  }
  assert.equal(treeForRadius(2.4).id, 'elder_oak', 'the giant is the elder oak');
});

test('agentPose: the smoothed draw position, the heading, moving above a stroll', () => {
  assert.deepEqual(agentPose({ x: 1, z: 2, rx: 1.1, rz: 2.1, heading: 0.5, vx: 0.6, vz: 0.8 }), { x: 1.1, z: 2.1, heading: 0.5, speed: 1, moving: true });
  assert.equal(agentPose({ x: 0, z: 0, vx: 0.05, vz: 0 }).moving, false);
});

// T5 (tools overhaul): the Herd view's camera side — no trunk between the camera and the herd
import { clearView } from '../js/place3d.js';
test('clearView picks the open side and comes closer when every side is blocked', () => {
  // a wall of trunks on the +z side: the camera must stay on this side of it
  const wall = []; for (let x = -20; x <= 20; x += 3) wall.push({ x, z: 12, r: 0.8, kind: 'tree' });
  const v = clearView(wall, [0, 0.8, 0], { d: 22, pitch: 0.3, hfov: 1.2 });
  assert.equal(v.penalty, 0);
  assert.ok(Math.cos(v.yaw) * v.d * Math.cos(0.3) < 11, `camera this side of the wall (yaw ${v.yaw.toFixed(2)})`);
  // a ring of trunks at 15 m all round: from 22 m every side is blocked, from 13 m (60 %) none is
  const ring = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; ring.push({ x: Math.sin(a) * 15, z: Math.cos(a) * 15, r: 0.6, kind: 'tree' }); }
  const w = clearView(ring, [0, 0.8, 0], { d: 22, pitch: 0.3, hfov: 1.2 });
  assert.ok(w.d < 15, `came in past the ring (d ${w.d.toFixed(1)})`); assert.equal(w.penalty, 0);
  // a low camera cannot see over a rock; a high one can
  const rock = [{ x: 0, z: 10, r: 1, kind: 'rock' }];
  assert.ok(clearView(rock, [0, 0.8, 0], { d: 22, pitch: 0.6, hfov: 1, prefer: 0, samples: 1 }).penalty === 0);
});

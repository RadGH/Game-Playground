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

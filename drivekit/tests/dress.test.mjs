// Drive Kit — the dressed test track (T4, tools overhaul): trees, boulders, fences and buildings off every driving place
// (zones, the pad, the runs between them), seated on the ground, solid to the vehicles; the painted ground and verges.
//   node --test drivekit/tests/dress.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../js/track.js';
import { planDressing, checkDressing, clearance, groundPaint, nearTrees, nearBoxes, trackRock, SURFACES } from '../js/dress.js';

const T = createTrack({ at: [2000, 2000], base: 120 });

test('the dressing passes every check on five seeds, and the same seed gives the same plan', () => {
  for (const seed of [1, 2, 3, 4, 5]) assert.deepEqual(checkDressing(planDressing(T, { seed }), T), [], `seed ${seed}`);
  assert.equal(JSON.stringify(planDressing(T, { seed: 5 })), JSON.stringify(planDressing(T, { seed: 5 })));
});

test('it holds big trees, boulders, fences and the buildings; nothing near a lane or a spot', () => {
  const D = planDressing(T, { seed: 5 });
  assert.ok(D.trees.length >= 120, `${D.trees.length} trees`);
  for (const t of D.trees) assert.ok(t.h >= 18 && t.h <= 28, `${t.id} ${t.h} m (owner rule: 18-27 m)`);
  assert.ok(D.rocks.length >= 30 && D.fences.length >= 10, 'rocks and fences');
  assert.ok(D.buildings.length >= 4, D.buildings.length + ' buildings');
  // every spot and every zone centre: nothing within 9 m
  for (const s of Object.values(T.spots)) for (const t of D.trees) assert.ok(Math.hypot(t.x - s.at[0], t.z - s.at[1]) > 9, `a tree by ${s.about}`);
  for (const z of T.zones) assert.ok(clearance(T, (z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2) < 0, z.kind + ' counts as a driving place');
});

test('the checks catch a tree on a lane and a floating rock', () => {
  const D = planDressing(T, { seed: 5 }), lane = T.zones.find(z => z.kind === 'paved');
  const x = (lane.x0 + lane.x1) / 2, z = (lane.z0 + lane.z1) / 2;
  const bad = checkDressing({ ...D, trees: [...D.trees, { id: 'oak', x, z, y: T.heightAt(x, z), h: 20, r: 0.8 }], rocks: [...D.rocks, { ...D.rocks[0], y: D.rocks[0].y + 1 }] }, T);
  const what = new Set(bad.map(b => b.what));
  assert.ok(what.has('tree on a driving place') && what.has('rock floating'), [...what].join(', '));
});

test('physics sources: trunks near a point; House Kit boxes as Jolt boxes; the rock garden drawn over its spheres', () => {
  const D = planDressing(T, { seed: 5 }), t = D.trees[0];
  assert.ok(nearTrees(D).near(t.x + 1, t.z, 5).some(o => Math.abs(o.x - t.x) < 1e-9));
  const near = nearBoxes([{ at: [10, 20], w: 4, d: 2, yaw: Math.PI / 2, y0: 1, y1: 5 }]);
  const [b] = near(11, 20, 3);
  assert.deepEqual(b.at, [10, 3, 20]); assert.deepEqual(b.half, [2, 2, 1]); assert.ok(Math.abs(b.quat[1] - Math.sin(Math.PI / 4)) < 1e-9);
  assert.equal(near(100, 100, 3).length, 0);
  for (const [i, s] of T.statics.filter(s => s.kind === 'sphere').entries()) { const r = trackRock(s, i, T.heightAt); assert.ok(r.y <= T.heightAt(s.at[0], s.at[2]) + 0.02 && r.scale > 0); }
});

test('the painted ground: each zone its own surface, a verge at its edge, meadow away from it', () => {
  const lane = T.zones.find(z => z.kind === 'mud'), mid = groundPaint(T, (lane.x0 + lane.x1) / 2, (lane.z0 + lane.z1) / 2);
  assert.ok(mid.weights[SURFACES.indexOf('mud')] > 0.6, 'mud lane is mud');
  const verge = groundPaint(T, (lane.x0 + lane.x1) / 2, lane.z1 + 1.2), far = groundPaint(T, T.at[0] - 200, T.at[1] + 150);
  assert.ok(verge.weights[SURFACES.indexOf('dirt')] > 0.15, 'a worn verge');
  assert.ok(far.weights[SURFACES.indexOf('grass')] > 0.6, 'meadow');
  for (const g of [mid, verge, far]) assert.ok(Math.abs(g.weights.reduce((a, b) => a + b, 0) - 1) < 0.05, 'weights add up');
});

// T5 (tools overhaul): on foot the dressing is solid — the walker (Realm Kit controls) gets every trunk and boulder as a
// circle and every building / fence box. Walked here with the walker's own push-out rule (realmkit/js/controls.js).
import { walkSolids } from '../js/dress.js';
test('walkSolids: a walker heading through a building, a fence or a trunk is stopped outside it', () => {
  const D = planDressing(T, { seed: 5 });
  const boxes = [{ at: [100, 100], w: 8, d: 6, yaw: 0.5, y0: 0, y1: 5 }, { at: [120, 100], w: 6, d: 0.2, yaw: 0, y0: 0, y1: 1.2 }, { at: [0, 0], w: 3, d: 3, yaw: 0, y0: 0, y1: 0.1 }];
  const S = walkSolids(D, boxes);
  assert.equal(S.boxes(0, 0, 2).length, 0, 'a flat slab is not a wall');
  // the walker's own box rule (pushed out along the shallower side)
  const push = (nx, nz) => { for (const b of S.boxes(nx, nz, 2)) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = nx - b.x, dz = nz - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c, hx = b.w / 2 + 0.35, hz = b.d / 2 + 0.35; if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue; let ox = lx, oz = lz; if (hx - Math.abs(lx) < hz - Math.abs(lz)) ox = Math.sign(lx || 1) * hx; else oz = Math.sign(lz || 1) * hz; nx = b.x + ox * c + oz * s; nz = b.z - ox * s + oz * c; } for (const [tx, tz, tr] of S.colliders(nx, nz, 2)) { const dx = nx - tx, dz = nz - tz, d = Math.hypot(dx, dz), need = tr + 0.4; if (d < need && d > 1e-4) { nx = tx + dx / d * need; nz = tz + dz / d * need; } } return [nx, nz]; };
  const walk = (from, to) => { let [x, z] = from; const sx = (to[0] - from[0]) / 200, sz = (to[1] - from[1]) / 200; for (let i = 1; i <= 200; i++) [x, z] = push(x + sx, z + sz); return [x, z]; };   // steps as the walker moves
  // straight at the building: never inside it
  const end = walk([100, 90], [100, 100]); const b = boxes[0], c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = end[0] - 100, dz = end[1] - 100;
  assert.ok(Math.abs(dx * c - dz * s) >= b.w / 2 || Math.abs(dx * s + dz * c) >= b.d / 2, 'stopped at the wall');
  // into the fence from one side: still on that side
  assert.ok(walk([120, 97], [120, 100])[1] < 100, 'stopped at the fence');
  // into a trunk
  const t = D.trees[0], e2 = walk([t.x - 4, t.z], [t.x, t.z]);
  assert.ok(Math.hypot(e2[0] - t.x, e2[1] - t.z) >= t.r, 'stopped at the trunk');
});

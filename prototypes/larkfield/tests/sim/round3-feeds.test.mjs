// Round 3 finishing (lead's list, 2026-12-02): the snapshot carries each town project's look, the giant crops and the
// placed farm pieces, so the client draws them live; the testers' dev ops (vehicle, trailer, implement, look, vehicles,
// giant); farm buildings on their plots block walking, driving and the townsfolk's routes (the House Kit's own boxes).
//   node --test prototypes/larkfield/tests/sim/round3-feeds.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data } from './helpers.mjs';
import { createFarmWorld } from '../../js/sim/world.js';
import { buildingBoxes, buildingPlace } from '../../js/sim/farm-places.js';
import { createSnapper, applyDelta } from '../../js/net/snap.js';
import { validate } from '../../js/net/protocol.js';
import { buildingBoxes as kitBoxes, fileText } from '../../tools/building-boxes.mjs';

const world = (seed = 5) => { const w = createFarmWorld({ seed, data }); w.join('p1', { name: 'Robin' }); return w; };

test('data/building-boxes.json is what the House Kit says for every farm building (tools/building-boxes.mjs)', () => {
  const have = readFileSync(new URL('../../data/building-boxes.json', import.meta.url), 'utf8');
  assert.equal(have, fileText(kitBoxes()), 'run node prototypes/larkfield/tools/building-boxes.mjs');
  for (const k of ['coop', 'barn', 'stable', 'silo']) assert.ok(data['building-boxes'][k]?.length, k);
});

test('the snapshot carries the state layer, giants and placed pieces; a change reaches the client as a delta', () => {
  const w = world();
  const snap = createSnapper();
  let st = applyDelta(null, snap.next(w.snapshot('p1')).d, true);
  assert.deepEqual(st.stateLayer, { open: [], looks: {} });
  assert.deepEqual(st.giants, []); assert.deepEqual(st.placed, []);
  assert.equal(w.dev({ op: 'look', site: 'glasshouse', look: 'scaffold' }).look, 'scaffold');
  const f = w.farm, gi = 110, gj = 150;
  assert.ok(w.dev({ op: 'giant', i: gi, j: gj, crop: 'melon' }).ok);
  f.placed.sprinklers.push({ i: 100, j: 140, kind: 'sprinkler' }); f.placedAt[140 * f.w + 100] = 'sprinkler';
  const d = snap.next(w.snapshot('p1'));
  assert.ok(validate('down', { type: 's', t: 0, ack: 0, d: d.d }).ok);
  st = applyDelta(st, d.d, d.full);
  assert.equal(st.stateLayer.looks.glasshouse, 'scaffold');
  assert.deepEqual(st.giants, [{ i: gi, j: gj, crop: 'melon' }]);
  assert.deepEqual(st.placed, [{ id: '100,140', kind: 'sprinkler', i: 100, j: 140, at: [f.x0 + 100.5, f.z0 + 140.5] }]);
  w.dev({ op: 'look', site: 'glasshouse', look: 'after' });
  assert.ok(w.save.stateLayer.open.includes('glasshouse'));
  assert.equal(w.snapshot('p1').stateLayer.looks.glasshouse, 'after');
});

test('dev ops: a vehicle in a garage bay or beside the farmer, a trailer behind it, an attachment owned, every vehicle listed', () => {
  const w = world(6);
  const a = w.dev({ op: 'vehicle', kind: 'pickup' });
  assert.ok(a.ok); assert.equal(w.snapshot('p1').garage.bays[1].taken, a.id, 'the second bay (the hatchback has the first)');
  const t = w.dev({ op: 'trailer', kind: 'trailer' });
  assert.ok(t.ok); assert.ok(w.fleet.trailers[t.id]);
  assert.ok(w.dev({ op: 'implement', kind: 'tiller' }).ok); assert.ok(w.save.implements.includes('tiller'));
  const me = w.dev({ op: 'vehicle', kind: 'tractor', at: 'me' });
  assert.ok(me.ok);
  const list = w.dev({ op: 'vehicles' });
  assert.deepEqual(list.vehicles.map(v => v.kind).sort(), ['hatchback', 'pickup', 'tractor']);
  assert.equal(list.trailers.length, 1);
  assert.equal(w.dev({ op: 'vehicle', kind: 'rocket' }).ok, false);
  assert.equal(w.dev({ op: 'look', site: 'nowhere', look: 'after' }).ok, false);
});

test('a farm building on its plot blocks walking (players, the walk guess) and a vehicle; townsfolk routes go round it', () => {
  const w = world(7);
  const B = { id: 'barn_1', kind: 'barn', plot: 'barn', built: 1, out: false, raise: false, hopper: 0, water: -1 };
  const pl = buildingPlace(data, w.farm, B, 0);
  assert.ok(w.ground.fits(pl.at[0], pl.at[1] + 3), 'before: the plot is open ground');
  w.save.buildings.push(B);
  w.step(0.05, []);
  const boxes = buildingBoxes(data, w.farm, w.save.buildings);
  const byre = boxes.find(b => b.kind === 'byre' || b.kind === 'house') || boxes[0];
  assert.equal(w.ground.fits(byre.at[0], byre.at[1]), false, 'the barn itself is solid');
  // walking at it from its front stops at its wall
  let p = [byre.at[0], 0, byre.at[1] + 14];
  for (let k = 0; k < 200; k++) p = w.ground.step(p, 0, -1, 5, 0.05).pos;
  assert.ok(p[2] > byre.at[1] + Math.min(byre.w, byre.d) / 2 - 0.2, `walker stopped at the wall (z ${p[2].toFixed(2)} vs middle ${byre.at[1]})`);
  // a route from one side of it to the other never passes through a box
  const a = w.ground.standAt(byre.at[0] - 14, byre.at[1], 0.6), b = w.ground.standAt(byre.at[0] + 14, byre.at[1], 0.6);
  const pts = w.ground.walkRoute(a, b);
  for (let i = 1; i < pts.length; i++) {
    const n = Math.ceil(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / 0.25);
    for (let k = 0; k <= n; k++) { const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / n, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / n; assert.ok(w.ground.fits(x, z, 0.3), `route point ${x.toFixed(1)}, ${z.toFixed(1)} inside the barn`); }
  }
  // a pickup driven at it stops short (the walk the fleet reads has the barn in it)
  const v = w.dev({ op: 'vehicle', kind: 'pickup', at: [byre.at[0], byre.at[1] + 16], yaw: Math.PI });
  const pk = w.fleet.byId(v.id);
  w.moveTo('p1', [pk.pos[0] + 1.6, 0, pk.pos[2]]);
  assert.ok(w.apply('p1', { type: 'drive', op: 'enter' }).ok);
  for (let t = 0; t < 8; t += 0.05) w.step(0.05, [{ player: 'p1', seq: 1, mx: 0, mz: -1, act: false, held: false }]);
  assert.ok(pk.pos[2] > byre.at[1] + byre.d / 2, `the pickup stopped before the barn (z ${pk.pos[2].toFixed(2)})`);
});

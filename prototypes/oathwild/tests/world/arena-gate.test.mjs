// The Grand Arena by Larkford (owner report #186; js/world/arena-gate.js over the House Kit's arena piece): it stands on
// its own levelled pad by the town, nothing stands in it, its walls are the server's walls, and its gate is the travel
// point into the arena region — whose other end is a free spot in the arena court.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W, rules } from './setup.mjs';
import { worldScene } from '../../js/world/live.js';
import { createGround } from '../../js/game/ground.js';
import { arenaGateOf, ARENA_PLACE } from '../../js/world/arena-gate.js';
import { bootArena } from '../../js/world/arena-place.js';
import { pointsIn, arrivalAt } from '../../js/world/regions/index.js';
import { insideBox } from '../../../../housekit/js/layout.js';

const index = JSON.parse(readFileSync(new URL('../../data/regions/index.json', import.meta.url), 'utf8'));
const A = W.arenaGate || arenaGateOf(W);
const place = W.terrain.places[ARENA_PLACE];

test('the arena stands by Larkford on a levelled pad, its walls among the world\'s colliders', () => {
  assert.ok(A, 'the map has the arena place');
  const town = W.terrain.places.larkford;
  assert.ok(Math.hypot(place.at[0] - town.at[0], place.at[1] - town.at[1]) < 200, 'next to the starting town');
  const ids = (W.data.placements.boxes || []).filter(b => b.id === ARENA_PLACE);
  assert.equal(ids.length, A.boxes.length, 'every wall is a server collider');
  // the pad is level under the whole ring (terrain `flat`)
  const ys = []; for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; ys.push(W.terrain.heightAt(place.at[0] + Math.sin(t) * (A.radius - 2), place.at[1] + Math.cos(t) * (A.radius - 2))); }
  assert.ok(Math.max(...ys) - Math.min(...ys) < 1.2, `pad ${Math.min(...ys).toFixed(1)}-${Math.max(...ys).toFixed(1)}`);
});

test('nothing stands in it: no tree, no house, no road, no camp inside the ring', () => {
  const sc = worldScene(W);
  const inRing = (x, z, pad = 0) => Math.hypot(x - place.at[0], z - place.at[1]) < A.radius + pad;
  assert.deepEqual(sc.trees.filter(t => inRing(t.x, t.z, 2)).map(t => t.art), []);
  for (const b of W.town?.boxes || []) assert.ok(!inRing(b.x, b.z, 4), `a town box at ${b.x}, ${b.z}`);
  for (let i = 0; i < 36; i++) { const t = i / 36 * Math.PI * 2; for (const r of [0, 8, 16, A.radius]) { const rd = W.terrain.roadAt(place.at[0] + Math.sin(t) * r, place.at[1] + Math.cos(t) * r, 3); assert.ok(!rd || rd.d > rd.half, 'a road runs through the arena'); } }
  for (const c of W.data.placements.camps || []) assert.ok(!inRing(c.at[0], c.at[1], 30), c.id);
});

test('its gate is the travel point into the arena; you arrive outside the walls, and on a free spot in the court', async () => {
  const gate = index.points.find(p => p.id === 'larkford-arena-gate');
  assert.ok(gate && gate.region === 'vale' && gate.toRegion === 'arena');
  assert.ok(Math.hypot(gate.at[0] - A.gate.at[0], gate.at[1] - A.gate.at[1]) < 1, `the point ${gate.at} is the kit's gate spot ${A.gate.at}`);
  assert.ok(Math.abs(gate.facing - A.gate.facing) < 0.01, 'it faces out of the gate');
  const vg = createGround(W.terrain, W.data.placements, worldScene(W), W.town);
  for (const at of [gate.at, arrivalAt(gate)]) { assert.ok(!A.boxes.some(b => insideBox(b, ...at)) && !vg.inBox(at[0], at[1], 0.5), `you stand outside the walls at ${at}`); assert.ok(W.terrain.walkable(...at)); }
  assert.ok(A.boxes.every(b => vg.inBox(b.at[0], b.at[1], 0)), 'every wall is solid for the server');
  assert.ok(pointsIn(index, W, 'vale').some(p => p.id === gate.id && p.toName === 'The Grand Arena'));
  // the arena end: walkable, outside the arena's own walls
  const AW = await bootArena({ regions: rules.data.regions });
  const back = index.points.find(p => p.id === gate.to);
  assert.ok(back && back.region === 'arena' && back.to === gate.id);
  const g = createGround(AW.terrain, AW.data.placements, worldScene(AW), AW.town);
  for (const at of [back.at, arrivalAt(back)]) {
    assert.ok(AW.terrain.walkable(at[0], at[1]), `walkable ${at}`);
    assert.ok(!g.inBox(at[0], at[1], 0.5), `free of walls at ${at}`);
  }
});

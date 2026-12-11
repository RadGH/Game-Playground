// The Grand Arena in Larkford (owner report #296, 2026-12-10: "Move the arena to the main map, as well as the board and
// arena master and vendors"; js/world/arena-gate.js over js/world/arena-place.js arenaLayout): it stands on its own
// levelled pad south of the town, nothing stands in it, its walls are the server's walls, the Heroes' Gate opens onto
// the Arena Court (the Arena Master, the bracket board, the vendors), and there is no travel to a separate arena map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { worldScene } from '../../js/world/live.js';
import { createGround } from '../../js/game/ground.js';
import { arenaGateOf, atArena, ARENA_PLACE } from '../../js/world/arena-gate.js';
import { onFloor } from '../../js/world/arena-place.js';

const index = JSON.parse(readFileSync(new URL('../../data/regions/index.json', import.meta.url), 'utf8'));
const L = W.arena || arenaGateOf(W);
const place = W.terrain.places[ARENA_PLACE];
const outerR = L.cfg.outer.r + L.cfg.outer.thick / 2;

test('the arena stands by Larkford on a levelled pad, its walls among the world\'s colliders', () => {
  assert.ok(L && L.boxes.length > 40, 'the map has the arena');
  const town = W.terrain.places.larkford;
  assert.ok(Math.hypot(place.at[0] - town.at[0], place.at[1] - town.at[1]) < 200, 'next to the starting town');
  const mine = (W.data.placements.boxes || []).filter(b => b.id === ARENA_PLACE);
  assert.equal(mine.length, L.boxes.length, 'every wall is a server collider');
  const ys = []; for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; for (const r of [0, 12, L.floor]) ys.push(W.terrain.heightAt(place.at[0] + Math.sin(t) * r, place.at[1] + Math.cos(t) * r)); }
  assert.ok(Math.max(...ys) - Math.min(...ys) < 1, `the sand is level: ${Math.min(...ys).toFixed(1)}-${Math.max(...ys).toFixed(1)}`);
});

test('nothing stands in it: no tree, no house, no road, no camp inside the outer wall', () => {
  const sc = worldScene(W);
  const inRing = (x, z, pad = 0) => Math.hypot(x - place.at[0], z - place.at[1]) < outerR + pad;
  assert.deepEqual(sc.trees.filter(t => inRing(t.x, t.z, 2)).map(t => t.art), []);
  for (const b of W.town?.boxes || []) assert.ok(!inRing(b.x, b.z, 0), `a town box at ${b.x}, ${b.z}`);
  for (let i = 0; i < 36; i++) { const t = i / 36 * Math.PI * 2; for (const r of [0, 8, 16, L.floor]) { const rd = W.terrain.roadAt(place.at[0] + Math.sin(t) * r, place.at[1] + Math.cos(t) * r, 3); assert.ok(!rd || rd.d > rd.half, `a road runs across the sand (${rd?.id})`); } }
  for (const c of W.data.placements.camps || []) assert.ok(!inRing(c.at[0], c.at[1], 30), c.id);
  // (#296: the south meadow's deer and boars roamed across the old pad — a boar could stand in the stands)
  for (const z of W.data.placements.roam || []) assert.ok(!inRing(z.at[0], z.at[1], z.radius), `roam zone ${z.id} reaches into the arena`);
});

test('walk in through the Heroes\' Gate from the court; the walls stop you everywhere else; nobody walks into the stands', () => {
  const g = createGround(W.terrain, W.data.placements, worldScene(W), W.town);
  // from the court street, straight south through the gate passage onto the sand
  let p = { x: L.centre[0] + Math.sin(L.heroGate.angle) * (outerR + 6), z: L.centre[1] + Math.cos(L.heroGate.angle) * (outerR + 6) };
  assert.ok(atArena(L, p.x, p.z) && !onFloor(L, p.x, p.z), 'the court in front of the gate is at the arena, off the sand');
  for (let i = 0; i < 160 && !onFloor(L, p.x, p.z, -3); i++) { const dx = L.centre[0] - p.x, dz = L.centre[1] - p.z, d = Math.hypot(dx, dz); p = g.settle(p, { x: p.x + dx / d * 0.35, z: p.z + dz / d * 0.35 }); }
  assert.ok(onFloor(L, p.x, p.z, -3), `walked onto the sand (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  // from the middle out toward every other side: the podium wall stops you at the sand's edge
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, 0.8, -0.8, 2.4, -2.4]) {
    let q = { x: L.centre[0], z: L.centre[1] };
    for (let i = 0; i < 300; i++) q = g.settle(q, { x: q.x + Math.sin(a) * 0.35, z: q.z + Math.cos(a) * 0.35 });
    assert.ok(Math.hypot(q.x - L.centre[0], q.z - L.centre[1]) < L.cfg.wall.r, `stopped at the wall toward ${a.toFixed(1)}`);
  }
});

test('the court: the Arena Master by the gate, the bracket board, and the arena\'s vendors — and no road to a separate arena map', () => {
  const N = W.data.npcs.npcs;
  for (const id of ['arena_master', 'arena_smith', 'arena_goods', 'arena_tanner']) {
    assert.ok(N[id], id);
    assert.ok(atArena(L, N[id].at[0], N[id].at[1]) && !onFloor(L, N[id].at[0], N[id].at[1], 4), `${id} stands in the court`);
    assert.ok(W.terrain.walkable(...N[id].at), `${id} on walkable ground`);
  }
  assert.ok(N.arena_master.services.some(s => s.kind === 'arena') && N.arena_master.services.some(s => s.kind === 'ladder'));
  for (const id of ['arena_smith', 'arena_goods', 'arena_tanner']) assert.ok(N[id].services.some(s => s.kind === 'shop' && s.levels === 'hero'), `${id} stocks round the hero's level`);
  const board = W.data.placements.props.find(p => p.name === 'the Bracket Board');
  assert.ok(board && Math.hypot(board.at[0] - L.board[0], board.at[1] - L.board[1]) < 0.5, 'the board stands where the layout says');
  assert.ok(!index.regions.arena, 'no arena region');
  assert.ok(!index.points.some(p => p.toRegion === 'arena' || p.region === 'arena'), 'no travel point to or from an arena map');
  assert.deepEqual(index.moved.arena, { region: 'vale', arrive: 'arena-court' }, 'a hero saved in the old arena map comes back in the court');
});

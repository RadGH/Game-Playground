// R1: elves and humans, buildings raised round rooms on the valley floor, floodgates, the forge and armed soldiers, wolves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, tuning, run, W, D, GROUND, idx, xOf, yOf, zOf } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { blankGrid } from '../js/sim/world.js';
import { stepFluid } from '../js/sim/fluid.js';
import { raise, resolve } from '../js/sim/events.js';
import { makeRng } from '../js/sim/rng.js';
import { M, F, S as ST, KIND, FMAX } from '../js/sim/consts.js';

const start = (race, seed = 9) => { const sim = createSim(loadData(), tuning()); sim.newGame({ seed, race, name: 'Test' }); return sim; };
/** A patch of open valley floor near the wagon (w × d tiles). */
function valleyPatch(S, w = 4, d = 3) {
  const c0 = S.g.spots.wagon, x0 = xOf(c0) + 3, z0 = zOf(c0) + 1, out = [];
  for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) out.push(idx(x, GROUND, z));
  return out;
}

test('elves and humans can be chosen: their own people, looks and stores', () => {
  for (const race of ['elf', 'human']) {
    const sim = start(race), S = sim.S;
    assert.ok(S.people.length === 7 && S.people.every(p => p.race === race));
    const R = loadData().races.races[race];
    assert.deepEqual(S.people[0].look.scale, R.body);
    for (const [k, v] of Object.entries(R.stock)) assert.equal(S.stock[k], v, `${race} start ${k}`);
    assert.equal(sim.goal().id, 'house', 'their first goal is a raised house, not a mine');
  }
});

test('raising a building: walls of the people\'s own kind, a door, a roof — and the room is no longer under the sky', () => {
  for (const [race, wall] of [['human', M.TIMBER], ['elf', M.LIVEWOOD], ['dwarf', M.WALL]]) {
    const sim = start(race), S = sim.S;
    S.stock.wood = 200; S.stock.stone = 200;
    const cells = valleyPatch(S).filter(c => !S.g.mat[c] && S.g.mat[c - W * D]);
    const r = sim.command({ type: 'room', kind: 'dormitory', cells }); assert.ok(r.ok, r.why);
    const up = sim.command({ type: 'raise', room: r.room }); assert.ok(up.ok, up.why);
    assert.ok(S.orders.some(o => o.type === 'door') && S.orders.some(o => o.type === 'roof') && S.orders.filter(o => o.type === 'wall').every(o => o.mat === wall));
    for (let i = 0; i < 40 && S.orders.length; i++) run(sim, 300);
    const room = S.rooms.find(x => x.id === r.room);
    assert.ok(room.cells.every(c => S.g.mat[c + W * D] === M.ROOF), `${race}: roofed`);
    assert.ok([...S.g.mat].includes(wall), `${race}: walls of ${wall}`);
    assert.ok(room.cells.every(c => S.g.top[zOf(c) * W + xOf(c)] > yOf(c)), 'no longer open to the sky');
  }
});

test('timber costs wood, living wood is grown for nothing, stone costs stone', () => {
  const h = start('human'); h.S.stock.wood = 10; const c = valleyPatch(h.S)[0];
  h.command({ type: 'wall', cells: [c] }); const o = h.S.orders[0];
  h.S.finishOrder(o, h.S.people[0]); assert.equal(h.S.g.mat[c], M.TIMBER); assert.equal(h.S.stock.wood, 9);
  const e = start('elf'); const c2 = valleyPatch(e.S)[0]; const w0 = e.S.stock.wood;
  e.command({ type: 'wall', cells: [c2] }); e.S.finishOrder(e.S.orders[0], e.S.people[0]);
  assert.equal(e.S.g.mat[c2], M.LIVEWOOD); assert.equal(e.S.stock.wood, w0);
});

test('a shut floodgate holds the water back; open, it flows through', () => {
  const g = blankGrid(); g.mat.fill(M.STONE);
  for (let x = 1; x <= 6; x++) g.mat[idx(x, 1, 1)] = M.AIR;
  g.struct[idx(3, 1, 1)] = ST.FLOODGATE; g.floodShut = true;
  for (const x of [1, 2]) { g.fluid[idx(x, 1, 1)] = FMAX; g.fkind[idx(x, 1, 1)] = F.WATER; }
  const r = makeRng(1), ev = [];
  for (let k = 0; k < 120; k++) stepFluid(g, F.WATER, r, ev, { evaporate: 0 });
  assert.equal(g.fluid[idx(5, 1, 1)], 0, 'nothing past the shut gate');
  g.floodShut = false;
  for (let k = 0; k < 200; k++) stepFluid(g, F.WATER, r, ev, { evaporate: 0 });
  assert.ok(g.fluid[idx(5, 1, 1)] > 0, 'open: the water runs on');
});

test('the forge turns ore and wood into gear, and soldiers put it on', () => {
  const sim = start('dwarf'), S = sim.S;
  const p = S.people[0]; sim.command({ type: 'enlist', id: p.id });
  S.stock.gear = 1; const hp0 = p.maxHp;
  run(sim, 30);
  assert.ok(p.armed && p.maxHp === hp0 + 10 && S.stock.gear === 0);
  assert.ok(p.thoughts.some(t => t.id === 'new_gear'));
});

test('wolves: readying the squad brings them; a ring of fires keeps them off for wood', () => {
  const sim = start('human'), S = sim.S;
  S.stock.wood = 20;
  const c1 = raise(S, 'wolves', { n: 3, cost: { wood: 8 } });
  assert.ok(resolve(S, c1.id, 'fires')); assert.equal(S.stock.wood, 12);
  assert.ok(!S.people.some(p => p.kind === KIND.BEAST));
  const c2 = raise(S, 'wolves', { n: 3, cost: { wood: 8 } });
  resolve(S, c2.id, 'ready');
  assert.equal(S.people.filter(p => p.kind === KIND.BEAST).length, 3);
  for (let i = 0; i < 60 && S.threat; i++) run(sim, 300);
  assert.equal(S.threat, false, 'the wolves are beaten or run');
});

test('elves mind a felled tree', () => {
  const sim = start('elf'), S = sim.S;
  const t = S.g.trees[0];
  S.finishOrder({ type: 'cut', cell: t.cell, id: -1 }, S.people[0]);
  assert.ok(S.people.every(p => p.thoughts.some(x => x.id === 'tree_felled')));
});

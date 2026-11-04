// M2 — settlers: the town grows itself, goods travel, saves round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, days, M, BUILDINGS } from './helpers.mjs';
import { saveSim, loadInto } from '../js/sim/save.js';
import { createSim } from '../js/sim/sim.js';
import { createTown } from '../js/sim/town/town.js';
import { blankChunk } from '../js/planet/chunkgen.js';

test('a founded town grows by itself: settlers, homes, workplaces', () => {
  const { sim, town } = townSim({ seed: 7 });
  assert.ok(town, 'founded');
  days(sim, 2);
  const S = sim.town.state;
  assert.ok(S.people.length >= 30, `people: ${S.people.length}`);
  const up = k => S.buildings.filter(b => b.kind === k && b.state === 'up').length;
  assert.ok(up('tent') + up('hut') + up('cottage') >= 5, 'homes');
  assert.ok(up('woodcutter') >= 1, 'a woodcutter');
  assert.ok(['forager', 'fisher', 'hunter'].some(k => up(k) >= 1), 'somewhere making food');
});

test('nothing teleports: a woodcutter\'s logs are its own until someone carries them home', () => {
  const { sim } = townSim({ seed: 7 });
  const S = sim.town.state;
  let sawPile = false, sawCarry = false;
  for (let k = 0; k < sim.dayTicks; k++) {
    sim.step();
    if (S.buildings.some(b => b.kind === 'woodcutter' && (b.store.log || 0) > 0)) sawPile = true;
    if (S.people.some(p => p.carry?.g === 'log')) sawCarry = true;
  }
  assert.ok(sawPile, 'logs piled at the woodcutter');
  assert.ok(sawCarry, 'somebody carried logs');
});

test('a road is faster to walk than grass', () => {
  const { sim } = townSim({ seed: 7 });
  const nav = sim.town.nav;
  const t = sim.town.state.towns[0];
  // the keep has a dirt road running south from its door
  const kb = sim.town.state.buildings.find(b => b.kind === 'keep');
  const x = kb.x + (kb.w >> 1), y0 = kb.y + kb.h + 3;
  assert.ok(nav.cost(x, y0) < nav.cost(x + 9, y0 + 30) || nav.cost(x, y0) < 1, 'road cell cheaper');
  assert.ok(t);
});

test('a save puts back the same town and the same changed ground', () => {
  const { sim, macro } = townSim({ seed: 11 });
  for (let k = 0; k < 3000; k++) sim.step();
  const save = JSON.parse(JSON.stringify(saveSim(sim, { seed: 11 })));
  const sim2 = createSim({ macro, M });
  loadInto(sim2, save, blankChunk);
  sim2.town = createTown(sim2, BUILDINGS); sim2.systems.push(sim2.town);
  assert.equal(sim2.tick, sim.tick);
  assert.equal(sim2.town.state.people.length, sim.town.state.people.length);
  assert.equal(sim2.town.state.buildings.length, sim.town.state.buildings.length);
  for (const c of sim.store.edited()) {
    const d = sim2.store.get(c.cx, c.cy);
    assert.deepEqual(d.mat, c.mat); assert.deepEqual(d.ground, c.ground); assert.deepEqual(d.part, c.part);
  }
  // and the loaded town keeps living
  for (let k = 0; k < 2000; k++) sim2.step();
  assert.ok(sim2.town.state.people.length >= sim.town.state.people.length);
});

// M2 — settlers: the town grows itself, goods travel, saves round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, days, M, BUILDINGS } from './helpers.mjs';
import { saveSim, loadInto } from '../js/sim/save.js';
import { createSim } from '../js/sim/sim.js';
import { addSystems } from '../js/sim/world-systems.js';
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
  addSystems(sim2, BUILDINGS);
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

test('open-plan buildings are not "lost" for their open ground (market, paddock, dock, fountain, field)', () => {
  const { sim, town } = townSim();
  const T = sim.town;
  const kinds = ['market', 'fountain', 'great_fountain', ...Object.keys(BUILDINGS.kinds).filter(k => ['pasture', 'farm', 'dock', 'garden'].includes(BUILDINGS.kinds[k].shape)).slice(0, 4)];
  const placed = [];
  for (const k of kinds) {
    const K = BUILDINGS.kinds[k]; if (!K) continue;
    const at = T.findPlot ? null : null;
    // somewhere flat near town, well away from each other
    let spot = null;
    for (let r = 30; r < 300 && !spot; r += 6) for (let a = 0; a < 24 && !spot; a++) {
      const x = Math.floor(town.x + Math.cos(a / 24 * 6.283) * r), y = Math.floor(town.y + Math.sin(a / 24 * 6.283) * r);
      if (T.fits(x, y, K.w, K.h)) spot = { x, y };
    }
    if (!spot) continue;
    placed.push(T.addBuilding(k, spot.x, spot.y, town.id, { instant: true }));
  }
  assert.ok(placed.length >= 4, `placed ${placed.length}`);
  const said = [];
  for (let k = 0; k < 600; k++) { sim.step(); for (const e of sim.events) if (e.t === 'say' && / was lost/.test(e.text)) said.push(e.text); sim.events.length = 0; }
  const gone = placed.filter(b => !T.state.buildings.includes(b)).map(b => b.kind);
  assert.deepEqual(gone, [], `lost for nothing: ${said.join(' | ')}`);
});

test('a fountain holds still water inside a stone rim', async () => {
  const { cells } = await import('../js/sim/town/blueprints.js');
  const list = cells({ ...BUILDINGS.kinds.great_fountain, w: 5, h: 5 }, M, 1);
  assert.ok(list.some(p => p.mat === M.id.pool), 'water in it');
  assert.ok(!M.liquid[M.id.pool], 'and the water never runs out of the basin');
});

test('a lakeside town keeps its streets on land: no grid of bridges across the water', () => {
  const { sim, town } = townSim({ seed: 11 });
  days(sim, 3);
  let br = 0;
  for (let dy = -160; dy <= 160; dy++) for (let dx = -160; dx <= 160; dx++) { const p = sim.cell(town.x + dx, town.y + dy); if (p && p.c.mat[p.i] === M.id.bridge) br++; }
  assert.ok(br < 40, `bridge cells near town: ${br} (a stream crossing or two, not a paved lake)`);
  assert.ok(sim.state.town.people.length > 100, 'and the town still grows');
});

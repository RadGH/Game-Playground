// Girderfall R5 — owner bugs on the high-rises, played through the real physics in node.
//   item 6 ("most all the glass breaks instantly. To be realistic it should travel in a wave"): the panes of a falling
//     tower break over time, never most of them in one tenth of a second;
//   item 8 ("these flat rectangular pieces seem to be the toughest thing in the game"): the floor plates break up when a
//     tower lands, and a thin wide slab breaks by bending, not by its volume.
//   node --test prototypes/girderfall/tests/r5.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, materials } from './helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from './solutions.mjs';
import { glassTimes, spread } from './glass-wave.mjs';
import { breakEnergy } from '../js/rules/fracture.js';

test('a thin wide slab breaks by bending: a 14 m floor plate needs far less than its volume says, a wall panel the same', () => {
  const plate = breakEnergy([14, 0.3, 14], materials.concrete), wall = breakEnergy([2.2, 2.8, 0.3], materials.brick);
  assert.ok(plate < 0.25e6, `floor plate ${Math.round(plate)} J`);
  assert.equal(wall, materials.brick.tough * (0.5 + 2.2 * 2.8 * 0.3), 'a wall panel is still measured by its volume');
});

for (const id of ['sky-harbour', 'sky-crown']) {
  test(`${id}: the glass breaks in a wave and the floor plates break up`, { timeout: 300000 }, async () => {
    const job = jobs.find(j => j.id === id), t = await glassTimes(job, BLAST_SOLUTIONS[id] || SOLUTIONS[id]), s = spread(t);
    assert.ok(s.n > 300, `${s.n} panes broke`);
    assert.ok(s.peak < 0.35, `the busiest tenth of a second broke ${Math.round(s.peak * 100)} % of the panes (was 72-90 %)`);
    assert.ok(t.slabs.slabs <= 4, `${t.slabs.slabs} whole floor plates left in the rubble (was 14-35)`);
  });
}

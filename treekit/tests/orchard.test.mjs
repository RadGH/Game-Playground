// Tree Kit — orchard rows (js/orchard.js, 2026-12-02): straight staggered rows, one species a row, an even gap, trunk
// colliders from the species, the same seed the same orchard, a berry hedge along the front; the walnut is a species.
//   node --test treekit/tests/orchard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { planOrchard, ORCHARD_SPECIES } = await import('../js/orchard.js');
const { SPECIES } = await import('../js/species.js');
const { buildStoryTree } = await import('../js/build.js');
const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };

test('every orchard species is a Tree Kit species with fruit you see (the walnut and maple: nuts / sap, no fruit needed)', () => {
  for (const id of Object.keys(ORCHARD_SPECIES)) { assert.ok(SPECIES[id], id); if (!['walnut', 'maple', 'olive'].includes(id)) assert.ok(SPECIES[id].fruit, `${id} fruit`); }
  const t = buildStoryTree('walnut', { seed: 3, lod: 0, tufts: atlas, species: SPECIES.walnut });
  assert.ok(t.height > 12 && t.height < 19, `walnut ${t.height.toFixed(1)} m`);
  assert.ok(t.plan.fruit.length > 5, 'walnuts hang in the crown');
});

test('rows: one species a row, straight, an even gap, staggered, same seed same orchard, a hedge in front', () => {
  const o = planOrchard({ at: [100, 50], yaw: 0.3, rows: ['apple', 'pear', 'cherry', 'walnut'], length: 60, rowGap: 8, seed: 4, hedge: 'berry_bush' });
  assert.deepEqual(o, planOrchard({ at: [100, 50], yaw: 0.3, rows: ['apple', 'pear', 'cherry', 'walnut'], length: 60, rowGap: 8, seed: 4, hedge: 'berry_bush' }));
  const c = Math.cos(0.3), s = Math.sin(0.3), local = t => [(t.x - 100) * c - (t.z - 50) * s, (t.x - 100) * s + (t.z - 50) * c];
  for (let r = 0; r < 4; r++) {
    const row = o.trees.filter(t => t.row === r), id = ['apple', 'pear', 'cherry', 'walnut'][r];
    assert.ok(row.length >= 4 && row.every(t => t.id === id), `row ${r}`);
    const L = row.map(local).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < L.length; i++) assert.ok(Math.abs(L[i][0] - L[i - 1][0] - ORCHARD_SPECIES[id]) < 0.8, `row ${r} gap`);
    assert.ok(Math.max(...L.map(p => p[1])) - Math.min(...L.map(p => p[1])) < 0.8, `row ${r} straight`);
  }
  assert.ok(Math.abs(local(o.trees.find(t => t.row === 1))[0] - local(o.trees.find(t => t.row === 0))[0]) > 2, 'staggered');
  assert.ok(o.trees.filter(t => t.hedge).length > 20 && o.trees.filter(t => t.hedge).every(t => t.id === 'berry_bush'));
  assert.equal(o.colliders.length, o.trees.length);
  for (const k of o.colliders) assert.ok(k.r > 0.1 && k.r < 1.0);
  // fruit trees are the kit's small marked trees: 7-10 m, never a forest giant
  for (const t of o.trees.filter(t => t.id === 'apple')) assert.ok(t.h > 7 && t.h < 10.5);
});

// Big 2×2×2 blocks (round 2): one block, eight cells — every spatial question sees all eight cells, every
// "each block" loop sees one block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, put, remove, get, has, fits, connectedFrom, bounds, gridToSave, gridFromSave, key } from '../js/sim/grid.js';
import { computeStats } from '../js/sim/stats.js';
import { cornerPlan } from '../js/sim/corners.js';
import { rayGrid } from '../js/sim/hit.js';
import { createBody } from '../js/sim/body.js';
import { createWorld, addBody, hitBlock, explode } from '../js/sim/world.js';
import { generateShip } from '../js/sim/shipgen.js';
import { makeItem } from '../js/sim/items.js';

test('a big block fills eight cells but is one block', () => {
  const g = createGrid(); const b = put(g, { x: 0, y: 0, z: 0, t: 'hull2' });
  assert.equal(g.cells.size, 1); assert.equal(g.occ.size, 8);
  for (const [x, y, z] of [[0, 0, 0], [1, 1, 1], [1, 0, 1], [0, 1, 0]]) assert.equal(get(g, x, y, z), b);
  assert.ok(!has(g, 2, 0, 0)); assert.ok(!fits(g, 1, 1, 1, 'hull')); assert.ok(fits(g, 2, 0, 0, 'hull2'));
  assert.deepEqual(bounds(g), { x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 });
  remove(g, 1, 1, 1); assert.equal(g.cells.size, 0); assert.equal(g.occ.size, 0);
});

test('stats count it once toward the block limit, with its full mass and health', () => {
  const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'hull2' }); put(g, { x: 2, y: 0, z: 0, t: 'bridge', item: makeItem('bridge') });
  const s = computeStats(g);
  assert.equal(s.blocks, 2); assert.ok(s.maxHp > 300); assert.ok(Math.abs(s.com.x - (0.5 * 7.6 + 2 * 3) / 10.6) < 0.01, 'centre of mass uses the big block centre');
});

test('blocks touching any cell of a big block are joined to it', () => {
  const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'hull2' }); put(g, { x: 1, y: 2, z: 1, t: 'bridge', item: makeItem('bridge') }); put(g, { x: -1, y: 1, z: 1, t: 'hull' });
  assert.equal(connectedFrom(g, 1, 2, 1).size, 3);
});

test('rays hit any cell of it; corners form against its far cells', () => {
  const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'hull2' });
  const h = rayGrid(g, { x: 1.5, y: 10, z: 1.5 }, { x: 0, y: -1, z: 0 }, 50); assert.equal(h.y, 1); assert.equal(h.blk.t, 'hull2');
  for (let x = 0; x < 6; x++) put(g, { x, y: -1, z: 0, t: 'hull' });
  const plan = cornerPlan(g);
  assert.ok(plan.some(p => p.x === 2 && p.y === 0 && p.z === 0), 'a corner beside the big block at its second cell');
  for (const p of plan) assert.ok(!has(g, p.x, p.y, p.z));
});

test('save round trip keeps big blocks', () => {
  const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'armor2', p: 4 });
  const g2 = gridFromSave(gridToSave(g)); assert.equal(g2.occ.size, 8); assert.equal(get(g2, 1, 1, 1).p, 4);
});

test('a blast hits a big block once, and destroying it frees all eight cells', () => {
  const w = createWorld(2);
  const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'hull2' }); put(g, { x: 2, y: 0, z: 0, t: 'hull' });
  const b = addBody(w, createBody(g, { kind: 'wreck' }));
  const big = get(g, 0, 0, 0); const hp0 = big.hp;
  explode(w, b.pos, 3, 100, 'player', -1);
  assert.ok(big.hp > hp0 - 200 - 1e-6, 'shared blast damage, not ×8');
  hitBlock(w, b, big, 1e6, 'kinetic', null, b.pos);
  assert.ok(!has(b.grid, 0, 0, 0) && !has(b.grid, 1, 1, 1));
});

test('capital ships are plated with big blocks', () => {
  const g = generateShip(3, { danger: 5, boss: true }).grid;
  assert.ok([...g.cells.values()].some(b => b.t === 'armor2'));
  for (const b of g.cells.values()) for (const k of [key(b.x, b.y, b.z)]) assert.equal(g.occ.get(k), b);
});

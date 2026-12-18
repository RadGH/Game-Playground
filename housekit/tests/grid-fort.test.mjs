// House Kit — walls, gates, towers and roads laid on a grid (js/castle.js describeGridFort, gridGateLeaf; js/layout.js
// describeGridRoads; 2026-12-17 for Crownmarch). Runs join the grid's cells (one per straight chain, free ends to the
// cell's edge, posts at corners), a gate is one cell with posts at its edges and leaves that swing a right angle, a
// tower stands in its cell, and grid roads pave every road cell exactly once (no overlapping pieces: no flicker).
//   node --test housekit/tests/grid-fort.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeGridFort, gridGateLeaf, CASTLE } from '../js/castle.js';
import { describeGridRoads } from '../js/layout.js';

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const F = spec => describeGridFort({ cell: 4, origin: [0, 0], ...spec }, CASTLE, S);
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

test('a straight wall is one run, its free ends at the cells\' outer edges', () => {
  const r = F({ walls: [[0, 0], [1, 0], [2, 0], [3, 0]] });
  assert.equal(r.runs.length, 1);
  assert.deepEqual(r.runs[0].a, [0, 2]); assert.deepEqual(r.runs[0].b, [16, 2]);
  assert.equal(r.posts.length, 0);
  assert.ok(r.parts.length > 20 && r.boxes.length > 0);
});

test('a corner: two runs meeting at the corner cell, a post over the joint', () => {
  const r = F({ walls: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] });
  assert.equal(r.runs.length, 2);
  assert.deepEqual(r.posts, [[10, 2]]);
  for (const run of r.runs) assert.ok([run.a, run.b].some(p => near(p[0], 10) && near(p[1], 2)), 'both runs end at the corner cell\'s middle');
});

test('a diagonal wall is one run along the diagonal (sealed: the grid lets nobody through its corners)', () => {
  const r = F({ walls: [[0, 0], [1, 1], [2, 2]] });
  assert.equal(r.runs.length, 1);
  const { a, b } = r.runs[0];
  assert.ok(near(b[0] - a[0], b[1] - a[1]), 'at 45°');
  assert.ok(near(a[0], 0) && near(b[0], 12), 'from corner to corner');
});

test('a gate in a wall: the runs stop at its posts; two leaves hinged there swing a right angle', () => {
  const r = F({ walls: [[0, 0], [1, 0], [3, 0], [4, 0]], gates: [{ i: 2, j: 0, axis: 'z' }] });
  assert.equal(r.runs.length, 2);
  const ends = r.runs.flatMap(run => [run.a[0], run.b[0]]).sort((p, q) => p - q);
  assert.deepEqual(ends, [0, 8, 12, 20], 'the runs reach the gate cell\'s edges (x 8 and 12) and the free ends');
  const g = r.gates[0];
  assert.deepEqual(g.at, [10, 2]); assert.equal(g.axis, 'z'); assert.equal(g.leaves.length, 2);
  for (const L of g.leaves) {
    assert.ok(Math.abs(L.hinge[0] - 10) > 1.2 && Math.abs(L.hinge[0] - 10) < 2, 'hinged at a post');
    assert.ok(near(Math.abs(L.open - L.closed), Math.PI / 2), 'opens a right angle');
    assert.ok(L.w > 1.2 && L.w < 2 && L.h > 3, `leaf ${L.w} × ${L.h} m`);
  }
  // closed: the two leaves reach toward each other and meet in the middle
  const tips = g.leaves.map(L => L.hinge[0] + Math.cos(L.closed) * L.w);
  assert.ok(Math.abs(tips[0] - tips[1]) < 0.2, `the closed leaves meet (${tips.map(t => t.toFixed(2))})`);
  // the way through runs north–south: no collider in the gateway
  for (const b of r.boxes) if (b.kind === 'gate') assert.ok(Math.abs(b.at[0] - 10) > 1.4, 'only the posts are solid');
  // a gate across a north–south wall turns with it
  const r2 = F({ walls: [[0, 0], [0, 1], [0, 3]], gates: [{ i: 0, j: 2, axis: 'x' }] });
  for (const L of r2.gates[0].leaves) assert.ok(near(L.hinge[0], 2), 'posts on the wall\'s line (x = 2)');
  assert.ok(gridGateLeaf('palisade', 1.6, 3.6).length >= 4 && gridGateLeaf('town', 1.6, 3.6).length >= 4);
});

test('a watch tower stands in its cell; both styles draw; same input → the same parts', () => {
  const r = F({ walls: [[0, 0], [2, 0]], towers: [[1, 0]] });
  assert.equal(r.towers.length, 1);
  assert.deepEqual(r.towers[0].at, [6, 2]);
  assert.ok(r.towers[0].r <= 2.1, 'fits the 4 m cell');
  const stone = F({ style: 'town', walls: [[0, 0], [1, 0], [2, 0], [2, 1]], gates: [{ i: 3, j: 0, axis: 'z' }], towers: [[0, 1]] });
  assert.ok(stone.parts.length > 10 && stone.posts.length === 2, 'a post at each corner (the wall turning up to its tower, and at the bend)');
  assert.deepEqual(JSON.stringify(F({ walls: [[0, 0], [1, 0]] }).parts), JSON.stringify(F({ walls: [[0, 0], [1, 0]] }).parts));
});

test('grid roads: every road cell paved exactly once, joined runs as one piece, the top above the ground', () => {
  const cells = [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [1, 2], [1, -1], [6, 6]];
  const g = (x, z) => 0.2 * x + 0.1 * z;
  const parts = describeGridRoads({ cells, cell: 4, origin: [0, 0] }, g);
  // which cells each strip covers (it starts at a cell's edge and runs n cells along x or z)
  const cover = new Map();
  for (const p of parts) {
    const len = Math.max(...p.pts.map(q => q[0])), n = Math.round(len / 4), alongX = Math.abs(p.r[1]) < 0.1;
    for (let k = 0; k < n; k++) {
      const key = alongX ? `${Math.round((p.p[0] + 4 * k) / 4 - 0)},${Math.floor(p.p[2] / 4)}` : `${Math.floor(p.p[0] / 4)},${Math.round((p.p[2] + 4 * k) / 4)}`;
      cover.set(key, (cover.get(key) || 0) + 1);
    }
    // never buried: the top is above the ground across the strip at each sample
    const top = p.pts.slice(0, p.pts.length / 2);
    for (const [u, y] of top) { const x = alongX ? p.p[0] + u : p.p[0], z = alongX ? p.p[2] : p.p[2] + u; for (const off of [-1.9, 0, 1.9]) assert.ok(y >= g(alongX ? x : x + off, alongX ? z + off : z) - 1e-6, 'the road top is never under the ground'); }
  }
  for (const [i, j] of cells) assert.equal(cover.get(`${i},${j}`), 1, `cell ${i},${j} paved once`);
  assert.equal(cover.size, cells.length, 'nothing paved that is not a road');
  assert.equal(parts.length, 4, 'the row along x is one strip; the column above and below, and the lone cell, are their own');
});

test('tiers in one grid (Crownmarch R5): each style laid on its own, a pier of the stronger where two meet', async () => {
  const { describeGridFortMixed } = await import('../js/castle.js');
  const M = spec => describeGridFortMixed({ cell: 4, origin: [0, 0], ...spec }, CASTLE, S);
  // one style: exactly describeGridFort
  const one = { walls: [[0, 0], [1, 0], [2, 0], [3, 0]] };
  assert.deepEqual(M(one).runs, F(one).runs);
  // palisade 0-2, town 3-5, castle 6-8, a town gate at 4
  const r = M({ walls: [[0, 0], [1, 0], [2, 0], [3, 0, 'town'], [5, 0, 'town'], [6, 0, 'castle'], [7, 0, 'castle'], [8, 0, 'castle']], gates: [{ i: 4, j: 0, axis: 'z', style: 'town' }] });
  assert.ok(r.runs.some(x => near(x.a[0], 0) && near(x.b[0], 12)), 'the palisade run ends at the edge it shares with the stone wall');
  assert.ok(r.runs.some(x => near(x.a[0], 24) && near(x.b[0], 36)), 'the castle run starts at its shared edge');
  // piers on the two shared edges (x = 12 and x = 24)
  assert.ok(r.posts.some(p => near(p[0], 12)) && r.posts.some(p => near(p[0], 24)));
  assert.equal(r.gates.length, 1); assert.equal(r.gates[0].style, 'town');
  // a lone cell of another style in a north–south wall lies along it
  const v = M({ walls: [[0, 0], [0, 1, 'castle'], [0, 2]] });
  assert.ok(v.runs.some(x => near(x.a[0], 2) && near(x.b[0], 2) && Math.abs(x.b[1] - x.a[1]) > 3), 'the castle cell runs north–south');
});

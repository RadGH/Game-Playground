// The 4 m grid and flow-field pathing (js/sim/grid.js, js/sim/flow.js): walkable / blocked cells, gates that open and
// shut, corner cutting, straight-line sight, and that a toggled wall or gate reroutes a field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, BLOCK, KIND } from '../js/sim/grid.js';
import { createFlows, UNREACHED } from '../js/sim/flow.js';

const small = (nx = 20, nz = 20) => createGrid({ nx, nz, cell: 4, minX: 0, minZ: 0 });

test('cells and coordinates line up on the 4 m grid', () => {
  const g = small();
  assert.equal(g.cellAt(0.1, 0.1), 0);
  assert.equal(g.cellAt(4.1, 0.1), 1);
  assert.equal(g.cellAt(0.1, 4.1), 20);
  assert.equal(g.cellAt(-0.1, 2), -1);
  assert.equal(g.cellAt(80.1, 2), -1);
  assert.deepEqual(g.centre(21), [6, 6]);
  assert.deepEqual(g.ij(45), [5, 2]);
});

test('a blocker makes a cell unwalkable and clearing it gives it back; the version moves', () => {
  const g = small(); const c = g.idx(3, 3); const v0 = g.version;
  assert.ok(g.walkable(c));
  g.setBlock(c, BLOCK.BUILD, true);
  assert.ok(!g.walkable(c)); assert.ok(g.version > v0);
  g.setBlock(c, BLOCK.TREE, true); g.setBlock(c, BLOCK.BUILD, false);
  assert.ok(!g.walkable(c), 'still blocked by the tree');
  g.setBlock(c, BLOCK.TREE, false);
  assert.ok(g.walkable(c));
});

test('a gate blocks while shut and lets units through while open', () => {
  const g = small(); const c = g.idx(5, 5);
  g.addGate(c, false);
  assert.ok(!g.walkable(c)); assert.ok(g.isGate(c)); assert.equal(g.gateOpen(c), false);
  g.setGate(c, true);
  assert.ok(g.walkable(c)); assert.equal(g.gateOpen(c), true);
  g.removeGate(c);
  assert.ok(g.walkable(c)); assert.ok(!g.isGate(c));
});

test('blockedAt: a body touching a blocked neighbour counts, its middle alone does not', () => {
  const g = small(); g.setBlock(g.idx(2, 1), BLOCK.TERRAIN, true);    // x 8..12, z 4..8
  assert.ok(g.blockedAt(9, 5, 0));
  assert.ok(!g.blockedAt(6, 6, 0.42));
  assert.ok(g.blockedAt(7.8, 6, 0.42), 'leans into the blocked cell');
});

test('sight: a straight walk is refused through a blocked cell and past one by its width', () => {
  const g = small();
  g.setBlock(g.idx(5, 5), BLOCK.TERRAIN, true);             // x 20..24, z 20..24
  assert.ok(!g.sight(10, 22, 34, 22, 0.4));
  assert.ok(g.sight(10, 18, 34, 18, 0.4));
  assert.ok(!g.sight(10, 19.8, 34, 19.8, 0.4), 'the body\'s side would scrape the block');
});

test('flow field: distances grow away from the goal, diagonals cost more, corners are not cut', () => {
  const g = small(); const F = createFlows(g);
  const goal = g.idx(10, 10), f = F.field([goal]);
  assert.equal(f.dist[goal], 0);
  assert.equal(f.dist[g.idx(11, 10)], 10);
  assert.equal(f.dist[g.idx(11, 11)], 14);
  // two blocks touching at a corner: the diagonal between them is not a way through
  g.setBlock(g.idx(12, 11), BLOCK.TERRAIN, true); g.setBlock(g.idx(11, 12), BLOCK.TERRAIN, true);
  const f2 = F.field([goal]);
  assert.ok(f2.dist[g.idx(12, 12)] > 14 * 2, 'went round, not through the corner');
});

test('a wall line reroutes units round its end; a gate in it: the players walk through, enemies only when it is open', () => {
  const g = small(30, 30); const F = createFlows(g);
  for (let j = 0; j < 26; j++) g.setBlock(g.idx(15, j), BLOCK.BUILD, true);       // a wall down x = 15, open at the bottom
  const goal = g.idx(25, 5), from = g.idx(5, 5);
  const around = F.pathLength(F.field([goal]), from);
  assert.ok(around > 150, `went round the wall's end (${around} m)`);
  // a gate in the wall, shut: enemies go round; the players' own gate opens as they come, so their way is through it (R2)
  const gc = g.idx(15, 5); g.setBlock(gc, BLOCK.BUILD, false); g.addGate(gc, false);
  assert.ok(F.pathLength(F.fresh(F.field([goal], 'g', 'enemy')), from) > 150, 'enemies: round');
  assert.ok(F.pathLength(F.fresh(F.field([goal], 'g')), from) < 90, 'players: through their shut gate');
  // opened: enemies straight through too, ~80 m
  g.setGate(gc, true);
  const through = F.pathLength(F.fresh(F.field([goal], 'g', 'enemy')), from);
  assert.ok(through < 90, `through the open gate (${through} m)`);
  // shut again: the enemy field made while it was open is rebuilt, and their way goes round again
  g.setGate(gc, false);
  assert.ok(F.pathLength(F.fresh(F.field([goal], 'g', 'enemy')), from) > 150);
  // locked: shut to everyone, the players too
  g.setGatePass(gc, 0);
  assert.ok(F.pathLength(F.fresh(F.field([goal], 'g')), from) > 150, 'locked: the players go round');
});

test('a sealed pocket is unreachable and the waypoint walks no further', () => {
  const g = small(); const F = createFlows(g);
  for (let i = 0; i < 20; i++) g.setBlock(g.idx(i, 10), BLOCK.TERRAIN, true);
  const f = F.field([g.idx(5, 15)]);
  assert.equal(f.dist[g.idx(5, 5)], UNREACHED);
  assert.equal(F.next(f, g.idx(5, 5)), -1);
});

test('waypoint: the farthest field cell in a straight line (no zig-zag on open ground)', () => {
  const g = small(40, 40); const F = createFlows(g);
  const f = F.field([g.idx(38, 20)]);
  const w = F.waypoint(f, 6, 82, 0.4, 10);
  assert.ok(w && w.x - 6 >= 30, `looked ahead ${w && w.x - 6} m`);
});

test('kinds carry walking costs: wading costs more than open ground', () => {
  const g = small(); const F = createFlows(g);
  for (let j = 0; j < 20; j++) g.kind[g.idx(8, j)] = KIND.SHALLOW;
  const f = F.field([g.idx(15, 10)]);
  assert.ok(f.dist[g.idx(2, 10)] > 13 * 10, 'crossing the ford row costs extra');
});

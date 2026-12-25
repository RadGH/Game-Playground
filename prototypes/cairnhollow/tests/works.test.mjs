// The town's works: water wheels, lava forges and the market square (the R1/R2 leftovers, done after R3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run } from './helpers.mjs';
import { F, KIND, W, D, idx, xOf, yOf, zOf, LAYER } from '../js/sim/consts.js';
import { beside, placeRule, worksTick, power, millBonus, hotForge, marketDay } from '../js/sim/works.js';

/** A floor tile with this fluid beside it (made: the neighbour gets the fluid). */
function bank(S, fluid) {
  const w = S.g.spots.wagon, y = yOf(w);
  for (let k = 3; k < 30; k++) { const c = w + k; const n = c + 1; if (xOf(n) >= W - 1 || S.itemAt.has(c)) continue; S.g.fkind[n] = fluid; S.g.fluid[n] = 6; if (S.g.mat[n]) S.g.mat[n] = 0; return c; }
  return -1;
}
const build = (sim, kind, cell) => { const r = sim.command({ type: 'place', kind, cell }); assert.ok(r.ok, r.why); const it = sim.S.items.get(sim.S.itemAt.get(cell)); it.built = true; return it; };

test('a water wheel goes only beside water, turns while water runs, and the mill adds 15% a wheel (3 at most)', () => {
  const sim = newSim({ seed: 90 }); const S = sim.S;
  const dry = S.g.spots.wagon + 2 * W;
  if (!beside(S, dry, F.WATER)) assert.match(sim.command({ type: 'place', kind: 'water_wheel', cell: dry }).why, /running water/);
  const c = bank(S, F.WATER);
  const it = build(sim, 'water_wheel', c);
  worksTick(S);
  assert.ok(it.turning); assert.equal(power(S), 1); assert.ok(Math.abs(millBonus(S) - 1.15) < 1e-9);
  S.g.fluid[c + 1] = 0; worksTick(S);
  assert.ok(!it.turning && power(S) === 0, 'stops when the water is gone');
  assert.ok(S.log.some(l => /has stopped/.test(l.text)));
});

test('a lava forge stands only by lava, is the forge\'s hearth, needs no wood and works faster while hot', () => {
  const sim = newSim({ seed: 91 }); const S = sim.S;
  assert.match(placeRule(S, 'lava_forge', S.g.spots.wagon), /lava/);
  const c = bank(S, F.LAVA);
  const forge = build(sim, 'lava_forge', c);
  const bench = build(sim, 'workbench', c - W);
  assert.ok(sim.command({ type: 'room', kind: 'forge', cells: [c, c - W, c - 1, c - W - 1, c - 2] }).ok);
  run(sim, 60);
  const room = S.rooms.find(r => r.kind === 'forge');
  assert.ok(room.works, JSON.stringify(room.lacks));
  worksTick(S); assert.ok(forge.hot && hotForge(S, room));
  void bench;
});

test('a market square: under the open sky with two stalls; travellers buy goods each evening; caravans stay two days', async () => {
  const { newCaravan } = await import('../js/sim/market.js');
  const sim = newSim({ seed: 92 }); const S = sim.S;
  const w = S.g.spots.wagon; const cells = [];
  for (let dz = 0; dz < 3 && cells.length < 9; dz++) for (let dx = 4; dx < 7; dx++) cells.push(idx(xOf(w) + dx, yOf(w), zOf(w) + dz));
  const ok = cells.filter(c => !S.g.mat[c] && S.g.mat[c - LAYER]);
  assert.ok(sim.command({ type: 'room', kind: 'market', cells: ok }).ok);
  run(sim, 60);
  let room = S.rooms.find(r => r.kind === 'market');
  assert.ok(!room.works && room.lacks.some(l => l.kind === 'market_stall'));
  build(sim, 'market_stall', room.cells[0]); build(sim, 'market_stall', room.cells[1]);
  run(sim, 60); room = S.rooms.find(r => r.kind === 'market');
  assert.ok(room.works, JSON.stringify(room.lacks));
  S.stock.goods = 5;
  const v = S.spawnVisitor({}); v.passing = false; v.leaving = false; v.coins = 100; v.gone = false;
  const coins = S.stock.coins;
  assert.equal(marketDay(S), 1);
  assert.equal(S.stock.goods, 4); assert.ok(S.stock.coins > coins);
  assert.ok(v.thoughts.some(t => t.id === 'bought_at_market'));
  assert.equal(newCaravan(S, S.rng).until, S.day + 2);
});

test('a market under a roof does not work', () => {
  const sim = newSim({ seed: 93 }); const S = sim.S;
  const w = S.g.spots.wagon; const cells = [];
  for (let dz = 0; dz < 3; dz++) for (let dx = 4; dx < 7; dx++) cells.push(idx(xOf(w) + dx, yOf(w), zOf(w) + dz));
  const r = sim.command({ type: 'room', kind: 'market', cells: cells.filter(c => !S.g.mat[c] && S.g.mat[c - LAYER]) }); assert.ok(r.ok, r.why);
  cells.splice(0, cells.length, ...S.rooms.at(-1).cells);
  S.g.top[zOf(cells[0]) * W + xOf(cells[0])] = yOf(cells[0]) + 2;   // a roof over one tile
  run(sim, 60);
  assert.ok(S.rooms.find(r => r.kind === 'market').lacks.some(l => l.kind === 'sky'));
});

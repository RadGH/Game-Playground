// Fluids and fire: water falls and spreads, settles level, lava + water make stone, fire spreads a little and burns out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankGrid, generateWorld } from '../js/sim/world.js';
import { stepFluid, stepFire, keepSources, fluidTotal } from '../js/sim/fluid.js';
import { W, D, F, M, FL, FMAX, idx } from '../js/sim/consts.js';
import { makeRng } from '../js/sim/rng.js';

// a stone box (solid everywhere) with a room carved out
function box(cells) { const g = blankGrid(); g.mat.fill(M.STONE); for (const [x, y, z] of cells) g.mat[idx(x, y, z)] = M.AIR; return g; }
const run = (g, kind, n, seed = 1, T = { evaporate: 0 }) => { const r = makeRng(seed), ev = []; for (let k = 0; k < n; k++) stepFluid(g, kind, r, ev, T); return ev; };

test('water falls into the space below and fills it', () => {
  const cells = []; for (let x = 2; x <= 4; x++) for (let z = 2; z <= 4; z++) cells.push([x, 1, z]);
  cells.push([3, 2, 3]);
  const g = box(cells);
  g.fluid[idx(3, 2, 3)] = 6; g.fkind[idx(3, 2, 3)] = F.WATER;
  run(g, F.WATER, 60);
  assert.equal(g.fluid[idx(3, 2, 3)], 0, 'nothing left up top');
  assert.equal(fluidTotal(g, F.WATER), 6, 'no water made or lost in a closed box');
  // it settles level: no cell differs from another by more than one
  const lv = cells.filter(c => c[1] === 1).map(([x, y, z]) => g.fluid[idx(x, y, z)]);
  assert.ok(Math.max(...lv) - Math.min(...lv) <= 1, `level: ${lv}`);
});

test('water runs downhill along a tunnel and floods a dug room', () => {
  const cells = [];
  for (let x = 1; x <= 10; x++) cells.push([x, 3, 5]);            // a tunnel on level 3
  for (let z = 4; z <= 6; z++) for (let x = 11; x <= 13; x++) { cells.push([x, 3, z]); cells.push([x, 2, z]); }   // a two-deep room at its end
  const g = box(cells);
  for (let k = 0; k < 3; k++) { g.fluid[idx(1 + k, 3, 5)] = FMAX; g.fkind[idx(1 + k, 3, 5)] = F.WATER; }
  run(g, F.WATER, 400);
  let room = 0; for (let z = 4; z <= 6; z++) for (let x = 11; x <= 13; x++) room += g.fluid[idx(x, 2, z)];
  assert.ok(room >= 10, `the low room collects the water (${room})`);
});

test('lava meeting water turns to obsidian and the water boils off', () => {
  const g = box([[2, 1, 2], [3, 1, 2]]);
  g.fluid[idx(2, 1, 2)] = 5; g.fkind[idx(2, 1, 2)] = F.LAVA;
  g.fluid[idx(3, 1, 2)] = 4; g.fkind[idx(3, 1, 2)] = F.WATER;
  const ev = run(g, F.LAVA, 1);
  assert.equal(g.mat[idx(2, 1, 2)], M.OBSIDIAN);
  assert.equal(g.fluid[idx(3, 1, 2)], 0, 'the water is gone as steam');
  assert.ok(ev.some(e => e.t === 'steam') && ev.some(e => e.t === 'obsidian'));
});

test('water poured on lava from above seals it', () => {
  const g = box([[2, 1, 2], [2, 2, 2]]);
  g.fluid[idx(2, 1, 2)] = 7; g.fkind[idx(2, 1, 2)] = F.LAVA;
  g.fluid[idx(2, 2, 2)] = 7; g.fkind[idx(2, 2, 2)] = F.WATER;
  run(g, F.WATER, 1);
  assert.equal(g.mat[idx(2, 1, 2)], M.OBSIDIAN);
});

test('fire spreads only a little and burns out', () => {
  const g = blankGrid();
  // a field of grass on a stone floor
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { g.mat[idx(x, 0, z)] = M.STONE; g.flags[idx(x, 1, z)] |= FL.GRASS; }
  const burns = i => !!(g.flags[i] & FL.GRASS), burnOut = () => {};
  g.fire[idx(20, 1, 20)] = 8;
  const r = makeRng(3), ev = [];
  for (let k = 0; k < 400; k++) stepFire(g, r, ev, { burns, burnOut });
  let burnt = 0, burning = 0; for (let i = 0; i < g.fire.length; i++) { if (g.flags[i] & FL.ASH) burnt++; if (g.fire[i]) burning++; }
  assert.equal(burning, 0, 'every fire is out');
  assert.ok(burnt >= 1 && burnt < 60, `a small patch burnt (${burnt} of 1600)`);
});

test('water puts a fire out', () => {
  const g = blankGrid();
  g.mat[idx(1, 0, 1)] = M.STONE; g.fire[idx(1, 1, 1)] = 9; g.fluid[idx(1, 1, 1)] = 2; g.fkind[idx(1, 1, 1)] = F.WATER;
  const ev = []; stepFire(g, makeRng(1), ev, { burns: () => true, burnOut: () => {} });
  assert.equal(g.fire[idx(1, 1, 1)], 0);
});

test('lava sets grass beside it alight', () => {
  const g = blankGrid();
  for (let x = 0; x < 6; x++) g.mat[idx(x, 0, 1)] = M.STONE;
  g.fluid[idx(1, 1, 1)] = 7; g.fkind[idx(1, 1, 1)] = F.LAVA;
  g.flags[idx(2, 1, 1)] |= FL.GRASS;
  const ev = []; const r = makeRng(5);
  for (let k = 0; k < 200 && !g.fire[idx(2, 1, 1)]; k++) stepFire(g, r, ev, { burns: i => !!(g.flags[i] & FL.GRASS), burnOut: () => {} });
  assert.ok(ev.some(e => e.t === 'ignite'));
});

test('the generated river keeps flowing and stays in its bed', () => {
  const g = generateWorld(42), r = makeRng(9), ev = [];
  for (let k = 0; k < 150; k++) { keepSources(g, g.spots); stepFluid(g, F.WATER, r, ev); }
  // no water on the valley floor (y 5) away from the river
  let stray = 0; for (let i = 0; i < g.fluid.length; i++) if (g.fkind[i] === F.WATER && Math.floor(i / (W * D)) === 5) stray++;
  assert.ok(stray < 10, `water stays in the river bed (${stray} cells above it)`);
  assert.ok(fluidTotal(g, F.WATER) > 300);
});

test('a flood pushes the river over its banks', () => {
  const g = generateWorld(42), r = makeRng(9), ev = [];
  for (let k = 0; k < 300; k++) { keepSources(g, g.spots, 1); stepFluid(g, F.WATER, r, ev); }
  let over = 0; for (let i = 0; i < g.fluid.length; i++) if (g.fkind[i] === F.WATER && Math.floor(i / (W * D)) === 5) over++;
  assert.ok(over > 10, `water on the valley floor in a flood (${over})`);
});

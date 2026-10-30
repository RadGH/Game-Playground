// Heat and fire: spreading, firebreaks, wind, water.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ignite } from '../js/sim/world.js';
import { prepareData } from '../js/game/session.js';
import { flatSim, rawCopy, put, floor, steps, count, burningIn } from './helpers.mjs';

test('a burning tree heats its neighbour and lights it', () => {
  const sim = flatSim({ W: 32, H: 32, ground: 'dirt' });
  const w = sim.world, W = w.W;
  for (let x = 5; x < 20; x++) put(w, x, 10, 'tree');
  ignite(w, 10 * W + 5, true);
  const t0 = w.temp[10 * W + 6];
  let hotter = false, lit = -1;
  for (let k = 0; k < 900; k++) {
    sim.step();
    if (w.temp[10 * W + 6] > t0) hotter = true;
    if (w.flag[10 * W + 6] & 1) { lit = k; break; }
  }
  assert.ok(hotter, 'the neighbour warmed up');
  assert.ok(lit >= 0, 'the neighbour caught');
});

test('fire walks through a stand of trees (a band 3 deep)', () => {
  const sim = flatSim({ W: 48, H: 16, ground: 'dirt' });
  const w = sim.world, W = w.W;
  for (let y = 6; y <= 8; y++) for (let x = 4; x < 40; x++) put(w, x, y, 'tree');
  for (let y = 6; y <= 8; y++) ignite(w, y * W + 4, true);
  steps(sim, 2400);
  let far = 0;
  for (let y = 6; y <= 8; y++) for (let x = 4; x < 40; x++) if (w.mat[y * W + x] !== w.M.id.tree) far = Math.max(far, x);
  assert.ok(far >= 12, `fire reached x=${far}`);
});

/** Field of fuel on the left and right, a bare strip of `brk` ground between them; fire lit at the far left. */
function firebreak({ seed, brk = 'dirt', fuel = 'tallgrass', every = 1, killEmbers = false }) {
  const sim = flatSim({ W: 64, H: 32, ground: 'grass', seed });
  const w = sim.world;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    if (x >= 30 && x <= 32) { floor(w, x, y, brk); continue; }
    if ((x + y) % every === 0) put(w, x, y, fuel);
  }
  for (let y = 10; y < 20; y++) ignite(w, y * 64 + 4, true);
  let left = 0, right = 0;
  for (let k = 0; k < 1500; k++) {
    sim.step();
    if (killEmbers) sim.ps.n = 0;
    left = Math.max(left, burningIn(w, [0, 0, 29, 31]));
    right = Math.max(right, burningIn(w, [33, 0, 63, 31]));
  }
  return { left, right, w };
}

test('a strip of bare dirt or rock 3 cells wide stops a grass fire in calm air', () => {
  for (const brk of ['dirt', 'rock']) for (const seed of [1, 2, 3, 4]) {
    const r = firebreak({ seed, brk });
    assert.ok(r.left > 50, `${brk}/${seed}: the left side burned (${r.left})`);
    assert.equal(r.right, 0, `${brk}/${seed}: nothing burned past the break`);
  }
});

test('a forest fire\'s HEAT does not cross a 3-cell break (flying embers removed)', () => {
  // Embers from big fuel (trees) can jump a break — that is the design. Heat alone must not.
  for (const seed of [1, 5]) {
    const r = firebreak({ seed, fuel: 'tree', every: 2, killEmbers: true });
    assert.ok(r.left > 50, `seed ${seed}: forest burned`);
    assert.equal(r.right, 0, `seed ${seed}: heat crossed the break`);
  }
});

/** Light the middle of a field of tall grass; how far did it reach up- and downwind (in x)? */
function windSpread(seed, d) {
  const sim = flatSim({ W: 96, H: 32, ground: 'dirt', seed, wind: [1, 0, 2], d });
  const w = sim.world;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 96; x++) put(w, x, y, 'tallgrass');
  for (let y = 15; y < 18; y++) ignite(w, y * 96 + 48, true);
  steps(sim, 200);
  let minx = 96, maxx = -1;
  for (let i = 0; i < w.N; i++) {
    if (w.mat[i] === w.M.id.tallgrass && !(w.flag[i] & 1)) continue;
    const x = i % 96;
    minx = Math.min(minx, x); maxx = Math.max(maxx, x);
  }
  return { up: 48 - minx, down: maxx - 48 };
}

test('wind carries fire further downwind than upwind', () => {
  for (const seed of [1, 2, 3]) {
    const { up, down } = windSpread(seed);
    assert.ok(down > up + 4, `seed ${seed}: downwind ${down} vs upwind ${up}`);
  }
});

test('the wind bias is read from materials.json fire.wind (0 in a copy = no bias)', () => {
  const copy = rawCopy();
  copy.materials.fire.wind = 0;
  const d = prepareData(copy);
  let diff0 = 0, diffN = 0;
  for (const seed of [1, 2, 3]) {
    const a = windSpread(seed, d); diff0 += a.down - a.up;
    const b = windSpread(seed); diffN += b.down - b.up;
  }
  assert.ok(diffN > diff0 + 8, `default bias ${diffN} should beat no-bias ${diff0}`);
  assert.ok(Math.abs(diff0) <= 6, `no wind knob -> roughly even spread (${diff0})`);
});

test('a material with no ignite point does not burn (tall grass made fireproof in a copy)', () => {
  const copy = rawCopy();
  delete copy.materials.list.find(m => m.id === 'tallgrass').ignite;
  const sim = flatSim({ W: 48, H: 16, ground: 'dirt', d: prepareData(copy) });
  const w = sim.world;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 48; x++) put(w, x, y, 'tallgrass');
  ignite(w, 8 * 48 + 2, true);
  steps(sim, 300);
  assert.equal(burningIn(w, [0, 0, 47, 15]), 0);
  assert.equal(count(w, 'tallgrass'), 48 * 16);
});

test('water next to a fire puts it out (and the tree survives)', () => {
  const sim = flatSim({ W: 32, H: 32, ground: 'dirt' });
  const w = sim.world, W = w.W;
  put(w, 10, 10, 'tree'); put(w, 11, 10, 'water', 40);
  ignite(w, 10 * W + 10, true);
  assert.ok(w.flag[10 * W + 10] & 1);
  let out = -1;
  for (let k = 0; k < 120; k++) { sim.step(); if (!(w.flag[10 * W + 10] & 1)) { out = k; break; } }
  assert.ok(out >= 0, 'fire went out');
  assert.equal(w.mat[10 * W + 10], w.M.id.tree, 'the tree is still a tree');
});

test('a burnt tree becomes what its row says (charwood, on ash floor)', () => {
  const sim = flatSim({ W: 16, H: 16, ground: 'dirt' });
  const w = sim.world;
  put(w, 8, 8, 'tree');
  ignite(w, 8 * 16 + 8, true);
  steps(sim, 600);
  assert.equal(w.M.list[w.mat[8 * 16 + 8]].id, 'charwood');
  assert.equal(w.M.list[w.ground[8 * 16 + 8]].id, 'ashfloor');
});

test('burning pitch does not multiply as it flows (report: one patch burned the whole map)', () => {
  const sim = flatSim({ W: 96, H: 96, ground: 'dirt' });
  const w = sim.world;
  for (let y = 40; y < 48; y++) for (let x = 40; x < 48; x++) put(w, x, y, 'oil', 24);
  ignite(w, 44 * w.W + 44, true);
  let most = 0;
  for (let k = 0; k < 30; k++) { steps(sim, 10); most = Math.max(most, count(w, 'oil')); }
  assert.ok(most < 400, `pitch reached ${most} cells from 64`);
});

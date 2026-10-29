// Liquids: conservation, flowing downhill, pooling, lava + water, walls holding lava back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raise } from '../js/sim/world.js';
import { GAS } from '../js/sim/gas.js';
import { prepareData } from '../js/game/session.js';
import { flatSim, rawCopy, put, steps, count, liquidTotal } from './helpers.mjs';

test('water is conserved in a closed flat basin (walled ring) as a mound levels out', () => {
  const sim = flatSim({ W: 48, H: 48, ground: 'rock' });
  const w = sim.world;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const d = Math.hypot(x - 24, y - 24);
    if (d >= 14 && d < 16.5) put(w, x, y, 'wall_stone');
    else if (d < 14) put(w, x, y, 'water', 16);
  }
  for (let y = 22; y < 27; y++) for (let x = 22; x < 27; x++) w.life[y * 48 + x] = 120;
  const t0 = liquidTotal(w, 'water');
  steps(sim, 900);
  assert.equal(liquidTotal(w, 'water'), t0, 'not a drop gained or lost');
  // and it spread: the mound sank (a surface may keep a slope of 1 unit a cell, so not dead flat)
  let hi = 0;
  for (let i = 0; i < w.N; i++) if (w.mat[i] === w.M.id.water) hi = Math.max(hi, w.life[i]);
  assert.ok(hi < 50, `the 120-deep mound spread out (highest now ${hi})`);
  assert.equal(count(w, 'water', [0, 0, 47, 47]) > 0, true);
  // nothing leaked past the wall
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (Math.hypot(x - 24, y - 24) >= 16.5) assert.notEqual(w.mat[y * 48 + x], w.M.id.water);
});

test('the map edge is not a drain: a flooded map keeps its water', () => {
  const sim = flatSim({ W: 40, H: 40, ground: 'rock' });
  const w = sim.world;
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) put(w, x, y, 'water', 12);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) w.life[y * 40 + x] = 200;   // a mound in the corner
  const t0 = liquidTotal(w, 'water');
  steps(sim, 900);
  assert.equal(liquidTotal(w, 'water'), t0);
  assert.ok(w.life[0] < 200, 'the corner mound spread out');
});

test('a thin film on dry ground soaks in (water is only lost to soaking, never invented)', () => {
  const sim = flatSim({ W: 40, H: 40, ground: 'rock' });
  const w = sim.world;
  put(w, 20, 20, 'water', 200);
  let prev = liquidTotal(w, 'water');
  for (let k = 0; k < 900; k++) {
    sim.step();
    const t = liquidTotal(w, 'water');
    assert.ok(t <= prev, `tick ${k}: water went up ${prev} -> ${t}`);
    prev = t;
  }
  assert.ok(count(w, 'water') > 20, 'it spread over the floor');
  assert.ok(prev > 150, `most of it is still there (${prev})`);
});

test('water runs downhill and pools in a hollow', () => {
  const sim = flatSim({ W: 64, H: 24, ground: 'rock' });
  const w = sim.world;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 64; x++) w.height[y * 64 + x] = 100 - x;   // falls to the east
  raise(w, 50, 12, 6, -20);   // a hollow down the slope
  for (let y = 8; y < 16; y++) for (let x = 4; x < 8; x++) put(w, x, y, 'water', 30);
  steps(sim, 1200);
  let inHollow = 0, uphill = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 64; x++) {
    const i = y * 64 + x;
    if (w.mat[i] !== w.M.id.water) continue;
    if (Math.hypot(x - 50, y - 12) < 6) inHollow += w.life[i];
    if (x < 10) uphill += w.life[i];
  }
  const total = liquidTotal(w, 'water');
  assert.ok(inHollow > total * 0.5, `most water is in the hollow (${inHollow} of ${total})`);
  assert.ok(uphill < total * 0.1, `little stayed up the slope (${uphill})`);
});

test('how fast a liquid spreads is read from materials.json (water flow 0 in a copy = it never moves)', () => {
  const copy = rawCopy();
  copy.materials.list.find(m => m.id === 'water').flow = 0;
  const sim = flatSim({ W: 24, H: 24, ground: 'rock', d: prepareData(copy) });
  const w = sim.world;
  put(w, 12, 12, 'water', 150);
  steps(sim, 300);
  assert.equal(count(w, 'water'), 1);
  assert.equal(w.life[12 * 24 + 12], 150);
});

test('lava meeting water makes obsidian and steam (and the discovery fires)', () => {
  const sim = flatSim({ W: 32, H: 32, ground: 'rock' });
  const w = sim.world;
  const found = [];
  sim.on('discover', e => found.push(e.id));
  for (let y = 10; y < 20; y++) { for (let x = 8; x < 14; x++) put(w, x, y, 'lava', 30); for (let x = 14; x < 20; x++) put(w, x, y, 'water', 30); }
  steps(sim, 60);
  assert.ok(count(w, 'obsidian') > 0, 'obsidian formed');
  let steam = 0;
  for (let j = 0; j < w.gasKind.length; j++) if (w.gasKind[j] === GAS.steam && w.gasDens[j] > 0) steam++;
  assert.ok(steam > 0, 'steam rose');
  assert.ok(found.includes('obsidian'));
});

test('a stone ridge (boulder line) holds a lava flood back', () => {
  const sim = flatSim({ W: 48, H: 32, ground: 'rock' });
  const w = sim.world;
  for (let y = 0; y < 32; y++) put(w, 20, y, 'boulder');
  for (let y = 4; y < 28; y++) for (let x = 4; x < 16; x++) put(w, x, y, 'lava', 60);
  steps(sim, 1800);
  assert.ok(count(w, 'lava', [0, 0, 19, 31]) > 100, 'the lava spread out on its own side');
  assert.equal(count(w, 'lava', [21, 0, 47, 31]), 0, 'none got past the ridge');
  assert.equal(count(w, 'boulder', [20, 0, 20, 31]), 32, 'the ridge stands');
});

test('lava runs over a slope and cools to crust where it thins out', () => {
  const sim = flatSim({ W: 64, H: 16, ground: 'rock' });
  const w = sim.world;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 64; x++) w.height[y * 64 + x] = 120 - x;
  for (let y = 6; y < 10; y++) for (let x = 2; x < 6; x++) put(w, x, y, 'lava', 40);
  steps(sim, 1800);
  let furthest = 0;
  for (let i = 0; i < w.N; i++) if (w.mat[i] === w.M.id.lava || w.mat[i] === w.M.id.crust || w.ground[i] === w.M.id.basalt) furthest = Math.max(furthest, i % 64);
  assert.ok(furthest > 10, `lava travelled downhill (to x=${furthest})`);
  assert.ok(count(w, 'crust') + count(w, 'obsidian') > 0 || [...w.ground].some(g => g === w.M.id.basalt), 'some of it cooled');
});

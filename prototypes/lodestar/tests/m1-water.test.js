// M1 frost, lightning and rain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, count, run, matOf, BURN, WET } from './m1-helpers.js';

test('frost freezes water to ice; heat melts it back at once; left alone it thaws by itself', () => {
  const w = blank('shallow', 128);
  w.paint(100, 100, 10, 'deep');
  w.frost(64, 64, 10);
  w.frost(100, 100, 6);
  assert.equal(matOf(w, w.g.get(64, 64)), 'ice');
  assert.equal(matOf(w, w.g.get(100, 100)), 'ice_deep');
  assert.ok(count(w, 54, 54, 74, 74, (c) => matOf(w, c) === 'ice') > 250);
  // heat: a blast at the middle melts what it touches
  w.blast(64, 64, 5, 1);
  assert.equal(matOf(w, w.g.get(64, 64)), 'shallow');
  assert.equal(matOf(w, w.g.get(64, 72)), 'ice', 'outside the blast it is still ice');
  // the sun does the rest
  run(w, 2000);
  assert.equal(count(w, 0, 0, 127, 127, (c) => ['ice', 'ice_deep'].includes(matOf(w, c))), 0);
  assert.equal(matOf(w, w.g.get(100, 100)), 'deep', 'thick ice thaws back to DEEP water');
});

test('fire next to ice melts it', () => {
  const w = blank('soil', 64);
  w.paint(32, 32, 0, 'shallow');
  w.frost(32, 32, 0);
  assert.equal(matOf(w, w.g.get(32, 32)), 'ice');
  w.paint(31, 32, 0, 'tree');
  w.ignite(31, 32);
  run(w, 60);
  assert.equal(matOf(w, w.g.get(32, 32)), 'shallow');
});

test('frost puts out fire, and the trees it put out stay out', () => {
  const w = blank('tree', 64);
  w.igniteArea(32, 32, 4);
  run(w, 40); // long enough for the middle of the blaze to have nothing left to heat
  w.frost(32, 32, 12);
  assert.equal(count(w, 0, 0, 63, 63, (c) => (c & BURN) !== 0), 0);
  run(w, 300);
  assert.equal(count(w, 0, 0, 63, 63, (c) => (c & BURN) !== 0), 0, 'nothing re-lit itself');
});

function pools() {
  const w = blank('grass', 192);
  w.paint(50, 50, 10, 'shallow');
  w.paint(85, 50, 10, 'shallow');
  return w;
}

test('lightning floods only the water connected to where it struck', () => {
  const w = pools();
  const flood = w.lightning(50, 50);
  assert.ok(flood.length > 200);
  for (const p of flood) {
    const x = p & 0xffff, y = p >>> 16;
    assert.ok(x < 62, `cell ${x},${y} is in the other pool`);
    assert.ok(w.M.conducts[w.g.get(x, y) & 255]);
  }
  // join the pools with a channel: now both light up
  for (let x = 58; x < 78; x++) w.paint(x, 50, 1, 'shallow');
  const both = w.lightning(50, 50);
  assert.ok([...both].some((p) => (p & 0xffff) > 80), 'reaches the second pool through the channel');
  // freeze the channel: ice does not conduct
  for (let x = 62; x < 74; x++) w.frost(x, 50, 1);
  const cut = w.lightning(50, 50);
  assert.ok(![...cut].some((p) => (p & 0xffff) > 76), 'ice cuts the circuit');
});

test('lightning floods no further than its radius (odd knob: 9 cells)', () => {
  const w = blank('shallow', 128, (d) => { d.materials.lightning.floodRadius = 9; });
  const flood = w.lightning(64, 64);
  for (const p of flood) assert.ok(((p & 0xffff) - 64) ** 2 + ((p >>> 16) - 64) ** 2 <= 81);
  assert.ok(flood.length > 200);
});

test('rain wets the ground and turns bare soil to mud; it dries back when the rain stops', () => {
  const w = blank('soil', 128);
  w.rain(64, 64, 30, 400);
  run(w, 400);
  assert.ok(w.g.get(64, 64) & WET, 'wet');
  assert.equal(matOf(w, w.g.get(64, 64)), 'mud');
  assert.equal(matOf(w, w.g.get(120, 120)), 'soil', 'outside the shower stays dry');
  run(w, 7000);
  assert.equal(matOf(w, w.g.get(64, 64)), 'soil');
  assert.ok(!(w.g.get(64, 64) & WET));
});

test('rain puts fires out', () => {
  const w = blank('tree', 128);
  w.setRain(true);
  run(w, 60);
  w.igniteArea(64, 64, 6);
  run(w, 600);
  assert.equal(count(w, 0, 0, 127, 127, (c) => (c & BURN) !== 0), 0, 'nothing still burning');
});

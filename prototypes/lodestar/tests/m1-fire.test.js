// M1 fire rules: downwind spread, firebreaks, wetness, the ignite knob, scorching and regrowth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, count, run, touchedByFire, matOf, BURN, WET } from './m1-helpers.js';

function extent(w, y0, y1) {
  let east = 0, west = w.g.W;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < w.g.W; x++) {
    if (touchedByFire(w, w.g.get(x, y))) { if (x > east) east = x; if (x < west) west = x; }
  }
  return { east, west };
}

test('fire spreads downwind faster than upwind', () => {
  const w = blank('grass', 256);
  w.setWind(0, 2); // blowing toward the east
  for (let y = 110; y < 146; y++) w.ignite(128, y);
  run(w, 160);
  const { east, west } = extent(w, 110, 145);
  const down = east - 128, up = 128 - west;
  assert.ok(down > 10, `fire should run downwind (went ${down})`);
  assert.ok(down > up * 2, `downwind ${down} cells vs upwind ${up}`);
});

test('in still air fire spreads evenly both ways', () => {
  const w = blank('grass', 256, (d) => { d.materials.fire.jitter = 0; });
  w.setWind(0, 0);
  for (let y = 110; y < 146; y++) w.ignite(128, y);
  run(w, 160);
  const { east, west } = extent(w, 112, 143);
  assert.equal(east - 128, 128 - west);
});

for (const [name, setup] of [
  ['shallow water', (w) => w.paint(0, 0, 0, 'grass') || stripe(w, 'shallow', 3)],
  ['deep water', (w) => stripe(w, 'deep', 2)],
  ['a road', (w) => { for (let y = 0; y < 256; y++) w.paint(150, y, 0, 'road'); }],
  ['a one-cell line of stone', (w) => stripe(w, 'rock', 1)],
]) {
  test(`fire never crosses ${name}, even with a gale behind it`, () => {
    const w = blank('dry_grass', 256);
    setup(w);
    w.setWind(0, 3);
    for (let y = 0; y < 256; y++) w.ignite(120, y);
    run(w, 700);
    const beyond = count(w, 153, 0, 255, 255, (c) => touchedByFire(w, c));
    assert.equal(beyond, 0, `${beyond} cells burned past ${name}`);
    assert.ok(count(w, 121, 0, 149, 255, (c) => touchedByFire(w, c)) > 200, 'the fire did reach it');
  });
}
function stripe(w, mat, width) { for (let x = 150; x < 150 + width; x++) for (let y = 0; y < 256; y++) w.paint(x, y, 0, mat); }

test('fire does not slip through a diagonal one-cell line of stone or a diagonal road', () => {
  for (const kind of ['rock', 'road']) {
    const w = blank('dry_grass', 256);
    // staircase: each step touches the last one only at a corner
    for (let k = 0; k < 256; k++) w.paint(k, 255 - k, 0, kind);
    w.setWind(7, 3); // toward the north-east, straight at the line
    w.igniteArea(40, 40, 6);
    run(w, 900);
    const far = count(w, 0, 0, 255, 255, (c, x, y) => x + y > 256 && touchedByFire(w, c));
    assert.equal(far, 0, `${kind}: ${far} cells burned on the far side`);
  }
});

test('odd knob: dry grass set to ignite in 7 ticks catches on tick 7 exactly (and grass at 13 on 13)', () => {
  for (const [mat, ticks] of [['dry_grass', 7], ['grass', 13]]) {
    const w = blank('soil', 64, (d) => {
      d.materials.fire.jitter = 0;
      d.materials.list.find((m) => m.id === mat).ignite = ticks;
    });
    w.setWind(0, 0);
    w.paint(10, 10, 0, 'tree');
    w.paint(11, 10, 0, mat);
    w.ignite(10, 10);
    let caught = -1;
    for (let t = 1; t <= 60 && caught < 0; t++) { w.step(); if (w.g.get(11, 10) & BURN) caught = t; }
    assert.equal(caught, ticks, `${mat}`);
  }
});

test('wet cells catch later than dry ones', () => {
  const trial = (wet) => {
    const w = blank('soil', 128, (d) => { d.materials.fire.jitter = 0; d.materials.fire.rainOutChance = 0; });
    w.setWind(0, 0);
    const times = [];
    for (let k = 0; k < 20; k++) {
      const y = 4 + k * 6;
      w.paint(10, y, 0, 'tree'); w.paint(11, y, 0, 'grass');
      if (wet) w.g.set(11, y, w.g.get(11, y) | WET);
      w.ignite(10, y);
    }
    const caught = new Array(20).fill(-1);
    for (let t = 1; t <= 400; t++) {
      w.step();
      for (let k = 0; k < 20; k++) if (caught[k] < 0 && (w.g.get(11, 4 + k * 6) & BURN)) caught[k] = t;
    }
    assert.ok(caught.every((t) => t > 0), 'every target caught in the end');
    return caught.reduce((a, b) => a + b, 0) / 20;
  };
  const dry = trial(false), wet = trial(true);
  assert.ok(wet > dry * 1.8, `wet mean ${wet} ticks vs dry ${dry}`);
});

test('burnt ground is scorched, and the scorch regrows (odd knob: regrowTicks 400)', () => {
  const w = blank('grass', 128, (d) => { d.materials.list.find((m) => m.id === 'scorched').regrowTicks = 400; });
  w.setWind(0, 0);
  w.igniteArea(64, 64, 10);
  run(w, 300);
  const scorched = count(w, 44, 44, 84, 84, (c) => matOf(w, c) === 'scorched');
  assert.ok(scorched > 250, `scorched ${scorched}`);
  run(w, 4000);
  const left = count(w, 44, 44, 84, 84, (c) => matOf(w, c) === 'scorched');
  assert.ok(left < scorched * 0.15, `still scorched ${left} of ${scorched}`);
});

test('a fire makes smoke in the gas layer, and the smoke drifts downwind', () => {
  const w = blank('tree', 256);
  w.setWind(0, 2);
  w.igniteArea(100, 128, 6);
  run(w, 200);
  const { g } = w;
  let east = 0, west = 0;
  for (let qy = 20; qy < 44; qy++) for (let qx = 0; qx < g.QW; qx++) {
    const d = g.gasDensity[qy * g.QW + qx];
    if (qx > 25 + 6) east += d; else if (qx < 25 - 6) west += d;
  }
  assert.ok(east > 0, 'smoke exists');
  assert.ok(east > west * 3, `east ${east} vs west ${west}`);
});

test('a chunk with nothing going on goes back to sleep', () => {
  const w = blank('soil', 256);
  w.paint(128, 128, 8, 'grass');
  w.igniteArea(128, 128, 2);
  run(w, 5);
  assert.ok(w.g.awake.some((v) => v), 'awake while burning');
  run(w, 3000);
  assert.ok(w.g.awake.every((v) => !v), 'asleep after the fire is out and the ground cooled');
});

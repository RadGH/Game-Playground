// Blasts (hardness, craters, the event) and lightning (charge through connected water).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareData } from '../js/game/session.js';
import { CHARGED } from '../js/sim/world.js';
import { flatSim, blankSession, rawCopy, put, steps, count } from './helpers.mjs';

/** Tufts of tall grass with a few stone wall blocks inside a radius-5 disc around (20, 20). */
function blastField(d) {
  const sim = flatSim({ W: 40, H: 40, ground: 'dirt', d });
  const w = sim.world;
  for (let y = 14; y <= 26; y++) for (let x = 14; x <= 26; x++) put(w, x, y, 'tallgrass');
  for (const [x, y] of [[19, 20], [21, 20], [20, 19], [20, 21]]) put(w, x, y, 'wall_stone');
  return sim;
}
const inDisc = (w, id, r) => { let n = 0; for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (Math.hypot(x - 20, y - 20) < r && w.mat[y * w.W + x] === w.M.id[id]) n++; return n; };

test('a small blast clears grass tufts but a stone wall survives it (breaks by hardness)', () => {
  const sim = blastField();
  const w = sim.world;
  assert.ok(inDisc(w, 'tallgrass', 5) > 50);
  sim.blast(20, 20, 5, 1);
  assert.equal(inDisc(w, 'tallgrass', 4.9), 0, 'the tufts inside are gone');
  assert.equal(count(w, 'wall_stone'), 4, 'the walls stand');
});

test('a big blast does break stone near its centre', () => {
  const sim = blastField();
  const w = sim.world;
  const broke = sim.blast(20, 20, 6, 5);
  assert.ok(broke > 0);
  assert.ok(count(w, 'wall_stone') < 4, 'some wall broke');
});

test('hardness is read from materials.json (stone wall hard = 1 in a copy breaks in the small blast)', () => {
  const copy = rawCopy();
  copy.materials.list.find(m => m.id === 'wall_stone').hard = 1;
  const sim = blastField(prepareData(copy));
  sim.blast(20, 20, 5, 1);
  assert.equal(count(sim.world, 'wall_stone'), 0);
});

test('a blast with a crater digs the height map; one without does not', () => {
  const a = flatSim({ W: 40, H: 40 });
  const v0 = a.world.heightVer;
  a.blast(20, 20, 6, 3, { crater: 8 });
  assert.ok(a.world.height[20 * 40 + 20] < 50, 'the middle is lower');
  assert.ok(a.world.height[20 * 40 + 20] <= a.world.height[20 * 40 + 24], 'deepest in the middle');
  assert.equal(a.world.height[0], 50, 'far away untouched');
  assert.ok(a.world.heightVer > v0, 'the renderer is told the heights changed');
  const b = flatSim({ W: 40, H: 40 });
  b.blast(20, 20, 6, 3);
  assert.ok([...b.world.height].every(h => h === 50));
});

test('a blast fires a "blast" event with where, how big and who', () => {
  const sim = flatSim({ W: 40, H: 40 });
  const seen = [];
  sim.on('blast', e => seen.push(e));
  sim.blast(12, 14, 4, 2, { by: 'test' });
  sim.step();
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].x, seen[0].y, seen[0].r, seen[0].power, seen[0].by], [12, 14, 4, 2, 'test']);
});

test('a blast heats the cells around it and scorches the floor, with fire it lights things', () => {
  const sim = flatSim({ W: 40, H: 40, ground: 'grass' });
  const w = sim.world;
  sim.blast(20, 20, 6, 2, { fire: true });
  assert.ok(w.temp[20 * 40 + 20] > 150);
  assert.equal(w.M.list[w.ground[20 * 40 + 20]].id, 'scorched');
  let burning = 0; for (let i = 0; i < w.N; i++) if (w.flag[i] & 1) burning++;
  assert.ok(burning > 0, 'a fire blast leaves fires');
});

test('blasts hurt creatures near them and knock them away', () => {
  const s = blankSession();
  const c = s.sim.creatures.add('sheep', 50, 48);
  const hp0 = c.hp;
  s.sim.blast(48, 48, 6, 1, { by: 'test' });
  s.step();
  assert.ok(!c.alive || c.hp < hp0, 'hurt');
  if (c.alive) assert.ok(c.x > 50.5 || c.kx > 0, 'pushed away from the blast');
});

test('lightning into water charges all of the connected water (not a separate pond) and fires "shock"', () => {
  const sim = flatSim({ W: 48, H: 32, ground: 'sand' });
  const w = sim.world;
  // pond A: an L shape; pond B: separate
  for (let y = 4; y < 12; y++) for (let x = 4; x < 20; x++) put(w, x, y, 'water', 30);
  for (let y = 12; y < 26; y++) for (let x = 4; x < 8; x++) put(w, x, y, 'water', 30);
  for (let y = 4; y < 12; y++) for (let x = 30; x < 44; x++) put(w, x, y, 'water', 30);
  const shocks = [], found = [];
  sim.on('shock', e => shocks.push(e));
  sim.on('discover', e => found.push(e.id));
  sim.lightning(10, 6, 1);
  let a = 0, aN = 0, b = 0;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 48; x++) {
    const i = y * 48 + x;
    if (w.mat[i] !== w.M.id.water) continue;
    if (x < 25) { aN++; if (w.flag[i] & CHARGED) a++; } else if (w.flag[i] & CHARGED) b++;
  }
  assert.equal(a, aN, 'every cell of the struck pond is charged (round the corner too)');
  assert.equal(b, 0, 'the other pond is not');
  sim.step();
  assert.equal(shocks.length, 1);
  assert.ok(shocks[0].cells.has(20 * 48 + 5), 'the far end of the L is in the shock');
  assert.ok(found.includes('charged-water'));
});

test('lightning on dry sand makes glass and does not shock anything', () => {
  const sim = flatSim({ W: 32, H: 32, ground: 'sand', seed: 4 });
  const shocks = [];
  sim.on('shock', e => shocks.push(e));
  for (let k = 0; k < 4; k++) sim.lightning(16, 16, 1);
  sim.step();
  assert.equal(shocks.length, 0);
  assert.ok(count(sim.world, 'glass') > 0);
});

test('a shock hurts a fish in the struck pond but not one in another pond', () => {
  const s = blankSession();
  const w = s.sim.world;
  for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) put(w, x, y, 'water', 40);
  for (let y = 10; y < 20; y++) for (let x = 60; x < 70; x++) put(w, x, y, 'water', 40);
  const near = s.sim.creatures.add('fish', 15, 15), far = s.sim.creatures.add('fish', 65, 15);
  near.hp = near.maxHp = far.hp = far.maxHp = 100;
  s.sim.lightning(11, 11, 1);
  s.step();
  assert.ok(near.hp < 100, 'the fish in the struck pond was shocked');
  assert.equal(far.hp, 100, 'the other fish was not');
});

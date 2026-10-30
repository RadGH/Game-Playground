// Creatures: breeding, drowning, lava, hunting, flying, burning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paint } from '../js/sim/world.js';
import { prepareData, createSession } from '../js/game/session.js';
import { blankSession, rawCopy, steps, alive } from './helpers.mjs';

function flock(s, n = 8) {
  for (let k = 0; k < n; k++) { const c = s.sim.creatures.add('sheep', 40 + k, 48); c.sex = k % 2; c.hunger = 0; }
}

test('sheep with food (grass) and a mate breed: the flock grows', () => {
  const s = blankSession();
  flock(s);
  let births = 0;
  s.sim.on('birth', e => { if (e.species === 'sheep') births++; });
  steps(s, 1800);
  assert.ok(births > 0, 'lambs were born');
  assert.ok(s.sim.creatures.counts.sheep > 8, `flock ${s.sim.creatures.counts.sheep}`);
  // a lamb starts young
  assert.ok(alive(s, 'sheep').some(c => c.age < c.sp.adultAt * 30));
});

test('a lone sheep does not breed (needs a mate of the other sex)', () => {
  const s = blankSession();
  const c = s.sim.creatures.add('sheep', 48, 48); c.hunger = 0; c.cool = 0;
  steps(s, 1800);
  assert.equal(s.sim.creatures.counts.sheep, 1);
});

test('the breeding cap is read from creatures.json (cap 8 in a copy = a flock of 8 stays 8)', () => {
  const copy = rawCopy();
  copy.creatures.species.sheep.breed.cap = 8;
  const s = createSession(prepareData(copy), { mode: 'sandbox', recipe: 'blank', seed: 11, W: 96, H: 96, fish: false });
  for (let i = 0; i < s.sim.world.N; i++) s.sim.world.mat[i] = 0;
  s.sim.world.freezeTime = true; s.sim.world.clock = 0.5;
  flock(s);
  steps(s, 1800);
  assert.equal(s.sim.creatures.counts.sheep, 8);
});

test('the litter size is read from creatures.json (litter [3,3] in a copy)', () => {
  const copy = rawCopy();
  copy.creatures.species.sheep.breed.litter = [3, 3];
  const s = createSession(prepareData(copy), { mode: 'sandbox', recipe: 'blank', seed: 11, W: 96, H: 96, fish: false });
  for (let i = 0; i < s.sim.world.N; i++) s.sim.world.mat[i] = 0;
  s.sim.world.freezeTime = true; s.sim.world.clock = 0.5;
  flock(s);
  let births = 0;
  s.sim.on('birth', () => births++);
  steps(s, 1800);
  assert.ok(births > 0);
  assert.equal(births % 3, 0, `births come in threes (${births})`);
});

test('a creature that cannot swim loses health in deep water and drowns; a fish does not', () => {
  const s = blankSession();
  const w = s.sim.world;
  paint(w, 48, 48, 12, w.M.id.water, { amount: 80 });
  const sheep = s.sim.creatures.add('sheep', 48, 48);
  const fish = s.sim.creatures.add('fish', 50, 48);
  const deaths = [];
  s.sim.on('death', e => deaths.push(e));
  const hp0 = sheep.hp;
  steps(s, 10);
  assert.ok(sheep.hp < hp0, 'losing health');
  steps(s, 80);
  assert.equal(sheep.alive, false);
  assert.equal(deaths.find(d => d.species === 'sheep').cause, 'drown');
  assert.ok(fish.alive && fish.hp === fish.maxHp, 'the fish is fine');
});

test('lava kills a creature that is not fireproof; a fire imp walks through it', () => {
  const s = blankSession();
  const w = s.sim.world;
  paint(w, 48, 48, 8, w.M.id.lava, { amount: 60 });
  const sheep = s.sim.creatures.add('sheep', 48, 48);
  const imp = s.sim.creatures.add('imp', 47, 48);
  assert.ok(imp.sp.fireproof && !sheep.sp.fireproof, 'data: imp fireproof, sheep not');
  const deaths = [];
  s.sim.on('death', e => deaths.push(e));
  steps(s, 60);
  assert.equal(sheep.alive, false);
  assert.equal(deaths.find(d => d.species === 'sheep').cause, 'lava');
  assert.ok(imp.alive, 'the imp is fine');
});

test('a hungry wolf pack hunts sheep (the flock shrinks, killed by wolves)', () => {
  const s = blankSession();
  for (let k = 0; k < 10; k++) s.sim.creatures.add('sheep', 40 + (k % 5) * 2, 48 + ((k / 5) | 0) * 2);
  for (let k = 0; k < 3; k++) { const wf = s.sim.creatures.add('wolf', 30 + k, 40); wf.hunger = 0.7; }
  const killers = [];
  s.sim.on('death', e => { if (e.species === 'sheep') killers.push(e.by); });
  steps(s, 1800);
  assert.ok(s.sim.creatures.counts.sheep < 10, `flock ${s.sim.creatures.counts.sheep}`);
  assert.ok(killers.includes('wolf'), 'wolves did it');
});

test('a full wolf leaves sheep alone', () => {
  const s = blankSession();
  for (let k = 0; k < 6; k++) s.sim.creatures.add('sheep', 44 + k, 48);
  const wf = s.sim.creatures.add('wolf', 40, 44); wf.hunger = 0;
  // wolf hunger rises slowly: 10 s is not enough to get hungry
  const killers = [];
  s.sim.on('death', e => { if (e.species === 'sheep') killers.push(e.by); });
  steps(s, 300);
  assert.ok(!killers.includes('wolf'));
});

test('a dragon flies (altitude above the ground) and other flyers hover', () => {
  const s = blankSession();
  const d = s.sim.creatures.add('dragon', 48, 48);
  const g = s.sim.creatures.add('griffin', 30, 30);
  const sh = s.sim.creatures.add('sheep', 60, 60);
  steps(s, 60);
  assert.ok(d.alive && d.z > 0, `dragon z=${d.z}`);
  assert.ok(g.z > 0, `griffin z=${g.z}`);
  assert.equal(sh.z, 0, 'a sheep stays on the ground');
});

test('a creature standing in fire catches and is hurt; a burning one is put out by water', () => {
  const s = blankSession();
  const w = s.sim.world;
  const c = s.sim.creatures.add('sheep', 30, 30);
  c.hp = c.maxHp = 1000;
  c.burning = 100;
  steps(s, 30);
  assert.ok(c.hp < 1000, 'burning hurts');
  paint(w, c.x | 0, c.y | 0, 3, w.M.id.water, { amount: 10 });
  c.tx = c.x; c.ty = c.y;
  s.step();
  assert.equal(c.burning, 0, 'water put it out');
});

test('creatures age and die of old age', () => {
  const s = blankSession();
  const c = s.sim.creatures.add('rabbit', 48, 48);
  c.age = c.sp.life * 30 - 2;
  const deaths = [];
  s.sim.on('death', e => deaths.push(e));
  steps(s, 5);
  assert.equal(c.alive, false);
  assert.equal(deaths[0].cause, 'age');
});

test('an archer holds its ground between shots instead of walking into the enemy', () => {
  const s = blankSession();
  const a = s.sim.creatures.add('archer', 40, 50);
  a.team = 'village';
  const foe = s.sim.creatures.add('skeleton', 66, 50);
  foe.hp = foe.maxHp = 500;
  foe.speed = 0;
  const x0 = a.x;
  for (let k = 0; k < 60; k++) { foe.x = 66; steps(s.sim, 1); }
  assert.ok(a.alive);
  assert.ok(Math.abs(a.x - x0) < 3, `the archer moved ${Math.abs(a.x - x0)} cells`);
});

test('Sharper steel makes your people hit harder, and only them', () => {
  const s = blankSession();
  const hit = (by) => { const c = s.sim.creatures.add('sheep', 40, 50); c.hp = c.maxHp = 1000; s.sim.creatures.hurt(c, 10, 'bite', by); return 1000 - c.hp; };
  const base = hit('village');
  s.sim.unitDamage = 1.5;
  assert.ok(Math.abs(hit('village') - base * 1.5) < 1e-6);
  assert.equal(hit('wolf'), base);
});

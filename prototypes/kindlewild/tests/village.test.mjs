// Villages: founding, work changing the store, building loss, beds from buildings.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCell } from '../js/sim/world.js';
import { prepareData, createSession } from '../js/game/session.js';
import { blankSession, rawCopy, put, steps, alive } from './helpers.mjs';

function woods(s) {
  const w = s.sim.world;
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if ((x < 20 || x > 76) && (x + y) % 3 === 0) put(w, x, y, 'tree');
}

test('a founded village has houses (beds) and people', () => {
  const s = blankSession();
  const v = s.sim.village.found(48, 48, { people: 6 });
  assert.ok(s.sim.village.housesStanding(v.id) >= 2, 'cottages');
  assert.ok(v.beds > 0);
  assert.equal(v.pop, 6);
  assert.equal(alive(s, 'villager').length, 6);
  assert.ok(alive(s, 'villager').every(c => c.village === v.id));
  // the buildings are real cells
  const b = v.buildings.find(b => b.kind === 'cottage');
  assert.ok(b.cells.some(c => s.sim.world.M.built[s.sim.world.mat[c.y * 96 + c.x]]));
});

test('beds come from buildings.json (cottage beds = 7 in a copy)', () => {
  const copy = rawCopy();
  copy.buildings.kinds.cottage.beds = 7;
  const s = createSession(prepareData(copy), { mode: 'sandbox', recipe: 'blank', seed: 11, W: 96, H: 96, fish: false });
  const v = s.sim.village.found(48, 48, { people: 2, prebuilt: ['cottage', 'cottage', 'farm'] });
  assert.equal(v.beds, 14);
});

test('villagers chop trees and bring wood home: the store changes over time', () => {
  const s = blankSession();
  woods(s);
  const v = s.sim.village.found(48, 48, { people: 6, wood: 5, food: 40 });
  let chops = 0, maxWood = v.wood, built = 0;
  s.sim.on('chop', () => chops++);
  s.sim.on('built', () => built++);
  for (let k = 0; k < 3600; k++) { s.step(); maxWood = Math.max(maxWood, v.wood); }
  assert.ok(chops > 0, 'someone chopped');
  assert.ok(maxWood > 5 || built > 0, `wood came in (max ${maxWood}, built ${built})`);
});

test('villagers harvest ripe crops into the food store', () => {
  const s = blankSession();
  const v = s.sim.village.found(48, 48, { people: 6, food: 5, wood: 0, stone: 0 });
  const w = s.sim.world;
  // ripen every field
  for (const b of v.buildings) if (b.kind === 'farm') for (const c of b.cells) w.life[c.y * w.W + c.x] = 255;
  let maxFood = v.food;
  for (let k = 0; k < 1800; k++) { s.step(); maxFood = Math.max(maxFood, v.food); }
  assert.ok(maxFood > 5, `food went up (max ${maxFood})`);
});

test('a building that loses half its cells is removed and its beds go', () => {
  const s = blankSession();
  const v = s.sim.village.found(48, 48, { people: 4 });
  const w = s.sim.world;
  steps(s, 60);
  const beds0 = v.beds, houses0 = s.sim.village.housesStanding(v.id);
  const b = v.buildings.find(b => b.kind === 'cottage' && b.done);
  const lost = [];
  s.sim.on('building-lost', e => lost.push(e));
  // knock out just over half its cells
  const cells = b.cells.filter(c => w.M.built[w.mat[c.y * w.W + c.x]]);
  for (const c of cells.slice(0, Math.ceil(cells.length * 0.6))) setCell(w, c.y * w.W + c.x, 0);
  steps(s, 61);
  assert.equal(b.alive, false);
  assert.equal(lost.length, 1);
  assert.equal(s.sim.village.housesStanding(v.id), houses0 - 1);
  assert.equal(v.beds, beds0 - b.beds);
});

test('a building that loses a few cells stays up', () => {
  const s = blankSession();
  const v = s.sim.village.found(48, 48, { people: 4 });
  const w = s.sim.world;
  const b = v.buildings.find(b => b.kind === 'cottage');
  const cells = b.cells.filter(c => w.M.built[w.mat[c.y * w.W + c.x]]);
  for (const c of cells.slice(0, 3)) setCell(w, c.y * w.W + c.x, 0);
  steps(s, 61);
  assert.equal(b.alive, true);
});

test('a village with spare wood plans and builds something new', () => {
  const s = blankSession();
  const v = s.sim.village.found(48, 48, { people: 6, wood: 60, stone: 30, food: 100 });
  const kinds0 = v.buildings.length;
  const built = [];
  s.sim.on('built', e => built.push(e.kind));
  steps(s, 2400);
  assert.ok(built.length > 0, 'something got built');
  assert.ok(v.buildings.length > kinds0);
});

test('villagers with food in the store do not starve', { todo: 'villagers stuck behind a cottage never reach the square to eat (creatures.js move() has no way round a wall) and starve with food in the store' }, () => {
  const s = blankSession();
  woods(s);
  const v = s.sim.village.found(48, 48, { people: 6, wood: 5, food: 40 });
  const starved = [];
  s.sim.on('death', e => { if (e.cause === 'hunger') starved.push(e); });
  steps(s, 3600);
  assert.ok(v.food > 0, 'the store still had food');
  assert.equal(starved.length, 0, `${starved.length} villagers starved with ${Math.floor(v.food)} food in the store`);
});

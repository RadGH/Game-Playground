// C9 Animals (PLAN §3.17, §2.8): tabs by building + Pasture + Pets, mood words (never bars), the product tier rule,
// what Ruben pays (50 % + 10 a point above 50), age, care, never a raw id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentWord, tierOf, sellValue, animalView, buildingTabs, petView, careReach, moveTargets } from '../../js/client/ui/animals.js';
import { createUiState } from '../../js/client/ui/state.js';
import { loadData, MOCK } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;
const ANIMALS = [
  { id: 'a1', kind: 'chicken', name: 'Hettie', born: { season: 'spring', day: 1, year: 1 }, adult: true, content: 82, home: 'coop_1', today: { fed: true, water: true, pet: true } },
  { id: 'a2', kind: 'chicken', born: { season: 'spring', day: 3, year: 1 }, content: 55, home: 'coop_1', today: {} },
  { id: 'a3', kind: 'cow', name: 'Clover', born: 0, adult: true, content: 40, home: 'barn_1', out: true, today: { fed: true, out: true } },
];
function ui() {
  const st = createUiState().feedAll(MOCK.messages);
  st.feed({ type: 's', t: 1, ack: 1, d: { animals: ANIMALS, buildings: [{ id: 'coop_1', kind: 'coop', cap: 4 }, { id: 'barn_1', kind: 'barn', cap: 4 }],
    pets: [{ id: 'p1', species: 'dog', type: 'low_herder', coat: { pattern: 'bicolour', base: 'red', second: 'white' }, traits: ['brave'], name: 'Biscuit', friend: 240 }] } });
  return { data, state: st };
}

test('contentment shows as words and a product tier: Fair < 40 ≤ Good < 70 ≤ Fine < 90 ≤ Prize', () => {
  assert.deepEqual([39, 40, 69, 70, 89, 90].map(tierOf), [0, 1, 1, 2, 2, 3]);
  for (const n of [0, 25, 45, 60, 80, 95]) assert.ok(!RAW.test(contentWord(n)));
  assert.equal(sellValue(data, { kind: 'cow', content: 64 }), Math.round(data.animals.cow.price * 0.5 + 140));
  assert.equal(sellValue(data, { kind: 'cow', content: 30 }), Math.round(data.animals.cow.price * 0.5), 'never below half');
});

test('a row: name or kind, age, care, what it gives — a young one says when it grows up', () => {
  const u = ui();
  const hen = animalView(u, ANIMALS[0]);
  assert.equal(hen.name, 'Hettie');
  assert.match(hen.age, /days old/);
  assert.ok(hen.care.find(c => c[0] === 'fed')[2]);
  assert.ok(!hen.care.some(c => c[0] === 'brush'), 'hens are not brushed');
  assert.match(hen.gives, /\((Good|Fine|Prize|Fair)\)/);
  const chick = animalView(u, ANIMALS[1]);
  assert.equal(chick.name, 'Chicken', 'no name yet: the kind');
  assert.match(chick.gives, /Grows up in/);
  const cow = animalView(u, ANIMALS[2]);
  assert.ok(cow.care.some(c => c[0] === 'brush'));
  for (const d of [hen, chick, cow]) for (const v of [d.name, d.kind, d.age, d.gives, d.tomorrow, d.word]) assert.ok(!RAW.test(v || ''), v);
});

test('tabs: each building with every animal living there (out or in), an Outside tab for those out, Pets last', () => {
  const tabs = buildingTabs(ui());
  assert.deepEqual(tabs.map(t => t.id), ['b:coop_1', 'b:barn_1', 'pasture', 'pets']);
  assert.deepEqual(tabs[0].animals.map(a => a.id), ['a1', 'a2']);
  assert.deepEqual(tabs[1].animals.map(a => a.id), ['a3'], 'the cow is out, still listed under its barn (never "Empty")');
  assert.deepEqual(tabs[2].animals.map(a => a.id), ['a3']);
  const empty = buildingTabs({ data, state: createUiState() });
  assert.deepEqual(empty.map(t => t.id), ['none', 'pets']);
  const p = petView(ui(), ui().state.v.pets[0]);
  assert.equal(p.species, 'Dog');
  assert.equal(p.type, data.pets.low_herder.name);
  assert.ok(!RAW.test(p.coat));
});

// Round-2 follow-up (B's c00931a6): Pet / Collect grey out away from the building with the reason in words (the sim's own
// reach rule: animals.reach from the building's plot, + animals.yardReach while the doors are open); Move to… lists the
// farm's other buildings of the line with a free space, or says why there is nowhere; quality and price from the sim.
test('care reach mirrors the sim, Move to… targets or the reason, quality and price from the sim', () => {
  const u = ui();
  const plots = { coop: [-60, -28, -40, -12], barn: [-62, 4, -34, 26] };
  u.state.v.tiles = { farm: { x0: -400, z0: 0, w: 200, h: 120 } };   // centre (-300, 60)
  const hen = ANIMALS[0];
  u.state.v.me = { ...(u.state.v.me || {}), pos: [-300 - 50, 0, 60 - 20] };   // inside the coop plot
  assert.deepEqual(careReach(u, hen, plots), { near: true, where: 'the coop' });
  u.state.v.me.pos = [-300 - 50, 0, 60 - 28 - 2.9];   // 2.9 m off the plot's edge
  assert.equal(careReach(u, hen, plots).near, true);
  u.state.v.me.pos = [-300 - 50, 0, 60 - 28 - 3.5];
  assert.equal(careReach(u, hen, plots).near, false, 'beyond animals.reach (3 m)');
  u.state.v.buildings = u.state.v.buildings.map(b => (b.id === 'coop_1' ? { ...b, out: true } : b));
  assert.equal(careReach(u, hen, plots).near, true, 'doors open: the yard counts');
  assert.equal(careReach(u, hen, null), null, 'no plots yet: the sim decides');
  // move: the only coop → nowhere to go, with the reason; a second coop with room → a target
  assert.deepEqual(moveTargets(u, hen), { targets: [], why: 'No other coop on the farm to move to' });
  u.state.v.buildings = [...u.state.v.buildings, { id: 'coop_2', kind: 'big_coop', spaces: 8, animals: 8 }];
  assert.equal(moveTargets(u, hen).why, 'Every other coop is full');
  u.state.v.buildings = u.state.v.buildings.map(b => (b.id === 'coop_2' ? { ...b, animals: 5 } : b));
  assert.deepEqual(moveTargets(u, hen).targets, [{ id: 'coop_2', name: 'Big coop', free: 3 }]);
  assert.equal(moveTargets(u, { id: 'b1', kind: 'bees', home: 'hive_1' }), null, 'bees stay with their hive');
  const v = animalView(u, { ...hen, q: 2, value: 210 });
  assert.equal(v.q, 2);
  assert.equal(v.value, 210, "Ruben's price is the sim's number");
});

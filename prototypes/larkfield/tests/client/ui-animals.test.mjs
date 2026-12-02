// C9 Animals (PLAN §3.17, §2.8): tabs by building + Pasture + Pets, mood words (never bars), the product tier rule,
// what Ruben pays (50 % + 10 a point above 50), age, care, never a raw id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentWord, tierOf, sellValue, animalView, buildingTabs, petView } from '../../js/client/ui/animals.js';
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

test('tabs: each building with the animals inside it, a Pasture tab for those out, Pets last', () => {
  const tabs = buildingTabs(ui());
  assert.deepEqual(tabs.map(t => t.id), ['b:coop_1', 'b:barn_1', 'pasture', 'pets']);
  assert.deepEqual(tabs[0].animals.map(a => a.id), ['a1', 'a2']);
  assert.deepEqual(tabs[1].animals.map(a => a.id), [], 'the cow is out');
  assert.deepEqual(tabs[2].animals.map(a => a.id), ['a3']);
  const empty = buildingTabs({ data, state: createUiState() });
  assert.deepEqual(empty.map(t => t.id), ['none', 'pets']);
  const p = petView(ui(), ui().state.v.pets[0]);
  assert.equal(p.species, 'Dog');
  assert.equal(p.type, data.pets.low_herder.name);
  assert.ok(!RAW.test(p.coat));
});

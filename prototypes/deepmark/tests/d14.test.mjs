// Deepmark round D14 (fresh eyes): the hero's next step — what the HUD's guide line says and where its pointer points —
// from a new hero's first minute to the road's end; and the cleric's blessing (ranks.json classMods + levelPower).
//   node --test prototypes/deepmark/tests/d14.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { nextStep, roadOrder } from '../js/rules/nextstep.js';
import { questList, stateOf, takeQuest } from '../js/rules/quests.js';
import { ensureTrip } from '../js/rules/journey.js';
import { zoneList } from '../js/rules/zones.js';
import { classTrait } from '../js/rules/ranks.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { castRow } from '../../oathwild/js/rules/classes.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const TOWN = read('../data/town.json'), TALK = read('../data/talk.json');
const hero = (cls = 'warrior') => { const c = createHero(rules, D, { cls, name: 'New' }, makeRng(3)); ensureTrip(c, TOWN); return c; };
const npcName = id => TALK[id]?.name || null;
const step = (c, here) => nextStep(D, TOWN, c, here, { npcName });
// the places as the game hands them to the guide
const millbridge = { kind: 'town', id: 'millbridge', name: 'Millbridge', npcs: [{ id: 'reeve', name: 'Reeve Aldous', x: -6, z: -4 }, { id: 'smith', name: 'Brannoc the smith', x: -5, z: 5 }],
  spots: [{ id: 'cellar', name: 'The old granary cellar', x: 44, z: 6 }, { id: 'waystone', name: 'Waystone', x: 38, z: -3 }, { id: 'stash', name: 'Your strongbox', x: -37, z: -1 }, { id: 'board', name: 'Notice board', x: -8, z: -7 }, { id: 'road', name: 'The Mill Fields', x: 52, z: 0 }] };
const fields = { kind: 'fields', id: 'mill-fields', name: 'The Mill Fields', npcs: [], spots: [{ id: 'west', name: 'Millbridge', x: 1, z: 0 }, { id: 'waystone', name: 'Waystone', x: 200, z: 4 }, { id: 'east', name: 'Rookwood', x: 280, z: 0 }, { id: 'barrow', name: 'The barrow', x: 150, z: -30 }] };
const cellar = { kind: 'dungeon', id: 'millbridge', name: 'The granary cellar', npcs: [], spots: [], start: { x: 3, z: 4 } };

test('a new hero in Millbridge: the reeve has work, and the pointer is on the reeve', () => {
  const c = hero(), s = step(c, millbridge);
  assert.equal(s.kind, 'take');
  assert.match(s.text, /Reeve Aldous has work for you/);
  assert.deepEqual([s.to.x, s.to.z], [-6, -4]);
  assert.equal(s.quest.id, 'cellar');
});

test('the task taken: its goal in the reeve\'s words, the pointer on the cellar door; below, no pointer until its master is beaten', () => {
  const c = hero();
  assert.ok(takeQuest(D, TOWN, c, 'cellar').ok);
  let s = step(c, millbridge);
  assert.equal(s.kind, 'goal'); assert.equal(s.text, TOWN.quest.goal); assert.equal(s.to.name, 'The old granary cellar');
  s = step(c, cellar);
  assert.equal(s.kind, 'goal'); assert.equal(s.to, null); assert.equal(s.text, 'Fight down to the master of the granary cellar.'); assert.equal(s.quest.id, 'cellar');
  ensureTrip(c).cleared = { millbridge: true };
  s = step(c, { ...cellar, cleared: true });
  assert.match(s.text, /leave by the way in/); assert.deepEqual([s.to.x, s.to.z], [3, 4]);
  // back in town: done, tell the reeve
  s = step(c, millbridge);
  assert.equal(s.kind, 'hand'); assert.match(s.text, /The granary cellar: done\. Tell Reeve Aldous\./); assert.deepEqual([s.to.x, s.to.z], [-6, -4]);
});

test('a dungeon nobody asked for still says what to do there; the Endless Deep has its own bar and no guide', () => {
  const c = hero();
  const s = step(c, { kind: 'dungeon', id: 'rookwood', name: 'The Rook Caves', npcs: [], spots: [] });
  assert.match(s.text, /Fight down to the master of the Rook Caves/);
  assert.equal(step(c, { kind: 'dungeon', id: null, deep: true, npcs: [], spots: [] }), null);
});

test('the reeve\'s seal: taken in town it points down the road, in the fields at the barrow; found, it points back west by name', () => {
  const c = hero(), t = ensureTrip(c);
  t.quests.cellar = { state: 'rewarded' }; t.cleared = { millbridge: true };
  let s = step(c, millbridge);
  assert.equal(s.kind, 'take'); assert.equal(s.quest.id, 'reeve-seal');
  assert.ok(takeQuest(D, TOWN, c, 'reeve-seal').ok);
  s = step(c, millbridge);
  assert.equal(s.kind, 'goal'); assert.equal(s.to.name, 'The Mill Fields');
  s = step(c, fields);
  assert.equal(s.kind, 'goal'); assert.equal(s.to.name, 'The barrow');
  t.found = { 'reeve-seal': true };
  s = step(c, fields);
  assert.equal(s.kind, 'hand'); assert.match(s.text, /Tell Reeve Aldous in Millbridge/); assert.equal(s.to.name, 'Millbridge');
});

test('with no quest in hand the road goes on: the first open place whose dungeon is not cleared', () => {
  const c = hero(), t = ensureTrip(c);
  for (const q of questList(D, TOWN)) if (q.giver === 'reeve') t.quests[q.id] = { state: 'rewarded' };
  t.cleared = { millbridge: true };
  let s = step(c, millbridge);
  assert.equal(s.kind, 'road'); assert.match(s.text, /the Mill Fields/); assert.equal(s.to.name, 'The Mill Fields');
  s = step(c, fields);
  assert.equal(s.kind, 'road'); assert.match(s.text, /not cleared yet/); assert.equal(s.to.name, 'The barrow');
  // never back down the road: in act 3's town a cellar skipped long ago is not "where the road goes on"
  const highmere = { kind: 'town', id: 'highmere', name: 'Highmere', npcs: [], spots: [{ id: 'road', name: 'The Windscour', x: 50, z: 0 }, { id: 'west', name: 'The road west to the Duskmouth', x: -50, z: 0 }] };
  const d = hero(), u = ensureTrip(d); u.cleared = {}; for (const z of zoneList(D)) { if (z.id === 'windscour') break; u.cleared[z.id] = true; }
  s = step(d, highmere);
  assert.equal(s.kind, 'road'); assert.match(s.text, /the Windscour/); assert.equal(s.to.name, 'The Windscour');
});

test('every quest, in every state a hero can hold it, gives a step with words (never an id, never empty) wherever he stands', () => {
  const order = roadOrder(D);
  assert.equal(order[0], 'millbridge'); assert.equal(order[1], 'mill-fields');
  for (const z of zoneList(D)) assert.ok(order.includes(z.id), z.id);
  const places = [millbridge, fields, cellar, { kind: 'town', id: 'stonecross', name: 'Stonecross', npcs: [{ id: 'marshal', name: 'Marshal Hesketh', x: 0, z: 0 }], spots: [{ id: 'road', name: 'The Reedwater Fens', x: 50, z: 0 }, { id: 'west', name: 'The Broken Keep', x: -50, z: 0 }] }];
  for (const q of questList(D, TOWN)) for (const state of ['active', 'done']) {
    const c = hero(), t = ensureTrip(c);
    for (const z of zoneList(D)) (t.cleared ||= {})[z.id] = state === 'done';     // every road open when done; closed places are skipped when not
    t.quests[q.id] = { state };
    for (const h of places) {
      const s = step(c, h);
      if (!s) continue;
      assert.ok(s.text && s.text.length > 8 && !/undefined|null|\[object/.test(s.text), `${q.id} ${state} in ${h.id}: ${s?.text}`);
      for (const id of [q.giver, q.turnIn].filter(Boolean)) assert.ok(!s.text.includes(`Tell ${id} `) && !s.text.startsWith(`${id} in `) && !(id.includes('-') && s.text.includes(id)), `${q.id}: a person's id in "${s.text}"`);
      assert.ok(!(q.id.includes('-') && s.text.includes(q.id)), `${q.id}: the quest's id in "${s.text}"`);
      if (s.to) assert.ok(Number.isFinite(s.to.x) && Number.isFinite(s.to.z) && s.to.name, `${q.id}: a pointer with a place and a name`);
    }
    if (state === 'done') assert.equal(stateOf(D, TOWN, c, q.id), 'done');
  }
});

test('the cleric\'s blessing: nothing before level 26, then armour, health, melee and haste a level; his holy spells grow from 25 to the mage\'s x3 at 30', () => {
  const c = hero('cleric');
  for (const lv of [1, 10, 20, 25]) { c.level = lv; assert.equal(classTrait(D, c), null, `level ${lv}`); }
  c.level = 26; assert.deepEqual(classTrait(D, c).mods, { armorPct: 10, maxHpPct: 4, meleePct: 16, hastePct: 3 });
  c.level = 30; const T = classTrait(D, c);
  assert.equal(T.source, 'Consecrated arms'); assert.deepEqual(T.mods, { armorPct: 50, maxHpPct: 20, meleePct: 80, hastePct: 15 });
  // Sunlance: the level-power step is his from 25 only (a spell's own growth with level is Oathwild's and unchanged)
  const lp = lv => { c.level = lv; const on = castRow(rules, c, 'sunlance').mult; const keep = D.ranks.levelPower.classes.cleric; D.ranks.levelPower.classes.cleric = 0; const off = castRow(rules, c, 'sunlance').mult; D.ranks.levelPower.classes.cleric = keep; return on / off; };
  assert.equal(lp(10), 1); assert.equal(lp(20), 1); assert.equal(lp(25), 1);
  assert.ok(Math.abs(lp(26) - 1.4) < 0.02, `level 26: x${lp(26).toFixed(2)}`);
  assert.ok(Math.abs(lp(30) - 3) < 0.02, `level 30: x${lp(30).toFixed(2)}`);
  // the mage's own step still starts at 10, the others' traits are as they were
  const m = hero('mage'); m.level = 20; const on = castRow(rules, m, 'fireball').mult; const keep = D.ranks.levelPower.classes.mage; D.ranks.levelPower.classes.mage = 0; const off = castRow(rules, m, 'fireball').mult; D.ranks.levelPower.classes.mage = keep;
  assert.ok(Math.abs(on / off - 2) < 0.02, `the mage at 20: x${(on / off).toFixed(2)}`);
  const b = hero('bard'); b.level = 30; assert.deepEqual(classTrait(D, b).mods, { maxHpPct: 68, armorPct: 84 });
});

test('a fall wears no gear: Deepmark has no repairs, so Oathwild\'s respawn takes no durability', async () => {
  const { wearOnRespawn } = await import('../../oathwild/js/rules/inventory.js');
  const c = hero('warrior');
  assert.ok(Object.values(c.gear || {}).some(Boolean), 'a new warrior wears something');
  for (let i = 0; i < 12; i++) wearOnRespawn(rules, c);
  for (const it of Object.values(c.gear || {})) if (it) assert.ok((it.durability ?? 100) === 100, `${it.name}: ${it.durability}`);
});

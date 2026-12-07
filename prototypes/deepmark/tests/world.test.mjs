// Deepmark round D4 — the world: the town's cellar and the fields' barrow, what opens what, the world map's data. Pure (node):
//   node --test prototypes/deepmark/tests/world.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { dungeonOf, placeOf, zoneState, actMap, zoneList } from '../js/rules/zones.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { afterDescent } from '../js/rules/journey.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = J('../../../dungeonkit/data/purposes.json'), TOWN = J('../data/town.json'), M = J('../../oathwild/data/monsters.json').monsters;
const { D } = await bootDeepmark({ seed: 7 });
const kit = { buildDungeon, validateDungeon, purposes };

test('Millbridge keeps its granary cellar (levels 1-3); the Mill Fields get a barrow of their own (levels 2-3), a different theme', () => {
  const cellar = dungeonOf(D, 'millbridge', 0), barrow = dungeonOf(D, 'mill-fields', 0);
  assert.equal(cellar.template, 'cellars'); assert.deepEqual(cellar.levels, [1, 3]);
  assert.equal(barrow.template, 'barrow'); assert.deepEqual(barrow.levels, [2, 3]);
  const T = D.themes.templates;
  assert.notEqual(T.barrow.theme, T.cellars.theme);
  assert.ok(Object.values(T.barrow.roster).flat().some(id => M[id]?.set?.family === 'undead' || /skeleton|ghoul|zombie/.test(id)), 'the barrow holds the dead');
  for (const id of [...Object.values(T.barrow.roster).flat(), T.barrow.boss, T.barrow.named]) assert.ok(M[id], `${id} is an Oathwild monster`);
  assert.equal(placeOf(D, 'millbridge').index, 0);
});

test('the barrow builds, passes the kit\'s eight checks for many seeds, its floors at 2 then 3, the boss strongest, its own air', () => {
  const row = dungeonOf(D, 'mill-fields', 0);
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const m = makeDungeon(D, kit, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep });
    assert.ok(validateDungeon(m.plan).ok, `seed ${seed}`);
    assert.deepEqual(m.brief.levels.map(l => l.monsterLevel), [2, 3]);
    const boss = m.brief.levels.at(-1).rooms.find(r => r.boss);
    assert.ok(boss && boss.boss.level === 4 && boss.boss.id === D.themes.templates.barrow.boss);
    assert.ok(m.brief.air?.fog && m.brief.air.fill, 'its own air');
    assert.ok(/Barrow|Mound/.test(m.plan.name), m.plan.name);
  }
});

test('the road is linear and rising: each zone opens only on the one before (a cleared dungeon or a slain named elite)', () => {
  const hero = { dm: { trip: {} } };
  assert.equal(zoneState(D, hero, 'mill-fields').state, 'open');
  const r = zoneState(D, hero, 'rookwood');
  assert.equal(r.state, 'closed'); assert.match(r.why, /barrow/);
  // clearing the granary cellar does not open it; clearing the barrow does
  hero.dm.trip.cleared = { millbridge: true };
  assert.equal(zoneState(D, hero, 'rookwood').state, 'closed');
  hero.dm.trip.cleared['mill-fields'] = true;
  assert.equal(zoneState(D, hero, 'rookwood').state, 'open');
  // round D5: Bleakmoor on Rookwood's caves, Cragpass on Bleakmoor's named elite, the Broken Keep on Cragpass's
  assert.equal(zoneState(D, hero, 'bleakmoor').state, 'closed');
  hero.dm.trip.cleared.rookwood = true;
  assert.equal(zoneState(D, hero, 'bleakmoor').state, 'open');
  assert.equal(zoneState(D, hero, 'cragpass').state, 'closed');
  hero.dm.trip.slain = { bleakmoor: 'Old Peat' };
  assert.equal(zoneState(D, hero, 'cragpass').state, 'open');
  assert.match(zoneState(D, hero, 'broken-keep').why, /rockfall/);
  hero.dm.trip.slain.cragpass = true;
  assert.equal(zoneState(D, hero, 'broken-keep').state, 'open');
  const L = zoneList(D);
  for (let i = 1; i < L.length; i++) assert.ok(L[i].levels[0] >= L[i - 1].levels[1] && L[i].levels[1] > L[i - 1].levels[1], `${L[i].id} rises`);
});

test('the world map: the town then every zone in order, each with its state, waystone and dungeons; cleared ones marked', () => {
  const hero = { dm: { trip: { waystones: ['millbridge', 'mill-fields'], cleared: { 'mill-fields': true } } } };
  const m = actMap(D, hero);
  assert.equal(m.hub.name, 'Millbridge');
  assert.deepEqual(m.zones.map(z => z.id), ['mill-fields', 'rookwood', 'bleakmoor', 'cragpass', 'broken-keep']);
  assert.ok(m.zones[0].waystone && !m.zones[1].waystone);
  assert.ok(m.zones[0].dungeons[0].cleared && !m.hub.dungeons[0].cleared);
  assert.equal(m.zones[1].state, 'open');
  assert.ok(!m.zones[1].dungeons[0].later, 'Rookwood\'s caves are open to go down (round D5)');
  assert.equal(m.zones[4].dungeons[0].template, 'brokenkeep');
  assert.ok(m.zones[4].dungeons[0].actBoss);
});

test('the reeve\'s task is the town\'s cellar only: clearing the barrow does not finish it', () => {
  const hero = { dm: { trip: { quests: { [TOWN.quest.id]: { state: 'active' } } } } };
  afterDescent(hero, TOWN, { cleared: true, owner: 'mill-fields' });
  assert.equal(hero.dm.trip.quests[TOWN.quest.id].state, 'active');
  afterDescent(hero, TOWN, { cleared: true, owner: 'millbridge' });
  assert.equal(hero.dm.trip.quests[TOWN.quest.id].state, 'done');
});

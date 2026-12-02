// C8 Skills (PLAN §3.15, §2.13, §2.14): the seven rows on the sim's own XP curve, perks waiting at 3 / 6 / 9, the Farm
// Level card's numbers, the earliest-day wait and the unlock list in words (never an id).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skillRows, waitingPerks, farmLevelView, gainLine, unlockWord, perkChangeLine, PERK_LEVELS } from '../../js/client/ui/skills.js';
import { skillLevel, SKILLS } from '../../js/sim/skills.js';
import { loadData } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;

test('seven skill rows in order, levels and XP from the sim curve', () => {
  const me = { skills: { farming: { level: 3, xp: 290 }, fishing: { xp: 140 } } };
  const rows = skillRows(data, me);
  assert.deepEqual(rows.map(r => r.id), SKILLS);
  assert.equal(rows.length, 7);
  const f = rows[0];
  assert.equal(f.level, 3);
  const lv = skillLevel(290, data);
  assert.equal(f.into, lv.into); assert.equal(f.need, lv.need);
  assert.equal(rows.find(r => r.id === 'fishing').level, skillLevel(140, data).level);
  for (const r of rows) { assert.ok(!RAW.test(r.name), r.name); assert.ok(r.into >= 0 && r.into <= r.need || r.max); }
});

test('perks: a reached 3 / 6 / 9 with nothing chosen is waiting; a chosen one is not; the sim list wins', () => {
  const me = { skills: { farming: { level: 6, xp: 1000, perks: { 3: 'market_eye' } } } };
  const rows = skillRows(data, me);
  const farm = rows.find(r => r.id === 'farming');
  assert.deepEqual(farm.perks.map(p => p.at), PERK_LEVELS);
  assert.equal(farm.perks[0].state, 'chosen');
  assert.equal(farm.perks[1].state, data.skills.farming.perks['6']?.length ? 'waiting' : 'later');
  assert.equal(farm.perks[2].state, 'later');
  const w = waitingPerks(data, me);
  assert.ok(w.every(p => p.options.length === 2));
  assert.ok(!w.some(p => p.skill === 'farming' && p.level === 3));
  const simList = [{ skill: 'fishing', level: 3, options: ['steady_hands', 'patient'] }];
  assert.deepEqual(waitingPerks(data, { perkWaiting: simList }), simList);
});

test('every-level gain is a sentence from the number', () => {
  assert.match(gainLine({ perLevel: { qualityScore: 1.5 } }), /\+1\.5 crop quality score/);
  assert.match(gainLine({ perLevel: { reelSpeed: 0.02 } }), /reel speed \+2%/);
  assert.equal(gainLine({ perLevel: { someUnknownKey: 3 } }), '', 'an unknown key is left out, never printed raw');
  for (const r of skillRows(data, {})) assert.ok(!RAW.test(r.gain), r.gain);
});

test('Farm Level card: points into the level, the wait for the earliest day, the unlocks in words', () => {
  const fl = farmLevelView(data, { level: 2, points: 410, next: 400 }, { year: 1, season: 'spring', day: 5 });
  assert.equal(fl.level, 2);
  assert.equal(fl.nextLevel, 3, 'the sim says a next level exists even before its data row');
  if (data['farm-level']['3']) {
    assert.deepEqual(fl.waitDay, data['farm-level']['3'].earliest, 'the points are there, the day is not');
    assert.ok(fl.opens.length > 0);
    for (const o of fl.opens) assert.ok(!RAW.test(o), o);
  }
  const ok = farmLevelView(data, { level: 1, points: 100 }, { year: 1, season: 'spring', day: 9 });
  assert.equal(ok.waitDay, null, 'not enough points: no date promised');
  assert.equal(ok.into, 100);
  assert.equal(ok.need, data['farm-level']['2'].points);
  assert.equal(unlockWord('forage_map', data), 'foraging spots on the map');
  assert.ok(!RAW.test(unlockWord('lettuce_seed', data)));
  assert.match(perkChangeLine({ state: { v: { stateLayer: { open: ['library_shelf'] } } } }), /1,000 coins/);
});

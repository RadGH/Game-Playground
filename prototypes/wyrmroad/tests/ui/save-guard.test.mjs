// R3.8 (lead 2026-12-16): an out-of-date page must never cost a player their heroes. The live R2 page reads a
// version-3 save as "no heroes" (its upgradeSave → freshSave) and may write that empty save back; this code keeps a
// second copy (KEEP_KEY) that old code never touches and brings it back. And from now on a save from a LATER version is
// never written over: the page loads read-only. Run: node --test prototypes/wyrmroad/tests/ui/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../../tools/botrun.mjs';

const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() };
const data = loadData();
const S = await import('../../js/save.js');

function twoHeroes() {
  const s = S.freshSave();
  s.heroes.push(S.newHero(data, { name: 'Wren', cls: 'warden' }), S.newHero(data, { name: 'Ash', cls: 'duelist' }));
  s.lastHero = s.heroes[0].id;
  return s;
}

test('an old tab writes "no heroes" over the main save: the keep copy brings them back (and says so)', () => {
  store.clear();
  const save = twoHeroes();
  assert.ok(S.writeSave(save));
  assert.equal(store.get(S.KEEP_KEY), store.get(S.SAVE_KEY), 'every write keeps a second copy');
  // what the live R2 page does with a version-3 save: freshSave() → { v: 2, heroes: [] }, then writeSave stamps "now"
  store.set(S.SAVE_KEY, JSON.stringify({ v: 2, playedAt: Date.now() + 60000, heroes: [], lastHero: null }));
  const info = S.loadSaveInfo(data);
  assert.equal(info.from, 'keep'); assert.equal(info.restored, true); assert.equal(info.newer, false);
  assert.deepEqual(info.save.heroes.map(h => h.name), ['Wren', 'Ash']);
  // the next write puts the main copy right again
  S.writeSave(info.save, false);
  assert.equal(JSON.parse(store.get(S.SAVE_KEY)).heroes.length, 2);
  // a missing or broken main save comes back too
  store.delete(S.SAVE_KEY); assert.equal(S.loadSaveInfo(data).save.heroes.length, 2);
  store.set(S.SAVE_KEY, '{broken'); assert.equal(S.loadSaveInfo(data).save.heroes.length, 2);
});

test('an old tab that really played (same heroes, saved later) wins over the keep copy, through the gear step', () => {
  store.clear();
  const save = twoHeroes(); S.writeSave(save);
  const played = JSON.parse(store.get(S.SAVE_KEY)); played.v = 2; played.playedAt = Date.now() + 60000; played.heroes[0].gold = 999;
  played.heroes[0].gear = { chest: { uid: 'c', base: 'homespun_warden_chest', rarity: 'fine', bonus: [] } };
  store.set(S.SAVE_KEY, JSON.stringify(played));
  const info = S.loadSaveInfo(data);
  assert.equal(info.from, 'main'); assert.equal(info.restored, false);
  assert.equal(info.save.heroes[0].gold, 999); assert.equal(info.save.heroes[0].gear.armour.base, 'homespun_warden_armour');
});

test('a save from a later version is never written over: read-only, nothing loaded, nothing written', () => {
  store.clear();
  const future = JSON.stringify({ v: S.SAVE_VERSION + 1, playedAt: 5, heroes: [{ id: 'x', name: 'Future', cls: 'warden', newField: 1 }] });
  store.set(S.SAVE_KEY, future);
  const info = S.loadSaveInfo(data);
  assert.equal(info.newer, true); assert.equal(info.save.heroes.length, 0);
  assert.equal(S.writeSave(twoHeroes()), false, 'the write is refused');
  assert.equal(store.get(S.SAVE_KEY), future, 'the newer save is untouched');
  assert.equal(store.has(S.KEEP_KEY), false, 'and no keep copy is written either');
  S.keepMatchesMain(); assert.equal(store.has(S.KEEP_KEY), false);
  // only the keep copy is newer (the main key was cleared): still read-only
  store.clear(); store.set(S.KEEP_KEY, future); assert.equal(S.loadSaveInfo(data).newer, true);
});

test('the account copy may replace this device quietly only when it loses no heroes; an empty one never becomes the keep copy', () => {
  store.clear();
  const two = JSON.stringify(twoHeroes()), none = JSON.stringify({ v: 2, playedAt: 9e12, heroes: [] });
  assert.equal(S.acceptCloud({ save: none }, { save: two }), false, 'no heroes over two: ask instead');
  assert.equal(S.acceptCloud({ save: two }, { save: none }), true);
  assert.equal(S.acceptCloud({ save: two }, { save: two }), true);
  // a download wrote an empty save into the main key (the player picked it, or an old page uploaded it): the keep
  // copy keeps the heroes, so the next load brings them back
  store.set(S.KEEP_KEY, two); store.set(S.SAVE_KEY, none); S.keepMatchesMain();
  assert.equal(store.get(S.KEEP_KEY), two);
  assert.equal(S.loadSaveInfo(data).save.heroes.length, 2);
  // a real account copy with heroes becomes the keep copy (a choice made on another device stands)
  const one = JSON.parse(two); one.heroes.pop(); one.playedAt = Date.now() + 1e6; store.set(S.SAVE_KEY, JSON.stringify(one)); S.keepMatchesMain();
  assert.equal(JSON.parse(store.get(S.KEEP_KEY)).heroes.length, 1);
  assert.equal(S.loadSaveInfo(data).save.heroes.length, 1);
});

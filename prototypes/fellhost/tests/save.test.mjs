// The save: every field of the company and the world survives save → load (the real save calls), broken saves are
// refused, and the cloud conflict kit's describe() gives real stats and never invents a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, rngOf } from './helpers.mjs';
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i], get length() { return store.size; } };
const { makeSave, writeSave, loadSave, parseSave, describeSaves, SAVE_KEY, loadSettings, writeSettings, DEFAULT_SETTINGS } = await import('../js/save.js');
const { newWorld, advance, worldMap } = await import('../js/sim/overworld.js');
const { newCompany, applyBattle, recruit } = await import('../js/sim/company.js');

test('save → load round-trips every field of a played company and world', async () => {
  const { T, troops, W } = await setup();
  const c = newCompany({ name: 'Brenna', cls: 'warrior', banner: 'calder', T });
  const st = newWorld(42, W), map = worldMap(42, W);
  recruit(c, st, map.towns[0], 12, troops, T);
  c.roster.bowman = { n: 9, wounded: 3, xp: 41.5 }; c.hero.mount = false;
  applyBattle(c, { won: true, field: { militia: 30 }, fallen: { militia: 4 }, foesBeaten: 22, loot: [{ id: 'x1', name: 'Steel Chain Legs', rarity: 'magic', slot: 'legs', level: 4 }] }, troops, T, rngOf(3));
  for (let k = 0; k < 30; k++) advance(st, map, W, 0.5, { strength: 50, T, size: 40, troops });
  st.recruitsTaken = { [map.towns[0].id]: { day: st.day, n: 12 } };
  const at = 1765000000000;
  writeSave(makeSave(c, st, at));
  const back = loadSave();
  assert.deepEqual(back.company, c, 'company: every field');
  assert.deepEqual(back.world, st, 'world: clock, token, bands, rng, recruits taken');
  assert.equal(back.playedAt, at);
  assert.ok(store.has(SAVE_KEY));
  // the world plays on the same from the loaded copy
  const a = structuredClone(st), b = back.world;
  advance(a, map, W, 5, { strength: 50, T, size: 40, troops }); advance(b, map, W, 5, { strength: 50, T, size: 40, troops });
  assert.deepEqual(a, b);
});

test('broken or foreign saves are refused, not half-loaded', () => {
  for (const bad of [null, '', '{', '{"v":99}', '{"v":1,"company":{},"world":{}}', 'null']) assert.equal(parseSave(bad), null, String(bad));
});

test('describe(): stats lines and the game’s own played time; unknown time is never made up', async () => {
  const { T, W } = await setup();
  const c = newCompany({ name: 'Osric', cls: 'stormcaller', T }), st = newWorld(5, W);
  const d = describeSaves({ save: JSON.stringify(makeSave(c, st, 1765000000000)) });
  assert.equal(d.playedAt, 1765000000000);
  assert.ok(d.lines.some(l => /Osric/.test(l)) && d.lines.some(l => /Day 1/.test(l)) && d.lines.some(l => /troops/.test(l)));
  const none = describeSaves({});
  assert.equal(none.playedAt, null); assert.ok(none.lines.length);
  const old = JSON.parse(JSON.stringify(makeSave(c, st, 1))); delete old.playedAt;
  assert.equal(describeSaves({ save: JSON.stringify(old) }).playedAt, null);
  assert.equal(describeSaves({ save: '{broken' }).playedAt, null);
});

test('settings stick per device', () => {
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
  writeSettings({ ...DEFAULT_SETTINGS, shake: false, quality: 'phone' });
  assert.equal(loadSettings().shake, false); assert.equal(loadSettings().quality, 'phone');
});

// The save: versioned, every field round-trips (lessons rule 36), export / import, migration hooks, old saves keep loading.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, loadData, knob } from './helpers.mjs';
import { newWorld, newPlayer } from '../js/sim/world.js';
import { busyWorld } from './fixtures/busy-world.mjs';
import { SAVE_FORMAT, SAVE_VERSION, SAVED_KEYS, PLAYER_KEYS, toSave, fromSave, exportSave, importSave, migrate, SaveError } from '../js/sim/save.js';

const data = loadData();

test('the save carries every state and player field (lists kept in step with world.js)', () => {
  const fresh = newWorld(data, { seed: 1 });
  assert.deepEqual([...SAVED_KEYS].sort(), Object.keys(fresh).sort());
  assert.deepEqual([...PLAYER_KEYS].sort(), Object.keys(newPlayer(data, 'x', 'X')).sort());
});

test('the busy world really has every field away from its fresh value', () => {
  const s = busyWorld().state, fresh = newWorld(data, { seed: 1 });
  for (const k of SAVED_KEYS) assert.notDeepEqual(s[k], fresh[k], `state.${k} is still fresh`);
  const p = s.players.p1, f = newPlayer(data, 'x', 'X', [0, 0, 0]);
  for (const k of PLAYER_KEYS) if (k !== 'dead' && k !== 'respawnAt') assert.notDeepEqual(p[k], f[k], `player.${k} is still fresh`);
  assert.equal(s.players.p2.dead, true);
  assert.ok(s.players.p2.respawnAt > 0);
  assert.ok(s.players.p1.returning && s.sacks.length && s.drops.length && s.felled.length && Object.keys(s.trees).length && Object.keys(s.piles).length);
});

test('round trip through export and import gives back every field exactly', () => {
  const s = busyWorld().state;
  const text = exportSave(s, { savedAt: 1765500000000 });
  const back = importSave(data, text);
  const expected = structuredClone(s);
  expected.clock.lastRealTime = 1765500000000;
  assert.deepEqual(back, expected);
  // and the loaded world plays on the same as the one that was saved
  const run = setup();
  const a = run.sim.apply(expected, { type: 'tick', now: s.clock.now + 10000 });
  const b = run.sim.apply(back, { type: 'tick', now: s.clock.now + 10000 });
  assert.deepEqual(a, b);
});

test('the death setting is saved both ways', () => {
  for (const on of [false, true]) {
    const s = setup({ settings: { dropGoodsOnDeath: on } }).state;
    assert.equal(importSave(data, exportSave(s, { savedAt: 1 })).world.settings.dropGoodsOnDeath, on);
  }
});

test('the save envelope says what it is', () => {
  const save = toSave(setup().state, { savedAt: 42 });
  assert.equal(save.format, SAVE_FORMAT);
  assert.equal(save.version, SAVE_VERSION);
  assert.equal(save.savedAt, 42);
  assert.equal(save.state.clock.lastRealTime, 42);
});

test('import refuses files that are not saves, broken saves and saves from a newer game', () => {
  const code = fn => { try { fn(); return null; } catch (e) { assert.ok(e instanceof SaveError); return e.code; } };
  assert.equal(code(() => importSave(data, 'not json')), 'notASave');
  assert.equal(code(() => importSave(data, '{"format":"other"}')), 'notASave');
  assert.equal(code(() => importSave(data, JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION + 1, state: {} }))), 'tooNew');
  assert.equal(code(() => importSave(data, JSON.stringify({ format: SAVE_FORMAT, state: {} }))), 'broken');
  assert.equal(code(() => importSave(data, JSON.stringify({ format: SAVE_FORMAT, version: 1, state: { world: {} } }))), 'broken');
});

test('migration hooks lift a save one version at a time; a missing step is an error', () => {
  const save = toSave(setup().state, { savedAt: 1 });
  const seen = [];
  const migrations = { 1: s => { seen.push(1); s.state.extra = 'a'; }, 2: s => { seen.push(2); s.state.extra += 'b'; } };
  migrate(save, migrations, 3);
  assert.deepEqual(seen, [1, 2]);
  assert.equal(save.version, 3);
  assert.equal(save.state.extra, 'ab');
  assert.throws(() => migrate(toSave(setup().state), {}, 2), e => e.code === 'noMigration');
});

test('a save missing newer fields loads with their defaults; a bag never shrinks, and grows with the tuned size', () => {
  const save = toSave(setup().state, { savedAt: 1 });
  delete save.state.sacks;
  delete save.state.players.p1.pins;
  save.state.players.p1.bag = save.state.players.p1.bag.slice(0, 15);
  const s = fromSave(data, save);
  assert.deepEqual(s.sacks, []);
  assert.deepEqual(s.players.p1.pins, []);
  assert.equal(s.players.p1.bag.length, 20);
  const big = toSave(setup({ data: knob(data, { 'bag.slots': 30 }) }).state, { savedAt: 1 });
  assert.equal(fromSave(data, big).players.p1.bag.length, 30);
});

test('the first real save (tests/fixtures/save-v1.json, never regenerated) still loads', () => {
  const text = readFileSync(new URL('./fixtures/save-v1.json', import.meta.url), 'utf8');
  const s = importSave(data, text);
  assert.equal(s.world.name, 'Ridge Claim');
  assert.equal(s.world.settings.dropGoodsOnDeath, true);
  assert.equal(s.players.p1.bed.id, 'bed-1');
  assert.ok(s.sacks.length >= 1);
});

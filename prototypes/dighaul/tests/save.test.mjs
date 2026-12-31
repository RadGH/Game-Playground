// Saves that are damaged or will not write: the game still starts, the old save is kept, nothing is lost quietly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim } from './helpers.mjs';
import { createSaves, createSaveWarning, GAME_KEY, DAMAGED_KEY } from '../js/save.js';

function mem() {
  const m = new Map(), s = { full: false, m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (s.full) throw new Error('full'); m.set(k, String(v)); }, removeItem: k => m.delete(k) };
  return s;
}
const trial = g => { newSim({ save: structuredClone(g) }).step(); };

test('a good save loads and stays where it is', () => {
  const store = mem(), saves = createSaves(store); saves.writeGame(newSim().serialize());
  const r = saves.loadGame(trial); assert.ok(r.game); assert.equal(r.damaged, false); assert.equal(store.m.has(DAMAGED_KEY), false);
});

test('damaged JSON and a wrong shape are set aside, and a new game can be saved', () => {
  const good = newSim().serialize();
  for (const raw of ['{"v":2,"tile', '{"hello":1}', '7', JSON.stringify({ ...good, tile: '!!not packed!!' }), JSON.stringify({ ...good, falls: {} })]) {
    const store = mem(), saves = createSaves(store); store.m.set(GAME_KEY, raw);
    const r = saves.loadGame(trial); assert.deepEqual([r.damaged, r.kept], [true, true], `case ${raw.length}`);
    assert.equal(store.m.get(DAMAGED_KEY), raw); assert.equal(store.m.has(GAME_KEY), false);
    assert.equal(saves.writeGame(good), true); assert.equal(store.m.get(DAMAGED_KEY), raw);
  }
});

test('a damaged save that cannot be copied is not written over', () => {
  const store = mem(), saves = createSaves(store); store.m.set(GAME_KEY, 'broken'); store.full = true;
  assert.equal(saves.loadGame(trial).kept, false);
  assert.equal(saves.writeGame(newSim().serialize()), false); saves.clearGame(); assert.equal(store.m.get(GAME_KEY), 'broken');
  store.full = false; assert.equal(saves.writeGame(newSim().serialize()), true); assert.equal(store.m.get(DAMAGED_KEY), 'broken');
});

test('a failed write is told once, the game is still offered, and a later save resets the warning', () => {
  const store = mem(), saves = createSaves(store), warn = createSaveWarning(), g = newSim().serialize();
  store.full = true;
  assert.equal(warn(saves.writeGame(g), false), false, 'not used up while hidden');
  assert.equal(warn(saves.writeGame(g)), true); assert.equal(warn(saves.writeGame(g)), false);
  assert.equal(saves.game(), g, 'still there to continue');
  store.full = false; assert.equal(warn(saves.writeGame(g)), false); assert.deepEqual(saves.game(), g);
  store.full = true; assert.equal(warn(saves.writeGame(g)), true);
});

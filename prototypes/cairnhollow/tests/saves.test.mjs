// Saves that will not write (storage full or blocked) or cannot be read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSaves, createSaveWarning } from '../js/client/saves.js';

function mem() {
  const m = new Map(), s = { full: false, m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (s.full) throw new Error('full'); m.set(k, String(v)); }, removeItem: k => m.delete(k) };
  return s;
}

test('damaged save data does not throw', () => {
  const store = mem(), saves = createSaves(store);
  store.m.set('cairnhollow.save.a', '{"v":'); assert.equal(saves.read('a'), null);
  store.m.set('cairnhollow.saves', 'nonsense'); assert.deepEqual(saves.list(), []);
});

test('a failed write is told once, stays loadable, and a later save resets the warning', () => {
  const store = mem(), saves = createSaves(store), warn = createSaveWarning();
  const slot = saves.newSlot('Home'); assert.equal(saves.write(slot, { day: 1 }, { day: 1 }), true);
  store.full = true;
  assert.equal(warn(saves.write(slot, { day: 2 }, { day: 2 }), false), false, 'not used up while hidden');
  assert.equal(warn(saves.write(slot, { day: 3 }, { day: 3 })), true); assert.equal(warn(saves.write(slot, { day: 4 }, { day: 4 })), false);
  assert.equal(saves.read(slot).day, 4); assert.equal(saves.latest().day, 4); assert.equal(saves.list().length, 1);
  store.full = false; assert.equal(warn(saves.write(slot, { day: 5 }, { day: 5 })), false);
  assert.equal(createSaves(store).read(slot).day, 5);
  store.full = true; assert.equal(warn(saves.write(slot, { day: 6 }, { day: 6 })), true);
});

test('with storage blocked from the start the settlement is still listed', () => {
  const store = mem(), saves = createSaves(store); store.full = true;
  const slot = saves.newSlot('Home'); assert.equal(saves.write(slot, { day: 1 }, { name: 'Home' }), false);
  assert.equal(saves.latest().slot, slot); saves.remove(slot); assert.deepEqual(saves.list(), []);
});

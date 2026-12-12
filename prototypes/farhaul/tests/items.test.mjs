// Items, display names and stack limits (design §5.4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, knob } from './helpers.mjs';
import { allItemIds, itemOf, displayName, stackMax, isGood, beltSlotOf, KIND_ORDER } from '../js/sim/items.js';

const data = loadData();

test('every item has a player-facing name and a known kind', () => {
  for (const id of allItemIds(data)) {
    const it = itemOf(data, id);
    assert.ok(it.name && !it.name.includes('_'), `${id} name`);
    assert.ok(it.plural && !it.plural.includes('_'), `${id} plural`);
    assert.ok(KIND_ORDER.includes(it.kind), `${id} kind ${it.kind}`);
  }
});

test('display names: singular, plural, and never a code name for an unknown id', () => {
  assert.equal(displayName(data, 'log'), 'Log');
  assert.equal(displayName(data, 'log', 3), 'Logs');
  assert.equal(displayName(data, 'iron_ore', 10), 'Iron Ore');
  assert.equal(displayName(data, 'no_such_thing'), 'Unknown item');
  assert.equal(displayName(data, '__proto__'), 'Unknown item');
});

test('stack sizes follow the design: raw and refined 50, parts and rare 20, ammo 100, gear 1', () => {
  assert.equal(stackMax(data, 'log'), 50);
  assert.equal(stackMax(data, 'iron_bar'), 50);
  assert.equal(stackMax(data, 'fittings'), 20);
  assert.equal(stackMax(data, 'lumite'), 20);
  assert.equal(stackMax(data, 'bolts'), 100);
  for (const id of ['hand_axe', 'machete', 'work_suit', 'backpack_frame']) assert.equal(stackMax(data, id), 1, id);
  assert.equal(stackMax(data, 'nope'), 0);
});

test('stack sizes are read from tuning every time (knob moved to an odd value)', () => {
  assert.equal(stackMax(knob(data, { 'stack.raw': 35 }), 'log'), 35);
  assert.equal(stackMax(knob(data, { 'stack.part': 7 }), 'gear_set'), 7);
});

test('goods vs gear, and every tool has a belt slot', () => {
  assert.ok(isGood(data, 'log') && isGood(data, 'plank') && isGood(data, 'fittings') && isGood(data, 'lumite'));
  assert.ok(!isGood(data, 'hand_axe') && !isGood(data, 'machete') && !isGood(data, 'bolts') && !isGood(data, 'work_suit'));
  for (const id of allItemIds(data)) if (itemOf(data, id).kind === 'tool') assert.ok(beltSlotOf(data, id), id);
});

test('the start kit names real items in the right belt slots', () => {
  const start = data.items.start;
  for (const [slot, id] of Object.entries(start.belt)) if (id) assert.equal(beltSlotOf(data, id), slot);
  assert.equal(itemOf(data, start.outfit).kind, 'outfit');
  assert.equal(itemOf(data, start.weapons.melee).slot, 'melee');
  for (const p of Object.values(data.items.piles)) assert.ok(itemOf(data, p.item));
});

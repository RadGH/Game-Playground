// The 20-slot bag, containers and the tool belt (design §5.4), as helpers and through the sim's commands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, knob, setup, ofType, refusal } from './helpers.mjs';
import { newSlots, add, remove, count, free, room, split, moveSlot, quickMove, sortSlots } from '../js/sim/bag.js';
import { addContainer } from '../js/sim/world.js';

const data = loadData();

test('add tops up existing stacks before using empty slots, and returns what did not fit', () => {
  const s = newSlots(3);
  s[2] = { item: 'log', n: 45 };
  assert.equal(add(data, s, 'log', 10), 0);
  assert.deepEqual(s, [{ item: 'log', n: 5 }, null, { item: 'log', n: 50 }]);
  assert.equal(add(data, s, 'log', 200), 200 - 45 - 50);
  assert.equal(count(s, 'log'), 150);
  assert.equal(free(s), 0);
  assert.equal(add(data, s, 'stone', 1), 1);
  assert.equal(add(data, newSlots(2), 'not_an_item', 3), 3);
});

test('room counts space in matching stacks and empty slots only', () => {
  const s = newSlots(3);
  s[0] = { item: 'log', n: 20 }; s[1] = { item: 'stone', n: 50 };
  assert.equal(room(data, s, 'log'), 30 + 50);
  assert.equal(room(data, s, 'stone'), 50);
  assert.equal(room(data, s, 'hand_axe'), 1);
});

test('remove is all-or-nothing and empties the smallest stacks first', () => {
  const s = [{ item: 'log', n: 50 }, { item: 'log', n: 3 }, { item: 'stone', n: 4 }];
  assert.equal(remove(s, 'log', 60), false);
  assert.equal(count(s, 'log'), 53);
  assert.equal(remove(s, 'log', 5), true);
  assert.deepEqual(s, [{ item: 'log', n: 48 }, null, { item: 'stone', n: 4 }]);
  assert.equal(remove(s, 'stone', 4), true);
  assert.equal(s[2], null);
});

test('split: half by default, a chosen amount, and its edge cases', () => {
  const s = newSlots(3);
  s[1] = { item: 'plank', n: 9 };
  assert.deepEqual(split(data, s, 1), { ok: true, to: 0 });
  assert.deepEqual(s.slice(0, 2), [{ item: 'plank', n: 4 }, { item: 'plank', n: 5 }]);
  assert.equal(split(data, s, 1, 4).ok, true);
  assert.deepEqual(s, [{ item: 'plank', n: 4 }, { item: 'plank', n: 1 }, { item: 'plank', n: 4 }]);
  assert.equal(split(data, s, 1).reason, 'cannotSplit');            // a single item
  assert.equal(split(data, s, 0).reason, 'containerFull');          // no empty slot
  assert.equal(split(data, [{ item: 'log', n: 4 }, null], 0, 4).reason, 'badAmount');
  assert.equal(split(data, [{ item: 'log', n: 4 }, null], 0, 0).reason, 'badAmount');
  assert.equal(split(data, [null, null], 0).reason, 'emptySlot');
  assert.equal(split(data, [null], 5).reason, 'emptySlot');
});

test('moveSlot: into an empty slot, a part stack, merging, merge into a full stack, swapping', () => {
  const a = [{ item: 'log', n: 30 }, { item: 'stone', n: 5 }, null];
  const b = [{ item: 'log', n: 40 }, null];
  assert.deepEqual(moveSlot(data, a, 0, a, 2, 10), { ok: true, moved: 10 });   // part of a stack to an empty slot
  assert.deepEqual(a[0], { item: 'log', n: 20 });
  assert.deepEqual(moveSlot(data, a, 0, b, 0), { ok: true, moved: 10 });       // merge stops at the stack size
  assert.deepEqual(a[0], { item: 'log', n: 10 });
  assert.deepEqual(b[0], { item: 'log', n: 50 });
  assert.equal(moveSlot(data, a, 0, b, 0).reason, 'stackFull');
  assert.equal(moveSlot(data, a, 1, a, 0, 2).reason, 'slotTaken');            // part of a stack can't swap
  assert.equal(moveSlot(data, a, 1, a, 0).swapped, true);                     // whole stacks swap
  assert.deepEqual(a.slice(0, 2), [{ item: 'stone', n: 5 }, { item: 'log', n: 10 }]);
  assert.deepEqual(moveSlot(data, a, 0, a, 0), { ok: true, moved: 0 });       // onto itself: nothing
  assert.equal(moveSlot(data, a, 9, a, 0).reason, 'badSlot');
  assert.equal(moveSlot(data, b, 1, b, 0).reason, 'emptySlot');
  assert.equal(moveSlot(data, a, 0, a, 2, 6).reason, 'badAmount');
  assert.equal(count(a, 'log') + count(b, 'log'), 10 + 10 + 50);              // nothing made or lost
});

test('quickMove sends what fits and leaves the rest', () => {
  const from = [{ item: 'log', n: 50 }];
  const to = [{ item: 'log', n: 30 }, { item: 'stone', n: 1 }];
  assert.equal(quickMove(data, from, 0, to), 20);
  assert.deepEqual(from[0], { item: 'log', n: 30 });
  assert.equal(quickMove(data, from, 0, to), 0);
});

test('sort merges stacks and orders tools before goods, then by name', () => {
  const s = [{ item: 'stone', n: 10 }, null, { item: 'log', n: 30 }, { item: 'steel_axe', n: 1 }, { item: 'log', n: 30 }, { item: 'stone', n: 5 }];
  assert.equal(sortSlots(data, s), true);
  assert.deepEqual(s, [{ item: 'steel_axe', n: 1 }, { item: 'log', n: 50 }, { item: 'log', n: 10 }, { item: 'stone', n: 15 }, null, null]);
});

test('sort refuses (and changes nothing) when a smaller stack size would need more slots', () => {
  const small = knob(data, { 'stack.raw': 10 });
  const s = [{ item: 'log', n: 50 }, { item: 'stone', n: 3 }];
  const before = structuredClone(s);
  assert.equal(sortSlots(small, s), false);
  assert.deepEqual(s, before);
});

test('the bag starts with 20 slots and the belt holds the start tools, not the bag', () => {
  const run = setup();
  assert.equal(run.p.bag.length, 20);
  assert.equal(free(run.p.bag), 20);
  assert.deepEqual(run.p.belt, { axe: 'hand_axe', pick: 'hand_pick', scanner: 'scanner', builder: 'builder', repair: null });
  assert.equal(setup({ data: knob(data, { 'bag.slots': 25 }) }).p.bag.length, 25);
});

test('commands: move, split, sort and drop in the bag', () => {
  const run = setup();
  run.do('grant', { item: 'plank', n: 70 });
  assert.deepEqual(run.p.bag.slice(0, 2), [{ item: 'plank', n: 50 }, { item: 'plank', n: 20 }]);
  run.do('bagMove', { from: { c: 'bag', i: 1 }, to: { c: 'bag', i: 7 } });
  assert.deepEqual(run.p.bag[7], { item: 'plank', n: 20 });
  run.do('bagSplit', { c: 'bag', i: 7, n: 5 });
  assert.deepEqual(run.p.bag[1], { item: 'plank', n: 5 });
  run.do('bagSort', { c: 'bag' });
  assert.deepEqual(run.p.bag.slice(0, 3), [{ item: 'plank', n: 50 }, { item: 'plank', n: 20 }, null]);
  const ev = run.do('bagDrop', { i: 1, n: 8 });
  assert.equal(ofType(ev, 'dropped')[0].drop.n, 8);
  assert.equal(count(run.p.bag, 'plank'), 62);
  assert.equal(refusal(run.do('bagDrop', { i: 19 })), 'emptySlot');
  assert.equal(refusal(run.do('bagMove', { from: { c: 'bag', i: 0 }, to: { c: 'bag', i: 99 } })), 'badSlot');
  assert.equal(refusal(run.do('bagSplit', { c: 'nowhere', i: 0 })), 'noContainer');
});

test('a full bag overflows to the ground: a pickup leaves the rest lying there, a grant drops it at your feet', () => {
  const run = setup();
  run.do('grant', { item: 'stone', n: 50 * 19 + 45 });   // 19 full stacks and 45 in the last slot
  run.state.drops.push({ id: 'dx', item: 'stone', n: 12, at: [1, 0, 0] });
  const ev = run.do('pickup', { drop: 'dx' });
  assert.equal(ofType(ev, 'picked')[0].n, 5);
  assert.equal(ofType(ev, 'bagFull')[0].left, 7);
  assert.equal(run.state.drops.find(d => d.id === 'dx').n, 7);
  assert.equal(refusal(run.do('pickup', { drop: 'dx' })), 'bagFull');
  const g = run.do('grant', { item: 'log', n: 3 });
  assert.equal(ofType(g, 'granted')[0].n, 0);
  assert.equal(ofType(g, 'dropped')[0].drop.n, 3);
  assert.ok(run.state.drops.some(d => d.item === 'log' && d.n === 3));
});

test('pickup: only within reach, and a picked drop is gone', () => {
  const run = setup();
  run.state.drops.push({ id: 'far', item: 'log', n: 2, at: [3.5, 0, 0] }, { id: 'near', item: 'log', n: 2, at: [2.9, 0, 0] });
  assert.equal(refusal(run.do('pickup', { drop: 'far' })), 'tooFar');
  assert.equal(ofType(run.do('pickup', { drop: 'near' }), 'picked')[0].n, 2);
  assert.equal(refusal(run.do('pickup', { drop: 'near' })), 'gone');
  assert.equal(count(run.p.bag, 'log'), 2);
});

test('moving goods to and from a crate needs you within reach of it', () => {
  const run = setup();
  const crate = addContainer(run.state, run.data, { at: [3, 0, 0], size: 12 });
  run.do('grant', { item: 'log', n: 60 });
  run.do('bagQuickMove', { from: { c: 'bag', i: 0 }, to: crate });
  assert.equal(count(run.state.containers[crate].slots, 'log'), 50);
  run.do('bagMove', { from: { c: crate, i: 0 }, to: { c: 'bag', i: 5 }, n: 15 });
  assert.equal(count(run.p.bag, 'log'), 25);
  run.do('move', { at: [20, 0, 0] });
  assert.equal(refusal(run.do('bagMove', { from: { c: crate, i: 0 }, to: { c: 'bag', i: 6 } })), 'tooFar');
  assert.equal(count(run.state.containers[crate].slots, 'log'), 35);
});

test('tool belt: a found tool fills an empty belt slot, swapping puts the old tool in its bag slot', () => {
  const run = setup();
  run.do('grant', { item: 'repair_kit' });
  assert.equal(run.p.belt.repair, 'repair_kit');
  assert.equal(free(run.p.bag), 20);
  run.do('grant', { item: 'steel_axe' });           // the axe slot is taken: into the bag
  const i = run.p.bag.findIndex(s => s?.item === 'steel_axe');
  run.do('beltSwap', { i });
  assert.equal(run.p.belt.axe, 'steel_axe');
  assert.deepEqual(run.p.bag[i], { item: 'hand_axe', n: 1 });
  run.do('grant', { item: 'log', n: 1 });
  assert.equal(refusal(run.do('beltSwap', { i: run.p.bag.findIndex(s => s?.item === 'log') })), 'notATool');
  run.do('beltSelect', { slot: 'pick' });
  assert.equal(run.p.held, 'pick');
  assert.equal(refusal(run.do('beltSelect', { slot: 'hat' })), 'badSlot');
});

test('grant only works in a debug world', () => {
  const run = setup({ debug: false });
  assert.equal(refusal(run.do('grant', { item: 'log', n: 5 })), 'notAllowed');
  assert.equal(count(run.p.bag, 'log'), 0);
});

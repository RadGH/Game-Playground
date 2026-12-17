// Choosing units on the screen (js/client/select.js): tap picks the nearest body within reach (its whole height),
// a dragged box takes everyone in it, Shift adds, Ctrl toggles, double tap takes the same kind, the bar's summary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickAt, inBox, applyPick, sameKind, summary } from '../js/client/select.js';

const pts = [
  { id: 1, kind: 'worker', x: 100, y: 200, top: 160, depth: 50 },
  { id: 2, kind: 'worker', x: 130, y: 205, top: 165, depth: 49 },
  { id: 3, kind: 'spearman', x: 300, y: 400, top: 350, depth: 30 },
];

test('a tap picks the nearest body within reach, measured to its upright line', () => {
  assert.equal(pickAt(pts, 102, 198, 20).id, 1);
  assert.equal(pickAt(pts, 101, 170, 20).id, 1, 'tapping the chest picks it');
  assert.equal(pickAt(pts, 128, 190, 20).id, 2);
  assert.equal(pickAt(pts, 200, 300, 20), null, 'empty ground picks nobody');
});

test('a box takes everyone whose feet or middle is in it, whichever way it was dragged', () => {
  assert.deepEqual(inBox(pts, 90, 150, 140, 210).sort(), [1, 2]);
  assert.deepEqual(inBox(pts, 140, 210, 90, 150).sort(), [1, 2]);
  assert.deepEqual(inBox(pts, 290, 360, 310, 380), [3], 'the middle is inside even if the feet are not');
  assert.deepEqual(inBox(pts, 0, 0, 10, 10), []);
});

test('replace, add (Shift) and toggle (Ctrl)', () => {
  const s = new Set([1]);
  assert.deepEqual([...applyPick(s, [2])], [2]);
  assert.deepEqual([...applyPick(s, [2], { add: true })].sort(), [1, 2]);
  assert.deepEqual([...applyPick(s, [1, 3], { toggle: true })], [3]);
});

test('double tap: everyone of the same kind on screen; the bar lists kinds, biggest first, singular for one', () => {
  assert.deepEqual(sameKind(pts, 'worker'), [1, 2]);
  const kinds = { worker: { name: 'Worker', plural: 'Workers' }, spearman: { name: 'Spearman', plural: 'Spearmen' } };
  assert.deepEqual(summary([{ kind: 'worker' }, { kind: 'worker' }, { kind: 'spearman' }], kinds),
    [{ kind: 'worker', count: 2, name: 'Workers' }, { kind: 'spearman', count: 1, name: 'Spearman' }]);
});

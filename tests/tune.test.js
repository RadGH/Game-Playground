// Tuning panel (shared/tune.js) + tools/apply-tune: values load, snap without float noise, Save lists only what moved,
// and the Save block is written back into data/tuning.json only when the file still holds the starting value.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTuning, saveBlock, snap, stepFor } from '../shared/tune.js';
import { applyBlock } from '../tools/apply-tune-lib.mjs';

const SPEC = { _doc: 'ignored', runSpeed: { value: 6, min: 2, max: 12, step: 0.5, label: 'Run speed' }, gravity: { value: 0.3, min: 0.1, max: 1, step: 0.05 }, name: 'x' };

test('makeTuning gives a plain object of values and skips non-entries', () => {
  const T = makeTuning(SPEC);
  assert.deepEqual({ ...T }, { runSpeed: 6, gravity: 0.3 });
});

test('snap keeps the step and drops float noise', () => {
  const e = { min: 0.1, max: 1, step: 0.05 };
  assert.equal(snap(0.1 + 0.05 * 4, e), 0.3);
  assert.equal(snap(5, e), 1);
  assert.equal(snap(7.26, { min: 2, max: 12, step: 0.5 }), 7.5);
  assert.ok(stepFor(0, 1) > 0 && stepFor(0, 1000) >= 1);
});

test('saveBlock lists only changed values', () => {
  const T = makeTuning(SPEC);
  assert.equal(saveBlock('g', T), '');
  T.runSpeed = 7.5;
  assert.equal(saveBlock('g', T), 'Tuned in the panel: g\nrunSpeed 6 → 7.5');
});

const FILE = `{\n  "runSpeed": { "value": 6, "min": 2, "max": 12, "step": 0.5 },\n  "gravity":  { "value": 0.3, "min": 0.1, "max": 1 }\n}\n`;

test('apply writes the new value and keeps the layout', () => {
  const r = applyBlock(FILE, ['Tuned in the panel: g', 'runSpeed 6 → 7.5'], { game: 'g' });
  assert.deepEqual(r.rows, [['set', 'runSpeed', 6, 7.5]]);
  assert.equal(r.text, FILE.replace('"value": 6,', '"value": 7.5,'));
});

test('apply leaves alone: moved, out of range, unknown, bad lines; refuses another game', () => {
  const r = applyBlock(FILE, ['runSpeed 5 → 7', 'gravity 0.3 -> 3', 'jump 1 → 2', 'what'], { game: 'g' });
  assert.deepEqual(r.rows.map(x => x[0]), ['moved', 'out_of_range', 'unknown', 'bad_line']);
  assert.equal(r.text, FILE);
  assert.equal(applyBlock(FILE, ['Tuned in the panel: other', 'runSpeed 6 → 7'], { game: 'g' }).other, true);
});

test('--widen moves the range to take the value', () => {
  const r = applyBlock(FILE, ['gravity 0.3 → 3'], { game: 'g', widen: true });
  const d = JSON.parse(r.text);
  assert.equal(d.gravity.value, 3); assert.equal(d.gravity.max, 3); assert.equal(d.runSpeed.value, 6);
});

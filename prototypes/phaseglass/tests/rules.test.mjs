// The wave rules (js/rules/field.js): the sums a player sees.   node --test prototypes/phaseglass/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { emitters, intensityAt, evaluate, stepCharges, clampSource, reflect, shortfall, DEFAULT_RULES, FIELD } from '../js/rules/field.js';

const two = (flip = false) => ({ sources: [{ x: -1, y: 0, move: 'fixed' }, { x: 1, y: 0, move: 'free', flips: true }], targets: [] , state: { sources: [{ x: -1, y: 0, flip: false }, { x: 1, y: 0, flip }] } });
const I = (lv, x, y, lam = 2) => intensityAt(x, y, emitters(lv, lv.state), 0, lam);

test('one light alone lights everything evenly', () => {
  const lv = { sources: [{ x: 0, y: 0, move: 'fixed' }], state: { sources: [{ x: 0, y: 0, flip: false }] } };
  for (const [x, y] of [[0.3, 0], [2, 3], [-4, 6]]) assert.ok(Math.abs(I(lv, x, y) - 1) < 1e-9);
});

test('two lights: bright where the distances match, still half a wavelength off', () => {
  const lv = two();
  assert.ok(I(lv, 0, 3) > 0.999, 'on the middle line both arrive together');
  // on the line through both, right of both: the path difference is their spacing, 2 = one wavelength → bright
  assert.ok(I(lv, 3, 0) > 0.999);
  // a spot 0.5 nearer one light than the other (a quarter wavelength of 2 … difference 1 = half a wavelength) → still
  assert.ok(I(lv, 0.5, 0) < 1e-9, 'between them, half a unit off centre: distances 1.5 and 0.5');
});

test('flipping one light swaps bright and still', () => {
  const a = two(false), b = two(true);
  assert.ok(I(a, 0, 3) > 0.999 && I(b, 0, 3) < 1e-9);
  assert.ok(I(a, 0.5, 0) < 1e-9 && I(b, 0.5, 0) > 0.999);
});

test('a mirror is the same as a second light at the mirrored spot', () => {
  const m = { x1: -2, y1: 8, x2: -2, y2: -8 };
  assert.deepEqual(reflect(1, 3, m).map(v => +v.toFixed(6)), [-5, 3]);
  const withMirror = { sources: [{ x: 1, y: 0, move: 'free' }], mirrors: [m], state: { sources: [{ x: 1, y: 0, flip: false }] } };
  const twoLights = { sources: [{ x: 1, y: 0, move: 'fixed' }, { x: -5, y: 0, move: 'fixed' }], state: { sources: [{ x: 1, y: 0, flip: false }, { x: -5, y: 0, flip: false }] } };
  for (const [x, y] of [[0, 0], [2.2, 3.1], [-1, -4]]) assert.ok(Math.abs(I(withMirror, x, y) - I(twoLights, x, y)) < 1e-9);
  assert.equal(emitters(withMirror, withMirror.state).length, 2);
});

test('two mirrors at a right angle make four lights, and never more than the cap', () => {
  const lv = { sources: [{ x: 1, y: 1, move: 'free' }], mirrors: [{ x1: 0, y1: 8, x2: 0, y2: -8 }, { x1: -8, y1: 0, x2: 8, y2: 0 }], state: { sources: [{ x: 1, y: 1, flip: false }] } };
  assert.equal(emitters(lv, lv.state).length, 4);
  const slanted = { ...lv, mirrors: [{ x1: 0, y1: 8, x2: 0, y2: -8 }, { x1: -8, y1: 1, x2: 8, y2: 0.3 }] };
  assert.ok(emitters(slanted, slanted.state).length <= 16);
});

test('a soft mirror turns its image inside out', () => {
  const lv = { sources: [{ x: 1, y: 0, move: 'free' }], mirrors: [{ x1: -2, y1: 8, x2: -2, y2: -8, soft: true }], state: { sources: [{ x: 1, y: 0, flip: false }] } };
  assert.equal(emitters(lv, lv.state)[1].sign, -1);
  assert.ok(I(lv, -2, 3) < 1e-9, 'the water at a soft mirror is still');
});

test('buds want light, hollows want still water; the gates come from the rules handed in', () => {
  const lv = { ...two(), targets: [{ x: 0, y: 3, want: 'bright' }, { x: 0.5, y: 0, want: 'still' }, { x: 0.5, y: 0, want: 'bright' }] };
  const r = evaluate(lv, lv.state);
  assert.deepEqual(r.map(x => x.ok), [true, true, false]);
  assert.ok(shortfall(lv, lv.state) > 0.7);
  // an odd gate changes the answer: the knob is read
  const mid = { ...two(), targets: [{ x: 0.25, y: 0, want: 'bright' }] };                // brightness 0.5 here
  assert.equal(evaluate(mid, mid.state, { ...DEFAULT_RULES, bright: 0.45 })[0].ok, true);
  assert.equal(evaluate(mid, mid.state, { ...DEFAULT_RULES, bright: 0.55 })[0].ok, false);
});

test('a target must stay content for the hold time: a fringe sweeping past does not count', () => {
  const ok = [{ ok: true }], no = [{ ok: false }], c = [0];
  assert.equal(stepCharges(c, ok, 0.3), false);
  assert.equal(stepCharges(c, no, 0.2), false);
  assert.ok(c[0] < 0.2, 'drains faster than it fills');
  let solved = false; for (let k = 0; k < 7; k++) solved = stepCharges(c, ok, 0.1);
  assert.equal(solved, true);
  const slow = [0]; for (let k = 0; k < 7; k++) stepCharges(slow, ok, 0.1, { ...DEFAULT_RULES, hold: 3 });
  assert.ok(slow[0] < 0.3, 'the hold knob is read');
});

test('lights stay where they may be', () => {
  assert.deepEqual(clampSource({ move: 'free' }, 99, -99), [FIELD.maxX, FIELD.minY]);
  assert.deepEqual(clampSource({ move: 'rail', rail: [-3, 2, 3, 2] }, 1.5, 7), [1.5, 2]);
  assert.deepEqual(clampSource({ move: 'rail', rail: [-3, 2, 3, 2] }, 9, 7), [3, 2]);
  assert.deepEqual(clampSource({ move: 'fixed', x: 1, y: 1 }, 5, 5), [1, 1]);
  const [x, y] = clampSource({ move: 'ring', ring: [0, 0, 2] }, 5, 0); assert.ok(Math.abs(x - 2) < 1e-9 && Math.abs(y) < 1e-9);
});

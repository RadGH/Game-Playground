// Owner 12-24: "switching between lights sometimes causes the layout to shift". A tap on a light that was not the picked one
// used to pick it AND flip / tune / recolour it, so the water changed without anything being moved. Now the first tap
// only picks; a tap on the picked light (or on one that can't move, which has nothing to pick it for) acts.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia = () => ({ matches: true });
globalThis.addEventListener = () => {};
const { createInput } = await import('../js/input.js');

function rig(sources) {
  const on = {};
  const canvas = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} };
  const flips = [];
  const play = {
    picked: 0, level: { sources: sources.map(s => s.def) }, state: { sources: sources.map(s => ({ x: s.x, y: s.y })) },
    nearest: (x) => sources.findIndex(s => Math.abs(s.x - x) < 1), usable: () => true,
    grab(i) { this.picked = i; }, flip: i => flips.push(i), nudge() {},
  };
  const view = { toWorld: (x, y) => [x, y], ripple() {}, scale: 1 };
  createInput({ canvas, view, play, tuning: {}, active: () => true, act() {} });
  const tap = x => { const e = { button: 0, pointerId: 1, pointerType: 'touch', clientX: x, clientY: 0, preventDefault() {}, type: 'pointerdown' }; on.pointerdown(e); on.pointerup({ ...e, type: 'pointerup' }); };
  return { play, flips, tap };
}

test('a tap on another light only picks it; a second tap flips it', () => {
  const { play, flips, tap } = rig([{ x: 0, y: 0, def: { move: 'free', flips: true } }, { x: 5, y: 0, def: { move: 'free', flips: true } }]);
  tap(5);
  assert.equal(play.picked, 1);
  assert.deepEqual(flips, [], 'switching lights changed nothing');
  tap(5);
  assert.deepEqual(flips, [1]);
  tap(0); tap(5);
  assert.deepEqual(flips, [1], 'switching back and forth never flips');
});

test('a light that cannot move acts on the first tap (nothing to pick it for)', () => {
  const { flips, tap } = rig([{ x: 0, y: 0, def: { move: 'free' } }, { x: 5, y: 0, def: { move: 'fixed', tunes: [0, 1] } }]);
  tap(5);
  assert.deepEqual(flips, [1]);
});

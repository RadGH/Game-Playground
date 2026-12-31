// Tower City input: fingers that end without a pointerup (iOS gestures, edge slides, app switches) must not stay
// behind and turn the next one-finger drag into a pinch. Drives the real module with a tiny fake canvas.
//   node --test prototypes/towercity/tests/input.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../js/input.js';

const target = () => {
  const on = {};
  return { addEventListener: (t, fn) => (on[t] ||= []).push(fn), fire: (t, e = {}) => { for (const fn of on[t] || []) fn({ type: t, ...e }); } };
};
function setup() {
  const win = target(), doc = Object.assign(target(), { hidden: false }), canvas = Object.assign(target(), { setPointerCapture() {} });
  globalThis.addEventListener = win.addEventListener; globalThis.document = doc;
  const got = { zoom: [], aim: [], tap: 0 };
  createInput({ canvas, active: () => true, act() {}, onTap: () => got.tap++, onLook() {}, onSteer() {}, onAim: x => got.aim.push(x), onZoom: k => got.zoom.push(k) });
  const finger = (type, id, x, y, isPrimary = false) => canvas.fire(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary });
  return { win, doc, canvas, got, finger };
}
/** Finger B alone, dragging sideways: it must steer, not zoom. */
function oneFingerSteers({ got, finger }, isPrimary = true) {
  got.zoom.length = got.aim.length = 0;
  finger('pointerdown', 2, 200, 300, isPrimary); finger('pointermove', 2, 240, 300); finger('pointermove', 2, 280, 300);
  assert.deepEqual(got.zoom, []);
  assert.deepEqual(got.aim, [240, 280]);
}

test('a finger that never ends: the next first finger is one finger', () => {
  const t = setup();
  t.finger('pointerdown', 1, 100, 300, true);
  oneFingerSteers(t);
});

test('a steering finger that never ends: its aim is let go', () => {
  const t = setup();
  t.finger('pointerdown', 1, 100, 300, true); t.finger('pointermove', 1, 150, 300);
  t.finger('pointerdown', 2, 200, 300, true);
  assert.equal(t.got.aim.at(-1), null);
});

test('pointercancel and lostpointercapture each remove the finger', () => {
  for (const end of ['pointercancel', 'lostpointercapture']) {
    const t = setup();
    t.finger('pointerdown', 1, 100, 300, true); t.finger(end, 1, 100, 300, true);
    oneFingerSteers(t, false);                                              // (not primary: only the removal can help)
    assert.equal(t.got.tap, 0);
  }
});

test('two fingers still pinch', () => {
  const { got, finger } = setup();
  finger('pointerdown', 1, 100, 300, true); finger('pointerdown', 2, 200, 300);
  finger('pointermove', 2, 300, 300);
  assert.deepEqual(got.zoom, [0.5]);
  assert.deepEqual(got.aim, []);
});

test('blur and a hidden page each clear the fingers', () => {
  for (const away of [t => t.win.fire('blur'), t => { t.doc.hidden = true; t.doc.fire('visibilitychange'); }]) {
    const t = setup();
    t.finger('pointerdown', 1, 100, 300, true);
    away(t);
    oneFingerSteers(t, false);
  }
});

test('a tap still drops the piece, once', () => {
  const { got, finger } = setup();
  finger('pointerdown', 1, 100, 300, true); finger('pointerup', 1, 100, 300, true); finger('lostpointercapture', 1, 100, 300, true);
  assert.equal(got.tap, 1);
});

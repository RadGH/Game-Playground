// W is straight up the screen (game-standards §1, lessons 26), every action has one owner (lessons 34), and every
// action's hint names a real key or button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toScreen } from '../../../../citykit/js/iso.js';
import { ACTIONS, actionOfKey, hintFor } from '../../js/input/bindings.js';

// controls.js imports the DOM-free part we need: re-create screenToWorldDir's maths through iso.js
import { toWorld } from '../../../../citykit/js/iso.js';
const screenToWorldDir = (sx, sy) => { const w = toWorld(sx, sy, 0); const l = Math.hypot(w[0], w[1]); return [w[0] / l, w[1] / l]; };

test('W moves the mech straight up the screen; D straight right', () => {
  for (const [sx, sy, want] of [[0, -1, 'up'], [1, 0, 'right'], [0, 1, 'down'], [-1, 0, 'left']]) {
    const [x, z] = screenToWorldDir(sx, sy), s = toScreen(x, z, 0, 0), a = Math.atan2(s.sy, s.sx), b = Math.atan2(sy, sx);
    assert.ok(Math.abs(a - b) < 1e-6, `${want}: screen angle ${a} vs ${b}`);
  }
});

test('every key belongs to exactly one action, and every action can be pressed somehow', () => {
  const seen = new Map();
  for (const a of ACTIONS) for (const k of [a.key, ...(a.keys || [])].filter(Boolean)) { assert.ok(!seen.has(k), `${k} owned by ${seen.get(k)} and ${a.id}`); seen.set(k, a.id); assert.equal(actionOfKey(k), a.id); }
  for (const a of ACTIONS) assert.ok(a.key || a.mouse != null || a.mouseMove, `${a.id} has no keyboard/mouse way`);
  for (const a of ACTIONS) assert.ok(a.pad, `${a.id} has no controller button`);
});

test('hints name the key on keyboards and the button on controllers', () => {
  assert.equal(hintFor('quick', 'keys'), 'Space');
  assert.equal(hintFor('fireL', 'keys'), 'Left click');
  assert.equal(hintFor('quick', 'pad', 'xbox'), 'B');
  assert.equal(hintFor('quick', 'pad', 'playstation'), 'Circle');
  assert.equal(hintFor('quick', 'touch'), '');
});

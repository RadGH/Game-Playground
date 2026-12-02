// The binding table (PLAN §3.7; rule 34): every key, pad button and mouse button has ONE owner in each context; every
// action can be done on keyboard, pad and touch (or says how); re-binding swaps instead of making two owners; hints never
// show keyboard letters on a phone; W is up the screen. Pure — js/client/input/bindings.js, hints.js, index.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBindings, MOVE_KEYS, PAD_BUTTONS } from '../../js/client/input/bindings.js';
import { hintFor, keyName, padFamily } from '../../js/client/input/hints.js';
import { combineMove } from '../../js/client/input/index.js';

const JSON_ = JSON.parse(readFileSync(new URL('../../data/bindings.json', import.meta.url), 'utf8'));

test('every key, pad button and mouse button has one owner per context', () => {
  assert.deepEqual(createBindings(JSON_).conflicts(), []);
});

test('every action is reachable on keyboard or mouse, on a pad, and by touch — or says how', () => {
  for (const a of createBindings(JSON_).actions) {
    assert.ok(a.label && a.group, `${a.id}: label + group`);
    assert.ok(a.keys.length || a.mouse || a.keyNote || a.id === 'recentre', `${a.id}: keyboard or mouse`);
    assert.ok(a.pad.length || a.padNote, `${a.id}: pad or a note saying how`);
    assert.ok(a.touch, `${a.id}: touch`);
    for (const b of a.pad) assert.ok(PAD_BUTTONS.includes(b), `${a.id}: pad ${b}`);
    for (const k of a.keys) assert.match(k, /^(Key[A-Z]|Digit\d|Arrow\w+|Shift\w+|Space|Enter|Escape|Tab|Backquote|F\d+)$/, `${a.id}: ${k}`);
  }
});

test('PLAN §3.7 keys are where the plan puts them', () => {
  const B = createBindings(JSON_);
  const k = (code, id) => assert.equal(B.actionForKey(code)?.id, id, code);
  k('KeyE', 'act'); k('Space', 'act'); k('KeyQ', 'tool_prev'); k('KeyR', 'tool_next'); k('Tab', 'backpack'); k('KeyI', 'backpack');
  k('KeyJ', 'journal'); k('KeyM', 'map'); k('KeyP', 'people'); k('KeyK', 'skills'); k('Escape', 'menu'); k('KeyZ', 'zoom_in');
  k('KeyX', 'zoom_out'); k('Enter', 'chat'); k('F9', 'perf'); k('Backquote', 'tune'); k('Digit1', 'slot_1'); k('Digit0', 'slot_10');
  const p = (btn, id) => assert.equal(B.actionForPad(btn)?.id, id, btn);
  p('a', 'act'); p('b', 'cancel'); p('x', 'backpack'); p('y', 'map'); p('lb', 'tool_prev'); p('rb', 'tool_next'); p('lt', 'zoom_in');
  p('rt', 'zoom_out'); p('up', 'journal'); p('down', 'people'); p('left', 'tool_prev'); p('right', 'tool_next'); p('start', 'menu'); p('back', 'journal'); p('rs', 'recentre');
  assert.equal(B.actionForMouse('left')?.id, 'act'); assert.equal(B.actionForMouse('right')?.id, 'inspect');
  assert.equal(B.actionForKey('KeyE', 'menu'), null, 'in a menu only ☰ / B / Esc act');
  assert.equal(B.actionForKey('Escape', 'menu')?.id, 'menu');
});

test('re-binding moves the key and swaps the old owner — never two owners', () => {
  const B = createBindings(JSON_);
  const r = B.rebind('map', 'KeyJ');
  assert.deepEqual(r, { ok: true, swapped: 'journal' });
  assert.equal(B.actionForKey('KeyJ')?.id, 'map');
  assert.equal(B.actionForKey('KeyM')?.id, 'journal');
  assert.deepEqual(B.conflicts(), []);
  assert.equal(B.rebind('map', 'KeyW').ok, false, 'move keys are not up for grabs');
  const again = createBindings(JSON_, B.overrides());
  assert.equal(again.actionForKey('KeyJ')?.id, 'map'); assert.deepEqual(again.conflicts(), []);
});

test('hints follow the device: letters on a keyboard, glyphs on a pad, nothing on a phone', () => {
  const B = createBindings(JSON_);
  assert.equal(hintFor(B, 'act', 'keys'), 'E');
  assert.equal(hintFor(B, 'act', 'pad', 'xbox'), 'A');
  assert.equal(hintFor(B, 'act', 'pad', 'playstation'), '✕');
  assert.equal(hintFor(B, 'act', 'touch'), '');
  assert.equal(hintFor(B, 'menu', 'keys'), 'Esc');
  assert.equal(keyName('Digit0'), '0');
  assert.equal(padFamily('DualSense Wireless Controller'), 'playstation');
  assert.equal(padFamily('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox');
});

test('W / up is up the screen (north, −z); diagonals are not faster; a part-way stick walks', () => {
  assert.deepEqual(combineMove({ keys: ['KeyW'] }).move, [0, -1]);
  assert.deepEqual(combineMove({ keys: ['ArrowRight'] }).move, [1, -0]);
  const d = combineMove({ keys: ['KeyW', 'KeyD'] }).move;
  assert.ok(Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-9);
  assert.equal(combineMove({ stick: [0, 0.4] }).walk, true);
  assert.equal(combineMove({ stick: [0, 1] }).walk, false);
  assert.ok(combineMove({ stick: [0, 1] }).move[1] < 0, 'stick up = north');
  assert.equal(combineMove({ keys: ['KeyW'], shift: true }).walk, true);
  for (const k of Object.keys(MOVE_KEYS)) assert.ok(JSON_.move.keys.includes(k));
});

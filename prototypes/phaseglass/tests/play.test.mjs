// One level in play (js/play.js) — the same object the page drives: a player's road from start to solved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flatten, answerState } from '../js/rules/levels.js';
import { createPlay } from '../js/play.js';
import { mixFor, grabNote, solveRoll, BUD_NOTES, VOLUME } from '../js/audio/score.js';
import { DEFAULT_RULES } from '../js/rules/field.js';

const levels = flatten(JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8')));
const byId = id => levels.find(l => l.id === id);
const run = (P, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) P.tick(1 / 60); };

test('level 1: drag the free light to the answer in small steps, hold, solved — once', () => {
  const seen = [];
  const P = createPlay({ on: (what) => seen.push(what) });
  P.load(byId('two-stones'));
  assert.equal(P.picked, 1, 'the movable light is picked');
  run(P, 2); assert.equal(P.solved, false, 'waiting does not solve it');
  const a = answerState(P.level).sources[1], s = P.state.sources[1];
  assert.equal(P.grab(1), true);
  const fx = s.x, fy = s.y;
  for (let k = 1; k <= 30; k++) { P.moveTo(1, fx + (a.x - fx) * k / 30, fy + (a.y - fy) * k / 30); P.tick(1 / 60); }
  assert.equal(P.solved, false, 'arriving is not enough: the bud has to fill');
  run(P, 1);
  assert.equal(P.solved, true);
  run(P, 1);
  assert.equal(seen.filter(x => x === 'solved').length, 1);
  assert.ok(seen.includes('fill') && seen.includes('grab'));
  assert.ok(P.seconds > 2.4 && P.seconds < 4, 'the clock stops at the solve');
});

test('fixed lights do not move, unflippable lights do not flip, lights stay on rails', () => {
  const P = createPlay(); P.load(byId('the-rail'));
  assert.equal(P.moveTo(0, 2, 2), false);
  assert.equal(P.flip(0), false);
  P.moveTo(1, 0.5, -5); assert.equal(P.state.sources[1].y, P.level.sources[1].rail[1]);
  assert.equal(P.nearest(0.5, P.state.sources[1].y + 0.3), 1);
  assert.equal(P.nearest(P.state.sources[0].x, P.state.sources[0].y), -1, 'a fixed light cannot be grabbed');
});

test('Turnabout is solved by one tap; the hint says so', () => {
  const P = createPlay(); P.load(byId('turnabout'));
  const h = P.showHint();
  assert.equal(h.needsFlip, true); assert.equal(h.needsMove, false);
  assert.equal(P.flip(h.i), true);
  run(P, 1.2); assert.equal(P.solved, true);
});

test('the hint walks a stuck player to the listed answer on every level', () => {
  for (const lv of levels) {
    const P = createPlay(); P.load(lv);
    for (let guard = 0; guard < 8 && !P.solved; guard++) {
      const h = P.showHint(); if (!h) break;
      if (h.needsMove) P.moveTo(h.i, h.x, h.y);
      if (P.state.sources[h.i].flip !== h.flip) P.flip(h.i);
      for (let k = 0; k < 3 && P.state.sources[h.i].pitch !== h.pitch; k++) P.flip(h.i);       // a light that tunes: tap until it is on the pitch
      for (let k = 0; k < 3 && h.needsHue && P.state.sources[h.i].tone !== h.tone; k++) P.flip(h.i);      // a light that changes colour: tap until it is the colour
    }
    run(P, P.waits() ? 14 : 1.5);                                     // where the water beats or something drifts, the answer comes round within one period (12 s at most)
    assert.equal(P.solved, true, lv.id);
  }
});

test('picking walks only the lights that can be used', () => {
  const P = createPlay(); P.load(byId('three-voices'));
  assert.equal(P.picked, 1); P.cycle(1); assert.equal(P.picked, 2); P.cycle(1); assert.equal(P.picked, 1); P.cycle(-1); assert.equal(P.picked, 2);
});

test('the picture gets plain numbers: every light and image, targets with their fill', () => {
  const P = createPlay(); P.load(byId('looking-glass')); P.tick(0.016);
  const sc = P.scene();
  assert.equal(sc.emitters.length, 2); assert.deepEqual(sc.toneN, [2, 0]); assert.equal(sc.mirrors.length, 1);
  assert.equal(sc.targets.length, P.level.targets.length); assert.equal(sc.solved, -1);
  assert.ok(Math.abs(sc.k[0] - Math.PI) < 1e-9, 'wavelength 2');
});

test('sound follows play: buds sing with the light, hollows grate until calm, the chord has distinct notes', () => {
  const R = DEFAULT_RULES;
  const dark = mixFor([{ I: 0.02, want: 'bright', ok: false }, { I: 0.9, want: 'still', ok: false }], [0, 0], R);
  const lit = mixFor([{ I: 0.95, want: 'bright', ok: true }, { I: 0.01, want: 'still', ok: true }], [1, 1], R);
  assert.ok(dark.buds[0].gain < 0.1 && lit.buds[0].gain > 0.95);
  assert.ok(dark.hollows[0].gain > 0.9 && lit.hollows[0].gain === 0);
  assert.equal(lit.buds[0].shimmer, 1); assert.equal(dark.buds[0].shimmer, 0);
  assert.equal(lit.progress, 1); assert.equal(dark.progress, 0);
  assert.equal(new Set(BUD_NOTES).size, BUD_NOTES.length);
  assert.notEqual(grabNote(-6), grabNote(6));
  assert.ok(solveRoll(2).length >= 3 && new Set(solveRoll(5)).size === solveRoll(5).length);
  assert.equal(VOLUME.off, 0);
});

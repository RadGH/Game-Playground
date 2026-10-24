// Round 12: name tags never cover each other (js/client/declutter.js, used by js/client/stage.js every frame).
import test from 'node:test';
import assert from 'node:assert/strict';
import { declutter, overlaps } from '../js/client/declutter.js';
import { makeRng } from '../js/shared/rng.js';

const boxes = (items, out) => items.map((T, i) => ({ x: out[i].x, w: T.w, top: T.y + out[i].lift - T.h, bot: T.y + out[i].lift }));

test('two tags on the same spot (Putt Party: "Ashley" and "YOU") end up one above the other', () => {
  const items = [{ x: 200, y: 300, w: 60, h: 20 }, { x: 205, y: 302, w: 40, h: 20 }];
  const out = declutter(items, 402), b = boxes(items, out);
  assert.ok(!overlaps(b[0], b[1]));
  assert.equal(out[1].lift, 0, 'the one lower on the screen keeps its place');
  assert.ok(out[0].lift < 0, 'the other goes up');
});

test('tags that do not touch are not moved; a tag off the edge is pulled back inside', () => {
  const items = [{ x: 50, y: 100, w: 40, h: 18 }, { x: 300, y: 100, w: 40, h: 18 }, { x: 2, y: 400, w: 90, h: 18 }];
  const out = declutter(items, 402);
  assert.deepEqual(out.slice(0, 2), [{ x: 50, lift: 0 }, { x: 300, lift: 0 }]);
  assert.equal(out[2].x, 49, 'half its width + 4 px from the left edge');
});

test('a fixed tag stays put and the others keep clear of it', () => {
  const items = [{ x: 100, y: 200, w: 50, h: 20, fixed: true }, { x: 100, y: 190, w: 50, h: 20 }];
  const out = declutter(items, 402), b = boxes(items, out);
  assert.deepEqual(out[0], { x: 100, lift: 0 });
  assert.ok(!overlaps(b[0], b[1]));
});

test('random crowds of 2-12 tags: no two overlap afterwards', () => {
  const rng = makeRng(12);
  for (let k = 0; k < 400; k++) {
    const n = rng.int(2, 12), items = Array.from({ length: n }, () => ({ x: rng.range(0, 402), y: rng.range(120, 700), w: rng.range(30, 110), h: 20 }));
    const b = boxes(items, declutter(items, 402));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(!overlaps(b[i], b[j]), `crowd ${k}: ${i} x ${j}`);
  }
});

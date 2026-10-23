import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makePuzzles, sideOf, pointsFor, SYMMETRIC, READY_S, PLAY_S, END_S, WRONG_S } from '../js/games/odd-one-out/sim.js';
import { ICONS } from '../js/games/odd-one-out/icons.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPlay = g => { while (g.state().phase !== 'play') g.step(0.05); };
const right = (g, pid) => { const k = g.state().at[pid], P = g.init().puzzles[k]; if (P) g.act(pid, 'tap', { k, i: P.o }); };

test('puzzles: same from the same seed, every picture exists, flips never on a symmetric picture, grids grow', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const a = makePuzzles(makeRng(5), d), b = makePuzzles(makeRng(5), d);
    assert.deepEqual(a, b);
    for (const [k, P] of a.entries()) {
      assert.ok(ICONS[P.b], P.b); if (P.x) assert.ok(ICONS[P.x], P.x);
      assert.equal(P.n, sideOf(k, d)); assert.ok(P.o >= 0 && P.o < P.n * P.n);
      if (P.k === 'flip') assert.ok(!SYMMETRIC.has(P.b.split('/')[1]));
      if (P.k === 'swap' || P.k === 'style') assert.notEqual(P.x, P.b);
      if (k) assert.ok(P.n >= a[k - 1].n);
    }
  }
  assert.ok(sideOf(20, 'hard') > sideOf(20, 'easy'), 'hard grids are bigger');
});

test('a right tap scores (side - 2) and moves on; a wrong tap freezes for a second; stale and bad taps do nothing', () => {
  const g = mk(2); toPlay(g);
  const P = g.init().puzzles;
  right(g, 1); assert.equal(g.state().at[1], 1); assert.equal(g.state().scores[1], pointsFor(P[0].n));
  g.act(1, 'tap', { k: 0, i: P[0].o }); assert.equal(g.state().at[1], 1, 'an old puzzle number is ignored');
  const wrong = (P[0].o + 1) % (P[0].n ** 2);
  g.act(2, 'tap', { k: 0, i: wrong }); assert.deepEqual(g.state().lock, [2]);
  g.act(2, 'tap', { k: 0, i: P[0].o }); assert.equal(g.state().at[2], 0, 'frozen');
  step(g, WRONG_S + 0.05); assert.deepEqual(g.state().lock, []);
  right(g, 2); assert.equal(g.state().at[2], 1);
  for (const bad of [null, 5, { k: 1, i: -1 }, { k: 1, i: 999 }, { k: 1, i: 1.5 }]) g.act(2, 'tap', bad);
  g.act(9, 'tap', { k: 0, i: 0 });
  assert.equal(g.state().at[2], 1);
});

test('taps before the start or after the end do nothing', () => {
  const g = mk(1); g.act(1, 'tap', { k: 0, i: g.init().puzzles[0].o }); assert.equal(g.state().at[1], 0);
  toPlay(g); step(g, PLAY_S + 0.1); assert.equal(g.state().phase, 'end');
  right(g, 1); assert.equal(g.state().at[1], 0);
});

test('1-4 players: the game ends by the clock, the fastest wins, every player once in the order', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 20 + n); let t = 0, tick = 0;
    while (!g.over) {
      if (g.state().phase === 'play') { tick++; for (let p = 1; p <= n; p++) if (tick % (4 + p * 3) === 0) right(g, p); }
      g.step(0.05); t += 0.05;
    }
    assert.ok(t <= READY_S + PLAY_S + END_S + 0.2 && t <= meta.seconds);
    const r = g.result();
    assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1));
    assert.equal(r.unit, 'points');
    if (n > 1) assert.deepEqual(r.order[0], [1]);
    assert.ok(r.scores[1] > 0);
  }
});

test('an idle player never beats one who plays; a tie shares a place', () => {
  const g = mk(2); toPlay(g); right(g, 2); step(g, 60);
  assert.deepEqual(g.result().order, [[2], [1]]);
  const h = mk(3); step(h, 60); assert.deepEqual(h.result().order, [[1, 2, 3]]);
});

test('every difficulty plays', () => {
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(2, 4, d); toPlay(g); right(g, 1); right(g, 1); step(g, 60); assert.ok(g.over); assert.deepEqual(g.result().order[0], [1]); }
});

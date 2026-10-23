import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeRound, settleRound, pointsFor, ROUNDS, WATCH_S, CLOSEST_BONUS, START_S, GUESS_S, REVEAL_S, END_S } from '../js/games/crow-count/sim.js';
import { lives } from '../js/games/crow-count/view.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPhase = (g, ph) => { let k = 0; while (g.state().phase !== ph && k++ < 5000) g.step(0.05); };

test('a round script: the answer is what is left after the events, flights never overlap a spot, all done before the cover', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed < 40; seed++) {
    const rng = makeRng(seed);
    for (let r = 0; r < ROUNDS; r++) {
      const R = makeRound(rng, r, d), sit = new Set(R.start);
      for (const [t, k, s] of R.ev) {
        assert.ok(t > 0 && t + (k === "p" ? 1.6 * R.fly : R.fly) <= R.W + 1e-9, `${d} event at ${t} finishes before ${R.W}`);
        if (k === 'i') { assert.ok(!sit.has(s)); sit.add(s); }
        if (k === 'o') { assert.ok(sit.has(s)); sit.delete(s); }
      }
      assert.equal(sit.size, R.n); assert.ok(R.n >= 1);
      // the browser's reading of the script gives the same answer
      assert.equal(lives(R).L.filter(c => c.tOut == null).length, R.n);
      for (const c of lives(R).L) if (c.tIn != null && c.tOut != null) assert.ok(c.tOut >= c.tIn + R.fly, 'a crow lands before it leaves');
      if (d === 'easy') assert.ok(R.ev.every(e => e[1] !== 'p'), 'no flyovers on easy');
    }
  }
});

test('points: 5 / 3 / 1 for 0 / 1 / 2 off; closest bonus (ties share, only within two); alone no bonus', () => {
  assert.deepEqual([pointsFor(5, 5), pointsFor(6, 5), pointsFor(3, 5), pointsFor(9, 5), pointsFor(null, 5)], [5, 3, 1, 0, 0]);
  let r = settleRound({ 1: 5, 2: 6, 3: 9 }, 5, [1, 2, 3]); assert.deepEqual(r.closest, [1]); assert.equal(r.gain[1], 5 + CLOSEST_BONUS); assert.equal(r.gain[3], 0);
  r = settleRound({ 1: 4, 2: 6 }, 5, [1, 2]); assert.deepEqual(r.closest, [1, 2]);
  r = settleRound({ 1: 10, 2: 12 }, 5, [1, 2]); assert.deepEqual(r.closest, [], 'nobody close: no bonus');
  r = settleRound({ 1: 5 }, 5, [1]); assert.deepEqual(r.closest, []); assert.equal(r.gain[1], 5);
});

test('guessing: only in the guess phase, drafts count, everyone locked cuts the wait, bad guesses refused', () => {
  const g = mk(3); g.act(1, 'guess', { n: 3, ok: true }); toPhase(g, 'watch');
  assert.ok(g.state().script && !('n' in g.state().script), 'the answer is not sent while watching');
  g.act(1, 'guess', { n: 3, ok: true }); toPhase(g, 'guess'); assert.equal(g.priv(1).guess, null);
  for (const bad of [{ n: -1 }, { n: 99 }, { n: 1.5 }, { n: '3' }, null, 4]) g.act(3, 'guess', bad);
  const n = g._plan[0].n;
  g.act(1, 'guess', { n, ok: true }); g.act(2, 'guess', { n: n + 1 });
  assert.deepEqual(g.state().in, [1]); assert.deepEqual(g.state().typing, [2]);
  toPhase(g, 'reveal'); const r = g.state().reveal;
  assert.equal(r.guesses[2], n + 1); assert.equal(r.guesses[3], undefined); assert.equal(g.state().scores[1], 5 + CLOSEST_BONUS);
  assert.equal(g.state().script.n, n, 'the answer comes with the reveal');
  toPhase(g, 'guess'); for (const p of [1, 2, 3]) g.act(p, 'guess', { n: 1, ok: true }); step(g, 0.6); assert.equal(g.state().phase, 'reveal');
});

test('1-4 players: whole game in time, the best counter wins, every pid once', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 30 + n); let t = 0;
    while (!g.over) { const s = g.state(); if (s.phase === 'guess') for (let p = 1; p <= n; p++) g.act(p, 'guess', { n: g._plan[s.round].n + p - 1, ok: true }); g.step(0.05); t += 0.05; }
    assert.ok(t <= START_S + WATCH_S.reduce((a, b) => a + b) + ROUNDS * (GUESS_S + REVEAL_S) + END_S + 0.2 && t <= meta.seconds);
    const r = g.result();
    assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
    assert.deepEqual(r.order[0], [1]);
    if (n === 1) assert.equal(r.scores[1], 20);
  }
});

test('an idle player never beats one who guesses; nobody guessing = everyone tied on 0', () => {
  const g = mk(2); let k = 0;
  while (!g.over) { const s = g.state(); if (s.phase === 'guess') g.act(2, 'guess', { n: Math.max(0, g._plan[s.round].n - 2) }); g.step(0.05); k++; }
  assert.deepEqual(g.result().order, [[2], [1]]);
  const h = mk(3); step(h, meta.seconds); assert.ok(h.over); assert.deepEqual(h.result().order, [[1, 2, 3]]);
});

test('every difficulty plays and harder rounds are busier', () => {
  const ev = d => { const rng = makeRng(9); return Array.from({ length: ROUNDS }, (_, r) => makeRound(rng, r, d).ev.length).reduce((a, b) => a + b); };
  assert.ok(ev('hard') > ev('easy'));
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(2, 5, d); step(g, meta.seconds); assert.ok(g.over); }
});

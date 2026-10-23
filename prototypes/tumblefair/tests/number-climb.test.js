import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, SIDES, CAP, PLACE, START_S, BETWEEN_S, END_S, WRONG_S } from '../js/games/number-climb/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPhase = (g, ph) => { let k = 0; while (g.state().phase !== ph && k++ < 5000) g.step(0.05); };
const tapNext = (g, pid) => { const s = g.state(); g.act(pid, 'tap', { r: s.round, n: s.next[pid] }); };

test('grids: a shuffle of 1..N for every round, the same for everyone, bigger each round', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 5, d), h = mk(2, 5, d);
    assert.deepEqual(g._rounds, h._rounds);
    g._rounds.forEach((R, i) => { assert.equal(R.n, SIDES[d][i]); assert.deepEqual([...R.grid].sort((a, b) => a - b), Array.from({ length: R.n * R.n }, (_, k) => k + 1)); });
  }
  const total = d => START_S + SIDES[d].reduce((a, n) => a + CAP[n], 0) + (SIDES[d].length - 1) * BETWEEN_S + END_S;
  for (const d of ['easy', 'normal', 'hard']) assert.ok(total(d) <= meta.seconds, `${d} fits the clock`);
});

test('tapping: right = +1 and on to the next, wrong (ahead) = frozen, a done number is harmless, old round ignored', () => {
  const g = mk(2); toPhase(g, 'climb');
  tapNext(g, 1); tapNext(g, 1); assert.equal(g.state().next[1], 3); assert.equal(g.state().scores[1], 2);
  g.act(1, 'tap', { r: 0, n: 1 }); assert.deepEqual(g.state().lock, [], 'tapping a done number does nothing');
  g.act(1, 'tap', { r: 0, n: 7 }); assert.deepEqual(g.state().lock, [1]);
  tapNext(g, 1); assert.equal(g.state().next[1], 3, 'frozen');
  step(g, WRONG_S); tapNext(g, 1); assert.equal(g.state().next[1], 4);
  for (const bad of [null, 3, { r: 0, n: 0 }, { r: 0, n: 99 }, { r: 1, n: 1 }, { r: 0, n: 1.5 }]) g.act(2, 'tap', bad);
  assert.equal(g.state().next[2], 1);
});

test('finishing: + seconds left + place bonus; everyone done ends the round early', () => {
  const g = mk(2); toPhase(g, 'climb'); step(g, 1);
  for (let i = 0; i < 9; i++) tapNext(g, 2);
  const left = g.state().left;
  assert.deepEqual(g.state().done, [2]); assert.ok(Math.abs(g.state().scores[2] - (9 + left - 1 + PLACE[0])) <= 1);
  for (let i = 0; i < 9; i++) tapNext(g, 1);
  const s1 = g.state().scores[1]; assert.ok(s1 >= 9 + PLACE[1] && s1 === g.state().scores[2] - PLACE[0] + PLACE[1], 'second place: same time bonus, smaller place bonus');
  step(g, 0.7); assert.equal(g.state().phase, 'between');
  assert.ok(g.state().gained[2] > 9);
});

test('1-4 players: the quickest climber wins, every pid once, in time', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 60 + n); let t = 0, tick = 0;
    while (!g.over) { if (g.state().phase === 'climb') { tick++; for (let p = 1; p <= n; p++) if (tick % (2 + p) === 0) tapNext(g, p); } g.step(0.05); t += 0.05; }
    assert.ok(t <= meta.seconds);
    const r = g.result(); assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
    assert.deepEqual(r.order[0], [1]);
  }
});

test('an idle player never beats a climber; nobody tapping ties on 0', () => {
  const g = mk(2); let tick = 0;
  while (!g.over) { if (g.state().phase === 'climb' && ++tick % 10 === 0) tapNext(g, 2); g.step(0.05); }
  assert.deepEqual(g.result().order, [[2], [1]]);
  const h = mk(3); step(h, meta.seconds); assert.ok(h.over); assert.deepEqual(h.result().order, [[1, 2, 3]]);
});

test('alone: no place bonus, the time bonus still counts', () => {
  const g = mk(1); toPhase(g, 'climb'); for (let i = 0; i < 9; i++) tapNext(g, 1);
  assert.equal(g.state().scores[1], 9 + CAP[3]);
});

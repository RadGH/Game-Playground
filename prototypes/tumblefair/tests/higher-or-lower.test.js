import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, settleFlip, odds, FLIPS, START_S, PICK_S, REVEAL_S, END_S, BRAVE } from '../js/games/higher-or-lower/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPhase = (g, ph) => { let k = 0; while (g.state().phase !== ph && k++ < 5000) g.step(0.05); };
const fresh = pids => { const S = { score: {}, pot: {}, streak: {} }; for (const p of pids) { S.score[p] = 0; S.pot[p] = 0; S.streak[p] = 0; } return S; };
const truth = g => { const s = g.state(), d = g._deck; return d[s.flip + 1] > d[s.flip] ? 'hi' : d[s.flip + 1] < d[s.flip] ? 'lo' : null; };

test('a flip: right calls grow the streak into the pot, wrong loses it, bank keeps it, same card does nothing', () => {
  const S = fresh([1, 2, 3]);
  let r = settleFlip(5, 9, { 1: 'hi', 2: 'hi', 3: 'lo' }, [1, 2, 3], S);
  assert.deepEqual([S.pot[1], S.streak[1], S.pot[3]], [1, 1, 0]); assert.equal(r[3].res, 'lose');
  settleFlip(9, 2, { 1: 'lo', 2: 'lo' }, [1, 2, 3], S); assert.deepEqual([S.pot[1], S.streak[1]], [3, 2]);
  r = settleFlip(2, 2, { 1: 'hi' }, [1, 2, 3], S); assert.equal(r[1].res, 'same'); assert.equal(S.pot[1], 3);
  r = settleFlip(2, 7, { 1: 'bank', 2: 'lo' }, [1, 2, 3], S);
  assert.deepEqual([S.score[1], S.pot[1], S.streak[1]], [3, 0, 0]); assert.equal(r[1].gain, 3);
  assert.equal(S.pot[2], 0); assert.equal(r[2].gain, -3, 'a bust says how much was lost'); assert.equal(r[3].res, 'skip');
});

test('a brave call: right and alone on your side (2+ callers) = +3 to the score; not alone, or alone in the room, no bonus', () => {
  let S = fresh([1, 2, 3]); let r = settleFlip(4, 10, { 1: 'hi', 2: 'lo', 3: 'lo' }, [1, 2, 3], S);
  assert.ok(r[1].brave); assert.equal(S.score[1], BRAVE);
  S = fresh([1, 2, 3]); r = settleFlip(4, 10, { 1: 'hi', 2: 'hi', 3: 'lo' }, [1, 2, 3], S); assert.ok(!r[1].brave);
  S = fresh([1, 2]); r = settleFlip(4, 10, { 1: 'hi', 2: 'bank' }, [1, 2], S); assert.ok(!r[1].brave, 'one caller is not brave');
  S = fresh([1]); r = settleFlip(4, 10, { 1: 'hi' }, [1], S); assert.ok(!r[1].brave);
});

test('odds count the cards left', () => {
  assert.deepEqual(odds(7, [1, 13, 7, 9]), { hi: 0.5, lo: 0.25 });
});

test('picking: only during a pick, only real picks, everyone picked cuts the wait, easy shows the odds', () => {
  const g = mk(2); g.act(1, 'pick', 'hi'); toPhase(g, 'pick'); assert.equal(g.priv(1).pick, null);
  for (const bad of ['up', null, 3, { k: 'hi' }]) g.act(1, 'pick', bad); assert.equal(g.priv(1).pick, null);
  g.act(9, 'pick', 'hi'); assert.deepEqual(g.state().picked, []);
  assert.ok(!('odds' in g.state()));
  g.act(1, 'pick', 'hi'); g.act(1, 'pick', 'lo'); assert.equal(g.priv(1).pick, 'lo', 'you can change your mind');
  g.act(2, 'pick', 'bank'); step(g, 0.85); assert.equal(g.state().phase, 'reveal');
  const e = mk(1, 3, 'easy'); toPhase(e, 'pick'); assert.equal(e.state().odds.length, 2);
});

test('1-4 players: nine flips in time, someone who always knows wins, pots banked at the end, every pid once', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 40 + n); let t = 0;
    while (!g.over) {
      const s = g.state();
      if (s.phase === 'pick' && !s.picked.length) { const k = truth(g) || 'hi'; g.act(1, 'pick', k); for (let p = 2; p <= n; p++) g.act(p, 'pick', p % 2 ? 'hi' : 'lo'); }
      g.step(0.05); t += 0.05;
    }
    assert.ok(t <= START_S + FLIPS * (PICK_S.normal + REVEAL_S) + END_S + 0.2 && t <= meta.seconds);
    const r = g.result();
    assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
    assert.deepEqual(r.order[0], [1]); assert.ok(r.scores[1] > 0);
    assert.equal(g.state().pot[1], 0, 'pots are banked at the end');
  }
  assert.ok(meta.seconds >= START_S + FLIPS * (PICK_S.easy + REVEAL_S) + END_S, 'easy fits the clock too');
});

test('an idle player never beats one who plays well; nobody picking ties on 0', () => {
  const g = mk(2);
  while (!g.over) { const s = g.state(); if (s.phase === 'pick' && !s.picked.length) g.act(2, 'pick', truth(g) || 'bank'); g.step(0.05); }
  assert.deepEqual(g.result().order, [[2], [1]]);
  const h = mk(3); step(h, meta.seconds); assert.ok(h.over); assert.deepEqual(h.result().order, [[1, 2, 3]]);
});

test('every difficulty plays', () => {
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(2, 6, d); step(g, meta.seconds + 1); assert.ok(g.over, d); }
});

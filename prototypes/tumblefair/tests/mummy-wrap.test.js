import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, createSpinner, angleAt, angDist, judge, LEVEL, READY_S, PLAY_S, END_S, FUMBLE_S } from '../js/games/mummy-wrap/sim.js';
import { eligible } from '../js/games/index.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPlay = g => { while (g.state().phase !== 'play') g.step(0.05); };
/** The song time in [from, to) at which the bandage is closest to `gap` (searching in 5 ms steps). */
const when = (L, gap, from, to = from + 3) => { let best = from, bd = 999; for (let t = from; t < to; t += 0.005) { const d = angDist(angleAt(t, L), gap); if (d < bd) { bd = d; best = t; } } return best; };

test('a Halloween-only game', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(!eligible(3, [], null).includes('mummy-wrap')); assert.ok(eligible(3, [], 'halloween').includes('mummy-wrap'));
});

test('the spin speeds up; judging: centre = perfect, inside = good, outside = miss', () => {
  const L = LEVEL.normal;
  assert.equal(angleAt(0, L), 0); assert.ok(angleAt(PLAY_S, L) - angleAt(PLAY_S - 1, L) > angleAt(1, L) - angleAt(0, L));
  assert.equal(angDist(350, 10), 20); assert.equal(angDist(370, 10), 0);
  assert.deepEqual([judge(100, 100, 20), judge(110, 100, 20), judge(119, 100, 20), judge(125, 100, 20)], [2, 1, 1, 0]);
  assert.ok(LEVEL.hard.half < LEVEL.easy.half && LEVEL.hard.w1 > LEVEL.easy.w1);
});

test('a spinner: a hit adds wraps and moves the gap ahead; a miss slips one off and fumbles; time never goes back', () => {
  const L = LEVEL.normal, off = [150, 200, 250, 120], S = createSpinner(L, off);
  const t1 = when(L, S.gap, 0); assert.equal(S.tap(t1), 2); assert.equal(S.wraps, 2); assert.equal(S.k, 1);
  assert.ok(Math.abs(angDist(S.gap, angleAt(t1, L) + 200)) < 1e-6, 'the next gap sits an offset ahead of where it was hit');
  const tm = when(L, S.gap + 120, t1 + 0.05); assert.equal(S.tap(tm), 0); assert.equal(S.wraps, 1);
  assert.equal(S.tap(tm + FUMBLE_S / 2), null, 'fumbling'); assert.equal(S.tap(tm - 0.1), null, 'before the last tap');
  const t2 = when(L, S.gap, tm + FUMBLE_S); assert.equal(S.tap(t2), 2); assert.equal(S.wraps, 3);
  const s2 = createSpinner(L, off); s2.tap(0.01); assert.equal(s2.wraps, 0, 'never below zero');
});

test('the server accepts taps only from a sane time and judges them itself', () => {
  const g = mk(2); g.act(1, 'tap', { t: 0.5 }); toPlay(g); assert.equal(g.state().scores[1], 0);
  step(g, 2);
  const S = g._S[1], L = g._L, t = when(L, S.gap, 0.9, 2.2);
  for (const bad of [null, 3, { t: 'x' }, { t: -1 }, { t: NaN }, { t: g._t + 1 }, { t: g._t - 2 }]) g.act(1, 'tap', bad);
  assert.equal(S.lastT, -1, 'nothing judged');
  g.act(1, 'tap', { t }); assert.equal(g.state().scores[1], 2); assert.equal(g.state().k[1], 1);
});

test('1-4 players: ends by the clock, the best timer wins, every pid once', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 80 + n); toPlay(g); let total = READY_S;
    const plan = Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, null]));
    while (!g.over) {
      if (g.state().phase === 'play') for (let p = 1; p <= n; p++) {
        const S = g._S[p], T = g._t;
        if (plan[p] == null || plan[p] < S.lastT) plan[p] = when(g._L, S.gap + (p - 1) * 9, Math.max(T, S.fumble, S.lastT) + 0.01);
        if (T >= plan[p] && T - plan[p] < 0.6 && plan[p] <= PLAY_S) { g.act(p, 'tap', { t: plan[p] }); plan[p] = null; }
      }
      g.step(0.05); total += 0.05;
    }
    assert.ok(total <= READY_S + PLAY_S + END_S + 0.2 && total <= meta.seconds);
    const r = g.result(); assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'wraps');
    assert.deepEqual(r.order[0], [1]); assert.ok(r.scores[1] > 30, `perfect timing wraps a lot (${r.scores[1]})`);
  }
});

test('an idle player never beats a careful one; mashing does not pay', () => {
  const g = mk(3); toPlay(g); let plan = null;
  while (!g.over) {
    if (g.state().phase === 'play') {
      const S = g._S[2], T = g._t;
      if (plan == null || plan < S.lastT) plan = when(g._L, S.gap, Math.max(T, S.lastT) + 0.01);
      if (T >= plan && plan <= PLAY_S) { g.act(2, 'tap', { t: plan }); plan = null; }
      g.act(3, 'tap', { t: T });                    // mash every step
    }
    g.step(0.05);
  }
  const sc = g.result().scores; assert.ok(sc[2] > sc[3] && sc[2] > sc[1], JSON.stringify(sc)); assert.ok(sc[3] < 8, `masher ${sc[3]}`);
  const h = mk(2); step(h, meta.seconds); assert.deepEqual(h.result().order, [[1, 2]]);
});

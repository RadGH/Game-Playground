import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, planRound, phaseAt, answerOf, pointsFor, judgeMs, slackMs, TAU, ROUNDS, SHOW_S, PLAN, CLOSEST_BONUS } from '../js/games/merry-go-guess/sim.js';

const mk = (n, seed = 6) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty: 'normal' });
const until = (g, f) => { let k = 0; while (!f(g.state()) && k++ < 10000 && !g.over) g.step(0.05); };

test('every planned round from 300 seeds: the horse passes the bell during the show, the answer lands on the bell, the ride never stops or runs backwards', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = makeRng(seed);
    for (let i = 0; i < ROUNDS; i++) {
      const R = planRound(rng, i), ans = answerOf(R);
      assert.ok(ans > 0.5 && ans < 9, `seed ${seed} r${i}: answer ${ans}`);
      const p0 = phaseAt(R, 0), p1 = phaseAt(R, SHOW_S); assert.ok(Math.floor(p1 / TAU) > Math.floor(p0 / TAU), 'passes the bell in the show');
      const end = phaseAt(R, SHOW_S + ans); assert.ok(Math.abs(end / TAU - Math.round(end / TAU)) < 1e-3, 'lands on the bell');
      assert.equal(Math.round(end / TAU) - Math.floor(p1 / TAU), R.laps);
      assert.ok(R.w + R.a * (SHOW_S + ans) > 0.3, 'still turning');
      assert.equal(R.kind, PLAN[i].kind);
    }
  }
});

test('points: 10 spot on, 0 once slack is used up; the phone\'s time is kept honest', () => {
  assert.equal(pointsFor(0, 3), 10); assert.equal(pointsFor(slackMs(3), 3), 0); assert.equal(pointsFor(null, 3), 0);
  assert.ok(pointsFor(300, 3) > 5 && pointsFor(300, 3) < 10);
  assert.equal(judgeMs(1000, 1200), 1000); assert.equal(judgeMs(100, 1500), 800); assert.equal(judgeMs(5000, 1200), 1250); assert.equal(judgeMs('x', 900), 950);
});

test('nothing gives the answer away before the reveal; first ring is final; junk refused', () => {
  const g = mk(2); until(g, s => s.phase === 'show');
  let s = g.state(); assert.ok(!('ans' in s) && !JSON.stringify(s).includes('ans'));
  g.act(1, 'ring', { r: 0, ms: 100 }); assert.equal(g.priv(1).rung, null, 'no ringing in the show');
  until(g, s2 => s2.phase === 'dark'); s = g.state(); assert.ok(!JSON.stringify(s).includes('ans')); assert.ok(!('left' in s), 'no clock in the dark');
  for (const bad of [null, 5, { r: 3, ms: 10 }, { ms: 10 }]) g.act(1, 'ring', bad);
  assert.equal(g.priv(1).rung, null);
  for (let i = 0; i < 20; i++) g.step(0.05);
  g.act(1, 'ring', { r: 0, ms: 1000 }); g.act(1, 'ring', { r: 0, ms: 50 });
  assert.equal(g.priv(1).rung, 1000);
  g.act(2, 'ring', { r: 0, ms: 900 });
  until(g, s2 => s2.phase === 'reveal'); s = g.state();
  assert.deepEqual(Object.keys(s.reveal.rings).sort(), ['1', '2']); assert.ok(s.reveal.ans > 0);
});

test('a perfect ringer beats a sloppy one; closest gets the bonus', () => {
  const g = mk(2, 9); let perfect = 0, dark = -1, round = -1;
  while (!g.over) {
    const s = g.state();
    if (s.phase === 'dark') {
      if (round !== s.round) { round = s.round; dark = 0; }
      const ans = answerOf({ ps: s.ps, w: s.w, a: s.a, laps: s.laps }) * 1000;
      if (g.priv(1).rung == null && dark >= ans) { g.act(1, 'ring', { r: s.round, ms: Math.round(ans) }); perfect++; }
      if (g.priv(2).rung == null && dark >= ans + 500) g.act(2, 'ring', { r: s.round, ms: Math.round(ans + 500) });
      dark += 50;
    }
    g.step(0.05);
  }
  assert.equal(perfect, ROUNDS);
  const r = g.result(); assert.deepEqual(r.order, [[1], [2]]); assert.equal(r.scores[1], ROUNDS * (10 + CLOSEST_BONUS));
  assert.equal(r.unit, meta.unit);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s), nobody rings: ends by itself in time, all zero, everyone placed`, () => {
  const g = mk(n, 20 + n); let k = 0; while (!g.over) { g.step(0.05); k++; }
  assert.ok(k * 0.05 <= meta.seconds, `${k * 0.05} s`);
  const r = g.result(); assert.equal(r.order.length, 1); assert.equal(r.order[0].length, n); assert.ok(Object.values(r.scores).every(v => v === 0));
});

test('the longest possible game still fits the clock', () => {
  let worst = 0;
  for (let seed = 1; seed <= 300; seed++) { const g = mk(1, seed); let k = 0; while (!g.over) { g.step(0.05); k++; } worst = Math.max(worst, k * 0.05); }
  assert.ok(worst <= meta.seconds - 1, `worst ${worst}`);
});

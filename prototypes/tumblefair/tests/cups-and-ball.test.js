import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeRound, ballAfter, cupsAt, streakBonus, CUPS, LEVELS } from '../js/games/cups-and-ball/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A guessing bot: `eye` = chance of following the ball right (1 = always), `delay` = how long it takes to tap. */
function cupBot(g, pid, { eye = 1, delay = 0.4, seed = 1 } = {}) {
  const r = makeRng(seed); let done = -1;
  return () => {
    if (g._ph !== 'guess' || done === g._r || g._t < delay) return;
    done = g._r; const R = g._rounds[g._r], ball = ballAfter(R);
    g.act(pid, 'pick', { i: r() < eye ? ball : (ball + 1 + r.int(0, R.n - 2)) % R.n, r: g._r });
  };
}
function run(g, bots) { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; }

test('a round: fixed from the seed, 3 then 4 then 5 cups, longer and quicker shuffles later', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const a = CUPS.map((_, r) => makeRound(makeRng(8), r, d)), b = CUPS.map((_, r) => makeRound(makeRng(8), r, d));
    assert.deepEqual(a, b);
    a.forEach((R, r) => { assert.equal(R.n, CUPS[r]); assert.ok(R.start >= 0 && R.start < R.n); for (const m of R.mv) { assert.ok(m[3] >= 0 && m[4] < R.n && m[3] <= m[4]); } });
    const avg = R => R.mv.reduce((s, m) => s + m[1], 0) / R.mv.length;
    assert.ok(avg(a[6]) < avg(a[0]), `${d}: later moves are quicker`);
    assert.ok(a[6].mv.length > a[0].mv.length);
  }
  assert.ok(LEVELS.hard.d1 < LEVELS.normal.d1 && LEVELS.normal.d1 < LEVELS.easy.d1);
});

test('fake-outs and peeks never move the ball; the drawn cups end where ballAfter says', () => {
  let fakes = 0, doubles = 0;
  for (let s = 1; s < 40; s++) for (let r = 0; r < CUPS.length; r++) {
    const R = makeRound(makeRng(s), r, 'hard');
    fakes += R.mv.filter(m => m[2] !== 0).length; doubles += R.mv.filter(m => m.length > 5).length;
    const only = { ...R, mv: R.mv.filter(m => m[2] === 0) };
    assert.equal(ballAfter(R), ballAfter(only), 'fakes change nothing');
    const end = cupsAt(R, 1e9);
    assert.equal(Math.round(end[R.start].slot), ballAfter(R), 'the ball cup is drawn where the server scores it');
    assert.deepEqual(end.map(c => Math.round(c.slot)).sort(), [...Array(R.n).keys()], 'one cup a slot');
    for (const m of R.mv) { const mid = cupsAt(R, m[0] + m[1] / 2); for (const c of mid) assert.ok(c.slot >= -0.01 && c.slot <= R.n - 0.99); }
  }
  assert.ok(fakes > 30 && doubles > 10, `${fakes} fake-outs, ${doubles} double swaps`);
});

test('scoring: right = 3, +1 quick, streak +1 then +2; a miss resets; first tap counts; bad taps ignored', () => {
  assert.deepEqual([1, 2, 3, 4].map(streakBonus), [0, 1, 2, 2]);
  const g = mk(2, 5);
  while (g._ph !== 'guess') g.step(0.05);
  const R = g._rounds[0], ball = ballAfter(R);
  for (const bad of [null, {}, { i: -1 }, { i: 9 }, { i: 1.5 }, { i: 0, r: 4 }]) g.act(1, 'pick', bad);
  g.act(7, 'pick', { i: ball });
  assert.equal(g._P[1].pick, null);
  g.act(1, 'pick', { i: ball, r: 0 }); g.act(1, 'pick', { i: (ball + 1) % R.n, r: 0 });
  assert.equal(g._P[1].pick, ball, 'the first tap is the answer');
  assert.ok(!('picks' in g.state()), 'nobody sees a pick before the reveal');
  assert.deepEqual(g.state().pk, [1]);
  for (let i = 0; i < 30; i++) g.step(0.05);                       // 1.5 s later the second player taps wrong
  g.act(2, 'pick', { i: (ball + 1) % R.n });
  const ev = []; while (g._ph === 'guess') { g.step(0.05); ev.push(...g.events.splice(0)); }
  const rv = ev.find(e => e.e === 'reveal');
  assert.equal(rv.got[1], 4, 'right and quick'); assert.equal(rv.got[2], 0);
  assert.equal(g.state().ball, ball); assert.equal(g.state().picks[2], (ball + 1) % R.n);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself, the sharp eye wins, every pid once, small state`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => cupBot(g, i + 1, i === 0 ? { eye: 1, delay: 0.3, seed: 1 } : { eye: 0.55 - i * 0.1, delay: 0.5 + i * 0.4, seed: i + 2 }));
  let max = 0; const { t } = (() => { let t2 = 0; while (!g.over && t2 < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; max = Math.max(max, JSON.stringify(g.state()).length); t2 += 0.05; } return { t: t2 }; })();
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 36, `the perfect bot scored ${r.scores[1]}`);
  if (n > 1) assert.deepEqual(r.order[0], [1]);
  if (n === 1) assert.equal(r.medal, 2 + (r.scores[1] >= 38 ? 1 : 0));
  assert.ok(max < 700, `state up to ${max} bytes`);
});

test('a good eye beats a sloppy one at every difficulty; everyone idle = everyone ties on 0', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 13, d); run(g, [cupBot(g, 1, { eye: 0.9, seed: 2 }), cupBot(g, 2, { eye: 0.4, delay: 1.5, seed: 3 })]);
    const r = g.result(); assert.ok(r.scores[1] > r.scores[2], `${d}: ${JSON.stringify(r.scores)}`);
  }
  const idle = mk(3, 2); const { t } = run(idle, []);
  assert.equal(idle.result().order.length, 1); assert.ok(t < meta.seconds);
});

test('same seed, same match; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => cupBot(g, p, { eye: 0.3 * p, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeWall, shift, planGame, maxScore, LEVEL, ROUNDS, SUBJECTS, RIGHT, FIRST, WRONG } from '../js/games/shifty-portraits/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const mk = (n, seed = 4, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
const until = (g, f) => { let k = 0; while (!f(g.state()) && k++ < 10000 && !g.over) g.step(0.05); };
const placed = r => r.order.flat().sort((a, b) => a - b);
const diff = (a, b) => a.map((p, i) => p.join() !== b[i].join() ? i : -1).filter(i => i >= 0);

test('meta: a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
});

test('walls and shifts: every subject different, every change visible, exactly the asked number of portraits change', () => {
  for (let seed = 1; seed < 200; seed++) for (const d of ['easy', 'normal', 'hard']) {
    const rng = makeRng(seed), L = LEVEL[d], n = L.size[0] * L.size[1], w = makeWall(rng, n);
    assert.equal(new Set(w.map(p => p[0])).size, n, 'no two portraits share a face');
    for (const count of [1, 2, 3]) {
      const s = shift(rng, w, count);
      assert.equal(s.changed.length, count, `seed ${seed}: ${count} changed`);
      assert.deepEqual(diff(w, s.wall), s.changed, 'the changed list is exactly the portraits that look different');
      assert.equal(new Set(s.wall.map(p => p[0])).size, n, 'still no two faces alike');
      for (const p of s.wall) assert.ok(p[0] >= 0 && p[0] < SUBJECTS.length);
    }
  }
});

test('the plan: the hall keeps its changes from round to round; harder = bigger wall and more changes', () => {
  const P = planGame(makeRng(5), 'normal');
  assert.equal(P.rounds.length, ROUNDS);
  for (let r = 1; r < ROUNDS; r++) assert.deepEqual(P.rounds[r].before, P.rounds[r - 1].after);
  const H = planGame(makeRng(5), 'hard'), E = planGame(makeRng(5), 'easy');
  assert.ok(H.rounds[0].before.length > P.rounds[0].before.length);
  const sum = p => p.rounds.reduce((n, r) => n + r.changed.length, 0);
  assert.ok(sum(H) > sum(P) && sum(P) > sum(E));
  assert.ok(E.study[1] > P.study[1], 'easy: a longer look');
});

test('phases, and the answer never shows before the reveal', () => {
  const g = mk(2);
  until(g, s => s.phase === 'study'); assert.ok(g.state().wall);
  until(g, s => s.phase === 'dark'); assert.equal(g.state().wall, undefined, 'lights out: nothing to see');
  until(g, s => s.phase === 'guess'); const s = g.state();
  assert.ok(s.wall && s.need >= 1); assert.equal(s.changed, undefined); assert.ok(!JSON.stringify(s).includes('changed'));
  assert.ok(JSON.stringify(s).length < 600, 'small state');
});

test('taps: right +3, first finder +1, wrong -1 (never below 0), only as many taps as changes, junk refused, all done ends early', () => {
  const g = mk(3, 8);
  until(g, s => s.phase === 'guess');
  const R = g.plan.rounds[0], right = R.changed[0], wrong = [...Array(R.after.length).keys()].find(i => !R.changed.includes(i));
  for (const bad of [-1, 99, 1.5, 'x', null]) g.act(1, 'tap', bad);
  g.act(2, 'tap', right); g.act(1, 'tap', right); g.act(1, 'tap', right);
  g.act(3, 'tap', wrong);
  assert.deepEqual(g.priv(1).taps, [right]);
  assert.equal(g.state().phase, 'guess');
  g.act(9, 'tap', right);
  for (let i = 0; i < 10; i++) g.step(0.05);
  const st = g.state(); assert.equal(st.phase, 'reveal', 'everyone tapped: ends early');
  assert.equal(st.gain[2], RIGHT + FIRST, 'first to find it'); assert.equal(st.gain[1], RIGHT); assert.equal(st.gain[3], 0, 'a wrong tap from 0 stays at 0');
  assert.deepEqual(st.changed, R.changed);
  g.act(1, 'tap', wrong); assert.deepEqual(g.state().taps[1], [right], 'no tapping during the reveal');
});

/** A bot that remembers the wall it studied and taps what differs; `sloppy` taps the first portraits instead. */
function play(g, skill) {
  const seen = {}, mem = {};
  let rr = -1;
  while (!g.over) {
    const s = g.state();
    if (s.phase === 'study') for (const p of Object.keys(skill)) mem[p] = s.wall;
    if (s.phase === 'guess' && rr !== s.round) {
      rr = s.round;
      for (const [p, how] of Object.entries(skill)) {
        const pid = +p, d = diff(mem[p], s.wall);
        const picks = how === 'good' ? d : how === 'half' ? [d[0], ...[...Array(s.wall.length).keys()].filter(i => !d.includes(i))] : [...Array(s.wall.length).keys()];
        for (const i of picks.slice(0, s.need)) g.act(pid, 'tap', i);
      }
    }
    g.step(0.05);
  }
  return g.result();
}

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp-eyed player beats a half-sharp one and a guesser; whole game in time`, () => {
  const g = mk(4, 12, d); const r = play(g, { 1: 'good', 2: 'half', 3: 'guess' });
  assert.deepEqual(placed(r), [1, 2, 3, 4]);
  assert.ok(r.scores[1] > r.scores[2] && r.scores[1] > r.scores[3] * 2, JSON.stringify(r.scores));
  assert.deepEqual(r.order[0], [1]); assert.equal(r.unit, 'points');
  const solo = mk(1, 3, d); play(solo, { 1: 'good' }); assert.equal(solo.result().scores[1], maxScore(solo.plan, true), 'a perfect solo player gets the maximum');
});

test('ends by itself within meta.seconds for 1-4 players at every difficulty; same seed = same game', () => {
  for (let n = 1; n <= 4; n++) for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(n, 30 + n, d); let t = 0;
    while (!g.over && t < meta.seconds + 1) { g.step(0.05); t += 0.05; }
    assert.ok(g.over); assert.ok(t <= meta.seconds, `${n} ${d}: ${t}`);
    assert.deepEqual(placed(g.result()), Array.from({ length: n }, (_, i) => i + 1));
  }
  const a = mk(3, 77, 'hard'), b = mk(3, 77, 'hard');
  assert.deepEqual(a.init(), b.init()); assert.deepEqual(play(a, { 1: 'good', 2: 'half' }), play(b, { 1: 'good', 2: 'half' }));
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 40 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).some(v => v >= 10), `the bots spotted changes: ${JSON.stringify(res.scores)}`);
  }
});

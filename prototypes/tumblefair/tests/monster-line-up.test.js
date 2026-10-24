import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, planQuiz, answerOf, rollMonster, pointsFor, judgeMs, QUESTIONS, LEVELS, ROUNDS, START_S, REVEAL_S, END_S, RIGHT, QUICK } from '../js/games/monster-line-up/sim.js';
import { monsterSvg } from '../js/games/monster-svg.js';
import { descOf } from '../js/games/monster-line-up/view.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const mk = (n, seed = 5, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'halloween' });
const placed = r => r.order.flat().sort((a, b) => a - b);
const count = (svg, part) => (svg.match(new RegExp(`data-part="${part}"`, 'g')) || []).length;
/** Play to the end; `pick(pid, g)` -> { i, ms } or null for each question. */
function play(g, pids, pick) {
  let t = 0;
  while (!g.over && t < meta.seconds + 5) {
    const s = g.state();
    if (s.phase === 'q' && !s.in.length) for (const p of pids) { const k = pick(p, s); if (k) g.act(p, 'pick', k); }
    g.step(0.05); t += 0.05;
  }
  return t;
}

test('a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(2, [], 'halloween').includes(meta.id)); assert.ok(!eligible(2, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  for (const d of Object.keys(LEVELS)) assert.ok(START_S + ROUNDS * (LEVELS[d].q + REVEAL_S) + END_S <= meta.seconds, d);
});

test('what is drawn is what is counted: eyes, legs, spots and horns', () => {
  const rng = makeRng(4);
  for (let i = 0; i < 300; i++) {
    const m = rollMonster(rng, i % 2 === 1), svg = monsterSvg(descOf(m, ['witch', 'top', 'bow', 'crown', 'pumpkin', 'cap']));
    assert.equal(count(svg, 'eye'), m[2]); assert.equal(count(svg, 'leg'), m[3]); assert.equal(count(svg, 'spot'), m[4]); assert.equal(count(svg, 'horn'), m[5]);
    assert.equal(count(svg, 'hat'), m[7] >= 0 ? 1 : 0);
  }
});

test('every question has one clear answer, by the difficulty\'s margin; quizzes come from the seed', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 30; seed++) {
    const P = planQuiz(makeRng(seed), d), L = LEVELS[d];
    assert.deepEqual(P, planQuiz(makeRng(seed), d)); assert.equal(P.length, ROUNDS);
    P.forEach((q, r) => {
      assert.equal(q.ms.length, L.counts[r]);
      assert.equal(answerOf(q.ms, q.q, L.lead, L.sizeLead), q.answer);
      const { f, most } = QUESTIONS[q.q], v = q.ms.map(m => m[f]), best = most ? Math.max(...v) : Math.min(...v);
      assert.equal(v.filter(x => x === best).length, 1, 'never a tie');
      assert.equal(v.indexOf(best), q.answer);
      if (f !== 6) assert.ok(v.filter((x, i) => i !== q.answer).every(x => Math.abs(x - best) >= L.lead), `${d}: leads by ${L.lead}`);
    });
    assert.ok(new Set(P.map(q => q.q)).size >= 4, 'a mix of questions');
  }
  // Tricky has more monsters than Family, and they are busier
  const n = d => planQuiz(makeRng(3), d).reduce((s, q) => s + q.ms.length, 0);
  assert.ok(n('hard') > n('normal') && n('normal') > n('easy'));
});

test('points: right = 5 + up to 5 for quick; wrong 0; the phone\'s time is kept inside what the server saw', () => {
  assert.equal(pointsFor(true, 500, 6), RIGHT + QUICK); assert.equal(pointsFor(true, 6000, 6), RIGHT); assert.equal(pointsFor(false, 100, 6), 0);
  assert.ok(pointsFor(true, 2000, 6) > pointsFor(true, 4000, 6));
  assert.equal(judgeMs(100, 3000), 3000 - 700, 'cannot claim a much quicker tap than the server allows'); assert.equal(judgeMs(9999, 1000), 1050); assert.equal(judgeMs('x', 1000), 1050);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): every difficulty ends by itself in time, everyone placed once`, () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(n, 30 + n, d), t = play(g, Array.from({ length: n }, (_, i) => i + 1), (p, s) => ({ i: answerOf(s.ms, s.q, 1, 0.001), ms: 1500 }));
    assert.ok(g.over); assert.ok(t <= meta.seconds, `${d}: ${t}`);
    const r = g.result(); assert.deepEqual(placed(r), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, meta.unit);
    for (const p of placed(r)) assert.ok(r.scores[p] >= ROUNDS * RIGHT, 'a counter gets every one right');
  }
  assert.equal(mk(1).init().solo, true);
});

test('a careful, quick counter beats a slow guesser at every difficulty; first tap is final; idlers score 0', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const seed of [1, 2, 3]) {
    const g = mk(3, seed, d);
    play(g, [1, 2], (p, s) => p === 1 ? { i: answerOf(s.ms, s.q, 1, 0.001), ms: 1200 } : { i: 0, ms: 4000 });
    const r = g.result();
    assert.ok(r.scores[1] > r.scores[2], `${d}: ${r.scores[1]} vs ${r.scores[2]}`); assert.equal(r.scores[3], 0); assert.deepEqual(r.order[0], [1]);
  }
  const g = mk(2, 8); while (g.state().phase !== 'q') g.step(0.05);
  const s = g.state(), right = s.ms.length ? answerOf(s.ms, s.q, 1, 0.001) : 0;
  g.act(1, 'pick', { i: (right + 1) % s.ms.length, ms: 900 }); g.act(1, 'pick', { i: right, ms: 950 });
  for (const d of [null, 5, { i: 9 }, { i: -1 }, { i: 1.5 }]) g.act(2, 'pick', d);
  g.act(7, 'pick', { i: 0 }); g.act(2, 'tap', { i: 0 });
  assert.deepEqual(g.state().in, [1], 'only one valid pick so far');
  while (g.state().phase === 'q') g.step(0.05);
  assert.equal(g.state().reveal.picks[1], (right + 1) % s.ms.length); assert.equal(g.state().scores[1], 0);
});

test('same seed + same taps = same game; the state stays small', () => {
  const run = () => { const g = mk(4, 11); play(g, [1, 2, 3, 4], (p, s) => ({ i: p % s.ms.length, ms: 1000 + p * 300 })); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
  const g = mk(4, 11, 'hard'); let max = 0; while (!g.over) { g.step(0.05); max = Math.max(max, JSON.stringify(g.state()).length); }
  assert.ok(max < 420, `state ${max} bytes`);
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 50 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v >= 20), `bots counted: ${JSON.stringify(res.scores)}`);
  }
});

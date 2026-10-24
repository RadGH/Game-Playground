import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeTune, showTime, goTime, LEVELS, FULL, FIRST, MAX_LEN } from '../js/games/carousel-recall/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A carousel bot that only knows what it SAW: it writes down each lit animal from the state during the show, then
 *  taps them back `gap` seconds apart. `forgets` = the tune length at which it starts slipping (it taps the wrong
 *  animal at that step and every later round). */
function crBot(g, pid, { gap = 0.3, forgets = 99 } = {}) {
  const seen = []; let wait = 0;
  return () => {
    const s = g.state();
    if (s.phase === 'show' && s.lit >= 0) seen[s.k] = s.lit;
    if (s.phase !== 'go' || s.out.includes(pid) || s.done.includes(pid)) { wait = 0; return; }
    wait += 0.05; if (wait < gap) return; wait = 0;
    const i = s.prog[pid], a = seen[i];
    g.act(pid, 'tap', { r: s.round, i: i >= forgets - 1 ? (a + 1) % g._level.animals : a });
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('the tune: never three of one animal in a row; it is the SAME tune each round with one more on the end', () => {
  for (let s = 1; s < 30; s++) for (const n of [5, 6, 8]) {
    const t = makeTune(makeRng(s), n); assert.equal(t.length, MAX_LEN);
    for (let i = 2; i < t.length; i++) assert.ok(!(t[i] === t[i - 1] && t[i] === t[i - 2]));
    assert.ok(t.every(a => a >= 0 && a < n));
  }
  const g = mk(1, 5), lens = [], tunes = []; let r = -1;
  run(g, [() => { const s = g.state(); if (s.round !== r && s.phase === 'show') { r = s.round; lens.push(s.len); } if (s.phase === 'tally' && tunes.length === r) tunes.push(s.tune.join()); }]);
  assert.deepEqual(lens.slice(0, 3), [LEVELS.normal.start, LEVELS.normal.start + 1, LEVELS.normal.start + 2]);
  for (let i = 1; i < tunes.length; i++) assert.ok(tunes[i].startsWith(tunes[i - 1]), 'the same tune, one longer');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots, ends by itself inside the clock, best memory wins`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => crBot(g, i + 1, { gap: 0.25 + i * 0.15, forgets: i === 0 ? 99 : 7 - i }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(r.best[1] >= 7, `best run ${r.best[1]}`);
  if (n > 1) { assert.equal(r.order[0][0], 1); assert.ok(ev.some(e => e.e === 'slip')); }
  if (n === 1) assert.equal(typeof r.medal, 'number');
  assert.ok(JSON.stringify(g.state()).length < 400, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp memory beats one that slips at five, and the rounds fit the clock`, () => {
  const g = mk(2, 7, d); const { t } = run(g, [crBot(g, 1), crBot(g, 2, { forgets: 5 })]);
  const s = g.result().scores; assert.ok(s[1] > s[2], `${s[1]} vs ${s[2]}`);
  assert.ok(t <= meta.seconds);
  const L = LEVELS[d]; assert.ok(showTime(L, 8) + goTime(L, 8) < 22, 'a long round is still short');
});

test('scoring: 1 a right tap, +2 for the whole tune, +1 for the first to finish; a slip puts you out for the round only', () => {
  const g = mk(2, 11);
  while (g._phase !== 'go') g.step(0.05);
  const tune = g._tune, len = g._len, r = g._round;
  for (let i = 0; i < len; i++) g.act(1, 'tap', { r, i: tune[i] });
  assert.equal(g._stats[1].pts, len + FULL + FIRST);
  g.act(2, 'tap', { r, i: tune[0] }); g.act(2, 'tap', { r, i: (tune[1] + 1) % g._level.animals }); g.act(2, 'tap', { r, i: tune[2] });
  assert.equal(g._stats[2].pts, 1, 'kept the one it got right, then out');
  assert.ok(g._phase === 'tally', 'everyone done or out: the round ends at once');
  while (g._phase !== 'go') g.step(0.05);
  assert.equal(g._len, len + 1); assert.ok(!g._stats[2].out, 'back in for the next round');
  for (const bad of [null, {}, { r: r, i: tune[0] }, { r: g._round, i: 99 }, { r: g._round, i: 1.5 }]) g.act(2, 'tap', bad);
  assert.equal(g._stats[2].prog, 0, 'old-round and nonsense taps are ignored');
});

test('same seed, same tune and the same result', () => {
  const once = () => { const g = mk(3, 9); run(g, [1, 2, 3].map(p => crBot(g, p, { forgets: 4 + p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
});

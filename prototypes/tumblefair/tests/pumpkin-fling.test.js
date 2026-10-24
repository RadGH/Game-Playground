import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import * as game from '../js/games/pumpkin-fling/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const { meta, flight, pingPong, armAt, pointsFor, bestFor, valid, FLINGS, FLIGHT, WALL, BUCKET_BONUS, LEVELS, ARM_MIN, ARM_MAX, START_S } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = (n, seed = 3, difficulty = 'normal') => game.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
const step = (g, s) => { const ev = []; for (let i = 0; i < Math.round(s / 0.05) && !g.over; i++) { g.step(0.05); ev.push(...g.events.splice(0)); } return ev; };
/** Fling whenever ready. `how(pid, k, init)` -> { p, a }. */
function playAll(g, pids, how) {
  const ev = []; let guard = 0;
  while (!g.over && guard++ < 3000) {
    const st = g.state();
    for (const pid of pids) if (st.go && !st.busy[pid] && st.n[pid] < FLINGS) g.act(pid, 'fling', how(pid, st.n[pid], g.init()));
    g.step(0.05); ev.push(...g.events.splice(0));
  }
  return ev;
}
const careful = (_, k, init) => { const L = init.level, b = init.buckets[k]; return bestFor(b + init.bonus > init.wall - 2 ? b : init.wall - 2, init.winds[k]); };
/** A player whose taps are off by `err` seconds on both meters (at that difficulty's meter speeds), aiming like careful. */
const sloppy = (L, err) => (pid, k, init) => {
  const b = careful(pid, k, init), tp = b.p * L.power / 2 + err, ta = 0.5 * L.arm + err;
  return { p: Math.round(pingPong(tp, L.power) * 1000) / 1000, a: Math.round(armAt(ta, L.arm) * 10) / 10 };
};
function checkRanked(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  return r;
}

test('a Halloween holiday game, offered only in its season; rules card 2-4 lines', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(meta.seconds >= 45 && meta.seconds <= 75);
});

test('the arm swings one way from flat to straight up; about halfway throws furthest; more power goes further', () => {
  assert.equal(armAt(0, 1), ARM_MIN); assert.equal(armAt(1, 1), ARM_MAX); assert.equal(armAt(5, 1), ARM_MAX);
  for (let t = 0.05; t <= 1; t += 0.05) assert.ok(armAt(t, 1) > armAt(t - 0.05, 1));
  const at = a => flight(0.6, a, 0).d;
  assert.ok(at(45) > at(25) && at(45) > at(70) && at(70) > at(85), 'a lob goes up, not along');
  assert.ok(flight(0.9, 45, 0).d > flight(0.5, 45, 0).d + 30);
});

test('the graveyard wall: past it is lost (0), in the patch scores its metres, the bucket adds the bonus', () => {
  const big = flight(1, 45, 0); assert.ok(big.d > WALL); assert.equal(big.lie, 'woods'); assert.equal(pointsFor(big, 80, 3), 0);
  const ok = flight(0.6, 45, 0); assert.equal(ok.lie, 'patch'); assert.equal(pointsFor(ok, 20, 3), Math.round(ok.d));
  assert.equal(pointsFor(ok, ok.d + 2, 3), Math.round(ok.d) + BUCKET_BONUS); assert.equal(pointsFor(ok, ok.d + 4, 3), Math.round(ok.d));
  // a tailwind carries further, a headwind less
  assert.ok(flight(0.6, 45, 5).d > ok.d + 15 && flight(0.6, 45, -5).d < ok.d - 15);
  // bestFor finds a throw that lands where it aims
  for (const [d, w] of [[100, 0], [115, 6], [70, -6]]) { const b = bestFor(d, w); assert.ok(Math.abs(flight(b.p, b.a, w).d - d) < 1.5, `${d} with wind ${w}`); }
});

test('the bucket comes from the seed, is the same for everyone, and moves further down the field each fling', () => {
  for (let seed = 1; seed < 20; seed++) {
    const a = make(2, seed).init(), b = make(2, seed).init();
    assert.deepEqual(a.buckets, b.buckets); assert.deepEqual(a.winds, b.winds);
    assert.ok(a.buckets.every(x => x > 50 && x < WALL)); assert.ok(a.buckets[2] > a.buckets[0] - 10);
  }
  const L = make(1, 1, 'hard').init(); assert.ok(Math.max(...L.winds.map(Math.abs)) <= LEVELS.hard.wind + 1e-9);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): three flings each at every difficulty, best one scores, the game ends by itself in time`, () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(n, 20 + n, d); let t = 0, guard = 0; const ev = [];
    while (!g.over && guard++ < 3000) { const st = g.state(); for (const pid of pidsOf(n)) if (st.go && !st.busy[pid] && st.n[pid] < FLINGS) g.act(pid, 'fling', careful(pid, st.n[pid], g.init())); g.step(0.05); t += 0.05; ev.push(...g.events.splice(0)); }
    assert.ok(g.over); assert.ok(t <= meta.seconds, `${t}s`);
    assert.equal(ev.filter(e => e.e === 'land').length, FLINGS * n);
    const r = checkRanked(g, n); for (const pid of pidsOf(n)) assert.ok(r.scores[pid] >= WALL - 8, `${d}: ${r.scores[pid]}`);
  }
});

test('a careful flinger beats a sloppy one at every difficulty; doing nothing never beats trying', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const L = LEVELS[d];
    for (const seed of [1, 2, 3, 4]) {
      const g = make(3, seed, d);
      playAll(g, pidsOf(3).slice(0, 2), (pid, k, init) => pid === 10 ? careful(pid, k, init) : sloppy(L, 0.25)(pid, k, init));
      const r = checkRanked(g, 3);
      assert.ok(r.scores[10] > r.scores[11], `${d} seed ${seed}: careful ${r.scores[10]} vs sloppy ${r.scores[11]}`);
      assert.equal(r.scores[12], 0); assert.deepEqual(r.order[r.order.length - 1], [12]);
    }
  }
});

test('flings are refused before the start, while flying, after three, and when the numbers are nonsense', () => {
  const g = make(1, 5);
  g.act(10, 'fling', { p: 0.6, a: 45 }); assert.equal(g.state().n[10], 0, 'before the start');
  step(g, START_S + 0.1);
  for (const d of [null, 'x', { p: 2, a: 45 }, { p: 0.5, a: 5 }, { p: 0.5, a: 95 }, { p: NaN, a: 45 }, { p: 0.5 }]) { g.act(10, 'fling', d); assert.ok(!valid(d)); }
  g.act(10, 'swing', { p: 0.5, a: 45 }); g.act(99, 'fling', { p: 0.5, a: 45 });
  assert.equal(g.state().n[10], 0);
  g.act(10, 'fling', { p: 0.6, a: 45 }); g.act(10, 'fling', { p: 0.6, a: 45 }); assert.equal(g.state().n[10], 1, 'not while flying');
  step(g, FLIGHT + 0.1); g.act(10, 'fling', { p: 0.6, a: 45 }); step(g, FLIGHT + 0.1); g.act(10, 'fling', { p: 0.6, a: 45 }); step(g, FLIGHT + 0.1);
  g.act(10, 'fling', { p: 0.6, a: 45 }); assert.equal(g.state().n[10], 3);
  assert.ok(g.over);
});

test('same seed + same flings = same game; the state stays small', () => {
  const run = () => { const g = make(4, 9); const ev = playAll(g, pidsOf(4), careful); return JSON.stringify([ev, g.result()]); };
  assert.equal(run(), run());
  const g = make(4, 9); step(g, 2); assert.ok(JSON.stringify(g.state()).length < 160, JSON.stringify(g.state()));
  assert.ok(JSON.stringify(g.init()).length < 600);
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
    assert.ok(Object.values(res.scores).every(v => v >= 80), `bots flung well: ${JSON.stringify(res.scores)}`);
  }
});

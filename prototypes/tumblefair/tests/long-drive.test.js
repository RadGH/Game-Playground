import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import * as game from '../js/games/long-drive/sim.js';

const { meta, flight, lieAt, pingPong, needle, DRIVES, FLIGHT, POND, LEVELS, valid } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = (n, seed = 3, difficulty = 'normal') => game.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { const ev = []; for (let i = 0; i < Math.round(s / 0.05) && !g.over; i++) { g.step(0.05); ev.push(...g.events.splice(0)); } return ev; };
/** The best aim for drive k's wind (what a thoughtful player does with ◀ ▶). */
const aimFor = (g, k, p = 0.9) => { let best = 0, bx = 1e9; for (let aim = -game.AIM_MAX; aim <= game.AIM_MAX; aim++) { const f = flight(p, 0, aim, g.init().winds[k]); if (Math.abs(f.x) < bx) { bx = Math.abs(f.x); best = aim; } } return best; };
/** Swing whenever ready; `skill` 1 = locks power at p and a pure strike, lower = worse. */
function playAll(g, pids, { p = 0.9, a = 0, aim = null } = {}) {
  const ev = []; let guard = 0;
  while (!g.over && guard++ < 2000) {
    const st = g.state();
    for (const pid of pids) if (st.go && !st.busy[pid] && st.n[pid] < DRIVES) g.act(pid, 'swing', { p, a, aim: aim ?? aimFor(g, st.n[pid], p) });
    g.step(0.05); ev.push(...g.events.splice(0)); g.state();
  }
  return ev;
}
function checkRanked(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]], 'longest first');
  return r;
}

test('meters swing up and back; a pure strike goes further and straighter than a mishit', () => {
  assert.equal(pingPong(0, 1.2), 0); assert.ok(Math.abs(pingPong(0.6, 1.2) - 1) < 1e-9); assert.ok(pingPong(1.2, 1.2) < 1e-9);
  assert.equal(needle(0, 1), -1); assert.ok(Math.abs(needle(0.25, 1)) < 1e-9);
  const calm = { mph: 0, dir: 0 }, pure = flight(0.9, 0, 0, calm), hook = flight(0.9, -0.6, 0, calm), slice = flight(0.9, 0.6, 0, calm);
  assert.equal(pure.lie, 'fairway'); assert.ok(Math.abs(pure.x) < 0.01);
  assert.ok(pure.y > hook.y && pure.y > slice.y); assert.ok(hook.x < -10 && slice.x > 10);
  assert.ok(flight(1, 0, 0, calm).y > flight(0.5, 0, 0, calm).y + 60);
});

test('wind: a tailwind carries further, a headwind less, a crosswind pushes the ball; aim makes up for it', () => {
  const calm = flight(0.85, 0, 0, { mph: 0, dir: 0 }).y, tail = flight(0.85, 0, 0, { mph: 12, dir: 0 }).y, head = flight(0.85, 0, 0, { mph: 12, dir: Math.PI }).y;
  assert.ok(tail > calm + 15 && head < calm - 15);
  const right = flight(0.85, 0, 0, { mph: 15, dir: Math.PI / 2 }); assert.ok(right.x > 15);
  const fixed = flight(0.85, 0, -2, { mph: 15, dir: Math.PI / 2 }); assert.ok(Math.abs(fixed.x) < Math.abs(right.x));
});

test('lies: fairway, rough, trees, and the pond on the right at the long end (a drive in it scores nothing)', () => {
  assert.equal(lieAt(0, 200), 'fairway'); assert.equal(lieAt(30, 200), 'rough'); assert.equal(lieAt(-60, 200), 'trees');
  assert.equal(lieAt((POND.x0 + POND.x1) / 2, (POND.y0 + POND.y1) / 2), 'pond');
  const g = make(1, 3); g.step(1.3);
  g.act(10, 'swing', { p: 0.62, a: 0.62, aim: 0 }); const d = g.events.splice(0).find(e => e.e === 'drive');
  if (d.lie !== 'fairway') { step(g, FLIGHT + 0.1); assert.equal(g.result().scores[10], 0); }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): three drives each, best fairway drive scores, the game ends by itself`, () => {
  const g = make(n, 20 + n), ev = playAll(g, pidsOf(n));
  assert.ok(g.over); assert.ok(ev.some(e => e.e === 'end'));
  const r = checkRanked(g, n);
  for (const pid of pidsOf(n)) { assert.equal(r.drives[pid].length, DRIVES); assert.ok(r.scores[pid] > 230, `${r.scores[pid]} yds`); }
  assert.ok(ev.filter(e => e.e === 'stop').length === DRIVES * n);
});

for (const n of [2, 3, 4]) test(`${n} players: doing nothing never beats a player trying, even a wild one`, () => {
  for (const seed of [1, 2, 3]) {
    const g = make(n, seed), [active, ...idle] = pidsOf(n);
    playAll(g, [active], { p: 0.4, a: 0.95, aim: 4 });                        // an awful swing: into the trees
    const r = checkRanked(g, n);
    assert.deepEqual(r.order[0], [active]); for (const pid of idle) assert.equal(r.scores[pid], 0);
    assert.equal(r.order.length, 2, 'the idle ones tie');
  }
});

test('two equal drives tie; nobody swinging ends on the clock with everyone tied', () => {
  const g = make(2, 4); playAll(g, pidsOf(2));
  const r = checkRanked(g, 2); assert.equal(r.order.length, 1); assert.deepEqual(r.order[0].sort(), pidsOf(2));
  const g2 = make(3, 4); step(g2, meta.seconds + 1); assert.ok(g2.over); assert.equal(checkRanked(g2, 3).order.length, 1);
});

test('swings are refused while your ball is still flying, before the start, after three drives, or when the numbers are nonsense', () => {
  const g = make(1, 5);
  g.act(10, 'swing', { p: 0.9, a: 0, aim: 0 }); assert.equal(g.events.length, 0, 'not before the start');
  step(g, 1.3);
  for (const bad of [null, 5, { p: 2, a: 0, aim: 0 }, { p: 0.5, a: -3, aim: 0 }, { p: 0.5, a: 0, aim: 9 }, { p: 0.5, a: 0, aim: 0.5 }, { p: NaN, a: 0, aim: 0 }]) { assert.ok(!valid(bad)); g.act(10, 'swing', bad); }
  assert.equal(g.events.length, 0);
  g.act(10, 'swing', { p: 0.9, a: 0, aim: 0 }); g.act(10, 'swing', { p: 0.9, a: 0, aim: 0 });
  assert.equal(g.events.filter(e => e.e === 'drive').length, 1, 'one at a time');
  g.act(10, 'nope', {}); g.act(99, 'swing', { p: 0.9, a: 0, aim: 0 });
  assert.equal(g.events.filter(e => e.e === 'drive').length, 1);
});

test('everyone gets the same wind on the same drive; harder levels blow harder; same seed, same match', () => {
  const w = d => Math.max(...[1, 2, 3, 4, 5, 6].flatMap(s => make(1, s, d).init().winds.map(x => x.mph)));
  assert.ok(w('hard') > w('easy')); assert.ok(LEVELS.hard.power < LEVELS.easy.power);
  const run = () => { const g = make(3, 9); playAll(g, pidsOf(3), { p: 0.8, a: 0.1 }); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
});

test('round 12: the Halloween edition is looks only — same seed and swings give the same drives and result', () => {
  const run = season => { const g = game.create({ seed: 9, rng: makeRng(9), players: pidsOf(3).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty: 'normal', season }); const ev = playAll(g, pidsOf(3)); return { init: g.init(), ev, r: g.result() }; };
  assert.deepEqual(run('halloween'), run(null));
});

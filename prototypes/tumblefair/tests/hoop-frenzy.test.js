import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import * as game from '../js/games/hoop-frenzy/sim.js';
import { flyShot, release, idealPower, tolFor, qualityOf, pathAt, HOOP_R } from '../js/games/hoops-kit.js';

const { meta, SPOTS, LEVELS, PLAY, FIRE_AT, valid } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = (n, seed = 3, difficulty = 'normal') => game.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty });
/** Shoot whenever the ball is back, `spread` tolerances off the ideal power (0 = perfect, 2.5 = sloppy). */
function play(g, pids, spread = 0.5, seed = 1) {
  const rng = makeRng(seed), ev = []; let guard = 0;
  while (!g.over && guard++ < 3000) {
    const st = g.state(), D = g._debug;
    for (const pid of pids) if (st.go && !st.st[pid][2]) { const k = st.st[pid][0]; g.act(pid, 'shoot', { p: Math.max(0, Math.min(1, D.ideal(k) + (rng() * 2 - 1) * spread * D.tol(k))), ht: D.time }); }
    g.step(0.05); ev.push(...g.events.splice(0));
  }
  return ev;
}
function checkRanked(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]], 'best first');
  return r;
}

test('the kit: a perfect release drops, a weak one is short, a hard one is long; further needs more power', () => {
  const hoop = { x: 0, y: 3.05, z: -4, r: HOOP_R, nx: 0, nz: 1 };
  for (const d of [2.7, 3.9, 5.4, 7]) {
    const at = q => flyShot(release(0, 1.95, -4 + d, 0, -4, 3.05, q), hoop);
    assert.ok(at(0).made, `${d} m perfect`); assert.ok(at(0.4).made && at(-0.4).made, `${d} m inside the band`);
    assert.ok(!at(-4).made && !at(4).made, `${d} m far outside the band`);
    const p = at(0).path, end = pathAt(p, 99); assert.ok(end[1] < 3.05);
  }
  assert.ok(idealPower(5.4) > idealPower(2.7)); assert.ok(tolFor(2.7, 0.07) > tolFor(5.4, 0.07));
  assert.ok(Math.abs(qualityOf(idealPower(4), 4, 0.07)) < 1e-9);
  // a ball a long way to the side misses even with perfect power
  assert.ok(!flyShot(release(0, 1.95, 0, 0, -4, 3.05, 0, 0.5), hoop).made);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game of shooting ends by itself inside the room's clock`, () => {
  const g = make(n, 20 + n), ev = play(g, pidsOf(n), 0.5, n);
  assert.ok(g.over); assert.ok(ev.some(e => e.e === 'end'));
  const r = checkRanked(g, n);
  for (const pid of pidsOf(n)) { const [makes, shots] = r.makes[pid]; assert.ok(shots >= 22, `${shots} shots`); assert.ok(makes >= shots * 0.45, `${makes}/${shots}`); assert.ok(r.scores[pid] >= 30, `${r.scores[pid]} pts`); }
  assert.ok(ev.some(e => e.e === 'make' && e.lit), 'someone caught fire');
  assert.ok(ev.some(e => e.e === 'make' && e.gold), 'money balls in the last ten seconds');
  let steps = 0; const g2 = make(n, 5); while (!g2.over && steps < 2000) { g2.step(0.05); steps++; } assert.ok(steps * 0.05 <= meta.seconds, `${steps * 0.05}s`);
});

test('every difficulty: a good shooter beats a sloppy one; doing nothing scores nothing', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const seed of [1, 2, 3]) {
    const g = make(3, seed, d), [good, bad, idle] = pidsOf(3);
    const rng = makeRng(seed * 7); let guard = 0;
    while (!g.over && guard++ < 3000) {
      const st = g.state(), D = g._debug;
      for (const [pid, sp] of [[good, 0.6], [bad, 2.8]]) if (st.go && !st.st[pid][2]) { const k = st.st[pid][0]; g.act(pid, 'shoot', { p: Math.max(0, Math.min(1, D.ideal(k) + (rng() * 2 - 1) * sp * D.tol(k))), ht: D.time }); }
      g.step(0.05); g.events.length = 0;
    }
    const r = checkRanked(g, 3);
    assert.ok(r.scores[good] > r.scores[bad] * 1.4, `${d}/${seed}: ${r.scores[good]} vs ${r.scores[bad]}`);
    assert.equal(r.scores[idle], 0); assert.deepEqual(r.order.at(-1), [idle]);
  }
});

test('on fire doubles, a miss puts it out, money balls double, far marks are threes', () => {
  const g = make(1, 4), pid = 10, D = g._debug; for (let i = 0; i < 40; i++) g.step(0.05);
  const ev = [];
  for (let k = 0; k < 8; k++) { while (g.state().st[pid][2]) { g.step(0.05); ev.push(...g.events.splice(0)); } const kk = g.state().st[pid][0]; g.act(pid, 'shoot', { p: D.ideal(kk), ht: D.time }); for (let i = 0; i < 30; i++) { g.step(0.05); ev.push(...g.events.splice(0)); } }
  const makes = ev.filter(e => e.e === 'make');
  assert.equal(makes.length, 8, 'perfect shots before the slide all drop');
  assert.ok(makes.slice(0, FIRE_AT).every(m => !m.fire) && makes.slice(FIRE_AT).every(m => m.fire), 'fire from the fourth make');
  assert.deepEqual(makes.map(m => m.pts), makes.map((m, i) => (SPOTS[i % 4] >= game.THREE_AT ? 3 : 2) * (i >= FIRE_AT ? 2 : 1)));
  // a miss resets the streak
  while (g.state().st[pid][2]) g.step(0.05);
  g.act(pid, 'shoot', { p: 0, ht: D.time }); for (let i = 0; i < 40; i++) { g.step(0.05); ev.push(...g.events.splice(0)); }
  assert.ok(ev.some(e => e.e === 'miss' && e.out)); assert.equal(g.state().st[pid][1], 0);
  // money time
  while (D.time < PLAY - 5) g.step(0.05); g.events.length = 0; assert.equal(g.state().mb, 1);
});

test('the hoops slide in the second half, and a ball let go as a hoop races past can rim out', () => {
  const g = make(2, 6), D = g._debug, L = D.L;
  assert.equal(D.hoopAt(0, 1).x, D.hoopAt(0, 5).x);
  const xs = []; for (let t = PLAY * L.slideAt + 2; t < PLAY; t += 0.1) xs.push(D.hoopAt(0, t).x);
  assert.ok(Math.max(...xs) - Math.min(...xs) > L.slide * 1.5);
  assert.ok(LEVELS.hard.slide > LEVELS.easy.slide && LEVELS.hard.tol < LEVELS.easy.tol && LEVELS.hard.period < LEVELS.easy.period);
});

test('shots are refused before the whistle, while reloading, after time, or with nonsense numbers; same seed, same game; small updates', () => {
  const g = make(1, 5);
  g.act(10, 'shoot', { p: 0.5, ht: 0 }); assert.equal(g.events.length, 0, 'not before the start');
  for (let i = 0; i < 31; i++) g.step(0.05);
  for (const bad of [null, 3, { p: 2, ht: 1 }, { p: -0.1, ht: 1 }, { p: NaN, ht: 1 }, { p: 0.5 }]) { assert.ok(!valid(bad)); g.act(10, 'shoot', bad); }
  assert.equal(g.events.length, 0);
  g.act(10, 'shoot', { p: 0.4, ht: 0 }); g.act(10, 'shoot', { p: 0.4, ht: 0 });
  assert.equal(g.events.filter(e => e.e === 'shot').length, 1, 'one at a time');
  g.act(99, 'shoot', { p: 0.4, ht: 0 }); g.act(10, 'dunk', {}); assert.equal(g.events.filter(e => e.e === 'shot').length, 1);
  const run = () => { const g2 = make(4, 9, 'hard'); play(g2, pidsOf(4), 1.2, 3); return JSON.stringify(g2.result()); };
  assert.equal(run(), run());
  const g3 = make(4, 9); play(g3, pidsOf(4)); assert.ok(JSON.stringify(g3.state()).length < 260, JSON.stringify(g3.state()));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

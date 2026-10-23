import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/putt-party/sim.js';
import { ST, PICKUP, PUTT_LEVELS, teeSpot } from '../js/games/golf-putt.js';
import { stepBalls, makeBall, charge, puttSpeed, assistYaw, rollDistance, powerFor, heightAt } from '../js/games/golf-kit.js';
import { makeGame, pidsOf, tick, play } from './boss-helpers.js';
import { puttBot, bestPutt } from './golf-helpers.js';

const { meta } = game;
/** Lower is better: every pid once, a group shares one score, groups in rising score order. */
export function checkStrokes(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1, 'a group shares one score');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] <= r.scores[r.order[i][0]], 'fewest strokes first');
  return r;
}

test('the kit: friction stops a ball, a wall bounces it, a slow ball drops in the cup and a fast one lips out', () => {
  const course = { walls: [{ ax: -5, az: -5, bx: 5, bz: -5 }] };
  const b = makeBall(0, 0); b.still = false; b.vz = 4;
  for (let i = 0; i < 200 && !b.still; i++) stepBalls([b], course, i * DT, DT);
  assert.ok(b.still); assert.ok(Math.abs(b.z - rollDistance(4)) < 0.3, `rolled ${b.z.toFixed(2)} m, expected ~${rollDistance(4).toFixed(2)}`);
  const w = makeBall(0, 0); w.still = false; w.vz = -6; let ev = [];
  for (let i = 0; i < 40; i++) ev = ev.concat(stepBalls([w], course, 0, DT));
  assert.ok(ev.some(e => e.e === 'wall')); assert.ok(w.z > -5, 'bounced back off the wall');
  const cup = { x: 0, z: -2, r: 0.22, cap: 2.25 };
  const slow = makeBall(0, 0); slow.still = false; slow.vz = -puttSpeed(powerFor(2.6));
  for (let i = 0; i < 100 && !slow.in && !slow.still; i++) stepBalls([slow], { cup }, 0, DT);
  assert.ok(slow.in, 'a well-judged putt drops');
  const fast = makeBall(0.05, 0); fast.still = false; fast.vz = -9;
  const ev2 = []; for (let i = 0; i < 100 && !fast.in && !fast.still; i++) ev2.push(...stepBalls([fast], { cup }, 0, DT));
  assert.ok(!fast.in && ev2.some(e => e.e === 'lip'), 'a screamer catches the rim and stays out');
});

test('the kit: balls knock each other, the hump needs pace, power swings up and back', () => {
  const a = makeBall(0, 0), c = makeBall(0, -1); a.still = false; a.vz = -3;
  let hit = false; for (let i = 0; i < 40; i++) if (stepBalls([a, c], {}, 0, DT).some(e => e.e === 'ball')) hit = true;
  assert.ok(hit); assert.ok(c.z < -1.5, 'the struck ball moved on');
  const ramp = { ramps: [{ x: 0, z: 0, hw: 1.3, hd: 2, axis: 'x', rise: 0.38 }] };
  assert.ok(heightAt(ramp, 0, 0) > 0.37 && heightAt(ramp, 1.29, 0) < 0.02);
  const weak = makeBall(-2, 0); weak.still = false; weak.vx = 2;
  for (let i = 0; i < 200 && !weak.still; i++) stepBalls([weak], ramp, 0, DT);
  assert.ok(weak.x < 0, 'too soft: rolled back down');
  const strong = makeBall(-2, 0); strong.still = false; strong.vx = 4.5;
  for (let i = 0; i < 200 && !strong.still; i++) stepBalls([strong], ramp, 0, DT);
  assert.ok(strong.x > 1.3, 'firm: over the top');
  assert.ok(charge(0.45, 1.8) > 0.49 && charge(0.9, 1.8) > 0.99 && charge(1.35, 1.8) < 0.51 && charge(1.8, 1.8) < 0.01);
});

test('aim help pulls a near-miss aim onto a clear line to the cup, never through a wall, and only inside its window', () => {
  const cup = { x: 0, z: -5 };
  const near = assistYaw({}, 0, 0, Math.PI + 0.05, [cup], 9);
  assert.ok(Math.abs(Math.atan2(Math.sin(near - Math.PI), Math.cos(near - Math.PI))) < 1e-6, 'snapped on');
  assert.equal(assistYaw({}, 0, 0, Math.PI + 0.4, [cup], 9), Math.PI + 0.4, 'outside the window: left alone');
  assert.equal(assistYaw({ walls: [{ ax: -1, az: -2, bx: 1, bz: -2 }] }, 0, 0, Math.PI + 0.05, [cup], 9), Math.PI + 0.05, 'wall in the way: no help');
});

test('every hole can be holed by a good player within par + 1 (look-ahead with the real physics)', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const H of game.holesFor(d, [1, -1, 1])) {
    const L = PUTT_LEVELS[d]; H.course.cup = { x: H.cup.x, z: H.cup.z, r: L.cupR, cap: L.cap };
    let x = H.tee.x, z = H.tee.z, n = 0, done = false;
    while (n < H.par + 1 && !done) {
      const s = bestPutt(H, L, x, z, 0); n++;
      if (s.d < 0) done = true; else { const b = makeBall(x, z); /* walk the chosen shot */ const yaw = assistYaw(H.course, x, z, s.yaw, [H.cup], L.help), v = puttSpeed(charge(s.k * DT, L.period)); b.still = false; b.vx = Math.sin(yaw) * v; b.vz = Math.cos(yaw) * v; for (let i = 0; i < 300 && !b.still && !b.in; i++) stepBalls([b], H.course, (s.k + 1 + i) * DT, DT); x = b.x; z = b.z; done = b.in; }
    }
    assert.ok(done, `${d} ${H.name}: holed in ${n}`);
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): good putters finish all three holes by themselves, inside the clock, near par`, () => {
  const g = makeGame(game, n, 20 + n), bot = puttBot(g, pidsOf(n));
  const steps = play(g, meta, bot);
  assert.ok(g.over); assert.ok(steps < meta.seconds / DT, `ended at ${(steps * DT).toFixed(1)} s`);
  const r = checkStrokes(g, n);
  for (const pid of pidsOf(n)) { assert.equal(r.cards[pid].length, 3); assert.ok(r.scores[pid] <= r.par + 4, `${r.scores[pid]} strokes vs par ${r.par}`); }
});

for (const n of [2, 3, 4]) test(`${n} players: standing still never beats a player trying (even a sloppy one)`, () => {
  for (const seed of [1, 2]) {
    const g = makeGame(game, n, seed * 5 + n), [active, ...idle] = pidsOf(n), bot = puttBot(g, [active], { sloppy: 0.6 });
    play(g, meta, bot);
    const r = checkStrokes(g, n);
    assert.deepEqual(r.order[0], [active], 'the one trying wins outright');
    for (const pid of idle) assert.equal(r.scores[pid], r.par + 3 * PICKUP);
    assert.ok(r.order.length >= 2);
  }
});

test('two players who never press tie', () => {
  const g = makeGame(game, 2, 8); play(g, meta);
  const r = checkStrokes(g, 2); assert.equal(r.order.length, 1); assert.deepEqual(r.order[0].sort(), [10, 11]);
});

test('solo: idle is par + 9 over three holes, and a game with nobody pressing ends on the hole clocks', () => {
  const g = makeGame(game, 1, 4); const steps = play(g, meta);
  assert.ok(g.over && steps < meta.seconds / DT);
  const r = checkStrokes(g, 1); assert.equal(r.scores[10], r.par + 9); assert.deepEqual(r.order, [[10]]);
});

test('a putt: aim with the stick, hold A, let go — the ball goes the way you face, harder the longer you hold (up to half the swing)', () => {
  const g = makeGame(game, 1, 9), L = PUTT_LEVELS.normal;
  while (g._debug.phase() !== 'play') tick(g);
  const s = g._debug.player(10), b0 = { x: s.ball.x, z: s.ball.z }, H = g._debug.hole();
  const away = Math.atan2(-(H.cup.x - b0.x), -(H.cup.z - b0.z));             // straight away from the cup: no aim help
  const inp = (b) => ({ mx: Math.sin(away), mz: Math.cos(away), b });
  tick(g, { 10: inp(0) }); assert.ok(Math.abs(g.bodies.get(10).yaw - away) < 1e-6, 'the stick turns you');
  const body = g.bodies.get(10); assert.ok(Math.hypot(body.x - (b0.x - Math.sin(away) * 0.62), body.z - (b0.z - Math.cos(away) * 0.62)) < 0.02, 'standing behind the ball');
  for (let i = 0; i < 6; i++) tick(g, { 10: inp(IN.A) });
  assert.equal(g.state().b[0][5], Math.round(charge(6 * DT, L.period) * 100), 'charge shows in the state');
  const ev = tick(g, { 10: inp(0) });
  assert.ok(ev.some(e => e.e === 'putt' && e.pid === 10)); assert.equal(s.st, ST.roll); assert.equal(s.strokes, 1);
  assert.ok(Math.abs(Math.atan2(s.ball.vx, s.ball.vz) - away) < 0.05, 'went where you faced');
  for (let i = 0; i < 60; i++) tick(g, { 10: inp(IN.A) });                 // holding while it rolls does nothing
  assert.equal(s.strokes, 1);
});

test('picked up at par + 3, and the hole moves on once every ball is in or picked up', () => {
  const g = makeGame(game, 1, 2);
  while (g._debug.phase() !== 'play') tick(g);
  const H = g._debug.hole(), s = g._debug.player(10), ev = [];
  for (let shot = 0; shot < H.par + PICKUP && g._debug.hole() === H; shot++) {
    while (s.st !== ST.aim && g._debug.hole() === H) ev.push(...tick(g));
    const away = Math.atan2(-(H.cup.x - s.ball.x), -(H.cup.z - s.ball.z));
    tick(g, { 10: { mx: Math.sin(away), mz: Math.cos(away), b: IN.A } }); ev.push(...tick(g, { 10: { mx: Math.sin(away), mz: Math.cos(away), b: 0 } }));
  }
  for (let i = 0; i < 400 && g._debug.hole() === H; i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'pickup'), 'picked up'); assert.ok(ev.some(e => e.e === 'holeEnd'));
  assert.deepEqual(g.result().cards[10].slice(0, 1), [H.par + PICKUP]);
});

test('the same seed plays the same match; different seeds can mirror the holes', () => {
  const run = seed => { const g = makeGame(game, 2, seed), bot = puttBot(g, pidsOf(2)); play(g, meta, bot); return JSON.stringify(g.result()); };
  assert.equal(run(6), run(6));
  const flips = new Set(); for (let s = 1; s < 12; s++) flips.add(makeGame(game, 1, s).init().holes.map(h => Math.sign(h.tee.x) || 1).join());
  assert.ok(flips.size > 1);
});

test('tee spots sit side by side and never overlap; state is small and rounded', () => {
  for (const H of game.holesFor()) for (let n = 1; n <= 4; n++) { const s = Array.from({ length: n }, (_, i) => teeSpot(H, i, n)); for (let i = 1; i < n; i++) assert.ok(Math.hypot(s[i].x - s[i - 1].x, s[i].z - s[i - 1].z) > 0.4); }
  const g = makeGame(game, 4, 3), bot = puttBot(g, pidsOf(4)); for (let i = 0; i < 200; i++) tick(g, bot());
  const j = JSON.stringify(g.state()); assert.ok(j.length < 300, `${j.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(j));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/chip-in/sim.js';
import { charge, rollDistance } from '../js/games/golf-kit.js';
import { makeGame, pidsOf, tick, play } from './boss-helpers.js';

/** Every pid once, a group shares one score, best first (a tie on points may still be split by shots taken). */
function checkRanked(g, meta, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]], 'best first');
  return r;
}

const { meta, LEVELS, CENTER, BUCKETS, SHOTS, carryFor, ringPoints, matsFor, COURSE } = game;
/** A chipper: aims at a target (the flag, or a bucket now and then), picks the power whose carry + roll reaches it. */
export function chipBot(g, pids, { difficulty = 'normal', bucket = false, sloppy = 0 } = {}) {
  const L = LEVELS[difficulty], plan = new Map();
  return () => {
    const out = {};
    for (const pid of pids) {
      const s = g._debug.player(pid);
      if (s.st !== 0) { plan.delete(pid); out[pid] = { mx: 0, mz: 0, b: 0 }; continue; }
      let p = plan.get(pid);
      if (!p) {
        const T = bucket && s.left % 2 ? BUCKETS[s.i % 2] : CENTER, dx = T.x - s.mat.x, dz = T.z - s.mat.z, dist = Math.hypot(dx, dz);
        let best = 1, bd = 1e9;
        for (let k = 1; k <= Math.round(L.period / 2 / DT); k++) {
          const c = carryFor(charge(k * DT, L.period)), tot = c + (T === CENTER ? rollDistance(0.6 + c * L.roll, COURSE.roll, COURSE.lin) : 0);
          if (Math.abs(tot - dist) < bd) { bd = Math.abs(tot - dist); best = k; }
        }
        p = { yaw: Math.atan2(dx, dz) + sloppy * (pid % 2 ? 1 : -1), k: Math.max(1, best - (sloppy ? 3 : 0)), n: 0 }; plan.set(pid, p);
      }
      const mx = Math.sin(p.yaw), mz = Math.cos(p.yaw);
      if (p.n < p.k) { p.n++; out[pid] = { mx, mz, b: IN.A }; } else { out[pid] = { mx, mz, b: 0 }; plan.delete(pid); }
    }
    return out;
  };
}

test('rings score inside out, scaled by difficulty; mats sit apart across the front', () => {
  assert.equal(ringPoints(CENTER.x, CENTER.z), 50); assert.equal(ringPoints(CENTER.x + 1.2, CENTER.z), 25);
  assert.equal(ringPoints(CENTER.x + 2.2, CENTER.z), 10); assert.equal(ringPoints(CENTER.x + 3.4, CENTER.z), 5); assert.equal(ringPoints(CENTER.x + 5, CENTER.z), 0);
  assert.equal(ringPoints(CENTER.x + 0.85, CENTER.z, 1.2), 50); assert.equal(ringPoints(CENTER.x + 0.7, CENTER.z, 0.85), 25);
  for (let n = 1; n <= 4; n++) { const m = matsFor(n); for (let i = 1; i < n; i++) assert.ok(m[i].x - m[i - 1].x > 2.5); }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): five chips each, scored, and the game ends by itself once everyone is done`, () => {
  const g = makeGame(game, n, 40 + n), bot = chipBot(g, pidsOf(n));
  const steps = play(g, meta, bot);
  assert.ok(g.over); assert.ok(steps < meta.seconds / DT, `ended at ${(steps * DT).toFixed(1)} s`);
  const r = checkRanked(g, meta, n);
  for (const pid of pidsOf(n)) { assert.equal(r.shots[pid].length, SHOTS); assert.ok(r.scores[pid] >= 60, `${r.scores[pid]} points`); }
});

for (const n of [2, 3, 4]) test(`${n} players: standing still never beats a player trying, even a poor one`, () => {
  for (const seed of [1, 2]) {
    const g = makeGame(game, n, seed), [active, ...idle] = pidsOf(n), bot = chipBot(g, [active], { sloppy: 0.5 });
    play(g, meta, bot);
    const r = checkRanked(g, meta, n);
    assert.deepEqual(r.order[0], [active]); for (const pid of idle) assert.equal(r.scores[pid], 0);
  }
});

test('nobody chips: a tie, and the clock ends it', () => {
  const g = makeGame(game, 3, 2), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT);
  const r = checkRanked(g, meta, 3); assert.equal(r.order.length, 1);
});

test('a chip: the stick aims, holding A charges the carry, the ball flies then rolls and is scored where it stops', () => {
  const g = makeGame(game, 1, 3), s = g._debug.player(10), L = LEVELS.normal;
  const yaw = Math.atan2(CENTER.x - s.mat.x + 3, CENTER.z - s.mat.z);        // off to the side: no aim help
  for (let i = 0; i < 8; i++) tick(g, { 10: { mx: Math.sin(yaw), mz: Math.cos(yaw), b: IN.A } });
  assert.equal(g.state().b[0][6], Math.round(charge(8 * DT, L.period) * 100));
  const ev = tick(g, { 10: { mx: Math.sin(yaw), mz: Math.cos(yaw), b: 0 } });
  const c = ev.find(e => e.e === 'chip'); assert.ok(c); assert.equal(s.st, 1); assert.equal(s.left, SHOTS - 1);
  const want = carryFor(charge(8 * DT, L.period)); assert.ok(Math.abs(Math.hypot(c.tx - s.mat.x, c.tz - s.mat.z) - want) < 0.5, 'carried about the charged distance');
  let maxY = 0, all = []; for (let i = 0; i < 200 && s.st !== 0; i++) { all.push(...tick(g)); maxY = Math.max(maxY, g.state().b[0][3]); }
  assert.ok(maxY > 1, 'flew in an arc'); assert.ok(all.some(e => e.e === 'land')); const sc = all.find(e => e.e === 'score'); assert.ok(sc);
  assert.equal(sc.pts, ringPoints(sc.x, sc.z));
});

test('a ball landed in a bucket scores the bonus; one rolled into the cup is a chip-in', () => {
  let bucket = false, cup = false;
  for (let seed = 1; seed < 30 && !(bucket && cup); seed++) {
    const g = makeGame(game, 2, seed, 'easy'), bot = chipBot(g, pidsOf(2), { difficulty: 'easy', bucket: true }), ev = [];
    while (!g.over) ev.push(...tick(g, bot()));
    if (ev.some(e => e.e === 'score' && e.kind === 'bucket' && e.pts === game.BUCKET)) bucket = true;
    if (ev.some(e => e.e === 'score' && e.kind === 'cup' && e.pts === game.CHIP_IN)) cup = true;
  }
  assert.ok(bucket, 'a bucket bonus happened'); assert.ok(cup, 'a chip-in happened');
});

test('a resting ball is solid: the next chip can knock it (its points stay banked)', () => {
  const g = makeGame(game, 2, 5), [a, b] = pidsOf(2), bot = chipBot(g, [a, b]);
  const ev = []; while (!g.over) ev.push(...tick(g, bot()));
  assert.ok(ev.some(e => e.e === 'clack'), 'balls met on the green');
  const r = g.result(); assert.equal(r.scores[a], r.shots[a].reduce((x, y) => x + y, 0));
});

test('harder levels shrink the rings and scatter the landing a little; same seed, same match', () => {
  assert.ok(LEVELS.hard.ring < LEVELS.normal.ring && LEVELS.easy.ring > 1 && LEVELS.easy.scatter === 0);
  const run = () => { const g = makeGame(game, 3, 8, 'hard'), bot = chipBot(g, pidsOf(3), { difficulty: 'hard' }); play(g, meta, bot); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
  const j = JSON.stringify(makeGame(game, 4, 1).state()); assert.ok(j.length < 300);
});

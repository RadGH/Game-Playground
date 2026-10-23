// Shared bits for the round-8 boss game tests (golem-smash, kraken-cove, sky-serpent, goblin-kings-crown,
// pumpkin-knight, witchs-tower). Not a test file itself (npm test runs tests/*.test.js only).
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT } from '../js/shared/arena.js';

export const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
export const makeGame = (mod, n, seed = 3, difficulty = 'normal', season = null) =>
  mod.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty, season });

/** One 50 ms tick: every player's input (missing = stick at rest, no buttons), then step; returns that tick's events. */
export function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); const ev = g.events.splice(0); g.state(); return ev;
}
/** Play to the end (or the clock + grace) with a bot that returns { pid: input } each tick. Returns the ticks used. */
export function play(g, meta, bot) {
  let steps = 0;
  while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot ? bot() : {}); steps++; }
  return steps;
}
/** Stick input that walks a body toward (x, z) (stops inside 0.15 m). */
export function toward(b, x, z, press = 0) {
  const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
  return { mx: d < 0.15 ? 0 : dx / d * Math.min(1, d * 2), mz: d < 0.15 ? 0 : dz / d * Math.min(1, d * 2), b: press };
}
/** A co-op result: one group with everyone exactly once, every score present, the unit. */
export function checkCoop(g, meta, n) {
  const r = g.result();
  assert.ok(r.coop && typeof r.coop.success === 'boolean');
  assert.equal(r.order.length, 1);
  assert.deepEqual([...r.order[0]].sort(), [...g.bodies.keys()].sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  return r;
}
/** A ranked result: every pid exactly once over the groups, groups best first, ties share a group. */
export function checkRanked(g, meta, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), [...g.bodies.keys()].sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1, 'a group shares one score');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]], 'best first');
  return r;
}

/** BAL=1 node --test tests/<game>.test.js prints how a perfect team does per difficulty and team size (tuning aid). */
export function balance(mod, team, label = mod.meta.id) {
  for (const d of ['easy', 'normal', 'hard']) for (const n of [1, 2, 3, 4]) {
    const ts = []; let wins = 0, hurts = 0;
    for (let s = 1; s <= 8; s++) {
      const g = makeGame(mod, n, s * 13 + n, d), bot = team(g); let st = 0;
      while (!g.over && st < mod.meta.seconds / DT + 5) { const I = bot(); for (const pid of g.bodies.keys()) g.input(pid, I[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); hurts += g.events.filter(e => e.e === 'hurt').length; g.events.length = 0; g.state(); st++; }
      const r = g.result(); if (r.coop ? r.coop.success : g.over && st < mod.meta.seconds / DT) { wins++; ts.push(Math.round(st * DT)); }
    }
    console.log(label, d, n, 'wins', wins + '/8', 'at', ts.join(','), 'hurts/game', (hurts / 8).toFixed(1));
  }
}

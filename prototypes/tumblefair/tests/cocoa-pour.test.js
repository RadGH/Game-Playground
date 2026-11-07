// Cocoa Pour (Winter Fair, M6): hold-to-pour timing, five pots, spills score nothing, Mallow the CPU when alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, levelAt, scoreFor, msFor, cocoaBot, ROUNDS, CPU, PERFECT_BONUS, SPILL } from '../js/games/cocoa-pour/sim.js';

const DT = 0.05;
const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty });
/** Play to the end; `pour(pid, g)` returns ms to send (or null to wait). */
function play(g, pids, pour = () => null) {
  let steps = 0;
  while (!g.over && steps < (meta.seconds + 5) / DT) {
    const s = g.state();
    if (s.phase === 'pour') for (const p of pids) { const ms = pour(p, s); if (ms != null) g.act(p, 'pour', ms); }
    g.step(DT); steps++;
  }
  return steps;
}
function checkResult(g, pids) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pids.slice().sort(), 'every player exactly once');
  for (const p of pids) assert.ok(Number.isFinite(r.scores[p]));
  return r;
}
const perfect = err => (p, s) => cocoaBot(s, err);

test('meta: a winter-only screen game', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4);
});

test('the pour curves only go up, and msFor inverts them', () => {
  for (const kind of ['steady', 'speedy', 'glug']) {
    const pot = { kind, rate: 20 };
    let prev = -1; for (let ms = 0; ms <= 9000; ms += 25) { const v = levelAt(pot, ms); assert.ok(v >= prev - 1e-9, `${kind} at ${ms}`); prev = v; }
    for (const target of [30, 55, 80]) assert.ok(Math.abs(levelAt(pot, msFor(pot, target)) - target) < 0.2);
  }
});

test('scoring: on the line = 13 (with the marshmallow), a spill = 0, nothing = 0', () => {
  assert.equal(scoreFor(60, 60), 10 + PERFECT_BONUS); assert.equal(scoreFor(64, 60), 8); assert.equal(scoreFor(SPILL + 3, 60), 0);
  assert.equal(scoreFor(null, 60), 0); assert.equal(scoreFor(10, 60), 0);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game inside the clock, the result has everyone once`, () => {
  const g = make(n, 5 + n), pids = [...Array(n)].map((_, i) => 10 + i);
  const steps = play(g, pids, (p, s) => cocoaBot(s, (p - 12) * 3));
  assert.ok(g.over); assert.ok(steps * DT <= meta.seconds, `${steps * DT}s`);
  const r = checkResult(g, pids);
  if (n > 1) assert.ok(r.order[0].includes(Math.min(12, 9 + n)), 'the most accurate pourer wins');
});

test('everybody poured = the round ends early; nobody poured = still ends inside the clock with zeros', () => {
  const g = make(2, 4), pids = [10, 11];
  const fast = play(g, pids, perfect(0));
  const g2 = make(2, 4), slow = play(g2, pids);
  assert.ok(fast < slow); assert.ok(slow * DT <= meta.seconds);
  assert.deepEqual(g2.result().scores, { 10: 0, 11: 0 });
  assert.equal(g.result().scores[10], ROUNDS * (10 + PERFECT_BONUS));
});

test('solo: Mallow pours too; a careful player beats it, an idle one loses, at every difficulty', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let beat = 0, lost = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = make(1, seed, d); play(g, [10], perfect(0.5)); const r = g.result(); assert.ok(r.cpu > 0, 'Mallow scores'); if (r.beat) beat++;
      const g2 = make(1, seed, d); play(g2, [10]); if (!g2.result().beat) lost++;
    }
    assert.ok(beat >= 4, `${d}: careful player beat Mallow ${beat}/5`); assert.equal(lost, 5);
  }
  // Mallow is sloppier on Family than on Tricky
  const avg = d => [1, 2, 3, 4, 5, 6].reduce((a, s) => { const g = make(1, s, d); play(g, [10]); return a + g.result().cpu; }, 0);
  assert.ok(avg('easy') < avg('hard'), `easy ${avg('easy')} hard ${avg('hard')}`);
});

test('nonsense is ignored: wrong phase, bad numbers, a second pour, someone not playing', () => {
  const g = make(2, 9);
  g.act(10, 'pour', 1000); while (g.state().phase !== 'pour') g.step(DT);
  for (const bad of [-5, 'x', null, NaN, 99999, { ms: 3 }]) g.act(10, 'pour', bad);
  g.act(99, 'pour', 1000); g.act(10, 'nope', 1000);
  assert.deepEqual(g.state().in, []);
  g.act(10, 'pour', 2000); g.act(10, 'pour', 3000);
  assert.equal(g.priv(10).ms, 2000);
  assert.deepEqual(g.state().in, [10]);
});

test('same seed, same pours: the same game; the state stays small and hides the hold times', () => {
  const run = () => { const g = make(3, 21); play(g, [10, 11, 12], (p, s) => cocoaBot(s, p - 11)); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
  const g = make(4, 2); let max = 0;
  while (!g.over) { const s = g.state(); if (s.phase === 'pour') g.act(10, 'pour', 1234); max = Math.max(max, JSON.stringify(g.state()).length); if (s.phase === 'pour') assert.ok(!JSON.stringify(s).includes('1234')); g.step(DT); }
  assert.ok(max < 400, `state ${max}`);
});

test('CPU pid never appears in the result', () => { const g = make(1, 3); play(g, [10], perfect(0)); const r = g.result(); assert.ok(!r.order.flat().includes(CPU.pid)); assert.ok(!(CPU.pid in r.scores)); });

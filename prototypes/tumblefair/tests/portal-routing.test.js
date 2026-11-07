import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeStage, runBall, trace, exitOf, STAGES, GAME_S, W, H, CPU, CPU_FLIP } from '../js/games/portal-routing/sim.js';

// Expansion 1 M4: a race — the same boards for everyone, all gates on your board are yours, most boards cleared wins.
const mk = (n, seed = 6, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty });
const pids = n => Array.from({ length: n }, (_, i) => 10 + i);
const run = (g, s) => { for (let t = 0; t < s && !g.over; t += 0.05) { g.step(0.05); g.events.length = 0; } };
/** A player solving their own board: flips every wrong gate to the setting that rolls home (found by trying them all). */
function solve(g, pid) {
  const [si, , st] = g.state().r[pid], stg = g.init().stages[si], n = stg.gates.length;
  let plan = null;
  for (let m = 0; m < 1 << n && !plan; m++) { const x = [...Array(n).keys()].map(i => (m >> i) & 1); if (runBall(stg, x) === 'goal') plan = x; }
  assert.ok(plan, 'a setting exists that rolls home');
  plan.forEach((v, j) => { if (+st[j] !== v) g.act(pid, 'flip', j); });
}
/** Play with each player solving `delay[p]` seconds after a new board appears. */
function play(g, delays) {
  const seen = {}, t0 = {}; let t = 0;
  while (!g.over) {
    for (const [p, d] of Object.entries(delays)) {
      const [si, ph] = g.state().r[p]; if (seen[p] !== si) { seen[p] = si; t0[p] = t; }
      if (ph !== 'clear' && ph !== 'done' && t - t0[p] >= d) solve(g, +p);
    }
    g.step(0.05); g.events.length = 0; t += 0.05;
  }
}

test('a gate: stem in -> the set arm out; back in through the set arm -> out the stem; through the shut arm -> bounces', () => {
  const c = { k: 'g', m: 1 | 2 | 8, stem: 3, arms: [0, 1], gate: 0 };
  assert.equal(exitOf(c, 3, [0]), 0); assert.equal(exitOf(c, 3, [1]), 1);
  assert.equal(exitOf(c, 0, [0]), 3); assert.equal(exitOf(c, 1, [0]), 1, 'shut arm: bounces back');
  assert.equal(exitOf({ k: 't', m: 2 | 8 }, 3, []), 1);
  assert.equal(exitOf({ k: 'S', m: 2 }, -1, []), 1); assert.equal(exitOf({ k: 'S', m: 2 }, 1, []), 1, 'the launcher bounces it back');
});

test('the generator: thousands of stages, each solvable with the right gates and NOT with the starting ones', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = makeRng(seed * 7);
    for (const def of STAGES) {
      const s = makeStage(rng, def, [0]);
      assert.equal(runBall(s, s.ok), 'goal', `seed ${seed}: the right settings roll home`);
      assert.notEqual(runBall(s, s.st), 'goal', 'the starting settings do not');
      assert.ok(s.gates.length >= def.gates);
      assert.equal(s.cells.filter(c => c && c.k === 'S').length, 1); assert.equal(s.cells.filter(c => c && c.k === 'G').length, 1);
      for (const [i, c] of s.cells.entries()) {
        if (!c) continue;
        if (c.k === 'p') { assert.equal(s.cells[c.twin].twin, i); assert.equal(s.cells[c.twin].pair, c.pair); }
        assert.ok(c.m > 0 && c.m < 16);
      }
      assert.equal(s.cells.length, W * H);
    }
  }
});

test('M4 (unfair): every player races the SAME boards and may flip every gate on their own board — and only theirs', () => {
  const g = mk(3, 5); while (g.state().r[10][1] === 'ready') g.step(0.05);
  const before = g.state().r;
  g.act(10, 'flip', 0);
  const after = g.state().r;
  assert.notEqual(after[10][2], before[10][2]); assert.equal(after[11][2], before[11][2], 'my flip never touches your board');
  for (let j = 0; j < g.init().stages[0].gates.length; j++) { const b = g.state().r[11][2]; g.act(11, 'flip', j); assert.notEqual(g.state().r[11][2], b, `gate ${j} is P1's too`); }
  for (const bad of [-1, 99, 1.5, 'x']) g.act(10, 'flip', bad);
  g.act(999, 'flip', 0);
  assert.ok(!('cpu' in g.state().r), 'no computer racer with friends in the room');
});

test('round 12: the "where it goes now" trail ends exactly where the marble really goes, for every setting', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = makeRng(seed), s = makeStage(rng, STAGES[seed % STAGES.length], [0]), n = s.gates.length;
    for (let m = 0; m < 1 << n; m++) {
      const st = [...Array(n).keys()].map(i => (m >> i) & 1), t = trace(s, st);
      assert.equal(t.end, runBall(s, st), `seed ${seed} setting ${st}`);
      assert.equal(t.path[0][0], s.start);
      if (t.end === 'goal') assert.equal(t.path[t.path.length - 1][0], s.goal);
    }
  }
});

test('M4: the faster solver clears more boards and wins; equal clears go to whoever got there first', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = mk(2, seed); play(g, { 10: 1, 11: 4 });
    const r = g.result(); assert.deepEqual(r.order, [[10], [11]], `seed ${seed}`); assert.ok(r.scores[10] > r.scores[11]);
    assert.ok(r.scores[10] >= 6, 'a quick player clears plenty');
  }
  const g = mk(2, 9); play(g, { 10: 2, 11: 2 });
  const r = g.result(); assert.equal(r.scores[10], r.scores[11]); assert.equal(r.order.length, 1, 'the same plays tie');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a bot that solves its boards finishes; result has every player once`, () => {
  const g = mk(n, 20 + n); play(g, Object.fromEntries(pids(n).map(p => [p, 1.5])));
  const r = g.result(); assert.deepEqual(r.order.flat().sort(), pids(n)); assert.ok(!('coop' in r));
  for (const p of pids(n)) assert.ok(r.scores[p] >= 5, `P${p}: ${r.scores[p]}`);
});

test('nobody flips: the marble drops and comes back; nobody clears a board; it ends at the clock', () => {
  const g = mk(2, 3); let drops = 0, t = 0;
  while (!g.over) { g.step(0.05); t += 0.05; drops += g.events.splice(0).filter(e => e.e === 'drop').length; }
  assert.ok(drops > 2); assert.ok(Math.abs(t - GAME_S) < 0.1); assert.ok(GAME_S <= meta.seconds);
  assert.deepEqual(g.result().scores, { 10: 0, 11: 0 });
});

test('solo: Pip the computer racer clears boards at a steady, beatable pace per difficulty, and is never on the results', () => {
  const avg = d => { let s = 0; for (let seed = 1; seed <= 10; seed++) { const g = mk(1, seed, d); run(g, GAME_S + 1); s += g.runners.get(CPU).cleared; } return s / 10; };
  const e = avg('easy'), nm = avg('normal'), h = avg('hard');
  assert.ok(e < nm && nm < h, `${e} ${nm} ${h}`); assert.ok(e >= 3 && h <= 8, 'easy is beatable, hard is not perfect');
  assert.ok(CPU_FLIP.easy > CPU_FLIP.hard);
  const g = mk(1, 4); assert.equal(g.init().cpu, 'Pip'); play(g, { 10: 1 });
  assert.ok(g.result().scores[10] > g.runners.get(CPU).cleared, 'a quick player beats Pip on normal'); assert.ok(!(CPU in g.result().scores));
});

test('M4 (too easy): on normal the trail stops at the next portal; on easy it shows the whole way', () => {
  assert.equal(mk(1, 1, 'easy').init().peek, 'all'); assert.equal(mk(1, 1, 'normal').init().peek, 'portal'); assert.equal(mk(1, 1, 'hard').init().peek, 'portal');
  for (let seed = 1; seed <= 40; seed++) {
    const s = makeStage(makeRng(seed), STAGES[2 + seed % 3], [0]), t = trace(s, s.ok, s.start, -1, true);
    if (t.end === 'portal') assert.equal(s.cells[t.path[t.path.length - 1][0]].k, 'p');
    else assert.equal(t.end, 'goal');
  }
});

test('same seed, same boards', () => {
  assert.deepEqual(mk(3, 42).init(), mk(3, 42).init());
  assert.notDeepEqual(mk(3, 42).init(), mk(3, 43).init());
});


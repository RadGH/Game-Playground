import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as GK from '../js/games/goblin-kings-crown/sim.js';
import { makeGame, tick, play, toward, checkRanked, balance } from './boss-helpers.js';
const { meta, RULES, hpFor } = GK;

/** Bots: chase the King (or a sneak coming at them) and bonk; step out of rings about to land. `lazy` pids do nothing. */
function bots(g, { lazy = [], dodge = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {}, [kx, kz, , ky] = st.k;
    for (const [pid, b] of g.bodies) {
      if (lazy.includes(pid)) continue;
      let gx = kx, gz = kz, press = 0;
      const sneak = st.mn.find(m => !m[4] && Math.hypot(m[1] - b.x, m[2] - b.z) < 3);
      if (sneak) { gx = sneak[1]; gz = sneak[2]; if (Math.hypot(sneak[1] - b.x, sneak[2] - b.z) < RULES.sneakBonk - 0.2 && k % 2) press = IN.A; }
      else if (ky < 0.1 && Math.hypot(kx - b.x, kz - b.z) < RULES.reach - 0.2 && k % 2) press = IN.A;
      if (dodge) for (const [, x, z, r, left] of st.rg) if (left < 1.0 && Math.hypot(b.x - x, b.z - z) < r + 0.9) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; gx = b.x + dx / d * 3; gz = b.z + dz / d * 3; press = 0; }
      out[pid] = toward(b, Math.max(-8.5, Math.min(8.5, gx)), Math.max(-6, Math.min(6, gz)), press);
    }
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — it ends on the clock, everyone ties on 0`, () => {
  const g = makeGame(GK, n, 50 + n), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkRanked(g, meta, n);
  assert.equal(r.order.length, 1, 'one tied group'); assert.ok(Object.values(r.scores).every(s => s === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): busy bonkers topple the King before the bell; the final bonk earns +5`, () => {
  let early = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(GK, n, seed * 3 + n); let fin = null;
    const bot = bots(g); let steps = 0;
    while (!g.over && steps < meta.seconds / DT + 5) { const ev = tick(g, bot()); steps++; const f = ev.find(e => e.e === 'bonk' && e.final); if (f) fin = f.pid; }
    const r = checkRanked(g, meta, n);
    if (g.state().hp === 0) {
      early++; assert.ok(steps < meta.seconds / DT); assert.ok(fin != null);
      assert.ok(r.scores[fin] >= RULES.finalBonus + 1, 'the final bonk pays the bonus');
    }
  }
  assert.ok(early >= 3, `${early}/4 toppled`);
});

test('difficulty and headcount scale his health', () => {
  assert.ok(hpFor(2, 'hard') > hpFor(2, 'normal') && hpFor(2, 'normal') > hpFor(2, 'easy'));
  assert.ok(hpFor(4, 'normal') > hpFor(1, 'normal'));
});

test('an idle player never out-scores one who is bonking', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = makeGame(GK, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, bots(g, { lazy: [b] }));
    const r = g.result(); assert.ok(r.scores[a] > r.scores[b], `${r.scores[a]} vs ${r.scores[b]}`);
    assert.deepEqual(r.order, [[a], [b]]);
  }
});

test('more bonks wins; equal points share a place', () => {
  const g = makeGame(GK, 3, 4), [a, b, c] = [...g.bodies.keys()];
  while (g.state().k[4] !== 'walk' || g.state().left > meta.seconds - RULES.start - 0.5) tick(g);
  const bonkFrom = pid => { const st = g.state(), B = g.bodies.get(pid); B.x = st.k[0] + 1; B.z = st.k[1]; B.flags &= ~F.STUN; tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); for (let i = 0; i < 9; i++) tick(g); };
  bonkFrom(a); bonkFrom(a); bonkFrom(b); bonkFrom(c);
  const sc = g.state().sc;
  assert.equal(sc[a], 2); assert.equal(sc[b], 1); assert.equal(sc[c], 1);
  const r = g.result(); assert.deepEqual(r.order[0], [a]); assert.deepEqual([...r.order[1]].sort(), [b, c].sort());
});

test('a sneak steals 2 points from the leader and runs; a bonked sneak pays +1', () => {
  const g = makeGame(GK, 2, 6), [a, b] = [...g.bodies.keys()];
  const A = g.bodies.get(a);
  // give a a lead by bonking the King a few times
  let guard = 0; while (g.state().sc[a] < 3 && guard++ < 400) { const st = g.state(); A.x = st.k[0] + 1; A.z = st.k[1]; A.flags &= ~F.STUN; tick(g, { [a]: { mx: 0, mz: 0, b: guard % 2 ? IN.A : 0 } }); }
  const before = g.state().sc[a];
  // wait for sneaks and stand still: one comes for a (the leader)
  let stole = null; guard = 0;
  while (!stole && guard++ < 600 && !g.over) { const ev = tick(g); stole = ev.find(e => e.e === 'steal'); }
  assert.ok(stole, 'a sneak stole'); assert.equal(stole.pid, a); assert.ok(g.state().sc[a] <= before - 2 + 1);
  // now bonk a sneak: find one that is not fleeing and stand on it
  guard = 0; let popped = null;
  while (!popped && guard++ < 800 && !g.over) {
    const m = g.state().mn.find(x => !x[4]);
    if (m) { const B = g.bodies.get(b); B.x = m[1] + 0.5; B.z = m[2]; B.flags &= ~F.STUN; }
    popped = tick(g, { [b]: { mx: 0, mz: 0, b: guard % 2 ? IN.A : 0 } }).find(e => e.e === 'pop');
  }
  assert.ok(popped); assert.equal(popped.pid, b);
});

test('solo: toppling him early adds the seconds left as a bonus', () => {
  const g = makeGame(GK, 1, 9, 'easy'); const bot = bots(g);
  let ev = []; while (!g.over) ev = tick(g, bot());
  const end = ev.find(e => e.e === 'end');
  assert.equal(end.beaten, 1); assert.ok(end.bonus > 0);
  assert.equal(g.result().scores[10], g.state().sc[10]);
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(GK, 4, 77), b = makeGame(GK, 4, 77), ba = bots(a), bb = bots(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(GK, bots));

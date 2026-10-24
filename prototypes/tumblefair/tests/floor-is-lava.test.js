import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeLayout, lavaBot, RULES, KINDS } from '../js/games/floor-is-lava/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
function run(g, drive, max = meta.seconds + 3) {
  let t = 0, k = 0; const ev = [];
  while (!g.over && t < max) { for (const pid of g.bodies.keys()) g.input(pid, drive(pid, k)); g.step(DT); g.state(); ev.push(...g.events.splice(0)); t += DT; k++; }
  return { t, ev };
}
const idle = () => ({ mx: 0, mz: 0, b: 0 });
const shape = (g, n) => { const r = g.result(), all = r.order.flat(); assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, 's'); return r; };

test('the floor plan: nothing touches, everything is inside, and every thing is within a long jump of another', () => {
  for (let s = 1; s < 60; s++) {
    const L = makeLayout(makeRng(s), 12), ext = p => p.k.r || Math.max(p.k.hw, p.k.hd);
    assert.ok(L.length >= 9, `seed ${s}: ${L.length} things`);
    for (const p of L) {
      assert.ok(Math.abs(p.x) + ext(p) < meta.arena.hw && Math.abs(p.z) + ext(p) < meta.arena.hd);
      const gaps = L.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.z - p.z) - ext(p) - ext(q));
      assert.ok(Math.min(...gaps) > 0.9, 'never touching'); assert.ok(Math.min(...gaps) < 2.9, 'a jump away from something');
    }
  }
});

test('standing on the floor when the lava comes = out; up on a cushion you are fine until it wears out and sinks', () => {
  const g = mk(2, 5), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), Bb = g.bodies.get(b);
  const cushion = g._plats.find(p => p.k.id !== 'rock');
  A.x = cushion.x; A.z = cushion.z;
  const far = { x: 7.8, z: -6 }; Bb.x = far.x; Bb.z = far.z;
  const lavaAt = RULES.first + RULES.warn;
  const { ev } = run(g, idle, lavaAt + 0.3);
  assert.ok(ev.some(e => e.e === 'phase' && e.p === 'warn'), 'a warning first');
  assert.ok(ev.some(e => e.e === 'burn' && e.pid === b), 'the one on the floor hops out');
  assert.ok(!g._P.get(a).out, 'the one on the cushion is fine');
  assert.ok(A.y > 0.3, 'drawn on top of it');
  // stay on it: it wears out, sinks, and you go in (or the round is already over: a has won)
  if (!g.over) { const before = cushion.life; run(g, idle, 0.5); assert.ok(cushion.life < before || cushion.st !== 'up', 'it wears'); }
  assert.ok(g.over || g._P.get(a).out === false);
  const r = shape(g, 2); assert.deepEqual(r.order[0], [a], 'last one standing first');
});

test('A hops, held A becomes a long jump that goes further; in the air the lava cannot touch you', () => {
  const dist = held => {
    const g = mk(1, 7), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
    A.x = -6; A.z = 0; let x0 = A.x;
    for (let i = 0; i < RULES.first / DT - 10; i++) { g.input(a, idle()); g.step(DT); }
    x0 = A.x; let air = 0;
    for (let i = 0; i < 30; i++) { g.input(a, { mx: 1, mz: 0, b: (i === 0 || (held && i < 8)) ? IN.A : 0 }); g.step(DT); if (A.flags & F.AIR) air++; }
    return { d: A.x - x0, air };
  };
  const hop = dist(false), long = dist(true);
  assert.ok(hop.air >= 7 && hop.air <= 10, `hop ${hop.air} steps`); assert.ok(long.air > hop.air + 4, `long ${long.air} steps`);
  // a hop starting on the floor in the lava: you are fine while in the air, out when you come down
  const g = mk(1, 2), [a] = [...g.bodies.keys()], A = g.bodies.get(a); A.x = 7.9; A.z = 6;
  for (let i = 0; i < (RULES.first + RULES.warn) / DT - 2; i++) { g.input(a, idle()); g.step(DT); }
  g.input(a, { mx: 0, mz: 0, b: IN.A }); g.step(DT);
  for (let i = 0; i < 5; i++) { g.input(a, idle()); g.step(DT); }
  assert.ok(!g._P.get(a).out, 'still up in the air'); const ev = run(g, idle, 1).ev;
  assert.ok(ev.some(e => e.e === 'burn'), 'landed in it');
});

test('B shoves the player in front of you', () => {
  const g = mk(2, 4), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), Bb = g.bodies.get(b);
  A.x = 0; A.z = 0; A.yaw = 0; Bb.x = 0; Bb.z = 1;
  g.input(a, { mx: 0, mz: 0, b: IN.B }); g.input(b, idle()); g.step(DT);
  assert.ok(Bb.flags & F.STUN); assert.ok(Bb.vz > 3, 'sent away');
  assert.ok(g.events.some(e => e.e === 'shove' && e.hit.includes(b)));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game of sensible bots ends by itself, every pid once, scores are seconds, small state`, () => {
  const g = mk(n, 20 + n), { t, ev } = run(g, (pid, k) => lavaBot(g, pid, pid === 1 ? 1 : 0.4, k));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = shape(g, n);
  for (const [pid, s] of Object.entries(r.scores)) assert.ok(s >= 0 && s <= meta.seconds, `${pid}: ${s}`);
  assert.ok(ev.some(e => e.e === 'phase' && e.p === 'lava'));
  for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  assert.ok(JSON.stringify(g.state()).length < 700, `small state (${JSON.stringify(g.state()).length})`);
  if (n === 1) assert.ok(r.scores[1] >= RULES.medals[0], `the good bot alone lasted ${r.scores[1]} s`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: moving at the warning and long-jumping outlasts waiting for the lava`, () => {
  let wins = 0, games = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = mk(2, seed, d); run(g, (pid, k) => lavaBot(g, pid, pid === 1 ? 1 : 0, k));
    const r = g.result(); games++; if (r.order[0].length === 1 && r.order[0][0] === 1) wins++;
  }
  assert.ok(wins >= games - 1, `${d}: the careful bot won ${wins} of ${games}`);
});

test('the lava comes in waves that get longer, then stays; same seed and presses = same match', () => {
  const g = mk(2, 9); const ph = [];
  for (let t = 0; t < 60; t += 0.5) ph.push(g._phaseAt(t)[0]);
  assert.equal(ph[0], 'calm'); assert.ok(ph.includes('warn') && ph.includes('cool'));
  assert.equal(g._phaseAt(g._stays + 1)[0], 'lava'); assert.equal(g._phaseAt(g._stays + 100)[0], 'lava');
  const once = () => { const h = mk(3, 13); run(h, (pid, k) => lavaBot(h, pid, pid / 3, k)); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
  assert.equal(KINDS.length, 4);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, makePlan, broomAt } from '../js/games/witchs-sweep/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z) => { b.x = x; b.z = z; b.vx = b.vz = 0; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0]);
  return r;
}
/** How soon (s) any arm reaches the point, or Infinity. */
function eta(g, x, z) {
  const A = g.arms(g.el), phi = Math.atan2(x, z); let best = Infinity;
  if (!A.w) return best;
  for (const a of A.list) { const e = wrap(phi - a); if (Math.sign(e) === Math.sign(A.w)) best = Math.min(best, Math.abs(e) / Math.abs(A.w)); }
  return best;
}
/** A good bot: walks to the nearest sweet; jumps when a broom is about to reach it. */
function collector(g, pid, jump = true) {
  const b = g.bodies.get(pid); let best = null, bd = 99;
  for (const c of g.candy) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < bd) { bd = d; best = c; } }
  const go = best ? (() => { const dx = best.x - b.x, dz = best.z - b.z, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; })() : [0, 0];
  const soon = eta(g, b.x, b.z) < 0.3 && b.y === 0;
  return { mx: go[0], mz: go[1], b: jump && soon ? IN.A : 0 };
}

test('a Halloween holiday game: offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(eligible(2, [], 'halloween').includes(meta.id)); assert.ok(!eligible(2, [], null).includes(meta.id));
  assert.ok(eligible(1, [], 'halloween').includes(meta.id));
});

test('the broom: from the seed; still at first, then turning, faster later; flips are warned and pause', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed < 15; seed++) {
    const p = makePlan(makeRng(seed), d); assert.deepEqual(p, makePlan(makeRng(seed), d));
    assert.equal(broomAt(p, 1).w, 0); assert.equal(broomAt(p, 1).a, p.a0);
    assert.ok(p.flips.length >= 2, `${d}/${seed}: flips`);
    const early = Math.abs(broomAt(p, RULES.firstSweep + 0.3).w), late = Math.abs(broomAt(p, meta.seconds - 0.5).w) || Math.abs(broomAt(p, meta.seconds - 1.5).w);
    assert.ok(late > early, 'speeds up');
    const f = p.flips[0];
    assert.equal(broomAt(p, f).w, 0, 'stops at the flip'); assert.ok(broomAt(p, f - 0.8).warn, 'warned');
    assert.equal(Math.sign(broomAt(p, f + 1).w), -Math.sign(broomAt(p, f - 1).w), 'turns back');
    // continuity: the angle never jumps
    for (let t = 0; t < meta.seconds; t += 0.05) { const a = broomAt(p, t).a, b = broomAt(p, t + 0.05).a; assert.ok(Math.abs(wrap(b - a)) < 0.2); }
  }
});

for (const n of [1, 2, 3, 4]) for (const d of ['easy', 'normal', 'hard']) test(`${n} player(s), ${d}: collectors play a whole game, inside the wall, the clock ends it`, () => {
  const g = make(n, n * 5, d); let steps = 0; const ev = [];
  while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g, pid => collector(g, pid))); steps++; for (const b of g.bodies.values()) assert.ok(Math.hypot(b.x, b.z) <= meta.arena.r + 1e-6); }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  assert.ok(ev.some(e => e.e === 'burst') && ev.some(e => e.e === 'grab'));
  if (d !== 'easy') assert.ok(ev.some(e => e.e === 'second'), 'a second broom joins');
  checkResult(g, n);
});

test('the broom sweeps up anyone on the ground in its way: dizzy, spills candy, safe for a moment; a jump clears it', () => {
  const g = make(2, 7), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  run(g, RULES.firstSweep + 0.5);
  P: {
    g.player(a).candy = 5;
    // stand both just ahead of the arm: a stays on the ground, b jumps when it is close
    const arm = g.arms(g.el), dir = Math.sign(arm.w), ang = arm.list[0] + dir * 0.6;
    place(A, Math.sin(ang) * 4, Math.cos(ang) * 4); place(B, Math.sin(ang) * 6, Math.cos(ang) * 6);
    let swA = null, swB = null, jumped = false;
    for (let i = 0; i < 60 && !swA; i++) {
      place(A, Math.sin(ang) * 4, Math.cos(ang) * 4); if (!jumped) place(B, Math.sin(ang) * 6, Math.cos(ang) * 6);
      const jb = !jumped && eta(g, B.x, B.z) < 0.25; if (jb) jumped = true;
      const ev = tick(g, { [b]: { mx: 0, mz: 0, b: jb ? IN.A : 0 } });
      swA ??= ev.find(e => e.e === 'swept' && e.pid === a); swB ??= ev.find(e => e.e === 'swept' && e.pid === b);
    }
    assert.ok(swA, 'a was swept'); assert.equal(swA.lose, RULES.spill); assert.equal(g.state().sc[a], 3);
    assert.ok(A.flags & F.STUN); assert.ok(A.flags & F.GHOST); assert.ok(Math.hypot(A.vx, A.vz) > 3, 'shoved along');
    assert.ok(jumped); assert.ok(!swB, 'b jumped it'); break P;
  }
  // the jump: in the air for jumpTime, y rises and comes back
  const g2 = make(1, 4), [p] = [...g2.bodies.keys()], C = g2.bodies.get(p);
  tick(g2, { [p]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(C.flags & F.AIR);
  run(g2, RULES.jumpTime / 2); assert.ok(C.y > 0.8);
  run(g2, RULES.jumpTime / 2 + 0.1); assert.equal(C.y, 0); assert.ok(!(C.flags & F.AIR));
});

test('walking over candy grabs it once it has landed; a lollipop is 3', () => {
  const g = make(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  run(g, 1); g.candy.length = 0;
  g.candy.push({ id: 900, x: 3, z: 3, kind: 0, wait: 0 }, { id: 901, x: -3, z: 3, kind: 1, wait: 0 }, { id: 902, x: 3, z: -3, kind: 0, wait: 5 });
  place(A, 3, 3); assert.ok(tick(g).some(e => e.e === 'grab' && e.id === 900));
  place(A, -3, 3); assert.ok(tick(g).some(e => e.e === 'grab' && e.id === 901 && e.add === RULES.bigPts));
  place(A, 3, -3); assert.ok(!tick(g).some(e => e.e === 'grab'), 'still falling');
  assert.equal(g.state().sc[a], 1 + RULES.bigPts);
});

test('a jumper beats a collector who never jumps, and an idler, at every difficulty; solo jumpers earn a medal', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(3, 13, d), [good, sloppy, idle] = [...g.bodies.keys()];
    run(g, meta.seconds + 1, () => ({ [good]: collector(g, good), [sloppy]: collector(g, sloppy, false) }));
    const r = checkResult(g, 3);
    assert.ok(r.scores[good] > r.scores[sloppy], `${d}: jumper ${r.scores[good]} vs never-jumps ${r.scores[sloppy]}`);
    assert.ok(r.scores[sloppy] > r.scores[idle]);
    assert.ok(g.player(sloppy).hits > g.player(good).hits * 2 + 2, `${d}: hits ${g.player(good).hits} vs ${g.player(sloppy).hits}`);
    const s = make(1, 17, d), [p] = [...s.bodies.keys()], init = s.init(); run(s, meta.seconds + 1, () => ({ [p]: collector(s, p) }));
    assert.ok(s.result().scores[p] >= init.medals[0], `${d} solo ${s.result().scores[p]} vs ${init.medals[0]}`);
  }
});

test('same seed + same inputs = the same game; state is small and rounded', () => {
  const play = () => { const g = make(3, 9, 'hard'); run(g, meta.seconds + 1, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, collector(g, p, p !== 21)]))); return JSON.stringify([g.result(), g.state()]); };
  assert.equal(play(), play());
  const g = make(4, 2); run(g, 30, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, collector(g, p)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 1000, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

test('the room plays whole matches of it with wandering bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 40 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
  }
});

// M2 bugs: seat 0 won 72% of 2-player games — the start spots were spawnRing(n) turned away from the broom, which
// spreads the seats right round the circle, so the last seat stood next to the broom. Now a shuffled row on the far side.
test('everyone starts well away from the broom, and seat 0 is not always in the same spot', () => {
  for (const n of [2, 3, 4]) {
    const spots = new Set();
    for (let seed = 1; seed <= 24; seed++) {
      const g = make(n, seed), a0 = g.plan.a0;
      for (const b of g.bodies.values()) {
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.x, b.z) - a0), Math.cos(Math.atan2(b.x, b.z) - a0)));
        assert.ok(off > 1.9, `${n} players, seed ${seed}: a player starts ${off.toFixed(2)} rad from the broom`);
      }
      const b0 = g.bodies.get(20), far = a0 + Math.PI, rel = Math.atan2(Math.sin(Math.atan2(b0.x, b0.z) - far), Math.cos(Math.atan2(b0.x, b0.z) - far));   // offset along the row on the far side
      spots.add(Math.round(rel / 0.35));                 // the row is 0.7 rad a step, so half steps are whole numbers
    }
    assert.equal(spots.size, n, `${n} players: seat 0 takes every spot in the row across seeds`);
  }
});

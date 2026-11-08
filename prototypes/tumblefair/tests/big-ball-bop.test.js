import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as mod from '../js/games/big-ball-bop/sim.js';
import { tick, toward, checkRanked } from './boss-helpers.js';

const { meta, RULES, goalX } = mod;
const A = meta.arena;
const make = (n, seed = 3, extra = {}) => mod.create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty: 'normal', season: null, teams: false, ...extra });
const toPlay = g => { let k = 0; while (g.state().ph !== 'play') { assert.ok(k++ < 200); tick(g); } };
/** A simple striker for every player: get behind the ball (away from the goal it shoots at), run through it, bop. */
const striker = g => () => {
  const st = g.state(), out = {}, teams = g.init().teams, [bx, bz] = st.b;
  for (const [p, b] of g.bodies) {
    const gx = goalX(teams[p]), L = Math.hypot(gx - bx, bz) || 1, ux = (gx - bx) / L, uz = -bz / L;
    const along = (b.x - bx) * ux + (b.z - bz) * uz;
    let tx = bx - ux * 2.2, tz = bz - uz * 2.2;
    if (along > -0.5) { tx = bx - ux * 0.5; tz = bz + (b.z >= bz ? 2.4 : -2.4); }          // wrong side: go round
    else if (Math.hypot(b.x - tx, b.z - tz) < 0.9) { tx = bx + ux * 2; tz = bz + uz * 2; }
    out[p] = toward(b, Math.max(-9.5, Math.min(9.5, tx)), Math.max(-5.5, Math.min(5.5, tz)), Math.hypot(b.x - bx, b.z - bz) < 2.3 && along < 0 ? IN.A : 0);
  }
  return out;
};
const playOut = (g, bot) => { let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot ? bot() : {}); for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= A.hw + 1e-6 && Math.abs(b.z) <= A.hd + 1e-6, 'on the pitch'); const [x, z] = g.state().b; assert.ok(Math.abs(z) <= A.hd && Math.abs(x) <= A.hw + RULES.net + 1e-6, 'ball on the pitch or in a net'); steps++; } return steps; };

test('teams follow the seat colours; 3 players give the short side Goalie Gus, 2 and 4 do not', () => {
  for (const [n, gus] of [[2, null], [3, 1], [4, null]]) {
    const g = make(n), i = g.init();
    assert.deepEqual(Object.values(i.teams), Array.from({ length: n }, (_, k) => k % 2));
    assert.equal(i.gus?.team ?? null, gus);
    assert.equal(!!g.state().gu, gus != null);
  }
  const solo = make(1); assert.equal(solo.init().gus.team, 1, 'alone: Gus keeps the goal you shoot at');
  const noRival = make(1, 3, { rivals: false }); assert.equal(noRival.init().gus, null); assert.equal(noRival.state().gu, undefined);
  // seats 0 + 2 only (somebody left): split by order so it is still 1 v 1
  const g = mod.create({ seed: 1, rng: makeRng(1), players: [{ pid: 1, seat: 0, name: 'a' }, { pid: 2, seat: 2, name: 'b' }], difficulty: 'normal' });
  assert.deepEqual(Object.values(g.init().teams).sort(), [0, 1]);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): plays to the bell, nobody leaves the pitch, every pid placed once, teammates together`, () => {
  const g = make(n, 20 + n), steps = playOut(g, striker(g));
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkRanked(g, meta, n), teams = g.init().teams;
  for (const grp of r.order) assert.ok(grp.every(p => teams[p] === teams[grp[0]]) || r.order.length === 1, 'a group is one team (or a draw)');
  for (const p of g.bodies.keys()) assert.equal(r.scores[p], g.goals[teams[p]]);
  if (n > 1) assert.ok(g.goals[0] + g.goals[1] > 0, 'somebody scored');
  else assert.ok(r.scores[10] > 0, 'solo scored past Gus');
});

test('idle players: nobody scores, a draw puts everyone in one group', () => {
  const g = make(4, 9); playOut(g);
  const r = g.result(); assert.equal(r.order.length, 1); assert.deepEqual(g.goals, [0, 0]);
});

test('a goal: the ball over the line in the mouth scores for the shooting side, pauses, then kicks off from the middle', () => {
  const g = make(2, 5); toPlay(g);
  // put the ball rolling into the right goal: team 0 (seat 0) scores
  let ev = [];
  for (let i = 0; i < 4 && !ev.some(e => e.e === 'goal'); i++) {
    // nudge it straight in by bopping from behind
    const [p] = g.bodies.keys(), b = g.bodies.get(p);
    const [bx, bz] = g.state().b; b.x = bx - 2.0; b.z = bz; b.yaw = Math.PI / 2;
    ev.push(...tick(g, { [p]: { mx: 1, mz: 0, b: IN.A } }));
    for (let k = 0; k < 40 && !ev.some(e => e.e === 'goal'); k++) ev.push(...tick(g));
  }
  const goal = ev.find(e => e.e === 'goal'); assert.ok(goal, 'scored'); assert.equal(goal.team, 0); assert.equal(g.state().gs[0], 1);
  assert.equal(g.state().ph, 'goal');
  for (let k = 0; k < (RULES.goalPause + 0.2) / DT; k++) tick(g);
  const st = g.state(); assert.equal(st.ph, 'kickoff'); assert.ok(Math.abs(st.b[0]) < 0.01 && st.b[2] > 2);
  for (const b of g.bodies.values()) assert.ok(b.flags & F.FROZEN, 'frozen for the kick-off');
});

test('the side walls and the end walls beside the goal bounce the ball back', () => {
  const g = make(2, 6); toPlay(g);
  // straight at the top side wall
  const ballOf = () => g.state().b;
  // hack the ball through a bop toward +z from close by
  for (let i = 0; i < 40; i++) tick(g);        // let it land
  const [p] = g.bodies.keys(), b = g.bodies.get(p); const [bx, bz] = ballOf(); b.x = bx; b.z = bz - 2; b.yaw = 0;
  const kick = tick(g, { [p]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(kick.some(e => e.e === 'bop'));
  let maxZ = -9, back = false;
  for (let k = 0; k < 80; k++) { tick(g); const [, z,,, vz] = ballOf(); maxZ = Math.max(maxZ, z); if (maxZ > A.hd - RULES.R - 0.05 && vz < 0) back = true; }
  assert.ok(back, 'bounced back off the side'); assert.ok(maxZ <= A.hd - RULES.R + 1e-6);
});

test('the order players are listed in does not decide a shoving match', () => {
  // two players run into the ball from opposite sides at the same speed: it goes up (a squeeze), not one way
  const g = make(2, 7); toPlay(g); const [p, q] = g.bodies.keys(), P = g.bodies.get(p), Q = g.bodies.get(q);
  for (let i = 0; i < 30; i++) tick(g);        // let it land
  const [bx, bz] = g.state().b;
  P.x = bx - 1.75; P.z = bz; Q.x = bx + 1.75; Q.z = bz; P.vx = 6; Q.vx = -6;
  const ev = tick(g, { [p]: { mx: 1, mz: 0, b: 0 }, [q]: { mx: -1, mz: 0, b: 0 } });
  const [, , y, vx] = g.state().b;
  assert.ok(Math.abs(vx) < 1.5, `sideways speed ${vx}`); assert.ok(ev.some(e => e.e === 'squeeze') || y > 0, 'squeezed up');
});

test('a belly-bump away from the ball knocks over an opponent in front, but not one who hops', () => {
  const g = make(2, 8); toPlay(g); const [p, q] = g.bodies.keys(), P = g.bodies.get(p), Q = g.bodies.get(q);
  const far = (x, z) => { const [bx, bz] = g.state().b; return Math.hypot(x - bx, z - bz) > 4; };
  P.x = -6; P.z = -4; Q.x = -5.2; Q.z = -4; P.yaw = Math.PI / 2; assert.ok(far(P.x, P.z));
  let ev = []; for (let i = 0; i < 8; i++) ev.push(...tick(g, { [p]: { mx: 1, mz: 0, b: i === 0 ? IN.A : 0 } }));
  assert.ok(ev.some(e => e.e === 'bump' && e.on === q)); assert.ok(Q.flags & F.STUN);
  for (let i = 0; i < 30; i++) tick(g);
  P.x = -6; P.z = 4; Q.x = -5.2; Q.z = 4; P.yaw = Math.PI / 2; Q.flags &= ~F.STUN;
  ev = []; tick(g, { [q]: { mx: 0, mz: 0, b: IN.B } });
  for (let i = 0; i < 6; i++) ev.push(...tick(g, { [p]: { mx: 1, mz: 0, b: i === 0 ? IN.A : 0 } }));
  assert.ok(!ev.some(e => e.e === 'bump' && e.on === q), 'hopped over it');
});

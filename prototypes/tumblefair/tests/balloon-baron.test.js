import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as mod from '../js/games/balloon-baron/sim.js';
import { makeGame, tick, play, toward, checkCoop } from './boss-helpers.js';

const { meta, RULES, heartsFor, hpFor, inPuff } = mod;
const A = meta.arena;
const inBounds = g => { for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= A.hw + 1e-6 && Math.abs(b.z) <= A.hd + 1e-6, 'inside the yard'); };
const nearestBucket = b => RULES.buckets.slice().sort((p, q) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];

/** A team bot: fetch darts, walk up to the nearest balloon and throw, jump on him while he is flat, and step out of
 *  every ring and the puff wedge. */
function team(g, { dodge = true } = {}) {
  let k = 0;
  return () => {
    k++; const st = g.state(), out = {};
    for (const [p, b] of g.bodies) {
      let x = b.x, z = b.z, press = 0, face = null;
      if (st.ph === 'flat') { x = st.bx; z = st.bz; if (Math.hypot(b.x - st.bx, b.z - st.bz) < RULES.flatR - 0.4 && !(b.flags & F.AIR)) press |= IN.B; }
      else if (!st.am[p]) { const kk = nearestBucket(b); x = kk.x; z = kk.z; }
      else if (st.cr.length) {
        const c = st.cr.slice().sort((u, v) => Math.hypot(u[1] - b.x, u[2] - b.z) - Math.hypot(v[1] - b.x, v[2] - b.z))[0], d = Math.hypot(c[1] - b.x, c[2] - b.z);
        if (d > 4.5) { x = c[1]; z = c[2]; } else { face = c; if (k % 6 === 0) press |= IN.A; }
      }
      if (dodge) {
        for (const r of st.rg) if (Math.hypot(b.x - r[1], b.z - r[2]) < r[3] + 0.8) { let best = null, bd = 1e9; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, px = Math.max(-7.9, Math.min(7.9, r[1] + Math.sin(a) * (r[3] + 1.2))), pz = Math.max(-5.4, Math.min(5.4, r[2] + Math.cos(a) * (r[3] + 1.2))); if (Math.hypot(px - r[1], pz - r[2]) < r[3] + 0.6) continue; const dd = Math.hypot(px - b.x, pz - b.z); if (dd < bd) { bd = dd; best = [px, pz]; } } if (best) { [x, z] = best; face = null; press &= ~IN.A; } }
        if (st.pf && inPuff(b.x, b.z, st.bx, st.bz, st.pf[1])) { const a = st.pf[1] + Math.PI / 2; x = b.x + Math.sin(a) * 3; z = b.z + Math.cos(a) * 3; face = null; }
      }
      if (face) { const dx = face[1] - b.x, dz = face[2] - b.z, L = Math.hypot(dx, dz) || 1; out[p] = { mx: dx / L * 0.2, mz: dz / L * 0.2, b: press }; }
      else out[p] = toward(b, x, z, press);
    }
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the Baron wins, inside the clock, nobody leaves the yard`, () => {
  const g = makeGame(mod, n, 40 + n); let steps = 0;
  while (!g.over && steps < meta.seconds / DT + 5) { tick(g); inBounds(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.equal(g.init().hearts, heartsFor(n)); assert.equal(g.init().hpMax, hpFor('normal', n));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that pops, stomps and dodges beats him (scripted win)`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3]) {
    const g = makeGame(mod, n, seed * 11 + n, 'easy'); const bot = team(g); let steps = 0, flats = 0;
    while (!g.over && steps < meta.seconds / DT + 5) { const ev = tick(g, bot()); flats += ev.filter(e => e.e === 'flat').length; inBounds(g); steps++; }
    const r = checkCoop(g, meta, n);
    assert.ok(flats >= 1, 'he went flat at least once');
    if (r.coop.success) { wins++; assert.equal(g.state().hp, 0); assert.equal(Object.values(r.scores).reduce((a, b) => a + b, 0), g.init().hpMax, 'all damage credited'); }
  }
  assert.ok(wins >= 2, `${wins}/3 won`);
});

test('standing under him the whole time loses the hearts (scripted loss), before the bell', () => {
  for (const n of [1, 3]) {
    const g = makeGame(mod, n, 6);
    const steps = play(g, meta, () => { const st = g.state(), out = {}; for (const [p, b] of g.bodies) { const r = st.rg.find(x => x[3] === RULES.landR); out[p] = toward(b, r ? r[1] : st.bx, r ? r[2] : st.bz); } return out; });
    const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false); assert.equal(g.state().hearts, 0);
    assert.ok(steps < meta.seconds / DT, 'it ended before the bell');
  }
});

test('darts: a bucket hands them out (3 at most), A throws one at a balloon, no darts = nothing thrown', () => {
  const g = makeGame(mod, 1, 4); const [p] = g.bodies.keys(), b = g.bodies.get(p);
  while (g.state().ph === 'ready') tick(g);
  assert.equal(g.state().am[p], RULES.dartsStart);
  // empty the pocket into the air
  b.x = 0; b.z = 5; b.yaw = Math.PI / 2;
  for (let i = 0; i < 40; i++) { b.flags &= ~F.STUN; tick(g, { [p]: { mx: 0, mz: 0, b: i % 8 === 0 ? IN.A : 0 } }); }
  assert.equal(g.state().am[p], 0);
  const ev = []; for (let i = 0; i < 10; i++) { b.flags &= ~F.STUN; ev.push(...tick(g, { [p]: { mx: 0, mz: 0, b: i % 8 === 0 ? IN.A : 0 } })); }
  assert.ok(ev.some(e => e.e === 'empty'));
  // fill up at a bucket
  const k = RULES.buckets[0]; b.x = k.x; b.z = k.z;
  for (let i = 0; i < 40; i++) tick(g);
  assert.equal(g.state().am[p], RULES.dartsMax);
  // throw at a balloon from close by, facing it: it pops
  const st = g.state(), c = st.cr[0], L = Math.hypot(c[1], c[2]) || 1; b.x = c[1] - c[1] / L * 2.2; b.z = c[2] - c[2] / L * 2.2;     // 2.2 m from it, on the yard side
  b.yaw = Math.atan2(c[1] - b.x, c[2] - b.z); b.flags &= ~F.STUN;
  const before = st.cr.length, ev2 = [];
  for (let i = 0; i < 20; i++) ev2.push(...tick(g, { [p]: { mx: 0, mz: 0, b: i === 0 ? IN.A : 0 } }));
  assert.ok(ev2.some(e => e.e === 'pop'), 'a balloon popped'); assert.ok(g.state().cr.length < before || ev2.some(e => e.e === 'flat'));
});

test('pop them all: he goes flat, jumping on him is a stomp, then he puffs back up with more balloons', () => {
  const g = makeGame(mod, 2, 8); const [p, q] = g.bodies.keys(), P = g.bodies.get(p);
  while (g.state().ph === 'ready') tick(g);
  const first = g.state().cr.length;
  // a cheat for the test: pop every balloon with darts thrown from right next to it
  let k = 0;
  while (g.state().ph !== 'flat' && k++ < 600) {
    const st = g.state(); if (!st.cr.length) { tick(g); continue; }
    const c = st.cr[0]; P.x = Math.max(-8, Math.min(8, c[1])); P.z = c[2] > 0 ? c[2] - 1.6 : c[2] + 1.6; P.yaw = Math.atan2(c[1] - P.x, c[2] - P.z); P.flags &= ~F.STUN;
    tick(g, { [p]: { mx: 0, mz: 0, b: k % 7 === 0 ? IN.A : 0 } });
    const st2 = g.state(); if (st2.am[p] === 0) { const kk = RULES.buckets[0]; P.x = kk.x; P.z = kk.z; for (let i = 0; i < 25; i++) tick(g); }
  }
  assert.equal(g.state().ph, 'flat');
  const st = g.state(); P.x = st.bx; P.z = st.bz; P.flags &= ~F.STUN;
  const ev = []; for (let i = 0; i < 20; i++) ev.push(...tick(g, { [p]: { mx: 0, mz: 0, b: i === 0 ? IN.B : 0 }, [q]: { mx: 0, mz: 0, b: 0 } }));
  const s = ev.find(e => e.e === 'stomp'); assert.ok(s, 'stomped'); assert.equal(s.dmg, RULES.stompDmg);
  let j = 0; while (g.state().ph !== 'bounce' && j++ < 200) tick(g);
  assert.equal(g.state().cr.length, first + 1, 'one more balloon next time');
});

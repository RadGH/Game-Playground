import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as G from '../js/games/golem-smash/sim.js';
import { makeGame, tick, play, toward, checkCoop, balance } from './boss-helpers.js';
const { meta, RULES, LIMBS, limbSpot } = G;

/** A team bot: out of any ring about to land; on an open crack everyone runs to its gold ring and smashes. */
function team(g, { only = null, dodge = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {};
    for (const [pid, b] of g.bodies) {
      if (only && !only.includes(pid)) continue;
      let gx = b.x, gz = b.z, press = 0;
      if (st.ck) { const p = limbSpot(st.gx, st.gz, st.gy, st.ck[0]); gx = p.x; gz = p.z; if (Math.hypot(b.x - p.x, b.z - p.z) < RULES.reach - 0.15 && k % 2) press = IN.A; }
      else { gx = st.gx + Math.sin(st.gy) * 4.6; gz = st.gz + Math.cos(st.gy) * 4.6 * 0.6; }
      if (dodge) for (const [, x, z, r, left] of st.rg) if (left < 1.1 && Math.hypot(b.x - x, b.z - z) < r + 0.9) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; gx = b.x + dx / d * 3; gz = b.z + dz / d * 3; press = 0; }
      out[pid] = toward(b, Math.max(-8.5, Math.min(8.5, gx)), Math.max(-6, Math.min(6, gz)), press);
    }
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the golem wins, inside the clock, nobody scores`, () => {
  const g = makeGame(G, n, 40 + n), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that dodges and smashes the cracks beats it early`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(G, n, seed * 7 + n), steps = play(g, meta, team(g));
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.ok(steps < meta.seconds / DT, 'ended early'); assert.equal(g.state().hp, 0); assert.ok(Object.values(r.scores).reduce((a, b) => a + b, 0) >= g.init().hpMax, 'every crack hit counted (rubblings smashed count too)'); }
  }
  assert.ok(wins >= 3, `${wins}/4 won`);
});

test('hard has more cracks than easy, and a crack needs more hits with more players', () => {
  assert.ok(makeGame(G, 2, 1, 'hard').init().cracks > makeGame(G, 2, 1, 'easy').init().cracks);
  assert.equal(makeGame(G, 1, 1).init().hitsPer, 3);
  assert.ok(makeGame(G, 4, 1).init().hitsPer > makeGame(G, 2, 1).init().hitsPer);
});

test('an idle player never out-scores one who is smashing', () => {
  for (const seed of [5, 6, 7]) {
    const g = makeGame(G, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, team(g, { only: [a] }));
    const r = g.result(); assert.ok(r.scores[a] > 0); assert.equal(r.scores[b], 0);
  }
});

test('a slam knocks back and stuns whoever stands in its ring; A away from the crack ring does nothing', () => {
  const g = makeGame(G, 1, 9), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (!g.state().rg.some(r => r[3] === RULES.slamR) && guard++ < 400) tick(g);
  const ring = g.state().rg.find(r => r[3] === RULES.slamR);
  let hurt = false;
  while (!g.over && g.state().rg.some(r => r[0] === ring[0])) { b.x = ring[1]; b.z = ring[2]; if (tick(g).some(e => e.e === 'hurt')) hurt = true; }
  assert.ok(hurt); assert.ok(b.flags & F.STUN);
  // the crack is open now: A far from its ring is a swing, no hit
  for (let i = 0; i < 30; i++) tick(g);
  assert.ok(g.state().ck, 'a crack is open');
  b.flags &= ~F.STUN; const p = limbSpot(g.state().gx, g.state().gz, g.state().gy, g.state().ck[0]);
  b.x = p.x > 0 ? p.x - 5 : p.x + 5; b.z = 0;
  const hp = g.state().hp; const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'swing')); assert.equal(g.state().hp, hp);
  // standing on the ring: a hit
  tick(g); for (let i = 0; i < 8; i++) tick(g);
  const q = limbSpot(g.state().gx, g.state().gz, g.state().gy, g.state().ck[0]); b.x = q.x; b.z = q.z;
  const ev2 = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev2.some(e => e.e === 'hit')); assert.equal(g.state().hp, hp - 1);
});

test('every limb spot the golem opens is inside the yard', () => {
  for (const seed of [1, 2, 3]) {
    const g = makeGame(G, 3, seed), bot = team(g);
    while (!g.over) { tick(g, bot()); const st = g.state(); if (st.ck) { const p = limbSpot(st.gx, st.gz, st.gy, st.ck[0]); assert.ok(Math.abs(p.x) < meta.arena.hw && Math.abs(p.z) < meta.arena.hd, LIMBS[st.ck[0]].name); } }
  }
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(G, 3, 77), b = makeGame(G, 3, 77), ba = team(a), bb = team(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('round 9: a slam shakes rubblings loose; they chase and bonk; a swing near one smashes it', () => {
  const g = makeGame(G, 2, 11), [a, b] = [...g.bodies.keys()];
  let guard = 0; while (!(g.state().mn || []).length && guard++ < 600) tick(g);
  const mn = g.state().mn; assert.ok(mn.length >= 1, 'rubblings after the first slam');
  assert.equal(mn.length, G.RULES.adds.normal(2));
  // stand still next to one: once it wakes it bonks
  const first = mn[0], pb = g.bodies.get(a); pb.x = first[1] + 0.3; pb.z = first[2]; pb.flags &= ~F.STUN;
  let bonk = false, popped = false; for (let i = 0; i < 60 && !bonk; i++) { const ev = tick(g); bonk = ev.some(e => e.e === 'hurt' && e.why === 'add'); popped = popped || ev.some(e => e.e === 'addPop'); }
  assert.ok(bonk, 'a rubbling bonked the player standing beside it');
  assert.ok(popped, 'round 12: and crumbled (one bonk each)');
  // a swing in reach smashes the nearest (wait for one to be about)
  for (let i = 0; i < 40; i++) tick(g);
  guard = 0; while (!(g.state().mn || []).length && guard++ < 600) tick(g);
  const pb2 = g.bodies.get(b), m2 = g.state().mn[0]; assert.ok(m2);
  pb2.x = m2[1] + 0.5; pb2.z = m2[2]; pb2.flags &= ~F.STUN; G.RULES && 0;
  const n0 = g.state().mn.length, sc0 = g.state().sc[b];
  const ev = tick(g, { [b]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'addDie' && e.pid === b), 'smashed');
  assert.equal(g.state().mn.length, n0 - 1); assert.equal(g.state().sc[b], sc0 + 1);
});

test('round 9: never more rubblings than the cap, and an idle team still loses', () => {
  for (const n of [1, 4]) {
    const g = makeGame(G, n, 3, 'hard'); let most = 0;
    while (!g.over) { tick(g); most = Math.max(most, g.state().mn.length); }
    assert.ok(most <= G.RULES.addsMax(n)); assert.equal(g.result().coop.success, false);
  }
});

test('round 9: B jumps; landing on a team-mate stuns them and bounces you', () => {
  const g = makeGame(G, 2, 5), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  for (let i = 0; i < 5; i++) tick(g);
  A.x = 6; A.z = 4; B.x = 6.3; B.z = 4; A.vx = A.vz = B.vx = B.vz = 0;
  let ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  assert.ok(ev.some(e => e.e === 'jump' && e.pid === a)); assert.ok(A.flags & F.AIR);
  let stomp = null, peak = 0;
  for (let i = 0; i < 20 && !stomp; i++) { ev = tick(g); peak = Math.max(peak, A.y); B.x = A.x; B.z = A.z; stomp = ev.find(e => e.e === 'stomp'); }
  assert.ok(peak > 0.8, 'off the ground'); assert.ok(stomp && stomp.pid === a && stomp.on === b);
  assert.ok(B.flags & F.STUN, 'they see stars'); assert.ok(A.flags & F.AIR, 'you bounce');
});

test('round 12: a team that dodges slams but ignores the rubblings is not stun-locked', () => {
  for (const n of [2, 4]) {
    const g = makeGame(G, n, 7), bot = team(g); let hurts = 0, t = 0;
    while (!g.over) { const I = bot(); for (const pid of g.bodies.keys()) g.input(pid, I[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); t += DT; hurts += g.events.filter(e => e.e === 'hurt').length; g.events.length = 0; g.state(); }
    // a RATE (M2 2026-11-07: Normal needs more hits per crack, so the fight now often runs to the bell): the stun-lock
    // was ~25 bonks a player a minute; a handful is ~10 or fewer
    const perMin = hurts / n / (t / 60);
    assert.ok(perMin <= 12, `${hurts} bonks for ${n} players in ${t.toFixed(0)} s (${perMin.toFixed(1)} a player a minute)`);
  }
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(G, team));

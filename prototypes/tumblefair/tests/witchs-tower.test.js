import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { eligible } from '../js/games/index.js';
import * as WT from '../js/games/witchs-tower/sim.js';
import { aimHelp } from '../js/games/boss-kit.js';
import { makeGame, tick, play, toward, checkCoop, balance } from './boss-helpers.js';
const { meta, RULES, hpFor } = WT;

/** Team bot: each free player runs under a different falling bottle and catches it in its window; a holder turns to
 *  face the witch and throws once the aim help would take it. */
function team(g, { only = null } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {}, [wx, wz] = st.wt, holding = new Map(st.ho);
    const pids = [...g.bodies.keys()].filter(p => !only || only.includes(p)), claimed = new Set();
    for (const pid of pids) {
      const b = g.bodies.get(pid);
      if (holding.has(pid)) {
        const dx = wx - b.x, dz = wz - b.z, d = Math.hypot(dx, dz) || 1, ok = d <= RULES.overhead || aimHelp(b.x, b.z, b.yaw, [{ x: wx, z: wz }], RULES.cone).target;
        out[pid] = { mx: dx / d * 0.6, mz: dz / d * 0.6, b: ok && k % 2 ? IN.A : 0 };
        continue;
      }
      let best = null, bd = 1e9;
      for (const bt of st.bt) { if (claimed.has(bt[0])) continue; const d = Math.hypot(bt[1] - b.x, bt[2] - b.z), reach = d / 6; if (reach <= bt[3] + 0.3 && d < bd) { bd = d; best = bt; } }
      if (best) { claimed.add(best[0]); out[pid] = toward(b, best[1], best[2], bd < 0.6 && best[3] <= RULES.catchWin - 0.1 && k % 2 ? IN.A : 0); }
      else out[pid] = toward(b, 0, 0);
    }
    return out;
  };
}

test('a Halloween-only game: offered only in the Halloween season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the witch wins, inside the clock, nobody scores`, () => {
  const g = makeGame(WT, n, 70 + n, 'normal', 'halloween'), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.ok(g.state().pd.length > 0, 'missed bottles left puddles');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that catches and throws beats her before the bell`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(WT, n, seed * 11 + n), steps = play(g, meta, team(g));
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.ok(steps < meta.seconds / DT); assert.equal(g.state().hp, 0); }
  }
  assert.ok(wins >= 3, `${wins}/4 won`);
});

test('difficulty and team size scale her health', () => {
  assert.ok(hpFor(2, 'hard') > hpFor(2, 'normal') && hpFor(2, 'normal') > hpFor(2, 'easy'));
  assert.ok(hpFor(4, 'normal') > hpFor(1, 'normal'));
});

test('an idle player never out-scores an active one', () => {
  for (const seed of [2, 3, 5]) {
    const g = makeGame(WT, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, team(g, { only: [a] }));
    const r = g.result(); assert.ok(r.scores[a] > 0); assert.equal(r.scores[b], 0);
  }
});

test('catch: early presses do nothing, a press in the window catches; a throw facing away misses and makes a puddle', () => {
  const g = makeGame(WT, 1, 9), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (!g.state().bt.length && guard++ < 400) tick(g);
  const [id, x, z] = g.state().bt[0];
  b.x = x; b.z = z;
  let ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'early')); assert.equal(g.state().ho.length, 0);
  let caught = false;
  for (let i = 0; i < 60 && !caught; i++) { b.x = x; b.z = z; ev = tick(g, { [pid]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } }); if (ev.some(e => e.e === 'catch' && e.id === id)) caught = true; }
  assert.ok(caught); assert.ok(b.flags & F.CARRY); assert.equal(g.state().sc[pid], 1);
  tick(g);                                         // let go of A
  // face straight away from the witch, far from her: a miss
  const [wx, wz] = g.state().wt; b.x = wx > 0 ? -5 : 5; b.z = 0; b.yaw = Math.atan2(b.x - wx, b.z - wz);
  const puddles = g.state().pd.length;
  ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.equal(ev.find(e => e.e === 'throw').aimed, 0);
  let smashed = false; for (let i = 0; i < 20; i++) if (tick(g).some(e => e.e === 'smash')) smashed = true;
  assert.ok(smashed); assert.ok(g.state().pd.length >= puddles + 1);
});

test('a throw facing her (or from right under her) always hits; a hit makes her dizzy', () => {
  const g = makeGame(WT, 1, 13), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (!g.state().bt.length && guard++ < 400) tick(g);
  const [id, x, z] = g.state().bt[0];
  let caught = false; for (let i = 0; i < 60 && !caught; i++) { b.x = x; b.z = z; if (tick(g, { [pid]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } }).some(e => e.e === 'catch')) caught = true; }
  assert.ok(caught); tick(g);
  const [wx, wz] = g.state().wt; b.x = wx + 4; b.z = wz; b.yaw = Math.atan2(wx - b.x, wz - b.z) + 0.4;
  const hp = g.state().hp; tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  let hit = false; for (let i = 0; i < 20; i++) if (tick(g).some(e => e.e === 'hit')) hit = true;
  assert.ok(hit); assert.ok(g.state().hp < hp);
});

test('puddles slow whoever stands in them; a bottle landing on you splashes you', () => {
  const g = makeGame(WT, 1, 17), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (!g.state().bt.length && guard++ < 400) tick(g);
  const [, x, z] = g.state().bt[0]; let splashed = false;
  while (!g.over && g.state().bt.some(r => r[1] === x && r[2] === z)) { b.x = x; b.z = z; if (tick(g).some(e => e.e === 'splashed')) splashed = true; }
  assert.ok(splashed);
  b.x = x; b.z = z; b.flags &= ~F.STUN; tick(g); assert.ok(b.flags & F.SLOW);
  b.x = -x; b.z = -z; if (!g.state().pd.some(p => Math.hypot(p[1] - b.x, p[2] - b.z) < RULES.puddleR)) { tick(g); assert.ok(!(b.flags & F.SLOW)); }
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(WT, 3, 77), b = makeGame(WT, 3, 77), ba = team(a), bb = team(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(WT, team));

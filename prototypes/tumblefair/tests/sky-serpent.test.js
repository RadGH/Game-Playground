import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as S from '../js/games/sky-serpent/sim.js';
import { aimHelp } from '../js/games/boss-kit.js';
import { makeGame, tick, play, toward, checkCoop, balance } from './boss-helpers.js';
const { meta, RULES, CANNONS, cannonAt, hpFor } = S;

/** The spot just inside a cannon where you stand to man it. */
const standAt = c => ({ x: c.x * 0.84, z: c.z * 0.84 });
/** Team bot: each player takes the cannon nearest where the serpent is (or is going), faces it and fires when loaded;
 *  whoever the shadow is chasing runs out of it (and dashes once it locks). */
function team(g, { only = null, dodge = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {}, [sx, sz] = st.s;
    const pids = [...g.bodies.keys()].filter(p => !only || only.includes(p));
    const order = CANNONS.map((c, i) => i).sort((a, b) => Math.hypot(CANNONS[a].x - sx, CANNONS[a].z - sz) - Math.hypot(CANNONS[b].x - sx, CANNONS[b].z - sz));
    pids.forEach((pid, i) => {
      const b = g.bodies.get(pid), c = CANNONS[order[i % 4]], spot = standAt(c);
      let inp = toward(b, spot.x, spot.z);
      if (Math.hypot(b.x - spot.x, b.z - spot.z) < 0.5) {
        const dx = sx - b.x, dz = sz - b.z, d = Math.hypot(dx, dz) || 1;
        inp = { mx: dx / d * 0.3, mz: dz / d * 0.3, b: 0 };
        const ci = cannonAt(b.x, b.z);
        if (ci >= 0 && st.rl[ci] <= 0 && aimHelp(CANNONS[ci].x, CANNONS[ci].z, b.yaw, [{ x: sx, z: sz }], RULES.cone, RULES.range).target && k % 2) inp.b = IN.A;
      }
      if (dodge && st.sh && Math.hypot(b.x - st.sh[0], b.z - st.sh[1]) < RULES.shadowR + 1.2 && st.sh[3] < 2) {
        const dx = b.x - st.sh[0], dz = b.z - st.sh[1], d = Math.hypot(dx, dz) || 1;
        const ox = -b.x * 0.5 + dx / d * 3, oz = -b.z * 0.5 + dz / d * 3;   // out of the shadow, toward the middle-ish
        inp = toward(b, b.x + ox, b.z + oz, st.sh[3] === 1 && k % 3 === 0 ? IN.B : 0);
      }
      out[pid] = inp;
    });
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the serpent wins, inside the clock, nobody scores`, () => {
  const g = makeGame(S, n, 20 + n), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that mans the cannons and dodges beats it before the bell`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(S, n, seed * 9 + n, 'easy'), steps = play(g, meta, team(g));   // M2 (2026-11-07): Normal is now a real fight (tests/coop-difficulty.test.js); the rules are checked on Easy
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.ok(steps < meta.seconds / DT); assert.equal(g.state().hp, 0); assert.equal(Object.values(r.scores).reduce((a, b) => a + b, 0), g.init().hpMax); }
  }
  assert.ok(wins >= 3, `${wins}/4 won`);
});

test('difficulty and team size scale its health', () => {
  assert.ok(hpFor(2, 'hard') > hpFor(2, 'normal') && hpFor(2, 'normal') > hpFor(2, 'easy'));
  assert.ok(hpFor(4, 'normal') > hpFor(1, 'normal'));
});

test('an idle player never out-scores one who is firing', () => {
  for (const seed of [3, 5, 8]) {
    const g = makeGame(S, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, team(g, { only: [a] }));
    const r = g.result(); assert.ok(r.scores[a] > 0); assert.equal(r.scores[b], 0);
  }
});

test('aim help: a harpoon fired ~23 degrees off still hits the serpent; one fired the wrong way misses', () => {
  for (const off of [0.4, 2.2]) {
    const g = makeGame(S, 1, 4), pid = 10, b = g.bodies.get(pid);
    const near = () => CANNONS.find(c => Math.hypot(g.state().s[0] - c.x, g.state().s[1] - c.z) < 4.6);
    let guard = 0;                                   // wait until it is circling close to a cannon
    while (!(g.state().ph === 'circle' && near()) && guard++ < 1000) tick(g);
    const st = g.state(), c = near(), spot = standAt(c); b.x = spot.x; b.z = spot.z; b.flags &= ~F.STUN;
    b.yaw = Math.atan2(st.s[0] - c.x, st.s[1] - c.z) + off;
    const ev0 = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
    const fired = ev0.find(e => e.e === 'fire'); assert.ok(fired, 'fired');
    assert.equal(fired.aimed, off < 1 ? 1 : 0);
    let hit = false; for (let i = 0; i < 25; i++) if (tick(g).some(e => e.e === 'hit')) hit = true;
    assert.equal(hit, off < 1);
  }
});

test('the dive hurts whoever is still in the shadow; a dash gets you out', () => {
  for (const dash of [false, true]) {
    const g = makeGame(S, 1, 6), pid = 10, b = g.bodies.get(pid);
    let guard = 0; while (g.state().ph !== 'lock' && guard++ < 2000) tick(g);
    assert.equal(g.state().ph, 'lock');
    let hurt = false, k = 0;
    while (!g.over && g.state().ph !== 'dazed') {
      const st = g.state(), inp = dash ? { mx: -1, mz: 0, b: k++ === 0 ? IN.B : 0 } : { mx: 0, mz: 0, b: 0 };
      if (!dash && st.sh) { b.x = st.sh[0]; b.z = st.sh[1]; }
      if (tick(g, { [pid]: inp }).some(e => e.e === 'hurt')) hurt = true;
    }
    assert.equal(hurt, !dash);
  }
});

test('harpoons do double damage while it is dazed', () => {
  const g = makeGame(S, 1, 7), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (g.state().ph !== 'dazed' && guard++ < 3000) tick(g);
  const st = g.state();
  // put a cannon's harpoon right at it: stand at the cannon nearest it and face it
  const ci = CANNONS.map((c, i) => i).sort((p, q) => Math.hypot(CANNONS[p].x - st.s[0], CANNONS[p].z - st.s[1]) - Math.hypot(CANNONS[q].x - st.s[0], CANNONS[q].z - st.s[1]))[0];
  const spot = standAt(CANNONS[ci]); b.x = spot.x; b.z = spot.z; b.flags &= ~F.STUN; b.yaw = Math.atan2(st.s[0] - CANNONS[ci].x, st.s[1] - CANNONS[ci].z);
  let dmg = 0; tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  for (let i = 0; i < 12 && !dmg; i++) for (const e of tick(g)) if (e.e === 'hit') dmg = e.dmg;
  assert.equal(dmg, 2);
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(S, 3, 77), b = makeGame(S, 3, 77), ba = team(a), bb = team(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(S, team));

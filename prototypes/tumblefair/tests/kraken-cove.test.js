import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as K from '../js/games/kraken-cove/sim.js';
import { segDist, angDiff } from '../js/games/boss-kit.js';
import { makeGame, tick, play, toward, checkCoop, balance } from './boss-helpers.js';
const { meta, RULES, strip, hpFor } = K;
const R = meta.arena.r;

/** Is (x, z) in a tentacle's red zone? row = [id, a, sweep, ph, left, total, at, hits, dir, a0, a1] */
function danger(row, x, z, pad = 1.1) {
  const [, a, sweep, ph, , , , , , a0, a1] = row;
  if (ph !== 'wind' && ph !== 'strike') return false;
  if (!sweep) { const s = strip(a); return segDist(x, z, s.ax, s.az, s.bx, s.bz) < RULES.halfW + pad; }
  const rr = Math.hypot(x, z), ang = Math.atan2(x, z), rel = a0 + angDiff(ang, a0);
  return rr > R - RULES.bandIn - pad && rel >= Math.min(a0, a1) - 0.35 && rel <= Math.max(a0, a1) + 0.35;
}
/** Team bot: whack the nearest resting tentacle; step out of any red zone first. */
function team(g, { only = null, dodge = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {};
    for (const [pid, b] of g.bodies) {
      if (only && !only.includes(pid)) continue;
      let gx = 0, gz = 0, press = 0, best = 1e9;
      for (const row of st.tn) if (row[3] === 'rest' && row[4] > 0.3) {
        const s = strip(row[6]), mx = (s.ax + s.bx) / 2 * 0.9 + s.bx * 0.1, mz = (s.az + s.bz) / 2 * 0.9 + s.bz * 0.1, d = Math.hypot(b.x - mx, b.z - mz);
        if (d < best) { best = d; gx = mx; gz = mz; }
        if (segDist(b.x, b.z, s.ax, s.az, s.bx, s.bz) < RULES.reach - 0.2 && k % 2) press = IN.A;
      }
      if (dodge && st.tn.some(r => danger(r, b.x, b.z))) {
        const bad = st.tn.find(r => danger(r, b.x, b.z));
        if (bad[2]) { gx = b.x * 0.2; gz = b.z * 0.2; }                       // a sweep: get to the middle
        else { const s = strip(bad[1]), nx = -(s.bz - s.az), nz = s.bx - s.ax, L = Math.hypot(nx, nz), side = ((b.x - s.ax) * nx + (b.z - s.az) * nz) >= 0 ? 1 : -1; gx = b.x + nx / L * 2.5 * side; gz = b.z + nz / L * 2.5 * side; }
        press = 0;
      }
      out[pid] = toward(b, gx, gz, press);
    }
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the kraken stays, inside the clock, nobody scores`, () => {
  const g = makeGame(K, n, 30 + n), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that dodges and whacks drives it off before the bell`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(K, n, seed * 5 + n), steps = play(g, meta, team(g));
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.ok(steps < meta.seconds / DT); assert.equal(g.state().hp, 0); assert.equal(Object.values(r.scores).reduce((a, b) => a + b, 0), g.init().hpMax); }
  }
  assert.ok(wins >= 3, `${wins}/4 won`);
});

test('difficulty and team size scale the courage bar', () => {
  assert.ok(hpFor(2, 'hard') > hpFor(2, 'normal') && hpFor(2, 'normal') > hpFor(2, 'easy'));
  assert.ok(hpFor(4, 'normal') > hpFor(1, 'normal'));
});

test('an idle player never out-scores one who is whacking', () => {
  for (const seed of [2, 4, 6]) {
    const g = makeGame(K, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, team(g, { only: [a] }));
    const r = g.result(); assert.ok(r.scores[a] > 0); assert.equal(r.scores[b], 0);
  }
});

test('a slam hurts whoever stands on its strip; a resting tentacle takes whacks, the third sends it off', () => {
  const g = makeGame(K, 1, 8), pid = 10, b = g.bodies.get(pid);
  let guard = 0; while (!g.state().tn.some(r => !r[2] && r[3] === 'wind') && guard++ < 600) tick(g);
  const row = g.state().tn.find(r => !r[2] && r[3] === 'wind'), s = strip(row[1]);
  let hurt = false;
  while (!g.over && g.state().tn.find(r => r[0] === row[0])?.[3] !== 'rest') { b.x = (s.ax + s.bx) / 2; b.z = (s.az + s.bz) / 2; if (tick(g).some(e => e.e === 'hurt')) hurt = true; }
  assert.ok(hurt, 'slammed');
  b.flags &= ~F.STUN; b.vx = b.vz = 0;
  const hp = g.state().hp; let whacks = 0, sank = false;
  for (let i = 0; i < 40 && !sank; i++) {
    b.x = (s.ax + s.bx) / 2; b.z = (s.az + s.bz) / 2; b.flags &= ~F.STUN;
    const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } });
    whacks += ev.filter(e => e.e === 'whack' && e.id === row[0]).length;
    if (ev.some(e => e.e === 'sink' && e.id === row[0] && e.beaten)) sank = true;
  }
  assert.ok(sank); assert.equal(whacks, RULES.maxHits); assert.equal(g.state().hp, hp - RULES.maxHits - 1, 'the third whack counts double');
});

test('a sweep hurts a player in its band and misses one in the middle', () => {
  for (const inBand of [true, false]) {
    const g = makeGame(K, 1, 21), pid = 10, b = g.bodies.get(pid);
    let guard = 0; while (!g.state().tn.some(r => r[2] && r[3] === 'wind') && guard++ < 1400) tick(g);
    const row = g.state().tn.find(r => r[2] && r[3] === 'wind'); assert.ok(row, 'a sweep comes');
    let hurt = false;
    while (!g.over && g.state().tn.find(r => r[0] === row[0])?.[3] !== 'rest') {
      const rr = inBand ? R - 1.2 : 0.5; b.x = Math.sin(row[1]) * rr; b.z = Math.cos(row[1]) * rr;
      if (tick(g).some(e => e.e === 'hurt')) hurt = true;
    }
    assert.equal(hurt, inBand);
  }
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(K, 3, 77), b = makeGame(K, 3, 77), ba = team(a), bb = team(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(K, team));

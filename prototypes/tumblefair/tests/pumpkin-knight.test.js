import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { eligible } from '../js/games/index.js';
import * as PK from '../js/games/pumpkin-knight/sim.js';
import { angDiff } from '../js/games/boss-kit.js';
import { makeGame, tick, play, toward, checkCoop, balance } from './boss-helpers.js';
const { meta, RULES, POT, hpFor } = PK;

/** Team bot: the player nearest the head lines up behind it and kicks it at the pot; during a kneel everyone bonks;
 *  anyone in front of a raised sword steps away. */
function team(g, { only = null, dodge = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {}, [kx, kz, , kph] = st.kn, [hx, hz, , held] = st.hd;
    const pids = [...g.bodies.keys()].filter(p => !only || only.includes(p));
    const kicker = pids.slice().sort((a, b) => Math.hypot(g.bodies.get(a).x - hx, g.bodies.get(a).z - hz) - Math.hypot(g.bodies.get(b).x - hx, g.bodies.get(b).z - hz))[0];
    for (const pid of pids) {
      const b = g.bodies.get(pid); let inp;
      if (kph === 'kneel') { inp = toward(b, kx, kz + 1.2, Math.hypot(b.x - kx, b.z - kz) < RULES.reach - 0.2 && k % 2 ? IN.A : 0); }
      else if (pid === kicker && !held && !st.lob) {
        const ux = POT.x - hx, uz = POT.z - hz, d = Math.hypot(ux, uz) || 1, sx = hx - ux / d * 0.85, sz = hz - uz / d * 0.85;
        if (Math.hypot(b.x - sx, b.z - sz) < 0.4) inp = { mx: ux / d * 0.5, mz: uz / d * 0.5, b: k % 2 ? IN.A : 0 };
        else {                                           // go round the head, not through it
          const side = Math.hypot(b.x - hx, b.z - hz) < 1.0 && ((b.x - hx) * ux + (b.z - hz) * uz) > 0;
          inp = side ? toward(b, hx - uz / d * 1.3, hz + ux / d * 1.3) : toward(b, sx, sz);
        }
      } else inp = toward(b, (pids.indexOf(pid) - 1) * 2.5, 1.5);
      if (dodge && st.sw) { const d = Math.hypot(b.x - kx, b.z - kz), a = Math.atan2(b.x - kx, b.z - kz); if (d < RULES.swingR + 1 && Math.abs(angDiff(a, st.sw[0])) < RULES.swingArc + 0.5) inp = toward(b, b.x + (b.x - kx) / (d || 1) * 3, b.z + (b.z - kz) / (d || 1) * 3); }
      out[pid] = inp;
    }
    return out;
  };
}

test('a Halloween-only game: offered only in the Halloween season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(2, [], 'halloween').includes(meta.id)); assert.ok(!eligible(2, [], null).includes(meta.id));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the knight wins, inside the clock, nobody scores`, () => {
  const g = makeGame(PK, n, 60 + n, 'normal', 'halloween'), steps = play(g, meta);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that kicks the head in and bonks the knight beats it early`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = makeGame(PK, n, seed * 7 + n, 'normal', 'halloween'), steps = play(g, meta, team(g));
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.ok(steps < meta.seconds / DT); assert.equal(g.state().hp, 0); }
  }
  assert.ok(wins >= 3, `${wins}/4 won`);
});

test('difficulty and team size scale its health', () => {
  assert.ok(hpFor(2, 'hard') > hpFor(2, 'normal') && hpFor(2, 'normal') > hpFor(2, 'easy'));
  assert.ok(hpFor(4, 'normal') > hpFor(1, 'normal'));
});

test('an idle player never out-scores an active one', () => {
  for (const seed of [2, 3, 5]) {
    const g = makeGame(PK, 2, seed), [a, b] = [...g.bodies.keys()];
    play(g, meta, team(g, { only: [a] }));
    const r = g.result(); assert.ok(r.scores[a] > 0); assert.equal(r.scores[b], 0);
  }
});

test('the knight is protected while its head is loose; head in the pot opens a window; the kicker gets +3', () => {
  const g = makeGame(PK, 1, 5), pid = 10, b = g.bodies.get(pid);
  while (g.state().left > meta.seconds - RULES.start - 0.2) tick(g);
  // bonk the knight with its head loose: clang, no damage
  let st = g.state(); b.x = st.kn[0] + 1.1; b.z = st.kn[1]; b.flags &= ~F.STUN;
  const hp = st.hp; let ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'clang' || e.e === 'kick')); assert.equal(g.state().hp, hp);
  // put the head next to the pot and kick it in, facing 20 degrees off (aim help)
  for (let i = 0; i < 10; i++) tick(g);
  let guard = 0; while ((g.state().hd[3] || g.state().lob) && guard++ < 200) tick(g);
  st = g.state();
  const sim = g; // reach into the head through a kick: stand behind it, facing the pot
  const [hx, hz] = st.hd, ux = POT.x - hx, uz = POT.z - hz, d = Math.hypot(ux, uz);
  b.x = hx - ux / d * 0.8; b.z = hz - uz / d * 0.8; b.yaw = Math.atan2(ux, uz) + 0.35; b.flags &= ~F.STUN;
  ev = tick(sim, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  const kick = ev.find(e => e.e === 'kick'); assert.ok(kick, 'kicked'); assert.equal(kick.aimed, 1);
  let goal = null; for (let i = 0; i < 60 && !goal; i++) goal = tick(g).find(e => e.e === 'goal');
  assert.ok(goal, 'in the pot'); assert.equal(goal.pid, pid); assert.equal(g.state().sc[pid], RULES.goalPts);
  assert.equal(g.state().kn[3], 'kneel');
  // now a bonk lands
  st = g.state(); b.x = st.kn[0] + 1.1; b.z = st.kn[1]; b.flags &= ~F.STUN;
  for (let i = 0; i < 8; i++) tick(g);
  b.x = g.state().kn[0] + 1.1; b.z = g.state().kn[1];
  ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'bonk')); assert.equal(g.state().hp, hp - 1);
});

test('the sword wedge hurts a player in front and misses one behind', () => {
  for (const front of [true, false]) {
    const g = makeGame(PK, 1, 11), pid = 10, b = g.bodies.get(pid);
    while (g.state().left > meta.seconds - RULES.start - 0.2) tick(g);
    let guard = 0, hurt = false;
    // stand right in front of it until it raises the sword
    while (!g.state().sw && guard++ < 400) { const [kx, kz, ky] = g.state().kn; b.x = kx + Math.sin(ky) * 1.6; b.z = kz + Math.cos(ky) * 1.6; b.flags &= ~F.STUN; tick(g); }
    assert.ok(g.state().sw, 'it swings');
    while (g.state().sw && !g.over) {
      const [kx, kz] = g.state().kn, yaw = g.state().sw[0], s = front ? 1.6 : -1.6;
      b.x = kx + Math.sin(yaw) * s; b.z = kz + Math.cos(yaw) * s;
      if (tick(g).some(e => e.e === 'hurt')) hurt = true;
    }
    assert.equal(hurt, front);
  }
});

test('same seed, same inputs, same fight', () => {
  const a = makeGame(PK, 3, 77), b = makeGame(PK, 3, 77), ba = team(a), bb = team(b);
  for (let i = 0; i < 600; i++) { tick(a, ba()); tick(b, bb()); }
  assert.deepEqual(a.state(), b.state());
});

test('balance (BAL=1 prints it)', { skip: !process.env.BAL }, () => balance(PK, team));

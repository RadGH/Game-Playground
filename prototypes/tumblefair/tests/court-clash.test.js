import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/court-clash/sim.js';
import { makeGame, pidsOf, tick, play } from './boss-helpers.js';

const { meta, LEVELS, teamOf, hoopFor, THREE_R } = game;
/** Every player driven by the CPU brain with its own skill (aim error in band widths, steals, blocks). */
const bots = (g, skill = {}) => () => { const out = {}; for (const a of g._debug.A) if (a.pid != null) { const s = skill[a.pid] ?? {}; out[a.pid] = s.idle ? { mx: 0, mz: 0, b: 0 } : g._debug.brain(a, s.aim ?? 0.6, s.grab ?? 0.9, s.block ?? 0.5); if (out[a.pid].tap) out[a.pid] = { mx: 0, mz: 0, b: 0 }; } return out; };

test('teams by seat; a CPU fills in for a lone player against two, or plays you 1v1', () => {
  assert.deepEqual([0, 1, 2, 3].map(teamOf), [0, 1, 0, 1]);
  const sizes = n => { const g = makeGame(game, n, 2); return [0, 1].map(t => g._debug.A.filter(a => a.team === t).length).join('v') + ':' + g._debug.A.filter(a => a.cpu).length; };
  assert.equal(sizes(1), '1v1:1'); assert.equal(sizes(2), '1v1:0'); assert.equal(sizes(3), '2v2:1'); assert.equal(sizes(4), '2v2:0');
  assert.ok(hoopFor(0).x > 0 && hoopFor(1).x < 0, 'red + green shoot right');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game — baskets, a result by team, small updates`, () => {
  const g = makeGame(game, n, 30 + n), ev = []; let steps = 0, maxSt = 0;
  while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g, bots(g)())); maxSt = Math.max(maxSt, JSON.stringify(g.state()).length); steps++; }
  assert.ok(g.over); assert.ok(steps * DT <= meta.seconds);
  const r = g.result(), sc = g._debug.score;
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort());
  assert.ok(sc[0] + sc[1] >= 8, `baskets ${sc}`); assert.ok(ev.filter(e => e.e === 'score').length >= 4);
  for (const t of r.teams) for (const pid of t.pids) assert.equal(r.scores[pid], t.score);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(ev.some(e => e.e === 'shot')); assert.ok(ev.some(e => e.e === 'steal' || e.e === 'reach'));
  assert.ok(maxSt < 400, `state ${maxSt} bytes`);
  for (const a of g._debug.A) { assert.ok(Math.abs(a.body.x) <= meta.arena.hw && Math.abs(a.body.z) <= meta.arena.hd); }
});

test('every difficulty: a team that plays beats a team that stands still', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const seed of [1, 2]) {
    const g = makeGame(game, 2, seed, d); play(g, meta, bots(g, { 11: { idle: true } }));
    const r = g.result(); assert.ok(r.scores[10] > r.scores[11] + 6, `${d}: ${r.scores[10]} vs ${r.scores[11]}`);
  }
});

test('a good shooter outscores a sloppy one (same everything else)', () => {
  let good = 0, bad = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) { const g = makeGame(game, 2, seed); play(g, meta, bots(g, { 10: { aim: 0.4, grab: 0 }, 11: { aim: 2.8, grab: 0 } })); const r = g.result(); good += r.scores[10]; bad += r.scores[11]; }
  assert.ok(good > bad * 1.3, `${good} vs ${bad}`);
});

test('shooting: a green release from the arc drops for 3; a tap passes; a layup is close; steals from behind work', () => {
  const g = makeGame(game, 4, 5), D = g._debug, [a, b, c] = D.A, H = hoopFor(0);
  for (let i = 0; i < 30; i++) tick(g);
  // put red's first player outside the arc with the ball, facing the hoop
  a.body.x = H.x - THREE_R - 0.4; a.body.z = 0; a.body.yaw = Math.PI / 2; for (const o of [b, D.A[3]]) { o.body.x = -7; o.body.z = 4; }
  D.ball.holder = a.i; D.ball.dead = 0;
  const d = Math.hypot(H.x - a.body.x, H.z - a.body.z), want = game.LEVELS.normal.tol;
  let held = 0; const ideal = Math.min(0.98, 0.12 + (d - 1) * 0.11);
  while (true) { const p = (held % LEVELS.normal.period) / (LEVELS.normal.period / 2); if (p >= ideal - 0.02) break; tick(g, { 10: { mx: 0, mz: 0, b: IN.A } }); held += DT; }
  const ev = []; for (let i = 0; i < 50; i++) ev.push(...tick(g, { 10: { mx: 0, mz: 0, b: 0 } }));
  const shot = ev.find(e => e.e === 'shot'); assert.ok(shot && shot.pts === 3, JSON.stringify(shot));
  assert.ok(ev.some(e => e.e === 'score' && e.team === 0 && e.pts === 3), `q ${shot.q}`);
  assert.equal(D.score[0], 3); void want;
  // after the basket blue gets it
  for (let i = 0; i < 40 && D.ball.holder < 0; i++) tick(g);
  assert.equal(D.A[D.ball.holder].team, 1);
  // a tap passes to the teammate
  const h = D.A[D.ball.holder], m = D.A.find(o => o !== h && o.team === h.team); h.body.x = -2; h.body.z = 0; m.body.x = -4; m.body.z = 1;
  tick(g, { [h.pid]: { mx: 0, mz: 0, b: IN.A } }); const pe = []; for (let i = 0; i < 20; i++) pe.push(...tick(g));
  assert.ok(pe.some(e => e.e === 'pass')); assert.equal(D.ball.holder, m.i, 'caught');
  // a steal from behind
  const thief = D.A.find(o => o.team === 0); m.body.yaw = Math.PI / 2; thief.body.x = m.body.x - 0.7; thief.body.z = m.body.z; thief.stealCd = 0;
  let got = false; for (let k = 0; k < 6 && !got; k++) { const se = tick(g, { [thief.pid]: { mx: 0, mz: 0, b: IN.B } }); got = se.some(e => e.e === 'steal'); tick(g); thief.stealCd = 0; thief.stun = 0; thief.body.flags &= ~F.STUN; if (!got) { D.ball.holder = m.i; } }
  assert.ok(got, 'stole it');
  void c;
});

test('a jumping defender can swat a shot; same seed, same game; meta', () => {
  let blocks = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const g = makeGame(game, 2, seed), D = g._debug, [a, b] = D.A; for (let i = 0; i < 30; i++) tick(g);
    a.body.x = 3; a.body.z = 0; D.ball.holder = a.i; b.body.x = 3.8; b.body.z = 0; b.jump = 0;
    tick(g, { 10: { mx: 0, mz: 0, b: IN.A }, 11: { mx: 0, mz: 0, b: IN.B } }); tick(g, { 10: { mx: 0, mz: 0, b: IN.A } }); tick(g, { 10: { mx: 0, mz: 0, b: IN.A } });
    const ev = tick(g, { 10: { mx: 0, mz: 0, b: 0 } }); if (ev.some(e => e.e === 'block')) blocks++;
  }
  assert.ok(blocks >= 2 && blocks <= 7, `${blocks}/8 blocked`);
  const run = () => { const g = makeGame(game, 3, 9, 'hard'); play(g, meta, bots(g)); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(LEVELS.hard.cpuAim < LEVELS.easy.cpuAim && LEVELS.hard.tol < LEVELS.easy.tol);
});

test('report #35: nobody can steal from a player winding up a shot (only a jump can swat it)', () => {
  const g = makeGame(game, 2, 7), D = g._debug, [a, b] = D.A;
  for (let i = 0; i < 30; i++) tick(g);
  a.body.x = 2; a.body.z = 0; a.body.yaw = Math.PI / 2; D.ball.holder = a.i; D.ball.dead = 0; a.safe = 0;
  b.body.x = a.body.x - 0.6; b.body.z = 0;                       // right behind: the easiest steal there is
  let stolen = false;
  for (let i = 0; i < Math.floor(game.WINDUP_SAFE / DT) - 1; i++) {
    const ev = tick(g, { [a.pid]: { mx: 0, mz: 0, b: IN.A }, [b.pid]: { mx: 0, mz: 0, b: i % 2 ? IN.B : 0 } });
    b.stealCd = 0; b.stun = 0; b.body.flags &= ~F.STUN; b.body.x = a.body.x - 0.6; b.body.z = a.body.z;
    if (ev.some(e => e.e === 'steal')) stolen = true;
  }
  assert.ok(!stolen, 'the wind-up is safe');
  assert.equal(D.ball.holder, a.i);
});

test('report #35: the CPU waits a moment in reach before it reaches in', () => {
  for (const d of ['easy', 'normal', 'hard']) assert.ok(LEVELS[d].cpuSpeed < 1 && LEVELS[d].cpuReact > 0, d);
  assert.ok(LEVELS.easy.cpuSpeed < LEVELS.normal.cpuSpeed && LEVELS.normal.cpuSpeed < LEVELS.hard.cpuSpeed);
  // CPU on the defence near the ball: it never tries a steal before cpuReact seconds in reach
  const g2 = makeGame(game, 1, 9), D2 = g2._debug, p = D2.A.find(a => a.pid != null), c2 = D2.A.find(a => a.cpu);
  for (let i = 0; i < 30; i++) tick(g2);
  p.body.x = 0; p.body.z = 0; D2.ball.holder = p.i; D2.ball.dead = 0; p.safe = 0; c2.body.x = 0.8; c2.body.z = 0; c2.near = 0; c2.stealCd = 0;
  let firstTry = -1;
  for (let i = 0; i < 400 && firstTry < 0; i++) { const ev = tick(g2, { [p.pid]: { mx: 0, mz: 0, b: 0 } }); if (ev.some(e => (e.e === 'steal' || e.e === 'reach') && e.by === c2.i)) firstTry = i * DT; p.body.x = 0; p.body.z = 0; }
  assert.ok(firstTry >= LEVELS.normal.cpuReact - 0.06, `reached in after ${firstTry}s`);
});

test('report #35: the CPU moves at its own, slower speed', () => {
  const g = makeGame(game, 1, 4), D = g._debug, cpu = D.A.find(a => a.cpu);
  for (let i = 0; i < 30; i++) tick(g);
  let top = 0; for (let i = 0; i < 400 && !g.over; i++) { tick(g); top = Math.max(top, Math.hypot(cpu.body.vx, cpu.body.vz)); }
  assert.ok(top <= meta.move.speed * LEVELS.normal.cpuSpeed + 0.05, `CPU top speed ${top.toFixed(2)}`);
  assert.ok(top > 1, 'but it does move');
});

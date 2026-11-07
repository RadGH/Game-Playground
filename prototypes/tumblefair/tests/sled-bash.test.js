import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/sled-bash/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 70 + i, seat: i, name: 'P' + i })), difficulty, season: 'winter' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1, 'a group shares one score');
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0], 'best first');
  assert.equal(r.unit, meta.unit); return r;
}
const toPlay = g => { const ev = []; while (g.phase !== 'play' && !g.over) ev.push(...tick(g)); return ev; };
const LIMIT = R => R + RULES.drift + 0.05;
// a bot: head for the nearest other sled from the middle's side and boost into it when lined up; stay off the edge
function bot(g, pid, i) {
  const me = g.sled(pid), b = me.b; if (b.flags & F.OUT) return { mx: 0, mz: 0, b: 0 };
  let tgt = null, bd = 1e9;
  for (const id of [...g.bodies.keys(), -1, -2, -3]) { const o = g.sled(id); if (!o || id === pid || (o.b.flags & F.OUT)) continue; const d = Math.hypot(o.b.x - b.x, o.b.z - b.z); if (d < bd) { bd = d; tgt = o.b; } }
  const rr = g.iceR, dc = Math.hypot(b.x, b.z);
  let mx = 0, mz = 0, press = 0;
  if (tgt) {
    const td = Math.hypot(tgt.x, tgt.z) || 1, ox = tgt.x / td, oz = tgt.z / td;
    const ax = tgt.x - ox * 1.2 - b.x, az = tgt.z - oz * 1.2 - b.z, ad = Math.hypot(ax, az) || 1; mx = ax / ad; mz = az / ad;
    const lx = tgt.x - b.x, lz = tgt.z - b.z, ld = Math.hypot(lx, lz) || 1;
    if (ld < 3 && (lx / ld) * ox + (lz / ld) * oz > 0.3 && dc < rr - 1) { mx = lx / ld; mz = lz / ld; press = i % 2 ? IN.A : 0; }
  }
  if (dc > rr - 2) { const k = (dc - (rr - 2)) * 2; mx -= b.x / dc * k; mz -= b.z / dc * k; }
  const m = Math.hypot(mx, mz) || 1; return { mx: mx / m, mz: mz / m, b: press };
}

test('a winter holiday game with the shape the room expects', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'arena');
  assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.equal(meta.card, 'card-sled-bash'); assert.ok(meta.move.accel < 5, 'icy');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) with bots: sleds get bumped into the snow, nobody leaves the pond area, the clock ends it`, () => {
  const g = make(n, n + 4); let i = 0; const ev = [];
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => bot(g, pid, i)));
    for (const id of [...g.bodies.keys(), -1, -2, -3]) { const s = g.sled(id); if (s) assert.ok(Math.hypot(s.b.x, s.b.z) <= LIMIT(meta.arena.r), `sled ${id} at ${s.b.x},${s.b.z}`); }
  }
  assert.ok(g.over); assert.ok(i * DT <= meta.seconds + 0.5, `ended in ${i * DT} s`);
  assert.ok(ev.some(e => e.e === 'bonk'), 'sleds bumped'); assert.ok(ev.some(e => e.e === 'plop'), 'someone went in the snow');
  assert.ok(ev.filter(e => e.e === 'round').length >= 2, 'more than one round');
  checkResult(g, n);
});

test('nobody moves during the countdown', () => {
  const g = make(2), [a] = g.bodies.keys(), A = g.bodies.get(a), x = A.x, z = A.z;
  for (let i = 0; i < 2 / DT; i++) tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } });
  assert.equal(A.x, x); assert.equal(A.z, z);
});

test('the ice is slippery: you keep sliding after letting go of the stick', () => {
  const g = make(3, 5), [a] = g.bodies.keys(); toPlay(g);
  const A = g.bodies.get(a); A.x = -2; A.z = 0; A.vx = A.vz = 0;
  for (let i = 0; i < 12; i++) tick(g, { [a]: { mx: 1, mz: 0, b: 0 } });
  const v = A.vx; assert.ok(v > 1 && v < meta.move.speed, `speeds up slowly (${v.toFixed(2)})`);
  const x0 = A.x; for (let i = 0; i < 6; i++) tick(g);
  assert.ok(A.x - x0 > 0.4, `slid on (${(A.x - x0).toFixed(2)} m)`);
});

test('a boost into a sled sends it spinning; bumping it off the edge scores +2; the last one on the ice +3', () => {
  const g = make(2, 7), [a, b] = g.bodies.keys(); toPlay(g);
  assert.ok(g.sled(a).dashCool > 0, 'no boosting in the first second of a round');
  const cpu = g.sled(-1); cpu.b.x = 0; cpu.b.z = -5; cpu.b.flags = F.FROZEN;          // park the CPU out of the way
  g.sled(a).dashCool = 0;
  const A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = 2; A.z = 0; A.vx = A.vz = 0; B.x = 3.8; B.z = 0; B.vx = B.vz = 0; A.yaw = Math.PI / 2;
  let ev = []; for (let i = 0; i < 12 && !ev.some(e => e.e === 'bonk'); i++) ev.push(...tick(g, { [a]: { mx: 1, mz: 0, b: i === 0 ? IN.A : 0 } }));
  const bonk = ev.find(e => e.e === 'bonk'); assert.ok(bonk, 'bonked'); assert.equal(bonk.by, a); assert.equal(bonk.id, b); assert.equal(bonk.boost, 1);
  assert.ok(B.flags & F.STUN, 'spinning'); assert.ok(B.vx > 4, `sent flying (${B.vx.toFixed(2)})`);
  ev = []; for (let i = 0; i < 60 && !ev.some(e => e.e === 'plop'); i++) ev.push(...tick(g, { [a]: { mx: -1, mz: 0, b: 0 } }));
  const plop = ev.find(e => e.e === 'plop'); assert.ok(plop, 'into the snow'); assert.equal(plop.id, b); assert.equal(plop.by, a);
  assert.ok(B.flags & F.OUT); assert.ok(B.y < 0, 'half buried');
  // the CPU is still "on" (frozen in place) so the round goes on; tip it in too
  cpu.b.flags = 0; cpu.b.x = 0; cpu.b.z = -9; ev = tick(g);
  assert.ok(ev.some(e => e.e === 'last' && e.id === a));
  assert.equal(g.state().sc[a], RULES.knockPts + RULES.lastPts); assert.equal(g.state().sc[b], 0);
});

test('sliding off on your own gives nobody points', () => {
  const g = make(3, 9), [a] = g.bodies.keys(); toPlay(g);
  const A = g.bodies.get(a); A.x = 6.5; A.z = 0; A.vx = 4; A.vz = 0;
  let ev = []; for (let i = 0; i < 20 && !ev.some(e => e.e === 'plop'); i++) ev.push(...tick(g, { [a]: { mx: 1, mz: 0, b: 0 } }));
  const plop = ev.find(e => e.e === 'plop'); assert.equal(plop.id, a); assert.equal(plop.by, null);
  assert.deepEqual(Object.values(g.state().sc), [0, 0, 0]);
});

test('the snowdrifts creep in, so a round always ends even if nobody moves', () => {
  const g = make(3, 2); toPlay(g); const r0 = g.iceR; let ev = [];
  for (let i = 0; i < (RULES.shrinkAfter + RULES.shrinkTime + 1) / DT && g.phase === 'play'; i++) ev.push(...tick(g));
  assert.ok(g.iceR < r0); assert.ok(ev.some(e => e.e === 'roundEnd'), 'the round ended');
});

test('solo: the CPU sledders dump an idle player in the snow, and a bot that boosts at them beats that', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const idle = make(1, 11, diff), [me] = idle.bodies.keys(); const ev = [];
    while (!idle.over) ev.push(...tick(idle));
    assert.ok(ev.filter(e => e.e === 'plop' && e.id === me).length >= 2, `${diff}: idle player got dumped`);
    const g = make(1, 11, diff); let i = 0; const ev2 = [];
    while (!g.over) { ev2.push(...tick(g, pid => bot(g, pid, i))); i++; }
    const knocks = ev2.filter(e => e.e === 'plop' && e.by === me).length, s = g.result().scores[me];
    assert.ok(knocks >= 3, `${diff}: bot knocked ${knocks} CPUs in`);
    assert.ok(s > idle.result().scores[me], `${diff}: bot ${s} vs idle ${idle.result().scores[me]}`);
    assert.deepEqual(g.result().order, [[me]]);
    assert.ok(ev2.every(e => e.e !== 'plop' || e.by == null || e.by === me || e.by < 0));
  }
});

test('CPU knock-offs never give a player points; CPUs never appear in the result', () => {
  const g = make(2, 4); let i = 0; while (!g.over) { tick(g, pid => bot(g, pid, i)); i++; }
  const r = checkResult(g, 2); for (const k of Object.keys(r.scores)) assert.ok(+k >= 70);
});

test('same seed, same inputs: same match', () => {
  const run = () => { const g = make(4, 8); let i = 0; const ev = []; while (!g.over) { ev.push(...tick(g, pid => bot(g, pid, i))); i++; } return JSON.stringify([ev, g.result()]); };
  assert.equal(run(), run());
});

test('"Rival when alone" off: no CPU sledders at all, rounds still end as the ice shrinks, and the game plays out', () => {
  for (const n of [1, 2]) {
    const g = create({ seed: 4, rng: makeRng(4), players: Array.from({ length: n }, (_, i) => ({ pid: 70 + i, seat: i, name: 'P' })), difficulty: 'normal', rivals: false });
    assert.deepEqual(g.init().cpus, []); const ev = []; let i = 0;
    while (!g.over && i++ < (meta.seconds + 5) / DT) ev.push(...tick(g));
    assert.ok(g.over); assert.equal(g.state().cpu, undefined); checkResult(g, n);
    if (n === 1) { assert.ok(ev.filter(e => e.e === 'round').length >= 2, 'more than one round'); assert.ok(g.result().scores[70] > 0, 'staying on scores'); }
  }
});

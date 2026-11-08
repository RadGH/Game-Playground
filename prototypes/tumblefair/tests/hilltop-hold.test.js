import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, HILLS } from '../js/games/hilltop-hold/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z, yaw) => { b.x = x; b.z = z; b.vx = b.vz = 0; if (yaw != null) b.yaw = yaw; };
const toward = (b, x, z) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); return d < 0.3 ? { mx: 0, mz: 0, b: 0 } : { mx: dx / d, mz: dz / d, b: 0 }; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: nobody reaches the zone, the clock ends it, all tie on 0`, () => {
  const g = make(n, n); g.init();
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
});

test('alone in the zone scores 2 a second; sharing it scores nothing', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()];
  run(g, RULES.firstHop + 0.1); assert.ok(g.zone >= 0, 'a zone is lit');
  const [zx, zz] = HILLS[g.zone];
  place(g.bodies.get(a), zx, zz);
  run(g, 2, { [a]: { mx: 0, mz: 0, b: 0 } });
  const s1 = g.state().sc[a]; assert.ok(s1 >= 3 && s1 <= 4, `2 s alone = ~4 pts (${s1})`);
  assert.equal(g.state().o, a);
  place(g.bodies.get(b), zx + 0.95, zz);
  run(g, 1);
  assert.equal(g.state().o, -2, 'shared');
  assert.equal(g.state().sc[a], s1 + 0, 'no points while shared');
  assert.equal(g.state().sc[b], 0);
});

test('the zone warns, then hops to a different hill every ~10 s', () => {
  const g = make(3, 9); const seen = [];
  const ev = run(g, 35);
  for (const e of ev) if (e.e === 'hop') seen.push(e.hill);
  assert.ok(seen.length >= 3 && seen.length <= 5, `${seen.length} hops in 35 s`);
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  const warns = ev.filter(e => e.e === 'warn').map(e => e.hill);
  assert.deepEqual(warns.slice(1, seen.length), seen.slice(1), 'every hop after the first was warned, to the same hill');
});

test('A shoves the player in front: pushed away and stunned; then a cooldown', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  place(A, 0, 3, 0.4); place(B, 0, 4.2);           // b is about 23 degrees off a's facing: aim help turns a to them
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'shove' && e.pid === a && e.to === b));
  assert.ok(B.flags & F.STUN); assert.ok(B.vz > 4);
  run(g, 0.5); const ev2 = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(!ev2.some(e => e.e === 'shove' || e.e === 'whiff'), 'cooling down');
  run(g, 0.6); place(B, 5, -5);
  assert.ok(tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }).some(e => e.e === 'whiff'), 'nobody there: a whiff');
});

test('an idle player does not beat one who walks to the zone', () => {
  const g = make(2, 4), [idle, act] = [...g.bodies.keys()];
  run(g, meta.seconds + 1, () => ({ [act]: g.zone >= 0 ? toward(g.bodies.get(act), ...HILLS[g.zone]) : { mx: 0, mz: 0, b: 0 } }));
  assert.ok(g.over);
  const r = checkResult(g, 2);
  assert.deepEqual(r.order, [[act], [idle]]); assert.ok(r.scores[act] > 40, `${r.scores[act]} pts`);
});

test('ties share a place; the higher score is first', () => {
  const g = make(3, 5), [a, b, c] = [...g.bodies.keys()];
  run(g, RULES.firstHop + 0.1); const [zx, zz] = HILLS[g.zone];
  place(g.bodies.get(a), zx, zz); run(g, 2);
  place(g.bodies.get(a), 7, 0); place(g.bodies.get(b), zx, zz); run(g, 2);
  place(g.bodies.get(b), -7, 0); run(g, meta.seconds, {});
  const r = checkResult(g, 3);
  assert.equal(r.scores[a], r.scores[b]); assert.deepEqual(r.order, [[a, b], [c]]);
});

test('solo: the zone hops faster, to a hill away from you, and there are medal targets; difficulty matters', () => {
  const g = make(1, 7), [a] = [...g.bodies.keys()], init = g.init();
  assert.ok(init.solo); assert.equal(init.medals.length, 3);
  const ev = run(g, 30, () => ({ [a]: g.zone >= 0 ? toward(g.bodies.get(a), ...HILLS[g.zone]) : { mx: 0, mz: 0, b: 0 } }));
  assert.ok(ev.filter(e => e.e === 'hop').length >= 6, 'about every 5 s');
  assert.ok(g.state().sc[a] > 20);
  assert.ok(make(1, 1, 'hard').init().zoneR < make(1, 1, 'easy').init().zoneR);
});

test('state is small and rounded', () => {
  const g = make(4, 2); run(g, 5, i => Object.fromEntries([...g.bodies.keys()].map(p => [p, { mx: 1, mz: 0.3, b: i % 3 ? IN.A : 0 }])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 200, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
  for (const b of g.bodies.values()) assert.ok(Math.hypot(b.x, b.z) <= meta.arena.r);
});

// M2 bugs: seat 0 won 65% of even games — shoves landed inside input(), seat by seat, so in a shoving match seat 0's
// shove stunned seat 1 first and seat 1's never happened. Shoves land together in step() now, and the start spots are
// shuffled by the seed.
test('two players shoving each other on the same tick both get shoved', () => {
  for (const rev of [false, true]) {
    const g = make(2, 4), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
    A.x = -0.6; A.z = 0; A.yaw = Math.PI / 2; B.x = 0.6; B.z = 0; B.yaw = -Math.PI / 2;
    for (const pid of rev ? [b, a] : [a, b]) g.input(pid, { mx: 0, mz: 0, b: IN.A });
    g.step(DT);
    const sh = g.events.splice(0).filter(e => e.e === 'shove');
    assert.deepEqual(sh.map(e => e.to).sort(), [a, b].sort());
    assert.ok((A.flags & F.STUN) && (B.flags & F.STUN));
  }
});
test('start spots are shuffled by the seed: seat 0 is not always in the same place', () => {
  for (const n of [2, 4]) {
    const spots = new Set();
    for (let seed = 1; seed <= 24; seed++) { const b = make(n, seed).bodies.get(20); spots.add(`${b.x.toFixed(2)},${b.z.toFixed(2)}`); }
    assert.equal(spots.size, n);
  }
});

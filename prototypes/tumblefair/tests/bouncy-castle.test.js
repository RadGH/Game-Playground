import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/bouncy-castle/sim.js';

const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 40 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
const toGo = g => { const ev = []; for (let i = 0; i < (RULES.countdown + 0.2) / DT; i++) ev.push(...tick(g)); return ev; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  return r;
}

test('a landing next to someone flings them; flung off the edge = +3 to the bouncer, -1 to the faller', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = 4.5; A.z = 0; B.x = 5.6; B.z = 0;
  g.who(b).pts = 2;
  const ev = [...tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } })];
  assert.ok(ev.some(e => e.e === 'jump'));
  for (let i = 0; i < 60 && !ev.some(e => e.e === 'off'); i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'land'));
  assert.ok(ev.some(e => e.e === 'flung' && e.id === b));
  const off = ev.find(e => e.e === 'off'); assert.ok(off, 'B fell off'); assert.equal(off.by, a);
  assert.equal(g.who(a).pts, RULES.pts.off); assert.equal(g.who(b).pts, 1);
  assert.ok(B.flags & F.OUT); assert.equal(B.y, RULES.ground);
  for (let i = 0; i < (RULES.outFor + 0.2) / DT; i++) tick(g);
  assert.ok(!(B.flags & F.OUT), 'back on'); assert.equal(B.y, 0);
});

test('being in the air when someone lands keeps you safe', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = 0; A.z = 0; B.x = 1.2; B.z = 0;
  tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  const ev = [];
  for (let i = 0; i < 40; i++) {
    const t = i === Math.round((RULES.jump - 0.3) / DT) ? IN.A : 0;
    ev.push(...tick(g, { [b]: { mx: 0, mz: 0, b: t } }));
  }
  assert.ok(ev.some(e => e.e === 'land' && e.id === a));
  assert.ok(!ev.some(e => e.e === 'flung' && e.id === b), 'B hopped over the wave');
});

test('falling off on your own: -1, never below 0, no credit', () => {
  const g = make(1); toGo(g);
  const [a] = g.bodies.keys(), ev = [];
  for (let i = 0; i < 80; i++) ev.push(...tick(g, { [a]: { mx: 1, mz: 0, b: 0 } }));
  const off = ev.find(e => e.e === 'off' && e.id === a); assert.ok(off); assert.equal(off.by, null);
  assert.equal(g.who(a).pts, 0);
});

test('a belly bump shoves the one in front', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = 0; A.z = 0; A.yaw = Math.PI / 2; B.x = 1.1; B.z = 0;
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  assert.ok(ev.some(e => e.e === 'bump' && e.hit === b)); assert.ok(B.vx > 3);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) bouncing about: ends by the clock, sane result, stays near the castle`, () => {
  const g = make(n, 10 + n), rng = makeRng(n); toGo(g); let i = 0, ev = [];
  const want = new Map();
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => {
      const me = g.bodies.get(pid); if (!want.has(pid) || rng() < 0.03) want.set(pid, [rng.range(-6, 6), rng.range(-4.5, 4.5)]);
      const [x, z] = want.get(pid), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1;
      return { mx: dx / d, mz: dz / d, b: rng() < 0.05 ? IN.A : rng() < 0.05 ? IN.B : 0 };
    }));
    for (const b of g.bodies.values()) { assert.ok(Math.abs(b.x) < meta.arena.hw + 3 && Math.abs(b.z) < meta.arena.hd + 3); assert.ok(Number.isFinite(b.y)); }
  }
  assert.ok(g.over); assert.ok(i <= (meta.seconds + 1) / DT);
  assert.ok(ev.some(e => e.e === 'land')); assert.ok(ev.some(e => e.e === 'mega'));
  if (n <= 2) assert.ok(g.state().tg?.length === (n === 1 ? 3 : 1));
  checkResult(g, n);
});

test('nothing moves in the countdown', () => {
  const g = make(2), [a] = g.bodies.keys(), A = g.bodies.get(a), x = A.x;
  tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } }); assert.equal(A.x, x); assert.equal(A.y, 0);
});

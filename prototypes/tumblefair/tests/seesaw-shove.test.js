import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, plankY } from '../js/games/seesaw-shove/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
const toGo = g => { const ev = []; for (let i = 0; i < (RULES.countdown + 0.2) / DT; i++) ev.push(...tick(g)); return ev; };

test('standing on the right tips the right end down, and you slide that way', () => {
  const g = make(1); toGo(g);
  const [a] = g.bodies.keys(), A = g.bodies.get(a); A.x = 3;
  for (let i = 0; i < 30; i++) tick(g);
  assert.ok(g.tilt > 0.1, `tilt ${g.tilt}`); assert.ok(A.x > 3.3, 'slid downhill');
  assert.ok(Math.abs(A.y - plankY(A.x, g.tilt)) < 0.01 && A.y < 0, 'stands on the slope');
});

test('sliding off the end = a splash, then back in the middle after a moment', () => {
  const g = make(1); toGo(g);
  const [a] = g.bodies.keys(), A = g.bodies.get(a); A.x = 5;
  const ev = []; for (let i = 0; i < 80 && !ev.some(e => e.e === 'splash'); i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'splash' && e.pid === a && e.by === null)); assert.ok(A.flags & F.OUT); assert.ok(A.y < -1);
  for (let i = 0; i < (RULES.outFor + 0.2) / DT; i++) tick(g);
  assert.ok(!(A.flags & F.OUT)); assert.ok(Math.abs(A.x) < 2.5);
});

test('a shove into the pond pays +3 to the shover', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = 0; A.z = 0.3; A.yaw = 0; B.x = 0; B.z = 1.1; g.who(a).pts = 0;
  const ev = [...tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } })];
  assert.ok(ev.some(e => e.e === 'shove' && e.hit === b));
  for (let i = 0; i < 20 && !ev.some(e => e.e === 'splash'); i++) ev.push(...tick(g));
  const sp = ev.find(e => e.e === 'splash'); assert.ok(sp); assert.equal(sp.pid, b); assert.equal(sp.by, a);
  assert.ok(g.who(a).pts >= RULES.pts.off);
});

test('dry points tick up while you stay on', () => {
  const g = make(2); toGo(g);
  for (let i = 0; i < 4.1 / DT; i++) tick(g);
  for (const pid of g.bodies.keys()) assert.equal(g.who(pid).pts, 2);
});

test('a plank swinging up fast catapults the one on the rising end toward the middle', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  let ev = [];
  for (let i = 0; i < 30; i++) { A.x = -6; A.z = -0.5; B.x = -6; B.z = 0.5; ev.push(...tick(g)); }   // both weigh the left end down
  assert.ok(g.tilt < -0.2);
  B.x = 6.4; ev = [];                                                                          // B dashes to the far end: the left end flies up under A
  for (let i = 0; i < 20; i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'launch' && e.pid === a), 'A got catapulted');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) scrambling about: ends by the clock, sane result`, () => {
  const g = make(n, 5 + n), rng = makeRng(n * 3); toGo(g); let i = 0; const ev = [];
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => { const me = g.bodies.get(pid); return { mx: -Math.sign(g.tilt) * 0.8 + (rng() - 0.5) * 0.4 - me.x * 0.05, mz: -me.z * 0.5, b: rng() < 0.04 ? IN.A : rng() < 0.03 ? IN.B : 0 }; }));
    for (const b of g.bodies.values()) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Math.abs(b.x) < 12 && Math.abs(b.z) < 6);
  }
  assert.ok(g.over); assert.ok(i <= (meta.seconds + 1) / DT);
  assert.ok(ev.some(e => e.e === 'barrel')); assert.ok(ev.some(e => e.e === 'gull'));
  const r = g.result(); assert.equal(r.order.flat().length, n); assert.deepEqual(r.order.flat().sort(), [...g.bodies.keys()].sort());
  assert.ok(Object.values(r.scores).every(v => v >= 0 && Number.isInteger(v)));
});

test('a rolling barrel bonks you; a hop lets it pass', () => {
  for (const hop of [false, true]) {
    const g = make(1, 9); toGo(g);
    const [a] = g.bodies.keys(), A = g.bodies.get(a); A.x = 0; A.z = 0;
    g.barrels.push({ id: 99, x: -2.5, z: 0, vx: 6, rot: 0 });
    const ev = [];
    for (let i = 0; i < 14; i++) { ev.push(...tick(g, { [a]: { mx: 0, mz: 0, b: hop && i === 4 ? IN.B : 0 } })); A.x = Math.max(A.x, -0.2); }
    assert.equal(ev.some(e => e.e === 'bonk'), !hop, hop ? 'hopped over' : 'bonked');
  }
});

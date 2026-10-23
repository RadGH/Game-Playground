import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/firefly-catch/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z, yaw) => { b.x = x; b.z = z; b.vx = b.vz = 0; if (yaw != null) b.yaw = yaw; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
/** Walk to the nearest firefly and swing when it is close; shake a full bush when passing one. */
function hunter(g, pid, i) {
  const b = g.bodies.get(pid); let best = null, bd = 99;
  for (const f of g.flies) { const d = Math.hypot(f.x - b.x, f.z - b.z); if (d < bd) { bd = d; best = f; } }
  const st = g.state(), nearBush = g.posts.findIndex((p, k) => st.bu[k] && Math.hypot(p.x - b.x, p.z - b.z) < p.r + 1.2);
  if (!best) return { mx: 0, mz: 0, b: nearBush >= 0 && i % 2 ? IN.B : 0 };
  const dx = best.x - b.x, dz = best.z - b.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d, b: (bd < 1.7 && i % 2 === 0 ? IN.A : 0) | (nearBush >= 0 && i % 2 ? IN.B : 0) };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: nothing caught, the clock ends it, all tie on 0`, () => {
  const g = make(n, n); const init = g.init();
  assert.ok(init.arena.posts.length >= 4, 'bushes');
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.ok(g.flies.length > 0 && g.flies.length <= RULES.field(n));
});

test('the net catches fireflies in front (aim help turns you), not behind; gold is worth 3', () => {
  const g = make(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  run(g, 2);
  g.flies.length = 0;                                 // a clean meadow for the test
  place(A, 0, 0, 0);
  g.flies.push({ id: 900, x: 0.5, z: 1.4, h: 0, gold: false, vx: 0, vz: 0, ph: 0 }, { id: 901, x: 0, z: -1.2, h: 0, gold: false, vx: 0, vz: 0, ph: 0 }, { id: 902, x: 0.2, z: 1.7, h: 0, gold: true, vx: 0, vz: 0, ph: 0 });
  const ev = g.input(a, { mx: 0, mz: 0, b: IN.A }) ?? g.events.splice(0);
  const c = ev.find(e => e.e === 'catch');
  assert.ok(c, 'caught'); assert.deepEqual(c.ids.sort(), [900, 902]); assert.equal(c.add, 1 + RULES.gold);
  assert.ok(g.flies.some(f => f.id === 901), 'the one behind is still free');
  assert.equal(g.state().sc[a], 4);
});

test('shaking a full bush releases fireflies; an empty bush does nothing until it refills', () => {
  const g = make(2, 7), [a] = [...g.bodies.keys()], A = g.bodies.get(a), p = g.posts[0];
  place(A, p.x + p.r + 0.6, p.z);
  const before = g.flies.length;
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  assert.ok(ev.some(e => e.e === 'shake' && e.bush === 0));
  assert.ok(g.flies.length >= before + RULES.burst);
  assert.equal(g.state().bu[0], 0, 'empty now');
  run(g, RULES.shakeCool + 0.05);
  const ev2 = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  assert.ok(ev2.some(e => e.e === 'empty'));
  run(g, RULES.bushRefill.normal); assert.equal(g.state().bu[0], 1, 'full again');
});

test('fireflies dart away from someone close; harder = jumpier', () => {
  const g = make(1, 9, 'hard'), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  run(g, 1); g.flies.length = 0; place(A, 0, 0);
  g.flies.push({ id: 950, x: 1, z: 0, h: Math.PI, gold: false, vx: 0, vz: 0, ph: 0 });
  run(g, 0.6);
  const f = g.flies.find(x => x.id === 950); assert.ok(f.x > 1.4, `moved away (${f.x})`);
  assert.ok(RULES.flee.hard > RULES.flee.easy);
});

test('an idle player loses to a hunter; ties share a place', () => {
  const g = make(3, 4), [idle, act, idle2] = [...g.bodies.keys()];
  run(g, meta.seconds + 1, i => ({ [act]: hunter(g, act, i) }));
  const r = checkResult(g, 3);
  assert.deepEqual(r.order, [[act], [idle, idle2]]); assert.ok(r.scores[act] >= 8, `${r.scores[act]} pts`);
});

test('solo: medal scores, and a hunter can win a medal', () => {
  const g = make(1, 11), [a] = [...g.bodies.keys()], init = g.init();
  assert.equal(init.medals.length, 3);
  run(g, meta.seconds + 1, i => ({ [a]: hunter(g, a, i) }));
  const r = checkResult(g, 1); assert.ok(r.scores[a] >= init.medals[0], `${r.scores[a]} vs bronze ${init.medals[0]}`);
});

test('state is small and rounded', () => {
  const g = make(4, 2); run(g, 6, i => Object.fromEntries([...g.bodies.keys()].map(p => [p, hunter(g, p, i)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 700, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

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
/** Walk to the nearest firefly and tap NET when it is close (one button: a swing by a full bush shakes it too). */
function hunter(g, pid, i) {
  const b = g.bodies.get(pid); let best = null, bd = 99;
  for (const f of g.flies) { const d = Math.hypot(f.x - b.x, f.z - b.z); if (d < bd) { bd = d; best = f; } }
  if (!best) return { mx: 0, mz: 0, b: 0 };
  const dx = best.x - b.x, dz = best.z - b.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d, b: bd < 2.0 && i % 2 === 0 ? IN.A : 0 };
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
  g.flies.push({ id: 900, x: 0.5, z: 1.4, h: 0, gold: false, vx: 0, vz: 0, ph: 0 }, { id: 901, x: 0, z: -2.0, h: 0, gold: false, vx: 0, vz: 0, ph: 0 }, { id: 902, x: 0.2, z: 1.7, h: 0, gold: true, vx: 0, vz: 0, ph: 0 });
  const ev = g.input(a, { mx: 0, mz: 0, b: IN.A }) ?? g.events.splice(0);
  const c = ev.find(e => e.e === 'catch');
  assert.ok(c, 'caught'); assert.deepEqual(c.ids.sort(), [900, 902]); assert.equal(c.add, 1 + RULES.gold);
  assert.ok(g.flies.some(f => f.id === 901), 'the one behind is still free');
  assert.equal(g.state().sc[a], 4);
});

test('M4: one button — a swing beside a full bush shakes it (fireflies burst out); an empty one does not until it refills', () => {
  assert.equal(meta.controls.b, undefined, 'no second button');
  const g = make(2, 7), [a] = [...g.bodies.keys()], A = g.bodies.get(a), p = g.posts[0];
  place(A, p.x + p.r + 0.6, p.z);
  const before = g.flies.length;
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'shake' && e.bush === 0));
  assert.ok(g.flies.length >= before + RULES.burst - 1);
  assert.equal(g.state().bu[0], 0, 'empty now');
  run(g, RULES.netCool + 0.05);
  const ev2 = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(!ev2.some(e => e.e === 'shake'));
  run(g, RULES.bushRefill.normal); assert.equal(g.state().bu[0], 1, 'full again');
});

test('M4 bug: a firefly that starts to flee is still inside the net\'s reach, and the aim help turns you all the way round', () => {
  assert.ok(RULES.fleeR < RULES.reach, `flee from ${RULES.fleeR} m < net ${RULES.reach} m`);
  const g = make(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  run(g, 1); g.flies.length = 0; place(A, 0, 0, 0);
  g.flies.push({ id: 960, x: 0, z: -1.9, h: 0, gold: false, vx: 0, vz: 0, ph: 0 });    // right behind you, about to run
  const c = (g.input(a, { mx: 0, mz: 0, b: IN.A }), g.events.splice(0)).find(e => e.e === 'catch');
  assert.ok(c && c.ids.includes(960), 'turned round and caught it');
});

test('M4 bug: fireflies never sit inside a bush where no net can reach', () => {
  const g = make(2, 3); run(g, 30);
  for (const f of g.flies) for (const p of g.posts) assert.ok(Math.hypot(f.x - p.x, f.z - p.z) >= p.r, `fly ${f.id} is inside a bush`);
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

test('M4: alone you race Wren (a computer player) who catches fireflies too; a hunting bot usually beats her, an idle player never does', () => {
  let beat = 0, wren = 0;
  for (const seed of [11, 12, 13, 14]) {
    const g = make(1, seed), [a] = [...g.bodies.keys()];
    assert.equal(g.init().cpu, 'Wren'); assert.ok(g.state().cpu, 'drawn');
    run(g, meta.seconds + 1, i => ({ [a]: hunter(g, a, i) }));
    const r = checkResult(g, 1); wren += g.cpu.pts; if (r.scores[a] > g.cpu.pts) beat++;
    assert.ok(r.scores[a] >= 10, `the bot caught ${r.scores[a]}`);
  }
  assert.ok(wren > 0, 'Wren catches some'); assert.ok(beat >= 3, `beat Wren ${beat}/4`);
  const idle = make(1, 11); run(idle, meta.seconds + 1); assert.ok(idle.cpu.pts > 0);
});

test('state is small and rounded', () => {
  const g = make(4, 2); run(g, 6, i => Object.fromEntries([...g.bodies.keys()].map(p => [p, hunter(g, p, i)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 700, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, driver, makeCourse, RULES, LENGTH } from '../js/games/downhill-derby/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 40 + i, seat: i, name: 'P' + i })), difficulty });
const good = (g, pid) => driver(g.course, g.bodies.get(pid), { pace: 1 });
/** Sloppy: weaves about and keeps A held the whole way (so it wobbles and tips in the turns). */
const sloppy = (g, pid) => { const s = driver(g.course, g.bodies.get(pid), { pace: 1, sloppy: 1.3, t: g._el * 2.2 + pid }); return { ...s, b: IN.A }; };
function play(g, inputs) {
  const ev = []; let i = 0;
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    for (const pid of g.bodies.keys()) g.input(pid, inputs(pid));
    g.step(DT); ev.push(...g.events.splice(0));
    for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw + 1e-6 && Math.abs(b.z) <= meta.arena.hd + 1e-6, 'on the hill');
  }
  return { ev, i };
}

test('the course: bales leave a way through every row, ramps have a puddle behind them, all on the hill', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let s = 1; s < 25; s++) {
    const c = makeCourse(makeRng(s), RULES.levels[d].gap);
    assert.ok(c.rows.length >= 10, `${c.rows.length} rows`);
    for (const r of c.rows) {
      assert.ok(Math.abs(r.x) < meta.arena.hw - 0.8, 'the safe line is on the hill');
      const row = c.blocks.filter(b => b.z === r.z);
      assert.ok(row.every(b => Math.abs(b.x - r.x) > 1.4 + b.hw - 1e-6), `a gap at ${r.x}`);
    }
    for (const rp of c.ramps) assert.ok(c.puddles.some(p => p.x === rp.x && p.z < rp.z), 'a puddle to jump');
    assert.ok(c.blocks.every(b => b.z < RULES.startZ - 10 && b.z > RULES.finishZ + 5));
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} cart(s): a whole race with bots, ends by itself inside the clock, finish order first`, () => {
  const g = mk(n, 20 + n), { ev, i } = play(g, pid => (pid === 40 ? good(g, pid) : sloppy(g, pid)));
  assert.ok(g.over && i * DT <= meta.seconds, `took ${(i * DT).toFixed(1)}s`);
  const r = g.result(), all = r.order.flat();
  assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, 'metres');
  for (let k = 1; k < r.order.length; k++) assert.ok(r.scores[r.order[k - 1][0]] >= r.scores[r.order[k][0]], 'scores never go up down the order');
  assert.ok(ev.some(e => e.e === 'finish' && e.id === 40), 'the good bot got down');
  assert.equal(r.scores[40], LENGTH);
  if (n > 1) assert.equal(r.order[0][0], 40, `good bot first: ${JSON.stringify(r)}`);
  if (n === 1) assert.equal(typeof r.beat, 'number');
  assert.ok(JSON.stringify(g.state()).length < 400, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a careful racer beats one who tucks through every turn`, () => {
  let wins = 0, tips = 0;
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d), { ev } = play(g, pid => (pid === 40 ? good(g, pid) : sloppy(g, pid)));
    tips += ev.filter(e => e.e === 'tip' && e.id === 41).length;
    if (g.result().order[0][0] === 40 && g.result().order.length === 2) wins++;
  }
  assert.ok(wins >= 2, `won ${wins}/3`); assert.ok(tips >= 1, `the tucker tipped ${tips} times`);
});

test('countdown holds everyone; tucking is faster on a straight; a hard tucked turn tips you over', () => {
  const g = mk(1, 4), [a] = g.bodies.keys(), A = g.bodies.get(a), z0 = A.z;
  for (let i = 0; i < 2 / DT; i++) { g.input(a, { mx: 0, mz: -1, b: 0 }); g.step(DT); }
  assert.equal(A.z, z0);
  while (A.flags & F.FROZEN) { g.input(a, null); g.step(DT); }
  const run = b => { const g2 = mk(1, 4); while (g2.bodies.get(40).flags & F.FROZEN) { g2.input(40, null); g2.step(DT); } const B = g2.bodies.get(40); B.x = 0; g2.course.blocks.length = 0; for (let i = 0; i < 2 / DT; i++) { g2.input(40, { mx: 0, mz: -1, b }); g2.step(DT); } return Math.hypot(B.vx, B.vz); };
  assert.ok(run(IN.A) > run(0) * 1.25, `tucked ${run(IN.A)} vs ${run(0)}`);
  const g3 = mk(1, 4); while (g3.bodies.get(40).flags & F.FROZEN) { g3.input(40, null); g3.step(DT); }
  let tipped = false;
  for (let i = 0; i < 4 / DT && !tipped; i++) { const s = i % 30 < 15 ? 1 : -1; g3.input(40, { mx: s, mz: -0.2, b: IN.A }); g3.step(DT); tipped = g3.events.splice(0).some(e => e.e === 'tip'); }
  assert.ok(tipped, 'zig-zagging while tucked tips the cart');
  assert.ok(g3.bodies.get(40).flags & F.STUN);
});

test('a ramp at speed launches you over the puddle and you land with a burst; a bale stops you dead', () => {
  const g = mk(1, 9); while (g.bodies.get(40).flags & F.FROZEN) { g.input(40, null); g.step(DT); }
  const B = g.bodies.get(40), rp = g.course.ramps[0]; assert.ok(rp, 'a ramp on this course');
  g.course.blocks.length = 0;
  Object.assign(B, { x: rp.x, z: rp.z + 4, yaw: Math.PI, vx: 0, vz: -9 });
  let ev = [], maxY = 0; for (let i = 0; i < 40; i++) { g.input(40, { mx: 0, mz: -1, b: 0 }); g.step(DT); ev = ev.concat(g.events.splice(0)); maxY = Math.max(maxY, B.y); }
  assert.ok(ev.some(e => e.e === 'jump') && ev.some(e => e.e === 'land'), 'jumped and landed'); assert.ok(maxY > 0.8);
  assert.ok(!ev.some(e => e.e === 'splash' && e.id === 40 && e.z > rp.z - 6), 'cleared the puddle behind the ramp');
  const g2 = mk(1, 9); while (g2.bodies.get(40).flags & F.FROZEN) { g2.input(40, null); g2.step(DT); }
  const bl = g2.init().arena.blocks[0], C = g2.bodies.get(40);
  Object.assign(C, { x: bl.x, z: bl.z + 2, yaw: Math.PI, vx: 0, vz: -9 });
  let ev2 = []; for (let i = 0; i < 12; i++) { g2.input(40, { mx: 0, mz: -1, b: 0 }); g2.step(DT); ev2 = ev2.concat(g2.events.splice(0)); }
  assert.ok(ev2.some(e => e.e === 'bale'), 'crashed'); assert.ok(C.z > bl.z, 'did not drive through the bale');
});

test('solo: two CPU carts race too (faster on hard); same seed same race', () => {
  const finishes = d => { const g = mk(1, 6, d); play(g, () => ({ mx: 0, mz: 0, b: 0 })); return g.state().cpu.map(r => r[6]).filter(Boolean).length; };
  assert.ok(finishes('normal') >= 1, 'a CPU reached the bottom');
  const g = mk(1, 6, 'easy'); play(g, pid => good(g, pid)); assert.equal(g.result().beat, 2, 'a good driver beats both easy CPUs');
  const run = () => { const g2 = mk(3, 8); return JSON.stringify(play(g2, pid => sloppy(g2, pid)).ev); };
  assert.equal(run(), run());
});

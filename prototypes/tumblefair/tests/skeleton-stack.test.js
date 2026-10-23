import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, PIECES } from '../js/games/skeleton-stack/sim.js';
import { eligible } from '../js/games/index.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z, yaw) => { b.x = x; b.z = z; b.vx = b.vz = 0; if (yaw != null) b.yaw = yaw; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
const go = (b, x, z) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d }; };
/** A builder: fetch the nearest bone of the kind you need, carry it home, repeat. Presses A only when it should. */
function builder(g, pid, i) {
  const b = g.bodies.get(pid), s = g.player(pid), [px, pz] = g.plots[s.plot];
  if (s.carry >= 0) return { ...go(b, px, pz), b: 0 };
  let best = null, bd = 99;
  for (const bn of g.bones) if (bn.kind === s.stage) { const d = Math.hypot(bn.x - b.x, bn.z - b.z); if (d < bd) { bd = d; best = bn; } }
  if (!best) return { mx: 0, mz: 0, b: 0 };
  return { ...go(b, best.x, best.z), b: bd < 0.9 && i % 2 === 0 ? IN.A : 0 };
}

test('a Halloween-only game: offered only in the season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes('skeleton-stack')); assert.ok(!eligible(3, [], null).includes('skeleton-stack'));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: the clock ends it, all tie on 0; enough bones of every kind`, () => {
  const g = make(n, n); const init = g.init();
  assert.equal(init.plots.length, n);
  for (let k = 0; k < PIECES.length; k++) assert.ok(g.bones.filter(b => b.kind === k).length >= n + 1, 'at least one spare of every kind (normal)');
  for (const b of g.bones) for (const [px, pz] of init.plots) assert.ok(Math.hypot(b.x - px, b.z - pz) >= RULES.plotClear - 0.01 || Math.hypot(b.x, b.z) < 3);
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
});

test('A grabs (carrying slows you), A again drops; only the NEXT piece clicks into your plot', () => {
  const g = make(2, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a), s = g.player(a), [px, pz] = g.plots[s.plot];
  const legs = g.bones.find(b => b.kind === 1); place(A, legs.x, legs.z);
  let ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'grab' && e.kind === 1 && e.right === 0)); assert.ok(A.flags & F.CARRY); assert.equal(g.state().ca[a], 1);
  place(A, px, pz); ev = tick(g);
  assert.ok(ev.some(e => e.e === 'wrong' && e.need === 0 && e.has === 1), 'legs before feet: no');
  assert.equal(g.state().sc[a], 0);
  ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'drop' && e.kind === 1));
  assert.equal(A.flags & F.CARRY, 0);
  const feet = g.bones.find(b => b.kind === 0); place(A, feet.x, feet.z); tick(g); tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  place(A, px, pz); ev = tick(g);
  assert.ok(ev.some(e => e.e === 'place' && e.kind === 0 && e.stage === 1)); assert.equal(g.state().sc[a], 1);
  const count = g.bones.filter(b => b.kind === 0).length;
  run(g, RULES.respawn + 0.1); assert.equal(g.bones.filter(b => b.kind === 0).length, count + 1, 'a new foot bone rose');
});

test('all five in order finish a skeleton: +5 pieces +3 bonus, and a new one starts', () => {
  const g = make(1, 6), [a] = [...g.bodies.keys()];
  let done = null;
  for (let i = 0; i < 60 / DT && !done; i++) done = tick(g, { [a]: builder(g, a, i) }).find(e => e.e === 'done');
  assert.ok(done, 'built'); assert.equal(g.state().sc[a], PIECES.length + RULES.bonus); assert.deepEqual(g.state().st[a], [0, 1]);
});

test('B bonks the player in front: they drop their bone and are stunned', () => {
  const g = make(2, 7), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  const bone = g.bones[0]; place(B, bone.x, bone.z); tick(g, { [b]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(g.state().ca[b] >= 0);
  place(A, B.x - 1.0, B.z + 0.3, Math.PI / 2);
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  const bonk = ev.find(e => e.e === 'bonk'); assert.ok(bonk && bonk.to === b && bonk.had === bone.kind);
  assert.ok(ev.some(e => e.e === 'drop' && e.pid === b && e.why === 'bonk'));
  assert.equal(g.state().ca[b], -1); assert.ok(B.flags & F.STUN);
  assert.ok(!tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } }).some(e => e.e === 'bonk'), 'cooldown (and the button was held)');
});

test('an idle player loses to a builder; two builders both score', () => {
  const g = make(3, 4), [idle, act, act2] = [...g.bodies.keys()];
  run(g, meta.seconds + 1, i => ({ [act]: builder(g, act, i), [act2]: builder(g, act2, i + 1) }));
  const r = checkResult(g, 3);
  assert.ok(r.scores[act] >= 8 && r.scores[act2] >= 8, JSON.stringify(r.scores));
  assert.deepEqual(r.order[r.order.length - 1], [idle]);
});

test('solo: medals, and a builder wins one on every difficulty', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(1, 9, d), [a] = [...g.bodies.keys()], init = g.init();
    assert.equal(init.medals.length, 3); assert.equal(init.plots.length, 1);
    run(g, meta.seconds + 1, i => ({ [a]: builder(g, a, i) }));
    const r = checkResult(g, 1); assert.ok(r.scores[a] >= init.medals[0], `${d}: ${r.scores[a]}`);
  }
});

test('state is small', () => {
  const g = make(4, 2); run(g, 8, i => Object.fromEntries([...g.bodies.keys()].map(p => [p, builder(g, p, i)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 900, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

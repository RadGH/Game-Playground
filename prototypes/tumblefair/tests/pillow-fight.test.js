import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT, stepBody } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, FLOOR_Y } from '../js/games/pillow-fight/sim.js';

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
/** Walk up to `who` (a body) and swing whenever close, pushing them toward the nearest edge. */
function bully(g, me, x, z, i) {
  const b = g.bodies.get(me), ex = x >= 0 ? 1 : -1, clamp = (v, m) => Math.max(-m, Math.min(m, v));
  const sx = clamp(x - ex * 1.1, 4.8), sz = clamp(z, 3), dx = sx - b.x, dz = sz - b.z, d = Math.hypot(dx, dz);
  if (Math.abs(b.x) > 5.2 || Math.abs(b.z) > 3.5) return { mx: -Math.sign(b.x) * 0.8, mz: -Math.sign(b.z) * 0.5, b: 0 };   // never chase anyone off the bed
  const close = Math.hypot(x - b.x, z - b.z) < 1.6 && Math.abs(x) < 6.5 && Math.abs(z) < 4.6;
  return close ? { mx: ex * 0.3, mz: 0, b: i % 4 === 0 ? IN.A : 0 } : { mx: dx / (d || 1), mz: dz / (d || 1), b: 0 };
}

for (const n of [2, 3, 4]) test(`${n} players standing still: nobody falls, the clock ends it, all tie on 0`, () => {
  const g = make(n, n); g.init();
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
});

test('a bop pushes, stuns and raises wobble; more wobble = a bigger push', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  place(A, 0, 0, Math.PI / 2); place(B, 1.2, 0.4);         // a little off to the side: aim help turns a to face b
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  const bop = ev.find(e => e.e === 'bop'); assert.ok(bop && bop.to === b);
  assert.equal(bop.wob, RULES.wobble.normal); assert.ok(B.flags & F.STUN);
  const v1 = Math.hypot(B.vx, B.vz);
  for (let k = 0; k < 5; k++) { place(B, 1.2, 0); run(g, RULES.swingCool + 0.05, () => { place(B, 1.2, 0); return {}; }); place(A, 0, 0, Math.PI / 2); tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }); }
  assert.ok(g.state().wb[b] >= RULES.wobble.normal * 5);
  assert.ok(Math.hypot(B.vx, B.vz) > v1 * 1.25, 'flies further with more wobble');
});

test('knocking someone off: +1 to the bopper, the faller loses nothing; they come back on the bed at 0 wobble', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  place(A, 4.6, 0, Math.PI / 2); place(B, 5.8, 0);
  assert.ok(tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }).some(e => e.e === 'bop'));
  const ev = run(g, 1.0);
  assert.ok(ev.some(e => e.e === 'fall' && e.pid === b && e.by === a));
  assert.equal(g.state().sc[a], 1); assert.equal(g.state().sc[b], 0);
  assert.ok(B.y < 0, 'on the rug');
  for (let i = 0; i < 60 && !tick(g).some(e => e.e === 'back'); i++);
  assert.equal(B.y, 0); assert.ok(Math.abs(B.x) < 4); assert.equal(g.state().wb[b], 0); assert.ok(B.flags & F.GHOST);
});

test('nobody to blame: you teeter on the edge instead of falling; a hop slides you without steering', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a);
  place(A, 7, 0); const ev = tick(g);
  assert.ok(!ev.some(e => e.e === 'fall'), 'walking off on your own is not a fall');
  assert.equal(A.x, RULES.edgeX); assert.equal(A.y, 0);
  // walk off the edge for two seconds, and hop off it: still on the bed
  const ev1 = run(g, 2, i => ({ [a]: { mx: 1, mz: 0.3, b: i === 5 ? IN.B : 0 } }));
  assert.ok(!ev1.some(e => e.e === 'fall')); assert.ok(Math.abs(A.x) <= RULES.edgeX && A.y === 0);
  assert.equal(g.state().sc[b], 0);
  const B = g.bodies.get(b); place(B, -2, 0, Math.PI / 2);
  const ev2 = tick(g, { [b]: { mx: 1, mz: 0, b: IN.B } });
  assert.ok(ev2.some(e => e.e === 'hop')); assert.ok(B.flags & F.STUN); assert.ok(B.vx > 8);
});

test('an idle player loses to one who keeps bopping them', () => {
  const g = make(2, 4), [idle, act] = [...g.bodies.keys()];
  run(g, meta.seconds + 1, i => { const t = g.bodies.get(idle); return { [act]: bully(g, act, t.x, t.z, i) }; });
  const r = checkResult(g, 2);
  assert.deepEqual(r.order, [[act], [idle]]); assert.ok(r.scores[act] >= 3, `${r.scores[act]} knock-offs`);
});

test('solo: sleepwalkers climb on, bump you, and score when bopped off; harder = faster', () => {
  const g = make(1, 6), [a] = [...g.bodies.keys()];
  const ev = run(g, 8);
  assert.ok(ev.filter(e => e.e === 'climb').length >= 2);
  assert.ok(ev.some(e => e.e === 'bump' && e.to === a), 'a sleepwalker reached you');
  let drops = 0;
  for (let i = 0; i < 1200 && !g.over && drops < 2; i++) {
    const sl = g.sleepers.find(s => !s.falling);
    drops += tick(g, sl ? { [a]: bully(g, a, sl.x, sl.z, i) } : {}).filter(e => e.e === 'drop').length;
  }
  assert.ok(drops >= 2, `${drops} sleepwalkers bopped off`);
  assert.ok(g.state().sc[a] >= 1);
  run(g, meta.seconds); checkResult(g, 1);
  assert.ok(RULES.sleep.speed.hard > RULES.sleep.speed.easy);
  assert.ok(g.sleepers.every(s => !s.falling || s.y > FLOOR_Y));
});

test('state is small and rounded', () => {
  const g = make(1, 2); run(g, 10, i => ({ [g.bodies.keys().next().value]: { mx: Math.sin(i / 9), mz: Math.cos(i / 7), b: i % 5 ? 0 : IN.A } }));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 400, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

test('M4 bug: your phone predicts your walking with the same wall the server uses, so the edge never rubber-bands', () => {
  const g = make(2, 6), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  const phone = { ...A };                                    // what the phone runs: stepBody with meta.move / meta.arena only
  for (let i = 0; i < 60; i++) { const inp = { mx: 1, mz: 0.4, b: 0 }; tick(g, { [a]: inp }); stepBody(phone, inp, meta.move, meta.arena); }
  assert.ok(Math.abs(A.x - phone.x) < 0.05 && Math.abs(A.z - phone.z) < 0.05, `server ${A.x},${A.z} vs phone ${phone.x},${phone.z}`);
  assert.ok(phone.x <= RULES.edgeX + 1e-9, 'the phone stops at the edge too');
});

test('M4: a bop at the edge still sends you over the side (and freezes the falling body for the phone)', () => {
  const g = make(2, 6), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  run(g, 0.5); place(A, RULES.edgeX - 0.6, 0, -Math.PI / 2); place(B, RULES.edgeX - 1.6, 0, Math.PI / 2);
  const ev = run(g, 1.5, i => ({ [b]: { mx: 0, mz: 0, b: i === 0 ? IN.A : 0 } }));
  const fall = ev.find(e => e.e === 'fall'); assert.ok(fall && fall.pid === a && fall.by === b, 'bopped off');
  assert.ok(A.x > RULES.edgeX, 'carried past the edge'); assert.ok(A.flags & F.FROZEN, 'frozen while falling');
  assert.equal(g.state().sc[b], 1);
  run(g, RULES.out + 0.2); assert.equal(A.flags & F.FROZEN, 0, 'back on the bed and free');
});

test('M4: alone, the sleepwalkers are the computer players: a bopping bot finishes with knock-offs, an idle one is shoved about', () => {
  for (const seed of [2, 3]) {
    const g = make(1, seed), [a] = [...g.bodies.keys()];
    run(g, meta.seconds + 1, i => { const me = g.bodies.get(a), t = g.sleepers.filter(s => !s.falling).sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0]; return { [a]: t ? bully(g, a, t.x, t.z, i) : { mx: 0, mz: 0, b: 0 } }; });
    assert.ok(g.over); const r = g.result(); assert.ok(r.scores[a] >= 3, `${r.scores[a]} knock-offs`);
  }
});

// M2 bugs: seat 0 won ~2 in 3 of even games — swings landed inside input(), seat by seat, so in a trade seat 0's bop
// stunned seat 1 first and seat 1's swing never happened. Swings now land together in step().
test('two players swinging at each other on the same tick both get bopped, whichever seat goes first', () => {
  for (const order of ['seat', 'reversed']) {
    const g = make(2, 11), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
    place(A, -0.6, 0, Math.PI / 2); place(B, 0.6, 0, -Math.PI / 2);
    const ids = order === 'seat' ? [a, b] : [b, a];
    for (const pid of ids) g.input(pid, { mx: 0, mz: 0, b: IN.A });
    g.step(DT);
    const bops = g.events.splice(0).filter(e => e.e === 'bop');
    assert.deepEqual(bops.map(e => e.to).sort(), [a, b].sort(), `${order}: both bopped`);
    assert.ok((A.flags & F.STUN) && (B.flags & F.STUN));
  }
});

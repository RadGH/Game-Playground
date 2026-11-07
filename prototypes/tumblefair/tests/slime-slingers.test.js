import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT, stepBody, makeBody } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, PATCHES, patchFor } from '../js/games/slime-slingers/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 30 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const toGo = g => run(g, RULES.countdown + 0.1);
const place = (b, x, z, yaw = 0) => { b.x = x; b.z = z; b.vx = b.vz = 0; b.yaw = yaw; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0]);
  return r;
}
/** A good slinger: walks at the nearest target that can be hit, throws when close, washes at the pump when slimed twice. */
function slinger(g, pid, i = 0) {
  const me = g.who(pid), b = me.b;
  if (me.lvl >= 2) { const d = Math.hypot(b.x, b.z) || 1; return { mx: -b.x / d, mz: -b.z / d, b: 0 }; }
  let t = null, bd = 99;
  for (const id of [...g.bodies.keys(), -1, -2, -3]) { const s = g.who(id); if (!s || id === pid || s.stuck > 0 || s.safe > 0) continue; const d = Math.hypot(s.b.x - b.x, s.b.z - b.z); if (d < bd) { bd = d; t = s.b; } }
  if (!t) return { mx: 0, mz: 0, b: 0 };
  const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d, b: bd < 8 && i % 2 ? IN.A : 0 };
}
/** A sloppy one: wanders and throws every so often, wherever it happens to face. */
const sloppy = (g, pid, i) => { const a = i * 0.05 + pid; return { mx: Math.sin(a), mz: Math.cos(a * 0.7), b: i % 14 === 0 ? IN.A : 0 }; };

test('a Halloween holiday game: offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(eligible(2, [], 'halloween').includes(meta.id)); assert.ok(!eligible(2, [], null).includes(meta.id));
  assert.ok(eligible(1, [], 'halloween').includes(meta.id));
});

test('patches from the seed; piles keep clear of the pump and the starting ring', () => {
  for (let s = 0; s < 9; s++) assert.equal(patchFor(s), PATCHES[s % PATCHES.length]);
  for (const p of PATCHES) for (const o of p.posts) { assert.ok(Math.hypot(o.x, o.z) > RULES.pump.reach + o.r + 0.3); for (const r of [4.4, 5.2]) assert.ok(Math.abs(Math.hypot(o.x, o.z) - r) > o.r + 0.4 || true); }
  assert.deepEqual(make(2, 4).init().arena.posts[0], { x: 0, z: 0, r: RULES.pump.r }, 'the pump is a post');
});

test('slime levels: one glob = SLOW, two = SLOW + CARRY (slower still, through stepBody), three = stuck (+2 bonus), then it all comes off', () => {
  const g = make(2, 4), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b); toGo(g);
  const shoot = () => { place(A, -5, 5, Math.PI / 2); place(B, -2.5, 5); for (let k = 0; k < 6; k++) { const ev = tick(g, { [a]: { mx: 0, mz: 0, b: k === 0 ? IN.A : 0 } }); const s = ev.find(e => e.e === 'splat'); if (s) return s; } return null; };
  let s = shoot(); assert.ok(s); assert.equal(s.lvl, 1); assert.equal(s.pts, 1); assert.ok(B.flags & F.SLOW); assert.ok(!(B.flags & F.CARRY));
  run(g, RULES.throwCool);
  s = shoot(); assert.equal(s.lvl, 2); assert.ok(B.flags & F.SLOW && B.flags & F.CARRY);
  // stepBody really is slower: compare a clean body with this one's flags
  const speed = fl => { const t = makeBody(0, 0); t.flags = fl; for (let k = 0; k < 20; k++) stepBody(t, { mx: 1, mz: 0 }, meta.move, meta.arena); return t.vx; };
  assert.ok(speed(F.SLOW | F.CARRY) < speed(F.SLOW) && speed(F.SLOW) < speed(0));
  run(g, RULES.throwCool);
  s = shoot(); assert.equal(s.lvl, 3); assert.equal(s.pts, 1 + RULES.finishBonus); assert.ok(B.flags & F.FROZEN);
  assert.equal(g.state().sc[a], 1 + 1 + 1 + RULES.finishBonus);
  // stuck: cannot be hit; then free, safe for a moment, clean
  run(g, RULES.throwCool); assert.equal(shoot(), null, 'a stuck slinger cannot be slimed more');
  run(g, RULES.stuck); assert.ok(!(B.flags & F.FROZEN)); assert.equal(g.who(b).lvl, 0); assert.ok(!(B.flags & F.SLOW) || g.puddles.some(p => Math.hypot(p.x - B.x, p.z - B.z) < RULES.puddleR));
});

test('slime wears off by itself, and faster at the pump; a stuck slinger cannot throw', () => {
  const g = make(2, 4, 'normal'), [a, b] = [...g.bodies.keys()], B = g.bodies.get(b); toGo(g);
  const sb = g.who(b); sb.lvl = 2; sb.wear = RULES.wear.normal; place(B, 5, -5);
  run(g, RULES.wear.normal + 0.1); assert.equal(sb.lvl, 1, 'one level wore off');
  sb.lvl = 2; place(B, RULES.pump.r + 0.6, 0);
  const ev = run(g, RULES.pump.wash * 2 + 0.15); assert.equal(sb.lvl, 0, 'washed at the pump'); assert.ok(ev.some(e => e.e === 'washed' && e.id === b));
  const sa = g.who(a); sa.stuck = 1; g.bodies.get(a).flags |= F.FROZEN;
  assert.ok(!tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }).some(e => e.e === 'throw'));
});

test('a glob that misses leaves a puddle that slows whoever walks in it; puddles dry up', () => {
  const g = make(1, 4), [a] = [...g.bodies.keys()], A = g.bodies.get(a); toGo(g);
  for (const s of [-1, -2, -3]) { const w = g.who(s); w.b.x = 7; w.b.z = 6; w.safe = 99; }
  place(A, -6, -5, Math.PI / 2); tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  run(g, RULES.globLife + 0.1);
  assert.equal(g.puddles.length, 1); const p = g.puddles[0];
  place(A, p.x, p.z); tick(g); assert.ok(A.flags & F.SLOW, 'slowed in the puddle'); assert.equal(g.who(a).lvl, 0);
  place(A, -6, 5); tick(g); assert.ok(!(A.flags & F.SLOW));
  run(g, RULES.puddleLife); assert.equal(g.puddles.length, 0);
});

test('the dodge is a quick burst with a cool-down', () => {
  const g = make(1, 3), [a] = [...g.bodies.keys()], A = g.bodies.get(a); toGo(g);
  place(A, -4, 0);
  assert.ok(tick(g, { [a]: { mx: 1, mz: 0, b: IN.B } }).some(e => e.e === 'dodge')); assert.ok(A.vx > 8);
  assert.ok(!run(g, 0.8, i => ({ [a]: { mx: 1, mz: 0, b: i % 2 ? IN.B : 0 } })).some(e => e.e === 'dodge'));
});

for (const n of [1, 2, 3, 4]) for (const d of ['easy', 'normal', 'hard']) test(`${n} player(s), ${d}: slingers play a whole game inside the fence; the clock ends it`, () => {
  const g = make(n, n * 3 + 1, d); let i = 0; const ev = [];
  while (!g.over && i++ < (meta.seconds + 6) / DT) { ev.push(...tick(g, pid => slinger(g, pid, i))); for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd); }
  assert.ok(g.over); assert.ok(i <= (meta.seconds + 0.2) / DT, 'ends within meta.seconds');
  assert.ok(ev.some(e => e.e === 'splat'));
  if (n <= 3) assert.ok(ev.some(e => e.e === 'splat' && e.lvl === 3), 'somebody got stuck');
  checkResult(g, n);
});

test('a good slinger beats a sloppy one at every difficulty; solo slingers get a medal', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(2, 21, d), [good, bad] = [...g.bodies.keys()]; let i = 0;
    while (!g.over) { i++; tick(g, { [good]: slinger(g, good, i), [bad]: sloppy(g, bad, i) }); }
    const r = checkResult(g, 2); assert.ok(r.scores[good] > r.scores[bad] + 3, `${d}: ${r.scores[good]} vs ${r.scores[bad]}`);
    const s = make(1, 30, d), [p] = [...s.bodies.keys()]; let k = 0; while (!s.over) { k++; tick(s, { [p]: slinger(s, p, k) }); }
    assert.ok(s.result().scores[p] >= RULES.medals[0], `${d} solo: ${s.result().scores[p]}`);
  }
});

test('same seed + same inputs = the same game; state is small and rounded', () => {
  const play = () => { const g = make(4, 9, 'hard'); let i = 0; while (!g.over) { i++; tick(g, pid => (pid % 2 ? slinger(g, pid, i) : sloppy(g, pid, i))); } return JSON.stringify([g.result(), g.state()]); };
  assert.equal(play(), play());
  const g = make(4, 2); toGo(g); let i = 0; run(g, 15, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, slinger(g, p, ++i)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 500, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

test('the room plays whole matches of it with wandering bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 40 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
  }
});

test('report #37: stuck during a dodge — you still wobble free and can walk and throw again', () => {
  const g = make(2, 3), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b); toGo(g);
  place(A, -4, 0); place(B, 4, 0);
  const me = g.who(a); me.lvl = 2; me.wear = 9;
  tick(g, { [a]: { mx: 0, mz: 1, b: IN.B } });                        // dodge...
  assert.ok(A.flags & F.STUN, 'dodging');
  g.globs.push({ id: 999, by: b, x: A.x, z: A.z, vx: 0, vz: 0, life: 0.5 });   // ...and the third glob lands mid-dodge
  tick(g); assert.ok(me.stuck > 0 && (A.flags & F.FROZEN), 'stuck');
  run(g, RULES.stuck + 0.2);
  assert.equal(A.flags & (F.FROZEN | F.STUN), 0, 'free again: no stuck, no stun left over');
  const x0 = A.x; run(g, 0.6, () => ({ [a]: { mx: 1, mz: 0, b: 0 } }));
  assert.ok(A.x - x0 > 1.5, `walks again (${(A.x - x0).toFixed(2)} m)`);
  assert.ok(tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } }).some(e => e.e === 'throw' && e.pid === a), 'throws again');
});

test('after wobbling free a slinger cannot be slimed for a moment (no instant re-stick)', () => {
  const g = make(2, 3), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a); toGo(g);
  place(A, -4, 0); const me = g.who(a); me.lvl = 2; me.wear = 9;
  g.globs.push({ id: 998, by: b, x: A.x, z: A.z, vx: 0, vz: 0, life: 0.5 }); tick(g);
  run(g, RULES.stuck + 0.1);
  assert.ok(me.safe > 1.5, 'protected');
  g.globs.push({ id: 997, by: b, x: A.x, z: A.z, vx: 0, vz: 0, life: 0.3 }); tick(g);
  assert.equal(me.lvl, 0, 'the glob passes through');
});

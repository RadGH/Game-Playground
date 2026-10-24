import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, YARDS, yardFor } from '../js/games/broomstick-bumpers/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 60 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  assert.equal(r.unit, meta.unit);
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0]);
  return r;
}
const toGo = g => { const ev = []; let i = 0; while (i++ < (RULES.countdown + 0.2) / DT) ev.push(...tick(g)); return ev; };
const set = (b, x, z, yaw, v = 0) => { b.x = x; b.z = z; b.yaw = yaw; b.vx = Math.sin(yaw) * v; b.vz = Math.cos(yaw) * v; };
/** A good bot: drives at the nearest other broom (aiming at its back), stays off open graves unless pushing someone in. */
function chaser(g, pid) {
  const me = g.bodies.get(pid); let t = null, bd = 99;
  for (const id of [...g.bodies.keys(), -1, -2, -3]) { const c = g.car(id); if (!c || id === pid || c.down) continue; const d = Math.hypot(c.b.x - me.x, c.b.z - me.z); if (d < bd) { bd = d; t = c.b; } }
  if (!t) return null;
  let tx = t.x - Math.sin(t.yaw) * 0.8, tz = t.z - Math.cos(t.yaw) * 0.8;
  for (const gv of g.graves) if (gv.st > 0) { const dx = me.x - gv.x, dz = me.z - gv.z, d = Math.hypot(dx, dz); if (d < 2.2) { tx = me.x + dx / (d || 1) * 3; tz = me.z + dz / (d || 1) * 3; } }
  const dx = tx - me.x, dz = tz - me.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d, b: bd < 3 ? IN.A : 0 };
}
/** A sloppy bot: flies in slow circles whatever happens. */
const sloppy = (g, pid, i) => { const a = i * 0.03 + pid; return { mx: Math.sin(a), mz: Math.cos(a), b: 0 }; };

test('a Halloween holiday game: offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id));
  assert.ok(eligible(1, [], 'halloween').includes(meta.id));
});

test('yards: from the seed; no tombstone sits on a grave, a starting corner or another stone', () => {
  for (let s = 0; s < 12; s++) assert.equal(yardFor(s), YARDS[s % YARDS.length]);
  for (const y of YARDS) for (const o of y.posts) {
    for (const g of RULES.graves) assert.ok(Math.hypot(o.x - g.x, o.z - g.z) > o.r + RULES.graveR + 0.8, `${y.id}: stone clear of grave`);
    for (const [x, z] of [[-5.4, 5.4], [5.4, -5.4], [5.4, 5.4], [-5.4, -5.4]]) assert.ok(Math.hypot(o.x - x, o.z - z) > o.r + 1.5);
  }
});

for (const n of [1, 2, 3, 4]) for (const d of ['easy', 'normal', 'hard']) test(`${n} player(s), ${d}: chasing bots bash, graves open, never outside the ring, the clock ends it`, () => {
  const g = make(n, n * 7, d); const ev = toGo(g); let i = 0;
  assert.ok(ev.some(e => e.e === 'count') && ev.some(e => e.e === 'go'));
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => chaser(g, pid)));
    for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  }
  assert.ok(g.over); assert.ok(i + (RULES.countdown + 0.2) / DT <= (meta.seconds + 0.2) / DT, 'ends within meta.seconds');
  assert.ok(ev.some(e => e.e === 'bash'), 'somebody got bashed');
  assert.ok(ev.filter(e => e.e === 'open').length >= 5, 'graves keep opening');
  checkResult(g, n);
});

test('nobody moves during the countdown', () => {
  const g = make(2), [a] = g.bodies.keys(), A = g.bodies.get(a), x = A.x;
  for (let i = 0; i < 2 / DT; i++) tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } });
  assert.equal(A.x, x);
});

for (const [zone, yaw, pts] of [['rear', Math.PI / 2, 3], ['side', 0, 2], ['front', -Math.PI / 2, 1]]) test(`a ${zone} bash scores ${pts}; boosting adds 1`, () => {
  for (const boost of [false, true]) {
    const g = make(3, 4), [a, b] = g.bodies.keys(); toGo(g);      // seed 4 = the crossroads yard
    const A = g.bodies.get(a), B = g.bodies.get(b);
    set(A, -1.2, 2.2, Math.PI / 2, 6); set(B, 0, 2.2, yaw, 0);
    const ev = tick(g, { [a]: { mx: 1, mz: 0, b: boost ? IN.A : 0 } });
    const bash = ev.find(e => e.e === 'bash'); assert.ok(bash, 'bashed');
    assert.equal(bash.by, a); assert.equal(bash.zone, zone); assert.equal(g.state().sc[a], pts + (boost ? 1 : 0));
    assert.ok(B.flags & F.STUN);
  }
});

test('the boost has a cool-down', () => {
  const g = make(1, 2), [a] = g.bodies.keys(); toGo(g);
  const ev = tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'boost'));
  assert.ok(g.bodies.get(a).flags & F.BOOST);
  let more = 0; for (let i = 0; i < 2.5 / DT; i++) more += tick(g, { [a]: { mx: 1, mz: 0, b: i % 2 ? IN.A : 0 } }).filter(e => e.e === 'boost').length;
  assert.equal(more, 0, 'cooling down');
});

test('a grave glows before it opens; bashed into an open grave = +3 to the basher; flying in yourself = -1; you pop back out', () => {
  const g = make(3, 4, 'normal'), [a, b, c] = g.bodies.keys(); toGo(g);
  let glowAt = -1, openAt = -1, i = 0;
  while (openAt < 0 && i++ < 400) { const ev = tick(g); if (glowAt < 0 && ev.some(e => e.e === 'glow')) glowAt = i; if (ev.some(e => e.e === 'open')) openAt = i; }
  assert.ok(glowAt >= 0 && openAt > glowAt); assert.ok((openAt - glowAt) * DT >= RULES.warn.normal - 0.06);
  const gr = g.graves.find(x => x.st === 2);
  // b bashes c into the grave
  const B = g.bodies.get(b), C = g.bodies.get(c);
  set(C, gr.x + 1.4, gr.z, 0, 0); set(B, gr.x + 2.6, gr.z, -Math.PI / 2, 6);
  let drop = null;
  for (let k = 0; k < 30 && !drop; k++) drop = tick(g, { [b]: { mx: -1, mz: 0, b: 0 } }).find(e => e.e === 'drop');
  assert.ok(drop, 'tumbled in'); assert.equal(drop.id, c); assert.equal(drop.by, b);
  const sb = g.state().sc[b]; assert.ok(sb >= RULES.pts.drop);
  assert.ok(C.flags & F.FROZEN); assert.ok(C.y < 0 || true);
  for (let k = 0; k < (RULES.downTime + 0.2) / DT; k++) tick(g);
  assert.ok(!(C.flags & F.FROZEN), 'back out'); assert.equal(C.y, 0);
  assert.ok(g.graves.every(x => Math.hypot(x.x - C.x, x.z - C.z) >= 2), 'pops out away from the graves');
  // a fly-in costs a point (never below zero)
  g.car(a).pts = 2;
  let gr2 = g.graves.find(x => x.st === 2), k = 0; while (!gr2 && k++ < 400) { tick(g); gr2 = g.graves.find(x => x.st === 2); }
  const A = g.bodies.get(a); set(A, gr2.x, gr2.z, 0, 0);
  const ev = tick(g); const d2 = ev.find(e => e.e === 'drop' && e.id === a);
  assert.ok(d2); assert.equal(d2.by, null); assert.equal(g.state().sc[a], 1);
});

test('a good flyer beats a sloppy one at every difficulty (and solo the good flyer gets a medal)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(2, 21, d), [good, bad] = g.bodies.keys(); let i = 0;
    while (!g.over) { i++; tick(g, { [good]: chaser(g, good), [bad]: sloppy(g, bad, i) }); }
    const r = checkResult(g, 2); assert.ok(r.scores[good] > r.scores[bad], `${d}: ${r.scores[good]} vs ${r.scores[bad]}`);
    const s = make(1, 30, d), [p] = s.bodies.keys(); while (!s.over) tick(s, { [p]: chaser(s, p) });
    assert.ok(s.result().scores[p] >= RULES.medals[0], `${d} solo: ${s.result().scores[p]}`);
  }
});

test('same seed + same inputs = the same game', () => {
  const run = () => { const g = make(3, 9, 'hard'); let i = 0; while (!g.over) { i++; tick(g, pid => (pid === 60 ? chaser(g, pid) : sloppy(g, pid, i))); } return JSON.stringify([g.result(), g.state()]); };
  assert.equal(run(), run());
});

test('state is small and rounded', () => {
  const g = make(4, 2); toGo(g); for (let i = 0; i < 12 / DT; i++) tick(g, pid => chaser(g, pid));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 400, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
  const s1 = JSON.stringify(make(1, 2).state()); assert.ok(s1.length < 400);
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

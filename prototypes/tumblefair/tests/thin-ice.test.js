import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, pond } from '../js/games/thin-ice/sim.js';
const P4 = pond(4), TILES = P4.tiles, tileAt = P4.at;   // 1-2 players

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z, yaw) => { b.x = x; b.z = z; b.vx = b.vz = 0; if (yaw != null) b.yaw = yaw; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
/** A skater who picks the nearest whole, unstrained tile (not the one under them), skates to it, then picks again. */
const goals = new WeakMap();
function skater(g, pid) {
  const TILES = g.pond.tiles, tileAt = g.pond.at;
  const b = g.bodies.get(pid), here = tileAt(b.x, b.z), G = goals.get(g) || (goals.set(g, new Map()), goals.get(g));
  let t = G.get(pid);
  if (t == null || g.tiles[t].st !== 0 || Math.hypot(TILES[t][2] - b.x, TILES[t][3] - b.z) < 0.35) {
    let bd = 99; t = null;
    g.tiles.forEach((x, i) => { if (i === here || x.st !== 0 || x.strain > 0.05) return; const d = Math.hypot(TILES[i][2] - b.x, TILES[i][3] - b.z); if (d > 1.2 && d < bd) { bd = d; t = i; } });
    G.set(pid, t);
  }
  if (t == null) return { mx: 0, mz: 0, b: 0 };
  const dx = TILES[t][2] - b.x, dz = TILES[t][3] - b.z, d = Math.hypot(dx, dz);
  return { mx: dx / d - b.vx * 0.15, mz: dz / d - b.vz * 0.15, b: 0 };
}

test('the pond: 61 tiles for 1-2 players, 91 for 3-4, and at() finds each centre', () => {
  assert.equal(TILES.length, 61); assert.equal(pond(5).tiles.length, 91);
  TILES.forEach(([, , x, z], i) => assert.equal(tileAt(x, z), i));
  assert.equal(tileAt(9, 0), -1);
  assert.equal(make(4).init().rings, 5); assert.equal(make(2).init().rings, 4);
  assert.ok(make(4).init().arena.r > make(2).init().arena.r);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: the ice cracks under everyone, they all fall together`, () => {
  const g = make(n, n); g.init();
  const ev = run(g, meta.seconds + 1);
  assert.ok(g.over, 'ended early');
  assert.equal(ev.filter(e => e.e === 'fall').length, n);
  const falls = ev.filter(e => e.e === 'fall');
  assert.ok(falls.every(f => f.pid != null));
  const r = checkResult(g, n);
  if (n > 1) assert.equal(r.order.length, 1, 'all fell on the same step: one shared place');
  for (const b of g.bodies.values()) assert.ok(b.flags & F.OUT);
});

test('a tile cracks after the strain time, then drops after the fall time', () => {
  const g = make(1, 4), [a] = [...g.bodies.keys()], i = tileAt(0, 0);
  run(g, RULES.grace - 0.1); assert.equal(g.tiles[i].strain, 0, 'no strain while everyone finds their feet');
  run(g, RULES.strain.normal + 0.25, { [a]: { mx: 0, mz: 0, b: 0 } });
  assert.equal(g.tiles[i].st, 1, 'cracking');
  assert.match(g.state().t[i], /[123]/);
  place(g.bodies.get(a), TILES[tileAt(3, 0)][2], 0);            // step off: it keeps cracking anyway
  const ev = run(g, RULES.fall.normal + 0.1, () => ({ [a]: skater(g, a) }));
  assert.ok(ev.some(e => e.e === 'drop' && e.i === i)); assert.equal(g.state().t[i], 'x');
});

test('an idle player loses to one who keeps skating', () => {
  const g = make(2, 6), [idle, act] = [...g.bodies.keys()];
  run(g, meta.seconds + 1, () => ({ [act]: skater(g, act) }));
  assert.ok(g.over);
  const r = checkResult(g, 2);
  assert.deepEqual(r.order, [[act], [idle]]); assert.ok(r.scores[act] > r.scores[idle]);
});

test('last one standing ends it early; order is who lasted longer', () => {
  const g = make(3, 8), [a, b, c] = [...g.bodies.keys()];
  place(g.bodies.get(b), 9, 0); run(g, 1, () => ({ [a]: skater(g, a), [c]: skater(g, c) }));
  place(g.bodies.get(c), -9, 0);
  run(g, 5, () => ({ [a]: skater(g, a) }));
  assert.ok(g.over, 'one left');
  assert.deepEqual(checkResult(g, 3).order, [[a], [c], [b]]);
});

test('the slide dash bumps whoever it hits; then a cooldown', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  place(A, -1.5, 0, Math.PI / 2); place(B, 0, 0);
  const ev = run(g, 0.3, i => ({ [a]: { mx: 1, mz: 0, b: i === 0 ? IN.B : 0 } }));
  assert.ok(ev.some(e => e.e === 'slide' && e.pid === a)); assert.ok(ev.some(e => e.e === 'bump' && e.pid === b && e.by === a));
  assert.ok(B.vx > 3); assert.ok(B.flags & F.STUN);
  const ev2 = run(g, 0.3, i => ({ [a]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } }));
  assert.ok(!ev2.some(e => e.e === 'slide'), 'cooling down');
});

test('the pond cracks on its own after a while; harder starts sooner', () => {
  const g = make(2, 2); const ev = run(g, RULES.quake.normal + 6, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, skater(g, p)])));
  const late = ev.filter(e => e.e === 'crack').length; assert.ok(late >= 5, `${late} cracks`);
  assert.ok(RULES.quake.hard < RULES.quake.normal && RULES.fall.hard < RULES.fall.easy);
});

test('solo: snowflakes are worth 3 and the score is seconds + flakes', () => {
  const g = make(1, 5), [a] = [...g.bodies.keys()];
  let got = 0;
  for (let i = 0; i < 400 && !g.over && got < 2; i++) {
    const f = g.state().f; if (f && i % 10 === 0) place(g.bodies.get(a), f[0] + 0.3, f[1]);
    got += tick(g, { [a]: skater(g, a) }).filter(e => e.e === 'flake').length;
  }
  assert.ok(got >= 2, `${got} flakes`);
  run(g, meta.seconds + 1);
  const r = checkResult(g, 1); assert.equal(r.unit, 'pts'); assert.ok(r.scores[a] >= 6 + 1);
});

test('state is small', () => {
  const g = make(4, 2); run(g, 5, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, skater(g, p)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 200, `${s.length} bytes`);
});

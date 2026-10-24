import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/bumper-boats/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 50 + i, seat: i, name: 'P' + i })), difficulty });
const others = (g, pid) => [...g.bodies.keys(), -1, -2, -3].filter(id => id !== pid && g.boat(id));
/** A good captain: paddle round to the far side of the nearest boat (so the whirlpool is behind it), then squirt it in. */
function captain(g, pid) {
  const me = g.boat(pid).b; let t = null, bd = 99;
  for (const id of others(g, pid)) { const o = g.boat(id); if (o.down > 0 || o.fly > 0) continue; const d = Math.hypot(o.b.x - me.x, o.b.z - me.z); if (d < bd) { bd = d; t = o.b; } }
  if (!t) return { mx: 0, mz: 0, b: 0 };
  const dt = Math.hypot(t.x, t.z) || 1, sx = t.x + t.x / dt * 1.8, sz = t.z + t.z / dt * 1.8;    // stand behind it, on the outside
  const ax = t.x - me.x, az = t.z - me.z, ad = Math.hypot(ax, az) || 1;
  const toCentre = (ax * -t.x + az * -t.z) / (ad * dt);                                              // is it between me and the drain?
  const dme = Math.hypot(me.x, me.z);
  if (dme < RULES.pool.range + 0.8) return { mx: me.x / (dme || 1), mz: me.z / (dme || 1), b: 0 };  // never paddle into the drain yourself
  if (ad < RULES.squirt.range * 0.9 && toCentre > 0.7) return { mx: ax / ad, mz: az / ad, b: g.tick % 2 ? IN.A : 0 };
  const gx = sx - me.x, gz = sz - me.z, gd = Math.hypot(gx, gz) || 1; return { mx: gx / gd, mz: gz / gd, b: 0 };
}
/** A sloppy one: wanders and squirts at random. */
const sloppy = (g, pid, r) => { const a = r() * Math.PI * 2; return { mx: Math.sin(a), mz: Math.cos(a), b: r() < 0.2 ? IN.A : 0 }; };
function play(g, inputs) {
  const ev = []; g.tick = 0; let i = 0;
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    g.tick++;
    for (const pid of g.bodies.keys()) g.input(pid, inputs(pid));
    g.step(DT); ev.push(...g.events.splice(0));
    for (const b of g.bodies.values()) assert.ok(Math.hypot(b.x, b.z) <= meta.arena.r + 1e-6, 'never off the pond');
  }
  return { ev, i };
}
const shape = (g, n) => { const r = g.result(); assert.equal(r.order.flat().length, n); assert.deepEqual([...r.order.flat()].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit); return r; };

for (const n of [1, 2, 3, 4]) test(`${n} boat(s): a whole game with bots, ends by itself inside the clock, every pid once, best first`, () => {
  const g = mk(n, 10 + n), r = makeRng(n), { ev, i } = play(g, pid => (pid === 50 ? captain(g, pid) : sloppy(g, pid, r)));
  assert.ok(g.over && i * DT <= meta.seconds, `took ${i * DT}s`);
  const res = shape(g, n);
  for (let k = 1; k < res.order.length; k++) assert.ok(res.scores[res.order[k - 1][0]] > res.scores[res.order[k][0]]);
  assert.ok(ev.some(e => e.e === 'squirt'), 'squirts happen');
  assert.ok(ev.some(e => e.e === 'drain' || e.e === 'fling'), 'somebody went down the drain or up a fountain');
  assert.ok(JSON.stringify(g.state()).length < 400, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a captain who herds boats into the drain beats one who wanders`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d), r = makeRng(seed); play(g, pid => (pid === 50 ? captain(g, pid) : sloppy(g, pid, r)));
    const s = g.result().scores; if (s[50] > s[51]) wins++;
  }
  assert.ok(wins >= 2, `won ${wins}/3`);
});

test('nobody moves in the countdown; squirting shoves a boat in front of you and gives you the credit', () => {
  const g = mk(2, 4), [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b), x0 = A.x;
  for (let i = 0; i < 2 / DT; i++) { g.input(a, { mx: 1, mz: 0, b: 0 }); g.input(b, null); g.step(DT); }
  assert.equal(A.x, x0);
  while (A.flags & F.FROZEN) { g.input(a, null); g.input(b, null); g.step(DT); }
  Object.assign(A, { x: -5, z: 3, vx: 0, vz: 0, yaw: Math.PI / 2 }); Object.assign(B, { x: -2.5, z: 3, vx: 0, vz: 0 });
  g.input(a, { mx: 1, mz: 0, b: IN.A }); g.input(b, null); g.step(DT); const ev = g.events.splice(0);
  const sq = ev.find(e => e.e === 'squirt'); assert.ok(sq && sq.hit.includes(b), 'hit');
  assert.ok(B.vx > 3 && (B.flags & F.STUN), `shoved (${B.vx})`);
  assert.equal(g.boat(b).by, a);
  g.input(a, { mx: 1, mz: 0, b: IN.A }); g.input(b, null); g.step(DT);
  assert.ok(!g.events.splice(0).some(e => e.e === 'squirt'), 'holding A does not fire again: it needs a fresh press');
});

test('down the drain: the pusher scores 3, the boat that went down loses 1 and pops up at the rim', () => {
  const g = mk(2, 6), [a, b] = g.bodies.keys(), B = g.bodies.get(b);
  while (g.bodies.get(a).flags & F.FROZEN) { g.input(a, null); g.input(b, null); g.step(DT); }
  g.boat(b).pts = 2; g.boat(b).by = a; g.boat(b).byAt = g._el;
  Object.assign(B, { x: 0.5, z: 0, vx: -1, vz: 0 });
  let ev = []; for (let i = 0; i < 6 && !ev.some(e => e.e === 'drain'); i++) { g.input(a, null); g.input(b, null); g.step(DT); ev = ev.concat(g.events.splice(0)); }
  const dr = ev.find(e => e.e === 'drain'); assert.ok(dr); assert.equal(dr.by, a);
  assert.equal(g.boat(a).pts, RULES.pts.drain); assert.equal(g.boat(b).pts, 1);
  assert.ok(B.flags & F.OUT);
  for (let i = 0; i < RULES.pool.down / DT + 2; i++) { g.input(a, null); g.input(b, null); g.step(DT); }
  assert.ok(!(B.flags & F.OUT) && Math.hypot(B.x, B.z) > 6, 'back at the edge');
  // going down on your own: no one scores, never below zero
  g.boat(b).pts = 0; g.boat(b).by = null; Object.assign(B, { x: 0.3, z: 0.2, vx: 0, vz: 0 });
  const before = g.boat(a).pts; g.input(a, null); g.input(b, null); g.step(DT);
  assert.equal(g.boat(a).pts, before); assert.equal(g.boat(b).pts, 0);
});

test('a fountain flings a boat pushed onto it (2 to the pusher); ducks are worth 1', () => {
  const g = mk(2, 8), [a, b] = g.bodies.keys(), B = g.bodies.get(b);
  while (g.bodies.get(a).flags & F.FROZEN) { g.input(a, null); g.input(b, null); g.step(DT); }
  const f = g._fountains[0]; f.st = 'warn'; f.t = 0.01;
  const [fx, fz] = g.fountainAt(0, g._el + DT);
  Object.assign(B, { x: fx, z: fz, vx: 0, vz: 0 }); g.boat(b).by = a; g.boat(b).byAt = g._el;
  g.input(a, null); g.input(b, null); g.step(DT);
  const ev = g.events.splice(0), fl = ev.find(e => e.e === 'fling'); assert.ok(fl, 'flung'); assert.equal(fl.by, a);
  assert.equal(g.boat(a).pts, RULES.pts.spout); assert.ok(B.flags & F.AIR);
  let maxY = 0; for (let i = 0; i < RULES.fountain.fly / DT + 2; i++) { g.input(a, null); g.input(b, null); g.step(DT); maxY = Math.max(maxY, B.y); }
  assert.ok(maxY > 1.5 && B.y === 0 && !(B.flags & F.AIR), 'up and back down');
  g.ducks.push({ id: 999, x: 3, z: 6 }); Object.assign(g.bodies.get(a), { x: 3, z: 6, vx: 0, vz: 0 });
  const p0 = g.boat(a).pts; g.input(a, null); g.input(b, null); g.step(DT); assert.equal(g.boat(a).pts, p0 + 1);
});

test('solo: three CPU duck boats to push about; they never score; same seed same match', () => {
  const g = mk(1, 5); assert.equal(g.state().cpu.length, 3); assert.equal(g.init().cpus.length, 3);
  play(g, pid => captain(g, pid)); assert.ok(g.result().scores[50] > 0, `scored ${g.result().scores[50]}`);
  const run = () => { const g2 = mk(3, 9), r = makeRng(4); return JSON.stringify(play(g2, pid => sloppy(g2, pid, r)).ev); };
  assert.equal(run(), run());
});

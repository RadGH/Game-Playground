import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F, BODY_R } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeTown, rampageBot, edge, KINDS, RULES } from '../js/games/monster-rampage/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
function run(g, drive, max = meta.seconds + 3) {
  let t = 0, k = 0; const ev = [];
  while (!g.over && t < max) { for (const pid of g.bodies.keys()) g.input(pid, drive(pid, k)); g.step(DT); g.state(); ev.push(...g.events.splice(0)); t += DT; k++; }
  return { t, ev };
}
const idle = () => ({ mx: 0, mz: 0, b: 0 });
const shape = (g, n) => { const r = g.result(), all = r.order.flat(); assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, 'points'); return r; };
/** Put a monster just in front of building i, facing it. */
function faceIt(g, pid, i) { const o = g._town[i], b = g.bodies.get(pid); b.x = o.x; b.z = o.z + o.hd + BODY_R + 0.05; b.yaw = Math.PI; b.vx = b.vz = 0; }

test('the town: two landmarks far apart, nothing overlaps, the middle is clear for the monsters', () => {
  for (let s = 1; s < 60; s++) {
    const T = makeTown(makeRng(s));
    assert.ok(T.length >= 20, `seed ${s}: ${T.length} buildings`);
    assert.equal(T.filter(o => KINDS[o.k].landmark).length, 2);
    for (const o of T) {
      assert.ok(Math.abs(o.x) + o.hw < meta.arena.hw && Math.abs(o.z) + o.hd < meta.arena.hd);
      for (const p of T) if (p !== o) assert.ok(Math.abs(p.x - o.x) > p.hw + o.hw + 0.3 || Math.abs(p.z - o.z) > p.hd + o.hd + 0.3, 'streets between');
      for (const x of [-2.2, -0.7, 0, 0.7, 2.2]) assert.ok(edge(o, x, 0) > 0.8, 'the start line is clear');
    }
  }
});

test('A punches the building in front: 1 point a hit, its bonus when flat, then it is no longer solid; it is rebuilt later', () => {
  const g = mk(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  for (const t of g._tanks) t.st = 'flip', t.t = -999; for (const h of g._helis) h.t = 999;
  const i = g._town.findIndex(o => KINDS[o.k].id === 'house'), o = g._town[i], hp0 = g._hp[i];
  faceIt(g, a, i);
  let n = 0; const ev = [];
  while (g._hp[i] > 0 && n++ < 60) { g.input(a, { mx: 0, mz: 0, b: n % 10 === 1 ? IN.A : 0 }); g.step(DT); ev.push(...g.events.splice(0)); }
  assert.equal(g._hp[i], 0); assert.equal(ev.filter(e => e.e === 'hit' || e.e === 'flat').length, hp0, 'one hit a punch');
  assert.equal(g.result().scores[a], hp0 + KINDS[o.k].bonus);
  assert.ok(!g._arena.blocks.some(b => b.x === o.x && b.z === o.z), 'rubble is not solid');
  // walk on, wait: the townsfolk put it back up
  A.x = 0; A.z = 0;
  run(g, idle, RULES.rebuild + 0.5);
  assert.equal(g._hp[i], g.init().maxHp[i]); assert.ok(g.init().arena.blocks.some(b => b.x === o.x && b.z === o.z));
});

test('B stomps: every building close round you takes a hit (houses two), and nearby monsters go dizzy', () => {
  const g = mk(2, 8), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), Bb = g.bodies.get(b);
  for (const t of g._tanks) t.st = 'flip', t.t = -999; for (const h of g._helis) h.t = 999;
  const i = g._town.findIndex(o => KINDS[o.k].id === 'house'); faceIt(g, a, i); const hp0 = g._hp[i];
  Bb.x = A.x + 1; Bb.z = A.z + 0.6;
  g.input(a, { mx: 0, mz: 0, b: IN.B }); g.input(b, idle()); g.step(DT);
  for (let k = 0; k < 10; k++) { g.input(a, idle()); g.input(b, idle()); g.step(DT); }
  const st = g.events.find(e => e.e === 'stomp'); assert.ok(st);
  assert.ok(st.hit.includes(i)); assert.equal(g._hp[i], Math.max(0, hp0 - 2));
  assert.ok(st.dizzy.includes(b)); assert.ok(g._P.get(b).stun > 0 || (Bb.flags & F.STUN) === 0);
});

test('tank shells and helicopter rings bonk you: dizzy and -2 (never below 0); a punched tank flips for +3', () => {
  const g = mk(1, 6, 'hard'), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  const { ev } = run(g, idle, 30);
  const bonks = ev.filter(e => e.e === 'bonk');
  assert.ok(bonks.length >= 1, 'standing still gets you bonked'); assert.ok(g.result().scores[a] >= 0);
  const h = mk(1, 6), [p] = [...h.bodies.keys()], P = h.bodies.get(p), t = h._tanks[0];
  P.x = t.x + 0.9; P.z = t.z; P.yaw = -Math.PI / 2;
  h.input(p, { mx: 0, mz: 0, b: IN.A }); h.step(DT);
  assert.equal(t.st, 'flip'); assert.equal(h.result().scores[p], RULES.tankPts);
  void A;
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game of sensible bots ends by itself, every pid once, small state`, () => {
  const g = mk(n, 20 + n), { t, ev } = run(g, (pid, k) => rampageBot(g, pid, pid === 1 ? 1 : 0.3, k));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = shape(g, n);
  assert.ok(ev.some(e => e.e === 'flat'));
  for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  for (const b of g.bodies.values()) for (const [o, i] of g._town.map((o, i) => [o, i])) if (g._hp[i] > 0) assert.ok(edge(o, b.x, b.z) > BODY_R - 0.08, 'never inside a standing building');
  assert.ok(JSON.stringify(g.state()).length < 400, `small state (${JSON.stringify(g.state()).length})`);
  if (n === 1) assert.ok(r.medal >= 1, `the good bot alone scored ${r.scores[1]}`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: going for the big buildings, stomping and dodging beats wandering about`, () => {
  let wins = 0, games = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = mk(2, seed, d); run(g, (pid, k) => rampageBot(g, pid, pid === 1 ? 1 : 0, k));
    const r = g.result(); games++; if (r.scores[1] > r.scores[2]) wins++;
  }
  assert.ok(wins >= games - 1, `${d}: the smart monster won ${wins} of ${games}`);
});

test('same seed and presses = same match; harder = tougher buildings, more army; the meta reads right', () => {
  const once = () => { const h = mk(3, 13); run(h, (pid, k) => rampageBot(h, pid, pid / 3, k)); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
  const e = mk(2, 4, 'easy'), hd = mk(2, 4, 'hard');
  assert.ok(hd.init().maxHp.reduce((a, b) => a + b) > e.init().maxHp.reduce((a, b) => a + b));
  assert.ok(hd._tanks.length > e._tanks.length);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, TILES, tileAt, RULES, ISLAND_R, steer } from '../js/games/meteor-dash/sim.js';

const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
/** One server tick: everyone's input, then the step. Returns (and empties) the events. */
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); const ev = g.events.splice(0); g.state(); return ev;
}
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs() : inputs)); return ev; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  return r;
}

test('the island: every tile finds itself, the sea finds nothing', () => {
  assert.ok(TILES.length > 70 && TILES.length < 110, `${TILES.length} tiles`);
  TILES.forEach((t, i) => { assert.equal(tileAt(t.x, t.z), i); assert.equal(tileAt(t.x + 0.3, t.z - 0.3), i); });
  assert.equal(tileAt(ISLAND_R + 2, 0), -1); assert.equal(tileAt(0, -20), -1);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): ends by itself inside the clock with a valid result`, () => {
  const g = make(n, 40 + n);
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over, 'ended'); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n), st = g.state();
  for (const v of Object.values(r.scores)) assert.ok(v >= 0 && v <= meta.seconds);
  assert.ok(st.left >= 0);
});

test('M4 bug: one fall no longer ends the game — you pop back up and everyone plays the whole minute', () => {
  const g = make(2), [a] = [...g.bodies.keys()];
  let fell = false; const ev = [];
  const ev0 = []; for (let i = 0; i < 4 / DT && !fell; i++) { const e = tick(g, { [a]: { mx: 1, mz: 0, b: 0 } }); ev0.push(...e); fell = e.some(x => x.e === 'fall' && x.pid === a); }
  ev.unshift(...ev0); ev.push(...run(g, RULES.respawn + 0.2));
  assert.ok(ev.some(e => e.e === 'fall' && e.pid === a), 'a walked off and fell');
  assert.equal(g.over, false, 'NOT over: the old game ended here for both players');
  assert.ok(ev.some(e => e.e === 'back' && e.pid === a), 'a popped back up');
  const body = g.bodies.get(a); assert.equal(body.flags & F.OUT, 0); assert.ok(tileAt(body.x, body.z) >= 0, 'back on a tile');
  let steps = 0; while (!g.over) { tick(g); steps++; }
  assert.ok(steps > (meta.seconds - 7) / DT, 'ran the full clock');
  const r = checkResult(g, 2);
  assert.ok(r.scores[a] <= meta.seconds - RULES.respawn, `a fall costs the seconds in the lava (${r.scores[a]})`);
});

test('ties share a place; more seconds standing ranks higher', () => {
  const g = make(3, 5), [a, b, c] = [...g.bodies.keys()];
  // nobody can be hit or fall: all three stand the whole minute -> a three-way tie
  run(g, 70, () => { for (const body of g.bodies.values()) { body.flags |= F.AIR; } return {}; });
  assert.ok(g.over); assert.deepEqual(checkResult(g, 3).order.length, 1, 'one group: a tie');
});

test('a hop floats you over a hole and you fall when you land; a held button hops once', () => {
  const g = make(2), [a] = [...g.bodies.keys()], body = g.bodies.get(a);
  tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(body.flags & F.AIR); assert.ok(body.y > 0);
  body.x = 30; tick(g); assert.ok(!g.events.some(e => e.e === 'fall'));
  const ev = run(g, RULES.hop + 0.2);
  assert.ok(ev.some(e => e.e === 'fall' && e.pid === a), 'landed on nothing: falling');
  const h = make(1), [p] = [...h.bodies.keys()], hb = h.bodies.get(p);
  tick(h, { [p]: { mx: 0, mz: 0, b: IN.A } }); run(h, RULES.hop + 0.1, { [p]: { mx: 0, mz: 0, b: IN.A } });
  assert.equal(hb.flags & F.AIR, 0, 'held button: one hop only');
  tick(h); tick(h, { [p]: { mx: 0, mz: 0, b: IN.A } }); assert.equal(hb.flags & F.AIR, 0, 'cooling down');
});

test('holes crust over again inside the rim', () => {
  const g = make(1, 8);
  const gone = new Set(); let healed = 0;
  for (let i = 0; i < 40 / DT; i++) {
    for (const pid of g.bodies.keys()) g.input(pid, null); g.step(DT); g.events.length = 0;
    const d = g.state().d;
    for (let k = 0; k < d.length; k += 2) { if (d[k + 1] === 0) gone.add(d[k]); else if (d[k + 1] === 2 && gone.has(d[k])) healed++; }
  }
  assert.ok(gone.size > 0, 'tiles were smashed'); assert.ok(healed > 0, 'and some came back');
});

/** The test bot: the same stick Cinder Sam uses, seeing every ring at once. */
function botGame(seed, difficulty, mode) {
  const g = create({ seed, rng: makeRng(seed), players: [{ pid: 1, seat: 0, name: 'Bot' }], difficulty });
  let vs = null;
  while (!g.over) {
    const st = g.state(), b = g.bodies.get(1), tiles = g.init().tiles;
    let inp = { mx: 0, mz: 0, b: 0 };
    if (mode === 'bot') { const c = steer(b, st.m.map(m => ({ x: m[1], z: m[2], left: m[3] })), Int8Array.from(tiles, v => (v === 3 ? 1 : v)), Float32Array.from(tiles, v => (v === 3 ? 1 : 0)), 99, 0.1); inp = { mx: c.mx, mz: c.mz, b: c.hop ? IN.A : 0 }; }
    g.input(1, inp); g.step(DT);
    for (const e of g.events) if (e.e === 'vs') vs = e;
    g.events.length = 0;
  }
  return vs;
}
test('alone you race Cinder Sam: a dodging bot beats him on easy more often than not, standing still loses', () => {
  let botWins = 0, idleWins = 0;
  for (let seed = 1; seed <= 12; seed++) { if (botGame(seed, 'easy', 'bot').win) botWins++; if (botGame(seed, 'normal', 'idle').win) idleWins++; }
  assert.ok(botWins >= 7, `bot beat easy Sam ${botWins}/12`);
  assert.ok(idleWins <= 4, `standing still beat Sam ${idleWins}/12`);
  const g = make(1); assert.equal(g.init().cpu, 'Cinder Sam'); assert.ok(g.state().cpu, 'Sam is in the state');
  assert.equal(make(2).init().cpu, null, 'no CPU with two players');
});

test('meteors warn first, then knock players back and smash the floor', () => {
  const g = make(2, 9);
  const keys = [...g.bodies.keys()];
  let warned = false, bonk = null, broke = false, boomAt = null, steps = 0;
  while (!g.over && !(bonk && broke) && steps++ < 1200) {
    for (const pid of keys) g.input(pid, null);
    g.step(DT); const ev = g.events.splice(0), st = g.state();
    if (st.m.length) { warned = true; for (const m of st.m) assert.ok(m[3] > 0 && m[3] <= RULES.warn); }
    for (const e of ev) { if (e.e === 'boom') { assert.ok(warned, 'a ring showed before the boom'); boomAt = e; } if (e.e === 'bonk' && !bonk) { const b = g.bodies.get(e.pid); bonk = { flags: b.flags, v: Math.hypot(b.vx, b.vz) }; } }
    if (st.d.some((v, i) => i % 2 === 1 && v === 0)) broke = true;
  }
  assert.ok(boomAt, 'a meteor landed'); assert.ok(broke, 'a tile was smashed');
  assert.ok(bonk, 'someone was caught in a blast'); assert.ok(bonk.flags & F.STUN); assert.ok(bonk.v >= RULES.pushMin * 0.9, `pushed at ${bonk.v}`);
});

test('the edge crumbles inward over time', () => {
  const g = make(2, 4);
  run(g, 40, () => { for (const b of g.bodies.values()) { b.flags |= F.AIR; b.x = 0; b.z = 0; } return {}; });   // nobody can fall: watch the floor
  assert.equal(g.over, false);
  const tiles = g.init().tiles;
  const rim = ISLAND_R + 0.4 - (40 - RULES.crumbleFrom) * RULES.crumbleRate;
  TILES.forEach((t, i) => { if (Math.hypot(t.x, t.z) > rim + 0.8) assert.equal(tiles[i], 0, `tile ${i} at ${Math.hypot(t.x, t.z).toFixed(1)} m is gone`); });
  assert.ok(tiles.some(v => v > 0), 'the middle is still there');
});

test('state is small and rounded', () => {
  const g = make(4, 2); run(g, 20, {});
  const s = JSON.stringify(g.state());
  assert.ok(s.length < 420, `${s.length} bytes`);
  assert.ok(!/\d\.\d{3,}/.test(s), 'two decimals at most');
});

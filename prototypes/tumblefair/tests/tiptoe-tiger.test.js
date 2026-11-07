import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/tiptoe-tiger/sim.js';

const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 30 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  assert.equal(r.unit, meta.unit); for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
const fwd = { mx: 0, mz: -1, b: 0 };
// a careful player: walks only while the tiger sings, stops dead at the tell
const toBell = (g, pid) => { const b = g.bodies.get(pid), dx = RULES.bellX - b.x, dz = RULES.bellZ - b.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d, b: 0 }; };
const careful = (g, pid) => g.phase === 'sing' ? toBell(g, pid) : { mx: 0, mz: 0, b: 0 };

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: the clock ends it, everyone ties at 0 m`, () => {
  const g = make(n, n); let steps = 0;
  while (!g.over && steps < (meta.seconds + 5) / DT) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= (meta.seconds + 1) / DT, `${steps} steps`);
  const r = checkResult(g, n); assert.equal(r.order.length, 1);
  for (const pid of g.bodies.keys()) assert.equal(r.scores[pid], 0);
});

test('nobody can move before the first song; walking on regardless gets you roared back to the start line', () => {
  const g = make(2), [a] = g.bodies.keys(), A = g.bodies.get(a);
  for (let i = 0; i < (RULES.ready - 0.2) / DT; i++) tick(g, { [a]: fwd });
  assert.equal(A.z, RULES.startZ, 'frozen while getting ready');
  const ev = []; let i = 0;
  while (!ev.some(e => e.e === 'roar') && i++ < 400) ev.push(...tick(g, { [a]: fwd }));
  const roar = ev.find(e => e.e === 'roar'); assert.ok(roar && roar.pid === a, 'caught moving');
  assert.ok(ev.some(e => e.e === 'phase' && e.ph === 'tell'), 'there was a tell first');
  assert.ok(roar.z < RULES.startZ - 2, 'got somewhere first');
  for (let k = 0; k < RULES.flyTime / DT + 2; k++) tick(g);
  assert.equal(A.z, RULES.startZ); assert.equal(A.y, 0); assert.equal(A.flags & F.AIR, 0, 'landed');
  while (g.phase !== 'sing') tick(g);
  tick(g); assert.equal(A.flags & F.FROZEN, 0, 'free again once the tiger sings');
  assert.equal(g.state().cg[a], 1);
});

test('M4: one bell no longer ends the game — everyone goes back to the start and the first to 3 bells wins', () => {
  const g = make(3, 5), [a, b] = g.bodies.keys();
  const ev = []; let steps = 0, firstBellAt = -1;
  while (!g.over && steps++ < (meta.seconds + 3) / DT) {
    const e = tick(g, pid => pid === a ? careful(g, pid) : pid === b ? fwd : null); ev.push(...e);
    if (firstBellAt < 0 && e.some(x => x.e === 'bell')) {
      firstBellAt = steps; assert.ok(!g.over, 'the first bell does not end it');
      for (let k = 0; k < (RULES.ringPause + 0.2) / DT; k++) tick(g);
      for (const B of g.bodies.values()) assert.equal(B.z, RULES.startZ, 'everyone back on the start line');
    }
  }
  const bells = ev.filter(e => e.e === 'bell' && e.pid === a);
  assert.equal(bells.length, RULES.bells, 'rang 3 times'); assert.deepEqual(bells.map(e => e.n), [1, 2, 3]);
  assert.ok(steps * DT > 40, `a real game: ${(steps * DT).toFixed(1)} s, not over in 20`);
  assert.ok(!ev.some(e => e.e === 'roar' && e.pid === a), 'never caught');
  assert.ok(ev.some(e => e.e === 'roar' && e.pid === b), 'the reckless one was');
  const r = checkResult(g, 3); assert.deepEqual(r.order[0], [a]); assert.equal(r.scores[a], 3);
});

test('M4: a roared player waits on the start line until the tiger sings again (no walking on while it still looks)', () => {
  const g = make(1, 4), [a] = g.bodies.keys(), A = g.bodies.get(a); let steps = 0, landedInLook = 0;
  while (!g.over && steps++ < 60 / DT) {
    const ev = tick(g, { [a]: fwd });
    if (A.z === RULES.startZ && !(A.flags & F.AIR) && (g.phase === 'look' || g.phase === 'fake') && g.state().cg[a] > 0) {
      landedInLook++; const z0 = A.z; tick(g, { [a]: fwd }); if (g.phase === 'look') assert.equal(A.z, z0, 'held still');
    }
    if (ev.some(e => e.e === 'win')) break;
  }
  assert.ok(landedInLook > 0, 'it happened at least once');
});

test('M4: alone you race Pip, a computer player, who rings bells too and can be beaten', () => {
  const run = (difficulty, seed) => {
    const g = create({ seed, rng: makeRng(seed), players: [{ pid: 30, seat: 0, name: 'P0' }], difficulty }), [a] = g.bodies.keys(); let steps = 0;
    assert.ok(g.cpu, 'Pip is there'); assert.equal(g.init().cpu, 'Pip'); assert.ok(g.state().cpu, 'and drawn');
    while (!g.over && steps++ < (meta.seconds + 3) / DT) tick(g, pid => careful(g, pid));
    const r = checkResult(g, 1); assert.deepEqual(r.order, [[a]]);
    return { me: g.winner === a, pip: g.bellsOf('cpu') };
  };
  const easy = [1, 2, 3, 4, 5, 6].map(s => run('easy', s)), normal = [1, 2, 3, 4, 5, 6].map(s => run('normal', s));
  assert.ok(normal.some(x => x.pip > 0), 'Pip rings bells');
  assert.ok(easy.filter(x => x.me).length >= 4, 'easy Pip is beaten most of the time');
  assert.ok(normal.some(x => x.me) && normal.some(x => !x.me), 'normal Pip wins some and loses some');
});

test('the bot finishes a 2-player game by bells before the clock', () => {
  const g = make(2, 9); let steps = 0;
  while (!g.over && steps++ < (meta.seconds + 3) / DT) tick(g, pid => careful(g, pid));
  assert.ok(g.over); const r = checkResult(g, 2); assert.ok(Object.values(r.scores).some(v => v >= 1));
});

test('holding A (statue) while the tiger looks is safe even with the stick pushed', () => {
  const g = make(1, 7), [a] = g.bodies.keys(); let caught = false, steps = 0, looked = 0;
  while (!g.over && steps++ < 40 / DT) {
    const ph = g.phase; if (ph === 'look') looked++;
    const ev = tick(g, { [a]: ph === 'sing' ? fwd : { mx: 0, mz: -1, b: IN.A } });
    if (ev.some(e => e.e === 'roar' && e.pid === a)) caught = true;
  }
  assert.ok(looked > 10, 'the tiger looked'); assert.ok(!caught);
});

test('fake-outs happen across seeds, and moving during one is safe', () => {
  let fakes = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = make(1, seed), [a] = g.bodies.keys(); let steps = 0;
    while (!g.over && steps++ < 60 / DT) {
      const ph = g.phase; const ev = tick(g, { [a]: ph === 'fake' ? fwd : { mx: 0, mz: 0, b: 0 } });
      if (ph === 'fake') { assert.ok(!ev.some(e => e.e === 'roar' && e.pid === a), 'no roar in a fake'); }
      fakes += ev.filter(e => e.e === 'phase' && e.ph === 'fake').length;
    }
  }
  assert.ok(fakes >= 3, `${fakes} fake-outs`);
});

test('bells first, then distance; same seed same game', () => {
  const play = () => { const g = make(2, 11), [a, b] = g.bodies.keys(); const ev = []; let s = 0;
    while (!g.over && s++ < (meta.seconds + 3) / DT) ev.push(...tick(g, pid => pid === a ? careful(g, pid) : (g.phase === 'sing' && g.bodies.get(b).z > 4 ? fwd : null)));
    return { g, a, b, ev: JSON.stringify(ev) }; };
  const x = play(), y = play();
  assert.equal(x.ev, y.ev, 'deterministic');
  const r = checkResult(x.g, 2); assert.deepEqual(r.order, [[x.a], [x.b]]); assert.ok(r.scores[x.a] > r.scores[x.b]);
});

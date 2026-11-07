import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, makeLayout } from '../js/games/frosty-freeze-tag/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 50 + i, seat: i, name: 'P' + i })), difficulty, season: 'winter' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const untilPlay = g => { const ev = []; while (g.phase !== 'play' && !g.over) ev.push(...tick(g)); return ev; };
const place = (b, x, z) => { b.x = x; b.z = z; b.vx = b.vz = 0; };
const inBounds = (g, b) => Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd;
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0]);
  assert.equal(r.unit, meta.unit); return r;
}
// chase / flee / rescue bots for a whole match
function bots(g, i) {
  const st = g.state(), inp = {};
  for (const [pid, b] of g.bodies) {
    const ro = st.ro[pid];
    if (ro === 3) { inp[pid] = { mx: 0, mz: 0, b: 0 }; continue; }
    if (ro === 1 || ro === 2) {          // the Frost: chase the nearest free runner
      let best = null, bd = 1e9; for (const [q, c] of g.bodies) if (st.ro[q] === 0 || st.ro[q] === 4) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < bd) { bd = d; best = c; } }
      if (!best) { inp[pid] = { mx: 0, mz: 0, b: 0 }; continue; }
      const dx = best.x - b.x, dz = best.z - b.z, m = Math.hypot(dx, dz) || 1; inp[pid] = { mx: dx / m, mz: dz / m, b: bd < 2 && i % 10 === 0 ? IN.A : 0 }; continue;
    }
    // a runner: thaw a nearby statue if the Frost is not close, else flee
    let frost = null; for (const [q, c] of g.bodies) if (st.ro[q] === 1 || st.ro[q] === 2) frost = c;
    let statue = null, sd = 1e9; for (const [q, c] of g.bodies) if (st.ro[q] === 3) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < sd) { sd = d; statue = c; } }
    const fd = frost ? Math.hypot(frost.x - b.x, frost.z - b.z) : 99;
    let mx, mz;
    if (statue && fd > 3) { const dx = statue.x - b.x, dz = statue.z - b.z, m = Math.hypot(dx, dz) || 1; mx = sd > 0.8 ? dx / m : 0; mz = sd > 0.8 ? dz / m : 0; }
    else if (frost) { const dx = b.x - frost.x, dz = b.z - frost.z, m = Math.hypot(dx, dz) || 1; mx = dx / m - b.x * 0.06 + Math.sin(i * 0.05 + pid) * 0.5; mz = dz / m - b.z * 0.08 + Math.cos(i * 0.05 + pid) * 0.5; }
    else { mx = 0; mz = 0; }
    inp[pid] = { mx, mz, b: frost && fd < 1.6 && i % 12 === 0 ? IN.A : 0 };
  }
  return inp;
}
// solo: flee the CPU Frosts, and go thaw a snow pal when the coast is clear
function soloBot(g, me, i) {
  const b = g.bodies.get(me); let fx = 0, fz = 0, near = 99;
  for (const c of g.cpus) { const dx = b.x - c.body.x, dz = b.z - c.body.z, d = Math.hypot(dx, dz) || 1; near = Math.min(near, d); fx += dx / d / d; fz += dz / d / d; }
  let pal = null, pd = 1e9; for (const p of g.pals) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < pd) { pd = d; pal = p; } }
  if (pal && near > 3.2) { const dx = pal.x - b.x, dz = pal.z - b.z, m = Math.hypot(dx, dz) || 1; return { mx: pd > 0.6 ? dx / m : 0, mz: pd > 0.6 ? dz / m : 0, b: 0 }; }
  fx += -b.x * 0.05; fz += -b.z * 0.05; fx += Math.sin(i * 0.04) * 0.15;
  const m = Math.hypot(fx, fz) || 1; return { mx: fx / m, mz: fz / m, b: near < 1.5 && i % 10 === 0 ? IN.A : 0 };
}

test('a winter holiday game with the shape the room expects', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'arena');
  assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.equal(meta.card, 'card-frosty-freeze-tag');
});

test('the park is mirrored left-right, keeps the middle clear and comes from the seed', () => {
  for (let seed = 1; seed < 30; seed++) {
    const L = makeLayout(makeRng(seed)); assert.deepEqual(L, makeLayout(makeRng(seed)));
    for (const b of L.blocks) assert.ok(L.blocks.some(c => c.x === -b.x && c.z === b.z));
    for (const p of L.posts) assert.ok(L.posts.some(c => c.x === -p.x && c.z === p.z));
    for (const o of [...L.blocks, ...L.posts]) assert.ok(Math.hypot(o.x, o.z) > 2.2 && Math.abs(o.x) < meta.arena.hw && Math.abs(o.z) < meta.arena.hd);
  }
});

for (const n of [2, 3, 4]) test(`${n} players: ${n} rounds, everyone is the Frost once, bots freeze and thaw, the game ends in time`, () => {
  const g = make(n, 10 + n); const ev = []; let i = 0;
  while (!g.over) {
    ev.push(...tick(g, bots(g, i))); i++; assert.ok(i < meta.seconds / DT + 2, 'ends by itself');
    for (const b of g.bodies.values()) assert.ok(inBounds(g, b));
  }
  const rounds = ev.filter(e => e.e === 'round');
  assert.equal(rounds.length, n);
  assert.deepEqual(rounds.map(r => r.frost).sort(), [...g.bodies.keys()].sort(), 'each player is the Frost once');
  assert.ok(ev.some(e => e.e === 'freeze'), 'somebody froze');
  assert.ok(ev.some(e => e.e === 'thaw'), 'statues thaw');
  if (n === 4) assert.ok(ev.some(e => e.e === 'thaw' && e.by != null), 'a friend thawed somebody');
  assert.ok(ev.filter(e => e.e === 'roundEnd').every(e => e.why === 'time'), 'every round runs its whole clock');
  const total = [...g.bodies.keys()].reduce((s, pid) => s + g.stats(pid).freezes, 0); assert.equal(total, ev.filter(e => e.e === 'freeze').length);
  checkResult(g, n);
});

test('a touch freezes a runner solid; a free friend standing close for a second thaws them (+2) and they are safe for a moment', () => {
  const g = make(3, 4); untilPlay(g);
  const fid = g.firstFrostOf(1), [h1, h2] = [...g.bodies.keys()].filter(p => p !== fid), Fb = g.bodies.get(fid), H1 = g.bodies.get(h1), H2 = g.bodies.get(h2);
  run(g, RULES.count + 0.1);
  place(Fb, 0, 0); place(H1, 0.6, 0); place(H2, -6, 4);
  const ev = tick(g); const fz = ev.find(e => e.e === 'freeze'); assert.ok(fz); assert.equal(fz.pid, h1); assert.equal(fz.by, fid);
  assert.ok(H1.flags & F.FROZEN); assert.equal(g.state().ro[h1], 3);
  const x = H1.x; run(g, 0.5, { [h1]: { mx: 1, mz: 0, b: 0 } }); assert.equal(H1.x, x, 'a statue cannot move');
  place(Fb, -7, -4); place(H2, H1.x + 0.9, H1.z);
  const before = g.stats(h2).pts;
  const ev2 = run(g, RULES.thawTime + 0.2, { [fid]: { mx: 0, mz: 0, b: 0 } });
  const th = ev2.find(e => e.e === 'thaw'); assert.ok(th, 'thawed'); assert.equal(th.pid, h1); assert.equal(th.by, h2);
  assert.ok(!(H1.flags & F.FROZEN)); assert.equal(g.stats(h2).pts, before + RULES.thawPts); assert.equal(g.state().ro[h1], 4, 'safe for a moment');
  place(Fb, H1.x + 0.5, H1.z); assert.ok(!tick(g).some(e => e.e === 'freeze' && e.pid === h1), 'cannot be frozen again straight away');
});

test('a statue nobody rescues melts by itself; freezing every runner at once is a DEEP FREEZE (+4, once)', () => {
  const g = make(3, 4); untilPlay(g);
  const fid = g.firstFrostOf(1), [h1, h2] = [...g.bodies.keys()].filter(p => p !== fid), Fb = g.bodies.get(fid), H1 = g.bodies.get(h1), H2 = g.bodies.get(h2);
  run(g, RULES.count + 0.1);
  place(H1, 5, 3); place(H2, -5, 3); place(Fb, 5, 2.4);
  let ev = tick(g); assert.ok(ev.some(e => e.e === 'freeze' && e.pid === h1));
  const pts = g.stats(fid).pts;
  place(Fb, -5, 2.4); ev = tick(g); assert.ok(ev.some(e => e.e === 'freeze' && e.pid === h2));
  assert.ok(ev.some(e => e.e === 'deep' && e.by === fid)); assert.equal(g.stats(fid).pts, pts + RULES.freezePts + RULES.allPts);
  place(Fb, 0, -5);
  ev = run(g, RULES.selfThaw[3] + 0.2, { [fid]: { mx: 0, mz: 0, b: 0 } });
  assert.equal(ev.filter(e => e.e === 'deep').length, 0, 'only once');
  const melts = ev.filter(e => e.e === 'thaw' && e.by == null).map(e => e.pid).sort(); assert.deepEqual(melts, [h1, h2].sort());
  assert.ok(!(H1.flags & F.FROZEN) && !(H2.flags & F.FROZEN));
});

test('the Frost counts before it can move; frost breath slows runners close by', () => {
  const g = make(3, 7); untilPlay(g);
  const fid = g.firstFrostOf(1), hid = [...g.bodies.keys()].find(p => p !== fid), Fb = g.bodies.get(fid), H = g.bodies.get(hid);
  assert.ok(Fb.flags & F.FROZEN); assert.ok(Fb.flags & F.BOOST, 'the Frost is a little faster');
  run(g, 1, { [fid]: { mx: 1, mz: 0, b: 0 } }); assert.equal(Fb.x, 0, 'still counting');
  run(g, RULES.count);
  place(Fb, 0, 0); place(H, 2, 0);
  const ev = tick(g, { [fid]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'breath')); assert.ok(H.flags & F.SLOW);
  run(g, RULES.breathSlow + 0.1, { [hid]: { mx: 1, mz: 0, b: 0 } }); assert.ok(!(H.flags & F.SLOW), 'wears off');
});

test('two players standing still: the runner survives every round, so it is a fair tie', () => {
  const g = make(2, 5); while (!g.over) tick(g);
  const r = checkResult(g, 2); assert.equal(r.order.length, 1);
});

test('solo: a CPU Frost catches an idle player three times and it ends; a bot that flees and thaws pals does much better', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const idle = make(1, 6, diff), [me] = idle.bodies.keys(); const ev = [];
    while (!idle.over) { ev.push(...tick(idle)); for (const c of idle.cpus) assert.ok(inBounds(idle, c.body)); }
    assert.deepEqual(ev.filter(e => e.e === 'caught').map(e => e.lives), [2, 1, 0], `${diff}: idle got caught three times`);
    const g = make(1, 6, diff); let i = 0; const ev2 = [];
    while (!g.over) { ev2.push(...tick(g, { [me]: soloBot(g, me, i) })); i++; assert.ok(inBounds(g, g.bodies.get(me))); }
    const s = g.result().scores[me], si = idle.result().scores[me];
    assert.ok(s > si * 2, `${diff}: bot ${s} vs idle ${si}`);
    assert.ok(ev2.some(e => e.e === 'thaw' && e.pal), `${diff}: thawed a pal`);
    assert.ok(ev2.some(e => e.e === 'cpu'));
    assert.deepEqual(g.result().order, [[me]]);
  }
});

test('same seed, same inputs: same game', () => {
  const play = () => { const g = make(4, 12); let i = 0; while (!g.over) { const inp = {}; for (const pid of g.bodies.keys()) inp[pid] = { mx: Math.sin(i * 0.03 + pid), mz: Math.cos(i * 0.05 + pid), b: i % 13 === 0 ? IN.A : 0 }; tick(g, inp); i++; } return JSON.stringify(g.result()); };
  assert.equal(play(), play());
  const solo = () => { const g = make(1, 12); let i = 0; while (!g.over) { tick(g, { 50: soloBot(g, 50, i) }); i++; } return JSON.stringify(g.result()); };
  assert.equal(solo(), solo());
});

test('"Rival when alone" off: no CPU Frost ever comes; the snow pals are still there to thaw and the clock ends it', () => {
  const g = create({ seed: 6, rng: makeRng(6), players: [{ pid: 50, seat: 0, name: 'P' }], difficulty: 'normal', rivals: false });
  const ev = []; let i = 0; while (!g.over) { ev.push(...tick(g, { 50: soloBot(g, 50, i) })); i++; }
  assert.ok(!ev.some(e => e.e === 'cpu' || e.e === 'caught')); assert.ok(ev.some(e => e.e === 'thaw' && e.pal)); assert.deepEqual(g.result().order, [[50]]);
});

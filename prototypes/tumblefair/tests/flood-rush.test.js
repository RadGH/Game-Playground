import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeLayout, makeSchedule, waterAt, groundAt, supportAt, solidFor, floodBot, RULES } from '../js/games/flood-rush/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
function run(g, drive, max = meta.seconds + 3) {
  let t = 0, k = 0; const ev = [];
  while (!g.over && t < max) { for (const pid of g.bodies.keys()) g.input(pid, drive(pid, k)); g.step(DT); g.state(); ev.push(...g.events.splice(0)); t += DT; k++; }
  return { t, ev };
}
const idle = () => ({ mx: 0, mz: 0, b: 0 });
const shape = (g, n) => { const r = g.result(), all = r.order.flat(); assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, 'points'); return r; };

test('the fairground: hills apart, every stall has a crate against it, planks join hilltops, nothing outside', () => {
  for (let s = 1; s < 50; s++) {
    const L = makeLayout(makeRng(s));
    assert.ok(L.hills.length >= 4, `seed ${s}: ${L.hills.length} hills`);
    const stalls = L.boxes.filter(o => o.k === 'stall');
    assert.ok(stalls.length >= 2, `seed ${s}: ${stalls.length} stalls`);
    for (const st of stalls) {
      const crate = L.boxes.find(o => o.k === 'crate' && Math.abs(o.x - st.x) <= st.hw + o.hw + 0.2 && Math.abs(o.z - st.z) <= st.hd + o.hd + 0.2);
      assert.ok(crate, 'a crate to climb on'); assert.ok(st.top - crate.top <= RULES.jumpV ** 2 / (2 * RULES.grav) + RULES.step, 'a jump from the crate reaches the roof');
    }
    for (const o of L.boxes) assert.ok(Math.abs(o.x) + o.hw < meta.arena.hw && Math.abs(o.z) + o.hd < meta.arena.hd);
    for (const p of L.planks) assert.ok(p.ah > 0.5 && p.bh > 0.5, 'a plank rests on two hills');
  }
});

test('the water rises in stages, holds between them, and the top stage covers every hilltop but not every roof', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const S = makeSchedule(d);
    assert.equal(S.length, RULES.stages);
    let prev = -1; for (let t = 0; t < 70; t += 0.25) { const w = waterAt(S, t); assert.ok(w >= prev - 1e-9); prev = w; }
    assert.equal(waterAt(S, S[1].warn - 0.1), S[0].to, 'holding still between stages');
    assert.equal(waterAt(S, 200), RULES.top[d]);
  }
  assert.ok(RULES.hold.easy > RULES.hold.hard && RULES.top.easy < RULES.top.hard);
  for (let s = 1; s < 30; s++) { const L = makeLayout(makeRng(s)); assert.ok(Math.max(...L.hills.map(H => H.h)) < RULES.top.normal, 'no hill is safe on its own'); }
});

test('crates are walls until you jump: A gets you onto a crate, then from the crate onto the stall roof', () => {
  const g = mk(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a), L = g._L;
  const st = L.boxes.find(o => o.k === 'stall'), cr = L.boxes.find(o => o.k === 'crate' && Math.abs(o.x - st.x) <= st.hw + o.hw + 0.2 && Math.abs(o.z - st.z) <= st.hd + o.hd + 0.2);
  // stand next to the crate on the far side from the stall
  const ux = Math.sign(cr.x - st.x), uz = Math.sign(cr.z - st.z);
  A.x = cr.x + ux * (cr.hw + 0.7); A.z = cr.z + uz * (cr.hd + 0.7); A.y = groundAt(L.hills, A.x, A.z);
  assert.ok(solidFor(L.boxes, A.y).some(o => o.x === cr.x && o.z === cr.z), 'the crate is a wall for feet on the ground');
  const toward = (o, b) => { const dx = o.x - A.x, dz = o.z - A.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d, b }; };
  for (let i = 0; i < 10; i++) { g.input(a, toward(cr, 0)); g.step(DT); }
  assert.ok(A.y < cr.top - 0.3, 'walking does not get you up');
  for (let i = 0; i < 24; i++) { g.input(a, toward(cr, i === 0 ? IN.A : 0)); g.step(DT); }
  for (let i = 0; i < 6; i++) { g.input(a, { mx: 0, mz: 0, b: 0 }); g.step(DT); }
  assert.ok(Math.abs(A.y - cr.top) < 0.05, `on the crate (y ${A.y}, top ${cr.top})`);
  for (let i = 0; i < 26; i++) { g.input(a, toward(st, i === 2 ? IN.A : 0)); g.step(DT); }
  for (let i = 0; i < 8; i++) { g.input(a, toward(st, 0)); g.step(DT); }
  assert.ok(Math.abs(A.y - st.top) < 0.05, `on the roof (y ${A.y}, top ${st.top})`);
});

test('water over your knees sweeps you away; wading slows you', () => {
  const g = mk(2, 4), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), Bb = g.bodies.get(b), L = g._L;
  const st = L.boxes.find(o => o.k === 'stall'); A.x = st.x; A.z = st.z; A.y = st.top;
  const S = g._sched;
  const { ev } = run(g, idle, S[1].done + 0.2);
  assert.ok(ev.some(e => e.e === 'warn'), 'a warning first');
  assert.ok(ev.some(e => e.e === 'swept' && e.pid === b), 'the one on the low ground is swept away');
  assert.ok(Bb.flags & F.OUT); assert.ok(!g._P.get(a).out, 'the one on the roof is dry');
  assert.ok(g.over || ev.some(e => e.e === 'end'), 'one dry player left: it ends');
  const r = shape(g, 2); assert.deepEqual(r.order[0], [a]);
  assert.ok(r.scores[a] >= RULES.pts.last, 'the last one dry gets the bonus');
  const w = mk(1, 4), [p] = [...w.bodies.keys()], P = w.bodies.get(p);
  P.x = 9; P.z = 7; P.y = 0; w._P.get(p);
  for (let i = 0; i < (S[0].done - 0.6) / DT; i++) { w.input(p, idle()); w.step(DT); }
  if (w._level > P.y + RULES.wade && !w._P.get(p).out) { w.input(p, { mx: -1, mz: 0, b: 0 }); assert.ok(P.flags & F.SLOW, 'wading = slow'); }
});

test('B at the end of a plank knocks it down; B in the open shoves the player in front', () => {
  for (let s = 1; s < 20; s++) {
    const g = mk(2, s), [a] = [...g.bodies.keys()], A = g.bodies.get(a), pl = g._L.planks[0]; if (!pl) continue;
    A.x = pl.ax; A.z = pl.az; A.y = supportAt(g._L, A.x, A.z, 9);
    g.input(a, { mx: 0, mz: 0, b: IN.B }); g.step(DT);
    assert.equal(pl.up, false); assert.ok(g.state().pk.includes(pl.id)); assert.ok(g.events.some(e => e.e === 'plank'));
    break;
  }
  const g = mk(2, 7), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), Bb = g.bodies.get(b);
  for (const pl of g._L.planks) pl.up = false;
  A.x = -9; A.z = -7; A.yaw = 0; Bb.x = -9; Bb.z = -6; A.y = Bb.y = 0;
  g.input(a, { mx: 0, mz: 0, b: IN.B }); g.input(b, idle()); g.step(DT);
  assert.ok(Bb.flags & F.STUN); assert.ok(Bb.vz > 3, 'sent away');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game of sensible bots ends by itself, every pid once, small state`, () => {
  const g = mk(n, 20 + n), { t, ev } = run(g, (pid, k) => floodBot(g, pid, pid === 1 ? 1 : 0.3, k));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = shape(g, n);
  for (const s of Object.values(r.scores)) assert.ok(s >= 0 && s < 200);
  assert.ok(ev.some(e => e.e === 'warn'));
  for (const [pid, b] of g.bodies) if (!g._P.get(pid).out) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  assert.ok(JSON.stringify(g.state()).length < 400, `small state (${JSON.stringify(g.state()).length})`);
  assert.ok(JSON.stringify(g.init()).length < 4000);
  if (n === 1) assert.ok(r.medal >= 1, `the good bot alone scored ${r.scores[1]}`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: climbing to a roof early beats waiting on a hill`, () => {
  let wins = 0, games = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = mk(2, seed, d); run(g, (pid, k) => floodBot(g, pid, pid === 1 ? 1 : 0, k));
    const r = g.result(); games++; if (r.order[0].length === 1 && r.order[0][0] === 1) wins++;
  }
  assert.ok(wins >= games - 1, `${d}: the climber won ${wins} of ${games}`);
});

test('same seed and presses = same match; the meta reads right', () => {
  const once = () => { const h = mk(3, 13); run(h, (pid, k) => floodBot(h, pid, pid / 3, k)); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

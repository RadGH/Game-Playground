import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES } from '../js/games/bat-swarm/sim.js';
import { GAMES, eligible } from '../js/games/index.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const place = (b, x, z) => { b.x = x; b.z = z; b.vx = b.vz = 0; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
const inside = (x, z, [rx, rz, hw, hd], m = 0.7) => Math.abs(x - rx) < hw + m && Math.abs(z - rz) < hd + m;
/** Walks to the nearest sweet that is not in a stripe; if standing in a stripe, steps out of it the short way. */
function collector(g, pid) {
  const b = g.bodies.get(pid), rects = g.waves.flatMap(w => w.rects);
  const bad = rects.find(r => inside(b.x, b.z, r));
  if (bad) {
    const [rx, rz, hw, hd] = bad, ex = hw - Math.abs(b.x - rx), ez = hd - Math.abs(b.z - rz);
    // leave across the stripe (the short way); a wall's stripes run the full width, so this finds the gap row
    return ez <= ex ? { mx: 0, mz: Math.sign(b.z - rz) || 1, b: 0 } : { mx: Math.sign(b.x - rx) || 1, mz: 0, b: 0 };
  }
  let best = null, bd = 99;
  for (const c of g.candy) { if (rects.some(r => inside(c.x, c.z, r, 0.4))) continue; const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < bd) { bd = d; best = c; } }
  if (!best) return { mx: 0, mz: 0, b: 0 };
  const dx = best.x - b.x, dz = best.z - b.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d, b: 0 };
}

test('a Halloween-only game: offered only in the season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(2, [], 'halloween').includes('bat-swarm')); assert.ok(!eligible(2, [], null).includes('bat-swarm'));
  assert.ok(GAMES['bat-swarm']);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) standing still: the clock ends it; nobody has candy`, () => {
  const g = make(n, n); g.init();
  let steps = 0; const ev = []; while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g)); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.ok(ev.filter(e => e.e === 'warn').length >= 8, 'waves keep coming'); assert.ok(ev.some(e => e.e === 'burst'));
});

test('walking over candy grabs it (after it lands); a lollipop is 3', () => {
  const g = make(1, 5), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  run(g, 1.5); g.candy.length = 0;
  g.candy.push({ id: 900, x: 3, z: 3, kind: 0, wait: 0 }, { id: 901, x: -3, z: 3, kind: 1, wait: 0 }, { id: 902, x: 3, z: -3, kind: 0, wait: 5 });
  place(A, 3, 3); let ev = tick(g); assert.ok(ev.some(e => e.e === 'grab' && e.id === 900 && e.add === 1));
  place(A, -3, 3); ev = tick(g); assert.ok(ev.some(e => e.e === 'grab' && e.id === 901 && e.add === RULES.bigPts));
  place(A, 3, -3); ev = tick(g); assert.ok(!ev.some(e => e.e === 'grab'), 'still falling');
  assert.equal(g.state().sc[a], 1 + RULES.bigPts);
});

test('every wave is warned before the bats fly; a bat bump dazes you and spills candy for anyone', () => {
  const g = make(2, 7), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a);
  let warnAt = -1, swoopAt = -1;
  for (let i = 0; i < 200 && swoopAt < 0; i++) { const ev = tick(g); if (warnAt < 0 && ev.some(e => e.e === 'warn')) warnAt = i; if (ev.some(e => e.e === 'swoop')) swoopAt = i; }
  assert.ok(warnAt >= 0 && swoopAt > warnAt); assert.ok((swoopAt - warnAt) * DT >= RULES.warn.normal - 0.06, 'a full warning');
  // give a candy, stand in a bat's path
  const before = g.state(); void before;
  g.candy.push({ id: 990, x: A.x, z: A.z, kind: 1, wait: 0 }); tick(g); assert.equal(g.state().sc[a], 3);
  const bat = g.bats[0], at = () => (bat.vx ? [3, bat.z] : [bat.x, 3]);   // in its path (clear of the piñata post)
  place(A, ...at());
  let bump = null;
  for (let i = 0; i < 40 && !bump; i++) { place(A, ...at()); bump = tick(g).find(e => e.e === 'bump' && e.pid === a); }
  assert.ok(bump, 'bumped'); assert.equal(bump.lose, RULES.spill); assert.equal(g.state().sc[a], 1);
  assert.ok(A.flags & F.STUN); assert.ok(A.flags & F.GHOST);
  assert.equal(g.candy.filter(c => bump.ids.includes(c.id)).length, 2, 'spilled on the ground'); void b;
  run(g, 0.3); assert.ok(!g.events.some(e => e.e === 'bump' && e.pid === a), 'safe for a moment');
});

test('the dash is a short straight burst with a cooldown', () => {
  const g = make(1, 3), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  place(A, -4, 0);
  const ev = tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'dash')); assert.ok(A.vx > 8);
  assert.ok(!run(g, 0.6, i => ({ [a]: { mx: 1, mz: 0, b: i % 2 ? IN.A : 0 } })).some(e => e.e === 'dash'), 'cooling down');
});

test('an idle player loses to a collector', () => {
  const g = make(2, 4), [idle, act] = [...g.bodies.keys()];
  const ev = run(g, meta.seconds + 1, () => ({ [act]: collector(g, act) }));
  const r = checkResult(g, 2);
  assert.deepEqual(r.order, [[act], [idle]]); assert.ok(r.scores[act] >= 15, `${r.scores[act]} candy`);
  const hits = ev.filter(e => e.e === 'bump' && e.pid === act).length; assert.ok(hits <= 6, `the collector dodged most waves (${hits} bumps)`);
});

test('solo: medals, and every difficulty plays; ties share a place', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(1, 11, d), [a] = [...g.bodies.keys()], init = g.init();
    assert.equal(init.medals.length, 3);
    run(g, meta.seconds + 1, () => ({ [a]: collector(g, a) }));
    const r = checkResult(g, 1); assert.ok(r.scores[a] >= init.medals[0], `${d}: ${r.scores[a]} vs bronze ${init.medals[0]}`);
  }
  const g = make(3, 2); run(g, meta.seconds + 1); assert.equal(checkResult(g, 3).order.length, 1);
});

test('state is small and rounded', () => {
  const g = make(4, 2); run(g, 12, () => Object.fromEntries([...g.bodies.keys()].map(p => [p, collector(g, p)])));
  const s = JSON.stringify(g.state()); assert.ok(s.length < 1200, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

test('round 12: every formation on every difficulty turns up, stays inside the courtyard, and never flies more bats than the view draws (140)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const seen = new Set();
    for (let seed = 1; seed < 40 && seen.size < RULES.kinds[d].length; seed++) for (const n of [1, 2, 3, 4]) {
      const g = make(n, seed * 7 + n, d); let i = 0;
      while (!g.over && i++ < meta.seconds / DT + 5) {
        const inp = {}; for (const pid of g.bodies.keys()) inp[pid] = collector(g, pid);
        for (const e of tick(g, inp)) if (e.e === 'warn') {
          seen.add(e.kind); const w = g.waves.find(x => x.id === e.id);
          for (const [rx, rz, rw, rd] of w.rects) { assert.ok(Math.abs(rx) + rw <= meta.arena.hw + 1e-6 && Math.abs(rz) + rd <= meta.arena.hd + 1e-6, `${e.kind} rect inside`); assert.ok(rw > 0 && rd > 0); }
          assert.ok(w.bats.length > 0 && w.bats.length <= 60, `${e.kind}: ${w.bats.length} bats`);
        }
        assert.ok(g.bats.length <= 140, `${g.bats.length} bats at once`);
      }
      checkResult(g, n);
    }
    assert.deepEqual([...seen].sort(), [...RULES.kinds[d]].sort(), d);
  }
});

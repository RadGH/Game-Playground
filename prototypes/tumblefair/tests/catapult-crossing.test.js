// Catapult Crossing: the staircase, holes that always leave a way down, hops, boulders, falls, going home, the turn
// order at the catapult, scoring and the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, COLS, ROWS, S, HW, FZ0, FZ1, GOAL_Z, tileAt, tileXZ, floorY, holesFor, pathExists } from '../js/games/catapult-crossing/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 40 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
const toPlay = g => run(g, RULES.ready + DT, {});
const runnerOf = g => [...g.bodies.keys()].find(pid => pid !== g.cat);
const solidAll = g => g.tiles.forEach(t => { t.st = 0; t.c = 0; });

test('the staircase: ledges solid, every row a step lower, tiles map to their own centres', () => {
  assert.equal(tileAt(0, FZ0 - 1), -1); assert.equal(tileAt(0, FZ1 + 1), -1); assert.equal(tileAt(HW + 1, 0), -2);
  for (let i = 0; i < COLS * ROWS; i++) { const [x, z] = tileXZ(i); assert.equal(tileAt(x, z), i); }
  assert.equal(floorY(FZ0 - 1), 0);
  for (let r = 0; r < ROWS; r++) assert.ok(floorY(FZ0 + r * S + 0.1) < floorY(FZ0 + r * S - 0.1) || r === 0 && floorY(FZ0 + 0.1) < 0);
  assert.ok(floorY(FZ1 + 1) < floorY(FZ1 - 0.1));
});

test('starting holes always leave a way from the top row to the bottom row, at every difficulty', () => {
  const rng = makeRng(17);
  for (let i = 0; i < 200; i++) { const gone = holesFor(rng, RULES.holes.hard); assert.equal(gone.size, RULES.holes.hard); assert.ok(pathExists(j => !gone.has(j))); }
  assert.equal(pathExists(j => Math.floor(j / COLS) !== 5), false, 'a missing row blocks the way');
});

test('everyone takes one turn at the catapult; runners wait on the start ledge, then go', () => {
  const g = make(3), seen = [];
  for (let r = 0; r < 3; r++) {
    assert.equal(g.round, r); seen.push(g.cat);
    for (const pid of g.bodies.keys()) if (pid !== g.cat) { const b = g.bodies.get(pid); assert.ok(b.z < FZ0); assert.ok(b.flags & F.FROZEN); }
    assert.ok(g.bodies.get(g.cat).flags & F.GHOST);
    toPlay(g);
    for (const pid of g.bodies.keys()) if (pid !== g.cat) assert.ok(!(g.bodies.get(pid).flags & F.FROZEN));
    run(g, RULES.round.normal + RULES.after + DT, {});
  }
  assert.deepEqual([...seen].sort(), [...g.bodies.keys()].sort());
  assert.ok(g.over);
});

test('walking down a whole staircase reaches home: 5 points + 2 for the first one home; the runner steps off the field', () => {
  const g = make(2); solidAll(g); toPlay(g);
  const pid = runnerOf(g); let home = null;
  for (let i = 0; i < 10 / DT && !home; i++) home = tick(g, { [pid]: { mx: 0, mz: 1, b: 0 } }).find(e => e.e === 'home');
  assert.ok(home, 'reached the bottom'); assert.equal(home.add, RULES.pts.home + RULES.pts.first);
  const b = g.bodies.get(pid); assert.ok(b.z > GOAL_Z && b.flags & F.FROZEN); assert.ok(Math.abs(b.y - floorY(b.z)) < 1e-9);
});

test('walking onto a missing block falls into the pit (and pays the catapult 3); a hop clears one missing block', () => {
  let g = make(2); solidAll(g); toPlay(g);
  let pid = runnerOf(g), cat = g.cat;
  const b = g.bodies.get(pid); b.x = 0; g.tiles[tileAt(0, FZ0 + S * 2.5)].st = 2;
  const ev = run(g, 4, { [pid]: { mx: 0, mz: 1, b: 0 } });
  assert.ok(ev.some(e => e.e === 'fall' && e.pid === pid));
  assert.equal(g.state().sc[cat], RULES.pts.catch);
  // the same walk, hopping at the near edge of the gap
  g = make(2); solidAll(g); toPlay(g); pid = runnerOf(g);
  const c = g.bodies.get(pid); c.x = 0; const gap = tileAt(0, FZ0 + S * 2.5); g.tiles[gap].st = 2;
  const edge = FZ0 + S * 2, ev2 = run(g, 8, () => ({ [pid]: { mx: 0, mz: 1, b: c.z > edge - 0.5 && c.z < edge ? IN.A : 0 } }));
  assert.ok(!ev2.some(e => e.e === 'fall'), 'hopped the gap'); assert.ok(ev2.some(e => e.e === 'home' && e.pid === pid));
});

test('a boulder lands after its flight, smashes the block (it shakes, then drops) and knocks a runner near it', () => {
  const g = make(2); solidAll(g); toPlay(g);
  const pid = runnerOf(g), cat = g.cat, rb = g.bodies.get(pid), [x, z] = tileXZ(3 * COLS + 3);
  rb.x = x + 0.5; rb.z = z; g.bodies.get(cat).x = x; g.bodies.get(cat).z = z;
  let ev = tick(g, { [cat]: { mx: 0, mz: 0, b: IN.A } });
  const f = ev.find(e => e.e === 'fire'); assert.ok(f); assert.equal(f.t, RULES.flight.normal);
  ev = tick(g, { [cat]: { mx: 0, mz: 0, b: IN.A } });                  // held: no second boulder
  assert.ok(!ev.some(e => e.e === 'fire'));
  ev = run(g, RULES.flight.normal, { [cat]: { mx: 0, mz: 0, b: 0 } });
  const land = ev.find(e => e.e === 'land'); assert.ok(land); assert.deepEqual(land.hit, [pid]);
  assert.equal(g.state().t[3 * COLS + 3], ev.some(e => e.e === 'drop') ? 'x' : '1');
  ev = run(g, RULES.crack + 0.1, {});
  assert.equal(g.state().t[3 * COLS + 3], 'x');
});

test('reload: one boulder per reload; the big boulder smashes a plus of five and has its own longer reload', () => {
  const g = make(2); solidAll(g); toPlay(g);
  const cat = g.cat, cb = g.bodies.get(cat), [x, z] = tileXZ(5 * COLS + 3); cb.x = x; cb.z = z;
  let fires = 0; for (let i = 0; i < 1.2 / DT; i++) fires += tick(g, { [cat]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } }).filter(e => e.e === 'fire').length;
  assert.equal(fires, 2, 'one now, one after a 0.95 s reload');
  const g2 = make(2); solidAll(g2); toPlay(g2);
  const c2 = g2.cat, b2 = g2.bodies.get(c2); b2.x = x; b2.z = z;
  const ev = tick(g2, { [c2]: { mx: 0, mz: 0, b: IN.B } }); assert.equal(ev.find(e => e.e === 'fire').big, 1);
  run(g2, RULES.flight.normal + DT, {});
  const t = g2.state().t; for (const i of [5 * COLS + 3, 5 * COLS + 2, 5 * COLS + 4, 4 * COLS + 3, 6 * COLS + 3]) assert.notEqual(t[i], '0', `tile ${i}`);
  run(g2, RULES.reload.normal + 0.1, {});
  const again = tick(g2, { [c2]: { mx: 0, mz: 0, b: IN.B } }); assert.ok(!again.some(e => e.e === 'fire'), 'big shot still reloading');
});

test('the catapult may fire during the Get set count; runners cannot move then', () => {
  const g = make(2), cat = g.cat, pid = runnerOf(g), z0 = g.bodies.get(pid).z;
  const ev = run(g, 1.5, i => ({ [cat]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 }, [pid]: { mx: 0, mz: 1, b: i % 2 ? IN.A : 0 } }));
  assert.ok(ev.some(e => e.e === 'fire')); assert.equal(g.bodies.get(pid).z, z0); assert.ok(!ev.some(e => e.e === 'hop'));
});

test('solo: three crossings with the fair\'s own catapult firing at you; every player count ends with a whole result', () => {
  const g = make(1, 8); assert.equal(g.init().rounds, 3); assert.equal(g.cat, null);
  const ev = run(g, meta.seconds + 3, {});
  assert.ok(ev.filter(e => e.e === 'fire').length > 5); assert.ok(g.over);
  for (let n = 1; n <= 4; n++) {
    const h = make(n, n + 20); run(h, meta.seconds + 3, () => Object.fromEntries([...h.bodies.keys()].map(pid => [pid, { mx: 0, mz: 1, b: 0 }])));
    assert.ok(h.over, `n=${n} ended`);
    const r = h.result(); assert.equal(r.order.flat().length, n); for (const pid of h.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  }
});

test('a runner still on the blocks at the bell gets 1; bodies never leave the arena', () => {
  const g = make(2); solidAll(g); toPlay(g);
  const pid = runnerOf(g), ev = run(g, RULES.round.normal + 0.2, { [pid]: { mx: 1, mz: 0, b: 0 } });
  assert.ok(ev.some(e => e.e === 'alive' && e.pid === pid));
  for (const b of g.bodies.values()) { assert.ok(Math.abs(b.x) <= HW + 1e-6); assert.ok(Math.abs(b.z) <= meta.arena.hd + 1e-6); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT, stepBody } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeTrack, handAt, gateLit, RULES, TRACKS, VARIANTS } from '../js/games/coffin-cart-rally/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 30 + i, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); const ev = g.events.splice(0); g.state(); return ev;
}
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, inputs)); return ev; };
/** Steer at the centre line a few samples ahead; a careful driver also hops the hands it is about to roll over. */
const driver = (g, pid, { hop = true, lat = 0 } = {}) => {
  const r = g.racers.get(pid), b = g.bodies.get(pid), [x, z] = g.track.at(r.k + 4, lat), mx = x - b.x, mz = z - b.z, m = Math.hypot(mx, mz) || 1;
  return { mx: mx / m, mz: mz / m, b: hop && g.handAhead(pid) ? IN.A : 0 };
};
const skipCountdown = g => run(g, RULES.countdown + 0.05);
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort(), 'every player exactly once');
  assert.equal(r.unit, meta.unit); return r;
}

test('a Halloween holiday game: offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id));
  assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.equal(meta.controls.a, 'Hop'); assert.equal(meta.controls.b, 'Lid slam');
});

test('every crypt (4 layouts x mirror x direction): corridors never overlap, laps in range, cracks and gates on the track', () => {
  assert.equal(VARIANTS, TRACKS.length * 4);
  for (let v = 0; v < VARIANTS; v++) for (const d of ['easy', 'normal', 'hard']) {
    const t = makeTrack(v, d), { cx, cz, N, L } = t.loop;
    if (d === 'normal') for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      let k = Math.abs(i - j); k = Math.min(k, N - k); if (k * L / N < 9) continue;
      assert.ok(Math.hypot(cx[i] - cx[j], cz[i] - cz[j]) >= 2 * RULES.W + 0.5, `variant ${v}: samples ${i}, ${j} too close`);
    }
    assert.ok(t.laps >= RULES.minLaps && t.laps <= RULES.maxLaps);
    assert.equal(t.spots.length, RULES.spotsFor[d], `${d}: crack count`);
    for (const s of t.spots) assert.ok(Math.abs(s.lat) < RULES.W, 'a crack is on the floor');
    assert.equal(t.gates.length, 2);
    for (const s of t.segs) assert.ok(Math.abs(s.ax) <= t.hw && Math.abs(s.az) <= t.hd);
  }
});

test('a crack has a steady beat: glow, then the hand, then quiet', () => {
  const P = 2.8;
  assert.equal(handAt(0, P, -1), 0, 'nothing before GO');
  assert.equal(handAt(0, P, 0.1), 1); assert.equal(handAt(0, P, RULES.warn + 0.1), 2); assert.equal(handAt(0, P, RULES.warn + RULES.up + 0.1), 0);
  for (let t = 0; t < 10; t += 0.07) assert.equal(handAt(0.4, P, t), handAt(0.4, P, t + P), 'repeats every period');
});

test('a hand that is up grabs a cart on the ground; a hopping cart sails over it', () => {
  for (const hop of [false, true]) {
    const g = make(2, 8), [a] = g.bodies.keys(); skipCountdown(g);
    const s = g.spots[0], P = g.period, r = g.racers.get(a), b = g.bodies.get(a);
    // wait until that crack's hand is about to come up, then park the cart on it
    while (handAt(s.ph, P, g.race + DT) !== 2) tick(g);
    b.x = s.x; b.z = s.z; b.vx = b.vz = 0; r.k = s.k;
    if (hop) { r.hop = RULES.hopTime; r.b.flags |= F.AIR; }
    const ev = tick(g);
    const grab = ev.find(e => e.e === 'grab' && e.id === a);
    if (hop) assert.ok(!grab, 'in the air: not grabbed'); else { assert.ok(grab, 'grabbed'); assert.ok(b.flags & F.STUN, 'spinning'); }
  }
});

test('a candle gate boosts whoever rolls through it while it is lit, and nobody while it is out', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const g = make(2, seed); skipCountdown(g);
    let i = 0, lit = 0;
    while (!g.over && i++ < 1200) {
      const before = new Map([...g.racers.values()].map(r => [r.id, r.prog]));
      const ev = tick(g, pid => driver(g, pid));
      for (const e of ev.filter(x => x.e === 'gate')) { assert.ok(gateLit(g.gates[e.g].ph, g.race - DT) || gateLit(g.gates[e.g].ph, g.race), 'only while lit'); assert.ok(g.racers.get(e.id).b.flags & F.BOOST); lit++; }
    }
    assert.ok(lit >= 2, `seed ${seed}: boosts happen (${lit})`);
  }
  for (let t = 0; t < 8; t += 0.1) assert.equal(gateLit(0.3, t), gateLit(0.3, t + RULES.gatePeriod));
});

test('B = lid slam spins out the cart right beside you, then waits for its cool-down', () => {
  const g = make(2, 6), [a, b] = g.bodies.keys(); skipCountdown(g);
  const A = g.bodies.get(a), B = g.bodies.get(b);
  B.x = A.x + 1.0; B.z = A.z; B.vx = B.vz = 0;
  let ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  const slam = ev.find(e => e.e === 'slam'); assert.ok(slam); assert.deepEqual(slam.hit, [b]);
  assert.ok(B.flags & F.STUN);
  tick(g); run(g, RULES.slamSpin + 0.1);
  B.x = A.x + 1.0; B.z = A.z;
  ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.B } });
  assert.ok(!ev.some(e => e.e === 'slam'), 'still cooling down');
});

for (const n of [1, 2, 3, 4]) for (const d of ['easy', 'normal', 'hard']) test(`${n} player(s), ${d}: a whole race finishes in time, nobody leaves the crypt`, () => {
  const g = make(n, 10 + n, d); let steps = 0;
  const ev = [];
  while (!g.over) {
    ev.push(...tick(g, pid => driver(g, pid))); steps++;
    assert.ok(steps <= meta.seconds / DT + 1, 'ends by itself');
    for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= g.track.hw + 0.01 && Math.abs(b.z) <= g.track.hd + 0.01);
  }
  assert.ok(ev.some(e => e.e === 'go'));
  const r = checkResult(g, n);
  assert.ok(ev.filter(e => e.e === 'fin').length >= 1, 'somebody finished');
  if (n === 1) assert.ok(g.racers.size === 3, 'two CPU carts when alone');
});

test('a careful driver (hops the hands) beats a careless one at every difficulty', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let careful = 0, careless = 0, grabsC = 0, grabsS = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = make(2, seed * 7, d), ids = [...g.bodies.keys()], [a, b] = seed % 2 ? ids : ids.reverse();     // swap grid slots
      while (!g.over) tick(g, { [a]: driver(g, a), [b]: driver(g, b, { hop: false }) });
      const r = g.result(); if (r.order[0].includes(a) && !r.order[0].includes(b)) careful++; else careless++;
      grabsC += g.racers.get(a).grabs; grabsS += g.racers.get(b).grabs;
    }
    assert.ok(careful > careless, `${d}: careful wins ${careful} of 8`);
    assert.ok(grabsC < grabsS, `${d}: hopping avoids grabs (${grabsC} vs ${grabsS})`);
  }
});

test('hard has more cracks on a quicker beat than easy, and quicker CPU carts', () => {
  const e = make(1, 5, 'easy'), h = make(1, 5, 'hard');
  assert.ok(h.spots.length > e.spots.length); assert.ok(h.period < e.period);
  const lapsAt = g => { while (!g.over && g.race < 30) tick(g, pid => driver(g, pid)); };
  lapsAt(e); lapsAt(h);
  const cpuProg = g => g.racers.get(-1).prog + g.racers.get(-2).prog;
  assert.ok(cpuProg(h) > cpuProg(e), 'harder CPU carts get further in 30 s');
});

test('same seed + same inputs = the same race; the state stays small', () => {
  const play = () => { const g = make(3, 21); let max = 0; while (!g.over) { tick(g, pid => driver(g, pid)); max = Math.max(max, JSON.stringify(g.state()).length); } return [JSON.stringify(g.result()), JSON.stringify(g.init()).length, max]; };
  const [a, , max] = play(), [b] = play();
  assert.equal(a, b);
  assert.ok(max < 220, `state ${max} bytes`);
});

test('the arena goes out in init() and the phone\'s own prediction (stepBody) stays inside the walls', () => {
  const g = make(1, 5), init = g.init(), b = g.bodies.get(30); skipCountdown(g);
  assert.ok(init.arena.segs.length > 60); assert.equal(init.track.laps, g.track.laps);
  assert.equal(init.track.spots.length, g.spots.length);
  const ghost = { ...b };
  for (let i = 0; i < 80; i++) stepBody(ghost, { mx: 0, mz: -1, b: 0 }, meta.move, init.arena);
  assert.ok(Math.abs(ghost.x) <= g.track.hw && Math.abs(ghost.z) <= g.track.hd);
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 3]) {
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

test('report #41: a cart driven the wrong way round is told WRONG WAY (laps only count the right way round)', () => {
  const g = make(2, 4), [a, b] = [...g.bodies.keys()]; skipCountdown(g);
  let flaggedA = false, flaggedB = false;
  for (let i = 0; i < 200; i++) {
    tick(g, pid => pid === a ? driver(g, pid) : (() => { const r = g.racers.get(pid), B = g.bodies.get(pid), [x, z] = g.track.at(r.k - 4, 0), mx = x - B.x, mz = z - B.z, m = Math.hypot(mx, mz) || 1; return { mx: mx / m, mz: mz / m, b: 0 }; })());
    const s = g.state();
    if (s.rs[a][4]) flaggedA = true; if (s.rs[b][4]) flaggedB = true;
  }
  assert.ok(!flaggedA, 'the right way round: never flagged');
  assert.ok(flaggedB && g.wrongWay(b), 'backwards: flagged');
  assert.ok(g.racers.get(b).prog < 0, 'and its laps do not count');
  // turn round: the flag clears
  for (let i = 0; i < 80; i++) tick(g, pid => driver(g, pid));
  assert.ok(!g.wrongWay(b), 'turned round: the flag clears');
});

// M2 bugs: the grid went by seat, so seat 0 was always on pole and seats 2-3 always on the second row. The people's
// grid spots are shuffled by the seed now; alone, you still start ahead of Rattles and Mossy.
test('the starting grid is shuffled by the seed: seat 0 is not always on pole', () => {
  const rows = new Set();
  for (let seed = 1; seed <= 24; seed++) { const g = make(4, seed), front = Math.max(...[...g.racers.values()].map(r => r.k)); rows.add(g.racers.get(30).k === front ? 'front' : 'back'); }
  assert.equal(rows.size, 2, 'seat 0 starts on the front row and the second row across seeds');
  for (let seed = 1; seed <= 6; seed++) {
    const g = create({ seed, rng: makeRng(seed), players: [{ pid: 30, seat: 0, name: 'P0' }], difficulty: 'normal', season: 'halloween' });
    const me = g.racers.get(30); for (const r of g.racers.values()) assert.ok(me.k >= r.k, 'solo: you are on pole');
  }
});

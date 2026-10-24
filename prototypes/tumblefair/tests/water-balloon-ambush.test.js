import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeLayout, baleHit, rangeOf, RULES, BUCKETS } from '../js/games/water-balloon-ambush/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
const place = (b, x, z, yaw) => { b.x = x; b.z = z; b.vx = b.vz = 0; if (yaw != null) b.yaw = yaw; };
/** A thrower: out of balloons -> walk to the fullest bucket; else walk toward the nearest target until it is in range,
 *  face it, wind up for exactly the distance and let go. `sloppy` winds up a random amount and throws on the move. */
export function balloonBot(g, pid, { sloppy = false, seed = 1 } = {}) {
  const r = makeRng(seed); let holdFor = 0, held = 0, phase = 'walk', lx = 0, lz = 0, still = 0, unstick = 0, ux = 0, uz = 0;
  return () => {
    const b = g.bodies.get(pid), s = g._P.get(pid);
    still = Math.hypot(b.x - lx, b.z - lz) < 0.02 && phase !== 'hold' ? still + 1 : 0; lx = b.x; lz = b.z;
    if (still > 8) { still = 0; unstick = 12; const a = r.range(0, 6.28); ux = Math.sin(a); uz = Math.cos(a); }
    if (unstick > 0) { unstick--; return { mx: ux, mz: uz, b: 0 }; }
    const go = (x, z, k = 1) => {                                            // walk there, sliding round a bale in the way
      let dx = x - b.x, dz = z - b.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      if (k > 0.5 && baleHit(g._arena.blocks, b.x, b.z, b.x + dx * Math.min(d, 1.6), b.z + dz * Math.min(d, 1.6)) != null) { const sg = pid % 2 ? 1 : -1; [dx, dz] = [dx * 0.25 + dz * sg, dz * 0.25 - dx * sg]; }
      return { mx: dx * k, mz: dz * k };
    };
    if (s.balloons <= 0 && phase !== 'hold') { const i = g._buckets.reduce((bi, k, j) => (k.n > g._buckets[bi].n || (k.n === g._buckets[bi].n && Math.hypot(BUCKETS[j].x - b.x, BUCKETS[j].z - b.z) < Math.hypot(BUCKETS[bi].x - b.x, BUCKETS[bi].z - b.z)) ? j : bi), 0); return { ...go(BUCKETS[i].x, BUCKETS[i].z), b: 0 }; }
    const marks = g._crows.length ? g._crows.filter(c => !c.down) : [...g.bodies].filter(([q]) => q !== pid).map(([, o]) => o);
    if (!marks.length) return { mx: 0, mz: 0, b: 0 };
    const m = marks.reduce((a, o) => (Math.hypot(o.x - b.x, o.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? o : a));
    const d = Math.hypot(m.x - b.x, m.z - b.z), clear = baleHit(g._arena.blocks, b.x, b.z, m.x, m.z) == null;
    if (phase === 'hold') { held += DT; const face = go(m.x, m.z, 0.2); if (held >= holdFor) { phase = 'walk'; return { ...face, b: 0 }; } return { ...(sloppy ? go(m.x + 3, m.z, 1) : face), b: IN.A }; }
    if (sloppy && r.chance(0.08)) { phase = 'hold'; held = 0; holdFor = r.range(0.05, 1.2); return { mx: 0, mz: 0, b: IN.A }; }
    if (!sloppy && d < RULES.maxRange - 1 && clear) { phase = 'hold'; held = 0; holdFor = Math.max(0, (d - RULES.minRange) / (RULES.maxRange - RULES.minRange) * RULES.wind); return { ...go(m.x, m.z, 0.2), b: IN.A }; }
    const side = clear ? 0 : 1;
    return { ...go(m.x + side * 2.5, m.z + side * 2.5, 1), b: 0 };
  };
}
function play(g, bots, cap = meta.seconds + 3) {
  let t = 0; const ev = [];
  while (!g.over && t < cap) { for (const [pid, bot] of bots) g.input(pid, bot()); for (const pid of g.bodies.keys()) if (!bots.has(pid)) g.input(pid, { mx: 0, mz: 0, b: 0 }); g.step(DT); ev.push(...g.events.splice(0)); t += DT; }
  return { t, ev };
}

test('the yard: mirrored bales clear of the buckets and the middle; a line through a bale is blocked', () => {
  for (let s = 1; s < 40; s++) {
    const a = makeLayout(makeRng(s)); assert.equal(a.blocks.length, 8, `seed ${s}`);
    for (const o of a.blocks) { assert.ok(a.blocks.some(q => q.x === -o.x && q.z === o.z), 'mirrored'); assert.ok(Math.abs(o.x) + o.hw < 9 && Math.abs(o.z) + o.hd < 7); for (const k of BUCKETS) assert.ok(Math.abs(k.x - o.x) > o.hw + 1 || Math.abs(k.z - o.z) > o.hd + 1); }
  }
  const blocks = [{ x: 0, z: 0, hw: 1, hd: 0.5 }];
  assert.ok(Math.abs(baleHit(blocks, -5, 0, 5, 0) - 0.4) < 1e-9); assert.equal(baleHit(blocks, -5, 3, 5, 3), null); assert.equal(baleHit(blocks, -5, 0, -2, 0), null);
  assert.equal(rangeOf(0), RULES.minRange); assert.equal(rangeOf(99), RULES.maxRange); assert.ok(rangeOf(RULES.wind / 2) > RULES.minRange);
});

test('hold to wind up, let go to throw: a soaking scores, slows the target, and they cannot be soaked again at once', () => {
  const g = make(2), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  g._arena.blocks.length = 0;                                                 // an open yard for this one
  place(A, -4, 0, Math.PI / 2); place(B, 1, 0);
  const holdFor = (5 - RULES.minRange) / (RULES.maxRange - RULES.minRange) * RULES.wind;
  let ev = [];
  for (let t = 0; t < holdFor - 1e-9; t += DT) { g.input(a, { mx: 0, mz: 0, b: IN.A }); g.input(b, { mx: 0, mz: 0, b: 0 }); g.step(DT); ev.push(...g.events.splice(0)); }
  assert.ok(g.state().h[a][1] > 20, 'winding up shows in the state');
  g.input(a, { mx: 0, mz: 0, b: 0 }); g.input(b, { mx: 0, mz: 0, b: 0 }); ev.push(...g.events.splice(0));
  assert.ok(ev.some(e => e.e === 'throw' && e.pid === a)); assert.equal(g._P.get(a).balloons, 0);
  for (let i = 0; i < 20; i++) { g.input(a, null); g.input(b, null); g.step(DT); ev.push(...g.events.splice(0)); }
  const burst = ev.find(e => e.e === 'burst');
  assert.ok(burst && burst.soaked.includes(b), JSON.stringify(burst)); assert.equal(g.state().sc[a], 1);
  assert.ok(g.state().h[b][2] === 1 && (B.flags & 128), 'soaked = slowed');
  assert.ok(g._puddles.length === 1, 'it left a puddle');
});

test('a hay bale stops the balloon; buckets give balloons and refill; a puddle scoops one up', () => {
  const g = make(2, 4), [a, b] = [...g.bodies.keys()], A = g.bodies.get(a), B = g.bodies.get(b);
  g._arena.blocks.length = 0; g._arena.blocks.push({ x: 0, z: 0, hw: 0.5, hd: 1.05 });
  place(A, -3, 0, Math.PI / 2); place(B, 1.2, 0);
  for (let i = 0; i < 6; i++) { g.input(a, { mx: 0, mz: 0, b: IN.A }); g.input(b, null); g.step(DT); }
  g.input(a, { mx: 0, mz: 0, b: 0 }); g.input(b, null);
  const ev = []; for (let i = 0; i < 20; i++) { g.step(DT); ev.push(...g.events.splice(0)); g.input(a, null); g.input(b, null); }
  const burst = ev.find(e => e.e === 'burst'); assert.ok(burst?.bale, 'burst on the bale'); assert.ok(!burst.soaked.includes(b), 'safe behind it'); assert.ok(burst.x < -0.4);
  // bucket
  place(A, BUCKETS[0].x + 0.6, BUCKETS[0].z); g.input(a, null); g.step(DT);
  assert.equal(g._P.get(a).balloons, RULES.carry); assert.equal(g._buckets[0].n, RULES.bucketMax - RULES.carry);
  for (let i = 0; i < RULES.refill / DT + 2; i++) { place(A, 0, 4); g.input(a, null); g.input(b, null); g.step(DT); }
  assert.equal(g._buckets[0].n, RULES.bucketMax - RULES.carry + 1, 'refilled one');
  // puddle
  g._P.get(b).balloons = 0; const pd = g._puddles[0]; place(B, pd.x, pd.z);
  for (let i = 0; i < RULES.scoop / DT + 2; i++) { place(B, pd.x, pd.z); g.input(a, null); g.input(b, null); g.step(DT); }
  assert.equal(g._P.get(b).balloons, 1);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends on the bell, the aimer beats the sloppy ones, every pid once, small state`, () => {
  const g = make(n, 40 + n), pids = [...g.bodies.keys()], bots = new Map(pids.map((p, i) => [p, balloonBot(g, p, { sloppy: i > 0, seed: i + 1 })]));
  let max = 0, t = 0; while (!g.over && t < meta.seconds + 3) { for (const [p, bot] of bots) g.input(p, bot()); g.step(DT); g.events.length = 0; t += DT; max = Math.max(max, JSON.stringify(g.state()).length); for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= 9 && Math.abs(b.z) <= 7); }
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result(), all = r.order.flat();
  assert.deepEqual([...all].sort(), [...pids].sort()); assert.equal(r.unit, 'soaks');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[pids[0]] >= (n === 1 ? 12 : 6), `aimer scored ${r.scores[pids[0]]}`);
  if (n > 1) assert.ok(r.scores[pids[0]] > Math.max(...pids.slice(1).map(p => r.scores[p])), JSON.stringify(r.scores));
  assert.ok(max < 700, `state up to ${max} bytes`);
});

test('every difficulty: the aimer beats the sloppy thrower; nobody throwing = one shared place; same seed same match', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = make(2, 7, d), [a, b] = [...g.bodies.keys()]; play(g, new Map([[a, balloonBot(g, a)], [b, balloonBot(g, b, { sloppy: true, seed: 5 })]]));
    const r = g.result(); assert.ok(r.scores[a] > r.scores[b], `${d}: ${JSON.stringify(r.scores)}`);
  }
  const idle = make(3, 2); play(idle, new Map()); assert.equal(idle.result().order.length, 1);
  const once = () => { const g = make(3, 9, 'hard'), ps = [...g.bodies.keys()]; play(g, new Map(ps.map((p, i) => [p, balloonBot(g, p, { sloppy: i === 2, seed: i })]))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, stepBike, newBike, buildTrack, makeFeatures, groundAt, slopeAt, packBike, BIKE, LEVELS, TRACK, COUNT_S, LAG_T, DT, wheelieRisk, landingNow } from '../js/games/dirt-dash/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** What a rider presses this tick. `skill` 'good': gas, LEAN when the front lifts past `lean`, and in the air plans as
 *  many flips as the jump allows (`flips` true) or just levels out; 'sloppy': gas always, never leans, spins at random. */
export function riderInput(b, H, { skill = 'good', flips = true, lean = 0.4, r = Math.random } = {}) {
  if (skill === 'sloppy') { if (!b.air) return { g: 1, l: r() < 0.03 ? 1 : 0 }; return b.rot === 0 && r() < 0.5 ? { g: 1, l: 0 } : { g: b.av > 0 ? 1 : 0, l: b.av < 0 ? 1 : 0 }; }
  if (!b.air) return { g: 1, l: b.w > lean ? 1 : 0 };
  let x = b.x, y = b.y, vy = b.vy, T = 0;                                      // where and when will we land?
  while (T < 4) { vy -= BIKE.grav * DT; x += b.vx * DT; y += vy * DT; T += DT; if (y <= groundAt(H, x)) break; }
  const s = slopeAt(H, x), coast = b.av * b.av / (2 * BIKE.follow * Math.abs(b.av || 1)) * Math.sign(b.av);
  let rem = wrap(s - b.ang); if (rem < -0.2) rem += Math.PI * 2;
  while (flips && rem + Math.PI * 2 <= BIKE.spin * Math.max(0, T - 0.2) * 0.85) rem += Math.PI * 2;
  if (!flips && Math.abs(wrap(s - b.ang)) < 0.25) return { g: 0, l: 0 };
  rem = flips ? rem : wrap(s - b.ang);
  return rem - coast > 0.3 ? { g: 1, l: 0 } : rem - coast < -0.3 ? { g: 0, l: 1 } : { g: 0, l: 0 };
}
/** Drive a game: each bot sends its buttons every tick it changes (and every 4 ticks), the way a phone does. */
function run(g, opts) {
  const r = makeRng(77), last = new Map(); let t = 0; const ev = [];
  while (!g.over && t < meta.seconds + 3) {
    if (g._phase === 'play') for (const [pid, o] of opts) {
      const R = g._R.get(pid); if (o.silent) continue;
      const inp = riderInput(R.b, g._H, { ...o, r }), k = R.k, key = inp.g + ',' + inp.l;
      if (last.get(pid) !== key || k % 4 === 0) { g.act(pid, 'in', { k, ...inp }); last.set(pid, key); }
    }
    g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05;
  }
  return { t, ev };
}

test('the track: starts flat, has kickers to jump, whoops and hills; ground and slope are smooth enough to ride', () => {
  for (let s = 1; s < 20; s++) {
    const f = makeFeatures(makeRng(s), LEVELS.normal), H = buildTrack(f);
    assert.ok(f.some(x => x.k === 'kicker' || x.k === 'big'), `seed ${s} has a jump`);
    assert.equal(groundAt(H, 5), 0); assert.equal(groundAt(H, TRACK + 10), 0, 'the finish is flat');
    assert.ok(f.every(x => x.x >= 20 && x.x < TRACK - 30));
  }
});

test('the bike: gas speeds you up and lifts the front; too much and you loop out; LEAN keeps it down; a kicker launches you', () => {
  const H = buildTrack([]), b = newBike(); let ev = [];
  for (let i = 0; i < 80 && !ev.length; i++) ev = stepBike(b, { g: 1, l: 0 }, H);
  assert.equal(ev[0]?.e, 'crash', 'held gas from a standing start loops out'); assert.equal(ev[0].why, 'loop');
  const c = newBike(); for (let i = 0; i < 120; i++) { const e = stepBike(c, { g: 1, l: c.w > 0.4 ? 1 : 0 }, H); assert.ok(!e.some(x => x.e === 'crash')); }
  assert.ok(c.v > BIKE.vmax - 0.5 && c.x > 40, `speed ${c.v}`);
  const K = buildTrack([{ k: 'kicker', x: 30, len: 7, h: 3, down: 20 }]), d = newBike(); let air = 0, jumped = false;
  for (let i = 0; i < 200; i++) { for (const e of stepBike(d, { g: 1, l: d.w > 0.4 ? 1 : 0 }, K)) if (e.e === 'jump') jumped = true; if (d.air) air += DT; }
  assert.ok(jumped && air > 0.9, `air ${air}`);
});

test('in the air: a flip landed level scores; landing crooked is a crash', () => {
  const K = buildTrack([{ k: 'big', x: 30, len: 9, h: 4.2, down: 26 }]);
  const good = newBike(), bad = newBike(); const ge = [], be = [];
  for (let i = 0; i < 260; i++) { ge.push(...stepBike(good, riderInput(good, K), K)); be.push(...stepBike(bad, bad.air ? { g: bad.airT < 0.55 ? 1 : 0, l: 0 } : { g: 1, l: bad.w > 0.4 ? 1 : 0 }, K)); }
  const land = ge.find(e => e.e === 'land'); assert.ok(land && land.flips >= 1 && land.pts >= 10, JSON.stringify(land));
  assert.ok(be.some(e => e.e === 'crash' && e.why === 'land'), 'half a flip lands on your head');
});

for (const n of [1, 2, 3, 4]) test(`${n} rider(s): a whole bot race, everyone moves, the game ends by itself, best first`, () => {
  const g = mk(n, 40 + n), opts = new Map(Array.from({ length: n }, (_, i) => [i + 1, { skill: i % 2 ? 'sloppy' : 'good', flips: i !== 2 }]));
  const { t, ev } = run(g, opts);
  assert.ok(g.over && t < meta.seconds + 0.01, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(g._R.get(1).b.done, 'the good rider finishes'); assert.ok(ev.some(e => e.e === 'land' && e.flips > 0), 'someone flipped');
  for (const R of g._R.values()) assert.ok(R.b.x > 100);
  assert.ok(JSON.stringify(g.state()).length < 500, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a balanced rider who lands flips beats a wild one`, () => {
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d); run(g, new Map([[1, { skill: 'good' }], [2, { skill: 'sloppy' }]]));
    const s = g.result().scores; assert.ok(s[1] > s[2], `${d} seed ${seed}: ${s[1]} vs ${s[2]}`);
  }
});

test('netcode: the server applies each press on the tick the phone pressed it, so a replay on the phone matches exactly', () => {
  const g = mk(1, 5), H = g._H, presses = [];
  for (let i = 0; i < COUNT_S / 0.05 + 1; i++) g.step(0.05);
  const local = newBike(); let k = 0;
  for (let i = 0; i < 300; i++) {                     // the "phone": simulates locally, sends every 3 ticks with a 2-tick delay
    const inp = riderInput(local, H); presses.push(inp); stepBike(local, inp, H, g._level); k++;
    if (k % 3 === 0) for (let j = k - 3; j < k; j++) g.act(1, 'in', { k: j, ...presses[j] });
    g.step(0.05);
  }
  for (let i = 0; i < 4; i++) g.step(0.05);
  const R = g._R.get(1); assert.ok(R.k >= 300);
  const replay = newBike(); for (let i = 0; i < R.k; i++) stepBike(replay, presses[Math.min(i, presses.length - 1)], H, g._level);
  assert.deepEqual(packBike(R.b, R.k), packBike(replay, R.k));
  const g2 = mk(2, 5); for (let i = 0; i < COUNT_S / 0.05 + 1 + LAG_T + 30; i++) g2.step(0.05);
  assert.ok(g2._R.get(2).k >= g2._tick - LAG_T, 'a quiet phone is carried along, never left behind');
  for (const bad of [null, {}, { k: -1 }, { k: 9999 }, { k: 'x' }]) g2.act(1, 'in', bad);
  g2.act(9, 'in', { k: 1, g: 1 });
});

test('same seed, same track and the same result', () => {
  const once = () => { const g = mk(3, 13); run(g, new Map([[1, { skill: 'good' }], [2, { skill: 'good', flips: false }], [3, { skill: 'sloppy' }]])); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

test('report #36: the phone\'s landing guide (green ring) says exactly what stepBike will do when you touch down', () => {
  const H = buildTrack([]);                                          // all flat
  for (const L of Object.values(LEVELS)) for (let off = -1.4; off <= 1.4; off += 0.05) {
    const b = newBike(); Object.assign(b, { x: 10, y: 0.04, air: true, vx: 8, vy: -2, ang: off, av: 0, rot: off, airT: 0.5 });
    const said = landingNow(b, H, L).ok;
    const ev = stepBike(b, { g: 0, l: 0 }, H, L);
    assert.equal(!ev.some(e => e.e === 'crash'), said, `tilt ${off.toFixed(2)}: guide ${said ? 'green' : 'red'}`);
  }
});

test('report #36: the wheelie gauge fills to the top just as the bike loops out; a spill is short', () => {
  const H = buildTrack([]), b = newBike(); let top = 0, ev = [];
  for (let i = 0; i < 200 && !ev.some(e => e.e === 'crash'); i++) { top = Math.max(top, wheelieRisk(b)); ev = stepBike(b, { g: 1, l: 0 }, H); }
  assert.ok(ev.some(e => e.e === 'crash' && e.why === 'loop'));
  assert.ok(top > 0.9, `the gauge was at ${top.toFixed(2)} just before the loop-out`);
  let n = 0; while (b.crash > 0) { stepBike(b, { g: 1, l: 0 }, H); n++; }
  assert.ok(n * DT <= 1.0, `back on the bike after ${(n * DT).toFixed(2)} s`);
});

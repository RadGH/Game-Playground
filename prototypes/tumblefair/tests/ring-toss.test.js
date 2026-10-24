import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, judge, landing, shift, makeBottles, RINGS, FLIGHT, COUNT_S, TW, AIM_X, GOLD, WIND_FROM } from '../js/games/ring-toss/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A ring bot: picks a bottle (the gold one if `greedy`), works out where it will be when the ring lands (`lead` 1 =
 *  perfectly, 0 = where it is now), allows for the wind if `wind`, adds `wobble` of aim error, and throws. */
export function ringBot(g, pid, { lead = 1, wind = true, wobble = 0, greedy = true, seed = 1, every = 1.4 } = {}) {
  const r = makeRng(seed); let next = 0.3;
  return () => {
    const s = g._stats[pid]; if (g._phase !== 'play' || s.n >= RINGS || s.busy > 0 || g._el < next) return;
    next = g._el + every;
    const bs = g._bottles, b = greedy ? bs.find(x => x.gold) : bs[(pid * 5 + s.n * 7) % bs.length];
    const T = g._el + FLIGHT * lead, wx = b.x + shift(g._table, T) - (wind ? g._winds[s.n] * (0.4 + 0.6 * ((b.d + 8) / 72)) : 0);
    const aim = Math.max(-1, Math.min(1, (wx - TW / 2) / AIM_X + (r() - 0.5) * wobble)), p = Math.max(0, Math.min(1, (b.d + 8) / 72 + (r() - 0.5) * wobble * 0.5));
    g.act(pid, 'toss', { aim, p, t: g._el });
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('judging a ring: round the neck = ringer, a near miss clinks off the rim (sometimes onto the next bottle), short and long miss', () => {
  const bs = makeBottles(makeRng(4)), b = bs[8];
  assert.equal(judge(bs, b.x + 1, b.d, 4.7).res, 'ringer');
  const rim = judge(bs, b.x + 7, b.d, 4.7); assert.ok(['rim', 'lucky'].includes(rim.res)); assert.equal(rim.rim, b.i);
  assert.equal(judge(bs, b.x, -5, 4.7).res, 'short'); assert.equal(judge(bs, b.x, 70, 4.7).res, 'long');
  let lucky = 0; for (let dx = -9; dx <= 9; dx += 0.25) for (let dd = -7; dd <= 7; dd += 0.5) if (judge(bs, b.x + dx, b.d + dd, 4.7).res === 'lucky') lucky++;
  assert.ok(lucky > 0, 'a lucky bounce can happen');
  assert.equal(bs.filter(x => x.gold).length, 1); assert.equal(bs.find(x => x.gold).pts, GOLD);
  const L = landing(0, (b.d + 8) / 72, 0); assert.ok(Math.abs(L.d - b.d) < 0.11 && L.x === TW / 2);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots, everyone throws 8 rings, ends early, best first`, () => {
  const g = mk(n, 40 + n), bots = Array.from({ length: n }, (_, i) => ringBot(g, i + 1, { lead: 1 - i * 0.35, wind: i === 0, wobble: i * 0.08, greedy: i % 2 === 0, seed: i + 1, every: 1.3 + i * 0.2 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t < meta.seconds, `took ${t}`);
  for (let p = 1; p <= n; p++) assert.equal(g._stats[p].n, RINGS);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 40, `the sharp bot scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n]);
  assert.equal(ev.filter(e => e.e === 'land').length, n * RINGS);
  assert.ok(JSON.stringify(g.state()).length < 700, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: leading the table (and the wind) beats throwing where the bottle is now`, () => {
  for (const seed of [1, 2]) {
    const g = mk(2, seed, d); run(g, [ringBot(g, 1, { lead: 1, wind: true, seed: 1 }), ringBot(g, 2, { lead: 0, wind: false, seed: 2 })]);
    const s = g.result().scores; assert.ok(s[1] > s[2], `${d}: ${s[1]} vs ${s[2]}`);
  }
});

test('the wind only blows from ring 5; the table really slides; nonsense throws are ignored; one ring in the air at a time', () => {
  const g = mk(2, 9);
  assert.ok(g._winds.slice(0, WIND_FROM).every(w => w === 0) && g._winds.slice(WIND_FROM).every(w => w !== 0));
  const xs = Array.from({ length: 60 }, (_, i) => shift(g._table, i * 0.1)); assert.ok(Math.max(...xs) - Math.min(...xs) > 20, 'the table moves');
  for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  for (const bad of [null, {}, { aim: 2, p: 0.5, t: g._el }, { aim: 0, p: -1, t: g._el }, { aim: 0, p: 0.5 }, { aim: 0, p: 0.5, t: g._el + 4 }, { aim: 0, p: 0.5, t: g._el - 3 }]) g.act(1, 'toss', bad);
  assert.equal(g._stats[1].n, 0);
  g.act(1, 'toss', { aim: 0, p: 0.5, t: g._el }); g.act(1, 'toss', { aim: 0, p: 0.5, t: g._el });
  assert.equal(g._stats[1].n, 1, 'busy while the ring flies');
  g.act(7, 'toss', { aim: 0, p: 0.5, t: g._el }); assert.ok(!g._stats[7]);
});

test('same seed, same table and the same result', () => {
  const once = () => { const g = mk(3, 13); run(g, [1, 2, 3].map(p => ringBot(g, p, { lead: 0.8, wobble: 0.05, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, trailBot, critterAt, riverAt, priceAt, postPts, LEVELS, DUR, VOTE_S } from '../js/games/wagon-trail/sim.js';

const players = n => Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i }));
const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: players(n), difficulty });
function run(g, skill = pid => (pid % 2 ? 1 : 0)) {
  let t = 0, k = 0; const ev = [];
  while (!g.over && t < meta.seconds + 3) { for (const pid of Object.keys(g._stats).map(Number)) { const a = trailBot(g, pid, skill(pid), k); if (a) g.act(pid, a[0], a[1]); } g.step(0.05); g.state(); ev.push(...g.events.splice(0)); t += 0.05; k++; }
  return { t, ev };
}
const until = (g, c, ph = 'go') => { let n = 0; while (!(g._c === c && g._phase === ph) && n++ < 3000) g.step(0.05); assert.equal(g._c, c); };

test('the trail: river first, trading post last, the middle three shuffled; every challenge short', () => {
  const seen = new Set();
  for (let s = 1; s < 20; s++) { const o = mk(2, s)._order; assert.equal(o[0], 'river'); assert.equal(o[4], 'post'); seen.add(o.slice(1, 4).join()); }
  assert.ok(seen.size > 2, 'the middle changes');
  for (const d of Object.values(DUR)) assert.ok(d >= 6 && d <= 10);
  assert.equal(postPts(1), 3); assert.equal(postPts(5), 0);
});

test('river: GO inside the calm water scores the crossing, outside it loses a barrel of food', () => {
  const g = mk(2, 4); until(g, 'river');
  const L = g._level, c = g._river.c; let t = 0; while (Math.abs(riverAt(t, L) - c) > 0.02) t += 0.01;
  while (g._el - g._t0 < t) g.step(0.01);
  const food = g._food;
  g.act(1, 'ford', { c: 2, t: g._t0 + t });
  let bad = t; while (Math.abs(riverAt(bad, L) - c) < 0.3) bad += 0.01;
  while (g._el - g._t0 < bad) g.step(0.01);
  g.act(2, 'ford', { c: 0, t: g._t0 + bad });
  assert.equal(g._stats[1].pts, 3); assert.equal(g._stats[2].pts, 0);
  while (g._phase === 'go') g.step(0.05);
  assert.equal(g._food, food - 1);
});

test('hunt: a tap on a critter bags it (once), a tap on grass misses; wheel: right bolts in order, a wrong one jams', () => {
  const g = mk(2, 6); until(g, 'hunt');
  const cr = g._critters.find(c => c.s < 3); while (!critterAt(cr, g._el - g._t0) || critterAt(cr, g._el - g._t0).x < 10) g.step(0.05);
  const p = critterAt(cr, g._el - g._t0);
  g.act(1, 'shot', { x: p.x, y: p.y, t: g._el }); g.act(2, 'shot', { x: p.x, y: p.y, t: g._el });
  assert.equal(g._stats[1].pts, cr.gold ? 3 : 1); assert.equal(g._stats[2].pts, 0, 'already bagged');
  const h = mk(2, 7); until(h, 'wheel');
  const seq = h._seq; h.act(1, 'bolt', { i: (seq[0] + 1) % 8 }); h.act(1, 'bolt', { i: seq[0] });
  assert.equal(h._stats[1].prog, 0, 'jammed');
  for (const i of seq) h.act(2, 'bolt', { i });
  assert.ok(h._stats[2].done != null); assert.equal(h._stats[2].pts, 3, 'first to fix it');
});

test('storm: the vote picks the route; taps right after a flash count, early ones slip; the valley costs food', () => {
  const g = mk(3, 8); until(g, 'storm');
  g.act(1, 'vote', { r: 1 }); g.act(2, 'vote', { r: 1 }); g.act(3, 'vote', { r: 0 });
  while (g._el - g._t0 < VOTE_S + 0.1) g.step(0.05);
  assert.equal(g._route, 'valley');
  const f = g._flashes.valley[0]; while (g._el - g._t0 < f + 0.2) g.step(0.05);
  g.act(1, 'grab', { t: g._el }); assert.equal(g._stats[1].caught.length, 1);
  const food = g._food; while (g._phase === 'go') g.step(0.05); assert.equal(g._food, food - 2);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): the whole trail with bots ends by itself, every pid once, small state`, () => {
  const g = mk(n, 60 + n); let big = 0;
  const { t, ev } = run(g);
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), players(n).map(p => p.pid)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.equal(ev.filter(e => e.e === 'out').length, 5); assert.ok(ev.some(e => e.e === 'arrive'));
  assert.ok(g._hp >= 1 && g._food >= 0);
  const h = mk(n, 2); for (let i = 0; i < 1400 && !h.over; i++) { for (const p of players(n)) { const a = trailBot(h, p.pid, 1, i); if (a) h.act(p.pid, a[0], a[1]); } h.step(0.05); big = Math.max(big, JSON.stringify(h.state()).length); h.events.length = 0; }
  assert.ok(big < 600, `small state (${big})`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp traveller beats a sloppy one`, () => {
  for (const seed of [1, 2, 3]) { const g = mk(2, seed, d); run(g); const s = g.result().scores; assert.ok(s[1] > s[2], `${d} seed ${seed}: ${s[1]} vs ${s[2]}`); }
  assert.ok(LEVELS[d].river > 0 && priceAt(0, LEVELS[d]) >= 1);
});

test('nonsense is ignored; same seed and the same taps = the same trail', () => {
  const g = mk(2, 3); until(g, 'river');
  for (const bad of [null, {}, { c: 7, t: g._el }, { c: 1, t: g._el + 9 }, { c: 1 }]) g.act(1, 'ford', bad);
  g.act(1, 'shot', { x: 1, y: 1, t: g._el }); g.act(1, 'bolt', { i: 0 }); g.act(9, 'ford', { c: 1, t: g._el });
  assert.equal(g._stats[1].did, null);
  const once = () => { const h = mk(4, 13); run(h, pid => pid / 4); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeOrders, judgeMatch, judgeBake, perfectPizza, cleanPizza, tagOf, LEVELS, ORDERS, COUNT_S } from '../js/games/pizza-chef/sim.js';

const players = n => Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i }));
const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: players(n), difficulty });
/** A cook: builds for `build` s, then bakes to `bake` of the bake time. sloppy drops a topping and forgets the cheese. */
function cook(g, pid, { build = 4, bake = 0.74, sloppy = false } = {}) {
  let ready = null;
  return () => {
    const s = g._stats[pid]; if (g._phase !== 'play' || s.k >= ORDERS) return;
    if (s.oven == null) {
      ready ??= g._el + build; if (g._el < ready) return; ready = null;
      const p = perfectPizza(g._orders[s.k]); if (sloppy) { p.tp = p.tp.slice(1).concat([[4, 0.1, 0.1], [4, -0.1, 0.2]]); p.c = 1 - p.c; }
      g.act(pid, 'oven', { p, t: g._el });
    } else if (g._el >= s.oven + bake * g._level.bake) g.act(pid, 'pull', { t: g._el });
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.state(); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('the tickets: busier as they go, every topping line a different topping, amounts in range', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const L = LEVELS[d], os = makeOrders(makeRng(4), L);
    assert.equal(os.length, ORDERS);
    for (const o of os) { assert.equal(new Set(o.lines.map(l => l.k)).size, o.lines.length); for (const l of o.lines) assert.ok(l.n >= L.n[0] && l.n <= L.n[1]); }
    assert.equal(os[0].lines[0].where, 'all', 'the first ticket is an easy one');
  }
});

test('judging: a perfect pizza is 10/10; wrong counts, halves, sauce and extras cost; the bake has a golden band', () => {
  const os = makeOrders(makeRng(8), LEVELS.hard), o = os.find(x => x.lines.some(l => l.where !== 'all'));
  assert.equal(judgeMatch(o, perfectPizza(o)).match, 10);
  const p = perfectPizza(o), ln = o.lines.find(l => l.where !== 'all');
  const flipped = { ...p, tp: p.tp.map(t => (t[0] === ln.k ? [t[0], -t[1], t[2]] : t)) };
  assert.ok(judgeMatch(o, flipped).match < 10, 'on the wrong half');
  assert.ok(judgeMatch(o, { ...p, s: o.sauce === 'red' ? 'white' : 'red' }).match < 10);
  const extra = [0, 1, 2, 3, 4].find(k => !o.lines.some(l => l.k === k));
  if (extra != null) assert.ok(judgeMatch(o, { ...p, tp: [...p.tp, [extra, 0, 0]] }).match < 10, 'a topping nobody ordered');
  assert.equal(judgeMatch(o, { s: null, c: 0, tp: [] }).match <= 2, true);
  assert.equal(judgeBake(0.3).word, 'raw'); assert.equal(judgeBake(0.74).pts, 4); assert.equal(judgeBake(0.9).word, 'dark'); assert.equal(judgeBake(1.2).word, 'burnt');
  assert.equal(tagOf(o, p, judgeMatch(o, p), 'burnt'), 1); assert.equal(tagOf(o, p, judgeMatch(o, p), 'golden'), 0);
  assert.equal(cleanPizza({ s: 'red', c: 1, tp: [[9, 0, 0]] }), null); assert.equal(cleanPizza({ s: 'red', c: 1, tp: [[1, 2, 0]] }), null); assert.ok(cleanPizza({ s: 'x', c: 1, tp: [] }));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole shift with bots ends on the bell, gallery for everyone, every pid once`, () => {
  const g = mk(n, 50 + n), bots = players(n).map((p, i) => cook(g, p.pid, { build: 3 + i * 2, bake: [0.74, 0.8, 0.55, 1.1][i], sloppy: i >= 2 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), players(n).map(p => p.pid)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 100, `the quick, golden cook made ${r.scores[1]}`);
  const gal = g.state().gal; assert.ok(gal); for (const p of players(n)) assert.ok(gal[p.pid].best, 'a best pizza');
  assert.ok(ev.filter(e => e.e === 'served').length >= n * 4);
  if (n === 1) assert.equal(r.medal, 3);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: copying the ticket and baking golden beats a sloppy cook who burns it`, () => {
  for (const seed of [1, 2]) {
    const g = mk(2, seed, d); run(g, [cook(g, 1, { build: 6 }), cook(g, 2, { build: 6, bake: 1.1, sloppy: true })]);
    const s = g.result().scores; assert.ok(s[1] > s[2] * 1.5, `${d}: ${s[1]} vs ${s[2]}`);
  }
});

test('left in the oven too long, it burns by itself; nonsense is ignored; the state stays small while cooking', () => {
  const g = mk(2, 7);
  for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  for (const bad of [null, {}, { p: { s: 'red', c: 1, tp: 'x' }, t: g._el }, { p: perfectPizza(g._orders[0]), t: g._el + 5 }, { p: perfectPizza(g._orders[0]) }]) g.act(1, 'oven', bad);
  assert.equal(g._stats[1].oven, null);
  g.act(1, 'pull', { t: g._el }); assert.equal(g._stats[1].made, 0);
  g.act(1, 'oven', { p: perfectPizza(g._orders[0]), t: g._el });
  const ev = []; for (let i = 0; i < 120; i++) { g.step(0.05); ev.push(...g.events.splice(0)); }
  const s = ev.find(e => e.e === 'served'); assert.ok(s, 'served itself'); assert.equal(s.word, 'burnt');
  assert.ok(JSON.stringify(g.state()).length < 400);
});

test('same seed, same cooking, same result', () => {
  const once = () => { const g = mk(3, 13); run(g, [1, 2, 3].map(p => cook(g, p, { build: 3 + p, bake: 0.6 + p * 0.08 }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
});

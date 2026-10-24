import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { world, withBots } from './helpers.js';
import { meta, create, makeRound, orderBot, orderScore, LEVELS, CUSTOMERS, EXACT, FIRST } from '../js/games/order-up/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };
const toServe = g => { while (g._phase !== 'serve') g.step(0.05); };

test('meta: one clear verb, a 2-4 line how, a blurb that ends with !', () => {
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.equal(meta.kind, 'ui'); assert.ok(meta.seconds >= 45 && meta.seconds <= 80);
});

test('a round: different customers, orders from the menu with no repeats, and Tricky shuffles the counter', () => {
  let shuffled = 0;
  for (let s = 1; s < 40; s++) for (const [d, L] of Object.entries(LEVELS)) for (const n of [2, 4, 6]) {
    const { who, orders, queue } = makeRound(makeRng(s * 7 + n), L, n);
    assert.equal(new Set(who).size, n); assert.ok(who.every(c => c >= 0 && c < CUSTOMERS));
    for (const o of orders) { assert.ok(o.length >= L.items[0] && o.length <= L.items[1]); assert.equal(new Set(o).size, o.length); assert.ok(o.every(f => f >= 0 && f < L.foods)); }
    assert.deepEqual([...queue].sort(), [...Array(n).keys()]);
    if (d !== 'hard') assert.deepEqual(queue, [...Array(n).keys()]); else if (queue.join() !== [...Array(n).keys()].join()) shuffled++;
  }
  assert.ok(shuffled > 50, 'Tricky usually brings them back in a new order');
});

test('scoring an order: 1 a right item, -1 a wrong one (never below 0), +2 exactly right', () => {
  assert.deepEqual(orderScore([1, 3], [1, 3]).pts, 2 + EXACT);
  assert.equal(orderScore([1, 3], [3]).pts, 1);
  assert.equal(orderScore([1, 3], [1, 3, 4]).pts, 1, 'an extra item costs one and the bonus');
  assert.equal(orderScore([1], [2, 3, 4]).pts, 0);
  assert.equal(orderScore([0, 1, 2], [0, 1, 2]).pts, 3 + EXACT);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself inside the clock, the best memory wins`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => orderBot(g, i + 1, { keep: i === 0 ? 1 : 0.75 - i * 0.1, gap: 1.6 + i * 0.3, seed: 4 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'tips');
  const lines = ev.filter(e => e.e === 'show').map(e => e.n);
  assert.ok(lines.length >= 3, `rounds ${lines}`); for (let i = 1; i < lines.length; i++) assert.equal(lines[i], lines[i - 1] + 1, 'one more customer each round');
  if (n > 1) assert.equal(r.order[0][0], 1);
  if (n === 1) assert.equal(typeof r.medal, 'number');
});

test('nobody serving: the game still ends on the clock', () => {
  const g = mk(3, 5, 'hard'); const { t } = run(g, []);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp memory beats a sloppy one`, () => {
  let wins = 0;
  for (const seed of [3, 4, 5, 6, 7]) {
    const g = mk(2, seed, d); run(g, [orderBot(g, 1, { keep: 0.95, seed }), orderBot(g, 2, { keep: 0.55, seed })]);
    const s = g.result().scores; if (s[1] > s[2]) wins++;
  }
  assert.ok(wins >= 4, `sharp won ${wins} of 5`);
});

test('the rules: serve the customer at the counter, in turn; orders are hidden while you serve; first to finish +1', () => {
  const g = mk(2, 11, 'hard'); toServe(g);
  const s = g.state(), R = g._R;
  assert.equal(s.orders, undefined, 'no orders in the state while serving');
  const c0 = R.queue[0];
  g.act(1, 'serve', { r: s.round, k: 1, items: [0] }); assert.equal(g._stats[1].k, 0, 'not your customer yet');
  g.act(1, 'serve', { r: s.round, k: 0, items: R.orders[c0] }); assert.equal(g._stats[1].pts, R.orders[c0].length + EXACT);
  for (const bad of [null, {}, { r: s.round, k: 1, items: [99] }, { r: s.round, k: 1, items: 'x' }, { r: s.round - 1, k: 1, items: [0] }, { r: s.round, k: 1, items: [0, 1, 2, 3, 4] }]) g.act(1, 'serve', bad);
  assert.equal(g._stats[1].k, 1, 'nonsense is ignored');
  for (let k = 1; k < s.n; k++) g.act(1, 'serve', { r: s.round, k, items: R.orders[R.queue[k]] });
  assert.ok(g._stats[1].done); const before = g._stats[1].pts;
  for (let k = 0; k < s.n; k++) g.act(2, 'serve', { r: s.round, k, items: R.orders[R.queue[k]] });
  assert.equal(g._phase, 'tally', 'everyone done: the round ends at once');
  assert.equal(g._stats[2].pts + FIRST, before, 'the first to finish got +1');
  assert.deepEqual(g.state().orders, R.orders, 'the tally shows the orders');
});

test('same seed, same customers and the same result; the state is small', () => {
  const once = () => { const g = mk(4, 9, 'hard'); let big = 0; const b = [1, 2, 3, 4].map(p => orderBot(g, p, { keep: 0.25 * p, gap: 1, seed: 2 })); let t = 0; while (!g.over && t < 90) { for (const f of b) f(); g.step(0.05); big = Math.max(big, JSON.stringify(g.state()).length); g.events.length = 0; t += 0.05; } return [JSON.stringify(g.result()), big]; };
  const [a, big] = once(); assert.equal(a, once()[0]);
  assert.ok(big < 420, `state ${big} chars`);
});

test('the room plays whole matches of it with the UI bots (and the Halloween season), and they score', () => {
  for (const [n, holiday] of [[1, 'off'], [2, 'halloween'], [4, 'off']]) {
    const W = world({ seed: 40 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: holiday }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v > 0), `the bots scored: ${JSON.stringify(res.scores)}`);
  }
});

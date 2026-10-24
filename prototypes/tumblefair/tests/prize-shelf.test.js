import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { world, withBots } from './helpers.js';
import { meta, create, makeShelf, shelfBot, LEVELS, PRIZES, RIGHT, FIRST, maxScore } from '../js/games/prize-shelf/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };
const toPick = g => { while (g._phase !== 'pick') g.step(0.05); };

test('meta: one clear verb, a 2-4 line how, a blurb that ends with !', () => {
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.equal(meta.kind, 'ui'); assert.ok(meta.seconds >= 45 && meta.seconds <= 80);
});

test('a shelf: the missing prizes are all in the tray, the look-alikes were never on the shelf, what is left adds up', () => {
  for (let s = 1; s < 40; s++) for (const L of Object.values(LEVELS)) for (let r = 0; r < L.sizes.length; r++) {
    const { shelf, gone, rest, tray } = makeShelf(makeRng(s * 10 + r), L, r);
    assert.equal(new Set(shelf).size, L.sizes[r]); assert.ok(shelf.every(p => p >= 0 && p < PRIZES));
    assert.equal(gone.length, L.gone[r]); assert.ok(gone.every(p => shelf.includes(p) && tray.includes(p)));
    assert.equal(tray.length, L.tray); assert.ok(tray.filter(p => !gone.includes(p)).every(p => !shelf.includes(p)), 'decoys never on the shelf');
    const kept = rest.filter(p => p >= 0); assert.equal(kept.length, shelf.length - gone.length); assert.ok(kept.every(p => shelf.includes(p) && !gone.includes(p)));
    if (!L.shuffle) assert.equal(rest.length, shelf.length, 'Family keeps the gaps in place');
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself inside the clock, the best memory wins`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => shelfBot(g, i + 1, { keep: i === 0 ? 1 : 0.5 - i * 0.1, gap: 0.5 + i * 0.2, seed: 4 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  assert.equal(r.found[1], LEVELS.normal.gone.reduce((a, b) => a + b, 0), 'perfect memory finds every prize');
  assert.equal(ev.filter(e => e.e === 'study').length, LEVELS.normal.sizes.length);
  if (n > 1) assert.equal(r.order[0][0], 1);
  if (n === 1) { assert.equal(r.scores[1], maxScore(LEVELS.normal)); assert.equal(r.medal, 3); }
});

test('a slow player who does nothing still sees the game end on the clock', () => {
  const g = mk(2, 5, 'easy'); const { t } = run(g, []);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`); assert.deepEqual(g.result().scores, { 1: 0, 2: 0 });
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp memory beats a sloppy one`, () => {
  let wins = 0;
  for (const seed of [3, 4, 5, 6, 7]) {
    const g = mk(2, seed, d); run(g, [shelfBot(g, 1, { keep: 0.9, seed }), shelfBot(g, 2, { keep: 0.35, seed })]);
    const s = g.result().scores; if (s[1] > s[2]) wins++;
  }
  assert.ok(wins >= 4, `sharp won ${wins} of 5`);
});

test('the rules: right = 3 (+1 first finder), taps are final, only as many taps as prizes gone; no answer leaks early', () => {
  const g = mk(2, 11);
  while (g._phase !== 'study') g.step(0.05);
  assert.equal(g.state().gone, undefined); assert.ok(g.state().shelf);
  toPick(g);
  const s = g.state(), sh = g._shelves[g._round];
  assert.equal(s.shelf, undefined, 'the shelf is not in the state while you pick'); assert.equal(s.gone, undefined);
  const right = s.tray.indexOf(sh.gone[0]), wrong = s.tray.findIndex(p => !sh.gone.includes(p));
  g.act(1, 'pick', right); assert.equal(g._stats[1].pts, RIGHT + FIRST);
  g.act(2, 'pick', right); assert.equal(g._stats[2].pts, RIGHT, 'second to find it: no bonus');
  g.act(1, 'pick', right); assert.equal(g._stats[1].picks.length, 1, 'the same prize twice is ignored');
  for (const bad of [null, -1, 99, 1.5, 'x']) g.act(1, 'pick', bad);
  assert.equal(g._stats[1].picks.length, 1);
  if (s.need > 1) { g.act(1, 'pick', wrong); assert.equal(g._stats[1].pts, RIGHT + FIRST, 'a wrong tap is worth nothing'); }
  // fill everybody's taps: the round reveals at once
  for (const p of [1, 2]) for (let i = 0; i < s.tray.length && g._stats[p].picks.length < s.need; i++) g.act(p, 'pick', i);
  assert.equal(g._phase, 'reveal'); assert.deepEqual(g.state().gone, sh.gone);
});

test('same seed, same shelves and the same result; the state is small', () => {
  const once = () => { const g = mk(4, 9, 'hard'); let big = 0; const b = [1, 2, 3, 4].map(p => shelfBot(g, p, { keep: 0.25 * p, seed: 2 })); let t = 0; while (!g.over && t < 90) { for (const f of b) f(); g.step(0.05); big = Math.max(big, JSON.stringify(g.state()).length); g.events.length = 0; t += 0.05; } return [JSON.stringify(g.result()), big]; };
  const [a, big] = once(); assert.equal(a, once()[0]);
  assert.ok(big < 400, `state ${big} chars`);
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

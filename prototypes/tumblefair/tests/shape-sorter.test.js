import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeToys, fallOf, worth, BINS, READY_S, PLAY_S, END_S, GRACE } from '../js/games/shape-sorter/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPlay = g => { while (g.state().phase !== 'play') g.step(0.05); };
const sortRight = (g, pid) => { const k = g.state().at[pid]; g.act(pid, 'sort', { k, b: g._toys[k] }); };

test('bins: every bin is a different shape+colour pair; normal and hard need both to tell them apart', () => {
  for (const [d, bins] of Object.entries(BINS)) {
    assert.equal(new Set(bins.map(b => b.join())).size, bins.length, d);
    if (d !== 'easy') for (const [s, c] of bins) { assert.ok(bins.some(b => b[0] === s && b[1] !== c)); assert.ok(bins.some(b => b[1] === c && b[0] !== s)); }
  }
});

test('toys: from the seed, never the same bin three times running; toys fall faster, never below the floor', () => {
  assert.deepEqual(makeToys(makeRng(4), 4), makeToys(makeRng(4), 4));
  const t = makeToys(makeRng(4), 3); for (let k = 2; k < t.length; k++) assert.ok(!(t[k] === t[k - 1] && t[k] === t[k - 2]));
  for (const d of ['easy', 'normal', 'hard']) { assert.ok(fallOf(0, d) > fallOf(20, d)); assert.ok(fallOf(500, d) > 0.8); }
  assert.ok(fallOf(10, 'hard') < fallOf(10, 'easy'));
  assert.deepEqual([worth(0), worth(4), worth(5), worth(12), worth(99)], [1, 1, 2, 3, 5]);
});

test('sorting: right scores with the combo, wrong breaks it, skipped toys count as dropped, stale/bad sorts ignored', () => {
  const g = mk(2); toPlay(g);
  for (let i = 0; i < 6; i++) sortRight(g, 1);
  assert.equal(g.state().scores[1], 5 * 1 + 2); assert.equal(g.state().combo[1], 6);
  const k = g.state().at[1]; g.act(1, 'sort', { k, b: (g._toys[k] + 1) % 4 });
  assert.equal(g.state().combo[1], 0); assert.equal(g.state().at[1], k + 1);
  g.act(1, 'sort', { k, b: g._toys[k] }); assert.equal(g.state().at[1], k + 1, 'an old toy is ignored');
  for (const bad of [null, 3, { k: k + 1, b: 9 }, { k: k + 1, b: -1 }, { k: k + 9, b: 0 }, { k: 'x', b: 0 }]) g.act(1, 'sort', bad);
  assert.equal(g.state().at[1], k + 1);
  g.act(2, 'sort', { k: 2, b: g._toys[2] });
  assert.equal(g.state().at[2], 3); assert.equal(g._P[2].dropped, 2); assert.equal(g.state().scores[2], 1);
});

test('the server drops a toy nobody sorts, a little after it reaches the bottom', () => {
  const g = mk(1); toPlay(g);
  step(g, fallOf(0) + GRACE - 0.1); assert.equal(g.state().at[1], 0);
  step(g, 0.2); assert.equal(g.state().at[1], 1); assert.equal(g._P[1].dropped, 1);
});

test('sorts before the start or after the end do nothing', () => {
  const g = mk(1); g.act(1, 'sort', { k: 0, b: g._toys[0] }); assert.equal(g.state().at[1], 0);
  toPlay(g); step(g, PLAY_S + 0.1); sortRight(g, 1); assert.equal(g.state().scores[1], 0);
});

test('1-4 players: ends by the clock, the quickest clean sorter wins, every pid once', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 50 + n); let t = 0, tick = 0;
    while (!g.over) { if (g.state().phase === 'play') { tick++; for (let p = 1; p <= n; p++) if (tick % (6 + p * 4) === 0) sortRight(g, p); } g.step(0.05); t += 0.05; }
    assert.ok(t <= READY_S + PLAY_S + END_S + 0.2 && t <= meta.seconds);
    const r = g.result(); assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
    assert.deepEqual(r.order[0], [1]); assert.ok(r.scores[1] > 20);
  }
});

test('an idle player (every toy dropped) never beats one who sorts; nobody playing ties on 0', () => {
  const g = mk(2); toPlay(g); let tick = 0;
  while (!g.over) { if (g.state().phase === 'play' && ++tick % 30 === 0) sortRight(g, 2); g.step(0.05); }
  assert.deepEqual(g.result().order, [[2], [1]]); assert.ok(g._P[1].dropped > 5);
  const h = mk(3); step(h, meta.seconds); assert.deepEqual(h.result().order, [[1, 2, 3]]);
});

test('every difficulty plays, with its number of bins', () => {
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(2, 6, d); assert.equal(g.init().bins.length, BINS[d].length); toPlay(g); sortRight(g, 1); step(g, 60); assert.ok(g.over); assert.deepEqual(g.result().order[0], [1]); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeKitchen, INGREDIENTS, LEVEL, READY_S, PLAY_S, END_S, SMOKE_S } from '../js/games/potion-mixer/sim.js';
import { ICONS } from '../js/games/potion-mixer/icons.js';
import { eligible } from '../js/games/index.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toPlay = g => { while (g.state().phase !== 'play') g.step(0.05); };
const addRight = (g, pid) => { const s = g.state(), k = s.at[pid], st = s.prog[pid], r = g._K.recipes[k]; if (r) g.act(pid, 'add', { k, s: st, i: r[st] }); };

test('a Halloween-only game: offered only in the season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(!eligible(2, [], null).includes('potion-mixer')); assert.ok(eligible(2, [], 'halloween').includes('potion-mixer'));
});

test('kitchen: recipes use only the shelf, never the same thing twice running, get longer; hard shuffles the shelf; every picture exists', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const K = makeKitchen(makeRng(7), d); assert.deepEqual(K, makeKitchen(makeRng(7), d));
    assert.equal(K.shelf.length, LEVEL[d].shelf);
    for (const [k, r] of K.recipes.entries()) { assert.equal(r.length, LEVEL[d].len(k)); r.forEach((i, s) => { assert.ok(K.shelf.includes(i)); if (s) assert.notEqual(i, r[s - 1]); }); }
    assert.ok(K.recipes.at(-1).length > K.recipes[0].length);
    for (const sh of K.shelves) assert.deepEqual([...sh].sort(), [...K.shelf].sort());
    assert.equal(new Set(K.shelves.map(s => s.join())).size > 1, d === 'hard');
  }
  for (const I of INGREDIENTS) if (I.icon !== 'eye') assert.ok(ICONS['duotone/' + I.icon], I.icon);
});

test('brewing: the right ingredient goes in, a full recipe bottles a potion, a wrong one = smoke, start again, wait a second', () => {
  const g = mk(2); toPlay(g);
  const r0 = g._K.recipes[0];
  for (let s = 0; s < r0.length; s++) addRight(g, 1);
  assert.equal(g.state().scores[1], 1); assert.equal(g.state().at[1], 1); assert.equal(g.state().prog[1], 0);
  addRight(g, 2); assert.equal(g.state().prog[2], 1);
  const wrong = g._K.shelf.find(i => i !== r0[1]);
  g.act(2, 'add', { k: 0, s: 1, i: wrong }); assert.equal(g.state().prog[2], 0); assert.deepEqual(g.state().lock, [2]);
  addRight(g, 2); assert.equal(g.state().prog[2], 0, 'smoke still clearing');
  step(g, SMOKE_S); addRight(g, 2); assert.equal(g.state().prog[2], 1);
  for (const bad of [null, 7, { k: 0, s: 0, i: 99 }, { k: 5, s: 0, i: r0[0] }, { k: 0, s: 3, i: r0[0] }, { k: 0, s: 1, i: 'x' }]) g.act(2, 'add', bad);
  assert.equal(g.state().prog[2], 1);
});

test('nothing goes in before the start or after the end', () => {
  const g = mk(1); addRight(g, 1); assert.equal(g.state().prog[1], 0);
  toPlay(g); step(g, PLAY_S + 0.1); addRight(g, 1); assert.equal(g.state().prog[1], 0);
});

test('1-4 players: ends by the clock, the quickest brewer wins, every pid once', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 70 + n); let t = 0, tick = 0;
    while (!g.over) { if (g.state().phase === 'play') { tick++; for (let p = 1; p <= n; p++) if (tick % (3 + p * 2) === 0) addRight(g, p); } g.step(0.05); t += 0.05; }
    assert.ok(t <= READY_S + PLAY_S + END_S + 0.2 && t <= meta.seconds);
    const r = g.result(); assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'potions');
    assert.deepEqual(r.order[0], [1]); assert.ok(r.scores[1] >= 5);
  }
});

test('an idle player never beats a brewer; a mashing player who taps at random does worse than a careful one', () => {
  const g = mk(3); let tick = 0;
  while (!g.over) {
    if (g.state().phase === 'play') {
      tick++;
      if (tick % 12 === 0) addRight(g, 2);
      if (tick % 3 === 0) { const s = g.state(); g.act(3, 'add', { k: s.at[3], s: s.prog[3], i: g._K.shelf[tick % g._K.shelf.length] }); }
    }
    g.step(0.05);
  }
  const sc = g.result().scores; assert.ok(sc[2] > sc[1] && sc[2] > sc[3], JSON.stringify(sc));
  const h = mk(2); step(h, meta.seconds); assert.deepEqual(h.result().order, [[1, 2]]);
});

test('every difficulty plays', () => {
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(2, 8, d); toPlay(g); for (let i = 0; i < 6; i++) addRight(g, 1); step(g, 60); assert.ok(g.over); assert.deepEqual(g.result().order[0], [1]); }
});

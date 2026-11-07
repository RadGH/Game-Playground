import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, treeBot, makePattern, LIGHTS, LEVELS, ROUNDS, WHOLE, CPU, showS, playS, START_S, RES_S, END_S } from '../js/games/twinkle-tree/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'winter' });
function play(g, bots) {
  let t = 0, big = 0;
  while (!g.over && t < meta.seconds + 3) { for (const b of bots) b?.(); g.step(0.05); t += 0.05; big = Math.max(big, JSON.stringify(g.state()).length); }
  return { t, big };
}
const to = (g, phase) => { while (g._phase !== phase) g.step(0.05); };
const all = n => Array.from({ length: n }, (_, i) => i + 1);

test('meta: a Winter Fair holiday game; six lights each with a colour, a shape and a number', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4);
  assert.equal(meta.card, 'card-twinkle-tree'); assert.match(meta.blurb, /!$/); assert.ok(meta.how.length >= 2 && meta.how.length <= 4);
  assert.equal(LIGHTS.length, 6); assert.equal(new Set(LIGHTS.map(l => l.shape)).size, 6, 'every light its own shape'); assert.equal(new Set(LIGHTS.map(l => l.hex)).size, 6);
  assert.doesNotMatch(JSON.stringify({ meta, LIGHTS }), /muster|ember|veil/i);
});

test('the longest possible game fits inside meta.seconds on every difficulty', () => {
  for (const [d, L] of Object.entries(LEVELS)) {
    let t = START_S + END_S; for (let r = 0; r < ROUNDS; r++) { const len = L.start + r; t += showS(len, L.blink) + playS(len) + RES_S; }
    assert.ok(t <= meta.seconds, `${d}: ${t.toFixed(1)} s`);
  }
});

test('the pattern: never the same light twice in a row; grows by one each round', () => {
  for (let s = 1; s < 30; s++) { const p = makePattern(makeRng(s), 12); for (let i = 1; i < p.length; i++) assert.notEqual(p[i], p[i - 1]); assert.ok(p.every(k => k >= 0 && k < 6)); }
  const g = mk(2, 7), lens = [];
  for (let r = 0; r < ROUNDS; r++) { to(g, 'show'); lens.push(g.state().len); to(g, 'res'); }
  assert.deepEqual(lens, [3, 4, 5, 6, 7, 8]);
});

test('the pattern is public only while the tree shows it (and after the round), never early', () => {
  const g = mk(2, 4);
  assert.equal(g.state().pat, undefined, 'not before the first show');
  to(g, 'show'); assert.equal(g.state().pat, g._pattern.slice(0, 3).join(''));
  to(g, 'play'); const s = g.state(); assert.equal(s.pat, undefined, 'hidden while everyone repeats it');
  assert.ok(!JSON.stringify(s).includes(g._pattern.slice(0, 4).join('')));
  to(g, 'res'); assert.equal(g.state().pat, g._pattern.slice(0, 3).join(''), 'shown as the answer after the round');
  to(g, 'show'); assert.equal(g.state().pat.length, 4, 'only the next length, never the whole run');
});

test('taps: right ones score, a whole pattern +2, a slip ends your round only, nonsense ignored', () => {
  const g = mk(2, 5); to(g, 'show');
  g.act(1, 'tap', g._pattern[0]); assert.equal(g.state().s[1], 0, 'no taps while the tree shows the pattern');
  to(g, 'play');
  const p = g._pattern;
  for (let i = 0; i < 3; i++) g.act(1, 'tap', p[i]);
  assert.equal(g.state().s[1], 3 + WHOLE); assert.deepEqual(g.state().p[1], [3, 1]);
  g.act(1, 'tap', p[0]); assert.equal(g.state().s[1], 3 + WHOLE, 'done for the round');
  g.act(2, 'tap', p[0]); g.act(2, 'tap', (p[1] + 1) % 6);
  assert.deepEqual(g.state().p[2], [1, 2]); g.act(2, 'tap', p[1]); assert.equal(g.state().s[2], 1, 'a slip ends the round');
  for (const bad of [null, -1, 6, 1.5, 'x', {}]) g.act(1, 'tap', bad);
  g.act(9, 'tap', 0); g.act(1, 'poke', 0);
  g.step(0.05); assert.equal(g._phase, 'play'); for (let k = 0; k < 10; k++) g.step(0.05);
  assert.equal(g._phase, 'res', 'everyone settled: the round ends early');
  to(g, 'play'); assert.deepEqual(g.state().p[2], [0, 0], 'back in for the next round');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game ends inside the clock, the sharpest memory wins`, () => {
  const g = mk(n, 20 + n), bots = all(n).map(p => treeBot(g, p, { slip: p === 1 ? 0 : 0.12, seed: 3 }));
  const { t, big } = play(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result(); assert.deepEqual(r.order.flat().sort((a, b) => a - b), all(n)); assert.equal(r.unit, 'points');
  assert.deepEqual(r.order[0], [1]); assert.equal(r.scores[1], [3, 4, 5, 6, 7, 8].reduce((a, b) => a + b + WHOLE, 0), 'a perfect run');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(big < 400, `state ${big} chars`);
  if (n === 1) { assert.equal(typeof r.cpu, 'number'); assert.equal(r.beat, true); }
});

test('nobody taps: the game still ends by itself, everyone on 0', () => {
  for (let n = 1; n <= 4; n++) { const g = mk(n, 70 + n), { t } = play(g, []); assert.ok(g.over && t <= meta.seconds); const r = g.result(); assert.equal(r.order.length, 1); assert.equal(r.order[0].length, n); }
});

test('solo: Twinkle beats an idle player, a sharp player beats Twinkle, Twinkle slips more on easy', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let beat = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = mk(1, seed, d); play(g, [treeBot(g, 1, { slip: 0, seed })]); if (g.result().beat) beat++;
      const idle = mk(1, seed, d); play(idle, []); const r = idle.result(); assert.equal(r.scores[1], 0); assert.ok(r.cpu > 0); assert.equal(r.beat, false);
    }
    assert.ok(beat >= 7, `${d}: sharp bot beat Twinkle ${beat} of 8`);
  }
  const avg = d => { let s = 0; for (let seed = 1; seed <= 20; seed++) { const g = mk(1, seed, d); play(g, []); const r = g.result(); s += r.cpu / [3, 4, 5, 6, 7, 8].map(x => x + LEVELS[d].start - 3).reduce((a, b) => a + b + WHOLE, 0); } return s / 20; };
  assert.ok(avg('easy') < avg('hard'), 'Twinkle is sharper on hard');
  assert.ok(avg('normal') < 0.95, 'Twinkle is beatable on normal');
});

test('same seed, same game; a different seed, a different pattern', () => {
  const once = seed => { const g = mk(3, seed); play(g, [treeBot(g, 1, { seed: 2 }), treeBot(g, 2, { slip: 0.2, seed: 2 }), treeBot(g, 3, { slip: 0.1, seed: 5 })]); return JSON.stringify(g.result()) + g._pattern.join(''); };
  assert.equal(once(9), once(9)); assert.notEqual(once(9), once(10));
  assert.equal(mk(2).state().s[CPU], undefined, 'no Twinkle with two players');
});

test('"Rival when alone" off: no Twinkle, the lone player still plays every round and is placed', () => {
  const g = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: false });
  assert.equal(meta.rival, true); assert.equal(g.init().cpu, null);
  const { t } = play(g, [treeBot(g, 1, { seed: 1 })]);
  assert.ok(g.over && t <= meta.seconds); assert.equal(g.state().s[CPU], undefined);
  const r = g.result(); assert.deepEqual(r.order, [[1]]); assert.equal(r.scores[1], [3, 4, 5, 6, 7, 8].reduce((a, b) => a + b + WHOLE, 0)); assert.equal(r.cpu, undefined);
  const on = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: true }); play(on, []);
  const was = mk(1, 3); play(was, []); assert.deepEqual(on.result(), was.result(), 'rivals on = as before');
});

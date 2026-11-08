import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, closeness, spotOn, settleRound, hintFor, ducksOf, THINGS, HINTS, BANDS, ROUNDS, START_S, GUESS_S, REVEAL_S, END_S, HINT_GAP, SPOT_BONUS, CLOSEST_BONUS, MAX_GUESS } from '../js/games/tip-the-scales/sim.js';
import { ICONS } from '../js/games/tip-the-scales/icons.js';

const mk = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty: 'normal' });
const step = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const toGuess = g => { const r = g.state().round; let k = 0; while (!(g.state().phase === 'guess' && g.state().round > r) && k++ < 5000) g.step(0.05); };
const toReveal = g => { let k = 0; while (g.state().phase !== 'reveal' && k++ < 5000) g.step(0.05); return g.state().reveal; };
const answer = g => ducksOf(THINGS.find(t => t.id === g.state().thing).kg);

test('meta and data: 30+ things, every band stocked, an icon for each, hints never give it away', () => {
  assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.match(meta.blurb, /!$/); assert.equal(meta.css, true);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4);
  assert.ok(THINGS.length >= 30); assert.equal(new Set(THINGS.map(t => t.id)).size, THINGS.length);
  for (const t of [...THINGS, ...HINTS]) { assert.ok(ICONS[t.icon], t.icon); assert.ok(t.kg > 0); assert.doesNotMatch(t.name, /muster|ember|veil/i); }
  assert.ok(ICONS.duck);
  for (const [lo, hi] of BANDS) assert.ok(THINGS.filter(t => ducksOf(t.kg) >= lo && ducksOf(t.kg) < hi).length >= 5, `band ${lo}-${hi}`);
  for (const t of THINGS) { const h = hintFor(t); assert.ok(h); assert.ok(Math.abs(Math.log(ducksOf(h.kg) / ducksOf(t.kg))) > Math.log(HINT_GAP) - 1e-9, `${t.id}: hint ${h.id} too close`); }
  assert.ok(START_S + ROUNDS * (GUESS_S + REVEAL_S) + END_S + 1 <= meta.seconds);
});

test('closeness is by ratio: double and half score the same; 0 at three times off', () => {
  assert.equal(closeness(100, 100), 10); assert.equal(closeness(200, 100), closeness(50, 100)); assert.equal(closeness(300, 100), 0); assert.equal(closeness(33, 100), 0);
  assert.equal(closeness(null, 100), 0); assert.ok(closeness(150, 100) > closeness(200, 100));
  assert.ok(spotOn(109, 100) && spotOn(91, 100) && !spotOn(112, 100) && !spotOn(null, 100));
  let r = settleRound({ 1: 100, 2: 150, 3: 60 }, 100, [1, 2, 3]);
  assert.deepEqual(r.closest, [1]); assert.deepEqual(r.spot, [1]); assert.equal(r.gain[1], 10 + SPOT_BONUS + CLOSEST_BONUS);
  r = settleRound({ 1: 50, 2: 200 }, 100, [1, 2, 3]); assert.deepEqual(r.closest, [1, 2], 'half and double tie'); assert.equal(r.gain[3], 0);
  r = settleRound({ 1: 100 }, 100, [1]); assert.deepEqual(r.closest, [], 'alone: no closest bonus');
});

test('four rounds, one thing per size band, smallest first, all from the seed; the answer is not public until the reveal', () => {
  const g = mk(2), h = mk(2);
  for (let i = 0; i < ROUNDS; i++) {
    toGuess(g); toGuess(h);
    const s = g.state(); assert.equal(s.round, i); assert.deepEqual([s.thing, s.hint], [h.state().thing, h.state().hint]);
    const n = answer(g); assert.ok(n >= BANDS[i][0] && n < BANDS[i][1]);
    assert.equal(s.hint, hintFor(THINGS.find(t => t.id === s.thing)).id);
    assert.ok(!('n' in s) && !('reveal' in s), 'no answer in the state while guessing');
    assert.ok(!JSON.stringify(s).includes('"n"'));
    assert.equal(toReveal(g).n, n);
  }
});

test('guessing: drafts count, OK locks, everyone locked skips the wait, bad input refused', () => {
  const g = mk(3); toGuess(g);
  const n = answer(g);
  g.act(1, 'guess', { n, ok: true }); g.act(2, 'guess', { n: n * 2 });
  for (const bad of [{ n: 0 }, { n: -3 }, { n: 1.5 }, { n: '7' }, { n: MAX_GUESS + 1 }, null, 7]) g.act(3, 'guess', bad);
  g.act(9, 'guess', { n: 5, ok: true });
  assert.equal(g.priv(3).guess, null); assert.deepEqual(g.state().in, [1]); assert.deepEqual(g.state().typing, [2]);
  const r = toReveal(g);
  assert.equal(r.guesses[2], n * 2, 'the draft counted'); assert.equal(r.guesses[3], undefined);
  assert.deepEqual(r.spot, [1]); assert.equal(g.state().scores[1], 10 + SPOT_BONUS + CLOSEST_BONUS);
  g.act(1, 'guess', { n: 5, ok: true }); assert.equal(g.state().reveal.guesses[1], n, 'no guessing during the reveal');
  toGuess(g); g.act(1, 'guess', { n: 5 }); g.act(1, 'guess', { n: null }); assert.equal(g.priv(1).guess, null);
  for (const p of [1, 2, 3]) g.act(p, 'guess', { n: 10, ok: true });
  step(g, 1.05); assert.equal(g.state().phase, 'reveal');
});

test('a whole game for 1-4 players ends in time with every player once in the order', () => {
  for (let n = 1; n <= 4; n++) {
    const g = mk(n, 10 + n); let t = 0;
    while (!g.over && t < meta.seconds) {
      const s = g.state();
      if (s.phase === 'guess' && s.thing) { const a = answer(g); for (let p = 1; p <= n; p++) g.act(p, 'guess', { n: Math.max(1, Math.round(a * (1 + (p - 1) * 0.3))), ok: true }); }
      g.step(0.05); t += 0.05;
    }
    assert.ok(g.over, `${n} players ended`);
    const res = g.result();
    assert.deepEqual(res.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(res.unit, 'points');
    if (n > 1) assert.deepEqual(res.order[0], [1], 'always spot on wins');
    if (n === 1) assert.equal(res.scores[1], ROUNDS * (10 + SPOT_BONUS));
  }
});

test('nobody guesses: ends by the clock inside meta.seconds, everyone tied on 0', () => {
  for (const n of [1, 3]) {
    const g = mk(n); let t = 0; for (; t < meta.seconds + 3 && !g.over; t += 0.05) g.step(0.05);
    assert.ok(g.over); assert.ok(t <= meta.seconds);
    assert.equal(g.result().order.length, 1); assert.ok(Object.values(g.result().scores).every(v => v === 0));
  }
});

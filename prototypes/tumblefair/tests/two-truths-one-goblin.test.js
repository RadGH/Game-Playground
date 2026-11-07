import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, timing, FIB, CATCH, FOOL, SHARP, READY_S } from '../js/games/two-truths-one-goblin/sim.js';
import { makeStall, dealClaims, claimsAbout, check, SIZE, SHELVES } from '../js/games/two-truths-one-goblin/cards.js';

// Expansion 1 M4 rebuild: look at the prize stall, then spot the one claim that is a lie.
const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const toPhase = (g, ph) => { let k = 0; while (g.state().phase !== ph && !g.over && k++ < 5000) g.step(0.05); };
const shape = (r, pids) => { const all = r.order.flat(); assert.equal(all.length, pids.length); assert.deepEqual([...all].sort(), [...pids].sort()); assert.ok(!('coop' in r)); };
/** A guesser with a perfect memory: remembers the stall from the show phase, taps the claim that is false. */
const lieOf = (g, stall) => g.state().cards.findIndex(c => check({ slots: stall, counts: countsOf(stall) }, c) === false);
const countsOf = slots => { const c = {}; for (const row of slots) for (const id of row) if (id) c[id] = (c[id] || 0) + 1; return c; };

test('M4: every claim is about the prize stall everyone saw — truths check out, lies do not', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 80; seed++) {
    const r = makeRng(seed), st = makeStall(r, d);
    const total = Object.values(st.counts).reduce((a, b) => a + b, 0);
    assert.equal(total, SIZE[d].items); assert.equal(Object.keys(st.counts).length, SIZE[d].kinds);
    assert.equal(st.slots.length, SHELVES.length); assert.equal(st.slots.flat().filter(Boolean).length, total);
    for (const c of claimsAbout(st, makeRng(seed))) { assert.equal(check(st, c.truth), true, c.truth); assert.equal(check(st, c.lie), false, c.lie); }
    const deal = dealClaims(st, r);
    assert.equal(deal.truths.length, 2); assert.equal(deal.lies.length, 2);
    assert.ok(deal.truths.every(t => check(st, t) === true)); assert.ok(deal.lies.every(t => check(st, t) === false));
    assert.equal(new Set([...deal.truths, ...deal.lies]).size, 4, 'four different claims');
    assert.ok(!/name|letters|Teller|points/.test(deal.truths.join(' ') + deal.lies.join(' ')), 'nothing about the players themselves (the old unplayable deck)');
  }
});

test('the stall is shown, then hidden while the claims are up; the Teller alone sees the two lies to plant', () => {
  const g = mk(3, 11); toPhase(g, 'show');
  const s = g.state(); assert.ok(s.stall); assert.equal(s.cards, undefined, 'no claims while the stall is up');
  const t = s.teller; assert.equal(t, 1);
  assert.deepEqual(g.priv(t).lies, g.deal.lies); assert.equal(g.priv(2).lies, undefined);
  assert.ok(!JSON.stringify(s).includes(g.deal.lies[0]), 'the lies never leak into the public state');
  g.act(2, 'plant', 1); assert.equal(g.priv(t).planted, 0, 'only the Teller plants');
  g.act(t, 'plant', 1); assert.equal(g.priv(t).planted, 1);
  toPhase(g, 'guess');
  const gs = g.state(); assert.equal(gs.stall, undefined, 'stall covered while guessing');
  assert.ok(gs.cards.includes(g.deal.lies[1]) && !gs.cards.includes(g.deal.lies[0]), 'the planted lie is the one on the cards');
  assert.ok(g.deal.truths.every(x => gs.cards.includes(x)));
});

test('scoring: catch +2, fastest catch +1, Teller +2 per fooled guesser, no guess = nothing', () => {
  const g = mk(4, 5); toPhase(g, 'show'); const stall = g.state().stall; toPhase(g, 'guess');
  const gob = lieOf(g, stall), wrong = (gob + 1) % 3;
  g.step(0.3); g.act(3, 'guess', gob); g.step(0.3); g.act(2, 'guess', gob); g.act(4, 'guess', wrong); g.act(1, 'guess', gob);
  toPhase(g, 'reveal');
  const rv = g.state().reveal; assert.equal(rv.gob, gob);
  assert.deepEqual(rv.gain, { 1: FOOL, 2: CATCH, 3: CATCH + SHARP, 4: 0 }, 'the Teller (1) cannot guess; 3 was fastest');
});

test('everyone guessed ends the guessing early; guesses can change', () => {
  const g = mk(3, 8); toPhase(g, 'guess');
  g.act(2, 'guess', 0); g.act(2, 'guess', 2); g.act(3, 'guess', 1);
  assert.ok(g.state().left <= 2); toPhase(g, 'reveal'); assert.equal(g.state().reveal.guesses[2], 2);
});

test('2 players: equal points go to the quicker detective', () => {
  const g = mk(2, 21); let quick = 1;
  while (!g.over) {
    toPhase(g, 'show'); if (g.over) break; const stall = g.state().stall; toPhase(g, 'guess'); if (g.over) break;
    const st = g.state(), guesser = st.teller === 1 ? 2 : 1, gob = lieOf(g, stall);
    if (guesser === quick) g.act(guesser, 'guess', gob); else { g.step(2); g.act(guesser, 'guess', gob); }
    toPhase(g, 'reveal');
  }
  const r = g.result(); assert.equal(r.scores[1], r.scores[2]); assert.deepEqual(r.order, [[1], [2]]);
});

test('solo: Fib the Goblin is the computer Teller — it plants a lie, and scores when it fools you', () => {
  const g = mk(1, 31); toPhase(g, 'show');
  assert.equal(g.state().teller, FIB); assert.deepEqual(g.init().fib, { pid: FIB, name: 'Fib the Goblin' });
  const stall = g.state().stall; toPhase(g, 'guess');
  const gob = lieOf(g, stall); assert.ok(gob >= 0, 'one card is the lie'); g.act(1, 'guess', (gob + 1) % 3);
  toPhase(g, 'reveal'); assert.equal(g.state().scores[FIB], FOOL); assert.equal(g.state().scores[1], 0);
  const r = g.result(); shape(r, [1]); assert.ok(!(FIB in r.scores), 'Fib is never on the results');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a bot with a good memory finishes the game catching every lie`, () => {
  const g = mk(n, 40 + n); let guard = 0, stall = null, guessed = -1;
  while (!g.over && guard++ < 10000) {
    const s = g.state();
    if (s.phase === 'show') stall = s.stall;
    if (s.phase === 'guess' && guessed !== s.round) { guessed = s.round; for (let p = 1; p <= n; p++) if (p !== s.teller) g.act(p, 'guess', lieOf(g, stall)); }
    g.step(0.05);
  }
  assert.ok(g.over); const r = g.result(); shape(r, Array.from({ length: n }, (_, i) => i + 1));
  const T = timing(n);
  for (let p = 1; p <= n; p++) {
    const asGuesser = n === 1 ? T.rounds : T.rounds - Math.floor(T.rounds / n) - (p - 1 < T.rounds % n ? 1 : 0);
    assert.ok(r.scores[p] >= CATCH * asGuesser, `P${p} caught every lie (${r.scores[p]})`);
  }
});

test('every count and difficulty ends inside the clock, and with nobody playing nobody scores', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const n of [1, 2, 3, 4]) {
    const T = timing(n, d), worst = READY_S + T.rounds * (T.show + T.guess + T.reveal);
    assert.ok(worst <= meta.seconds, `${n}p ${d}: ${worst}s`);
    const g = mk(n, 9, d); let t = 0; while (!g.over && t < meta.seconds + 1) { g.step(0.05); t += 0.05; }
    assert.ok(g.over); const r = g.result(); shape(r, Array.from({ length: n }, (_, i) => i + 1));
    assert.ok(Object.values(r.scores).every(v => v === 0));
  }
});

test('junk input is ignored; same seed, same game', () => {
  const g = mk(2, 4); toPhase(g, 'guess');
  for (const bad of [-1, 3, 1.5, 'x', null]) g.act(2, 'guess', bad);
  g.act(99, 'guess', 0); g.act(g.state().teller, 'guess', 0);
  assert.deepEqual(g.state().guessed, []);
  const a = mk(3, 77), b = mk(3, 77); toPhase(a, 'guess'); toPhase(b, 'guess'); assert.deepEqual(a.state(), b.state());
});

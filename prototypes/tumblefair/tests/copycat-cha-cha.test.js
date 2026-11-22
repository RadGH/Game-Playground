// Copycat Cha-Cha: the show's schedule, judging each move on the phone's clock, flawless bonuses, the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, RULES, phaseAt, copyBeat, roundStart, showLength, maxScore, medalsFor, routine, LEAD, BEAT } from '../js/games/copycat-cha-cha/sim.js';

const make = (n, seed = 4, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 30 + i, seat: i, name: 'P' + i })), difficulty });
const until = (g, t) => { const ev = []; while (g.el < t - 1e-9 && !g.over) { g.step(0.05); ev.push(...g.events.splice(0)); } return ev; };
const beatT = k => LEAD + k * BEAT;

test('every difficulty fits in the clock, and the schedule walks watch -> cue -> copy -> review for each round', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const lens = RULES.lens[d];
    assert.ok(showLength(lens) + 0.6 < meta.seconds, `${d}: ${showLength(lens)} s`);
    for (let r = 0; r < lens.length; r++) {
      const b0 = roundStart(r, lens), L = lens[r];
      assert.deepEqual(phaseAt(beatT(b0), lens), { r, ph: 'watch', j: -1, k: b0 });
      for (let j = 0; j < L; j++) assert.equal(phaseAt(beatT(b0 + 1 + j), lens).j, j);
      assert.equal(phaseAt(beatT(b0 + L + 1), lens).ph, 'cue');
      for (let j = 0; j < L; j++) { const at = phaseAt(beatT(copyBeat(r, j, lens)), lens); assert.equal(at.ph, 'copy'); assert.equal(at.j, j); }
      assert.equal(phaseAt(beatT(copyBeat(r, L - 1, lens) + 1), lens).ph, 'review');
    }
    assert.equal(phaseAt(showLength(lens) + 1, lens).ph, 'end');
  }
});

test('routines: the right length, never three of one move running, never all one move; same seed = same show', () => {
  const rng = makeRng(9);
  for (let i = 0; i < 300; i++) {
    const L = 3 + (i % 6), s = routine(rng, L);
    assert.equal(s.length, L); assert.ok(new Set(s).size > 1);
    for (let j = 2; j < L; j++) assert.ok(!(s[j] === s[j - 1] && s[j] === s[j - 2]));
  }
  assert.deepEqual(make(2, 7).seqs, make(2, 7).seqs);
});

test('a perfect dancer scores the maximum: every move perfect plus a flawless bonus a round; doing nothing scores 0', () => {
  const g = make(2), lens = g.lens;
  for (let r = 0; r < lens.length; r++) for (let j = 0; j < lens[r]; j++) {
    const t = beatT(copyBeat(r, j, lens)); until(g, t); g.act(30, 'move', { t, m: g.seqs[r][j] });
  }
  const ev = until(g, meta.seconds + 1);
  assert.ok(g.over);
  const res = g.result();
  assert.equal(res.scores[30], maxScore(lens)); assert.equal(res.scores[31], 0);
  assert.deepEqual(res.order, [[30], [31]]);
  assert.equal(ev.filter(e => e.e === 'round').length, 1, 'only the last round is reviewed after the last move');
});

test('judging: perfect / good / off-beat / wrong; one move a beat; moves while watching score nothing', () => {
  const g = make(1, 5), lens = g.lens, W = RULES.window.normal;
  const at = (j, off) => beatT(copyBeat(0, j, lens)) + off;
  let ev = until(g, beatT(roundStart(0, lens) + 1));
  g.act(30, 'move', { t: g.el, m: 0 }); ev = g.events.splice(0);
  assert.equal(ev[0].q, 'wait');
  const got = [], press = (t, m) => { g.act(30, 'move', { t, m }); got.push(...g.events.splice(0).filter(e => e.e === 'move')); };
  until(g, at(0, 0)); press(at(0, W * 0.3), g.seqs[0][0]);
  until(g, at(1, W * 0.8)); press(at(1, W * 0.8), g.seqs[0][1]);
  press(at(1, W * 0.9), g.seqs[0][1]);                                              // a second press on the same beat
  until(g, at(2, 0.3)); press(at(2, -0.3), (g.seqs[0][2] + 1) % 4);
  assert.deepEqual(got.map(e => e.q), ['P', 'G', 'double', 'X']);
  assert.deepEqual(got.map(e => e.add ?? null), [3, 2, null, 0]);
  // an off-beat but right move scores 1 (next round, first slot, well off the beat)
  const t1 = beatT(copyBeat(1, 0, lens)) + W * 1.8; until(g, t1); press(t1, g.seqs[1][0]);
  assert.equal(got.at(-1).q, 'O'); assert.equal(got.at(-1).add, 1);
  assert.equal(g.state().sc[30], 3 + 2 + 1);
});

test('the server refuses times from the future or the far past, junk, and non-players', () => {
  const g = make(2), lens = g.lens, t = beatT(copyBeat(0, 0, lens));
  until(g, t);
  for (const d of [null, 4, { t: 'x', m: 0 }, { t, m: 7 }, { t, m: 1.5 }, { t: t + 2, m: 0 }, { t: t - 3, m: 0 }]) g.act(30, 'move', d);
  g.act(99, 'move', { t, m: g.seqs[0][0] });
  g.act(30, 'dance', { t, m: g.seqs[0][0] });
  assert.equal(g.events.filter(e => e.e === 'move').length, 0);
  assert.equal(g.state().sc[30], 0);
});

test('a round review counts missed moves and pays the flawless bonus only for all-right, all-on-beat', () => {
  const g = make(2, 11), lens = g.lens;
  for (let j = 0; j < lens[0]; j++) { const t = beatT(copyBeat(0, j, lens)); until(g, t); g.act(30, 'move', { t, m: g.seqs[0][j] }); if (j > 0) g.act(31, 'move', { t, m: g.seqs[0][j] }); }
  const ev = until(g, beatT(copyBeat(0, lens[0] - 1, lens)) + BEAT);
  const r = ev.find(e => e.e === 'round');
  assert.ok(r, 'round 0 reviewed');
  assert.deepEqual(r.res[30], [lens[0], lens[0], 1]);
  assert.deepEqual(r.res[31], [lens[0] - 1, lens[0], 0]);
  assert.equal(g.state().mk?.[31]?.[0] ?? '-', '-');
});

test('solo: medals below the maximum, in order; every player count ends by itself with a whole result', () => {
  for (const d of ['easy', 'normal', 'hard']) { const m = medalsFor(RULES.lens[d]); assert.ok(m[0] < m[1] && m[1] < m[2] && m[2] < maxScore(RULES.lens[d])); }
  for (let n = 1; n <= 4; n++) {
    const g = make(n, n);
    assert.equal(g.init().solo, n === 1);
    until(g, meta.seconds + 2);
    assert.ok(g.over);
    const r = g.result(); assert.equal(r.order.flat().length, n);
  }
});

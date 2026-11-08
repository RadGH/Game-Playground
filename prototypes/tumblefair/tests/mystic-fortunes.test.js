import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, dealHand, soloScore, READY_S, FILL_S, READ_S, VOTE_S, REVEAL_S, HAND, MOOD_IN_HAND, VOTE_PTS, FULL_PTS, MABEL_PTS } from '../js/games/mystic-fortunes/sim.js';
import { CARDS, KINDS, TEMPLATES, MOOD_IDS, MOODS, blanksOf, pieces, sentence, moodCount } from '../js/games/mystic-fortunes/cards.js';

const mk = (n, seed = 5) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty: 'normal' });
const run = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const until = (g, phase) => { for (let i = 0; i < 4000 && g.state().phase !== phase && !g.over; i++) g.step(0.05); assert.equal(g.state().phase, phase); };
const placed = r => r.order.flat().sort((a, b) => a - b);
const fillAll = (g, p, pickFn = h => h[0]) => g.priv(p).hand.forEach((h, b) => g.act(p, 'pick', { b, c: pickFn(h, b) }));

test('meta and the cards: 40+ per kind, every mood in every kind, 2-3 blanks a template, clean words', () => {
  assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.match(meta.blurb, /!$/); assert.equal(meta.css, true);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4);
  for (const k of KINDS) {
    assert.ok(CARDS[k].length >= 40, `${k}: ${CARDS[k].length}`);
    assert.equal(new Set(CARDS[k].map(c => c.text)).size, CARDS[k].length, `${k}: no card twice`);
    for (const m of MOOD_IDS) assert.ok(CARDS[k].filter(c => c.tags.includes(m)).length >= MOOD_IN_HAND + 2, `${k} has ${MOODS[m]} cards`);
    for (const c of CARDS[k]) assert.ok(c.tags.every(t => MOOD_IDS.includes(t)), c.text);
  }
  assert.ok(TEMPLATES.length >= 12);
  for (let t = 0; t < TEMPLATES.length; t++) { const b = blanksOf(t); assert.ok(b.length >= 2 && b.length <= 3); assert.equal(new Set(b).size, b.length); assert.ok(b.every(k => KINDS.includes(k))); }
  const words = [meta.title, meta.blurb, ...meta.how, ...TEMPLATES, ...KINDS.flatMap(k => CARDS[k].map(c => c.text))];
  for (const s of words) assert.doesNotMatch(s, /muster|ember|veil/i, s);
  assert.ok(READY_S + FILL_S + READ_S * 4 + VOTE_S + REVEAL_S + 1 <= meta.seconds);
});

test('sentences: capitals where a sentence starts, blanks shown as ___', () => {
  const t = TEMPLATES.indexOf('Beware! {thing} will {do} you {place}.');
  assert.equal(sentence(t, [0, 0, 0]), `Beware! ${CARDS.thing[0].text[0].toUpperCase() + CARDS.thing[0].text.slice(1)} will ${CARDS.do[0].text} you ${CARDS.place[0].text}.`);
  assert.equal(sentence(t, [-1, -1, -1]), 'Beware! ___ will ___ you ___.');
  const t2 = TEMPLATES.indexOf('Great luck is coming: you will {do} {thing} {place}.');
  assert.ok(pieces(t2).filter(p => p.blank != null).every(p => !p.cap), 'no capital after a colon');
});

test('hands: six different cards, at least two that suit the mood', () => {
  for (let seed = 1; seed < 60; seed++) for (const k of KINDS) {
    const mood = MOOD_IDS[seed % MOOD_IDS.length], h = dealHand(makeRng(seed), k, mood);
    assert.equal(h.length, HAND); assert.equal(new Set(h).size, HAND);
    assert.ok(h.filter(c => CARDS[k][c].tags.includes(mood)).length >= MOOD_IN_HAND);
  }
});

test('writing is private and checked against your own hand; nothing public about a fortune before the reading', () => {
  const g = mk(3); const P = g.priv(1);
  g.act(1, 'pick', { b: 0, c: P.hand[0][0] }); assert.equal(g.priv(1).pick[0], -1, 'not before the fill phase');
  until(g, 'fill');
  g.act(1, 'pick', { b: 0, c: P.hand[0][2] }); assert.equal(g.priv(1).pick[0], P.hand[0][2]);
  const notMine = CARDS[blanksOf(P.t)[0]].map((_, i) => i).find(i => !P.hand[0].includes(i));
  for (const bad of [{ b: 0, c: notMine }, { b: 9, c: 0 }, { b: 0 }, { b: '0', c: P.hand[0][0] }, null, 3, { b: 0, c: -2 }]) g.act(1, 'pick', bad);
  g.act(9, 'pick', { b: 0, c: P.hand[0][0] });
  assert.equal(g.priv(1).pick[0], P.hand[0][2], 'junk refused');
  g.act(1, 'done', true); assert.equal(g.priv(1).done, false, 'not done with empty blanks');
  g.act(1, 'pick', { b: 0, c: -1 }); assert.equal(g.priv(1).pick[0], -1, 'a card can be taken back');
  const s = JSON.stringify(g.state()); assert.ok(!s.includes('list') && !s.includes('"t"'), 'no fortune text in public while writing');
  assert.notEqual(g.priv(1).for, 1, 'you write for someone else');
});

test('everyone done skips the wait; the reading shows each started fortune; untouched ones are skipped; spirits finish half-done ones', () => {
  const g = mk(4, 12); until(g, 'fill');
  fillAll(g, 1); fillAll(g, 2); g.act(3, 'pick', { b: 0, c: g.priv(3).hand[0][1] });
  g.act(1, 'done', true); g.act(2, 'done', true);
  until(g, 'read');
  const s = g.state();
  assert.equal(s.list.length, 3, 'player 4 wrote nothing: no fortune'); assert.equal(s.cur, 0);
  assert.ok(!JSON.stringify(s).includes('"by"'), 'the writer is not public yet');
  const f3 = s.list[g.priv(3).mine]; assert.ok(f3.c.every(c => c >= 0)); assert.ok(f3.auto.length >= 1);
  assert.equal(g.priv(4).mine, -1);
  for (const f of s.list) assert.ok(f.c.every((c, b) => c >= 0 && c < CARDS[blanksOf(f.t)[b]].length));
});

test('votes: never your own; 3 a vote, +1 full, +2 Mabel\'s favourite; all voted ends early', () => {
  const g = mk(3, 21), mood = g.init().mood; until(g, 'fill');
  const best = (h, b, p) => h.find(c => CARDS[blanksOf(g.priv(p).t)[b]][c].tags.includes(mood));
  fillAll(g, 1, (h, b) => best(h, b, 1));                                        // all mood cards: Mabel's favourite
  fillAll(g, 2, (h, b) => h.find(c => !CARDS[blanksOf(g.priv(2).t)[b]][c].tags.includes(mood)) ?? h[0]);
  fillAll(g, 3, (h, b) => h.find(c => !CARDS[blanksOf(g.priv(3).t)[b]][c].tags.includes(mood)) ?? h[0]);
  for (const p of [1, 2, 3]) g.act(p, 'done', true);
  until(g, 'vote');
  const m = p => g.priv(p).mine;
  g.act(1, 'vote', m(1)); assert.equal(g.priv(1).vote, null, 'own refused');
  for (const bad of [-1, 3, '0', 1.5]) g.act(2, 'vote', bad); assert.equal(g.priv(2).vote, null);
  g.act(1, 'vote', m(2)); g.act(2, 'vote', m(3)); g.act(3, 'vote', m(2));
  run(g, 1.1); assert.equal(g.state().phase, 'reveal');
  const r = g.state().reveal, sc = g.state().scores;
  assert.equal(r.favourite, 1);
  assert.deepEqual(r.got, { 1: 0, 2: 2, 3: 1 });
  assert.equal(sc[1], FULL_PTS + MABEL_PTS); assert.equal(sc[2], 2 * VOTE_PTS + FULL_PTS); assert.equal(sc[3], VOTE_PTS + FULL_PTS);
  run(g, REVEAL_S + 0.1); assert.ok(g.over);
  assert.deepEqual(g.result().order, [[2], [3], [1]]); assert.equal(g.result().unit, 'points');
});

test('alone: no vote, 2 a blank you filled + 3 a mood card; the spirits\' blanks score nothing', () => {
  const g = mk(1, 9), mood = g.init().mood; until(g, 'fill');
  assert.equal(g.priv(1).for, 1);
  const P = g.priv(1), ks = blanksOf(P.t), pick = P.hand.map((h, b) => h.find(c => CARDS[ks[b]][c].tags.includes(mood)));
  pick.forEach((c, b) => g.act(1, 'pick', { b, c })); g.act(1, 'done', true);
  run(g, 0.6); assert.equal(g.state().phase, 'read'); run(g, READ_S + 0.1);
  assert.equal(g.state().phase, 'reveal'); assert.equal(g.state().scores[1], ks.length * 5);
  assert.equal(soloScore(P.t, pick, mood), ks.length * 5);
  run(g, REVEAL_S + 0.1); assert.ok(g.over); assert.deepEqual(g.result().order, [[1]]);
  const h = mk(1, 9); until(h, 'fill'); h.act(1, 'pick', { b: 0, c: h.priv(1).hand[0][0] }); until(h, 'reveal');
  const c0 = h.priv(1).hand[0][0], k0 = blanksOf(h.priv(1).t)[0];
  assert.equal(h.state().scores[1], 2 + (CARDS[k0][c0].tags.includes(h.init().mood) ? 3 : 0), 'only your own card counts');
});

test('nobody does anything: ends inside meta.seconds for 1-4 players, all on 0; same seed, same game', () => {
  for (const n of [1, 2, 3, 4]) {
    const g = mk(n, 30 + n); let t = 0;
    for (; t < meta.seconds + 3 && !g.over; t += 0.05) g.step(0.05);
    assert.ok(g.over, `${n}: ended`); assert.ok(t <= meta.seconds, `${n}: ${t.toFixed(1)} s`);
    const r = g.result(); assert.deepEqual(placed(r), Array.from({ length: n }, (_, i) => i + 1));
    assert.ok(Object.values(r.scores).every(v => v === 0));
  }
  const a = mk(4, 77), b = mk(4, 77); assert.deepEqual(a.init(), b.init()); for (const p of [1, 2, 3, 4]) assert.deepEqual(a.priv(p), b.priv(p));
  const c = mk(2, 3); until(c, 'fill'); fillAll(c, 1); assert.deepEqual(placed(c.result()), [1, 2], 'result() mid-game places everyone');
  assert.equal(moodCount(0, [-1, -1, -1], 'f'), 0);
});

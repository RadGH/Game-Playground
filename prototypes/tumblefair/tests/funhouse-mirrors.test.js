import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, silliness, cleanWarp, dealFaces, plain, KEYS, WARPS, TINTS, PROPS, READY_S, WARP_S, SHOW_S, VOTE_S, REVEAL_S, VOTE_PTS, DONE_PTS, SILLY_PTS } from '../js/games/funhouse-mirrors/sim.js';
import { PROP_SVG, warpWords } from '../js/games/funhouse-mirrors/mirror.js';

const mk = (n, seed = 5) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty: 'normal' });
const run = (g, s) => { for (let t = 0; t < s - 1e-9 && !g.over; t += 0.05) g.step(0.05); };
const until = (g, phase) => { for (let i = 0; i < 4000 && g.state().phase !== phase && !g.over; i++) g.step(0.05); assert.equal(g.state().phase, phase); };
const placed = r => r.order.flat().sort((a, b) => a - b);
const W = o => ({ ...plain(), ...o });

test('meta and data: the contract, clean names, a prop drawing for every prop', () => {
  assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.match(meta.blurb, /!$/);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.equal(meta.card, 'card-' + meta.id); assert.equal(meta.css, true);
  assert.equal(PROP_SVG.length, PROPS.length); assert.equal(TINTS.length, WARPS.tint[1] + 1); assert.equal(PROPS.length, WARPS.prop[1] + 1);
  for (const s of [meta.title, meta.blurb, ...meta.how, ...TINTS, ...PROPS]) assert.doesNotMatch(s, /muster|ember|veil/i);
  assert.ok(READY_S + WARP_S + SHOW_S * 4 + VOTE_S + REVEAL_S + 1 <= meta.seconds);
});

test('silliness and warp checks', () => {
  assert.equal(silliness(plain()), 0);
  assert.equal(silliness(W({ tall: 3, wide: -3, bulge: 3, twist: -3, wobble: 3, tint: 2, prop: 1 })), 18);
  assert.deepEqual(cleanWarp(W({ tall: 2 })), W({ tall: 2 }));
  for (const bad of [null, 5, 'x', [], W({ tall: 4 }), W({ wobble: -1 }), W({ prop: 8 }), W({ tint: 1.5 }), W({ wide: '1' }), { tall: 1 }, { ...plain(), extra: 1 }]) assert.equal(cleanWarp(bad), null, JSON.stringify(bad));
  assert.equal(warpWords(plain()), 'Plain'); assert.match(warpWords(W({ tall: 1, prop: 3 })), /Tall · Party hat/);
});

test('faces: nobody gets their own (alone: yourself), everyone gets one', () => {
  for (let seed = 1; seed < 40; seed++) for (const n of [2, 3, 4]) {
    const pids = Array.from({ length: n }, (_, i) => i + 1), of = dealFaces(makeRng(seed), pids);
    assert.deepEqual(Object.values(of).sort(), pids); for (const p of pids) assert.notEqual(of[p], p);
  }
  assert.deepEqual(dealFaces(makeRng(1), [7]), { 7: 7 });
});

test('warping is private, checked, and only during the warp phase', () => {
  const g = mk(3);
  g.act(1, 'warp', W({ tall: 2 })); assert.equal(g.priv(1).warp.tall, 0, 'not before the warp phase');
  until(g, 'warp');
  g.act(1, 'warp', W({ tall: 2, prop: 3 })); assert.deepEqual(g.priv(1).warp, W({ tall: 2, prop: 3 }));
  for (const bad of [W({ tall: 9 }), null, 'x', { tall: 1 }]) g.act(1, 'warp', bad);
  g.act(9, 'warp', W({ wide: 1 }));
  assert.deepEqual(g.priv(1).warp, W({ tall: 2, prop: 3 }), 'junk refused');
  assert.ok(!JSON.stringify(g.state()).includes('"w"') && g.state().show === undefined, 'no mirror is public while warping');
  g.act(1, 'vote', 0); assert.equal(g.priv(1).vote, null);
  g.act(1, 'done', 'yes'); assert.equal(g.priv(1).done, false);
});

test('everyone done skips the wait; the show is every mirror once, maker hidden until the reveal', () => {
  const g = mk(4, 11); until(g, 'warp');
  for (const p of [1, 2, 3, 4]) { g.act(p, 'warp', W({ tall: p - 2, prop: p })); g.act(p, 'done', true); }
  run(g, 0.6); assert.equal(g.state().phase, 'show');
  const s = g.state();
  assert.equal(s.show.length, 4); assert.equal(s.cur, 0);
  assert.ok(!JSON.stringify(s).includes('"by"'), 'who made which is not public yet');
  assert.deepEqual(s.show.map(e => e.of).sort(), [1, 2, 3, 4]);
  for (const p of [1, 2, 3, 4]) { const m = g.priv(p).mine; assert.equal(s.show[m].of, g.priv(p).of); assert.deepEqual(s.show[m].w, g.priv(p).warp); }
  const seen = new Set(); while (g.state().phase === 'show') { seen.add(g.state().cur); g.step(0.05); }
  assert.deepEqual([...seen], [0, 1, 2, 3]); assert.equal(g.state().phase, 'vote');
});

test('votes: never your own; points = 3 a vote + finished + silliest; ends early when all voted', () => {
  const g = mk(3, 21); until(g, 'warp');
  g.act(1, 'warp', W({ tall: 3, wide: 3, prop: 2 })); g.act(2, 'warp', W({ tall: 1 })); g.act(3, 'warp', W({ bulge: -2, wobble: 2, tint: 1 }));
  until(g, 'vote');
  const m = p => g.priv(p).mine;
  g.act(1, 'vote', m(1)); assert.equal(g.priv(1).vote, null, 'own refused');
  for (const bad of [-1, 3, 1.5, '0', null]) g.act(2, 'vote', bad); assert.equal(g.priv(2).vote, null);
  g.act(1, 'vote', m(3)); g.act(2, 'vote', m(3)); g.act(3, 'vote', m(1));
  run(g, 1.1); assert.equal(g.state().phase, 'reveal');
  const r = g.state().reveal, sc = g.state().scores;
  assert.deepEqual(r.got, { 1: 1, 2: 0, 3: 2 }); assert.deepEqual(r.silliest, [1]);
  assert.equal(sc[1], VOTE_PTS + DONE_PTS + SILLY_PTS); assert.equal(sc[2], 0); assert.equal(sc[3], 2 * VOTE_PTS + DONE_PTS);
  assert.equal(r.by[m(2)], 2);
  run(g, REVEAL_S + 0.1); assert.ok(g.over);
  const res = g.result(); assert.deepEqual(res.order, [[3], [1], [2]]); assert.equal(res.unit, 'points');
});

test('two players vote for each other; alone, silliness is the score and there is no vote', () => {
  const g = mk(2, 3); until(g, 'warp');
  g.act(1, 'warp', W({ tall: 2 })); g.act(2, 'warp', W({ tall: 3, prop: 4 }));
  until(g, 'vote'); g.act(1, 'vote', 1 - g.priv(1).mine); g.act(2, 'vote', 1 - g.priv(2).mine); run(g, 1.1);
  assert.equal(g.state().phase, 'reveal'); assert.deepEqual(g.state().reveal.got, { 1: 1, 2: 1 });
  assert.ok(g.state().scores[2] > g.state().scores[1], 'the sillier mirror breaks the tie');
  const s = mk(1, 4); until(s, 'warp');
  assert.equal(s.priv(1).of, 1, 'alone you warp your own face');
  s.act(1, 'warp', W({ tall: 3, wide: -2, wobble: 1, prop: 5 })); s.act(1, 'done', true);
  run(s, 0.6); assert.equal(s.state().phase, 'show'); run(s, SHOW_S + 0.1);
  assert.equal(s.state().phase, 'reveal'); assert.equal(s.state().scores[1], 3 + 2 + 1 + 2);
  run(s, REVEAL_S + 0.1); assert.ok(s.over); assert.deepEqual(s.result().order, [[1]]);
});

test('nobody does anything: ends inside meta.seconds for 1-4 players, everyone placed once on 0', () => {
  for (const n of [1, 2, 3, 4]) {
    const g = mk(n, 30 + n); let t = 0;
    for (; t < meta.seconds + 3 && !g.over; t += 0.05) g.step(0.05);
    assert.ok(g.over, `${n}: ended`); assert.ok(t <= meta.seconds, `${n}: ${t.toFixed(1)} s`);
    const r = g.result(); assert.deepEqual(placed(r), Array.from({ length: n }, (_, i) => i + 1));
    assert.ok(Object.values(r.scores).every(v => v === 0));
  }
});

test('result() mid-game still places everyone; the same seed plays the same', () => {
  const g = mk(3, 8); until(g, 'warp'); g.act(2, 'warp', W({ tall: 3 }));
  assert.deepEqual(placed(g.result()), [1, 2, 3]);
  const a = mk(4, 77), b = mk(4, 77); for (const p of [1, 2, 3, 4]) assert.deepEqual(a.priv(p), b.priv(p));
  until(a, 'show'); until(b, 'show'); assert.deepEqual(a.state().show, b.state().show);
});

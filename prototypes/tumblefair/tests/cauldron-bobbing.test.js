import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeEyes, eyeX, eyeD, biteable, settle, bite, newLane, ZONE, SURFACE, COUNT_S, PLAY_S, END_S, LAG_S, AHEAD_S, NEXT_S, SPLASH_S, YUCK_S, TOAD_LIFE, EYES, STREAK, STREAK_BONUS } from '../js/games/cauldron-bobbing/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const mk = (n, seed = 5, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'halloween' });
const placed = r => r.order.flat().sort((a, b) => a - b);
const toPlay = g => { while (g.state().phase === 'count') g.step(0.05); };
const until = (g, t) => { toPlay(g); while (g.state().el < t - 1e-9 && !g.over) g.step(0.05); };
const Z = ZONE.normal;
/** First s >= after where eyeball e is (inside) biteable with a margin, or not under the face at all. */
function when(e, from, inside, after = 0, zone = Z) {
  for (let s = after; s < 15; s += 0.005) {
    const x = Math.abs(eyeX(e, s)), d = eyeD(e, s);
    if (inside ? x <= zone[e.kind] * 0.7 && d >= SURFACE[e.kind] + 0.1 : x > zone[e.kind] * 1.5) return +(from + s).toFixed(3);
  }
  return null;
}

test('meta: a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(!eligible(2, [], null).includes(meta.id)); assert.ok(eligible(2, [], 'halloween').includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(COUNT_S + PLAY_S + END_S <= meta.seconds && meta.seconds >= 45 && meta.seconds <= 75);
});

test('the eyeballs: same seed same eyeballs; plain first, then gold and toads (never two toads in a row); every one comes up under the face within a few seconds', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 20; seed++) {
    const a = makeEyes(makeRng(seed), d);
    assert.deepEqual(a, makeEyes(makeRng(seed), d)); assert.equal(a.length, EYES);
    assert.equal(a[0].kind, 'red'); assert.equal(a[1].kind, 'red');
    for (let k = 1; k < a.length; k++) assert.ok(!(a[k].kind === 'toad' && a[k - 1].kind === 'toad'));
    const kinds = new Set(a.map(x => x.kind)); assert.ok(kinds.has('gold') && kinds.has('toad'));
    for (const e of a) {
      let s = 0; while (s < 8 && !biteable(e, s, ZONE[d])) s += 0.01;
      assert.ok(s < 7, `seed ${seed} ${d}: every eyeball can be bitten within a few seconds (${s})`);
      for (let q = 0; q < 6; q += 0.1) { assert.ok(Math.abs(eyeX(e, q)) <= 1); assert.ok(Math.abs(eyeD(e, q)) <= 1); }
      if (e.kind === 'toad') assert.equal(e.life, TOAD_LIFE);
    }
  }
  assert.ok(ZONE.hard.red < ZONE.normal.red && ZONE.normal.red < ZONE.easy.red, 'harder = a narrower bite zone');
  const avg = d => makeEyes(makeRng(3), d).reduce((n, e) => n + e.w, 0) / EYES;
  assert.ok(avg('hard') > avg('normal') && avg('normal') > avg('easy'), 'harder = quicker eyeballs');
});

test('bite(): under you and up = the eyeball; under you but sunk = "too deep"; off to the side = splash; toad -1; streak bonus', () => {
  // x = 0.8 sin(2s), depth = sin(s + pi/2) = cos(s): at s = pi/2 x = 0 and depth = 0 (sunk below the red line 0.05)
  const mkE = (kind, vph) => ({ kind, a: 0.8, w: 2, ph: 0, a2: 0, w2: 1, ph2: 0, v: 1, vph, ...(kind === 'toad' ? { life: TOAD_LIFE } : {}) });
  const eyes = [mkE('red', Math.PI / 2), mkE('red', 0), mkE('gold', 0), mkE('red', 0), mkE('toad', 0), mkE('red', 0)];
  const L = newLane();
  assert.equal(bite(L, eyes, 0.2, Z), 'splash'); assert.equal(L.stun, 0.2 + SPLASH_S); assert.equal(L.k, 0);
  assert.equal(bite(L, eyes, 0.9, Z), null, 'still wiping your face');
  assert.equal(bite(L, eyes, Math.PI / 2, Z), 'deep', 'under the face but sunk'); assert.equal(L.k, 0); assert.equal(L.deep, 1);
  // eyeball 0 again later: s = 3pi/2 -> x = 0, depth = cos(3pi/2) = 0 (still sunk); s = pi -> x 0, depth -1; s = 2pi -> x 0, depth 1
  assert.equal(bite(L, eyes, 2 * Math.PI, Z), 'red'); assert.equal(L.score, 1); assert.equal(L.run, 1);
  // eyeball 1: vph 0 -> depth = sin(s); at s = pi/2 depth = 1, x = 0
  let t = L.from + Math.PI / 2; assert.equal(bite(L, eyes, t, Z), 'red'); assert.equal(L.score, 2);
  t = L.from + Math.PI / 2; assert.equal(bite(L, eyes, t, Z), 'gold'); assert.equal(L.score, 2 + 3 + STREAK_BONUS, 'three in a row = bonus'); assert.equal(L.run, 0); assert.equal(L.bonus, 1);
  t = L.from + Math.PI / 2; assert.equal(bite(L, eyes, t, Z), 'red');
  t = L.from + Math.PI / 2; assert.equal(bite(L, eyes, t, Z), 'toad'); assert.equal(L.run, 0, 'the toad breaks the streak'); assert.equal(L.yuck, 1); assert.equal(L.from, t + YUCK_S);
  assert.equal(bite(L, eyes, t - 1, Z), null, 'never back in time');
  const M = newLane(); M.k = 4; M.from = 10;
  settle(M, eyes, 10 + TOAD_LIFE - 0.01); assert.equal(M.k, 4);
  settle(M, eyes, 10 + TOAD_LIFE); assert.equal(M.k, 5, 'an unbitten toad paddles off');
  const N = newLane(); N.k = 4; assert.equal(bite(N, eyes, Math.PI / 2, Z), 'toad'); assert.equal(N.score, 0, 'never below zero');
});

test('the server judges by the time the phone pressed, within limits; junk refused', () => {
  const g = mk(2, 7), { eyes } = g.init();
  g.act(1, 'bite', { k: 0, t: 0 }); assert.equal(g.state().l[1][0], 0, 'nothing before the start');
  toPlay(g);
  const hit = when(eyes[0], 0, true, 0.3), miss = when(eyes[0], 0, false, hit);
  g.act(1, 'bite', { k: 0, t: hit }); if (hit > AHEAD_S) assert.equal(g.state().l[1][0], 0, 'a bite from the future is refused');
  until(g, Math.max(hit, miss) + 0.3);
  g.act(1, 'bite', { k: 0, t: hit }); assert.equal(g.state().l[1][0], 1); assert.equal(g.state().l[1][3], 1);
  g.act(2, 'bite', { k: 0, t: miss }); assert.equal(g.state().l[2][0], 0); assert.equal(g.state().l[2][6], 1, 'player 2 missed');
  for (const d of [null, 'x', 5, { k: 1 }, { k: 1, t: 'a' }, { k: 1, t: NaN }, { k: 1.5, t: 1 }, { k: 0, t: -1 }, { k: 1, t: 999 }]) g.act(1, 'bite', d);
  g.act(9, 'bite', { k: 0, t: 1 }); g.act(1, 'chomp', { k: 1, t: 1 });
  until(g, g.state().el + LAG_S + 0.5);
  const before = JSON.stringify(g.state().l);
  g.act(2, 'bite', { k: 0, t: hit }); assert.equal(JSON.stringify(g.state().l), before, 'older than the lag allowance');
});

/** Play a whole game: player 1 bites well, player 2 bites whenever the eyeball is under it (ignoring the depth),
 *  player 3 mashes every half second, player 4 idles. Returns the result and the lanes' rows. */
function contest(difficulty, seed) {
  const g = mk(4, seed, difficulty), { eyes, zone } = g.init();
  const L = { 1: newLane(), 2: newLane(), 3: newLane() };
  toPlay(g); let el = 0;
  while (!g.over) {
    g.step(0.05); el += 0.05; const t = Math.max(0, Math.min(PLAY_S, el) - 0.05);
    if (t >= PLAY_S) continue;
    for (const p of [1, 2, 3]) {
      const lane = L[p]; settle(lane, eyes, t); const e = eyes[lane.k];
      if (!e || t < lane.from || t < lane.stun) continue;
      const s = t - lane.from, x = Math.abs(eyeX(e, s)), d = eyeD(e, s);
      const go = p === 1 ? e.kind !== 'toad' && x <= zone[e.kind] * 0.7 && d >= SURFACE[e.kind] + 0.08
        : p === 2 ? x <= zone[e.kind] * 0.9
          : Math.round(el * 20) % 10 === 0;
      if (go) { const k = lane.k; bite(lane, eyes, t, zone); g.act(p, 'bite', { k, t }); }
    }
  }
  return { r: g.result(), l: g.state().l };
}

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a careful biter beats one who ignores the bob, who beats a masher; the idler scores nothing`, () => {
  const { r, l } = contest(d, 13);
  assert.deepEqual(placed(r), [1, 2, 3, 4]);
  assert.ok(r.scores[1] >= 12, `the careful biter gets plenty (${r.scores[1]})`);
  assert.ok(r.scores[1] > r.scores[2], `timing the bob (${r.scores[1]}) beats ignoring it (${r.scores[2]})`);
  assert.ok(r.scores[2] >= r.scores[3] || l[2][6] < l[3][6], 'the masher misses more');
  assert.ok(l[2][6] > 0, 'ignoring the depth costs "too deep" misses');
  assert.equal(r.scores[4], 0); assert.deepEqual(r.order[0], [1]); assert.equal(r.unit, 'eyeballs');
});

test('same seed = same eyeballs, same game, same result', () => {
  const a = contest('normal', 21), b = contest('normal', 21);
  assert.deepEqual(a, b);
  assert.deepEqual(mk(3, 9).init(), mk(3, 9).init());
});

test('the state stays small', () => {
  const g = mk(4, 3); toPlay(g); for (let i = 0; i < 100; i++) g.step(0.05);
  assert.ok(JSON.stringify(g.state()).length < 400, JSON.stringify(g.state()).length);
});

test('ends by itself within meta.seconds for 1-4 players at every difficulty', () => {
  for (let n = 1; n <= 4; n++) for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(n, 30 + n, d); let t = 0;
    while (!g.over && t < meta.seconds) { g.step(0.05); t += 0.05; }
    assert.ok(g.over); assert.ok(t <= meta.seconds);
    assert.deepEqual(placed(g.result()), Array.from({ length: n }, (_, i) => i + 1));
  }
  assert.equal(mk(1).init().solo, true);
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 30 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v >= 6), `bots ate plenty of eyeballs: ${JSON.stringify(res.scores)}`);
  }
});

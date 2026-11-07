import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, peekBot, PICTURES, ROUNDS, PEEK_S, STRIPS, FIRST_S, CPU, keyOf, picOf, stripsOff, pointsAt, MAX_PTS, FIRST_BONUS } from '../js/games/present-peek/sim.js';
import { TOYS } from '../js/games/present-peek/art.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'winter' });
function play(g, bots) {
  let t = 0, big = 0;
  while (!g.over && t < meta.seconds + 3) { for (const b of bots) b?.(); g.step(0.05); t += 0.05; big = Math.max(big, JSON.stringify(g.state()).length); }
  return { t, big };
}
const toPeek = (g, off = 1) => { while (!(g._phase === 'peek' && g.state().off >= off)) g.step(0.05); };
const all = n => Array.from({ length: n }, (_, i) => i + 1);

test('meta: a Winter Fair holiday game, 1-4 players, about 20 toys with pictures', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4);
  assert.equal(meta.card, 'card-present-peek'); assert.match(meta.blurb, /!$/); assert.ok(meta.how.length >= 2 && meta.how.length <= 4);
  assert.ok(PICTURES.length >= 20); assert.equal(new Set(PICTURES.map(p => p.id)).size, PICTURES.length);
  for (const p of PICTURES) { assert.ok(TOYS[p.id]?.length > 50, `${p.id} has a drawing`); assert.doesNotMatch(TOYS[p.id], /NaN|undefined/); }
  assert.doesNotMatch(JSON.stringify({ meta, PICTURES }), /muster|ember|veil/i);
});

test('the wrapping: strips come off one by one, the picture key round-trips and is never the plain picture', () => {
  assert.equal(stripsOff(0), 0); assert.equal(stripsOff(FIRST_S - 0.01), 0); assert.equal(stripsOff(FIRST_S), 1); assert.equal(stripsOff(PEEK_S), STRIPS);
  for (let t = 0; t < PEEK_S; t += 0.05) assert.ok(stripsOff(t + 0.05) >= stripsOff(t));
  assert.equal(pointsAt(0), MAX_PTS); assert.equal(pointsAt(PEEK_S), 1); assert.ok(pointsAt(2) > pointsAt(5));
  for (let salt = 0; salt < 20; salt++) for (let r = 0; r < ROUNDS; r++) for (let p = 0; p < PICTURES.length; p++) {
    const k = keyOf(p, r, salt); assert.equal(picOf(k, r, salt), p); assert.notEqual(k, p);
  }
});

test('no answer in the public state until the round is over; the state stays small', () => {
  const g = mk(2, 5); toPeek(g);
  const s = g.state(), R = g._rounds[0];
  assert.equal(s.a, undefined); assert.equal(s.pk, undefined);
  assert.notEqual(s.k, R.pic, 'the picture travels as a key');
  assert.ok(!JSON.stringify(s).includes(PICTURES[R.pic].id));
  g.act(1, 'pick', R.a);
  assert.equal(g.state().a, undefined, 'one answer in: still hidden');
  g.act(2, 'pick', (R.a + 1) % 4);
  const a = g.state(); assert.equal(a.phase, 'ans', 'everyone answered: the round ends'); assert.equal(a.a, R.a);
  assert.equal(a.gn[1] > 0, true); assert.equal(a.gn[2], 0);
});

test('scoring: earlier right answers score more, first right +2, wrong locks you out, no guessing before a strip', () => {
  const g = mk(3, 6); while (g._phase !== 'peek') g.step(0.05);
  const R = g._rounds[0];
  g.act(1, 'pick', R.a); assert.equal(g.priv(1).pick, null, 'no answer before the first strip is off');
  toPeek(g, 1);
  g.act(1, 'pick', R.a); const early = g.state().s[1];
  assert.ok(early >= 8 + FIRST_BONUS, `fast right answer ${early}`);
  g.act(1, 'pick', (R.a + 1) % 4); assert.equal(g.priv(1).pick, R.a, 'one answer a round');
  g.act(2, 'pick', (R.a + 1) % 4); assert.equal(g.state().s[2], 0, 'wrong: nothing');
  g.act(2, 'pick', R.a); assert.equal(g.state().s[2], 0, 'and locked out');
  toPeek(g, 6); g.act(3, 'pick', R.a);
  const s3 = g.state().s[3]; assert.ok(s3 > 0 && s3 < early - FIRST_BONUS, `a slow right answer ${s3} < ${early}`);
  for (const bad of [null, -1, 4, 1.5, 'x', {}]) g.act(1, 'pick', bad);
  g.act(9, 'pick', 0); g.act(1, 'tap', 0);
  assert.ok(g.state().phase === 'ans');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game ends inside the clock, the faster sharper bot wins`, () => {
  const g = mk(n, 20 + n), bots = all(n).map(p => peekBot(g, p, p === 1 ? { at: 1, right: 1, seed: 3 } : { at: 3 + (p % 3), right: 0.5, seed: 3 }));
  const { t, big } = play(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result(); assert.deepEqual(r.order.flat().sort((a, b) => a - b), all(n)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.deepEqual(r.order[0], [1]);
  assert.ok(big < 400, `state ${big} chars`);
  if (n === 1) { assert.equal(typeof r.cpu, 'number'); assert.equal(r.beat, true); }
});

test('nobody answers: every round runs out and the game still ends by itself', () => {
  for (let n = 1; n <= 4; n++) { const g = mk(n, 60 + n), { t } = play(g, []); assert.ok(g.over && t <= meta.seconds, `${n}: ${t}`); assert.equal(g.result().order.flat().length, n); }
});

test('solo: Pip beats an idle player, a good player beats Pip, on every difficulty', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let beat = 0, pipScores = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = mk(1, seed, d); play(g, [peekBot(g, 1, { at: 2, right: 1, seed })]); if (g.result().beat) beat++;
      const idle = mk(1, seed, d); play(idle, []); const r = idle.result(); assert.equal(r.scores[1], 0); assert.equal(r.beat, false); assert.ok(r.cpu > 0, `${d}: Pip scores`); pipScores += r.cpu;
    }
    assert.ok(beat >= 7, `${d}: good bot beat Pip ${beat} of 8`);
    assert.ok(pipScores / 8 > 10, `${d}: Pip is no pushover (${pipScores / 8})`);
  }
  const avg = d => { let s = 0; for (let seed = 1; seed <= 20; seed++) { const g = mk(1, seed, d); play(g, []); s += g.result().cpu; } return s / 20; };
  assert.ok(avg('hard') > avg('easy'), 'Pip is sharper on hard');
});

test('every round is a different toy; same seed, same game', () => {
  const g = mk(2, 4); assert.equal(new Set(g._rounds.map(R => R.pic)).size, ROUNDS);
  for (const R of g._rounds) { assert.equal(R.opts.length, 4); assert.equal(new Set(R.opts).size, 4); assert.equal(R.opts[R.a], R.pic); assert.equal(R.so.length, STRIPS); }
  const once = seed => { const h = mk(3, seed); play(h, [peekBot(h, 1, { seed: 2 }), peekBot(h, 2, { at: 4, right: 0.6, seed: 2 }), null]); return JSON.stringify(h.result()); };
  assert.equal(once(9), once(9));
  assert.ok(g.state().s[CPU] === undefined, 'no Pip with two players');
});

test('"Rival when alone" off: no Pip, the lone player still plays all six presents and is placed', () => {
  const g = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: false });
  assert.equal(meta.rival, true); assert.equal(g.init().cpu, null);
  const { t } = play(g, [peekBot(g, 1, { at: 1, right: 1, seed: 1 })]);
  assert.ok(g.over && t <= meta.seconds); assert.equal(g.state().s[CPU], undefined);
  const r = g.result(); assert.deepEqual(r.order, [[1]]); assert.ok(r.scores[1] > 0); assert.equal(r.cpu, undefined);
  const on = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: true }); play(on, []);
  const off = mk(1, 3); play(off, []); assert.deepEqual(on.result(), off.result(), 'rivals on = as before');
});

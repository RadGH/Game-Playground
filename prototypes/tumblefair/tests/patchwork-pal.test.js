import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, planMonster, pointsFor, moved, LEVEL, PARTS, BW, BH, HEAD, ROUNDS, PERFECT, MAX_PART } from '../js/games/patchwork-pal/sim.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const mk = (n, seed = 6, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty, season: 'halloween' });
const until = (g, f) => { let k = 0; while (!f(g.state()) && k++ < 10000 && !g.over) g.step(0.05); };
const placed = r => r.order.flat().sort((a, b) => a - b);

test('meta: a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
});

test('points: 5 + a perfect-stitch bonus on the spot, nothing from NEAR away, none for no pin', () => {
  assert.equal(pointsFor(0, 22), MAX_PART + 1); assert.equal(pointsFor(PERFECT, 22), MAX_PART); assert.ok(pointsFor(PERFECT + 0.1, 22) < pointsFor(PERFECT, 22), "the bonus stops at PERFECT");
  assert.equal(pointsFor(11, 22), 3); assert.equal(pointsFor(22, 22), 0); assert.equal(pointsFor(60, 22), 0); assert.equal(pointsFor(null, 22), 0);
  assert.ok(LEVEL.easy.near > LEVEL.normal.near && LEVEL.normal.near > LEVEL.hard.near, 'easier = more forgiving');
});

test('monsters: the right number of parts, all on the board and apart from each other; the hung face moves the spots with it', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed < 150; seed++) {
    const rng = makeRng(seed);
    for (let i = 0; i < ROUNDS; i++) {
      const m = planMonster(rng, i, d);
      assert.equal(m.parts.length, LEVEL[d].parts, `${d} seed ${seed}`);
      assert.equal(new Set(m.parts.map(p => p.k)).size, m.parts.length, 'no part twice');
      assert.deepEqual([...m.order].sort(), m.parts.map((_, j) => j));
      for (const p of m.parts) { assert.ok(PARTS[p.k]); const [x, y] = moved([p.x, p.y], m.hang); assert.ok(x > 2 && x < BW - 2 && y > 2 && y < BH - 2, `${p.k} on the board`); }
      for (const a of m.parts) for (const b of m.parts) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 12);
      assert.equal(!!m.hang, d === 'hard' && i > 0, 'only Tricky hangs the face somewhere new, from the second monster');
    }
  }
  assert.deepEqual(moved([HEAD[0] + 10, HEAD[1]], { dx: 5, dy: -2, s: 1.5 }), [HEAD[0] + 20, HEAD[1] - 2]);
});

test('phases: spots shown, then hidden while placing, one tap per part sticks, back in the gallery', () => {
  const g = mk(2);
  until(g, s => s.phase === 'show'); const shown = g.state().parts; assert.equal(shown.length, 3);
  until(g, s => s.phase === 'place'); let s = g.state();
  assert.equal(s.parts, undefined); assert.ok(!JSON.stringify(s).includes('"x"'), 'no spots while placing');
  const j = g.plan[0].order[0], tgt = [g.plan[0].parts[j].x, g.plan[0].parts[j].y];
  for (const bad of [null, 'x', { n: 1, p: [1, 1] }, { n: 0, p: [-1, 5] }, { n: 0, p: [5, 999] }, { n: 0, p: [NaN, 1] }, { n: 0, p: [1] }]) g.act(1, 'pin', bad);
  assert.deepEqual(g.state().placed, []);
  g.act(1, 'pin', { n: 0, p: tgt }); g.act(1, 'pin', { n: 0, p: [1, 1] });
  assert.deepEqual(g.priv(1).pins.map(q => q.p), [tgt], 'the first tap sticks');
  g.act(2, 'pin', { n: 0, p: [10, 10] });
  for (let i = 0; i < 10; i++) g.step(0.05);
  assert.equal(g.state().n, 1, 'both in: the next part comes early');
  until(g, s => s.phase === 'gallery'); s = g.state();
  assert.equal(s.gallery.gain[1] >= MAX_PART + 1, true); assert.ok(s.gallery.gain[1] > s.gallery.gain[2]);
  assert.equal(s.parts.length, 3); assert.deepEqual(s.gallery.best, [1]);
  assert.ok(JSON.stringify(s).length < 900, 'small state');
});

/** Bots: 'good' remembers the shown spots and pins each one 1-3 units off; 'meh' pins 8-12 off; 'lost' pins the middle. */
function play(g, skill) {
  let mem = null;
  while (!g.over) {
    const s = g.state();
    if (s.phase === 'show') mem = s.parts;
    if (s.phase === 'place') {
      for (const [p, how] of Object.entries(skill)) {
        const q = mem.find(x => x.k === s.cur), t = moved([q.x, q.y], s.hang), off = how === 'good' ? 1 + (s.n % 3) : 8 + (s.n % 5);
        g.act(+p, 'pin', { n: s.n, p: how === 'lost' ? [80, 60] : [Math.min(BW, t[0] + off), Math.max(0, t[1] - off * 0.5)] });
      }
    }
    g.step(0.05);
  }
  return g.result();
}
for (const d of ['easy', 'normal', 'hard']) test(`${d}: a good memory beats a so-so one beats a lost one; the idler scores nothing`, () => {
  const r = play(mk(4, 15, d), { 1: 'good', 2: 'meh', 3: 'lost' });
  assert.deepEqual(placed(r), [1, 2, 3, 4]);
  assert.ok(r.scores[1] > r.scores[2] && r.scores[2] > r.scores[3], JSON.stringify(r.scores));
  assert.equal(r.scores[4], 0); assert.deepEqual(r.order[0], [1]); assert.equal(r.unit, 'points');
});

test('ends by itself within meta.seconds for 1-4 players at every difficulty; same seed = same game', () => {
  for (let n = 1; n <= 4; n++) for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(n, 20 + n, d); let t = 0;
    while (!g.over && t < meta.seconds + 1) { g.step(0.05); t += 0.05; }
    assert.ok(g.over); assert.ok(t <= meta.seconds, `${n} ${d}: ${t}`);
    assert.deepEqual(placed(g.result()), Array.from({ length: n }, (_, i) => i + 1));
  }
  assert.deepEqual(mk(3, 8, 'hard').init(), mk(3, 8, 'hard').init());
  assert.deepEqual(play(mk(2, 9), { 1: 'good', 2: 'meh' }), play(mk(2, 9), { 1: 'good', 2: 'meh' }));
  assert.equal(mk(1).init().solo, true);
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 2, 4]) {
    const W = world({ seed: 50 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v >= 10), `the bots remembered: ${JSON.stringify(res.scores)}`);
  }
});

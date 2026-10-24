import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeSpec, buildPath, advance, newTracer, nearest, traceStep, ROUNDS, LEVELS, BW, BH, DT, AHEAD_T, LAG_T } from '../js/games/path-trace/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A tracer bot, played the way a phone plays: each tick it sends that tick's finger movement (`batch` ticks at once). */
function tracer(g, pid, { speed = 50, wobble = 0, seed = 1, batch = 2 } = {}) {
  const rnd = makeRng(seed); let mine = null, round = -1, k = 0, out = [];
  return () => {
    if (g._phase !== 'go') return;
    if (g._round !== round) { round = g._round; mine = newTracer(g._paths[round]); k = 0; out = []; }
    while (k <= g._tick) { const d = traceStep(g._paths[round], mine, { speed, wobble, rnd }); advance(mine, d[0], d[1], g._paths[round], g._level); out.push(d); k++; }
    if (out.length >= batch) { g.act(pid, 'tr', { k: k - out.length, d: out }); out = []; }
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(DT); g.state(); g.events.length = 0; t += DT; } return t; };

test('paths: inside the board, start at the bottom and end at the top, narrower and wigglier each round, the same from the same seed', () => {
  for (let s = 1; s < 30; s++) for (const d of ['easy', 'normal', 'hard']) {
    const specs = ROUNDS.map((_, i) => makeSpec(makeRng(s * 3 + i), i)), P = specs.map(sp => buildPath(sp, LEVELS[d]));
    assert.deepEqual(buildPath(specs[0], LEVELS[d]), P[0]);
    for (const p of P) {
      for (const [x, y] of p.pts) assert.ok(x >= 0 && x <= BW && y >= 0 && y <= BH);
      assert.ok(p.pts[0][1] > BH - 12 && p.pts[p.n - 1][1] < 16, 'bottom to top');
      assert.ok(p.w.every(w => w >= 2.4));
    }
    const avg = p => p.w.reduce((a, b) => a + b, 0) / p.n;
    assert.ok(avg(P[0]) > avg(P[1]) && avg(P[1]) > avg(P[2]), 'narrower each round');
    assert.ok(P[2].n > P[0].n, 'longer each round');
  }
  assert.ok(LEVELS.hard.width < LEVELS.easy.width);
});

test('a dot: moves with the finger, no faster than vmax; off the path = BZZT, sent back and frozen; cannot cut across a bend', () => {
  const P = buildPath(makeSpec(makeRng(4), 0)), L = LEVELS.normal, t = newTracer(P);
  advance(t, 0, -100, P, L); assert.ok(Math.abs(Math.hypot(t.x - P.pts[0][0], t.y - P.pts[0][1]) - L.vmax * DT) < 1e-6 || t.buzz === 1, 'capped');
  const t2 = newTracer(P); for (let i = 0; i < 20; i++) advance(t2, ...traceStep(P, t2, { speed: 40 }), P, L);
  assert.equal(t2.buzz, 0); assert.ok(t2.prog > 10);
  const before = t2.prog, ev = advance(t2, 30, 0, P, L) || advance(t2, 2.6, 0, P, L);
  let e = ev; for (let i = 0; i < 8 && !e; i++) e = advance(t2, 2.6, 0, P, L);
  assert.equal(e?.e, 'buzz'); assert.ok(t2.prog < before, 'sent back'); assert.ok(t2.frz > 0, 'frozen');
  const x0 = t2.x; advance(t2, 1, 0, P, L); assert.equal(t2.x, x0, 'frozen: no moving');
  // a dot can only find the path near where it is: jumping to a far arm of the path is off the path
  const far = nearest(P, P.pts[P.n - 5][0], P.pts[P.n - 5][1], 0, 5); assert.ok(far.d > 10);
});

test('the server plays the phone\'s ticks in order, ignores repeats and junk, refuses ticks from the future, carries a quiet phone', () => {
  const g = mk(2, 5); while (g._phase !== 'go') g.step(DT);
  const tr = g._T.get(1);
  g.act(1, 'tr', { k: 0, d: [[0, -2], [0, -2]] }); assert.equal(tr.k, 2);
  g.act(1, 'tr', { k: 0, d: [[0, -2], [0, -2]] }); assert.equal(tr.k, 2, 'a repeat is ignored');
  g.act(1, 'tr', { k: 2, d: [[0, -2]].concat(Array(10).fill([0, 0])) }); assert.equal(tr.k, 2, 'too many ticks: ignored');
  g.act(1, 'tr', { k: 2 + AHEAD_T + 5, d: [[0, -1]] }); assert.equal(tr.k, 2, 'from the future: ignored');
  for (const bad of [null, 5, {}, { k: 'x', d: [] }, { k: 2, d: [['a', 1]] }]) g.act(1, 'tr', bad);
  g.act(7, 'tr', { k: 0, d: [[1, 1]] });
  assert.equal(tr.k, 2);
  for (let i = 0; i < LAG_T + 6; i++) g.step(DT);
  assert.ok(g._T.get(2).k >= 6, 'the quiet phone was carried (standing still)');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): three paths with tracer bots end by themselves, the steady one wins, every pid once, small state`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => tracer(g, i + 1, i === 0 ? { speed: 50, wobble: 0.2, seed: 1 } : { speed: 54, wobble: 2.2 + i * 0.4, seed: i + 2 }));
  let max = 0; let t = 0;
  while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(DT); max = Math.max(max, JSON.stringify(g.state()).length); g.events.length = 0; t += DT; }
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(g._rows[1].every(x => x.fin), 'the steady bot finished every path');
  if (n > 1) assert.ok(r.order[0].includes(1), JSON.stringify(r.scores));
  if (n === 1) assert.ok(r.medal >= 2, `solo ${r.scores[1]}`);
  assert.ok(max < 500, `state up to ${max} bytes`);
});

test('steady beats shaky at every difficulty; nobody moving = nobody scores', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let a = 0, b = 0;
    for (const seed of [1, 2, 3, 4]) { const g = mk(2, seed, d); run(g, [tracer(g, 1, { speed: 48, wobble: 0.3, seed }), tracer(g, 2, { speed: 54, wobble: 2.6, seed: seed + 9 })]); a += g.result().scores[1]; b += g.result().scores[2]; }
    assert.ok(a > b, `${d}: steady ${a} vs shaky ${b}`);
  }
  const idle = mk(3, 2); run(idle, []); const r = idle.result();
  assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(v => v === 0));
});

test('same seed, same match; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => tracer(g, p, { wobble: p * 0.8, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

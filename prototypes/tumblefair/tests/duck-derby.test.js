import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, quality, stroke, move, newDuck, makeCourse, currentAt, LEN, HALF, COUNT_S, PLAY_S, END_S, SPLASH, CPU } from '../js/games/duck-derby/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A paddler: strokes every `gap` s (with a little `jitter`), alternating; `steer` = it puts in the extra stroke when
 *  the current carries it past 0.25 m; `splash` = it splashes the duck ahead when one is close. */
export function duckBot(g, pid, { gap = 0.34, jitter = 0.02, steer = true, splash = false, seed = 1 } = {}) {
  const r = makeRng(seed); let next = 0, side = 'L';
  return () => {
    if (g._phase !== 'play') return;
    const el = g._el, d = g._ducks.get(pid); if (el < next) return;
    if (splash && d.cool <= 0 && [...g._ducks].some(([q, o]) => q !== pid && o.y > d.y && o.y - d.y < 3)) {
      g.act(pid, 'p', { s: 'L', t: el }); g.act(pid, 'p', { s: 'R', t: el + 0.05 }); next = el + gap; side = 'L'; return;
    }
    let s = side;
    if (steer && Math.abs(d.x) > 0.25) s = d.x > 0 ? 'L' : 'R'; else side = side === 'L' ? 'R' : 'L';
    g.act(pid, 'p', { s, t: el });
    next = el + gap + r.range(-jitter, jitter);
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; } return t; };

test('stroke quality: a steady beat is best, mashing is weak, the same side twice is half', () => {
  assert.equal(quality(0.33, false), 1); assert.ok(quality(0.08, false) <= 0.1); assert.ok(quality(0.2, false) < 1 && quality(0.2, false) > 0.1);
  assert.ok(quality(0.33, true) <= 0.5); assert.ok(quality(2, false) >= 0.55);
  const steady = newDuck(), mash = newDuck(), course = { rapids: [], rocks: [] };
  for (let t = 0, k = 0; t < 10; t += 0.05) {
    if (Math.abs(t / 0.35 - Math.round(t / 0.35)) < 0.07) stroke(steady, k++ % 2 ? 'R' : 'L', t);
    if (Math.round(t / 0.05) % 2 === 0) stroke(mash, Math.round(t / 0.1) % 2 ? 'R' : 'L', t);      // ten taps a second
    move(steady, course, 0.05); move(mash, course, 0.05);
  }
  assert.ok(steady.y > mash.y * 1.6, `steady ${steady.y.toFixed(1)} m vs mashing ${mash.y.toFixed(1)} m`);
  assert.ok(steady.y > 20, `steady went ${steady.y}`);
});

test('the course: rapids push one way, rocks wait on that side, a bonk stops you; the reeds hold you in your lane', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const c = makeCourse(makeRng(5), d); assert.ok(c.rapids.length >= 4);
    for (const r of c.rapids) assert.ok(r.y1 > r.y0 && r.y1 < LEN && Math.abs(r.c) > 0.2);
    for (const k of c.rocks) assert.ok(Math.abs(k.x) < HALF && k.y < LEN);
    assert.equal(currentAt(c, c.rapids[0].y0 + 0.1), c.rapids[0].c); assert.equal(currentAt(c, 1), 0);
  }
  const d = newDuck(); d.y = 5; d.x = 0.3; d.v = 3;
  assert.equal(move(d, { rapids: [], rocks: [{ x: 0.3, y: 5.1 }] }, 0.05), 'bonk'); assert.ok(d.stun > 0 && d.v < 0.5);
  const e = newDuck(); e.vx = 20; move(e, { rapids: [], rocks: [] }, 0.5); assert.ok(Math.abs(e.x) < HALF);
});

test('both buttons together splash the duck just ahead: it paddles at half power for a moment; there is a cooldown', () => {
  const g = mk(2, 4); while (g._phase !== 'play') g.step(0.05);
  const a = g._ducks.get(1), b = g._ducks.get(2); b.y = 3;
  const ev = []; g.act(1, 'p', { s: 'L', t: g._el }); g.act(1, 'p', { s: 'R', t: g._el + 0.05 }); ev.push(...g.events.splice(0));
  assert.ok(ev.some(e => e.e === 'splash' && e.pid === 1 && e.to === 2)); assert.ok(b.soak > 0 && a.cool > 0);
  g.step(0.05); g.act(1, 'p', { s: 'L', t: g._el }); g.act(1, 'p', { s: 'R', t: g._el + 0.05 }); assert.ok(!g.events.some(e => e.e === 'splash' && e.at), 'still cooling down');
  assert.equal(b.soaked, 1);
  for (const bad of [null, {}, { s: 'X' }, { s: 'L', t: 'x' }]) g.act(2, 'p', bad);
  g.act(9, 'p', { s: 'L' });
  void SPLASH;
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole race with bots ends by itself, the steady paddler wins, every pid once, small state`, () => {
  const g = mk(n, 30 + n), bots = Array.from({ length: n }, (_, i) => duckBot(g, i + 1, i === 0 ? { gap: 0.33, seed: 1 } : { gap: 0.1 + i * 0.03, jitter: 0.04, steer: i < 2, splash: i === 1, seed: i + 1 }));
  let max = 0, t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; max = Math.max(max, JSON.stringify(g.state()).length); }
  assert.ok(g.over && t <= COUNT_S + PLAY_S + END_S + 0.2 && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'm');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.equal(r.order[0][0], 1, `the steady duck wins: ${JSON.stringify(r.scores)} ${JSON.stringify(r.times)}`);
  assert.ok(r.times[1] != null && r.times[1] < PLAY_S, `the steady duck finished (${r.times[1]})`);
  if (n === 1) assert.equal(typeof r.beat, 'boolean');
  assert.ok(max < 360, `state up to ${max} bytes`);
});

test('every difficulty: a good paddler beats a masher; Puddles beats a lazy paddler and loses to a sharp one on easy', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 8, d); run(g, [duckBot(g, 1, { seed: 2 }), duckBot(g, 2, { gap: 0.09, steer: false, seed: 3 })]);
    const r = g.result(); assert.deepEqual(r.order[0], [1], `${d}: ${JSON.stringify(r.scores)}`);
  }
  const easy = mk(1, 6, 'easy'); run(easy, [duckBot(easy, 1, { gap: 0.3 })]); assert.equal(easy.result().beat, true, 'beat Puddles on easy');
  const lazy = mk(1, 6, 'hard'); run(lazy, [duckBot(lazy, 1, { gap: 0.8 })]); const lr = lazy.result(); assert.equal(lr.beat, false); assert.ok(lr.cpu != null, 'Puddles finished');
  assert.ok(!mk(1)._ducks.has(undefined) && mk(1)._ducks.has(CPU) && !mk(2)._ducks.has(CPU));
});

test('same seed, same race; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => duckBot(g, p, { gap: 0.25 + p * 0.04, splash: p === 2, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

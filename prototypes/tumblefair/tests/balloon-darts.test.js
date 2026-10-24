import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeBalloons, balloonAt, hitAt, scorePop, COLOURS, BW, BH, COUNT_S, PLAY_S, END_S, FLY_S, COOL_S, LEVELS } from '../js/games/balloon-darts/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A dart bot: every `gap` seconds throws at a balloon. Good bots lead the balloon (aim where it will be when the dart
 *  lands) and leave BOOM alone; sloppy ones aim where it is now, with a wobble, at anything. */
export function dartBot(g, pid, { lead = true, wobble = 0, avoid = true, gap = 0.6, seed = 1 } = {}) {
  const r = makeRng(seed); let next = 0;
  return () => {
    const el = g._el; if (g.state().phase !== 'play' || el < next) return;
    const at = el + (lead ? FLY_S : 0), list = g._balloons.filter(b => !g._popped.has(b.id) && (!avoid || b.c !== 'boom') && balloonAt(b, at) && balloonAt(b, el + FLY_S) && balloonAt(b, at)[1] < BH - 4);
    if (!list.length) return;
    const b = list[Math.floor(r() * list.length)], [x, y] = balloonAt(b, at);
    g.act(pid, 'throw', { x: Math.max(0, Math.min(BW, x + r.range(-wobble, wobble))), y: Math.max(0, Math.min(BH, y + r.range(-wobble, wobble))), t: el });
    next = el + gap;
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; } return t; };

test('balloons: fixed paths from the seed, on the board while they rise, a dart hits the nearest one inside its radius', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const a = makeBalloons(makeRng(4), d), b = makeBalloons(makeRng(4), d);
    assert.deepEqual(a, b); assert.ok(a.length > 60, `${d}: ${a.length} balloons`);
    assert.ok(a.some(x => x.c === 'boom') && a.some(x => x.c === 'gold'));
    for (const x of a) { const p = balloonAt(x, x.t0 + 1); if (p) { assert.ok(p[0] >= 0 && p[0] <= BW && p[1] <= BH + COLOURS[x.c].r); } assert.equal(balloonAt(x, x.t0 - 0.1), null); }
  }
  const list = makeBalloons(makeRng(9)), b = list[5], t = b.t0 + 2, [x, y] = balloonAt(b, t);
  assert.equal(hitAt(list, new Set(), x, y, t)?.id, b.id);
  assert.equal(hitAt(list, new Set([b.id]), x, y, t)?.id === b.id, false, 'a popped balloon is gone');
  assert.equal(hitAt(list, new Set(), x + 30, -50, t), null);
});

test('chains multiply, a boom costs 5 (never below 0) and breaks the chain', () => {
  const pl = { score: 0, chain: [null, 0], pops: 0, booms: 0 };
  assert.equal(scorePop(pl, 'blue'), 2); assert.equal(scorePop(pl, 'blue'), 4); assert.equal(scorePop(pl, 'blue'), 6); assert.equal(scorePop(pl, 'blue'), 8); assert.equal(scorePop(pl, 'blue'), 8, 'x4 at most');
  assert.equal(scorePop(pl, 'red'), 1, 'a new colour starts again');
  assert.equal(pl.score, 29); assert.equal(scorePop(pl, 'boom'), -5); assert.equal(pl.chain[1], 0); assert.equal(pl.score, 24);
  const poor = { score: 3, chain: ['red', 2], pops: 0, booms: 0 }; assert.equal(scorePop(poor, 'boom'), -3); assert.equal(poor.score, 0);
});

test('a thrown dart lands FLY_S later, first dart on a balloon gets it, one dart at a time, bad throws ignored', () => {
  const g = mk(2, 5); for (let i = 0; i < COUNT_S / 0.05 + 30; i++) g.step(0.05);
  const el = g._el, b = g._balloons.find(x => balloonAt(x, el + FLY_S) && balloonAt(x, el + FLY_S)[1] < BH - 10 && x.c !== 'boom');
  const [x, y] = balloonAt(b, el + FLY_S);
  g.act(2, 'throw', { x, y, t: el }); g.act(1, 'throw', { x, y, t: el - 0.1 });
  g.act(1, 'throw', { x, y, t: el }); assert.equal(g._P[1].last, el - 0.1, 'still cooling down');
  for (const bad of [null, {}, { x: 'a', y: 1 }, { x: -5, y: 3 }, { x: 5, y: 999 }]) g.act(2, 'throw', bad);
  g.act(7, 'throw', { x, y });
  const seen = []; for (let i = 0; i < 8; i++) { g.step(0.05); seen.push(...g.events.splice(0)); }
  const pop = seen.find(e => e.e === 'pop');
  assert.ok(pop && pop.pid === 1 && pop.id === b.id, 'the earlier throw lands first');
  assert.ok(seen.some(e => e.e === 'miss' && e.pid === 2), 'the second dart finds nothing there');
  assert.ok(g.state().p.some(([id, pid]) => id === b.id && pid === 1));
  void COOL_S;
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself, the sharp thrower wins, every pid once, small state`, () => {
  const g = mk(n, 20 + n), bots = Array.from({ length: n }, (_, i) => dartBot(g, i + 1, i === 0 ? { gap: 0.5, seed: 1 } : { lead: false, wobble: 3 + i * 3, avoid: false, gap: 0.6 + i * 0.1, seed: i + 1 }));
  const t = run(g, bots);
  assert.ok(g.over && t <= COUNT_S + PLAY_S + END_S + 0.2 && t <= meta.seconds);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 40, `best bot scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n], JSON.stringify(r.scores));
  if (n === 1) assert.ok(r.medal >= 1);
  let max = 0; const g2 = mk(n, 20 + n), b2 = Array.from({ length: n }, (_, i) => dartBot(g2, i + 1, { gap: 0.5, seed: i + 7 }));
  while (!g2.over) { for (const b of b2) b(); g2.step(0.05); g2.events.length = 0; max = Math.max(max, JSON.stringify(g2.state()).length); }
  assert.ok(max < 600, `state up to ${max} bytes`);
});

test('a good bot beats a sloppy one at every difficulty; harder boards are faster', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 13, d); run(g, [dartBot(g, 1, { seed: 2 }), dartBot(g, 2, { lead: false, wobble: 7, avoid: false, seed: 3 })]);
    const r = g.result(); assert.ok(r.scores[1] > r.scores[2], `${d}: ${JSON.stringify(r.scores)}`);
  }
  assert.ok(LEVELS.hard.rise > LEVELS.normal.rise && LEVELS.normal.rise > LEVELS.easy.rise);
  const idle = mk(3, 2); run(idle, []); assert.equal(idle.result().order.length, 1, 'nobody threw: everyone ties');
});

test('same seed, same match; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => dartBot(g, p, { wobble: p, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

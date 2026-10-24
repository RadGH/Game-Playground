import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeCards, judge, POSES, BUTTONS, ROUNDS, LEVELS, COUNT_S, LAG_S } from '../js/games/photo-booth/sim.js';
// js/client/avatars.js ANIMS (CHIBI2_ANIMS + CHIBI2_EMOTE_ANIMS + throw/punch/kick); those modules need three.js, so the list is copied
const ANIMS = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead', 'cheer', 'bowGreet', 'point', 'shrug', 'nod', 'headShake', 'laugh', 'clap', 'salute',
  'kneel', 'sitGround', 'pray', 'dance', 'lookAround', 'crossArms', 'stretch', 'drink', 'sleep', 'throw', 'punch', 'kick'];

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A poser: `react` s after the card shows it presses the card's buttons one by one (`gap` apart); `wrong` = chance it
 *  presses one wrong button too; `asleep` = chance it does nothing this photo. */
export function poseBot(g, pid, { react = 0.3, gap = 0.12, wrong = 0, asleep = 0, seed = 1 } = {}) {
  const r = makeRng(seed); let plan = null, seen = -1;
  return () => {
    if (g._phase !== 'pose') return;
    const el = g._el, round = g._round;
    if (seen !== round) {
      seen = round; const card = g._cards[round], bits = BUTTONS.map(b => b.bit).filter(b => card & b);
      if (r.chance(wrong)) bits.push(BUTTONS.map(b => b.bit).find(b => !(card & b)));
      plan = r.chance(asleep) ? [] : bits.map((b, i) => ({ at: el + react + i * gap, b })); plan.m = 0;
    }
    while (plan.length && plan[0].at <= el) { plan.m ^= plan.shift().b; g.act(pid, 'set', { m: plan.m, t: el }); }
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; } return t; };

test('every pose has a name and a clip the characters actually have; cards start easy and never repeat back to back', () => {
  for (let m = 0; m < 16; m++) { assert.ok(POSES[m]?.name, `mask ${m}`); assert.ok(ANIMS.includes(POSES[m].clip), `${POSES[m].clip} is a Chibi clip`); }
  for (const d of ['easy', 'normal', 'hard']) for (let s = 1; s < 30; s++) {
    const c = makeCards(makeRng(s), d); assert.equal(c.length, ROUNDS);
    assert.ok([1, 2, 4, 8].includes(c[0]) && [1, 2, 4, 8].includes(c[1]), 'two single-button cards to start');
    for (let i = 1; i < c.length; i++) assert.notEqual(c[i], c[i - 1]);
    if (d === 'easy') assert.ok(c.every(x => [1, 2, 4, 8, 5, 9, 6, 10, 12, 3].includes(x)), 'easy has no three-button cards');
  }
  assert.deepEqual(judge(5, 5, 1.2, 1, 1.6), { ok: true, pts: 3 }); assert.deepEqual(judge(5, 5, 2.2, 1, 1.6), { ok: true, pts: 2 });
  assert.deepEqual(judge(5, 1, 1.2, 1, 1.6), { ok: false, pts: 0 }); assert.deepEqual(judge(5, 7, 1.2, 1, 1.6), { ok: false, pts: 0 }, 'an extra button is a wrong pose');
});

test('one photo by hand: the mask at the flash counts, a change after the flash does not, a late phone is still heard', () => {
  const g = mk(3, 4); while (g._phase !== 'pose') g.step(0.05);
  const card = g._cards[0], from = g._el, flash = from + LEVELS.normal.window;
  g.act(1, 'set', { m: card, t: from + 0.1 });                                  // quick: 3
  g.act(2, 'set', { m: 15, t: from + 0.1 });
  while (g._el < from + 1.2) g.step(0.05);
  g.act(2, 'set', { m: card, t: g._el });                                         // fixed it late: 2
  while (g._el < flash + 0.02) g.step(0.05);
  g.act(3, 'set', { m: card, t: flash - 0.1 });                                 // arrived after the flash, stamped before: counts
  g.act(1, 'set', { m: 0, t: flash + 0.05 });                                   // too late to spoil it
  for (const bad of [null, { m: 99 }, { m: 'x' }, { m: 1.5 }]) g.act(2, 'set', bad);
  g.act(9, 'set', { m: 1 });
  let ev = []; for (let i = 0; i < LAG_S / 0.05 + 2; i++) { g.step(0.05); ev.push(...g.events.splice(0)); }
  const ph = ev.find(e => e.e === 'photo');
  assert.ok(ph, 'the photo was judged'); assert.deepEqual(ph.pts, { 1: 3, 2: 2, 3: 2 });
  assert.equal(ph.m[1], card); assert.deepEqual(g.state().sc, { 1: 3, 2: 2, 3: 2 });
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself, the sharp poser wins, every pid once, small state`, () => {
  const g = mk(n, 10 + n), bots = Array.from({ length: n }, (_, i) => poseBot(g, i + 1, i === 0 ? { react: 0.2, seed: 1 } : { react: 0.5 + i * 0.25, wrong: 0.2 * i, asleep: 0.1 * i, seed: i + 1 }));
  let max = 0, t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; if (g._phase !== 'strip') max = Math.max(max, JSON.stringify(g.state()).length); }
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 27, `best bot scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n], JSON.stringify(r.scores));
  if (n === 1) assert.equal(r.medal, 3);
  assert.ok(max < 300, `state up to ${max} bytes`);
});

test('every difficulty: ends inside the room clock, a good poser beats a slow sloppy one; nobody posing = everyone ties at 0', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 5, d), t = run(g, [poseBot(g, 1, { react: 0.25 }), poseBot(g, 2, { react: LEVELS[d].window * 0.6, wrong: 0.3, seed: 4 })]);
    assert.ok(t <= meta.seconds, `${d}: ${t}`);
    const r = g.result(); assert.ok(r.scores[1] > r.scores[2], `${d}: ${JSON.stringify(r.scores)}`);
  }
  const idle = mk(3, 2); run(idle, []); const r = idle.result(); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(v => v === 0));
});

test('same seed, same match; the meta reads right; the strip holds every photo', () => {
  const once = () => { const g = mk(3, 9, 'hard'), bots = [1, 2, 3].map(p => poseBot(g, p, { react: 0.2 * p, wrong: 0.1, seed: p })); let strip = null; while (!g.over) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; strip ??= g.state().strip; } return [JSON.stringify(g.result()), strip]; };
  const [a, s] = once(), [b] = once(); assert.equal(a, b);
  assert.equal(s.length, ROUNDS); assert.ok(s.every(([card, m, pts]) => POSES[card] && Object.keys(m).length === 3 && Object.keys(pts).length === 3));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/); void COUNT_S;
});

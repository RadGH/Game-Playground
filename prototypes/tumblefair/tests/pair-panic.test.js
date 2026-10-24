import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { world, withBots } from './helpers.js';
import { meta, create, deal, pairBot, LEVELS, PICS, PAIR, LAST, streakBonus } from '../js/games/pair-panic/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const run = g => { let t = 0; const ev = []; const bots = g._bots; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };
const SHARP = { gap: 0.6, keep: 0.5 }, SLOPPY = { gap: 0.6, keep: 0.1, forget: 0.6 };
const toPlay = g => { while (g._phase !== 'play') g.step(0.05); };

test('meta: one clear verb, a 2-4 line how, a blurb that ends with !', () => {
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.equal(meta.kind, 'ui'); assert.ok(meta.seconds >= 45 && meta.seconds <= 75);
});

test('a table: every picture exactly twice, all from the picture list', () => {
  for (let s = 1; s < 40; s++) for (const L of Object.values(LEVELS)) {
    const t = deal(makeRng(s), L.cols * L.rows), c = new Map();
    for (const p of t) { assert.ok(p >= 0 && p < PICS); c.set(p, (c.get(p) || 0) + 1); }
    assert.equal(c.size, t.length / 2); assert.ok([...c.values()].every(v => v === 2));
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself inside the clock, the sharp memory wins`, () => {
  const g = mk(n, 20 + n); g._bots = Array.from({ length: n }, (_, i) => pairBot(g, i + 1, { ...(i === 0 ? SHARP : SLOPPY), seed: 5 }));
  const { t, ev } = run(g);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(ev.filter(e => e.e === 'deal').length >= 2, 'cleared at least one table');
  if (n > 1) assert.equal(r.order[0][0], 1);
  if (n === 1) assert.equal(typeof r.medal, 'number');
  assert.ok(ev.filter(e => e.e === 'drop').length < 12, 'the end of a table never jams');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a sharp memory beats a sloppy one on the same table (same speed)`, () => {
  let wins = 0;
  for (const seed of [3, 4, 5, 6, 7]) {
    const g = mk(2, seed, d); g._bots = [pairBot(g, 1, { ...SHARP, seed }), pairBot(g, 2, { ...SLOPPY, seed })];
    run(g); const s = g.result().scores; if (s[1] > s[2]) wins++;
  }
  assert.ok(wins >= 4, `sharp won ${wins} of 5`);
});

test('the rules: a pair is yours (+2, streaks), a miss stays up then flips back, a lone card flips back', () => {
  const g = mk(2, 11); toPlay(g);
  const pic = g._pic, pairOf = i => pic.findIndex((p, j) => j !== i && p === pic[i]);
  const a = 0, b = pairOf(0);
  g.act(1, 'flip', a); assert.equal(g._st[a], 1); assert.ok(g.state().up.some(u => u[0] === a && u[2] === 1), 'everyone sees the flip');
  g.act(1, 'flip', b); assert.equal(g._st[a], 2); assert.equal(g._st[b], 2); assert.equal(g._stats[1].pts, PAIR);
  g.act(2, 'flip', a); assert.equal(g._stats[2].up.length, 0, 'a taken card cannot be flipped');
  // a second pair in a row: +1 streak
  const c = g._st.findIndex(v => v === 0), dd = pairOf(c);
  g.act(1, 'flip', c); g.act(1, 'flip', dd); assert.equal(g._stats[1].pts, PAIR * 2 + streakBonus(2));
  // a miss: both stay up for everyone, the player is locked, then they flip back and the streak is gone
  const e = g._st.findIndex(v => v === 0), f = g._st.findIndex((v, j) => v === 0 && pic[j] !== pic[e]);
  g.act(2, 'flip', e); g.act(2, 'flip', f);
  assert.ok(g.state().lock.includes(2)); assert.equal(g._st[e], 1); assert.equal(g._st[f], 1);
  const x = g._st.findIndex(v => v === 0); g.act(2, 'flip', x); assert.equal(g._st[x], 0, 'locked: no flipping');
  for (let k = 0; k < 30; k++) g.step(0.05);
  assert.equal(g._st[e], 0); assert.equal(g._st[f], 0); assert.equal(g._stats[2].streak, 0);
  // a lone card left up flips back by itself
  g.act(2, 'flip', e); for (let k = 0; k < (LEVELS.normal.hold + 0.2) / 0.05; k++) g.step(0.05); assert.equal(g._st[e], 0);
  for (const bad of [null, -1, 999, 1.5, 'x', {}]) g.act(2, 'flip', bad);
  assert.equal(g._stats[2].up.length, 0, 'nonsense taps are ignored');
});

test('SNATCH: your second card may be one a rival holds up alone; a match takes the pair', () => {
  const g = mk(2, 12); toPlay(g);
  const pic = g._pic, a = 0, b = pic.findIndex((p, j) => j !== 0 && p === pic[0]);
  g.act(2, 'flip', b);                                     // the rival holds b up
  g.act(1, 'flip', b); assert.equal(g._stats[1].up.length, 0, 'a snatch is only ever your SECOND card');
  g.act(1, 'flip', a); g.act(1, 'flip', b);
  assert.equal(g._st[a], 2); assert.equal(g._st[b], 2); assert.equal(g._stats[1].pts, PAIR); assert.equal(g._stats[2].up.length, 0);
  // a snatch that does not match is just your miss; the rival keeps the card
  const c = g._st.findIndex(v => v === 0), d = g._st.findIndex((v, j) => v === 0 && pic[j] !== pic[c]);
  g.act(2, 'flip', d); g.act(1, 'flip', c); g.act(1, 'flip', d);
  assert.ok(g.state().lock.includes(1)); assert.deepEqual(g._stats[2].up, [d]);
});

test('the last pair of a table is +1 and deals a new table with a new peek', () => {
  const g = mk(1, 13, 'easy'); toPlay(g);
  const pic = g._pic, seen = new Set(); let pts = 0;
  for (let i = 0; i < pic.length; i++) { if (seen.has(i)) continue; const j = pic.findIndex((p, k) => k !== i && p === pic[i]); seen.add(i); seen.add(j); g.act(1, 'flip', i); g.act(1, 'flip', j); }
  for (let s = 1; s <= pic.length / 2; s++) pts += PAIR + streakBonus(s);
  assert.equal(g._stats[1].pts, pts + LAST);
  assert.equal(g._phase, 'deal');
  while (g._phase !== 'peek') g.step(0.05);
  assert.equal(g.state().b, 1); assert.equal(g.state().peek.length, 16);
});

test('same seed, same tables and the same result; the state is small', () => {
  const once = () => { const g = mk(3, 9); g._bots = [1, 2, 3].map(p => pairBot(g, p, { ...SHARP, keep: 0.2 * p, seed: 2 })); let big = 0; const b = g._bots; let t = 0; while (!g.over && t < 70) { for (const f of b) f(); g.step(0.05); big = Math.max(big, JSON.stringify(g.state()).length); g.events.length = 0; t += 0.05; } return [JSON.stringify(g.result()), big]; };
  const [a, big] = once(); assert.equal(a, once()[0]);
  assert.ok(big < 400, `state ${big} chars`);
});

test('the room plays whole matches of it with the UI bots (and the Halloween season), and they score', () => {
  for (const [n, holiday] of [[1, 'off'], [2, 'halloween'], [4, 'off']]) {
    const W = world({ seed: 40 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: holiday }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v > 0), `the bots scored: ${JSON.stringify(res.scores)}`);
  }
});

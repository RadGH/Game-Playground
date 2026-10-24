import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeHeap, stepClaw, newClaw, headOf, swingOf, pickPrize, gripChance, nudge, bestTarget, KINDS, LEVELS, PW, PH, CHUTE, COUNT_S, PLAY_S, GRAB_S } from '../js/games/crane-claw/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A claw bot: steers its own claw (the phone's stepClaw) to the best prize; `patient` waits for the swing to settle
 *  before it drops, an impatient one drops the moment the gantry arrives (still swinging) and aims a bit off. */
export function clawBot(g, pid, { patient = true, off = 0, seed = 1 } = {}) {
  const r = makeRng(seed), c = newClaw(); let tgt = null;
  return () => {
    const s = g._S.get(pid);
    if (g._phase !== 'play' || s.left <= 0) return;
    if (s.g) { Object.assign(c, newClaw()); tgt = null; return; }
    if (!tgt) { const b = bestTarget(s.heap, g._level); if (!b) return; tgt = { x: Math.max(4, Math.min(PW - 4, b.x + r.range(-off, off))), y: Math.max(4, Math.min(PH - 4, b.y + r.range(-off, off))) }; }
    stepClaw(c, tgt, 0.05, g._level);
    const there = Math.hypot(c.x - tgt.x, c.y - tgt.y) < 0.6, swing = swingOf(c);
    if (there && (!patient || swing < 0.8)) g.act(pid, 'drop', headOf(c));
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.state(); g.events.length = 0; t += 0.05; } return t; };

test('the heap: every prize inside the pit and out of the chute, the golden egg far from it, the same for the same seed', () => {
  for (let s = 1; s < 50; s++) {
    const h = makeHeap(makeRng(s));
    assert.deepEqual(h, makeHeap(makeRng(s)));
    assert.equal(h.length, KINDS.reduce((n, k) => n + k.n, 0), `seed ${s}: ${h.length} prizes`);
    for (const p of h) { const r = KINDS[p.k].r; assert.ok(p.x >= r && p.x <= PW - r && p.y >= r && p.y <= PH - r); assert.ok(!(p.x < CHUTE.x + CHUTE.w && p.y > CHUTE.y), 'not in the chute'); }
  }
});

test('the claw swings when it stops and settles again; it never leaves the pit', () => {
  const c = newClaw(); let maxSwing = 0;
  for (let i = 0; i < 40; i++) { stepClaw(c, { x: 90, y: 10 }, 0.05); maxSwing = Math.max(maxSwing, Math.hypot(c.sx, c.sy)); }
  assert.ok(Math.hypot(c.x - 90, c.y - 10) < 1, 'got there');
  assert.ok(maxSwing > 4, `it swung (${maxSwing.toFixed(1)})`);
  for (let i = 0; i < 50; i++) stepClaw(c, { x: 90, y: 10 }, 0.05);
  assert.ok(swingOf(c) < 1, 'and settles in 3 s');
  stepClaw(c, { x: 500, y: -500 }, 0.05); const h = headOf(c); assert.ok(h.x <= PW && h.y >= 0);
  assert.ok(LEVELS.hard.sway > LEVELS.easy.sway);
});

test('grip: dead centre beats the edge, nothing caught past the edge, a grab nudges the heap', () => {
  const heap = makeHeap(makeRng(4)), p = heap.find(q => KINDS[q.k].id === 'duck'), r = KINDS[p.k].r;
  assert.equal(pickPrize(heap, p.x, p.y), p);
  assert.ok(gripChance(p, p.x, p.y) > 0.8 && gripChance(p, p.x + r * 0.9, p.y) < 0.35);
  assert.equal(pickPrize([p], p.x + r * 1.3, p.y), null, 'too far off: nothing');
  const before = heap.map(q => [q.x, q.y]); nudge(heap, p.x, p.y, 0.5);
  assert.ok(heap.some((q, i) => q.x !== before[i][0] || q.y !== before[i][1]), 'something slid');
});

test('a drop plays out on the server: one grab at a time, out of grabs = no more, bad drops ignored, a win pays the prize', () => {
  const g = mk(2, 5); for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  const s = g._S.get(1), egg = s.heap.find(q => KINDS[q.k].id === 'duck');
  g.act(1, 'drop', { x: egg.x, y: egg.y }); g.act(1, 'drop', { x: 50, y: 50 });
  assert.equal(s.left, LEVELS.normal.grabs - 1, 'a second drop while grabbing is ignored');
  for (const bad of [null, {}, { x: 'a', y: 1 }, { x: NaN, y: 2 }]) g.act(2, 'drop', bad);
  g.act(9, 'drop', { x: 1, y: 1 }); assert.equal(g._S.get(2).left, LEVELS.normal.grabs);
  const ev = []; for (let i = 0; i < GRAB_S / 0.05 + 2; i++) { g.step(0.05); ev.push(...g.events.splice(0)); }
  const res = ev.find(e => e.e === 'close' && e.pid === 1); assert.ok(res, 'the claw closed');
  if (res.res === 'w') { assert.ok(ev.some(e => e.e === 'win' && e.pts === 2)); assert.equal(s.score, 2); assert.ok(!s.heap.some(q => q.id === egg.id)); }
  else assert.equal(s.score, 0);
  assert.ok(ev.some(e => e.e === 'ready' && e.pid === 1)); assert.equal(s.g, null);
  for (let i = 0; i < 9; i++) { if (!s.g) g.act(1, 'drop', { x: 60, y: 30 }); for (let j = 0; j < 62; j++) g.step(0.05); }
  assert.equal(s.left, 0); assert.equal(s.used, LEVELS.normal.grabs);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with claw bots ends by itself, the patient one wins, every pid once, small state`, () => {
  let wins = 0, total = 0;
  for (const seed of [20 + n, 40 + n, 60 + n]) {
    const g = mk(n, seed), bots = Array.from({ length: n }, (_, i) => clawBot(g, i + 1, i === 0 ? { seed: 1 } : { patient: false, off: 3 + i, seed: i + 2 }));
    const t = run(g, bots);
    assert.ok(g.over && t <= meta.seconds, `took ${t}`);
    const r = g.result(); total++;
    assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
    for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
    for (const s of g._S.values()) assert.equal(s.left, 0, 'every grab used');
    if (n === 1) { assert.ok(r.scores[1] >= 6, `solo scored ${r.scores[1]}`); if (r.medal >= 1) wins++; }
    else if (r.order[0].includes(1)) wins++;
    assert.ok(JSON.stringify(g.state()).length < 1400, `state ${JSON.stringify(g.state()).length}`);
  }
  assert.ok(wins >= 2, `the patient bot came first in ${wins} of ${total}`);
});

test('a patient, centred bot beats an impatient one at every difficulty (over many seeds)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let good = 0, bad = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = mk(2, seed, d); run(g, [clawBot(g, 1, { seed }), clawBot(g, 2, { patient: false, off: 5, seed: seed + 50 })]);
      good += g.result().scores[1]; bad += g.result().scores[2];
    }
    assert.ok(good > bad * 1.3, `${d}: patient ${good} vs impatient ${bad}`);
  }
  const idle = mk(3, 2); run(idle, []); assert.equal(idle.result().order.length, 1, 'nobody grabbed: everyone ties');
  assert.ok(idle._el <= PLAY_S + 5);
});

test('same seed, same match; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => clawBot(g, p, { patient: p !== 2, off: p, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

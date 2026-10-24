import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, canPull, riskOf, legal, zoneOf, shakeOf, count, LEVELS, START_LEVELS, TURN_S, COUNT_S, TOPPLE, BYSTANDER } from '../js/games/tower-pull/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A tower bot. On its turn it waits `think` s, picks a block (the safest when `careful`, else any legal one), then
 *  pulls with the marker `off` from the middle (0 = dead centre; the meter is pingPong, so centre = a quarter period). */
export function towerBot(g, pid, { careful = true, off = 0, think = 0.4, seed = 1 } = {}) {
  const r = makeRng(seed); let turnAt = -1, pickT = null, pullT = null;
  return () => {
    if (g._phase !== 'turn' || g._who !== pid) { turnAt = -1; return; }
    if (turnAt !== g._turnEl) { turnAt = g._turnEl; pickT = null; pullT = null; }
    const el = g._el;
    if (!g._pick && el >= turnAt + think && pickT == null) {
      const opts = legal(g._tower), o = careful ? opts[0] : opts[Math.floor(r() * opts.length)];
      pickT = el; g.act(pid, 'pick', { lv: o[0], s: o[1], t: el });
      const P = g._level.period, u = careful ? 0.5 + off : r();       // where on the meter to stop (0..1, rising half)
      pullT = el + P / 2 * Math.max(0, Math.min(1, u)) + (careful ? 0 : P / 2 * r.int(0, 1));
    }
    if (g._pick && pullT != null && el + 1e-9 >= pullT) { g.act(pid, 'pull', { t: pullT }); pullT = null; }
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('the stack rules: never the top two layers, never the last block of a layer, a lonely edge is very risky', () => {
  const tw = Array.from({ length: START_LEVELS }, () => 7);
  assert.ok(canPull(tw, 0, 1) && canPull(tw, 0, 0) && canPull(tw, 0, 2));
  assert.ok(!canPull(tw, START_LEVELS - 1, 1) && !canPull(tw, START_LEVELS - 2, 0) && canPull(tw, START_LEVELS - 3, 0));
  tw[2] = 5; assert.ok(canPull(tw, 2, 0) && riskOf(tw, 2, 0) > 30, 'both edges: one can go, but it is very risky');
  tw[2] = 4; assert.ok(!canPull(tw, 2, 2), 'never the last block');
  tw[3] = 3; assert.ok(canPull(tw, 3, 0) && canPull(tw, 3, 1) && !canPull(tw, 3, 2), 'left + middle: either, not the missing right');
  tw[4] = 2; assert.ok(!canPull(tw, 4, 1), 'the middle alone stays');
  tw[5] = 3; assert.ok(canPull(tw, 5, 1) && riskOf(tw, 5, 1) > riskOf(tw, 5, 0), 'leaving a lonely edge is riskier than leaving the middle');
  const full = Array.from({ length: 13 }, () => 7);
  assert.ok(riskOf(full, 5, 1) < riskOf(full, 5, 0), 'the middle is safer than an edge');
  assert.ok(riskOf(full, 0, 1) > riskOf(full, 10, 1), 'low layers carry more');
  const lone = full.slice(); lone[3] = 2; assert.ok(riskOf(lone, 6, 1) > riskOf(full, 6, 1), 'a lone middle makes the tower tippier');
  const L = LEVELS.normal; assert.ok(zoneOf(30, L) < zoneOf(8, L));
  assert.ok(shakeOf(10, 0.5, L) < shakeOf(10, 0.95, L) / 3, 'a clumsy pull shakes far more');
  assert.ok(shakeOf(10, 0.5, L, true) > shakeOf(10, 0.5, L));
  assert.deepEqual(legal(full)[0].slice(0, 2), [10, 1]);
  assert.equal(count(5), 2);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game takes turns, stacks on top, ends by the clock, best first`, () => {
  const g = mk(n, 40 + n), bots = Array.from({ length: n }, (_, i) => towerBot(g, i + 1, { careful: i % 2 === 0, off: i * 0.04, seed: i + 1, think: 0.3 + i * 0.3 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds + 0.01, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  const pulls = ev.filter(e => e.e === 'pull');
  assert.ok(pulls.length >= 10, `${pulls.length} pulls`);
  for (let p = 1; p <= n; p++) assert.ok(pulls.some(e => e.pid === p), `player ${p} had a turn`);
  const turns = ev.filter(e => e.e === 'turn').map(e => e.pid);
  for (let i = 1; i < Math.min(turns.length, 12); i++) if (n > 1) assert.notEqual(turns[i], turns[i - 1], 'turns rotate');
  assert.ok(JSON.stringify(g.state()).length < 400, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a careful, steady puller beats a careless one`, () => {
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d); run(g, [towerBot(g, 1, { careful: true, seed: 1 }), towerBot(g, 2, { careful: false, seed: 2 })]);
    const s = g.result().scores; assert.ok(s[1] > s[2], `${d} seed ${seed}: ${s[1]} vs ${s[2]}`);
  }
});

test('a topple: the puller loses 4 (never below 0), everyone else +2, a new tower goes up', () => {
  const g = mk(3, 5);
  for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  const who = g._who; g._stats[who].pts = 5;
  let toppled = false;
  for (let k = 0; k < 200 && !toppled; k++) {          // clumsy pulls (the marker at the very end) until it falls
    const p = g._who, el = g._el, o = legal(g._tower).at(-1);
    g.act(p, 'pick', { lv: o[0], s: o[1], t: el }); g.act(p, 'pull', { t: el });
    toppled = g.events.some(e => e.e === 'topple'); if (!toppled) g.events.length = 0; else break;
    g.step(0.05);
  }
  assert.ok(toppled);
  const top = g.events.find(e => e.e === 'topple'), others = [1, 2, 3].filter(p => p !== top.pid);
  assert.equal(g._phase, 'fall');
  for (const p of others) assert.ok(g._stats[p].pts >= BYSTANDER);
  assert.ok(g._stats[top.pid].pts >= 0);
  for (let i = 0; i < 70; i++) g.step(0.05);
  assert.equal(g._phase, 'turn'); assert.equal(g._tower.length, START_LEVELS); assert.equal(g._wobble, 0);
  assert.equal(TOPPLE, -4);
});

test('only the player on turn may act; a slow turn is a fumbled pull; nonsense is ignored', () => {
  const g = mk(2, 9);
  for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  const who = g._who, other = who === 1 ? 2 : 1;
  g.act(other, 'pick', { lv: 0, s: 1, t: g._el }); assert.equal(g._pick, null);
  for (const bad of [null, {}, { lv: 99, s: 1, t: g._el }, { lv: 0, s: 1, t: g._el + 3 }, { lv: 12, s: 1, t: g._el }]) g.act(who, 'pick', bad);
  assert.equal(g._pick, null);
  g.act(who, 'pull', { t: g._el }); assert.equal(g._who, who, 'no pull without a block');
  for (let i = 0; i < TURN_S / 0.05 + 2; i++) g.step(0.05);
  const ev = g.events.splice(0);
  assert.ok(ev.some(e => e.e === 'slow' && e.pid === who)); assert.equal(g._who, other);
});

test('same seed, same tower and the same result', () => {
  const once = () => { const g = mk(3, 13); run(g, [1, 2, 3].map(p => towerBot(g, p, { off: 0.05 * p, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

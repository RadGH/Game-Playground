import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, aimAt, ringOf, bestTime, DARTS, COUNT_S, COOL_S, LAG_S, RINGS, R, isDouble, CPU } from '../js/games/fair-darts/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A darts bot. `sharp`: waits for the moment the ring is closest to the bull (within the next `look` seconds) and
 *  throws then, a reaction `late` seconds off. Not sharp: throws every `every` seconds whatever the ring is doing. */
export function dartBot(g, pid, { sharp = true, late = 0, look = 2.2, every = 1.3, seed = 1 } = {}) {
  const r = makeRng(seed); let at = null;
  return () => {
    const s = g._stats[pid]; if (g._phase !== 'play' || s.n >= DARTS) return;
    if ((s.last ?? -9) + COOL_S > g._el) return;
    const path = g._paths[g._idx.get(pid)][s.n];
    if (at == null) at = sharp ? bestTime(path, g._el + 0.05, g._el + look) + late * (r() * 2 - 1) : g._el + every * r.range(0.6, 1.2);
    if (g._el + 1e-9 >= at) { g.act(pid, 'throw', { t: Math.max(at, g._el - 0.9) }); at = null; }
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('the board: rings score 10 / 5 / 3 / 2 / 1, off the board 0; the aim ring breathes in close to the bull', () => {
  assert.deepEqual(ringOf(0, 0), { ring: 0, pts: 10 }); assert.equal(ringOf(8, 0).pts, 5); assert.equal(ringOf(0, 20).pts, 3);
  assert.equal(ringOf(30, 0).pts, 2); assert.equal(ringOf(30, 30).pts, 1); assert.equal(ringOf(40, 40).pts, 0);
  assert.equal(RINGS.at(-1).r, R);
  const g = mk(1), p = g._paths[0][0]; let near = 0, far = 0;
  for (let t = 0; t < 20; t += 0.01) { const d = Math.hypot(...aimAt(p, t)); if (d < 8) near++; if (d > 30) far++; }
  assert.ok(near > 20 && far > 200, `close ${near}, wide ${far}`);
  assert.ok(isDouble(DARTS - 1) && isDouble(DARTS - 3) && !isDouble(DARTS - 4));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game, nine darts each, ends early, best first`, () => {
  const g = mk(n, 40 + n), bots = Array.from({ length: n }, (_, i) => dartBot(g, i + 1, { sharp: i % 2 === 0, late: i * 0.05, seed: i + 1 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t < meta.seconds, `took ${t}`);
  for (let p = 1; p <= n; p++) assert.equal(g._stats[p].n, DARTS);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.equal(ev.filter(e => e.e === 'dart' && e.pid !== CPU).length, n * DARTS);
  if (n === 1) assert.equal(g.dot.n, DARTS, 'Dead-Eye Dot threw all nine too');
  assert.ok(JSON.stringify(g.state()).length < 600, 'small state');
  if (n === 1) assert.ok('medal' in r);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: timing the calm moment beats throwing whenever`, () => {
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d); run(g, [dartBot(g, 1, { sharp: true, seed: 1 }), dartBot(g, 2, { sharp: false, seed: 2 })]);
    const s = g.result().scores; assert.ok(s[1] > s[2], `${d}: ${s[1]} vs ${s[2]}`);
  }
});

test('hard is harder than easy for the same sharp thrower', () => {
  let e = 0, h = 0;
  for (const seed of [1, 2, 3, 4]) for (const [d, add] of [['easy', v => { e += v; }], ['hard', v => { h += v; }]]) { const g = mk(1, seed, d); run(g, [dartBot(g, 1, { late: 0.08, seed })]); add(g.result().scores[1]); }
  assert.ok(e > h, `easy ${e} vs hard ${h}`);
});

test('nonsense throws are ignored; one dart per cool-down; strangers ignored; the server judges where the ring was', () => {
  const g = mk(2, 9);
  for (let i = 0; i < COUNT_S / 0.05 + 30; i++) g.step(0.05);
  for (const bad of [null, {}, { t: 'x' }, { t: g._el + 3 }, { t: -1 }]) g.act(1, 'throw', bad);
  assert.equal(g._stats[1].n, 0);
  const t = g._el; g.act(1, 'throw', { t }); g.act(1, 'throw', { t });
  assert.equal(g._stats[1].n, 1, 'cool-down');
  const ev = g.events.splice(0).find(e => e.e === 'dart'), [x, y] = aimAt(g._paths[0][0], t);
  assert.ok(Math.abs(ev.x - x) < 0.06 && Math.abs(ev.y - y) < 0.06 && ev.pts === ringOf(x, y).pts);
  g.act(7, 'throw', { t: g._el }); assert.ok(!g._stats[7]);
});

test('same seed, same paths and the same result', () => {
  const once = () => { const g = mk(3, 13); run(g, [1, 2, 3].map(p => dartBot(g, p, { late: 0.04 * p, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

test('M4 bug: a phone whose clock slipped behind no longer loses its dart — it counts at the oldest allowed moment', () => {
  const g = mk(2, 21);
  for (let i = 0; i < COUNT_S / 0.05 + 80; i++) g.step(0.05);
  const el = g._el; g.act(1, 'throw', { t: el - 3.5 });            // 3.5 s behind: the old game dropped this silently
  assert.equal(g._stats[1].n, 1, 'the dart counted');
  const ev = g.events.splice(0).find(e => e.e === 'dart'), [x, y] = aimAt(g._paths[0][0], el - LAG_S);
  assert.ok(Math.abs(ev.x - x) < 0.06 && Math.abs(ev.y - y) < 0.06, 'judged at el - LAG_S');
});

test('fair: every player throws at the same nine aim paths', () => {
  const g = mk(4, 5);
  for (let i = 1; i < 4; i++) assert.deepEqual(g._paths[i], g._paths[0]);
});

test('alone you play Dead-Eye Dot: a sharp thrower beats easy Dot, throwing blind loses to normal Dot', () => {
  let sharpWins = 0, blindWins = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const a = mk(1, seed, 'easy'); run(a, [dartBot(a, 1, { sharp: true, late: 0.04, seed })]); if (a.result().scores[1] >= a.dot.pts) sharpWins++;
    const b = mk(1, seed, 'normal'); run(b, [dartBot(b, 1, { sharp: false, seed })]); if (b.result().scores[1] > b.dot.pts) blindWins++;
  }
  assert.ok(sharpWins >= 4, `sharp beat easy Dot ${sharpWins}/6`); assert.ok(blindWins <= 1, `blind beat Dot ${blindWins}/6`);
  const g = mk(1); assert.equal(g.init().cpu, 'Dead-Eye Dot'); assert.equal(mk(2).init().cpu, null);
});

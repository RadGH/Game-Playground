import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeTargets, targetAt, pieHits, LEVELS, COUNT_S, PLAY_S, END_S, BW, BH } from '../js/games/pie-toss/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A pie bot: every `every` s it picks a face that will still be up when the pie lands and throws where it WILL be
 *  (`lead` = how well it leads: 1 perfect, 0 throws where the face is now). It leaves Granny alone if `polite`. */
export function pieBot(g, pid, { every = 0.7, lead = 1, polite = true, wobble = 0, seed = 1 } = {}) {
  const r = makeRng(seed); let next = 0.2;
  return () => {
    if (g._phase !== 'play') return; const el = g._el; if (el < next) return; next = el + every;
    const T = el + g._level.flight * lead;
    const c = g._targets.filter(c2 => !g._hit.has(c2.id) && (!polite || c2.kind !== 'granny')).map(c2 => [c2, targetAt(c2, T), targetAt(c2, el + g._level.flight)]).filter(([, p, p2]) => p && p2 && p2.up >= 1 && p.x > 4 && p.x < BW - 4)
      .sort((a, b) => (b[0].kind === 'gold') - (a[0].kind === 'gold') || b[0].rail - a[0].rail)[0];
    if (!c) return;
    g.act(pid, 'throw', { x: c[1].x + (r() - 0.5) * wobble, y: c[1].y, t: el });
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('the show: faces slide along their rail or pop up and down; gold is quicker; the first few are plain', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let s = 1; s < 20; s++) {
    const T = makeTargets(makeRng(s), LEVELS[d]);
    assert.ok(T.length > 40, `${T.length} faces`); assert.ok(T.slice(0, 3).every(c => c.kind === 'face'));
    assert.ok(T.some(c => c.kind === 'gold') && T.some(c => c.kind === 'granny'));
    for (const c of T) {
      assert.ok(c.t1 > c.t0 && c.t0 < PLAY_S);
      const mid = targetAt(c, (c.t0 + c.t1) / 2); assert.ok(mid && mid.up === 1);
      assert.equal(targetAt(c, c.t0 - 0.01), null); assert.equal(targetAt(c, c.t1 + 0.01), null);
      if (!c.pop) { const a = targetAt(c, c.t0), b = targetAt(c, c.t1); assert.ok((a.x < 0 && b.x > BW) || (a.x > BW && b.x < 0), 'crosses the whole booth'); }
    }
  }
});

test('a pie hits a face where it is when the pie LANDS; the front rail wins an overlap; a splatted face cannot be hit again', () => {
  const c = { id: 1, kind: 'face', rail: 1, t0: 0, t1: 6, x0: 0, v: 30, pop: 0 }, d = { id: 2, kind: 'gold', rail: 2, t0: 0, t1: 6, x0: 0, v: 30, pop: 0 };
  const at = targetAt(c, 2); assert.equal(at.x, 60);
  assert.equal(pieHits([c], 60, at.y, 2)?.id, 1); assert.equal(pieHits([c], 60 - 30 * 0.5, at.y, 2), null, 'where it was half a second ago is a miss');
  assert.equal(pieHits([c, d], 60, (at.y + targetAt(d, 2).y) / 2, 2)?.id, 2);
  assert.equal(pieHits([c], 60, at.y, 2, () => 1.5), null);
  assert.equal(pieHits([c], 60, at.y, 0.05), null, 'still swinging up');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots, ends by itself, best thrower wins, every pid once`, () => {
  const g = mk(n, 30 + n), bots = Array.from({ length: n }, (_, i) => pieBot(g, i + 1, { every: 0.65 + i * 0.25, lead: 1 - i * 0.3, polite: i < 2, wobble: i * 6, seed: i + 1 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 15, `best bot scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n], JSON.stringify(r.scores));
  if (n === 1) assert.equal(typeof r.medal, 'number');
  assert.ok(ev.some(e => e.e === 'splat')); if (n > 1) assert.ok(ev.some(e => e.e === 'miss'));
  assert.ok(JSON.stringify(g.state()).length < 600, 'small state');
  void COUNT_S; void END_S;
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: leading the target beats throwing where it is now`, () => {
  for (const seed of [1, 2]) {
    const g = mk(2, seed, d); run(g, [pieBot(g, 1, { lead: 1, seed: 1 }), pieBot(g, 2, { lead: 0, seed: 2 })]);
    const s = g.result().scores; assert.ok(s[1] > s[2] + 5, `${d}: ${s[1]} vs ${s[2]}`);
  }
});

test('Granny costs 3 (never below zero); throws are judged on the server clock; one pie per reload', () => {
  const g = mk(2, 7); for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  const gran = g._targets.find(c => c.kind === 'granny'); assert.ok(gran);
  while (g._el < gran.t0 + 0.4) g.step(0.05);
  g._stats[1].pts = 2;
  const T = g._el + g._level.flight, p = targetAt(gran, T);
  g.act(1, 'throw', { x: p.x, y: p.y, t: g._el });
  for (let i = 0; i < 14; i++) g.step(0.05);
  assert.equal(g._stats[1].pts, 0, 'two minus three is zero, not minus one');
  assert.ok(g.events.some(e => e.e === 'splat' && e.kind === 'granny'));
  const thrown = g._stats[2].thrown;
  for (const bad of [null, {}, { x: 5, y: 5 }, { x: 5, y: 5, t: 'a' }, { x: 5, y: 5, t: g._el + 5 }, { x: 5, y: 5, t: g._el - 3 }, { x: NaN, y: 5, t: g._el }]) g.act(2, 'throw', bad);
  assert.equal(g._stats[2].thrown, thrown, 'nonsense throws are ignored');
  g.act(2, 'throw', { x: 5, y: 5, t: g._el }); g.act(2, 'throw', { x: 5, y: 5, t: g._el });
  assert.equal(g._stats[2].thrown, thrown + 1, 'one pie per reload');
  g.act(9, 'throw', { x: 5, y: 5, t: g._el });
  assert.ok(g._stats[2].thrown <= thrown + 1 && !g._stats[9]);
  void BH;
});

test('same seed, same show and the same result', () => {
  const once = () => { const g = mk(3, 12); run(g, [1, 2, 3].map(p => pieBot(g, p, { lead: 0.9, wobble: 4, seed: p }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, bestLance, wobble, strike, amp, grade, LEVELS, PTS, COUNT_S, INTRO_S } from '../js/games/jousting/sim.js';

const players = n => Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i }));
const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: players(n), difficulty });
/** Riders strike with bestLance at `skill` (pid -> skill); watchers cheer for side pid % 2. */
function run(g, skill = () => 1, cheer = true) {
  let t = 0; const ev = [];
  while (!g.over && t < meta.seconds + 3) {
    if (g._phase === 'charge' || g._phase === 'ready') { const B = g._bout; [B.a, B.b].forEach((pid, side) => { if (pid < 0) return; const L = bestLance(g, side, skill(pid)); if (g._el >= L.t && g._el < L.t + 0.05 + 1e-9) g.act(pid, 'lance', L); }); }
    if (cheer && g._phase === 'intro') for (const p of Object.keys(g._stats)) g.act(+p, 'cheer', +p % 2);
    g.step(0.05); g.state(); ev.push(...g.events.splice(0)); t += 0.05;
  }
  return { t, ev };
}

test('the wobble: holding steadies it, holding too long tires it; strikes are judged on aim and timing', () => {
  const L = LEVELS.normal;
  assert.ok(amp(null, L) > 1.2); assert.equal(amp(1.2, L), L.min); assert.ok(amp(3, L) > 1);
  const w = [0.3, 1.2, 2.2, 4.0], far = wobble(w, 2, null, L), held = wobble(w, 2, 1, L);
  assert.ok(Math.hypot(held.x, held.y) < Math.hypot(far.x, far.y) + 1e-9);
  assert.equal(strike(0, 0, 0), 1); assert.equal(grade(strike(0, 0, 0)), 'crack');
  assert.equal(strike(1.2, 0, 0), 0, 'off the shield'); assert.equal(strike(0, 0, 0.6), 0, 'far too late');
  assert.ok(strike(0.5, 0, 0.15) > 0 && strike(0.5, 0, 0.15) < 0.85);
});

test('2 players: three bouts with sides swapped, a crack against a glance unhorses, the better jouster wins', () => {
  const g = mk(2, 5), { ev } = run(g, pid => (pid === 1 ? 1 : 0));
  const bouts = ev.filter(e => e.e === 'bout'); assert.equal(bouts.length, 3);
  assert.deepEqual([bouts[0].a, bouts[1].a, bouts[2].a], [1, 2, 1]);
  assert.ok(ev.some(e => e.e === 'hit' && e.un >= 0), 'someone was unhorsed');
  const r = g.result(); assert.deepEqual(r.order, [[1], [2]]); assert.ok(r.scores[1] >= 3 * (PTS.crack + PTS.unhorse + PTS.bout));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): the whole tournament ends by itself, every pid once, small state`, () => {
  const g = mk(n, 40 + n), { t, ev } = run(g, pid => (pid % 2 ? 1 : 0.3 * 0));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), players(n).map(p => p.pid)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.equal(ev.filter(e => e.e === 'bout').length, n === 1 ? 2 : n === 2 ? 3 : n === 3 ? 2 : 3);
  if (n === 4) { const fin = ev.filter(e => e.e === 'bout')[2], wins = ev.filter(e => e.e === 'boutEnd').slice(0, 2).map(e => e.win); assert.deepEqual([fin.a, fin.bb], wins, 'the final is the two winners'); }
  if (n === 1) { assert.ok(r.scores[1] >= 20); assert.equal(r.medal, 3); }
  assert.ok(JSON.stringify(g.state()).length < 500, `small state ${JSON.stringify(g.state()).length}`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: steadying and letting go on the mark beats letting go late`, () => {
  for (const seed of [1, 2, 3]) {
    const g = mk(2, seed, d); run(g, pid => (pid === 1 ? 1 : 0));
    const s = g.result().scores; assert.ok(s[1] > s[2], `${d} seed ${seed}: ${s[1]} vs ${s[2]}`);
  }
  // and against the CPU knights alone
  const g = mk(1, 9, d); run(g, () => 1); assert.ok(g.result().scores[1] >= 18);
});

test('cheering: only watchers, only before the first charge, once; a right cheer is +2', () => {
  const g = mk(3, 6);
  for (let i = 0; i < (COUNT_S + 0.5) / 0.05; i++) g.step(0.05);
  const B = g._bout, watcher = [1, 2, 3].find(p => p !== B.a && p !== B.b);
  g.act(B.a, 'cheer', 0); g.act(watcher, 'cheer', 1); g.act(watcher, 'cheer', 0); g.act(watcher, 'cheer', 5);
  assert.deepEqual(g.state().ch, { [watcher]: 1 });
  run(g, pid => (pid === B.b ? 1 : 0), false);
  assert.ok(g._stats[watcher].cheers >= 1, 'their knight won bout 1');
  void INTRO_S;
});

test('nonsense lances are ignored; same seed and the same presses = the same tournament', () => {
  const g = mk(2, 3);
  while (g._phase !== 'charge') g.step(0.05);
  for (const bad of [null, {}, { t: g._el + 5 }, { t: g._el - 4 }, { h: g._el + 1, t: g._el }, { h: 'x', t: g._el }]) g.act(1, 'lance', bad);
  assert.deepEqual(g.state().sn, []);
  g.act(9, 'lance', { t: g._el });
  const once = () => { const h = mk(4, 13); run(h, pid => pid / 4); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
});

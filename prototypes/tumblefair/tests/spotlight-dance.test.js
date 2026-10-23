import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT } from '../js/shared/arena.js';
import { meta, create, RULES, BEAT, LEAD, judge, multFor } from '../js/games/spotlight-dance/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); return g.events.splice(0); }
const run = (g, s, inputs) => { const ev = []; for (let i = 0; i < s / DT && !g.over; i++) ev.push(...tick(g, typeof inputs === 'function' ? inputs(i) : inputs)); return ev; };
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(typeof r.scores[pid], 'number');
  return r;
}
const toward = (b, x, z) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); return d < 0.25 ? { mx: 0, mz: 0, b: 0 } : { mx: dx / d, mz: dz / d, b: 0 }; };
const nearestLight = (g, b) => g.lights.reduce((m, l) => (Math.hypot(l.x - b.x, l.z - b.z) < Math.hypot(m.x - b.x, m.z - b.z) ? l : m), g.lights[0]);
/** A dancer: follows the nearest light and steps exactly on every beat (offset `off` seconds). */
function dance(g, pids, s, off = 0) {
  const ev = [];
  for (let i = 0; i < s / DT && !g.over; i++) {
    const before = g.el;
    ev.push(...tick(g, Object.fromEntries(pids.map(p => { const b = g.bodies.get(p), l = nearestLight(g, b); return [p, toward(b, l.x, l.z)]; }))));
    const k = Math.floor((g.el - LEAD - off) / BEAT), bt = LEAD + k * BEAT + off;
    if (k >= 0 && bt > before && bt <= g.el) for (const p of pids) { g.act(p, 'step', { t: bt }); ev.push(...g.events.splice(0)); }
  }
  return ev;
}

test('judge: nearest beat and offset; the multiplier steps up every 4', () => {
  assert.deepEqual(judge(LEAD + 3 * BEAT + 0.05).k, 3);
  assert.ok(Math.abs(judge(LEAD + 3 * BEAT - 0.04).off + 0.04) < 1e-9);
  assert.deepEqual([1, 3, 4, 7, 8, 12, 30].map(multFor), [1, 1, 2, 2, 3, 4, 4]);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) doing nothing: the clock ends it, all tie on 0`, () => {
  const g = make(n, n); g.init();
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.order.length, 1); assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.equal(g.lights.length, n === 1 ? 2 : Math.min(4, n + 1));
});

test('on-beat steps in a light score and build a streak; the multiplier kicks in', () => {
  const g = make(1, 5), [a] = [...g.bodies.keys()];
  const ev = dance(g, [a], 16);
  const steps = ev.filter(e => e.e === 'step');
  const ok = steps.filter(e => e.ok);
  assert.ok(ok.length >= 10, `${ok.length} good steps`);
  assert.ok(ok.some(e => e.mult >= 2), 'reached x2');
  assert.ok(g.state().sc[a] > ok.length, 'more points than steps (multiplier + perfects)');
});

test('off the beat, out of the light, or twice in a beat: no points and the streak is gone', () => {
  const g = make(1, 6), [a] = [...g.bodies.keys()], A = g.bodies.get(a);
  dance(g, [a], 8);
  const s0 = g.state(); assert.ok(s0.st[a] >= 3);
  // early
  const k = Math.floor((g.el - LEAD) / BEAT) + 2, tb = LEAD + k * BEAT;
  run(g, tb - g.el - 0.2);
  g.act(a, 'step', { t: tb - 0.3 }); let e = g.events.splice(0).find(x => x.e === 'step');
  assert.equal(e.ok, 0); assert.equal(e.why, 'early'); assert.equal(g.state().st[a], 0);
  // twice on one beat
  run(g, 0.25); g.act(a, 'step', { t: tb }); e = g.events.splice(0).find(x => x.e === 'step'); assert.equal(e.why, 'double');
  // out of the light
  const g2 = make(1, 6), [b] = [...g2.bodies.keys()], B = g2.bodies.get(b);
  run(g2, LEAD + BEAT * 2); B.x = 7.6; B.z = 5.6;
  for (const l of g2.lights) assert.ok(Math.hypot(l.x - B.x, l.z - B.z) > l.r + RULES.slack);
  g2.act(b, 'step', { t: LEAD + BEAT * 2 }); assert.equal(g2.events.splice(0).find(x => x.e === 'step').why, 'dark');
  assert.equal(g2.state().sc[b], 0); void A;
});

test('skipping a beat drops the streak', () => {
  const g = make(1, 7), [a] = [...g.bodies.keys()];
  dance(g, [a], 7); assert.ok(g.state().st[a] >= 3);
  const ev = run(g, BEAT * 2.2, () => { const b = g.bodies.get(a), l = nearestLight(g, b); return { [a]: toward(b, l.x, l.z) }; });
  assert.ok(ev.some(e => e.e === 'drop' && e.pid === a)); assert.equal(g.state().st[a], 0);
});

test('a step time from the future or too long ago is ignored', () => {
  const g = make(2, 8), [a] = [...g.bodies.keys()];
  run(g, 5);
  g.act(a, 'step', { t: g.el + 2 }); g.act(a, 'step', { t: g.el - 3 }); g.act(a, 'step', { t: 'x' }); g.act(a, 'step', null); g.act(a, 'nope', { t: g.el });
  assert.equal(g.events.filter(e => e.e === 'step').length, 0);
});

test('lights merge into one big light and later split again', () => {
  const g = make(3, 9);
  const ev = run(g, RULES.mergeFirst + RULES.mergedFor + 6);
  const m = ev.find(e => e.e === 'merge'), s = ev.find(e => e.e === 'split');
  assert.ok(m, 'merged'); assert.ok(s, 'split');
  assert.equal(g.lights.length, 4);
});

test('an idle player loses to a dancer; a sloppy dancer loses to a sharp one', () => {
  const g = make(3, 4), [idle, sharp, idle2] = [...g.bodies.keys()];
  dance(g, [sharp], meta.seconds + 1);
  const r = checkResult(g, 3);
  assert.deepEqual(r.order, [[sharp], [idle, idle2]]); assert.ok(r.scores[sharp] > 50, `${r.scores[sharp]} pts`);
  const g2 = make(2, 4), [p1, p2] = [...g2.bodies.keys()];
  // p1 hits every beat dead on; p2 is 0.3 s late every time (outside the window)
  for (let i = 0; i < (meta.seconds + 1) / DT && !g2.over; i++) {
    const before = g2.el;
    tick(g2, Object.fromEntries([p1, p2].map(p => { const b = g2.bodies.get(p), l = nearestLight(g2, b); return [p, toward(b, l.x, l.z)]; })));
    for (const [p, off] of [[p1, 0], [p2, 0.3]]) { const k = Math.floor((g2.el - LEAD - off) / BEAT), bt = LEAD + k * BEAT + off; if (k >= 0 && bt > before && bt <= g2.el) g2.act(p, 'step', { t: bt }); }
    g2.events.length = 0;
  }
  const r2 = checkResult(g2, 2); assert.deepEqual(r2.order, [[p1], [p2]]); assert.equal(r2.scores[p2], 0);
});

test('state is small and rounded', () => {
  const g = make(4, 2); dance(g, [...g.bodies.keys()], 6);
  const s = JSON.stringify(g.state()); assert.ok(s.length < 260, `${s.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(s));
});

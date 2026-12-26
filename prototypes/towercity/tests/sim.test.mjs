// Tower City physics: the same seed and the same drop log give the same tower, bit for bit — twice in this process and
// once in a worker thread (a separate JavaScript world) — and the parts behave: the frame solver, the box contacts,
// a piece that sets, an overhang that breaks off, the sine and cosine.
//   node --test prototypes/towercity/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { loadData, playRun } from '../tools/bot.mjs';
import { createSim, replay, shapeOf, DT } from '../js/sim/sim.js';
import { buildFrame, bondForces } from '../js/sim/frame.js';
import { sincos, rng, bitsHash } from '../js/sim/fmath.js';
import { collideBoxes } from '../js/sim/rigid.js';

const { book, data, tuning } = loadData();
const opts = (levelId, seed) => ({ level: book.levels.find(l => l.id === levelId), book, data, tuning, seed });

test('sine and cosine: close to the real ones, and built only from exact steps', () => {
  for (let i = -2000; i <= 2000; i++) {
    const x = i * 0.0137, [s, c] = sincos(x);
    assert.ok(Math.abs(s - Math.sin(x)) < 1e-11 && Math.abs(c - Math.cos(x)) < 1e-11, `x=${x}`);
  }
  const r1 = rng(42), r2 = rng(42); for (let i = 0; i < 50; i++) assert.equal(r1(), r2());
});

test('frame: a cantilever block on the ground leans the way its weight hangs, and its joint carries the weight', () => {
  // one 8 m block, its centre 2 m to the right of a 4 m joint's middle
  const nodes = [{ id: 1, x: 2, y: 1.8, m: 100 }];
  const bonds = [{ a: -1, b: 0, p1: [-2, 0], p2: [2, 0], n: [0, 1], kn: 1e5, ks: 5e4 }];
  const f = buildFrame(nodes, bonds); assert.ok(f.ok);
  const F = new Float64Array([0, -981, 0]), u = f.solve(F);
  assert.ok(u[1] < 0, 'it sinks'); assert.ok(u[2] < 0, 'it turns clockwise (toward its weight)');
  const j = bondForces(f, nodes, bonds, 0, u);
  assert.ok(Math.abs(j.n1 + j.n2 + 981) < 1e-6, 'the joint carries the whole weight');
  assert.ok(j.n2 < j.n1, 'the right end is pressed harder');
  // a block with no joint is loose: the frame says so
  assert.equal(buildFrame([{ id: 1, x: 0, y: 0, m: 1 }], []).ok, false);
});

test('boxes: one resting on another touches along its whole bottom face', () => {
  const A = { x: 0, y: 0, c: 1, s: 0, hx: 4, hy: 1.8 }, B = { x: 1, y: 3.59, c: 1, s: 0, hx: 4, hy: 1.8 }, out = [];
  assert.equal(collideBoxes(A, B, out), 2);
  const xs = out.map(c => c.x).sort((a, b) => a - b);
  assert.ok(Math.abs(xs[0] + 3) < 1e-9 && Math.abs(xs[1] - 4) < 1e-9, JSON.stringify(xs));
  assert.ok(out.every(c => Math.abs(c.ny - 1) < 1e-9), 'normal from A up to B');
});

test('shapes: an L piece turned four times comes back; its centre of mass is the middle of its cells', () => {
  const k = data.kinds.lhome, s0 = shapeOf(k, data.cell, 0), s4 = shapeOf(k, data.cell, 4), s1 = shapeOf(k, data.cell, 1);
  assert.deepEqual(s0.cells, s4.cells); assert.notDeepEqual(s0.cells, s1.cells);
  const sum = s0.cellsLocal.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  assert.ok(Math.abs(sum[0]) < 1e-9 && Math.abs(sum[1]) < 1e-9);
});

test('a piece dropped over the slab lands, sets and joins the ground through the slab', () => {
  const sim = createSim(opts('plain', 7));
  let set = null;
  for (let i = 0; i < 60 * 30 && !set; i++) {
    const h = sim.hook();
    if (h.piece && h.phase === 'ready' && Math.abs(h.x) < 0.5 && !sim.log.length) sim.act('drop');
    for (const e of sim.step()) if (e.type === 'set') set = e;
  }
  assert.ok(set, 'it set');
  const p = sim.state.pieces.get(set.pieces[0]);
  assert.ok(Math.abs(p.pose.y - (1.4 + p.h / 2)) < 0.2, `rests on the 1.4 m slab (y ${p.pose.y})`);
  assert.ok(sim.bonds().some(b => b.b === p.id && b.a === 1), 'joined to the slab');
});

test('wind that is too much for a joint breaks it, and what it held comes off', () => {
  // weak mortar and a gale: the first piece on the slab is torn off
  const sim = createSim({ ...opts('plain', 3), tuning: { ...tuning, jointTension: 2, jointShear: 20, windScale: 0.4 } });
  const seen = new Set();
  for (let i = 0; i < 60 * 40 && !sim.result && !seen.has('detach'); i++) {
    const h = sim.hook();
    if (h.piece && h.phase === 'ready' && !sim.log.length && Math.abs(h.x) < 0.6) sim.act('drop');
    for (const e of sim.step()) seen.add(e.type);
  }
  assert.ok(seen.has('set'), 'it set first'); assert.ok(seen.has('break'), 'a joint broke'); assert.ok(seen.has('detach'), 'the piece came off');
  // and with the real numbers the same drop holds
  const ok = createSim(opts('plain', 3)), seen2 = new Set();
  for (let i = 0; i < 60 * 30; i++) { const h = ok.hook(); if (h.piece && h.phase === 'ready' && !ok.log.length && Math.abs(h.x) < 0.6) ok.act('drop'); for (const e of ok.step()) seen2.add(e.type); }
  assert.ok(seen2.has('set') && !seen2.has('break'));
});

test('determinism: the same seed and drop log give the same tower, every bit, twice and in a worker', async () => {
  // a real run by the bot, its log kept
  const { log, sim } = playRun({ levelId: 'plain', seed: 11, maxSeconds: 160 });
  assert.ok(log.length >= 6, `the bot dropped (${log.length})`);
  const until = sim.state.tick;
  const run = () => { const s = createSim(opts('plain', 11)), by = new Map(); for (const [t, c] of log) by.set(t, [...(by.get(t) || []), c]); const names = { d: 'drop', t: 'turn', f: 'finish' }; while (s.state.tick < until && !s.result) { for (const c of by.get(s.state.tick) || []) s.act(names[c]); s.step(); } return s.hash(); };
  const h0 = sim.hash(), h1 = run(), h2 = run();
  assert.equal(h1, h0, 'replaying the log gives the bot\'s tower'); assert.equal(h2, h1, 'twice');
  const inWorker = await new Promise((resolve, reject) => {
    const w = new Worker(new URL('./replay-worker.mjs', import.meta.url), { workerData: { level: 'plain', seed: 11, log, until } });
    w.once('message', resolve); w.once('error', reject);
  });
  assert.equal(inWorker, h1, 'a worker thread gets the same bits');
  // and a different log gives a different tower
  const other = log.map(([t, c], i) => (i === 2 ? [t + 7, c] : [t, c]));
  const s3 = replay(opts('plain', 11), other, { maxTicks: until });
  assert.notEqual(s3.hash(), h1);
});

test('a whole run ends with a result whose points add up', () => {
  const { result } = playRun({ levelId: 'plain', seed: 5 });
  assert.ok(result, 'the run ended');
  const sum = result.score.parts.reduce((n, p) => n + p.points, 0);
  assert.equal(result.points, Math.max(0, sum));
  assert.ok(result.height >= 0 && result.pop >= 0 && result.damage >= 0);
  assert.ok(result.dropped <= book.levels[0].pieces);
});

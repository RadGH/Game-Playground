// Expansion 1 M1, CPU Fairgoers: every minigame is playable with CPUs, and the CPUs are beatable. Each game is played
// headless (js/sim/cpu.js simulateGame, the same driver a room uses) by a Normal "reference" player against CPUs at
// each skill. Family should rarely beat the reference, Tricky should beat it more often than not — and never always.
// tools/cpu-bench.mjs prints the same numbers per game (`node tools/cpu-bench.mjs <id> --seeds 20`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../js/games/index.js';
import { CPUS, hasCpu, simulateGame } from '../js/sim/cpu.js';
import { benchGame } from '../tools/cpu-bench.mjs';

const SEEDS = 10;
const ids = Object.keys(CPUS);
const bench = new Map();
const get = id => { if (!bench.has(id)) bench.set(id, benchGame(id, { seeds: SEEDS, players: 2 })); return bench.get(id); };

test('every minigame has a CPU (or says in its meta that it cannot have one)', () => {
  const missing = Object.keys(GAMES).filter(id => !CPUS[id] && GAMES[id].meta.cpu !== false);
  assert.deepEqual(missing, [], `no js/games/<id>/cpu.js: ${missing.join(', ')}`);
  for (const id of Object.keys(GAMES)) if (GAMES[id].meta.cpu === false) assert.equal(hasCpu(id), false);
});

for (const id of ids) test(`${id}: CPUs play it to the end without errors, at every skill, at every table size`, () => {
  const m = GAMES[id].meta, errs = [];
  for (const n of [...new Set([Math.max(1, m.min), Math.min(4, m.max)])]) {
    for (const skill of ['family', 'tricky']) {
      const r = simulateGame({ id, seats: Array.from({ length: n }, () => ({ skill })), seed: 31 + n, log: (k, d) => errs.push(d.msg) });
      assert.deepEqual(r.result.order.flat().sort(), r.pids.slice().sort(), `${n} ${skill}: everyone placed once`);
    }
  }
  const b = get(id);
  assert.deepEqual([...new Set([...errs, ...b.errors])], [], 'no CPU threw');
  if (b.coop) return;
  const { family, normal, tricky } = b.rows;
  assert.ok(family.win <= 0.65, `Family beats the reference too often (${family.win.toFixed(2)})`);
  assert.ok(tricky.win >= family.win - 0.2, `Tricky (${tricky.win.toFixed(2)}) should not lose more than Family (${family.win.toFixed(2)})`);
  assert.ok(Math.max(family.cpu, normal.cpu, tricky.cpu, normal.ref) !== 0 || m.scoring === 'survival', 'somebody scored something');
});

test('overall: Family rarely beats a Normal player, Tricky usually does, and nobody always does', () => {
  const comp = ids.map(get).filter(b => !b.coop);
  const avg = sk => comp.reduce((a, b) => a + b.rows[sk].win, 0) / comp.length;
  const f = avg('family'), n = avg('normal'), t = avg('tricky');
  assert.ok(f <= 0.3, `Family average ${f.toFixed(2)}`);
  assert.ok(n >= 0.3 && n <= 0.7, `Normal average ${n.toFixed(2)}`);
  assert.ok(t >= 0.55 && t <= 0.92, `Tricky average ${t.toFixed(2)}`);
  assert.ok(f < n && n < t, 'skills in order');
  const coop = ids.map(get).filter(b => b.coop);
  if (coop.length) { const s = sk => coop.reduce((a, b) => a + b.rows[sk].success, 0) / coop.length; assert.ok(s('tricky') >= s('family'), `co-op: Tricky teams succeed at least as often as Family (${s('family').toFixed(2)} / ${s('tricky').toFixed(2)})`); }
});

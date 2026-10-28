// M3 survey rules: a thumper pulses every `survey.every` ticks (odd knob) and reveals the shallow deposits whose
// middle its ring reaches — only those; a drill stood on a revealed deposit drills it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, run, put } from './m3-helpers.js';

test('a thumper reveals only the deposits inside its radius (odd knob: every 137 ticks, r 51)', () => {
  const sim = flat({ size: 768, hq: [384, 384], edit: (d) => { const t = d.buildings.list.find((b) => b.id === 'thumper'); t.survey.every = 137; t.survey.r = 51; } });
  for (const d of sim.ents.list('deposit')) sim.ents.remove(d.id);
  const mk = (x, y) => sim.ents.add('deposit', { type: 'deposit', res: 'copper_ore', layer: 'shallow', cx: x, cy: y, r: 10, amt: 5000, known: false, x: x * 256, y: y * 256 });
  const T = [384 + 120, 384];
  const inside = mk(T[0] + 50, T[1]), edge = mk(T[0], T[1] + 52), far = mk(T[0] - 90, T[1] + 40);
  const th = put(sim, 'thumper', T[0], T[1], { instant: true });
  sim.drainEvents();
  run(sim, 137 * 3 + 2);
  const pulses = sim.drainEvents().filter((e) => e.e === 'pulse' && e.id === th.id);
  assert.equal(pulses.length, 3, 'three pulses in 3 x 137 ticks');
  assert.ok(pulses.every((p, i) => i === 0 || p.tick - pulses[i - 1].tick === 137), 'every 137 ticks');
  assert.equal(inside.known, true, 'inside the ring: found');
  assert.equal(edge.known, false, 'just outside (52 > 51): not found');
  assert.equal(far.known, false, 'far: not found');
});

test('a drill on a known deposit drills the deposit (needs power)', () => {
  const sim = flat({ size: 768, hq: [384, 384], stock: { timber: 100 } });
  for (const d of sim.ents.list('deposit')) sim.ents.remove(d.id);
  const dep = sim.ents.add('deposit', { type: 'deposit', res: 'copper_ore', layer: 'shallow', cx: 520, cy: 384, r: 12, amt: 400, known: true, x: 520 * 256, y: 384 * 256 });
  sim.unlocked.add('drill');
  assert.ok(sim.buildings.canPlace('drill', 520, 384, { free: true }).ok);
  const dr = put(sim, 'drill', 520, 384, { instant: true });
  assert.equal(dr.recipe, 'drill_copper');
  dr.keep = { copper_ore: null };
  run(sim, 6000);
  assert.ok(dep.amt < 400, `the deposit went down (${dep.amt})`);
  assert.equal(400 - dep.amt, sim.produced.copper_ore, 'every unit drilled came out of the deposit record');
});

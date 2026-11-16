// A region you're not playing keeps earning at its last rates into its own stockpile — no growth, no attacks, no
// ships (their timers are frozen) — and "while you were away" adds it up in plain words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { awayTick, awayCatchUp, awaySummary, clearAway } from '../js/sim/away.js';
import { ensureShips } from '../js/sim/ships.js';
import { ensureThreat } from '../js/sim/nests.js';
import { hasLongDecimal } from '../../../shared/format.js';

test('away: money at the away share, materials at full rate, nothing grows, timers frozen', () => {
  freshTuning();
  const { r } = startCity({ comms: true });
  r.rates.money = 100; r.rates.metal = 3.3; r.rates.steel = 0.5; r.rates.stone = 0;
  const s = ensureShips(r), t = ensureThreat(r);
  const m0 = r.money, lots = r.lots.length, people = r.people.total, ship0 = s.nextDay, swarm0 = t.nextSwarm, day0 = r.day;
  s.passing.push({ id: 99, kind: 'settlers', leaves: r.day + 5 });
  const got = awayTick(r, 30);
  assert.equal(got.credits, 100 * 30 * T.awayShare);
  assert.equal(r.money, m0 + 100 * 30 * T.awayShare);
  assert.ok(Math.abs(r.stock.metal - 99) < 1e-9); assert.ok(Math.abs(r.stock.steel - 15) < 1e-9);
  assert.equal(r.stock.stone, 0);
  assert.equal(r.lots.length, lots); assert.equal(r.people.total, people);
  assert.equal(r.day, day0 + 30);
  assert.equal(s.nextDay - ship0, 30, 'the next ship is still the same distance away');
  assert.equal(t.nextSwarm - swarm0, 30, 'no swarm built up while away');
  assert.equal(s.passing.length, 0, 'ships overhead flew on');
});

test('a losing city pays its bills while away but never sinks past the shutdown line', () => {
  freshTuning();
  const { r } = startCity();
  r.money = 1000; r.rates.money = -200;
  awayTick(r, 100);
  assert.equal(r.money, T.debtShutdown);
  awayTick(r, 100); assert.equal(r.money, T.debtShutdown);
});

test('"while you were away" in plain words, and catch-up from real time is capped', () => {
  freshTuning();
  const { r } = startCity();
  assert.equal(awaySummary(r), null);
  r.rates.money = 33.333; r.rates.crystal = 1.2345;
  awayCatchUp(r, 10 * 24 * 3600);   // ten real days away
  const s = awaySummary(r);
  assert.equal(s.days, T.awayMaxDays);
  for (const line of s.lines) assert.ok(!hasLongDecimal(line), line);
  assert.match(s.lines.join(' '), /earned [\d,]+ credits/);
  assert.match(s.lines.join(' '), /Crystal/);
  clearAway(r); assert.equal(awaySummary(r), null);
  // an unfounded region does nothing
  const r2 = startCity().r; r2.founded = false; assert.equal(awayTick(r2, 10).days, 0);
});

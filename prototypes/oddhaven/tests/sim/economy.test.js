import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, problems, loadData, sum } from './helpers.js';
import { withKnobs } from '../../js/sim/data.js';

for (const seed of [1, 2, 3]) {
  test(`sixty days on autopilot, seed ${seed}: every household solvent, by earning, not by hand-outs`, () => {
    const sim = newSim(seed), c = sim.context;
    let low = Infinity;
    for (let i = 0; i < ticksFor(sim, 60); i++) {
      sim.tick(); sim.drainEvents();
      if (i % 800 === 0) for (const h of sim.state.households) low = Math.min(low, h.money);
    }
    assert.ok(low >= 0);
    assert.deepEqual(problems(sim), []);
    for (const h of sim.state.households.filter(x => x.members.length)) {
      assert.equal(h.hardship || 0, 0, `household ${h.id} needed help`);
      assert.ok(h.money > h.bill, `household ${h.id} ends with ${h.money} against a bill of ${h.bill}`);
    }
    assert.equal(sim.state.stats.billsRun, Math.floor(60 / c.k.economy.billsEveryDays));
  });
}

test('rule 4 holds even when the numbers are cruel: huge bills never push a household below zero', () => {
  const data = withKnobs(loadData(), { economy: { billsBase: 5000, billsMaxIncomeShare: 50, startMoneyMin: 0, startMoneyMax: 1 } });
  const sim = newSim(2, data);
  for (let i = 0; i < ticksFor(sim, 7); i++) { sim.tick(); sim.drainEvents(); if (i % 400 === 0) assert.deepEqual(problems(sim).filter(x => /debt|books/.test(x)), []); }
  assert.ok(sim.state.households.some(h => h.hardship > 0), 'the safety net was needed here');
  assert.ok(sim.state.log.some(e => e.kind === 'hardship'), 'and it is on the record');
});

test('rent is set against income, so no home is unaffordable from day one', () => {
  const sim = newSim(1), c = sim.context;
  for (const h of sim.state.households) {
    let income = 0;
    for (const m of h.members) {
      const p = sim.state.people[m];
      if (p.retired) income += c.k.economy.pensionPerCycle;
      else { const j = c.jobById[p.job], [a, b] = j.shifts[p.shift], [on, off] = j.days; income += ((b - a + 24) % 24) * j.payPerHour * c.k.economy.billsEveryDays * on / (on + off); }
    }
    assert.ok(h.bill <= income * c.k.economy.billsMaxIncomeShare + 1, `household ${h.id}: ${h.bill} of ${income}`);
    assert.ok(h.bill > 0);
  }
});

test('pay lands at the end of a shift, not during it, and matches hours times rate', () => {
  const sim = newSim(1), c = sim.context;
  run(sim, c.clock.ticks(5 * 60));
  const p = sim.state.people.find(x => x.act?.a === 'work' && !c.jobById[x.job].fallback);
  const h = sim.state.households[p.household], act = p.act, paid = h.ledger.pay || 0;
  assert.ok(act);
  // Only this person's shift matters: watch their own shift counter.
  const shifts = p.shifts, hours = c.clock.hours(act.until - act.start);
  while (sim.t < act.until - 1) { sim.tick(); assert.equal(p.shifts, shifts); }
  sim.tick(); sim.tick();
  assert.equal(p.shifts, shifts + 1);
  assert.ok((h.ledger.pay || 0) >= paid + Math.round(hours * c.jobById[p.job].payPerHour) - 1);
});

test('bills come round every three game days at midnight', () => {
  const sim = newSim(1), c = sim.context;
  let days = [];
  for (let i = 0; i < ticksFor(sim, 10); i++) {
    sim.tick();
    for (const e of sim.drainEvents()) if (e.kind === 'bills') days.push([c.clock.day(e.t), Math.round(c.clock.minute(e.t))]);
  }
  assert.deepEqual(days, [[3, 0], [6, 0], [9, 0]]);
});

test('pensions arrive with the bills', () => {
  const sim = newSim(1), retired = sim.state.people.find(p => p.retired);
  run(sim, ticksFor(sim, 3));
  assert.ok(sim.state.households[retired.household].ledger.pension > 0);
});

test('a long career climbs ranks and pay follows; a promotion is logged', () => {
  const data = withKnobs(loadData(), { economy: { rankXpStep: 20 } });
  const sim = newSim(1, data), c = sim.context;
  run(sim, ticksFor(sim, 8));
  const up = sim.state.log.find(e => e.kind === 'promoted');
  assert.ok(up);
  assert.ok(Math.max(...sim.state.people.map(p => Math.max(0, ...Object.values(p.xp)))) >= 20);
  assert.ok(c.jobById[up.job]);
});

test('the money in town is all accounted for', () => {
  const sim = newSim(7);
  run(sim, ticksFor(sim, 5));
  const h = sim.state.households;
  assert.equal(sum(h.map(x => x.money)), sum(h.map(x => x.start)) + sum(h.map(x => sum(Object.values(x.ledger)))));
});

test('wants wait for the bills: with no spare money nobody eats out', () => {
  const data = withKnobs(loadData(), { economy: { spendCushion: 1e9 } });
  const sim = newSim(1, data);
  run(sim, ticksFor(sim, 2));
  assert.equal(sim.state.households.filter(h => h.ledger.treats).length, 0);
});

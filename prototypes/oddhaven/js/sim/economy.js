// Money. Every coin moves through earn() or charge(), which write the ledger, so the books can be checked: each
// household's money = what it started with + its ledger. Rule 4: nothing can take a household below zero. A charge it
// cannot meet is covered by a hardship grant, which is logged, because a working town should never need one.

import { log } from './log.js';
import { rand } from './rng.js';
import { addMoodlet } from './needs.js';

export function earn(c, h, amount, reason) {
  const a = Math.round(amount);
  if (a <= 0) return;
  h.money += a;
  h.ledger[reason] = (h.ledger[reason] || 0) + a;
}

/** A charge that must be met (bills, invoices, meals). */
export function charge(c, h, amount, reason) {
  const a = Math.round(amount);
  if (a <= 0) return;
  if (h.money < a) {
    const gap = a - h.money;
    earn(c, h, gap, 'hardship');
    h.hardship = (h.hardship || 0) + 1;
    log(c, 'hardship', { household: h.id, amount: gap, reason });
  }
  h.money -= a;
  h.ledger[reason] = (h.ledger[reason] || 0) - a;
}

/** Spending on a want: only with money to spare after the next bill. */
export const canSpend = (c, h, amount) => h.money >= amount + h.bill + c.k.economy.spendCushion;

export const payRate = (c, job, p) => job.payPerHour * (1 + c.k.economy.rankPayStep * rankOf(c, p, job));
export const rankOf = (c, p, job) => Math.floor((p.xp[job.skill] || 0) / c.k.economy.rankXpStep);

/** Expected earnings of a household in one billing cycle: rent is set against this, so no home is unaffordable. */
export function expectedIncome(c, h) {
  const cycle = c.k.economy.billsEveryDays;
  let total = 0;
  for (const id of h.members) {
    const p = c.s.people[id];
    if (p.job) {
      const job = c.jobById[p.job], [a, b] = job.shifts[p.shift], [on, off] = job.days;
      total += ((b - a + 24) % 24) * job.payPerHour * cycle * on / (on + off);
    } else if (p.retired) total += c.k.economy.pensionPerCycle;
  }
  return total;
}

export function setBill(c, h) {
  const e = c.k.economy, place = c.places[h.home];
  const asked = e.billsBase + place.rent + e.billsPerPerson * h.members.length;
  h.bill = Math.round(Math.min(asked, e.billsMaxIncomeShare * expectedIncome(c, h)));
}

/** End of a shift: pay for the time actually on the job, grow the skill, and run the job's abstract result. */
export function payShift(c, p, job, ticks) {
  const hours = c.clock.hours(ticks);
  if (hours <= 0) return;
  const h = c.s.households[p.household];
  earn(c, h, hours * payRate(c, job, p), 'pay');
  p.shifts++;
  const before = rankOf(c, p, job);
  p.xp[job.skill] = (p.xp[job.skill] || 0) + hours * c.k.economy.rankXpPerHour;
  const after = rankOf(c, p, job);
  if (after > before) { log(c, 'promoted', { who: p.id, job: job.id, rank: after }); addMoodlet(c, p, 'promoted', 0.15, 24); }
  const a = job.abstract;
  c.s.output[a.good] = (c.s.output[a.good] || 0) + a.outputPerHour * hours;
  if (rand(c.s) < a.risk * hours) { log(c, 'mishap', { who: p.id, job: job.id }); addMoodlet(c, p, 'mishap', -0.08, 8); }
}

/** Bills and pensions, every few days at midnight. */
export function runBills(c) {
  let total = 0, count = 0;
  for (const h of c.s.households) {
    for (const id of h.members) if (c.s.people[id].retired) earn(c, h, c.k.economy.pensionPerCycle, 'pension');
    charge(c, h, h.bill, 'bills');
    total += h.bill; count++;
  }
  log(c, 'bills', { households: count, total });
}

// R8: the road to the next age (js/sim/ageplan.js) — the plan's numbers are the sim's own, and its moves do what they say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim/sim.js';
import { snapshotOf, saveState, loadState } from '../js/sim/state.js';
import { agePlan, span, monthName } from '../js/sim/ageplan.js';
import { loadData, loadTuning } from './setup.mjs';
import { twoTowns, railBetween } from '../tools/two-towns.mjs';

test('span and month names read like a person wrote them', () => {
  assert.equal(span(1), '1 month'); assert.equal(span(12), '1 year'); assert.equal(span(40), '3 years 4 months'); assert.equal(span(0), '0 months');
  assert.equal(monthName({ day: 0, _T: { startYear: 2026 } }, 14), 'Mar 2027');
});

test('the age plan: dates either way, and every move says what it adds', () => {
  const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed: 3, kind: 'valley' } });
  const S = sim.S, T = S._T, { A, B } = twoTowns(sim);
  for (let d = 0; d < 720; d++) { sim.day(); sim.changes(); }
  let P = agePlan(S, 'p1');
  assert.equal(P.next.name, 'Smart Age');
  assert.equal(P.rate, S.researchMonth);
  assert.equal(P.byCalendar, Math.ceil(((2045 - T.startYear) * 360 - S.day) / 30));
  assert.equal(P.months, Math.min(P.byCalendar, P.byResearch));
  // two towns with no line between them: the plan offers the rail link, with a number
  const rail = P.moves.find(m => m.id === 'rail');
  assert.ok(rail && rail.add > 0 && rail.ok, 'a rail link is offered');
  assert.ok(P.moves.every(m => Number.isFinite(m.add) && m.sooner >= 0 && m.months <= P.months));
  // the moves are best first among those open now
  const open = P.moves.filter(m => m.ok); for (let k = 1; k < open.length; k++) assert.ok(open[k - 1].sooner >= open[k].sooner);
  // build the line: the real research rises by at least what the plan promised from the link alone
  const before = S.researchMonth;
  S.players.p1.money += 300000;
  assert.ok(railBetween(sim, A, B).every(r => r[1]), 'the line is built');
  for (let k = 0; k < 62; k++) { sim.day(); sim.changes(); }
  assert.ok(S.researchMonth - before >= rail.add * 0.6, `the link added ${S.researchMonth - before}, the plan said about ${rail.add}`);
  P = agePlan(S, 'p1');
  assert.ok(!P.moves.some(m => m.id === 'rail'), 'the pair is linked: the move is gone');
  // a lab: the plan's +N is exactly what the sim pays once it stands
  const lab = P.moves.find(m => m.id === 'lab');
  assert.ok(lab, 'a lab is on the list'); assert.equal(lab.add, T.researchPerLab);
  if (lab.needs === 'reach') assert.ok(S.towns[lab.town].reach < lab.reach);
  // the mission board's research counts when the page passes it
  assert.ok(agePlan(S, 'p1', { missions: 75 }).moves.some(m => m.id === 'missions' && m.add === 75));
  // the snapshot and a save carry the month's numbers (a loaded region knew no grids or research rate until payday)
  const snap = snapshotOf(S);
  assert.ok(snap.grids.length && snap.researchMonth === S.researchMonth && snap.budget.p1);
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(JSON.parse(JSON.stringify(saveState(S)))) });
  assert.equal(agePlan(again.S, 'p1').rate, P.rate);
});

test('the last age has no plan, and a region with no town has no moves', () => {
  const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed: 3, kind: 'valley' } });
  const P = agePlan(sim.S, 'p1');
  assert.equal(P.moves.length, 0); assert.equal(P.first, 'calendar'); assert.equal(P.byResearch, Infinity);
  sim.S.age = 3;
  assert.equal(agePlan(sim.S, 'p1'), null);
});

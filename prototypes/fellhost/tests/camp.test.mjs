// F1.6: making camp — the wounded heal faster than on the road, time passes, the camp window's numbers add up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';
import { newCompany, healDay, dailyWages } from '../js/sim/company.js';
import { campHeal, campSummary, daysToHeal } from '../js/sim/camp.js';

const hurt = T => { const c = newCompany({ T }); c.roster = { militia: { n: 60, wounded: 40, xp: 0 }, bowman: { n: 20, wounded: 10, xp: 30 } }; return c; };

test('a day in camp heals more wounded than a day on the road', async () => {
  const { T } = await setup();
  const road = hurt(T), camp = hurt(T);
  const r = healDay(road, T);
  let k = 0; for (let h = 0; h < 24; h++) k += campHeal(camp, 1, T);
  k += healDay(camp, T);
  assert.ok(k > r, `camp healed ${k}, the road ${r}`);
  assert.ok(T.campHealPerDay > T.healPerDay);
});

test('camp healing in small steps adds up (fractions carried, never lost): close to one long rest, a little less as the wounded thin out', async () => {
  const { T } = await setup();
  const a = hurt(T), b = hurt(T);
  let ka = 0; for (let k = 0; k < 96; k++) ka += campHeal(a, 0.25, T);
  const kb = campHeal(b, 24, T);
  assert.ok(ka >= kb * 0.75 && ka <= kb, `${ka} vs ${kb}`);
  assert.ok(ka > 0);
});

test('the camp summary: rows, wages a day, wounded, days until everyone is fit', async () => {
  const { T, troops } = await setup();
  const c = hurt(T);
  const s = campSummary(c, troops, T);
  assert.equal(s.rows.length, 2);
  assert.equal(s.wages, dailyWages(c, troops));
  assert.equal(s.wounded, 50);
  assert.ok(s.days >= 2 && s.days === daysToHeal(c, T));
  c.roster.militia.wounded = 0; c.roster.bowman.wounded = 0;
  assert.equal(daysToHeal(c, T), 0);
});

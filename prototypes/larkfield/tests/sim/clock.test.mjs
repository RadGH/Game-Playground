// B1 — the clock, the bed, passing out, energy and the overnight order (PLAN §2.1, §2.2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, nextDay, isPaused, clockText, secondsPerGameHour, dayStartMinute, passOutMinute, bedRule, passOutWake, absDay, clockOfAbsDay, weekdayOf } from '../../js/sim/clock.js';
import { spend, sleepRefill, nap, passOutEnergy, rest, actionTimeMul, walkMul, maxEnergy, warmStart } from '../../js/sim/energy.js';
import { STEPS, runOvernight } from '../../js/sim/overnight.js';
import { data, withTune } from './helpers.mjs';

const c0 = { year: 1, season: 'spring', day: 1, minute: 360 };

test('the day runs 06:00 → 02:00 at 48 s a game hour (16 real minutes) and stops at 02:00', () => {
  assert.equal(dayStartMinute(data), 360); assert.equal(passOutMinute(data), 1560);
  let c = c0, out, t = 0;
  while (!(out = advance(c, 1, data)).passOut) { c = out.clock; t++; if (t > 5000) break; }
  assert.equal(t + 1, 16 * 60);                                          // 960 real seconds
  assert.equal(out.clock.minute, 1560);
  assert.equal(advance({ ...c0, minute: 1559 }, 999, data).clock.minute, 1560);   // never past 02:00
});

test('the 12 / 16 / 20-minute settings', () => {
  for (const m of [12, 16, 20]) {
    let c = c0, secs = 0;
    while (!advance(c, 1, data, { dayMinutes: m }).passOut) { c = advance(c, 1, data, { dayMinutes: m }).clock; secs++; }
    assert.equal(secs + 1, m * 60, `${m} minutes`);
  }
  assert.equal(secondsPerGameHour(data, 7), secondsPerGameHour(data));    // not a setting → tuned speed
  // rule 32: the tuned speed is read
  assert.equal(advance(c0, 30, withTune(data, 'cal.realSecondsPerGameHour', 30)).clock.minute, 420);
  assert.equal(advance(c0, 30, withTune(data, 'cal.dayStartHour', 5)).clock.minute, 397.5);
  assert.equal(passOutMinute(withTune(data, 'cal.passOutHour', 3)), 1620);
});

test('rollover: day → season → year; every season starts on a Monday', () => {
  let c = { year: 1, season: 'spring', day: 28, minute: 1500 };
  c = nextDay(c, data); assert.deepEqual(c, { year: 1, season: 'summer', day: 1, minute: 360 });
  assert.equal(weekdayOf(c.day), 'mon');
  c = nextDay({ year: 1, season: 'winter', day: 28, minute: 900 }, data); assert.deepEqual(c, { year: 2, season: 'spring', day: 1, minute: 360 });
  for (let n = 0; n < 300; n += 7) assert.deepEqual(absDay(clockOfAbsDay(n, data), data), n);
  assert.equal(absDay({ year: 2, season: 'spring', day: 1 }, data), 112);
  assert.equal(clockText(365), '06:00'); assert.equal(clockText(1449), '00:00'); assert.equal(clockText(1530), '01:30'); assert.equal(clockText(779), '12:50');
});

test('pause rules: solo pauses in any window; co-op only when everyone is in one; fishing / driving never pause', () => {
  assert.equal(isPaused([{ ui: null }]), false);
  for (const ui of ['menu', 'dialog', 'shop', 'map', 'hidden']) assert.equal(isPaused([{ ui }]), true, ui);
  for (const ui of ['fishing', 'driving', 'cooking']) assert.equal(isPaused([{ ui }]), false, ui);
  assert.equal(isPaused([{ ui: 'menu' }, { ui: null }], { coop: true, data }), false);
  assert.equal(isPaused([{ ui: 'menu' }, { ui: 'shop' }], { coop: true, data }), true);
  assert.equal(isPaused([{ ui: 'menu' }, { ui: null, here: false }], { coop: true, data }), true);   // away friends don't count
  assert.equal(isPaused([{ ui: 'menu' }, { ui: 'menu' }], { coop: true, data: withTune(data, 'coop.pauseWhenAllInMenus', 0) }), false);
  assert.equal(isPaused([{ ui: null }, { ui: null }], { coop: true, cutscene: true, data }), true);
});

test('bed: nap before 18:00, full refill before midnight, −10 a half hour after', () => {
  const p = { energy: 20, skills: {} };
  assert.deepEqual([bedRule(17 * 60, data).canSleep, bedRule(17 * 60, data).nap], [false, true]);
  assert.equal(bedRule(18 * 60, data).canSleep, true);
  assert.equal(sleepRefill(p, 23 * 60, data), 100);
  assert.equal(sleepRefill(p, 1440, data), 100);
  assert.equal(sleepRefill(p, 1440 + 30, data), 90);
  assert.equal(sleepRefill(p, 1440 + 31, data), 80);
  assert.equal(sleepRefill(p, 1440 + 90, data), 70);
  assert.equal(sleepRefill(p, 1440 + 90, withTune(data, 'energy.lateBedPenaltyPerHalfHour', 5)), 85);
  nap(p, data); assert.equal(p.energy, 40);
  nap(p, withTune(data, 'energy.napEnergy', 7)); assert.equal(p.energy, 47);
});

test('pass out at 02:00 → wake at 07:00 with 60 % energy', () => {
  assert.equal(passOutWake(data).minute, 420); assert.equal(passOutWake(data).energyPct, 60);
  assert.equal(passOutEnergy({ skills: {} }, data), 60);
  assert.equal(passOutEnergy({ skills: {} }, withTune(data, 'day.passOutEnergyPct', 35)), 35);
  assert.equal(passOutWake(withTune(data, 'day.passOutWakeHour', 8)).minute, 480);
});

test('energy: soft bar, tired at 0 slows but never blocks; bonuses', () => {
  const p = { energy: 3, skills: {} };
  spend(p, 5, data); assert.equal(p.energy, 0); assert.equal(p.tired, true);
  assert.equal(actionTimeMul(p, data), 1.6); assert.equal(walkMul(p, data), 0.85);
  assert.equal(actionTimeMul(p, withTune(data, 'energy.tiredActionTime', 2.5)), 2.5);
  assert.equal(walkMul(p, withTune(data, 'energy.tiredWalk', 0.5)), 0.5);
  rest(p, 30, data); assert.equal(p.energy, 3); assert.equal(p.tired, false);
  rest(p, 20, withTune(data, 'energy.benchPer10Min', 4)); assert.equal(p.energy, 11);
  assert.equal(actionTimeMul(p, data), 1);
  assert.equal(maxEnergy({ skills: { farming: { level: 10 }, cooking: { level: 5 } } }, data), 106);
  assert.equal(maxEnergy({ skills: {} }, withTune(data, 'energy.max', 150)), 150);
  const w = { energy: 100, skills: {} }; warmStart(w, data); assert.equal(w.max, 120);
  assert.equal(maxEnergy(w, withTune(data, 'energy.warmStartBonus', 5)), 105);
});

test('overnight: 17 steps in the PLAN order; missing ones are listed, never reordered', () => {
  assert.equal(STEPS.length, 17);
  assert.deepEqual(STEPS.slice(0, 5), ['lock', 'ship', 'leftovers', 'crops', 'soil']);
  assert.ok(STEPS.indexOf('weather') < STEPS.indexOf('prices') && STEPS.indexOf('save') < STEPS.indexOf('summary') && STEPS.at(-1) === 'morning');
  const seen = [];
  const impl = Object.fromEntries(STEPS.filter(s => s !== 'animals').map(s => [s, () => seen.push(s)]));
  const ctx = {};
  const ran = runOvernight(ctx, impl);
  assert.deepEqual(ran, seen); assert.deepEqual(ctx.skipped, ['animals']);
  assert.deepEqual(ran, STEPS.filter(s => s !== 'animals'));
});

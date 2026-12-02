// Larkfield — the calendar and the day's clock (PLAN §2.1, G1). PURE: no DOM, no Date.now; every number from
// data/tuning.json through tune(), read each time it is used (game-standards §12.3).
//
// A day runs 06:00 → 02:00 (20 game hours). `minute` counts from midnight of the day's own date and goes past 1440:
// 360 = 06:00, 1440 = 00:00 (midnight), 1560 = 02:00 the next morning (pass out).
//
//   clock state (in the save): { year, season, day, minute }
//   dayStartMinute(data) / passOutMinute(data)        360 / 1560 from cal.dayStartHour / cal.passOutHour
//   secondsPerGameHour(data, dayMinutes?)             real seconds per game hour (the 12 / 16 / 20-minute setting)
//   advance(clock, dt, data, { paused, dayMinutes })  → { clock, passOut } (dt real seconds; stops at 02:00)
//   nextDay(clock, data)                              → the next morning's clock (calendar rollover)
//   isPaused(players, { coop, cutscene, data })       the pause rules: solo = any window; co-op = everyone in one
//   dayOfYear(clock, data) / absDay(clock, data)      0-based day in the year / since the farm began
//   clockText(minute) / weekdayOf(day)                "06:00" in 10-minute steps / 'mon'..'sun'
//   bedRule(minute, data)                             what the bed offers now: { canSleep, nap, lateHalfHours }
import { SEASONS } from './rng.js';

export const WEEKDAYS = Object.freeze(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

/** A tuning number from data.tuning (the raw file), with a fallback while a key is missing. */
export function tune(data, key, fallback) {
  const e = data?.tuning?.[key];
  return e && typeof e === 'object' && 'value' in e ? e.value : fallback;
}

export const weekdayOf = day => WEEKDAYS[(day - 1) % 7];   // day 1 of every season is a Monday (G1)
export const dayStartMinute = data => tune(data, 'cal.dayStartHour', 6) * 60;
export const passOutMinute = data => (24 + tune(data, 'cal.passOutHour', 2)) * 60;
export const daysPerSeason = data => tune(data, 'cal.daysPerSeason', 28);

/** The solo day-length setting (12 / 16 / 20 real minutes a day) → real seconds per game hour; null = the tuned speed. */
export const DAY_LENGTHS = Object.freeze([12, 16, 20]);
export function secondsPerGameHour(data, dayMinutes = null) {
  if (dayMinutes && DAY_LENGTHS.includes(dayMinutes)) {
    const hours = (passOutMinute(data) - dayStartMinute(data)) / 60;      // 20 game hours a day
    return (dayMinutes * 60) / hours;
  }
  return tune(data, 'cal.realSecondsPerGameHour', 48);
}

/** Advance the clock by dt real seconds. Never runs past 02:00: `passOut` says the day must end now. */
export function advance(clock, dt, data, { paused = false, dayMinutes = null } = {}) {
  const end = passOutMinute(data);
  if (paused || dt <= 0) return { clock: { ...clock }, passOut: clock.minute >= end };
  const minute = Math.min(end, clock.minute + (dt * 60) / secondsPerGameHour(data, dayMinutes));
  return { clock: { ...clock, minute }, passOut: minute >= end };
}

/** The next morning (06:00), with the season / year rolling over. */
export function nextDay(clock, data) {
  let { year, season, day } = clock;
  day++;
  if (day > daysPerSeason(data)) {
    day = 1;
    const i = SEASONS.indexOf(season);
    season = SEASONS[(i + 1) % 4];
    if (i === 3) year++;
  }
  return { year, season, day, minute: dayStartMinute(data) };
}

export const dayOfYear = (clock, data) => SEASONS.indexOf(clock.season) * daysPerSeason(data) + clock.day - 1;
export const absDay = (clock, data) => (clock.year - 1) * 4 * daysPerSeason(data) + dayOfYear(clock, data);
/** The clock of an absolute day index (inverse of absDay). */
export function clockOfAbsDay(n, data, minute = dayStartMinute(data)) {
  const per = daysPerSeason(data), y = Math.floor(n / (4 * per)), r = n - y * 4 * per;
  return { year: y + 1, season: SEASONS[Math.floor(r / per)], day: (r % per) + 1, minute };
}

/** "06:00" — the clock shows 10-minute steps; past midnight wraps ("01:30"). */
export function clockText(minute) {
  const m = Math.floor(minute / 10) * 10, h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// What pauses the clock (§2.1): solo — every menu, dialog, shop, the map and cut-scenes (and a hidden tab); co-op — only
// when every player present is in one (coop.pauseWhenAllInMenus); cut-scenes pause for all. Fishing, driving and cooking
// at the stove never pause.
export const PAUSING = Object.freeze(['menu', 'dialog', 'shop', 'map', 'window', 'summary', 'hidden']);
/** players: [{ ui: null | 'menu' | 'dialog' | 'fishing' | …, here: true }] */
export function isPaused(players, { coop = false, cutscene = false, data = null } = {}) {
  if (cutscene) return true;
  const here = players.filter(p => p && p.here !== false);
  if (!here.length) return true;
  const inWindow = p => PAUSING.includes(p.ui);
  if (!coop) return here.some(inWindow);
  if (!tune(data, 'coop.pauseWhenAllInMenus', 1)) return false;
  return here.every(inWindow);
}

/** What the bed offers at this minute: sleep from 18:00 (before that a nap until 18:00); half hours past midnight. */
export function bedRule(minute, data) {
  const canSleep = minute >= 18 * 60;
  const lateHalfHours = Math.max(0, Math.ceil((minute - 1440) / 30));
  return { canSleep, nap: !canSleep, napUntil: 18 * 60, lateHalfHours };
}

/** Passing out at 02:00: where and how you wake (§2.1). Never costs coins. */
export const passOutWake = data => ({ minute: tune(data, 'day.passOutWakeHour', 7) * 60, energyPct: tune(data, 'day.passOutEnergyPct', 60) });

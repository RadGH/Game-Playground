// Larkfield — energy, a soft bar (PLAN §2.2). PURE. At 0 you are Tired: actions take longer and walking is slower —
// never blocked. Every number from data/tuning.json, read when used.
//
//   maxEnergy(player, data)              energy.max + 2 at levels 5 and 10 of five skills + a warm night's bonus
//   spend(player, n, data)               → { spent, tired } (never below 0; mutates the player record)
//   actionTimeMul(player, data) / walkMul(player, data)
//   sleepRefill(player, minute, data)    bed: full before midnight, max − 10 per half hour past 00:00
//   nap(player, data)                    "Nap until 18:00?" +energy.napEnergy
//   passOutEnergy(player, data)          waking at 07:00 after 02:00: day.passOutEnergyPct of max
//   rest(player, minutes, data)          a bench or a lit stove: +energy.benchPer10Min per 10 game minutes
//   warmStart(player, data)              a warm night: +energy.warmStartBonus to max for the day (§2.7)
import { tune, bedRule, passOutWake } from './clock.js';

const BONUS_SKILLS = ['farming', 'forestry', 'ranching', 'foraging', 'cooking'];

export function maxEnergy(p, data) {
  let m = tune(data, 'energy.max', 100);
  for (const s of BONUS_SKILLS) { const lv = p?.skills?.[s]?.level ?? 0; if (lv >= 5) m += 2; if (lv >= 10) m += 2; }
  const bf = p?.buff?.id ? data?.recipes?._buffs?.[p.buff.id] : null;   // a dish's buff (Hard worker +20 …)
  if (bf?.maxEnergy) m += bf.maxEnergy * (p.buff.double ? 2 : 1);
  if (p?.warm || p?.buff?.id === 'warm_start') m += tune(data, 'energy.warmStartBonus', 20) + (p.warm?.extra || 0);   // Warm start (a dish's buff may replace the shown buff; the bigger bar stays)
  return m;
}

export function spend(p, n, data) {
  const before = p.energy;
  p.max = maxEnergy(p, data);
  p.energy = Math.max(0, Math.round((p.energy - Math.max(0, n)) * 10) / 10);
  p.tired = p.energy <= 0;
  return { spent: before - p.energy, tired: p.tired };
}

export function gain(p, n, data) {
  p.max = maxEnergy(p, data);
  p.energy = Math.min(p.max, Math.round((p.energy + Math.max(0, n)) * 10) / 10);
  p.tired = p.energy <= 0;
  return p.energy;
}

export const actionTimeMul = (p, data) => (p.energy <= 0 ? tune(data, 'energy.tiredActionTime', 1.6) : 1);
export const walkMul = (p, data) => (p.energy <= 0 ? tune(data, 'energy.tiredWalk', 0.85) : 1);

/** Bed at `minute`: before midnight a full refill; after, max − lateBedPenaltyPerHalfHour per half hour past 00:00. */
export function sleepRefill(p, minute, data) {
  const max = maxEnergy(p, data), { lateHalfHours } = bedRule(minute, data);
  return Math.max(1, max - lateHalfHours * tune(data, 'energy.lateBedPenaltyPerHalfHour', 10));
}

export function nap(p, data) { return gain(p, tune(data, 'energy.napEnergy', 20), data); }

export function passOutEnergy(p, data) { return Math.round(maxEnergy(p, data) * passOutWake(data).energyPct / 100); }

export function rest(p, minutes, data) { return gain(p, Math.floor(minutes / 10) * tune(data, 'energy.benchPer10Min', 1), data); }

export function warmStart(p, data, extra = 0) { p.warm = { extra }; if (!p.buff) p.buff = { id: 'warm_start', until: 'day' }; p.max = maxEnergy(p, data); return p.max; }

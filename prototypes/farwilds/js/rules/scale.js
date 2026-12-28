// Far Wilds — monsters of any level. Oathwild's monster numbers are tuned for levels 1-10 (its curve adds about a third
// more health a level, which no hero keeps up with past that); a Far Wilds monster above the tuning's `statLevel` is
// spawned AT that level and then grown a level at a time by the tuning's growth (health, damage, XP) — the flatter
// numbers the owner asked for. Its real level is what it shows and what the XP rules compare. Pure.
//
//   unitScale(T, level)                         → { stat, hp, dmg, xp }
//   spawnScaled(world, T, id, level, at, opts)  → the unit (or null)
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';

export function unitScale(T, level) {
  const stat = Math.max(1, Math.min(Math.round(level), T.statLevel ?? 10)), k = Math.max(0, Math.round(level) - stat);
  // the power is held to 400 steps so the numbers stay finite however far a hero walks
  const p = (g, d) => Math.pow(g ?? d, Math.min(k, 400));
  return { stat, hp: p(T.growHp, 1.085), dmg: p(T.growDmg, 1.05), xp: p(T.growXp, 1.07) };
}

export function spawnScaled(world, T, id, level, at, opts = {}) {
  const U = unitScale(T, level);
  const u = spawnMonster(world, id, U.stat, at, opts);
  if (!u) return null;
  u.level = Math.round(level);
  if (u.xp) u.xp = Math.round(u.xp * U.xp);
  u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * U.hp));
  u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * U.dmg)));
  return u;
}

// Larkfield — skills (PLAN §2.13, G2). PURE. Round 1: XP and levels on the tuning curve (skills.curve: XP to reach
// levels 2..10). Perks, perk choices and their effects land in round 2 (B12); the summary already lists level-ups.
//
//   SKILLS                                   the seven ids
//   skillLevel(xp, data)                     → { level 1..10, into, need }
//   addXp(player, skill, n, data)            → { skill, xp: n, level, from, to } (mutates player.skills)
import { tune } from './clock.js';

export const SKILLS = Object.freeze(['farming', 'forestry', 'ranching', 'fishing', 'foraging', 'cooking', 'trade']);

export function skillLevel(xp, data) {
  const curve = tune(data, 'skills.curve', [100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200]);
  let level = 1;
  for (const need of curve) if (xp >= need) level++;
  const prev = level >= 2 ? curve[level - 2] : 0, next = curve[level - 1];
  return { level, into: xp - prev, need: next != null ? next - prev : 0 };
}

export function addXp(p, skill, n, data) {
  p.skills ||= {};
  const s = (p.skills[skill] ||= { level: 1, xp: 0 });
  const from = s.level;
  s.xp += Math.max(0, Math.round(n));
  s.level = skillLevel(s.xp, data).level;
  return { skill, xp: n, level: s.level, from, to: s.level };
}

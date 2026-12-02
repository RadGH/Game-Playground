// Larkfield — Farm Level (PLAN §2.14). PURE. A level arrives when it has its points AND its earliest day has come.
// Points: coins earned / farm.pointsPerCoins + milestone points (data/milestones.json, once per farm). Round 1 wires the
// coin points and the milestones that fire from round-1 events (first harvest, first sale); the full milestone table
// and the unlock timeline land in round 2 (B12). What the journal shows ("120 / 400 to Farm Level 3") is levelFor() —
// the same function the rules use (rule 64).
//
//   levelFor(points, absDay, data)            → { level, next (points to the next level, null at the top), waiting (day-gated) }
//   earn(save, coins, data)                   coins earned → points (the remainder carries)
//   milestone(save, id, data)                 → points (0 if already had)
//   settle(save, absDay, data)                → { from, to } after the night's points
import { tune } from './clock.js';

export function levelFor(points, absDay, data) {
  const need = tune(data, 'farm.levelPoints', [0, 150, 400, 800, 1400]);
  const earliest = tune(data, 'farm.levelEarliestDay', need.map(() => 1));
  let level = 1, waiting = false;
  for (let l = 2; l <= need.length; l++) {
    if (points < need[l - 1]) break;
    if (absDay + 1 < (earliest[l - 1] ?? 1)) { waiting = true; break; }
    level = l;
  }
  return { level, next: need[level] ?? null, waiting };
}

export function earn(save, coins, data) {
  const per = tune(data, 'farm.pointsPerCoins', 25);
  const fl = save.farmLevel;
  fl.coinCarry = (fl.coinCarry || 0) + Math.max(0, coins);
  const pts = Math.floor(fl.coinCarry / per);
  fl.coinCarry -= pts * per;
  fl.points += pts;
  return pts;
}

export function milestone(save, id, data) {
  const m = data.milestones?.[id];
  if (!m || save.farmLevel.milestones[id]) return 0;
  save.farmLevel.milestones[id] = true;
  save.farmLevel.points += m.points;
  return m.points;
}

export function settle(save, absDay, data) {
  const from = save.farmLevel.level;
  const to = Math.max(from, levelFor(save.farmLevel.points, absDay, data).level);
  save.farmLevel.level = to;
  return { from, to };
}

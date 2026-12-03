// Larkfield — Farm Level (PLAN §2.14). PURE. A level arrives when it has its points AND its earliest day has come.
// Points: coins earned / farm.pointsPerCoins + milestone points (data/milestones.json, once per farm). Milestones are
// either a first time ({ first: key }) or a running tally reaching a number ({ count: key, at: n }); the tallies live in
// save.farmLevel.counts. What the journal shows ("120 / 400 to Farm Level 3") is levelFor() — the same function the
// rules use (rule 64). Milestones reached since the last night are kept in save.farmLevel.recent for the summary.
//
//   levelFor(points, absDay, data)            → { level, next (points to the next level, null at the top), waiting (day-gated) }
//   earn(save, coins, data)                   coins earned → points (the remainder carries); counts 'earned'
//   milestone(save, id, data)                 → points (0 if already had)
//   first(save, key, data)                    the { first: key } milestone(s) → points
//   count(save, key, n, data, { set })        add n to a tally (set: keep the larger) → [milestone ids reached]
//   settle(save, absDay, data)                → { from, to } after the night's points
//   opensAt(data, level)                      what a level opens (data/farm-level.json)
//   progress(save, absDay, data)              the journal's Farm page: { level, points, next, need, waiting, earliest, recent }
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

const rows = data => Object.entries(data?.milestones || {}).filter(([k]) => !k.startsWith('_'));

export function earn(save, coins, data) {
  const per = tune(data, 'farm.pointsPerCoins', 25);
  const fl = save.farmLevel;
  fl.coinCarry = (fl.coinCarry || 0) + Math.max(0, coins);
  const pts = Math.floor(fl.coinCarry / per);
  fl.coinCarry -= pts * per;
  fl.points += pts;
  if (coins > 0) count(save, 'earned', coins, data);
  return pts;
}

export function milestone(save, id, data) {
  const m = data.milestones?.[id];
  if (!m || save.farmLevel.milestones[id]) return 0;
  save.farmLevel.milestones[id] = true;
  save.farmLevel.points += m.points;
  (save.farmLevel.recent ||= []).push({ id, points: m.points });
  return m.points;
}

export function first(save, key, data) {
  let pts = 0;
  for (const [id, m] of rows(data)) if (m.when?.first === key) pts += milestone(save, id, data);
  return pts;
}

export function count(save, key, n, data, { set = false } = {}) {
  const c = (save.farmLevel.counts ||= {});
  c[key] = set ? Math.max(c[key] || 0, n) : (c[key] || 0) + n;
  const got = [];
  for (const [id, m] of rows(data)) if (m.when?.count === key && c[key] >= m.when.at && milestone(save, id, data)) got.push(id);
  return got;
}

export function settle(save, absDay, data) {
  const from = save.farmLevel.level;
  const to = Math.max(from, levelFor(save.farmLevel.points, absDay, data).level);
  save.farmLevel.level = to;
  return { from, to };
}

export const opensAt = (data, level) => data['farm-level']?.[level]?.opens || [];

export function progress(save, absDay, data) {
  const fl = save.farmLevel, lv = levelFor(fl.points, absDay, data);
  const need = tune(data, 'farm.levelPoints', []), earliest = tune(data, 'farm.levelEarliestDay', []);
  return { level: fl.level, points: fl.points, next: fl.level + 1 <= need.length ? fl.level + 1 : null, need: need[fl.level] ?? null, waiting: lv.waiting && lv.level === fl.level, earliestDay: earliest[fl.level] ?? null, opens: opensAt(data, fl.level + 1), recent: (fl.recent || []).slice(-5), counts: { ...(fl.counts || {}) } };
}

// Larkfield — friendship (PLAN §2.17, G19). PURE. 10 levels shown as hearts, PER PLAYER: each player keeps
// friends[person] = { pts, level, talkedDay, gifts: [], week: { n, mon }, known: {}, lastSeen }.
// Points per level from tuning friend.levelPoints (60, 80 … 240). Never lose a heart: decay stops at the start of the
// current level.
//
//   friendOf(player, personId)                 the record (created on first use)
//   levelOf(pts, data)                          → { level 0..10, into, need, start }  (one function: what the hearts show
//                                               IS the level the rules use — rule 64)
//   addPoints(rec, n, data, { floorAtLevel })  → { before, after, level, levelUp }
//   decay(rec, day, data)                       a day without a talk (above level 4, after friend.decayAfterDays)
//   band(level)                                 'stranger' | 'acquaintance' | 'neighbour' | 'friend' | 'good_friend' | 'close_friend'
//   firstTalkPoints(person, rec, data)          +friend.firstTalk (shy ×0.7 until level 2; proud / stubborn ×0.8 until 3)
import { tune } from './clock.js';

export function friendOf(p, id) {
  p.friends ||= {};
  return (p.friends[id] ||= { pts: 0, level: 0, talkedDay: -1, talks: 0, gifts: [], week: { n: 0, week: -1 }, giftDay: -1, known: {}, lastSeen: -1 });
}

export function levelOf(pts, data) {
  const per = tune(data, 'friend.levelPoints', [60, 80, 100, 120, 140, 160, 180, 200, 220, 240]);
  let level = 0, start = 0;
  while (level < per.length && pts >= start + per[level]) { start += per[level]; level++; }
  return { level, into: pts - start, need: level < per.length ? per[level] : 0, start };
}

export function addPoints(rec, n, data, { floorAtLevel = false } = {}) {
  const before = rec.pts, cur = levelOf(before, data);
  const per = tune(data, 'friend.levelPoints', [60]); const max = per.reduce((a, b) => a + b, 0);
  let after = Math.max(0, Math.min(max, Math.round(before + n)));
  if (n < 0 && floorAtLevel) after = Math.max(after, cur.start);
  rec.pts = after;
  const lv = levelOf(after, data);
  rec.level = lv.level;
  return { before, after, level: lv.level, levelUp: lv.level > cur.level };
}

/** One day without a talk: from friend.decayAfterDays silent days, −friend.decayPerDay a day, only above level 4,
 *  never below the start of the current level (no lost hearts). */
export function decay(rec, day, data) {
  if (rec.level <= 4 || rec.talkedDay < 0) return 0;
  if (day - rec.talkedDay < tune(data, 'friend.decayAfterDays', 7)) return 0;
  const r = addPoints(rec, -tune(data, 'friend.decayPerDay', 2), data, { floorAtLevel: true });
  return r.after - r.before;
}

export const band = level => (level <= 0 ? 'stranger' : level <= 2 ? 'acquaintance' : level <= 4 ? 'neighbour' : level <= 6 ? 'friend' : level <= 8 ? 'good_friend' : 'close_friend');

export function firstTalkPoints(person, rec, data) {
  const t = person?.traits || [];
  let n = tune(data, 'friend.firstTalk', 8);
  if (t.includes('shy') && rec.level < 2) n *= 0.7;
  if ((t.includes('proud') || t.includes('stubborn')) && rec.level < 3) n *= 0.8;
  return Math.round(n * 10) / 10;
}

/** Is it this person's birthday (§2.18)? */
export const isBirthday = (person, clock) => !!person?.birthday && person.birthday.season === clock.season && person.birthday.day === clock.day;

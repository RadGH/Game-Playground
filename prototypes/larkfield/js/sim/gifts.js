// Larkfield — gifts (PLAN §2.17). PURE. Two a week per person (resets Monday), at most one a day; birthday gifts don't
// count and score × friend.birthdayMul. Loved / liked / neutral / disliked by the person's sheet; Prize +25 %, Fine +10 %;
// the same item again within 7 days × 0.5, then × 0.25 (they say so); mood ±10 %. Each person keeps the last 20 gifts and
// the KNOWN likes the player has learned (written on their journal page the first time a tier shows).
//
//   tierFor(person, itemId, data)                  'loved' | 'liked' | 'neutral' | 'disliked'
//   giftCheck(person, rec, itemId, ctx)            → { ok, why? }   (the reason is written on the button)
//   gift(person, rec, itemId, q, ctx)              → { ok, why?, tier, points, slot: 'gift:<tier>', repeat, known: bool, levelUp }
//     ctx = { data, day (absolute), week, weekday, clock, mood }
import { tune } from './clock.js';
import { itemOf, tagsOf } from './items.js';
import { addPoints, isBirthday } from './people.js';

export function tierFor(person, id, data) {
  const g = person?.gifts || {};
  const tags = tagsOf(data, id);
  const hit = list => (list || []).some(x => x === id || tags.includes(x) || itemOf(data, id)?.heirloomOf === x);
  if (hit(g.loved)) return 'loved';
  if (hit(g.disliked) || itemOf(data, id)?.kind === 'junk') return 'disliked';
  if (hit(g.liked)) return 'liked';
  return 'neutral';
}

export function giftCheck(person, rec, id, ctx) {
  const it = itemOf(ctx.data, id);
  if (!it) return { ok: false, why: 'Nothing to give' };
  if (!it.gift && it.kind !== 'junk') return { ok: false, why: `${person.short || person.name} wouldn't want that` };
  const birthday = isBirthday(person, ctx.clock);
  if (rec.giftDay === ctx.day) return { ok: false, why: 'One gift a day' };
  if (!birthday && rec.week.week === ctx.week && rec.week.n >= tune(ctx.data, 'friend.giftsPerWeek', 2)) return { ok: false, why: 'Two gifts a week: try Monday' };
  return { ok: true };
}

const MOOD_MUL = { cheerful: 1.1, content: 1.05, fine: 1, low: 0.9, cross: 0.9 };
export function gift(person, rec, id, q, ctx) {
  const chk = giftCheck(person, rec, id, ctx);
  if (!chk.ok) return chk;
  const { data } = ctx, tier = tierFor(person, id, data);
  const base = { loved: tune(data, 'friend.giftLoved', 60), liked: tune(data, 'friend.giftLiked', 25), neutral: tune(data, 'friend.giftNeutral', 8), disliked: tune(data, 'friend.giftDisliked', -15) }[tier];
  const recent = rec.gifts.filter(g => g.item === id && ctx.day - g.day < 7).length;
  const repeatMul = recent === 0 ? 1 : recent === 1 ? 0.5 : 0.25;
  const birthday = isBirthday(person, ctx.clock);
  let pts = base;
  if (pts > 0) pts *= (q === 3 ? 1.25 : q === 2 ? 1.1 : 1) * repeatMul * (MOOD_MUL[ctx.mood] || 1);
  if (birthday) pts *= tune(data, 'friend.birthdayMul', 3);
  pts = Math.round(pts);
  const r = addPoints(rec, pts, data);
  rec.gifts.push({ item: id, q, day: ctx.day, tier, points: pts });
  if (rec.gifts.length > 20) rec.gifts.shift();
  rec.giftDay = ctx.day;
  if (!birthday) { if (rec.week.week !== ctx.week) rec.week = { n: 0, week: ctx.week }; rec.week.n++; }
  const known = !rec.known[id];
  rec.known[id] = tier;
  return { ok: true, tier, points: pts, slot: `gift:${tier}`, repeat: recent, known, birthday, levelUp: r.levelUp, level: r.level };
}

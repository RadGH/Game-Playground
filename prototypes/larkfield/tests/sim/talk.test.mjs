// B5 — talk, friendship, gifts and mood (PLAN §2.17, §2.19): no line twice in 5 days; the pick is seeded (co-op players
// hear the same thing); tags filter; gift limits (2 a week, 1 a day, birthdays free); known likes recorded; hearts never
// lost; tuning keys read (rule 32).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickLine, remember, matches, expand, talkSlot } from '../../js/sim/talk.js';
import { friendOf, levelOf, addPoints, decay, band, firstTalkPoints, isBirthday } from '../../js/sim/people.js';
import { gift, giftCheck, tierFor } from '../../js/sim/gifts.js';
import { newNeeds, stepNeeds, moodOf } from '../../js/sim/mood.js';
import { data, withTune } from './helpers.mjs';

const r1 = JSON.parse(readFileSync(new URL('./fixtures/people-r1.json', import.meta.url), 'utf8'));
const person = id => data.people[id] || r1.people[id];
// a person with plenty of greetings (the real files fill in as helper C writes them)
const LINES = [
  { slot: 'greet', tags: { lvl: [0, 2] }, lines: ['a1', 'a2', 'a3'].map(text => ({ text })) },
  { slot: 'greet', tags: { lvl: [0, 2], season: 'spring' }, lines: ['b1', 'b2'].map(text => ({ text })) },
  { slot: 'greet', tags: { lvl: [0, 10], time: 'morning' }, lines: ['c1', 'c2', 'c3'].map(text => ({ text: text + ', {player.short}.' })) },
  { slot: 'greet', tags: { lvl: [5, 10], weather: 'rain', mood: 'cheerful' }, lines: [{ text: 'rainy cheer', g: 'rub_hands', e: 'happy' }] },
  { slot: 'gift:loved', tags: { item: 'plum_cake' }, lines: [{ text: 'cake!' }] },
  { slot: 'gift:loved', tags: {}, lines: [{ text: 'loved it' }] },
  { slot: 'small', tags: {}, lines: [{ text: 'small {~one|two}' }] },
];
const have = (extra = {}) => ({ lvl: 1, season: 'spring', time: 'morning', weather: 'clear', mood: 'fine', ...extra });

test('no line twice in 5 days; a block used in the last 2 days is less likely; the pick is seeded per day', () => {
  const mem = {}, seen = [];
  for (let day = 0; day < 40; day++) {
    const p = pickLine(LINES, 'greet', have(), mem, { day, seed: 3, person: 'x', vars: { player: { short: 'Robin' } } });
    assert.ok(p, `day ${day}`);
    for (const [k, d] of seen) if (k === p.key) assert.ok(day - d >= 5, `${k} again after ${day - d} days`);
    seen.push([p.key, day]); remember(mem, p, day);
  }
  // same moment, same memory → the same line (both co-op players hear it)
  assert.deepEqual(pickLine(LINES, 'greet', have(), {}, { day: 9, seed: 3, person: 'x' }), pickLine(LINES, 'greet', have(), {}, { day: 9, seed: 3, person: 'x' }));
  assert.match(pickLine(LINES, 'greet', have({ season: 'summer', time: 'evening' }), {}, { day: 1, seed: 1, person: 'x', vars: { player: { short: 'Robin' } } }).text, /^a\d$/);
});

test('tags filter blocks: level range, season, weather, mood, item; more tags win', () => {
  assert.equal(matches({ lvl: [0, 2] }, { lvl: 3 }), false); assert.equal(matches({ lvl: '5+' }, { lvl: 7 }), true);
  assert.equal(matches({ season: 'spring' }, { season: 'spring' }), true); assert.equal(matches({ season: 'spring' }, {}), false);
  const rainy = pickLine(LINES, 'greet', have({ lvl: 6, weather: 'rain', mood: 'cheerful' }), {}, { day: 0, seed: 1, person: 'x' });
  assert.ok(['rainy cheer'].includes(rainy.text) || rainy.text.startsWith('c'), rainy.text);
  // the highest-scoring line is always among the picks over many seeds
  const texts = new Set(); for (let s = 0; s < 30; s++) texts.add(pickLine(LINES, 'greet', have({ lvl: 6, weather: 'rain', mood: 'cheerful' }), {}, { day: 0, seed: s, person: 'x' }).text);
  assert.ok(texts.has('rainy cheer'));
  const gifts = new Set(); for (let s = 0; s < 20; s++) gifts.add(pickLine(LINES, 'gift:loved', { item: 'plum_cake' }, {}, { day: 0, seed: s, person: 'x' }).text);
  assert.ok(gifts.has('cake!'));
  assert.equal(pickLine(LINES, 'gift:loved', { item: 'radish' }, {}, { day: 0, seed: 1, person: 'x' }).text, 'loved it');
  assert.match(expand('small {~one|two}'), /^small (one|two)$/); assert.equal(expand('Hi {player.short}', { player: { short: 'Ana' } }), 'Hi Ana');
  assert.equal(expand('Hi {player.short}', {}), 'Hi {player.short}');
  assert.deepEqual([talkSlot(0), talkSlot(1), talkSlot(2), talkSlot(5)], ['greet', 'small', 'bye', 'bye']);
  // the real lines file is read the same way
  for (const [id, blocks] of Object.entries(data.lines)) if (!id.startsWith('_')) for (const b of blocks) assert.ok(typeof b.slot === 'string' && Array.isArray(b.lines), id);
  const ag = pickLine(data.lines.agnes, 'greet', have({ lvl: 0 }), {}, { day: 0, seed: 1, person: 'agnes' });
  assert.ok(ag && ag.text.length > 5);
});

test('friendship: 10 levels from friend.levelPoints; never lose a heart; first-talk points by trait', () => {
  assert.deepEqual(levelOf(0, data), { level: 0, into: 0, need: 60, start: 0 });
  assert.equal(levelOf(60, data).level, 1); assert.equal(levelOf(139, data).level, 1); assert.equal(levelOf(140, data).level, 2);
  assert.equal(levelOf(1500, data).level, 10); assert.equal(levelOf(99999, data).level, 10);
  assert.equal(levelOf(30, withTune(data, 'friend.levelPoints', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10])).level, 3);
  const rec = friendOf({}, 'agnes');
  assert.equal(addPoints(rec, 700, data).level, 6);                       // 660 reaches level 6
  rec.talkedDay = 0;
  let total = 0; for (let d = 1; d < 60; d++) total += decay(rec, d, data);
  assert.ok(total < 0); assert.equal(rec.pts, 660); assert.equal(rec.level, 6);
  const low = friendOf({}, 'ezra'); addPoints(low, 300, data); low.talkedDay = 0; assert.equal(decay(low, 30, data), 0);  // level ≤ 4: no decay
  const r2 = friendOf({}, 'x'); addPoints(r2, 700, data); r2.talkedDay = 0;
  assert.equal(decay(r2, 3, withTune(data, 'friend.decayAfterDays', 2)), -2);
  assert.equal(decay(r2, 3, withTune(withTune(data, 'friend.decayAfterDays', 2), 'friend.decayPerDay', 5)), -5);
  assert.deepEqual([band(0), band(2), band(4), band(6), band(8), band(10)], ['stranger', 'acquaintance', 'neighbour', 'friend', 'good_friend', 'close_friend']);
  assert.equal(firstTalkPoints({ traits: [] }, { level: 0 }, data), 8);
  assert.equal(firstTalkPoints({ traits: ['shy'] }, { level: 0 }, data), 5.6);
  assert.equal(firstTalkPoints({ traits: ['proud'] }, { level: 2 }, data), 6.4);
  assert.equal(firstTalkPoints({ traits: ['proud'] }, { level: 3 }, data), 8);
  assert.equal(firstTalkPoints({ traits: [] }, { level: 0 }, withTune(data, 'friend.firstTalk', 13)), 13);
});

test('gifts: tiers, 2 a week (Monday resets), 1 a day, birthdays free and × 3, repeats halve, known likes recorded', () => {
  const ag = person('agnes'), clock = { season: 'spring', day: 1 }, ctx = d => ({ data, day: d, week: Math.floor(d / 7), clock: { season: 'spring', day: (d % 28) + 1 }, mood: 'fine' });
  assert.equal(tierFor(ag, 'sweet_pea', data), 'loved'); assert.equal(tierFor(ag, 'strawberry', data), 'liked');
  assert.equal(tierFor(ag, 'junk', data), 'disliked'); assert.equal(tierFor(ag, 'potato', data), 'neutral');
  const rec = friendOf({}, 'agnes');
  const g1 = gift(ag, rec, 'sweet_pea', 0, ctx(0));
  assert.equal(g1.ok, true); assert.equal(g1.points, 60); assert.equal(g1.slot, 'gift:loved'); assert.equal(g1.known, true); assert.equal(rec.known.sweet_pea, 'loved');
  assert.equal(gift(ag, rec, 'potato', 0, ctx(0)).why, 'One gift a day');
  const g2 = gift(ag, rec, 'sweet_pea', 0, ctx(1)); assert.equal(g2.points, 30); assert.equal(g2.repeat, 1); assert.equal(g2.known, false);
  assert.match(gift(ag, rec, 'potato', 0, ctx(2)).why, /Two gifts a week/);
  const g3 = gift(ag, rec, 'sweet_pea', 3, ctx(7)); assert.equal(g3.ok, true); assert.equal(g3.points, Math.round(60 * 1.25 * 0.5));    // Monday; Prize; day 0's gift is 7 days old, day 1's is not
  assert.match(giftCheck(ag, rec, 'hoe_never', ctx(9)).why, /Nothing/);
  assert.match(giftCheck(ag, rec, 'flour', ctx(9)).why, /wouldn't want/);
  // birthday (Agnes: spring 4): doesn't count toward the week, × 3
  const b = friendOf({}, 'agnes'); gift(ag, b, 'potato', 0, ctx(0)); gift(ag, b, 'potato', 0, ctx(1));
  const bd = gift(ag, b, 'tulip', 0, ctx(3)); assert.equal(isBirthday(ag, { season: 'spring', day: 4 }), true);
  assert.equal(bd.ok, true); assert.equal(bd.birthday, true); assert.equal(bd.points, 24);
  // rule 32
  const t = friendOf({}, 'agnes'); assert.equal(gift(ag, t, 'sweet_pea', 0, { ...ctx(0), data: withTune(data, 'friend.giftLoved', 90) }).points, 90);
  for (const [k, item] of [['friend.giftLiked', 'strawberry'], ['friend.giftNeutral', 'potato'], ['friend.giftDisliked', 'junk']]) {
    const r = friendOf({}, 'agnes'); assert.equal(gift(ag, r, item, 0, { ...ctx(0), data: withTune(data, k, 77) }).points, 77, k);
  }
  const bm = friendOf({}, 'agnes'); assert.equal(gift(ag, bm, 'potato', 0, { ...ctx(3), data: withTune(data, 'friend.birthdayMul', 5) }).points, 40);
  const wk = friendOf({}, 'agnes'); const d1 = { ...ctx(0), data: withTune(data, 'friend.giftsPerWeek', 1) };
  gift(ag, wk, 'potato', 0, d1); assert.match(gift(ag, wk, 'potato', 0, { ...d1, day: 1 }).why, /a week/);
});

test('mood: needs move by the hour; weather likes and dislikes; one word and a reason', () => {
  let n = newNeeds();
  for (let h = 0; h < 10; h++) n = stepNeeds(n, { activity: 'work', outdoors: true, weather: 'rain' });
  const p = { traits: [], weather: { likes: ['clear'], dislikes: ['rain'] } };
  const m = moodOf(n, p, { weather: 'rain' });
  assert.ok(['low', 'cross'].includes(m.mood), JSON.stringify([n, m])); assert.ok(m.reason);
  let good = newNeeds(); good = stepNeeds(good, { activity: 'chat', talked: true, hours: 3 }); good = stepNeeds(good, { activity: 'sit', hours: 2 });
  assert.ok(['cheerful', 'content'].includes(moodOf(good, p, { weather: 'clear' }).mood));
  const home = stepNeeds(newNeeds(), { person: { traits: ['homebody'] }, hours: 10 }).social, out = stepNeeds(newNeeds(), { person: { traits: ['outdoorsy'] }, hours: 10 }).social;
  assert.ok(home > out);
});

// C13 People (PLAN §3.14): Met / All, sorts, birthdays within 3 days, the details from the folded state, where they are
// now from the sim's own scheduleAt, unknown likes as "?", rewards with numbers, never a raw id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { peopleList, personView, daysUntil, townsfolk, whereNow, friendRewards } from '../../js/client/ui/people.js';
import { scheduleAt } from '../../js/sim/schedule.js';
import { createUiState } from '../../js/client/ui/state.js';
import { loadData, MOCK } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;
function ui(extra = {}) {
  const st = createUiState().feedAll(MOCK.messages);
  st.feed({ type: 's', t: 1, ack: 1, d: { friends: { agnes: { level: 3, pts: 270, into: 30, need: 120, week: 1, met: true, mood: 'cheerful', reason: 'A good council night', lastGift: { item: 'dandelion', tier: 'liked', date: { season: 'spring', day: 4 } } }, ezra: { level: 5, pts: 500, met: true } }, ...extra } });
  return { data, state: st, emit() {} };
}

test('days until a date wraps into next year; birthdays within 3 days are marked', () => {
  assert.equal(daysUntil({ season: 'spring', day: 5 }, { season: 'spring', day: 7 }), 2);
  assert.equal(daysUntil({ season: 'winter', day: 27 }, { season: 'spring', day: 1 }), 2);
  assert.equal(daysUntil({ season: 'spring', day: 5 }, { season: 'spring', day: 5 }), 0);
  const u = ui();
  u.state.v.clock = { ...u.state.v.clock, season: 'spring', day: 2 };       // Agnes's birthday is spring 4
  const agnes = peopleList(u, { tab: 'all' }).find(r => r.id === 'agnes');
  assert.ok(agnes.birthdaySoon);
});

test('Met lists only people met, sorted by hearts; All adds the rest; arrivals wait for their project', () => {
  const u = ui();
  const met = peopleList(u, { tab: 'met' });
  assert.deepEqual(met.map(r => r.id).slice(0, 2), ['ezra', 'agnes']);
  assert.ok(met.every(r => r.met));
  const all = peopleList(u, { tab: 'all' });
  assert.equal(all.length, townsfolk(u).length);
  assert.ok(all.some(r => !r.met));
  for (const [id, p] of Object.entries(data.people)) if (p.arrives) assert.ok(!townsfolk(u).includes(id), `${id} waits for ${p.arrives}`);
  assert.deepEqual(peopleList(u, { tab: 'all', q: 'agn' }).map(r => r.id), ['agnes']);
  const byName = peopleList(u, { tab: 'all', sort: 'name' }).map(r => r.name);
  assert.deepEqual(byName, [...byName].sort((a, b) => a.localeCompare(b)));
  for (const r of all) { assert.ok(!RAW.test(r.name), r.name); assert.ok(!RAW.test(r.role), r.role); }
});

test('details: band, birthday, likes known + unknown as ?, last gift, mood + reason, rewards with numbers', () => {
  const u = ui({ known: { agnes: { loved: [], liked: ['strawberry'], disliked: [] } } });
  const d = personView(u, 'agnes');
  assert.equal(d.band, 'Neighbour');
  assert.match(d.birthday, /^Spring 4/);
  const liked = d.tiers.find(t => t.tier === 'liked');
  assert.deepEqual(liked.known, ['Strawberry']);
  assert.equal(liked.unknown, data.people.agnes.gifts.liked.length - 1);
  assert.equal(d.lastGift.name, 'Dandelion');
  assert.equal(d.mood, 'Cheerful');
  assert.ok(d.rewards.some(r => r.level === 6));
  for (const r of friendRewards(u, 'agnes')) assert.ok(!RAW.test(r.text), r.text);
  for (const v of [d.name, d.role, d.birthday, d.home, d.where?.text]) assert.ok(!RAW.test(v || ''), v);
});

test('where they are now is the sim schedule, in words', () => {
  const u = ui();
  const c = u.state.v.clock;
  const day = (c.year - 1) * 112 + ['spring', 'summer', 'autumn', 'winter'].indexOf(c.season) * 28 + c.day - 1;
  for (const id of townsfolk(u)) {
    const w = whereNow(u, id), s = scheduleAt({ ...data.people[id], id }, day, c.minute, { data, weather: u.state.v.weather.kind });
    assert.ok(w, id);
    assert.equal(w.until, s.to, `${id} until`);
    assert.ok(!RAW.test(w.text), `${id}: ${w.text}`);
  }
});

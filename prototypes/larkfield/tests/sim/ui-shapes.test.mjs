// Helper C's requests (checklist "Requests from C → B"): the shapes the screens read come from the sim's real rules —
// chat answers + canGift in talk, the journal extras in the snapshot, rest-of-season profit and a Max limit on shop rows,
// bin prices on the bag side, TV channels, the backpack ops (tidy / move / eat / drop / track), buy by quote id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmWorld } from '../../js/sim/world.js';
import { tileCentre } from '../../js/sim/farm.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data } from './helpers.mjs';
import { pathAt, createTownResolver } from '../../js/sim/schedule.js';
import { absDay } from '../../js/sim/clock.js';

const ok = (m, what) => assert.equal(validate('down', m).ok, true, `${what}: ${JSON.stringify(m).slice(0, 200)}`);
const fresh = (seed = 6) => { const w = createFarmWorld({ seed, data }); w.join('p1', { name: 'Robin Ash' }); return w; };
const ui = (w, m) => w.apply('p1', { type: 'ui', ...m });
// talking needs you within 4 m (A's baked places put people where they really are): stand beside them first
const town = createTownResolver({ places: data.world?.places || {}, nav: data.world?.nav || { nodes: {}, edges: [] } });
const beside = (w, who) => { const c = w.save.clock, at = pathAt(data.people[who], absDay(c, data), c.minute, { data, world: town, weather: w.snapshot('p1').weather?.kind || 'clear', mood: w.save.people?.[who]?.mood || 'fine' }); if (at.pos) w.moveTo('p1', [at.pos[0] + 1, 0, at.pos[2]]); };

test('talk: the first talk of the day asks one chat topic with answers; picking one replies and scores; canGift', () => {
  const w = fresh(); w.step(150, []);                                // 09:00: everyone is up
  const who = Object.keys(data.lines).find(id => !id.startsWith('_') && data.lines[id].some(b => b.slot.startsWith('chat:')));
  beside(w, who);
  const t1 = w.apply('p1', { type: 'use', person: who, verb: 'talk' });
  assert.equal(t1.ok, true, t1.why); ok(t1.events[0], 'talk');
  const v = t1.events[0].view;
  assert.equal(v.canGift, true);
  assert.ok(v.lines.length === 2 && v.choices.length >= 2, JSON.stringify(v).slice(0, 300));
  for (const c of v.choices) assert.ok(c.text && ['good', 'neutral', 'poor', 'bad'].includes(c.score), JSON.stringify(c));
  const before = w.save.players.p1.friends[who].pts;
  const good = v.choices.find(c => c.score === 'good');
  const r = ui(w, { op: 'talk_pick', person: who, value: good.score });
  assert.equal(r.ok, true); assert.ok(r.events[0].view.lines[0].text);
  assert.equal(w.save.players.p1.friends[who].pts, before + 6);
  // a second talk the same day: small talk, no new topic
  const t2 = w.apply('p1', { type: 'use', person: who, verb: 'talk' });
  assert.deepEqual(t2.events[0].view.choices, []);
  // a gift today → canGift false for the rest of the day
  const p = w.save.players.p1; p.bag[5] = { item: 'tulip', q: 0, n: 2 };
  const g = ui(w, { op: 'talk_pick', person: who, item: 'tulip', q: 0, choice: 0 });
  assert.equal(g.ok, true, g.why); assert.equal(g.events[0].view.canGift, false);
  assert.equal(w.apply('p1', { type: 'use', person: who, verb: 'talk' }).events[0].view.canGift, false);
  assert.ok(w.snapshot('p1').today.gifts.some(x => x.id === who && x.item === 'tulip'));
});

test('snapshot extras: letters, requests, today, prices (bin per quality + 14-day history in coins), known likes', () => {
  const w = fresh();
  const [ti, tj] = w.farm.layout.tilled, c = tileCentre(w.farm, ti, tj);
  w.moveTo('p1', [c[0], 0, c[2] + 1]);
  w.apply('p1', { type: 'use', tile: [ti, tj], verb: 'auto' });
  for (let k = 0; k < 30; k++) w.step(30, []);
  ui(w, { op: 'sleep' }); w.endDay();
  const d = w.snapshot('p1');
  ok({ type: 's', t: 0, ack: 0, full: true, d }, 's');
  assert.ok(Array.isArray(d.mail) && d.mail.length >= 1, 'a letter arrived (Mabel, spring 2)');
  const m = d.mail[0]; for (const k of ['id', 'from', 'subject', 'text', 'date', 'attach', 'read', 'taken']) assert.ok(k in m, k);
  assert.deepEqual(d.requests, []);
  for (const k of ['shipped', 'earned', 'gifts', 'friends', 'skills', 'intro']) assert.ok(k in d.today, k);
  assert.equal(d.today.intro.id, 'feed_seed'); assert.ok(d.today.intro.title && d.today.intro.text);
  assert.ok(d.prices.history.radish === undefined || d.prices.history.radish.every(Number.isInteger));
  w.save.players.p1.bag[3] = { item: 'radish', q: 1, n: 4 };
  const d2 = w.snapshot('p1');
  assert.equal(d2.prices.bin.radish.length, 4); assert.ok(d2.prices.bin.radish[3] > d2.prices.bin.radish[0]);
  assert.ok(d2.prices.history.radish.length >= 1);
  // reading a letter, then taking its attachment
  assert.equal(ui(w, { op: 'mail_take', id: m.id, value: 'read' }).ok, true); assert.equal(w.snapshot('p1').mail[0].read, true);
  // known likes after a gift
  w.step(150, []); w.save.players.p1.bag[6] = { item: 'sweet_pea', q: 0, n: 1 };
  beside(w, 'agnes');
  ui(w, { op: 'talk_pick', person: 'agnes', item: 'sweet_pea', q: 0, choice: 0 });
  assert.deepEqual(w.snapshot('p1').known.agnes?.loved, ['sweet_pea']);
});

test('shop rows: rest-of-season profit, a per-row Max limit; sell rows carry bin / best / allCoins; deals give an Undo label; buy by quote id', () => {
  const w = fresh();
  w.step(150, []);
  const v = ui(w, { op: 'open', shop: 'feed_seed' }).events[0].view;
  const radish = v.rows.find(r => r.item === 'radish_seed');
  assert.ok(radish.facts.profitSeason > 0); assert.deepEqual(radish.limit, { max: Math.floor(500 / radish.price), why: 'coins' });
  assert.equal(v.rows.find(r => r.item === 'tomato_seed').limit.max, 0);
  const q = ui(w, { op: 'quote', shop: 'feed_seed', tab: 'buy', lines: [{ item: 'radish_seed', n: 3 }, { item: 'spinach_seed', n: 2 }] }).events[0].quote;
  const b = ui(w, { op: 'buy', shop: 'feed_seed', quote: q.id });
  assert.equal(b.ok, true, b.why); assert.equal(b.events[0].result.coins, q.coins); assert.match(b.events[0].result.label, /^Bought 3 Radish seeds, 2 Spinach seeds for \d+$/);
  assert.equal(ui(w, { op: 'buy', shop: 'feed_seed', quote: 'q-buy-nope' }).ok, false);
  w.save.players.p1.bag[4] = { item: 'radish', q: 1, n: 12 };
  const s = ui(w, { op: 'open', shop: 'feed_seed', tab: 'sell' }).events[0].view.rows.find(r => r.item === 'radish');
  assert.ok(s.bin > 0 && s.best?.price >= s.bin && s.allCoins > 0 && s.n === 12);
  const sold = ui(w, { op: 'sell', shop: 'feed_seed', item: 'radish', q: 1, n: 12 });
  assert.equal(sold.events[0].result.undo, true); assert.equal(sold.events[0].result.coins, s.allCoins);
  const back = ui(w, { op: 'buyback', shop: 'feed_seed', item: 'radish', q: 1, n: 12 });
  assert.equal(back.ok, true, back.why); assert.equal(count(w.save.players.p1.bag, 'radish', 1), 12);
});

test('the bin window shows the bag side at bin prices; the TV has channels', () => {
  const w = fresh();
  w.save.players.p1.bag[2] = { item: 'radish', q: 2, n: 5 };
  const bv = w.apply('p1', { type: 'use', thing: 'bin', verb: 'open' }).events[0].view;
  const row = bv.rows.find(r => r.item === 'radish');
  assert.equal(row.n, 5); assert.ok(row.price > 40 && row.allCoins >= row.price * 4);
  assert.ok(!bv.rows.some(r => r.item === 'radish_seed'), 'seeds are not for the bin');
  const tv = ui(w, { op: 'open', id: 'tv' }).events[0].view;
  assert.deepEqual(tv.channels, ['weather', 'market', 'cooking', 'news']); assert.equal(tv.channel, 'weather'); assert.equal(tv.lines.length, 3);
  for (const ch of ['market', 'cooking', 'news']) { const v = ui(w, { op: 'settings', id: 'tv', value: ch }).events[0].view; assert.equal(v.channel, ch); assert.ok(v.lines.length >= 1 && v.lines.every(l => l.text)); ok({ type: 'ui', op: 'tv', view: v }, ch); }
});

test('backpack ops: tidy merges and sorts, move swaps to a hotbar slot, eat restores energy, drop, chests, track', () => {
  const w = fresh(), p = w.save.players.p1;
  p.bag[7] = { item: 'radish', q: 0, n: 3 }; p.bag[9] = { item: 'radish', q: 0, n: 4 }; p.bag[11] = { item: 'compost', q: 0, n: 2 };
  assert.equal(ui(w, { op: 'tidy' }).ok, true);
  assert.equal(p.bag[0].item, 'radish_seed'); assert.deepEqual(p.bag.filter(Boolean).map(s => [s.item, s.n]), [['radish_seed', 15], ['radish', 7], ['compost', 2]]);
  assert.equal(ui(w, { op: 'move', id: '1', value: 5 }).ok, true); assert.equal(p.bag[5].item, 'radish'); assert.equal(p.bag[1], null);
  p.energy = 50; assert.equal(ui(w, { op: 'eat', item: 'radish', q: 0 }).ok, true); assert.equal(p.energy, 60); assert.equal(count(p.bag, 'radish'), 6);
  assert.equal(ui(w, { op: 'eat', item: 'compost' }).why, "That isn't food");
  assert.equal(ui(w, { op: 'drop', item: 'compost', n: 2 }).ok, true); assert.equal(count(p.bag, 'compost'), 0);
  assert.equal(ui(w, { op: 'move', id: '5', value: 'chest' }).why, 'Place a chest first');
  w.farm.placed.chests.push({ i: 1, j: 1, kind: 'chest' });
  assert.equal(ui(w, { op: 'move', id: '5', value: 'chest' }).ok, true); assert.equal(count(p.bag, 'radish'), 0);
  assert.equal(ui(w, { op: 'move', id: 'chest:0', value: 'bag' }).ok, true); assert.equal(count(p.bag, 'radish'), 6);
  ui(w, { op: 'settings', id: 'track', value: 'r1' }); assert.equal(w.snapshot('p1').tracked, 'r1');
  ui(w, { op: 'settings', value: { hotbar: 3 } }); assert.equal(w.snapshot('p1').me.hotbar, 3);
});

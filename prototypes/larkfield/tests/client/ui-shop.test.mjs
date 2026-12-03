// C5 shop (PLAN §3.21, lessons rule 64): every coin amount the shop shows is a number from the sim's view or its
// quote() result — the screen does no price sums of its own; greyed rows say why ON the row; Max names its limit;
// filters (Ripens in time…), sort and compare work from the view's facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shopRows, rowHtml, detailHtml, basketHtml, compareHtml, rowReason, COMPARE_MAX, sectionGroups, machineRows, rowFacts } from '../../js/client/ui/shop.js';
import { loadData, mockState } from './ui-fixture.mjs';

const data = loadData();
const st = mockState();
const view = st.v.shop, quote = st.v.quote;
const ui = { data, state: st };
const text = h => h.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
const numbers = obj => { const out = new Set(); (function walk(v) { if (typeof v === 'number') { out.add(v); out.add(Math.abs(v)); } else if (Array.isArray(v)) { v.forEach(walk); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(obj); return out; };
const ALLOWED = numbers([view, quote]);
/** every number written right before a coin mark (◉) or inside a price cell */
function coinNumbers(html) {
  const t = text(html), out = [];
  for (const m of t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*◉/g)) out.push(+m[1].replace(/,/g, ''));
  return out;
}

test('every coin amount in rows, detail and basket comes from the view or the quote', () => {
  let seen = 0;
  for (const r of shopRows(view, { filters: [] })) {
    for (const n of coinNumbers(rowHtml(r, {}, data))) { assert.ok(ALLOWED.has(n), `row ${r.item}: ${n} is not in the view`); seen++; }
    const d = detailHtml(ui, view, r, { n: 1 }, quote);
    for (const n of coinNumbers(d)) { assert.ok(ALLOWED.has(n), `detail ${r.item}: ${n}`); seen++; }
  }
  const b = basketHtml(view, quote);
  const bn = coinNumbers(b);
  assert.ok(bn.includes(Math.abs(quote.coins)), 'the total is the quote');
  for (const n of bn) assert.ok(ALLOWED.has(n), `basket: ${n}`);
  assert.match(text(b), /you'll have 840/, 'coins after = quote.after.purse');
  assert.match(text(b), /Radish seeds × 20 \(400\)/, 'line coins = view.basket');
  assert.ok(seen >= 8, `${seen} coin amounts checked`);
});

test('a deal shows the old price struck through and the new one; trends are marked', () => {
  const sp = view.rows.find(r => r.item === 'spinach_seed');
  const h = rowHtml(sp, {}, data);
  assert.match(h, /<s>25<\/s>/); assert.match(text(h), /19\s*◉/); assert.match(h, /price down/);
});

test('greyed rows carry their reason on the row; Ripens in time greys with the date', () => {
  const hay = view.rows.find(r => r.item === 'hay');
  assert.match(text(rowHtml(hay, {}, data)), /Needs a barn or coop/);
  assert.match(rowHtml(hay, {}, data), /is-off/);
  const late = { item: 'radish_seed', price: 20, ok: true, facts: { days: 4, ripensInTime: false, ripensOn: { season: 'summer', day: 2 } } };
  assert.equal(rowReason(late), 'Ripens on Summer 2: after the season');
  assert.equal(shopRows({ rows: [late, ...view.rows] }, { filters: ['ripens'] }).includes(late), false);
  const sorted = shopRows(view, { sort: 'profit' });
  assert.equal(sorted.at(-1).item, 'hay', 'greyed rows sink to the bottom');
  assert.equal(sorted[0].item, 'lettuce_seed', 'best profit a day first');
  assert.deepEqual(shopRows(view, { filters: ['regrows'] }), []);
  assert.equal(shopRows(view, { search: 'spin' }).length, 1);
});

test('Max names its limit; compare marks the best green and the worst red', () => {
  const d = text(detailHtml(ui, view, view.rows[0], { n: 1 }, quote));
  assert.match(d, /Max 62 \(what you can pay\)/);
  assert.match(d, /Ripens in time\s+yes, Spring 9/);
  const c = compareHtml(view.rows.slice(0, 3));
  assert.match(c, /lf-good-t">7.9</); assert.match(c, /lf-bad-t">5</);
  assert.equal(COMPARE_MAX, 3);
});

test('the keeper always says something: the sim\'s line, else their own shop line for the hour and friendship', async () => {
  const { keeperLine } = await import('../../js/client/ui/shop.js');
  const { readFileSync } = await import('node:fs');
  const lines = JSON.parse(readFileSync(new URL('../../data/lines.json', import.meta.url), 'utf8'));
  assert.equal(keeperLine({ line: 'Sim line.', keeper: 'mabel' }, { lines }), 'Sim line.');
  const shops = Object.entries(data.shops).filter(([k, s]) => !k.startsWith('_') && s.keeper);
  const seen = new Set();
  for (const [id, s] of shops) for (const minute of [6 * 60 + 30, 9 * 60, 14 * 60, 19 * 60 + 30, 23 * 60]) for (const hearts of [0, 2, 4]) {
    const t = keeperLine({ shop: id, name: s.name, keeper: s.keeper, line: '', friend: { hearts } }, { lines, data, clock: { year: 1, season: 'spring', day: 5, minute }, weather: { kind: 'clear' }, name: 'Robin Hale' });
    assert.ok(t && t.trim().length > 3, `${id} ${minute} ${hearts}: "${t}"`);
    assert.ok(!/[{}]/.test(t), `no template left: ${t}`);
    if (lines[s.keeper]) seen.add(`${s.keeper}:${t}`);
  }
  // the three keepers with lines say different things by the hour (not one line all day)
  for (const k of ['mabel', 'teodor', 'june']) assert.ok([...seen].filter(x => x.startsWith(k + ':')).length >= 4, `${k} varies`);
  // friends hear their name
  const friend = keeperLine({ shop: 'feed_seed', keeper: 'mabel', friend: { hearts: 4 } }, { lines, clock: { season: 'spring', day: 3, minute: 600 }, name: 'Robin Hale' });
  assert.ok(friend.length > 3 && !/\{/.test(friend));
});

test('round 3: Pike\'s vehicles and attachments are listed in their own sections with their numbers (seats, crates, km/h, strip)', () => {
  const rows = [{ item: 'fence', price: 10, facts: {} }, { item: 'att_tiller', section: 'attachments', price: 6000, facts: { width: 3, hitches: ['Tractor'], arrives: 'now' } },
    { item: 'vehicle_pickup', section: 'vehicles', price: 12000, facts: { seats: 2, crates: 8, speed: 65, offroad: 'farm tracks and dry grass', arrives: 'now' } }];
  const g = sectionGroups(rows);
  assert.deepEqual(g.map(x => x.title), [null, 'Vehicles', 'Tractor attachments']);
  assert.deepEqual(g[1].rows.map(r => r.item), ['vehicle_pickup']);
  const m = Object.fromEntries(machineRows(rows[2].facts));
  assert.equal(m.Seats, '2'); assert.equal(m['Crate spaces'], '8'); assert.equal(m['Top speed'], '65 km/h');
  assert.match(rowFacts(rows[1]).join(' · '), /works 3 tiles wide/);
  assert.match(detailHtml(ui, { ...view, tab: 'buy' }, rows[2], { n: 1 }, null), /Top speed/);
});

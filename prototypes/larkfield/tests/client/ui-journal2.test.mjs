// C10 + the woodpile card (PLAN §3.10, §3.25, §2.7): the journal's People notes, Collection and Farm pages, the soil
// map's tiles kept from every `tiles` message, the woodpile's one line ("Seasoned 120 · Drying 48 (ready Thursday)").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notesRows, collectionGroups, findCard, soilSummary, whereWhen } from '../../js/client/ui/journal-more.js';
import { woodpileView, readyWord } from '../../js/client/ui/woodpile.js';
import { JOURNAL_TABS } from '../../js/client/ui/journal.js';
import { createUiState } from '../../js/client/ui/state.js';
import { loadData, MOCK } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;
const mk = d => { const st = createUiState().feedAll(MOCK.messages); if (d) st.feed({ type: 's', t: 1, ack: 1, d }); return { data, state: st }; };

test('the journal has all nine tabs in the planned order', () => {
  assert.deepEqual(JOURNAL_TABS.map(t => t[0]), ['today', 'letters', 'requests', 'notes', 'collection', 'calendar', 'prices', 'farm', 'log']);
});

test('People notes: people met, mood word + reason, the likes learned', () => {
  const u = mk({ friends: { agnes: { level: 3, met: true, mood: 'low', reason: 'Rain on her flower bed' }, june: { level: 0, met: false } }, known: { agnes: { loved: ['plum_cake'], liked: [], disliked: [] } } });
  const rows = notesRows(u);
  assert.ok(rows.some(r => r.id === 'agnes'));
  const a = rows.find(r => r.id === 'agnes');
  assert.equal(a.mood, 'Low'); assert.match(a.reason, /flower bed/);
  assert.deepEqual(a.loves, [data.items.plum_cake?.name || 'Plum cake']);
  for (const r of rows) for (const v of [r.name, r.mood || '', r.reason, ...r.loves]) assert.ok(!RAW.test(v), v);
});

test('Collection: groups with found / total, silhouettes for the rest, a card with where and when', () => {
  const u = mk({ collection: { perch: { n: 3, first: { season: 'spring', day: 3, year: 1 }, best: 1, biggest: { cm: 31, kg: 0.42 } } } });
  const groups = collectionGroups(u);
  const fish = groups.find(g => g.id === 'fish');
  assert.ok(fish && fish.total >= 2);
  assert.equal(fish.got, 1);
  const c = findCard(u, 'perch');
  assert.equal(c.best, 'Good'); assert.match(c.biggest, /31 cm/); assert.match(c.first, /Spring 3/);
  if (data.fish?.perch) assert.ok(c.where.some(l => /^Where:/.test(l)));
  for (const g of groups) for (const it of g.items) for (const l of whereWhen(u, it.id)) assert.ok(!RAW.test(l), `${it.id}: ${l}`);
});

test('soil map keeps every tilled tile it has seen, with its soil word', () => {
  const u = mk();
  const before = soilSummary(u).tiles;
  assert.ok(before > 0, 'the mock farm has tilled tiles');
  u.state.feed({ type: 'tiles', farm: MOCK.messages[2].farm, patch: [{ i: 40, j: 40, n: 2, g: [1, 1], w: [0, 0], c: [null, 'radish'], s: [0, 1], r: [0, 0], d: [null, null], p: ['rich', 'tired'] }] });
  const s = soilSummary(u);
  assert.equal(s.tiles, before + 2);
  assert.ok(s.words.rich >= 1 && s.words.tired >= 1);
  u.state.feed({ type: 'tiles', farm: MOCK.messages[2].farm, patch: [{ i: 40, j: 40, n: 1, g: [0], w: [0], c: [null], s: [0], r: [0], d: [null], p: [null] }] });
  assert.equal(soilSummary(u).tiles, before + 1, 'grassed over again: gone from the map');
});

test('woodpile: one line from batches or the sim view, ready days in words, a 10-step stack', () => {
  const clock = { year: 1, season: 'spring', day: 5 };   // a Friday
  const v = woodpileView(data, { capacity: 400, batches: [{ species: 'oak', count: 120, splitDay: 0 }, { species: 'oak', count: 48, splitDay: 1 }] }, clock);
  assert.equal(v.seasoned, 0, 'split 4 and 5 days ago: still green');
  assert.equal(v.green, 168);
  assert.equal(v.drying.length, 2);
  const later = woodpileView(data, { capacity: 400, batches: [{ species: 'oak', count: 120, splitDay: 0 }] }, { year: 1, season: 'spring', day: 9 });
  assert.equal(later.seasoned, 120, '8 days later: seasoned');
  const sim = woodpileView(data, { capacity: 400, seasoned: 120, drying: [{ n: 48, ready: { season: 'spring', day: 11, year: 1 } }] }, clock);
  assert.equal(sim.line, 'Seasoned 120 · Drying 48 (ready Thursday)');
  assert.equal(sim.steps, 5);
  assert.equal(readyWord(clock, { year: 1, season: 'spring', day: 6 }), 'tomorrow');
  assert.equal(readyWord(clock, { year: 1, season: 'summer', day: 2 }), 'Summer 2');
  assert.equal(sim.nights, Math.floor(120 / 6));
  assert.equal(woodpileView(data, null, clock), null);
});

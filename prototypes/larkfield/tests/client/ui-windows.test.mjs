// C4 windows: the end-of-day summary counts up in order and the day is SAVED BEFORE the sheet shows; the backpack's
// tabs / sorts; the calendar; the ☰ rows' live lines; settings hide what has no reader yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summaryPlan, endOfDay, STEP_MS } from '../../js/client/ui/summary.js';
import { bagView, bagLine, BAG_TABS } from '../../js/client/ui/backpack.js';
import { calendarDays, sparkline, journalBadge, outlookHtml } from '../../js/client/ui/journal.js';
import { menuRows } from '../../js/client/ui/menu.js';
import { visibleSettings, SETTINGS } from '../../js/client/ui/settings.js';
import { SETTINGS_DEFAULTS } from '../../js/client/ui/index.js';
import { loadData, mockState } from './ui-fixture.mjs';

const data = loadData();
const st = mockState();
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{/;

test('summary: every line in order, counting up one after another, totals from the sim', () => {
  const s = st.v.summary, plan = summaryPlan(s);
  const shipped = plan.rows.filter(r => r.section === 'shipped');
  assert.equal(shipped.length, s.shipped.length + 1);
  assert.equal(shipped.at(-1).value, s.shippedTotal);
  for (let i = 1; i < plan.rows.length; i++) assert.ok(plan.rows[i].at > plan.rows[i - 1].at, 'one by one');
  assert.ok(plan.rows[1].at - plan.rows[0].at >= STEP_MS);
  assert.equal(plan.total, s.purse.after - s.purse.before);
  assert.ok(plan.rows.some(r => r.section === 'skills' && r.up), 'Farming went up a level');
  assert.ok(plan.rows.some(r => r.section === 'tomorrow' && /Rain/.test(r.label)));
  for (const r of plan.rows) assert.ok(!RAW.test(r.label), r.label);
  assert.ok(plan.duration > plan.rows.at(-1).at);
});

test('the day is saved before the summary shows (quitting on the sheet is safe)', async () => {
  const order = [];
  let release;
  const saving = new Promise(r => { release = r; });
  const p = endOfDay({ save: async () => { order.push('save start'); await saving; order.push('saved'); }, show: () => { order.push('show'); return 'sheet'; } });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(order, ['save start'], 'nothing shows while the save runs');
  release();
  assert.equal(await p, 'sheet');
  assert.deepEqual(order, ['save start', 'saved', 'show']);
  await assert.rejects(endOfDay({ save: async () => { throw new Error('disk full'); }, show: () => order.push('shown anyway') }));
  assert.ok(!order.includes('shown anyway'), 'a failed save never shows the sheet');
});

test('backpack: tabs filter by kind, sorts order, the menu line is the bag line', () => {
  const bag = st.v.me.bag;
  assert.deepEqual(bagView(data, bag, 'seeds').map(i => bag[i].item), ['radish_seed', 'spinach_seed']);
  assert.ok(bagView(data, bag, 'crops').every(i => ['crop', 'forage'].includes(data.items[bag[i].item].kind)));
  assert.deepEqual(bagView(data, bag, 'fish').map(i => bag[i].item).sort(), ['perch', 'worms']);
  const byName = bagView(data, bag, 'all', 'name').map(i => bag[i].item);
  assert.equal(byName[0], 'dandelion');
  assert.equal(bagView(data, bag, 'all').length, 7);
  assert.equal(bagView(data, bag, 'all', 'kind', { gift: true }).length, 4, 'gift mode: giftable only');
  assert.equal(bagLine(st.v.me), '7 / 24 slots');
  const ui = { state: st, data, news: { unread: 1 } };
  const rows = menuRows(ui);
  assert.equal(rows.find(r => r.id === 'backpack').line(), bagLine(st.v.me));
  assert.ok(rows.find(r => r.id === 'news').dot());
  assert.deepEqual(menuRows(ui, { front: true }).map(r => r.id), ['settings', 'news', 'report', 'credits']);
  assert.equal(BAG_TABS[0][0], 'all');
});

test('calendar: 28 days, Saturdays are market days, birthdays and festivals land on their day', () => {
  const days = calendarDays(data, 'spring', { season: 'spring', day: 5 });
  assert.equal(days.length, 28);
  assert.equal(days[0].weekday, 'mon');
  assert.ok(days[5].marks.some(m => m.kind === 'market'));
  assert.ok(days[3].marks.some(m => m.kind === 'birthday' && m.id === 'agnes'), 'Agnes on spring 4');
  assert.ok(days[11].marks.some(m => m.kind === 'festival'), 'Seed Swap Fair on spring 12');
  assert.ok(days[4].today);
  assert.match(sparkline([1, 3, 2, 5]), /<polyline/);
  assert.equal(sparkline([4]), '');
  assert.deepEqual(journalBadge({ mail: [{ read: false }, { read: true }], requests: [] }), { letters: 1, requests: 0 });
  assert.match(outlookHtml(st.v.weather.outlook), /Rain/);
});

test('settings: every row has a default, rows without a reader yet are hidden', () => {
  const vis = visibleSettings();
  for (const t of vis) for (const r of t.rows) if (r.kind !== 'account') assert.ok(r.key in SETTINGS_DEFAULTS, `default for ${r.key}`);
  assert.ok(!vis.flatMap(t => t.rows).some(r => r.later));
  assert.ok(SETTINGS.flatMap(t => t.rows).some(r => r.later), 'some are waiting for later rounds');
  assert.deepEqual(vis.map(t => t.tab), ['sound', 'graphics', 'controls', 'camera', 'access', 'game', 'notify', 'account']);
});

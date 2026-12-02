// PLAN §2.21 notifications (C1): a 50-event burst never shows more than one toast, never queues more than 3, never
// shows the same thing twice, never toasts a journal-only kind, and shows nothing while a window is open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNotifier, toastText, wantsToast, LOG_ONLY, MAX_CHARS } from '../../js/client/ui/notify.js';
import { loadData } from './ui-fixture.mjs';

const data = loadData();
function rig({ blocked = () => false, settings = {} } = {}) {
  const seen = { shown: [], logged: [], maxQueue: 0, onScreen: 0, maxOnScreen: 0 };
  const n = createNotifier({ tuning: data.tuning, settings: () => settings, blocked,
    show: c => { seen.shown.push(c); seen.onScreen++; seen.maxOnScreen = Math.max(seen.maxOnScreen, seen.onScreen); },
    hide: () => { seen.onScreen--; }, log: ev => seen.logged.push(ev) });
  return { n, seen };
}
const KINDS = ['refused', 'sold', 'harvested', 'gift', 'player_join', 'passed_out', 'festival', 'mail', 'level_up', 'forecast_warning', 'project', 'bought', 'vehicle_home'];
function burst(count, seed = 7) {
  let s = seed; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  return Array.from({ length: count }, (_, i) => { const kind = KINDS[Math.floor(r() * KINDS.length)]; const k = Math.floor(r() * 6); return { type: 'ev', kind, key: `${kind}:${k}`, text: `${kind} number ${k} happened on the farm today`, toast: kind === 'project' ? r() < 0.5 : undefined }; });
}

test('a 50-event burst: ≤ 1 on screen, ≤ 3 queued, nothing twice, journal-only kinds never toast', () => {
  const { n, seen } = rig();
  let t = 0;
  for (const ev of burst(50)) { n.push(ev, t); seen.maxQueue = Math.max(seen.maxQueue, n.queue.length); t += 40; }
  for (let i = 0; i < 400; i++) { t += 100; n.tick(t); assert.ok(n.queue.length <= 3); }
  assert.ok(seen.maxOnScreen <= 1, 'one toast at a time');
  assert.ok(seen.maxQueue <= 3, `queue ${seen.maxQueue}`);
  const keys = seen.shown.map(c => c.key);
  assert.equal(new Set(keys).size, keys.length, 'nothing shown twice');
  for (const c of seen.shown) assert.ok(!LOG_ONLY.has(c.ev.kind), `${c.ev.kind} toasted`);
  for (const c of seen.shown) assert.ok(c.text.length <= MAX_CHARS);
  assert.ok(seen.shown.length >= 1 && seen.logged.length >= 1);
});

test('nothing shows while a window is open; a toast that waited over 10 s goes to the Log', () => {
  let open = true;
  const { n, seen } = rig({ blocked: () => open });
  n.push({ kind: 'passed_out', key: 'po', text: 'You passed out and were walked home' }, 0);
  n.push({ kind: 'festival', key: 'fest', text: 'The Seed Swap Fair has started' }, 1000);
  n.tick(5000);
  assert.equal(seen.shown.length, 0);
  n.tick(10500);   // the first has waited 10.5 s
  assert.equal(seen.logged.map(e => e.key).includes('po'), true);
  open = false; n.tick(10600);
  assert.deepEqual(seen.shown.map(c => c.key), ['fest']);
});

test('the same key never queues twice within 30 s; a refusal once in 10 s', () => {
  const { n, seen } = rig();
  n.push({ kind: 'festival', key: 'f', text: 'Fair' }, 0);
  n.tick(4000);
  n.push({ kind: 'festival', key: 'f', text: 'Fair' }, 5000);
  n.tick(9000);
  n.push({ kind: 'festival', key: 'f', text: 'Fair' }, 31000);
  n.push({ kind: 'refused', key: 'r', text: 'Bag full' }, 40000); n.tick(44000);
  n.push({ kind: 'refused', key: 'r', text: 'Bag full' }, 45000); n.tick(49000);
  n.push({ kind: 'refused', key: 'r', text: 'Bag full' }, 51000);
  assert.deepEqual(seen.shown.map(c => c.key), ['f', 'f', 'r', 'r']);
});

test('settings turn co-op arrivals and forecast warnings off; refusals always show; toasts are one short line', () => {
  assert.equal(wantsToast({ kind: 'player_join' }, { coopArrivals: false }), false);
  assert.equal(wantsToast({ kind: 'forecast_warning' }, { forecastWarnings: false }), false);
  assert.equal(wantsToast({ kind: 'refused' }, { coopArrivals: false, forecastWarnings: false }), true);
  assert.equal(wantsToast({ kind: 'sold', toast: true }), false);
  assert.equal(wantsToast({ kind: 'project', toast: true }), true);
  assert.equal(wantsToast({ kind: 'project' }), false);
  const t = toastText('The river bridge is open: Orchard Rise, Mirela and the east bank are waiting for you');
  assert.ok(t.length <= MAX_CHARS && t.endsWith('…'), t);
});

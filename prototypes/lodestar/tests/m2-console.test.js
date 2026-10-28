// M2 unit tests: the pure parts of the console (knobs, switches, the log, the view, pad navigation, settings, chart,
// link merging) and the console data. Run: node --test prototypes/lodestar/tests/m2-*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { knobModel, detentAngle } from '../js/console/knob.js';
import { pressSwitch } from '../js/console/switch.js';
import { logModel } from '../js/console/machines/teletype.js';
import { createView, gridRef, colName } from '../js/console/view.js';
import { pickNext } from '../js/console/padnav.js';
import { loadSettings, saveSettings, defaults, SETTINGS_KEY, SETTINGS_SPEC } from '../js/console/settings.js';
import { chartClassGrid, CHART_CLASSES } from '../js/render/chart.js';
import { mergeFrames } from '../js/console/link.js';

const root = new URL('../', import.meta.url);
const data = JSON.parse(readFileSync(new URL('data/console.json', root)));

test('a knob reaches every detent by step, set, drag and wheel, and never past either end', () => {
  for (const count of [3, 4, 6]) {
    const k = knobModel({ count, index: 0, dragPx: 26 });
    for (let i = 1; i < count; i++) { k.step(1); assert.equal(k.index, i); }
    assert.equal(k.step(1), 0); assert.equal(k.index, count - 1);
    for (let i = 0; i < count; i++) { k.set(i); assert.equal(k.index, i); }
    k.set(0);
    for (let i = 1; i < count; i++) { assert.equal(k.drag(26, 0), 1); assert.equal(k.index, i); }
    k.set(0); k.endDrag();
    for (let i = 1; i < count; i++) { assert.equal(k.drag(0, -26), 1, 'dragging up turns it clockwise'); }
    assert.equal(k.index, count - 1);
    for (let i = count - 2; i >= 0; i--) { k.wheel(120, 0); assert.equal(k.index, i, 'wheel down = one detent down'); }
    for (let i = 1; i < count; i++) { k.wheel(-1, 1); assert.equal(k.index, i, 'a line-mode notch is one detent'); }
  }
});

test('drag movement at an end is not banked (turning back responds at once)', () => {
  const k = knobModel({ count: 4, index: 3, dragPx: 26 });
  k.drag(500, 0); assert.equal(k.index, 3);
  assert.equal(k.drag(-26, 0), -1); assert.equal(k.index, 2);
});

test('knob drag threshold is the data value (odd knob: 7 px)', () => {
  const k = knobModel({ count: 6, index: 0, dragPx: 7 });
  k.drag(6, 0); assert.equal(k.index, 0); k.drag(1, 0); assert.equal(k.index, 1);
});

test('trackpad wheel deltas accumulate to one detent, never skip', () => {
  const k = knobModel({ count: 6, index: 2 });
  for (let i = 0; i < 4; i++) k.wheel(-10, 0);
  assert.equal(k.index, 2);
  k.wheel(-10, 0); assert.equal(k.index, 3);
  k.wheel(-400, 0); assert.equal(k.index, 4, 'one burst = one detent');
});

test('detent angles spread symmetrically over the sweep', () => {
  assert.equal(detentAngle(0, 6, 270), -135); assert.equal(detentAngle(5, 6, 270), 135);
  assert.equal(detentAngle(0, 1), 0);
});

test('tool bank: one switch up at a time; pressing the up one drops it; a capped one never moves', () => {
  const items = data.tools.map(t => ({ ...t, locked: !!t.unlock }));
  let v = null;
  v = pressSwitch(v, 'wall', items); assert.equal(v, 'wall');
  v = pressSwitch(v, 'road', items); assert.equal(v, 'road', 'raising ROAD drops WALL');
  v = pressSwitch(v, 'road', items); assert.equal(v, null);
  assert.equal(pressSwitch('build', 'rail', items), 'build', 'RAIL is capped until unlocked');
});

test('teletype log pages (never scrolls) and pins', () => {
  const log = logModel();
  for (let i = 0; i < 25; i++) log.add({ text: `line ${i}` });
  assert.deepEqual(log.visible(10).map(l => l.text), Array.from({ length: 10 }, (_, i) => `line ${15 + i}`));
  log.older(10); assert.equal(log.visible(10)[0].text, 'line 5');
  log.older(10); assert.equal(log.visible(10)[0].text, 'line 0');
  log.older(10); assert.equal(log.page, 2, 'no page past the oldest');
  log.newer(); log.newer(); assert.equal(log.page, 0);
  const last = log.visible(10).at(-1); log.pin(last); assert.equal(log.pinned.text, 'line 24');
  log.unpin(); assert.equal(log.pinned, null);
});

test('view: north is up — panning north lowers y and moves the picture down the screen', () => {
  const v = createView({ size: [1536, 1536], ppc: 2 }); v.setScreen(400, 400);
  const before = v.cy, [, sy0] = v.toScreen(768, 768);
  v.panDir(0, -1, 100, 0.5);
  assert.ok(v.cy < before); assert.equal(v.cx, 768);
  const [, sy1] = v.toScreen(768, 768); assert.ok(sy1 > sy0, 'what was in the middle slides down');
});

test('view: toScreen and toCell are inverses, and zoomAt keeps the anchor cell under the anchor', () => {
  const v = createView({ size: [1536, 1536], ppc: 2 }); v.setScreen(640, 480);
  const [x, y] = v.toCell(123, 321); const [sx, sy] = v.toScreen(x, y);
  assert.ok(Math.abs(sx - 123) < 1e-9 && Math.abs(sy - 321) < 1e-9);
  const before = v.toCell(500, 100); v.zoomAt(8, 500, 100); const after = v.toCell(500, 100);
  assert.ok(Math.abs(before[0] - after[0]) < 1e-9 && Math.abs(before[1] - after[1]) < 1e-9);
});

test('grid references: one square per 64 cells, letters then double letters', () => {
  assert.equal(gridRef(0, 0), 'A1'); assert.equal(gridRef(64 * 13 + 5, 64 * 11), 'N12');
  assert.equal(colName(25), 'Z'); assert.equal(colName(26), 'AA'); assert.equal(colName(31), 'AF');
});

test('pad navigation picks the nearest control in the pressed direction', () => {
  const r = (l, t) => ({ r: { left: l, top: t, right: l + 50, bottom: t + 50 } });
  const a = r(0, 0), right = r(100, 0), far = r(300, 0), below = r(0, 100), diag = r(90, 90);
  const items = [a, right, far, below, diag];
  assert.equal(pickNext(items, a, 1, 0), right);
  assert.equal(pickNext(items, a, 0, 1), below);
  assert.equal(pickNext(items, right, -1, 0), a);
  assert.equal(pickNext([a], a, 1, 0), null);
});

test('settings: defaults when empty, bad values ignored, a throwing storage never breaks the game', () => {
  const mem = new Map(); const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(loadSettings(store), defaults());
  mem.set(SETTINGS_KEY, JSON.stringify({ volume: 2, crt: false, quality: 9, hum: 'yes' }));
  const s = loadSettings(store);
  assert.equal(s.volume, 2); assert.equal(s.crt, false); assert.equal(s.quality, SETTINGS_SPEC.quality.default); assert.equal(s.hum, true);
  assert.ok(saveSettings({ ...s, voice: false }, store)); assert.equal(loadSettings(store).voice, false);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadSettings(broken), defaults());
  assert.equal(saveSettings(s, broken), false);
  mem.set(SETTINGS_KEY, '{not json'); assert.deepEqual(loadSettings(store), defaults());
});

test('chart downsample keeps a cliff, lava or ore cell however small (drawn where the world has it)', () => {
  const N = 16, EDGE = 1 << 30;
  const cells = new Uint32Array(N * N);                 // all mat 0 (land)
  cells[5 * N + 6] = EDGE; cells[1 * N + 13] = 2; cells[12 * N + 2] = 3;
  const chartOf = m => ['land', 'forest', 'lava', 'ore'][m];
  const g = chartClassGrid((x, y) => cells[y * N + x], N, 4, chartOf);
  const at = (x, y) => CHART_CLASSES[g[(y >> 2) * 4 + (x >> 2)]];
  assert.equal(at(6, 5), 'cliff'); assert.equal(at(13, 1), 'lava'); assert.equal(at(2, 12), 'ore'); assert.equal(at(9, 9), 'land');
});

test('frames merged in one display frame keep every event and chunk, and the newest fields', () => {
  const m = mergeFrames([
    { tick: 1, base: 'home', size: [64, 64], chunks: [{ cx: 0 }], events: [{ e: 'a' }], fields: { gas: 1 } },
    { tick: 2, events: [{ e: 'b' }], fields: { fog: 2 }, hud: { day: 1 } },
    { tick: 3, fields: { gas: 3 } },
  ]);
  assert.equal(m.tick, 3); assert.equal(m.chunks.length, 1); assert.deepEqual(m.events.map(e => e.e), ['a', 'b']);
  assert.deepEqual(m.fields, { gas: 3, fog: 2 }); assert.deepEqual(m.hud, { day: 1 });
  assert.equal(mergeFrames([]), null);
});

test('console.json: every machine sits in a group and a place; the range, filter and time knobs match the plan', async () => {
  const groups = new Set(data.groups.map(g => g.id));
  assert.deepEqual([...groups], ['front', 'logistics', 'arcane', 'space']);
  const ids = new Set();
  for (const m of data.machines) {
    assert.ok(groups.has(m.group), m.id); assert.ok(['desk', 'drawer'].includes(m.place), m.id);
    assert.ok(m.unlock, m.id); assert.ok(!ids.has(m.id), `duplicate ${m.id}`); ids.add(m.id);
    if (m.unlock !== 'start') assert.ok(m.arrives, `${m.id} says what delivers it`);
  }
  assert.deepEqual(data.range.detents, [0.25, 0.5, 1, 2, 4, 8]);
  assert.deepEqual(data.filters.map(f => f.id), ['sight', 'ore', 'flow', 'threat']);
  assert.deepEqual(data.time.detents, [0, 20, 40, 80]);
  assert.deepEqual(data.tools.map(t => t.id), ['build', 'wall', 'road', 'rail', 'order', 'clear']);
  assert.deepEqual(data.lamps.map(l => l.id), ['raid', 'fire', 'convoy', 'hq', 'base']);
  // every machine in the registry has a console.json row
  const src = readFileSync(new URL('js/console/machines/index.js', root), 'utf8');
  for (const [, id] of src.matchAll(/^\s+(\w[\w-]*):\s*\(\)/gm)) assert.ok(ids.has(id), `registry machine ${id} has no console.json row`);
});

test('changelog.json is a valid What\'s new file (newest first, ids unique)', () => {
  const c = JSON.parse(readFileSync(new URL('data/changelog.json', root)));
  assert.ok(Array.isArray(c.entries));
  const ids = c.entries.map(e => e.id); assert.equal(new Set(ids).size, ids.length);
  for (const e of c.entries) { assert.ok(e.date && e.title && Array.isArray(e.items)); }
});

test('no banned or third-party names in the console data or player-facing console text', () => {
  const banned = /\b(heroic|mythic|keystone|war mode|horde|alliance|hearthstone|delve|renown|rested|honored|revered|exalted|garrote|prowl|barkskin|blink|counterspell|consecration|hellfire|starfall|soulbound|flight path|attunement|muster)\b|ember|veil/i;
  const files = ['data/console.json', 'data/changelog.json', ...readdirSync(new URL('js/console/machines/', root)).map(f => `js/console/machines/${f}`), 'js/console/title.js', 'js/console/desk.js', 'js/console/stub/world.js'];
  for (const f of files) {
    let txt = readFileSync(new URL(f, root), 'utf8');
    // a lamp that blinks is a lamp state in code, not a name; data files are checked for the word as well
    if (f.endsWith('.js')) txt = txt.replace(/'blink'|\bblink\b(?=[\s:'"\]}),])/g, '');
    const m = txt.match(banned);
    assert.equal(m, null, `${f} contains "${m?.[0]}"`);
  }
});

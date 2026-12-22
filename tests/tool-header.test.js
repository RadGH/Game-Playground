// shared/tool-header.js (tools overhaul T1, 2026-12-15): the pure helpers, and every page on the Tools page wired to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { helpOrder, chosenTab, scrollToShow, deviceInHand, TOOLS_URL, shareUrl, pictureName, isBlankPixels, REPORT_SLUG } from '../shared/tool-header.js';
import { existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
// the 22 tools on games.radgh.com/tools (rads-game-server/site/tools.json) + the pages they link to as tabs
const PAGES = {
  tabard: 'avatar-3d/tabard/index.html', housekit: 'housekit/index.html', treekit: 'treekit/index.html',
  biomekit: 'biomekit/index.html', 'biome-styles': 'biome-styles/index.html', waterkit: 'waterkit/index.html',
  dungeonkit: 'dungeonkit/index.html', planetkit: 'planetkit/index.html', realmkit: 'realmkit/index.html',
  drivekit: 'drivekit/index.html', faunakit: 'faunakit/index.html', crowdkit: 'crowdkit/index.html',
  schedulekit: 'schedulekit/index.html', uikit: 'uikit/index.html', netkit: 'netkit/index.html',
  vehiclekit: 'vehiclekit/index.html', iconkit: 'iconkit/index.html', spellkit: 'avatar-3d/spellkit/index.html',
  'spellkit-range': 'avatar-3d/spellkit/range/index.html', sfx: 'sfx/index.html', 'sfx-music': 'sfx/music.html',
  worldbuild: 'worldbuild/index.html', namegen: 'namegen/index.html', 'tune-demo': 'shared/tune-demo.html',
  transitkit: 'transitkit/index.html',
};

test('the back button goes to the tools page', () => {
  assert.equal(TOOLS_URL, 'https://games.radgh.com/tools/');
});

test('Help lists the device in hand first and skips empty sections', () => {
  const help = { keys: [['W', 'walk']], touch: [['Tap', 'go']], pad: [] };
  assert.deepEqual(helpOrder(help, 'touch').map(([k]) => k), ['touch', 'keys']);
  assert.deepEqual(helpOrder(help, 'keys').map(([k]) => k), ['keys', 'touch']);
  assert.deepEqual(helpOrder(help, 'pad').map(([k]) => k), ['keys', 'touch'], 'no pad rows: nothing to put first');
  assert.deepEqual(helpOrder({}, 'keys'), []);
});

test('the device in hand: a controller beats touch beats keys', () => {
  const win = (pads, coarse) => ({ navigator: { getGamepads: () => pads }, matchMedia: () => ({ matches: coarse }) });
  assert.equal(deviceInHand(win([{ connected: true }], true)), 'pad');
  assert.equal(deviceInHand(win([null], true)), 'touch');
  assert.equal(deviceInHand(win([], false)), 'keys');
  assert.equal(deviceInHand({}), 'keys');
});

test('a tab row scrolls only as far as needed to show the chosen tab', () => {
  assert.equal(scrollToShow(0, 300, 40, 80), 0, 'already in view');
  assert.equal(scrollToShow(0, 300, 400, 80, 28), 400 + 80 + 28 - 300, 'off the right edge: scrolled until it shows');
  assert.equal(scrollToShow(200, 300, 100, 80, 28), 72, 'off the left edge');
  assert.equal(scrollToShow(50, 300, 10, 80, 28), 0, 'never below zero');
});

test('the chosen tab is found however a page marks it', () => {
  const nav = sel => ({ querySelector: s => (s.split(', ').includes(sel) ? { sel } : null) });
  for (const sel of ['[aria-selected="true"]', '.on', '.is-on', '[aria-current="page"]']) assert.ok(chosenTab(nav(sel)), sel);
  assert.equal(chosenTab(null), null);
});

test('every tool page uses the shared header and has no old back link of its own', () => {
  for (const [id, path] of Object.entries(PAGES)) {
    const html = readFileSync(new URL(path, ROOT), 'utf8');
    assert.match(html, /tool-header\.css"/, `${id}: loads shared/tool-header.css`);
    assert.match(html, /import \{ toolHeader \} from '[./]*\/?(\.\.\/)*(shared\/)?tool-header\.js'/, `${id}: calls toolHeader`);
    assert.match(html, new RegExp(`id: ['"]${id}['"]`), `${id}: names itself`);
    assert.doesNotMatch(html, /Back to tools<\/a>/, `${id}: no old "Back to tools" link`);
    assert.doesNotMatch(html, /class="[a-z]+-back"/, `${id}: no old xx-back link`);
    assert.doesNotMatch(html, /<div class="topbar"|<header class="topbar/, `${id}: no old shared topbar`);
  }
});

test('the module itself shows no browser tooltips and keeps 44 px targets', () => {
  const js = readFileSync(new URL('shared/tool-header.js', ROOT), 'utf8');
  const css = readFileSync(new URL('shared/tool-header.css', ROOT), 'utf8');
  assert.doesNotMatch(js, /\.title\s*=|setAttribute\('title'|\btitle="/, 'no title= tooltips (lessons rule 9)');
  for (const rule of ['.th .th-back {', '.th .th-btn {']) {
    const body = css.slice(css.indexOf(rule), css.indexOf('}', css.indexOf(rule)));
    assert.match(body, /min-width: 44px/, rule); assert.match(body, /height: 44px/, rule);
  }
  assert.match(css, /\.th \.th-tabs \{[^}]*flex-wrap: nowrap[^}]*overflow-x: auto/, 'tabs stay on one row and scroll');
});

// ---- T2 (2026-12-15): Share, Picture, What's new, Report a bug, controller
test('Share merges the view into the address and drops empty keys', () => {
  const at = 'https://games.radgh.com/playground/housekit/?mode=one&seed=4#x';
  assert.equal(shareUrl(at, {}), at);
  assert.equal(shareUrl(at, { seed: 9, view: 'top' }), 'https://games.radgh.com/playground/housekit/?mode=one&seed=9&view=top#x');
  assert.equal(shareUrl(at, { mode: null, seed: '' }), 'https://games.radgh.com/playground/housekit/#x');
  assert.equal(shareUrl(at, { walk: false, n: 0 }), 'https://games.radgh.com/playground/housekit/?mode=one&seed=4&n=0#x', 'false removes, 0 stays');
  assert.equal(new URL(shareUrl(at, { at: '10,20' })).searchParams.get('at'), '10,20');
});

test('a saved picture gets a plain name: tool, view, date', () => {
  const d = new Date(2026, 11, 5);
  assert.equal(pictureName('housekit', 'One house', d), 'housekit-one-house-2026-12-05.png');
  assert.equal(pictureName('tabard', '', d), 'tabard-2026-12-05.png');
  assert.equal(pictureName('', 'Ça va? / Æ', d), 'tool-ca-va-2026-12-05.png');
});

test('a picture read after the 3D view was cleared counts as blank', () => {
  assert.equal(isBlankPixels(new Uint8ClampedArray(16)), true, 'all transparent');
  assert.equal(isBlankPixels(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255])), true, 'all black');
  assert.equal(isBlankPixels(new Uint8ClampedArray([0, 0, 0, 255, 9, 0, 0, 255])), false);
  assert.equal(isBlankPixels(null), true);
});

test('every tool page has What\'s new, and every changelog is valid, newest first, with today\'s two entries', () => {
  const seen = new Set();
  for (const [id, path] of Object.entries(PAGES)) {
    const html = readFileSync(new URL(path, ROOT), 'utf8');
    const m = /news: (?:'([^']+)'|\{ url: '([^']+)')/.exec(html);
    assert.ok(m, `${id}: passes news`);
    const file = new URL(m[1] || m[2], new URL(path, ROOT));
    assert.ok(existsSync(file), `${id}: ${file.pathname} exists`);
    if (seen.has(file.href)) continue;
    seen.add(file.href);
    const { entries } = JSON.parse(readFileSync(file, 'utf8'));
    // pages that existed at the tools overhaul (2026-12-15) carry its two entries; a page made later starts with its own
    const fromOverhaul = entries.at(-1).date <= '2026-12-15';
    assert.ok(entries.length >= (fromOverhaul ? 3 : 1), `${id}: at least ${fromOverhaul ? 3 : 1} entries`);
    const ids = entries.map(e => e.id);
    assert.equal(new Set(ids).size, ids.length, `${id}: ids unique`);
    for (let i = 1; i < entries.length; i++) assert.ok(entries[i - 1].date >= entries[i].date, `${id}: newest first (${entries[i].id})`);
    for (const e of entries) {
      assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, `${id}: ${e.id} date`);
      assert.ok(e.title && e.items?.length, `${id}: ${e.id} has a title and items`);
      for (const it of e.items) assert.doesNotMatch(it, /\.(js|mjs|json|html|css)\b|[a-z]+[A-Z][a-z]+\(/, `${id}: ${e.id} in player language`);
    }
    if (fromOverhaul) assert.ok(ids.includes('2026-12-15-header') && ids.includes('2026-12-15-share'), `${id}: today's two entries`);
  }
});

test('Report a bug posts under the one tools slug, where check-report-routes finds it', () => {
  assert.equal(REPORT_SLUG, 'tools');
  const js = readFileSync(new URL('shared/tool-header.js', ROOT), 'utf8');
  assert.match(js, /createReporter\(\{[\s\S]{0,200}?\bgame:\s*'tools'/, 'the slug is written where tools/check-report-routes.mjs reads it');
  assert.match(js, /tool: o\.id/, 'the kit id goes in the detail');
  // pages with their own reporter keep it (one Report row only)
  for (const id of ['realmkit', 'drivekit']) assert.match(readFileSync(new URL(PAGES[id], ROOT), 'utf8'), /report: false/, id);
});

test('one controller navigation: Tabard\'s copy is gone, pages that drive with the pad tell the header', () => {
  assert.equal(existsSync(new URL('avatar-3d/tabard/js/pad-nav.js', ROOT)), false);
  assert.doesNotMatch(readFileSync(new URL('avatar-3d/tabard/js/page.js', ROOT), 'utf8'), /pad-nav/);
  for (const f of ['dungeonkit/js/page.js', 'biome-styles/js/main.js', 'worldbuild/js/app.js']) {
    assert.match(readFileSync(new URL(f, ROOT), 'utf8'), /currentHeader\(\)\?\.padBusy\(/, f);
  }
  for (const f of ['dungeonkit/js/page.js', 'drivekit/js/page.js']) assert.doesNotMatch(readFileSync(new URL(f, ROOT), 'utf8'), /createPadNav\(/, `${f}: no second pad navigation`);
});

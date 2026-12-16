// shared/tool-header.js (tools overhaul T1, 2026-12-15): the pure helpers, and every page on the Tools page wired to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { helpOrder, chosenTab, scrollToShow, deviceInHand, TOOLS_URL } from '../shared/tool-header.js';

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

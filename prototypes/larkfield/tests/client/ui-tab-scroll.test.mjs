// A window re-render keeps scroll positions: the sideways tab row stays put on a tab change (the Farm / Log tabs on a
// phone), the picked tab is brought into view, and each tab's list is where you left it while the window stays open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openWin, closeAll } from '../../js/client/ui/kit.js';

// Just enough of a page: setting innerHTML makes a fresh tab row and body (scrolled to 0), as a browser would.
const intoView = [];
const node = (tag, dataset = {}) => ({ tagName: tag, dataset, scrollTop: 0, scrollLeft: 0, className: '', classList: [], parentElement: null, addEventListener() {} });
function windowEl() {
  let nav, body;
  const el = { ...node('SECTION'), setAttribute() {}, contains: () => false,
    set innerHTML(html) { nav = node('NAV', { scrollKey: 'tabs' }); body = node('DIV', { scrollKey: 'body' }); this.picked = /data-tab="([^"]+)" aria-selected="true"/.exec(html)?.[1]; },
    querySelectorAll: s => (s === '*' ? [nav, body] : []),
    querySelector(s) {
      if (s === '.lf-win-body') return body;
      if (s.startsWith('[data-tab]')) return { scrollIntoView: o => intoView.push([this.picked, o]) };
      return null;
    },
    get nav() { return nav; } };
  return el;
}
globalThis.addEventListener = () => {};
globalThis.document = {
  activeElement: null, getElementById: () => null, body: { append() {} },
  createElement: tag => (tag === 'section' ? windowEl() : { className: '', classList: { contains: () => false }, append() {}, addEventListener() {}, remove() {}, isConnected: false }),
};

const open = () => openWin({ id: 'jr', chrome: false, focus: false, render: () => '', tabs: ['today', 'farm', 'log'].map(id => ({ id, label: id })) });

test('a tab change keeps the tab row where it was and shows the picked tab', () => {
  const w = open();
  w.el.nav.scrollLeft = 320;
  intoView.length = 0;
  w.setTab('farm');
  assert.equal(w.el.nav.scrollLeft, 320);
  assert.deepEqual(intoView, [['farm', { inline: 'nearest', block: 'nearest' }]]);
  w.render();
  assert.equal(intoView.length, 1, 'a plain redraw never moves a row the player has swiped');
  assert.equal(w.el.nav.scrollLeft, 320);
  closeAll();
});

test('each tab keeps its own list position until the window closes', () => {
  let w = open();
  w.body.scrollTop = 150;
  w.setTab('log');
  assert.equal(w.body.scrollTop, 0, 'a tab not seen yet starts at the top');
  w.body.scrollTop = 40;
  w.setTab('today');
  assert.equal(w.body.scrollTop, 150);
  w.setTab('log');
  assert.equal(w.body.scrollTop, 40);
  closeAll();
  w = open();
  w.setTab('log');
  assert.equal(w.body.scrollTop, 0);
  closeAll();
});

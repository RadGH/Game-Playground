// The loot window (owner: items never drop on the ground — they are taken from corpses, chests and bags in a window;
// gold must be taken). Every player sees only their OWN share, rolled for them. The world stays visible behind it
// (right side on a desktop, a bottom sheet on a phone). Opened by the play screen with the server's 'win' message.
//
//   app.openWindow('loot', { id, name, allowed, why, gold, items, quest, boxes })   → .win-loot  (.loot-row[data-item], [data-act="all"])
// Area looting: the server puts every body of yours within 10 m into one window (items carry `box` + `from`); Take all
// and Take gold sweep them all; an emptied window closes itself. The interact key (E unless rebound) is Take all while
// the window is open (owner report #170: "Press E to loot all from a loot bag"); the button shows the key.
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { itemCell } from './win-bag.js';
import { fmt } from '../../../../../shared/format.js';
import { hintFor } from '../input/bindings.js';

/**
 * While window `w` is open, the interact key (keyboard; the play screen's own input is paused under a window) presses
 * the window's Take all. The key that OPENED the window is not counted (a held key repeats; only a fresh press counts).
 * Shared by the loot window and the arena's reward window.
 */
export function interactTakesAll(app, w, sel = '[data-act="all"]') {
  if (w._takeAllKey) return;
  const keys = () => app.bindings?.interact?.keys || ['KeyE'];
  const onKey = e => {
    if (!w.open) { removeEventListener('keydown', onKey, true); w._takeAllKey = null; return; }
    if (e.repeat || !keys().includes(e.code) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    const b = w.el?.querySelector(sel);
    if (!b || b.disabled) return;
    e.preventDefault(); e.stopPropagation();
    b.click();
  };
  w._takeAllKey = onKey;
  addEventListener('keydown', onKey, true);
}
/** The key hint shown on Take all ('' on touch screens and pads). */
export const takeAllKey = app => {
  const k = app.device === 'keys' || !app.device ? hintFor(app.bindings || {}, 'interact', 'keys') : '';
  return k ? ` <span class="ow-key">${esc(k)}</span>` : '';
};

export function open(app, opts = {}) {
  app.lastLoot = opts;
  const w = openWin({
    id: 'loot', title: opts.name || 'Remains', cls: 'win-loot', size: 'narrow', clear: true,
    render: (body, tab, w) => render(app, body, w),
    foot: (el, w) => foot(app, el, w),
    onClose: () => { if (app.lastLoot?.id) app.act('loot-close', { id: app.lastLoot.id }); app.lastLoot = null; },
  });
  w.heading = opts.name || 'Remains';     // a second box opened while one is showing: its own name
  w.data.box = opts;
  w.render();
  // the first useful button: Take all (lessons rule 27)
  (w.el.querySelector('[data-act="all"]') || w.el.querySelector('.loot-row [data-act="take"]'))?.focus?.({ preventScroll: true });
  interactTakesAll(app, w);
  return w;
}

function render(app, body, w) {
  const L = w.data.box || app.lastLoot || {};
  app.lastLoot = L;
  if (!L.allowed) return `<div class="loot-none"><p><b>Nothing in here is yours.</b></p><p class="ow-dim">${esc(L.why || 'Only those who helped get a share.')}</p></div>`;
  const rows = [];
  if (L.gold) rows.push(`<div class="loot-row loot-gold"><span class="bag-ico">${glyph('coin', 26)}</span><span class="bag-txt"><b class="ow-gold">${fmt(L.gold)} gold</b><small>Gold has to be picked up</small></span><button type="button" class="ow-btn ow-small" data-act="gold">Take gold</button></div>`);
  for (const it of L.items || []) {
    const from = it.from ? `<span class="loot-from">${esc(it.from)}</span>` : '';
    rows.push(`<div class="loot-row" data-item="${esc(it.id)}">${itemCell(it, `loot:${L.id}:${it.id}`, { cls: 'loot-cell', extra: from })}<button type="button" class="ow-btn ow-small" data-act="take" data-id="${esc(it.id)}" data-from="${esc(it.box || L.id)}">Take</button></div>`);
  }
  // everything taken: the window goes away by itself (owner 2026-11-25)
  if (!rows.length) { if (!L.quest) setTimeout(() => { if (w.open && w.data.box === L) w.close(); }, 250); return `<p class="ow-empty">${L.quest ? 'Taken.' : 'You took everything.'}</p>`; }
  return `<div class="loot-list">${rows.join('')}</div>`;
}

function foot(app, el, w) {
  const L = w.data.box || {};
  const any = L.allowed && (L.gold || (L.items || []).length);
  el.innerHTML = `${any ? `<button type="button" class="ow-btn ow-primary" data-act="all" data-primary>${glyph('check', 18)}Take all${takeAllKey(app)}</button>` : ''}<button type="button" class="ow-btn ow-ghost" data-act="close">Close</button>`;
  const go = (a, extra = {}) => app.act(a, { id: L.id, ...extra });
  el.querySelector('[data-act="all"]')?.addEventListener('click', () => { go('loot-all'); app.sfx('loot.normal'); });
  el.querySelector('[data-act="close"]').onclick = () => w.close();
  w.body.querySelector('[data-act="gold"]')?.addEventListener('click', () => { go('loot-gold'); app.sfx('coin'); });
  w.body.querySelectorAll('[data-act="take"]').forEach(b => { b.onclick = () => { go('loot-take', { item: b.dataset.id, from: b.dataset.from }); app.sfx('loot.common'); }; });
  // a click on the item itself takes it too (one step less with a mouse)
  w.body.querySelectorAll('.loot-cell').forEach(b => { b.onclick = () => b.parentElement.querySelector('[data-act="take"]')?.click(); });
}

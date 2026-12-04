// Small UI kit every Wyrmroad screen uses: element helpers, sheets (the windows that open over a screen — Esc / B /
// the × close them, one scroller each), and the corner ☰ button. Styles: css/wyrmroad.css (.wr-*). Sheets are the
// playground UI Kit's windows (uikit/js/windows.js) in Wyrmroad's look: the stack, Esc, the backdrop, the first useful
// control focused, full screen when a sheet fills the phone (lessons rule 85), the 350 ms tap guard (rule 86).
import { icon } from './icons.js';
import { esc } from './text.js';
import { createWindows } from '../../../../uikit/js/windows.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** A button's html: icon + label (+ the key it answers to, rule 18). */
export function btn(label, { ic = null, cls = '', act = '', key = '', attrs = '' } = {}) {
  return `<button type="button" class="wr-btn ${cls}" ${act ? `data-act="${act}"` : ''} ${attrs}>${ic ? icon(ic) : ''}<span>${esc(label)}</span>${key ? `<kbd>${esc(key)}</kbd>` : ''}</button>`;
}

const SHEETS = createWindows({
  classes: { shade: 'wr-sheet', clear: 'wr-sheet-clear', full: 'wr-sheet-full', win: 'wr-sheet-card', size: s => `wr-sheet-${s}`, head: 'wr-sheet-head', sub: 'wr-sheet-sub', x: 'wr-x',
    tabs: 'wr-sheet-tabs', tab: 'wr-sheet-tab', badge: 'wr-sheet-badge', body: 'wr-sheet-body', foot: 'wr-sheet-foot', primary: 'wr-primary', card: null, clsOn: 'shade' },
  closeIcon: icon('close'), backdrop: 'click', dialogs: '.modal', escStopsAll: true,
});
/**
 * Open a sheet over the current screen. body = html. Returns { el, body, close }. onClose runs once when it closes.
 * wide: a big window (inventory, peddler); the sheet's .wr-sheet-body is its only scroller.
 */
export function openSheet({ title, body = '', cls = '', onClose = null, wide = false, closeLabel = 'Close' } = {}) {
  const w = SHEETS.open({ title: title || '', body, cls, size: wide ? 'wide' : '', closeLabel, onClose: () => onClose?.(), focus: false });
  // the first useful control gets the focus once the caller has filled the sheet (lessons rule 27), else the ×
  setTimeout(() => (w.el.querySelector('.wr-sheet-body button, .wr-sheet-body input, .wr-sheet-body textarea') || w.el.querySelector('.wr-x'))?.focus({ preventScroll: true }), 30);
  return { el: w.shade, body: w.body, close: () => w.close(), get closed() { return w.closed; } };
}
export const topSheet = () => { const w = SHEETS.top(); return w && { el: w.shade, body: w.body, close: () => w.close() }; };
export const anySheet = () => SHEETS.count() > 0 || !!document.querySelector('.modal');
export function closeAllSheets() { SHEETS.closeAll(); }

/** A short line that appears at the bottom of the screen for a moment (menus only; the HUD has its own toasts). */
export function note(text, kind = '') {
  let box = $('#wr-note');
  if (!box) { box = document.createElement('div'); box.id = 'wr-note'; box.setAttribute('role', 'status'); document.body.append(box); }
  box.className = `wr-note show ${kind}`; box.textContent = text;
  clearTimeout(note.t); note.t = setTimeout(() => box.classList.remove('show'), 2600);
}

// While a window is open, everything under it is hidden from screen readers (and from the screen-text checks):
// the screen (#ui) and any lower window. Shared windows (.modal: dialogs, What's new, credits, sign-in) count too.
const layering = () => {
  const layers = [...document.querySelectorAll('body > .wr-sheet, body > .modal, body > .rgs-signin')];
  const ui = document.getElementById('ui');
  if (ui) { if (layers.length) ui.setAttribute('aria-hidden', 'true'); else ui.removeAttribute('aria-hidden'); }
  layers.forEach((el, i) => { if (i < layers.length - 1) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); });
};
new MutationObserver(layering).observe(document.body, { childList: true });

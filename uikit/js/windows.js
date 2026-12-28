// Windows and panels: every in-game window is one framed panel — a header with the title and a close button, optional
// tabs, ONE scroller (the body), an optional footer. Windows stack; Esc / the pad's B (through the menu navigation's
// back) / the × / the backdrop close the top one. One window per id: opening it again redraws it in place.
// Built in:
//   - a redraw keeps every scroller where the player left it, up/down and sideways, plus the focused control (lessons
//     rule 12 — Oathwild's class tree jumped back to the start every 2 s);
//   - opening focuses the first useful control, never the close button (rule 27);
//   - a window measured at ≥ 90 % of the screen both ways goes full screen and stays so while open (rule 85);
//   - the 350 ms tap guard (rule 86, tapguard.js);
//   - a shared dialog on top handles its own Esc (dialog.js, What's new, credits, sign-in).
// Generalised from Oathwild js/client/ui/kit.js (which Larkfield copied whole) and Wyrmroad's openSheet.
//
// Each game keeps its look through `classes` (its own CSS names) — or uses the kit's css/uikit.css (prefix 'uk') with
// a theme (theme.js). The markup is
//   <div shade [clear] [full]> <section win [size] role=dialog> [<div card>] <header head><h2/>[<span sub/>]<button x/></header>
//   [<nav tabs><button tab/>…</nav>] <div body/> [<footer foot/>] [</div>] </section> </div>
//
//   const W = createWindows({ classes: CLASSES.oathwild, closeIcon: glyph('x', 22) })
//   const w = W.open({ id, title, sub, size, cls, tabs, tab, render(body, tab, w), foot, onClose, clear, focus })
//   w.render() · w.close() · w.setTab(id) · w.follow(app, type, sig) · w.el / w.body / w.footEl / w.shade
//   W.top() · W.find(id) · W.count() · W.closeAll() · W.onChange(fn) · W.back() (close the top one; true if one closed)
import { tapGuard } from './tapguard.js';
import { focusQuiet as sharedFocusQuiet } from '../../shared/tooltip.js';

export const CLASSES = {
  uk: { shade: 'uk-shade', clear: 'uk-clear', full: 'uk-full', win: 'uk-win', size: s => `uk-${s}`, head: 'uk-win-head', sub: 'uk-win-sub', x: 'uk-x',
    tabs: 'uk-tabs', tab: 'uk-tab', badge: 'uk-badge', body: 'uk-win-body', foot: 'uk-win-foot', primary: 'uk-primary', card: null, clsOn: 'win' },
  oathwild: { shade: 'ow-shade', clear: 'ow-clear', full: 'ow-full', win: 'ow-win', size: s => `ow-${s}`, head: 'ow-win-head', sub: 'ow-win-sub', x: 'ow-x',
    tabs: 'ow-tabs', tab: 'ow-tab', badge: 'ow-badge', body: 'ow-win-body', foot: 'ow-win-foot', primary: 'ow-primary', card: null, clsOn: 'win' },
};
/** Shared windows that handle their own Esc (the kit's windows step aside while one is open). */
export const SHARED_DIALOGS = '.gdlg, .wn-modal, .cr-modal, .rgs-signin';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- keep the view across a redraw: scroll positions of every scroller + the focused control, by a stable key
// (2026-12-28, Far Wilds owner report "when changing class, it scrolls to the top … on ALL screens"; lessons rule on
// redraws): a key never includes a state class (a picked card's fw-sel / is-on / selected …) and siblings are counted
// by their classes without those, so picking a card moves no key; the root itself and every scrolling box ABOVE it (a
// window's own section, its backdrop .uk-shade, a full-screen .fw-screen's host) are kept too — replacing the root's
// content shrinks it for a moment and the browser drops those boxes to the top.
const IGNORED_CLASSES = /^(pad-focus|is-|ow-on|uk-on|on$|active$|selected$)|(^|-)(sel|selected|picked|current|active|on|off|open|done|ready|locked|full|eased|winopen)$/;
const keyClasses = n => [...n.classList].filter(c => !IGNORED_CLASSES.test(c)).sort().join('.');
export function viewKey(node, root) {
  if (node.dataset?.scrollKey) return 'k:' + node.dataset.scrollKey;
  const parts = [];
  for (let n = node; n && n !== root; n = n.parentElement) {
    const cls = keyClasses(n);
    const data = n.dataset ? Object.entries(n.dataset).filter(([k]) => k !== 'scrollKey').map(([k, v]) => `${k}=${v}`).sort().join(',') : '';
    const same = n.parentElement ? [...n.parentElement.children].filter(c => c.tagName === n.tagName && keyClasses(c) === cls) : [];
    parts.push(`${n.tagName}.${cls}[${data}]#${same.indexOf(n)}`);
  }
  return parts.reverse().join('>');
}
/** The root and the boxes above it that scroll (up to the page), outermost last. */
const scrollersUp = root => { const out = []; for (let n = root; n && n !== document.documentElement; n = n.parentElement) if (n.scrollTop || n.scrollLeft || n === root) out.push(n); return out; };
export function keepView(root) {
  const scrolls = [];
  for (const n of root.querySelectorAll('*')) if (n.scrollTop || n.scrollLeft) scrolls.push([viewKey(n, root), n.scrollTop, n.scrollLeft]);
  const up = scrollersUp(root).map(n => [n, n.scrollTop, n.scrollLeft]);
  const f = document.activeElement && root.contains(document.activeElement) ? viewKey(document.activeElement, root) : null;
  return { scrolls, up, focus: f };
}
export function restoreView(root, kept, focusQuiet = sharedFocusQuiet) {
  for (const [n, top, left] of kept.up || []) { if (n.scrollTop !== top) n.scrollTop = top; if (n.scrollLeft !== left) n.scrollLeft = left; }
  if (!kept.scrolls.length && !kept.focus) return;
  const byKey = new Map();
  for (const n of root.querySelectorAll('*')) byKey.set(viewKey(n, root), n);
  for (const [k, top, left] of kept.scrolls) { const n = byKey.get(k); if (n) { n.scrollTop = top; n.scrollLeft = left; } }
  if (kept.focus) focusQuiet(byKey.get(kept.focus));
}
/**
 * Redraw a screen that is not a window (a full-screen page drawn with innerHTML: a creator, a title, a shop) keeping
 * every scroller and the focused control: `redrawKeeping(host, html)` or `redrawKeeping(host, () => { …draw… })`.
 */
export function redrawKeeping(root, draw, focusQuiet = sharedFocusQuiet) {
  const kept = keepView(root);
  if (typeof draw === 'function') draw(); else root.innerHTML = draw;
  restoreView(root, kept, focusQuiet);
}

/** Rule 85 as a pure test: a box this big on this screen is full screen. */
export const fillsScreen = (w, h, vw, vh, at = 0.9) => w >= vw * at && h >= vh * at;

/**
 * @param {object} o
 * @param {object} [o.classes]   class names (CLASSES.uk default; see the markup above). `card` adds an inner wrapper
 *                               (Wyrmroad's .wr-sheet-card); `clsOn: 'shade'` puts a window's `cls` on the backdrop.
 * @param {string} [o.closeIcon] html inside the × button
 * @param {string} [o.closeLabel] its label (screen readers)
 * @param {'pointerdown'|'click'|'none'} [o.backdrop] what closes a window from the backdrop (default pointerdown)
 * @param {string} [o.focusFirst] selector of the first useful control (default: a [data-primary], a body button, the
 *                               footer's primary, a body input)
 * @param {number} [o.fullAt=0.9] · [o.tapGuardMs=350] · [o.escape=true] Esc closes the top window
 *                               ([o.escStopsAll] also stops other Esc listeners on the window)
 * @param {Function} [o.focusQuiet] focus without a tooltip (shared/tooltip.js)
 * @param {Element}  [o.host]    where windows go (document.body)
 */
export function createWindows({ classes = CLASSES.uk, closeIcon = '×', closeLabel = 'Close', backdrop = 'pointerdown', focusFirst = null, fullAt = 0.9,
  tapGuardMs = 350, escape = true, escStopsAll = false, dialogs = SHARED_DIALOGS, focusQuiet = sharedFocusQuiet, host = null } = {}) {
  const C = { ...CLASSES.uk, ...classes };
  const stack = [];
  const listeners = new Set();
  let escInstalled = false;
  const changed = () => { for (const fn of listeners) { try { fn(stack.length); } catch (e) { console.error(e); } } };
  const top = () => stack[stack.length - 1] || null;
  const find = id => stack.find(w => w.id === id) || null;
  const firstSel = focusFirst || `.${C.body} [data-primary], .${C.body} button:not([disabled]), .${C.foot} .${C.primary}, .${C.body} input`;

  function open({ id = null, title: heading = '', sub = '', cls = '', size = '', tabs = null, tab = null, render = null, body: bodyHtml = null, foot = null,
    onClose = null, clear = false, focus = true, closeLabel: xLabel = closeLabel } = {}) {
    const old = id && find(id);
    if (old) { if (tab) old.tab = tab; old.heading = heading; old.render(); return old; }
    if (escape && !escInstalled) {
      escInstalled = true;
      addEventListener('keydown', e => {
        if ((e.code !== 'Escape' && e.key !== 'Escape') || !stack.length) return;
        if (dialogs && document.querySelector(dialogs)) return;     // a shared dialog on top handles its own Esc
        e.preventDefault(); e.stopPropagation(); if (escStopsAll) e.stopImmediatePropagation(); top()?.close();
      }, true);
    }
    const shade = document.createElement('div');
    shade.className = [C.shade, clear && C.clear, C.clsOn === 'shade' && size && C.size(size), C.clsOn === 'shade' && cls].filter(Boolean).join(' ');
    const el = document.createElement('section');
    el.className = [C.win, C.clsOn !== 'shade' && size && C.size(size), C.clsOn !== 'shade' && cls].filter(Boolean).join(' ');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', heading || 'Window');
    shade.append(el);
    const tabList = () => (typeof tabs === 'function' ? tabs() : tabs);
    const w = {
      id, el, shade, tab: tab || tabList()?.[0]?.id || null, tabs: tabList(), heading, sub, body: null, footEl: null, data: {}, _lastTab: undefined,
      render() {
        const sameTab = w._lastTab === w.tab;
        const kept = sameTab ? keepView(el) : null;
        // tabs given as a function are worked out again on every redraw, BEFORE the tab row is drawn (a badge is never
        // one redraw behind: Oathwild report #144)
        if (typeof tabs === 'function') w.tabs = tabs();
        const inner = `<header class="${C.head}"><h2>${esc(w.heading)}</h2>${w.sub ? `<span class="${C.sub}">${esc(w.sub)}</span>` : ''}<button type="button" class="${C.x}" data-close aria-label="${esc(xLabel)}">${closeIcon}</button></header>`
          + (w.tabs ? `<nav class="${C.tabs}" role="tablist">${w.tabs.map(t => `<button type="button" class="${C.tab}" role="tab" data-tab="${esc(t.id)}" aria-selected="${t.id === w.tab}">${t.icon || ''}${esc(t.label)}${t.badge ? `<span class="${C.badge}">${esc(t.badge)}</span>` : ''}</button>`).join('')}</nav>` : '')
          + `<div class="${C.body}"></div>` + (foot ? `<footer class="${C.foot}"></footer>` : '');
        el.innerHTML = C.card ? `<div class="${C.card}">${inner}</div>` : inner;
        w.body = el.querySelector(`.${C.body}`);
        w.footEl = el.querySelector(`.${C.foot}`);
        el.querySelector('[data-close]').onclick = () => w.close();
        el.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { w.tab = b.dataset.tab; w.render(); }; });
        const html = render ? render(w.body, w.tab, w) : bodyHtml;
        if (typeof html === 'string') w.body.innerHTML = html;
        if (foot && w.footEl) { const f = typeof foot === 'function' ? foot(w.footEl, w) : foot; if (typeof f === 'string') w.footEl.innerHTML = f; }
        if (kept) restoreView(el, kept, focusQuiet); else w.body.scrollTop = 0;
        w._lastTab = w.tab;
        // nearly the whole screen → full screen, and it stays so while open (never flips back and forth)
        if (C.full && !shade.classList.contains(C.full) && shade.isConnected) {
          const r = (C.card ? el.querySelector(`.${C.card}`) : el).getBoundingClientRect();
          if (fillsScreen(r.width, r.height, innerWidth, innerHeight, fullAt)) shade.classList.add(C.full);
        }
        w.onRender?.(w);
      },
      setTab(t) { w.tab = t; w.render(); },
      /** Redraw on an app event only when what the window shows changed (`sig` = a string of that state). */
      follow(app, type, sig) { let last = sig(); const off = app.on(type, () => { if (!w.open) { off(); return; } const s = sig(); if (s !== last) { last = s; w.render(); } }); return off; },
      close() {
        const i = stack.indexOf(w);
        if (i < 0) return;
        stack.splice(i, 1);
        unguard();
        shade.remove();
        try { onClose?.(w); } catch (e) { console.error(e); }
        changed();
      },
      get open() { return stack.includes(w); },
      get closed() { return !stack.includes(w); },
    };
    // any [data-close] inside the window closes it (a Cancel button in the body or footer), as the × does
    el.addEventListener('click', e => { if (e.target.closest?.('[data-close]')) w.close(); });
    if (backdrop !== 'none') {
      shade.addEventListener(backdrop, e => {
        if (clear) return;
        if (e.target === shade || (C.card && e.target === el)) w.close();
      });
    }
    stack.push(w);
    (host || document.body).append(shade);
    const unguard = tapGuardMs ? tapGuard(shade, { ms: tapGuardMs }) : () => {};
    w.render();
    if (focus) focusQuiet(el.querySelector(firstSel));      // no tooltip on open (Oathwild owner 2026-11-26)
    changed();
    return w;
  }

  return {
    open, top, find,
    count: () => stack.length,
    list: () => [...stack],
    closeAll() { for (const w of [...stack].reverse()) w.close(); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    back() { const w = top(); if (w) { w.close(); return true; } return false; },
    classes: C,
  };
}

// The window kit (copied from Oathwild js/client/ui/kit.js, classes renamed lf-; PLAN §3.0). Every in-game window and
// menu is one of these: a wood-framed paper panel, a header (← back, the title, an optional right-hand slot such as the
// coins, an optional ☰), optional tabs, ONE scroller (the body) and an optional sticky footer for the main button.
// Windows stack; Esc / the pad's B / ← close the top one. One window per id: opening it again redraws it in place and
// keeps every scroller and the focused control (lessons rule 12). A window that fills ≥ 90 % of the screen in both
// directions goes full screen and stays so while open (rule 85).
//
//   const w = openWin({ id, title, cls, size: 'narrow'|'wide'|'side', tabs: [{ id, label, badge }] | () => […],
//                       right: html | (w) => html, menu: () => openMenu(), render: (body, tab, w) => html|void,
//                       foot: html | (footEl, w) => html|void, onClose })
//   w.render() · w.close() · w.setTab(id) · w.follow(subscribe, sig)   windowsOpen() / onWindows(fn) for the clock pause
import { glyph } from './icons.js';

const stack = [];
const listeners = new Set();
let escInstalled = false;
export const windowsOpen = () => stack.length;
export const topWin = () => stack[stack.length - 1] || null;
export const findWin = id => stack.find(w => w.id === id) || null;
/** fn(count) whenever a window opens or closes (app.js pauses the solo clock while any is open — PLAN §3.0). */
export function onWindows(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => { for (const fn of listeners) { try { fn(stack.length); } catch (e) { console.error(e); } } };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const quietFocus = el => { try { el?.focus?.({ preventScroll: true }); } catch { /* gone */ } };

// ---- keep the view across a re-render: every scroller (up / down AND sideways) + the focused control, by a stable key
function viewKey(node, root) {
  if (node.dataset?.scrollKey) return 'k:' + node.dataset.scrollKey;
  const parts = [];
  for (let n = node; n && n !== root; n = n.parentElement) {
    const cls = [...n.classList].filter(c => !/^(pad-focus|is-)/.test(c)).sort().join('.');
    const data = n.dataset ? Object.entries(n.dataset).filter(([k]) => k !== 'scrollKey').map(([k, v]) => `${k}=${v}`).sort().join(',') : '';
    const same = n.parentElement ? [...n.parentElement.children].filter(c => c.tagName === n.tagName && c.className === n.className) : [];
    parts.push(`${n.tagName}.${cls}[${data}]#${same.indexOf(n)}`);
  }
  return parts.reverse().join('>');
}
export function keepView(root) {
  const scrolls = [];
  for (const n of root.querySelectorAll('*')) if (n.scrollTop || n.scrollLeft) scrolls.push([viewKey(n, root), n.scrollTop, n.scrollLeft]);
  const f = document.activeElement && root.contains(document.activeElement) ? viewKey(document.activeElement, root) : null;
  return { scrolls, focus: f };
}
export function restoreView(root, kept) {
  if (!kept || (!kept.scrolls.length && !kept.focus)) return;
  const byKey = new Map();
  for (const n of root.querySelectorAll('*')) byKey.set(viewKey(n, root), n);
  for (const [k, top, left] of kept.scrolls) { const n = byKey.get(k); if (n) { n.scrollTop = top; n.scrollLeft = left; } }
  if (kept.focus) quietFocus(byKey.get(kept.focus));
}

/** The first useful control in a panel (never Close / Back — lessons rule 27). */
export function firstUseful(el) {
  return el.querySelector('[data-primary]:not([disabled]), .lf-win-body button:not([disabled]):not([data-close]), .lf-win-body input, .lf-win-foot .is-main:not([disabled]), .lf-win-foot button:not([disabled])');
}

export function openWin({ id, title: heading = '', sub = '', cls = '', size = '', tabs = null, tab = null, right = null, menu = null, render, foot = null, onClose = null, focus = true, back = 'Back', chrome = true, shadeCls = '' }) {
  const old = id && findWin(id);
  if (old) { if (tab) old.tab = tab; old.heading = heading || old.heading; old.render(); return old; }
  if (!escInstalled) {
    escInstalled = true;
    addEventListener('keydown', e => {
      if (e.code !== 'Escape' || !stack.length) return;
      if (document.querySelector('.gdlg-modal, .wn-modal, .cr-modal, .rgs-signin')) return;   // a shared dialog handles its own Esc
      e.preventDefault(); e.stopPropagation(); topWin()?.close();
    }, true);
  }
  const shade = document.createElement('div');
  shade.className = `lf-shade ${shadeCls}`.trim();
  const el = document.createElement('section');
  el.className = `lf-win ${size ? 'lf-win-' + size : ''} ${cls}`.trim();
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', heading);
  shade.append(el);
  const tabList = () => (typeof tabs === 'function' ? tabs() : tabs);
  const views = new Map();   // tab id → its scroll positions, for as long as this window is open
  const w = {
    id, el, shade, heading, sub, body: null, footEl: null, data: {}, tabs: tabList(),
    tab: tab || tabList()?.[0]?.id || null,
    render() {
      const sameTab = w._lastTab === w.tab;
      let kept = w.body ? keepView(el) : null;
      if (kept && !sameTab) {
        // a tab change: put the old tab's scrollers away, bring back the new tab's; the tab row stays where it was
        const isRow = s => s[0] === 'k:tabs';
        views.set(w._lastTab, kept.scrolls.filter(s => !isRow(s)));
        kept = { scrolls: [...kept.scrolls.filter(isRow), ...(views.get(w.tab) || [])], focus: null };
      }
      w.tabs = tabList();                    // badges worked out before the tab row is drawn (never one render behind)
      const r = typeof right === 'function' ? right(w) : right;
      el.innerHTML = (chrome ? `<header class="lf-win-head"><button type="button" class="lf-win-back" data-close aria-label="${esc(back)}">${glyph('back', 20)}</button>`
        + `<h2 class="lf-win-title">${esc(w.heading)}${w.sub ? ` <span class="lf-win-sub">${esc(w.sub)}</span>` : ''}</h2>`
        + (r ? `<div class="lf-win-right">${r}</div>` : '')
        + (menu ? `<button type="button" class="lf-win-menu" data-menu aria-label="Menu">${glyph('menu', 20)}</button>` : '') + '</header>' : '')
        + (w.tabs ? `<nav class="lf-tabs" role="tablist" data-scroll-key="tabs">${w.tabs.map(t => `<button type="button" class="lf-tab" role="tab" data-tab="${esc(t.id)}" aria-selected="${t.id === w.tab}">${esc(t.label)}${t.badge ? `<span class="lf-tab-badge">${esc(t.badge)}</span>` : ''}</button>`).join('')}</nav>` : '')
        + '<div class="lf-win-body" data-scroll-key="body"></div>' + (foot ? '<footer class="lf-win-foot"></footer>' : '');
      w.body = el.querySelector('.lf-win-body');
      w.footEl = el.querySelector('.lf-win-foot');
      el.querySelector('[data-close]')?.addEventListener('click', () => w.close());
      el.querySelector('[data-menu]')?.addEventListener('click', () => menu());
      el.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => w.setTab(b.dataset.tab); });
      const html = render?.(w.body, w.tab, w);
      if (typeof html === 'string') w.body.innerHTML = html;
      if (foot && w.footEl) { const f = typeof foot === 'function' ? foot(w.footEl, w) : foot; if (typeof f === 'string') w.footEl.innerHTML = f; }
      if (kept) restoreView(el, kept); else w.body.scrollTop = 0;
      w._lastTab = w.tab;
      if (chrome && !shade.classList.contains('lf-full') && shade.isConnected) {
        const rc = el.getBoundingClientRect();
        if (rc.width >= innerWidth * 0.9 && rc.height >= innerHeight * 0.9) shade.classList.add('lf-full');
      }
      // a newly picked tab is never left off the edge of a sideways-scrolling row (after full screen has set the width)
      if (!sameTab && w.tabs) el.querySelector('[data-tab][aria-selected="true"]')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
      w.onRender?.(w);
    },
    setTab(t) { if (!t || t === w.tab) return; w.tab = t; w.render(); quietFocus(firstUseful(el)); },
    /** Redraw only when what the window shows changed: subscribe(fn) → off, sig() → a string of that state (rule 12b). */
    follow(subscribe, sig) { let last = sig(); const off = subscribe(() => { if (!w.open) { off?.(); return; } const s = sig(); if (s !== last) { last = s; w.render(); } }); w._offs = [...(w._offs || []), off]; return off; },
    close() {
      const i = stack.indexOf(w);
      if (i < 0) return;
      stack.splice(i, 1);
      shade.remove();
      for (const off of w._offs || []) off?.();
      onClose?.(w);
      changed();
    },
    get open() { return stack.includes(w); },
  };
  // rule 86: a window ignores taps for its first 350 ms — the finger that opened it (the context button, a key) must not
  // also press whatever button now sits under it (the TV's Turn off landed under the context button in landscape)
  const openedAt = performance.now();
  const early = e => { if (performance.now() - openedAt < 350) { e.stopPropagation(); e.preventDefault(); } };
  for (const t of ['pointerdown', 'pointerup', 'click']) shade.addEventListener(t, early, true);
  shade.addEventListener('pointerdown', e => { if (e.target === shade && chrome) w.close(); });
  stack.push(w);
  (document.getElementById('ui') || document.body).append(shade);
  w.render();
  if (focus) quietFocus(firstUseful(el));
  changed();
  return w;
}

export function closeAll() { for (const w of [...stack].reverse()) w.close(); }

/** A ‹ value › stepper row (creator, settings): returns markup; data-step="-1|1" buttons carry data-row. */
export function stepperRow({ id, label, value, hint = '' }) {
  return `<div class="lf-step" data-row="${esc(id)}"><span class="lf-step-label">${esc(label)}</span>`
    + `<button type="button" class="lf-step-btn" data-row="${esc(id)}" data-step="-1" aria-label="Previous ${esc(label)}">${glyph('back', 16)}</button>`
    + `<span class="lf-step-val">${value}${hint ? `<small>${esc(hint)}</small>` : ''}</span>`
    + `<button type="button" class="lf-step-btn" data-row="${esc(id)}" data-step="1" aria-label="Next ${esc(label)}">${glyph('next', 16)}</button></div>`;
}

export { ask, tell, askText } from '../../../../../shared/dialog.js';

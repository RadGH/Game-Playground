// Shared tool header (tools overhaul T1, 2026-12-15): ONE header and back button for every page on
// games.radgh.com/tools. Read shared/tool-header.md for the whole picture.
//
//   import { toolHeader } from '../shared/tool-header.js';
//   const head = toolHeader({
//     id: 'housekit', title: 'House Kit', sub: 'Modular houses…',
//     mode: 'bar',                 // 'bar' (a row on top of the page) | 'overlay' (pills over a full-screen 3D view)
//     accent: '#d9a441',           // the kit's one colour (tabs, focus, the Help dot)
//     tabs: '#modes',              // the page's own tab row: moved into the header, one row that scrolls sideways
//     tools: ['#look-pick'],       // the page's own small controls: in the header on a wide screen, in ☰ on a phone
//     phoneTools: 'row',          // keep those controls in the bar on a phone too (one small control only)
//     status: '#status',           // a live status line (shown under the title)
//     hint: '#hint',               // the page's old hint line: hidden, its live text shown in Help (hintStays: also kept)
//     help: { about, keys: [['Drag', 'turn']], touch: [...], pad: [...] },
//     menu: [{ label: 'Recipe Range', href: 'range/' }, { label: 'Report a bug', run: () => … }],
//     // T2 (shared interactions, 2026-12-15):
//     state: () => ({ view, seed }),  // Share: merged into the address (null / '' removes a key), then the link is copied
//     shot: () => canvas | dataURL,   // Picture (default: the biggest visible canvas; false = no Picture button)
//     news: 'data/changelog.json',    // What's new (shared/whats-new.js), or { url, key }; a dot while unread
//     report: true,                   // ☰ → Report a bug (UI Kit's reporter, API slug `tools`, the tool id in the detail)
//     pad: true,                      // controller: UI Kit's createPadNav over the whole page (false: the page has its own)
//     padPage: false,                 // overlay pages: the pad belongs to the 3D view unless a window is open (true: menus)
//   });
//   head.setTitle(t); head.setSub(t); head.addMenu(row); head.openHelp(); head.openMenu(); head.close(); head.el
//   head.toast(text); head.share(); head.picture(); head.openReport(); head.padBusy(() => walking); head.pad
//
// Rules it carries: the back button is always first and always the same (chevron + "Tools", 44 px, goes to
// https://games.radgh.com/tools/); no title= tooltips; Esc only closes a sheet (never leaves the page); every sheet
// scrolls on a 360 x 640 phone; the controller's Select / View button opens ☰, the d-pad walks the page and its
// sheets, LB / RB switch tabs; Share / Picture / What's new fold into ☰ on a phone and over full-screen 3D views.
// The header is made before the page's 3D loads, so loading cards always have a way back.

import { createWhatsNew } from './whats-new.js';
import { createPadNav, FOCUSABLE, SHARED_LAYERS } from '../uikit/js/nav.js';

export const TOOLS_URL = 'https://games.radgh.com/tools/';
export const REPORT_SLUG = 'tools';
const PHONE = '(max-width: 699px)';
const PAD_LAYERS = `${SHARED_LAYERS}, .uk-win`;
let current = null;

/** The page address with `state` merged into its query (null / undefined / '' / false removes a key). */
export function shareUrl(href, state = {}) {
  const u = new URL(href);
  for (const [k, v] of Object.entries(state || {})) {
    if (v == null || v === '' || v === false) u.searchParams.delete(k);
    else u.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  return u.href;
}

/** A plain file name for a saved picture: <tool>-<view>-<yyyy-mm-dd>.png (letters, digits and dashes only). */
export function pictureName(id, view = '', date = new Date()) {
  const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return [slug(id) || 'tool', slug(view), d].filter(Boolean).join('-') + '.png';
}

/** True when every pixel (RGBA bytes) is the same: a WebGL canvas read after its picture was cleared. */
export function isBlankPixels(px) {
  if (!px || px.length < 4) return true;
  for (let i = 4; i < px.length; i += 4) if (px[i] !== px[0] || px[i + 1] !== px[1] || px[i + 2] !== px[2] || px[i + 3] !== px[3]) return false;
  return true;
}

/** The header made on this page (page scripts that load later add their ☰ rows through it). */
export const currentHeader = () => current;

const $ = (sel, root = document) => (typeof sel === 'string' ? root.querySelector(sel) : sel?.nodeType ? sel : null) || null;
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const ICON = {
  back: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
  help: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6"/><circle class="th-dotfill" cx="12" cy="17" r=".6"/></svg>',
  menu: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  close: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>',
  go: '<svg class="th-ico th-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>',
  share: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/></svg>',
  shot: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  news: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.9 9l5.6.4-4.3 3.6 1.4 5.5L12 15.4l-4.6 3.1 1.4-5.5-4.3-3.6L10.1 9z"/></svg>',
  bug: '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="7.5" y="8" width="9" height="11" rx="4.5"/><path d="M9.5 8V6.5a2.5 2.5 0 0 1 5 0V8M4 13h3.5M16.5 13H20M5 8.5l2.8 1.8M19 8.5l-2.8 1.8M5 18l2.8-1.6M19 18l-2.8-1.6"/></svg>',
};

/** Which control the visitor has in hand right now: 'pad' | 'touch' | 'keys'. */
export function deviceInHand(win = globalThis) {
  try {
    if ([...(win.navigator?.getGamepads?.() || [])].some(p => p && p.connected)) return 'pad';
    if (win.matchMedia?.('(pointer: coarse)').matches) return 'touch';
  } catch { /* old browser */ }
  return 'keys';
}

/** Help sections in the order to show them: the device in hand first, then the others that have rows. */
export function helpOrder(help = {}, device = 'keys') {
  const all = [['keys', 'Keyboard and mouse'], ['touch', 'Touch'], ['pad', 'Controller']].filter(([k]) => help[k]?.length);
  return [...all.filter(([k]) => k === device), ...all.filter(([k]) => k !== device)];
}

/** The chosen tab in a tab row (pages mark it in one of several ways). */
export function chosenTab(nav) {
  return nav?.querySelector('[aria-selected="true"], .on, .is-on, .active, .sel, [aria-current="page"], [aria-pressed="true"]') || null;
}

/** Scroll position that brings `el` fully into a sideways scroller (with a little room for the edge fade). */
export function scrollToShow(scrollLeft, viewW, elLeft, elW, pad = 28) {
  if (elLeft - pad < scrollLeft) return Math.max(0, elLeft - pad);
  if (elLeft + elW + pad > scrollLeft + viewW) return elLeft + elW + pad - viewW;
  return scrollLeft;
}

export function toolHeader(opts = {}) {
  const o = { mode: 'bar', mount: document.body, menu: [], tools: [], ...opts };
  const overlay = o.mode === 'overlay';
  const el = h('header', `th th-${overlay ? 'overlay' : 'bar'}`);
  el.dataset.tool = o.id || '';
  if (o.accent) el.style.setProperty('--th-accent', o.accent);
  document.documentElement.style.setProperty('--th-accent-page', o.accent || '');

  const back = h('a', 'th-back', `${ICON.back}<span class="th-back-txt">Tools</span>`);
  back.href = TOOLS_URL; back.setAttribute('aria-label', 'Back to tools');
  const titles = h('div', 'th-titles');
  const title = h('h1', 'th-title'); title.textContent = o.title || document.title;
  if (o.titleId) title.id = o.titleId;
  const sub = h('p', 'th-sub'); sub.textContent = o.sub || '';
  if (o.subId) sub.id = o.subId;
  if (!o.sub && !o.subId) sub.hidden = true;
  titles.append(title, sub);
  const status = $(o.status);
  if (status) { status.classList.add('th-status'); titles.append(status); el.classList.add('th-has-status'); }

  const toolsBox = h('div', 'th-tools');
  for (const t of [].concat(o.tools)) { const e = $(t); if (e) toolsBox.append(e); }
  const actions = h('div', 'th-actions');
  const helpBtn = h('button', 'th-btn th-help-btn', `${ICON.help}<span class="th-btn-txt">Help</span>`);
  helpBtn.type = 'button'; helpBtn.setAttribute('aria-label', 'Help'); helpBtn.setAttribute('aria-haspopup', 'dialog');
  const menuBtn = h('button', 'th-btn th-menu-btn', ICON.menu);
  menuBtn.type = 'button'; menuBtn.setAttribute('aria-label', 'Menu'); menuBtn.setAttribute('aria-haspopup', 'dialog');
  // Share / Picture / What's new: buttons on a wide bar, rows in ☰ on a phone and over a full-screen 3D view
  const extra = (cls, icon, label) => {
    const b = h('button', `th-btn th-extra ${cls}`, `${icon}<span class="th-btn-txt">${esc(label)}</span>`);
    b.type = 'button'; b.setAttribute('aria-label', label); return b;
  };
  const shareBtn = o.share === false ? null : extra('th-share-btn', ICON.share, 'Share');
  const shotBtn = o.shot === false ? null : extra('th-shot-btn', ICON.shot, 'Picture');
  const newsBtn = o.news ? extra('th-news-btn', ICON.news, "What's new") : null;
  if (shotBtn) shotBtn.hidden = true;            // until the page has something to take a picture of
  actions.append(...[shareBtn, shotBtn, newsBtn].filter(Boolean), helpBtn, menuBtn);
  const extraActions = [];   // T3: page buttons added later (tool-stage's Reset view): { btn, label, icon, run }
  const helpSeenKey = `th.help.${o.id || location.pathname}`;
  if (!store.get(helpSeenKey)) helpBtn.classList.add('th-unseen');

  let tabs = null;
  if (o.tabs) {
    tabs = $(o.tabs);
    if (!tabs && Array.isArray(o.tabs)) {
      tabs = h('nav');
      for (const t of o.tabs) {
        const b = h(t.href ? 'a' : 'button'); b.textContent = t.label;
        if (t.href) b.href = t.href; else { b.type = 'button'; b.dataset.tab = t.id; b.setAttribute('role', 'tab'); }
        if ((t.id != null && t.id === o.tab) || t.current) b.setAttribute(t.href ? 'aria-current' : 'aria-selected', t.href ? 'page' : 'true');
        if (!t.href && o.onTab) b.addEventListener('click', () => { api.setTab(t.id); o.onTab(t.id); });
        tabs.append(b);
      }
    }
    if (tabs) {
      tabs.classList.add('th-tabs');
      if (!tabs.getAttribute('aria-label')) tabs.setAttribute('aria-label', 'View');
      if (!tabs.getAttribute('role') && [...tabs.children].some(c => c.getAttribute('role') === 'tab')) tabs.setAttribute('role', 'tablist');
    }
  }

  if (overlay) {
    const left = h('div', 'th-pill th-left'); left.append(back, titles);
    const right = h('div', 'th-pill th-right'); right.append(toolsBox, actions);
    el.append(left);
    if (tabs) { const mid = h('div', 'th-mid'); mid.append(tabs); el.append(mid); }
    el.append(right);
  } else {
    const row = h('div', 'th-row'); row.append(back, titles, toolsBox, actions);
    el.append(row);
    if (tabs) { const tr = h('div', 'th-tabrow'); tr.append(tabs); el.append(tr); }
  }
  if (!toolsBox.children.length) toolsBox.hidden = true;
  if (o.sticky) el.classList.add('th-sticky');   // long scrolling pages keep the header in sight
  if (o.phoneTools === 'row') el.classList.add('th-keep-tools');   // a page whose one control must stay in sight on a phone
  if (o.el) o.el.replaceWith(el); else o.mount.prepend(el);
  if (overlay) document.body.classList.add('th-overlay-page');
  // pages size their main area with calc(100vh - var(--th-height)): kept true as the header wraps or a font loads
  // overlay pages place what sits under the pills with top: var(--th-bottom) (one row on a desktop, two on a phone)
  const setH = () => {
    const root = document.documentElement.style;
    if (overlay) root.setProperty('--th-bottom', `${Math.round(el.getBoundingClientRect().bottom)}px`);
    else root.setProperty('--th-height', `${el.offsetHeight}px`);
  };
  setH();
  if (typeof ResizeObserver === 'function') new ResizeObserver(setH).observe(el);
  addEventListener('resize', setH);

  // ---- the old hint line moves into Help (its text stays live: the page may keep writing to it)
  const hint = $(o.hint);
  // (hintStays: a full-screen 3D page's live key line stays on screen as well — Realm, Drive)
  if (hint && !o.hintStays) hint.classList.add('th-hint-moved');
  const firstHint = () => hint?.dataset.thFirst ?? '';
  if (hint) hint.dataset.thFirst = hint.textContent.trim();

  // ---- tabs: one row; the chosen one scrolled into view; a fade where more tabs hide
  if (tabs) {
    const fade = () => {
      const max = tabs.scrollWidth - tabs.clientWidth;
      tabs.classList.toggle('th-more-l', tabs.scrollLeft > 2);
      tabs.classList.toggle('th-more-r', tabs.scrollLeft < max - 2);
    };
    const show = (smooth = true) => {
      const c = chosenTab(tabs); if (!c || tabs.scrollWidth <= tabs.clientWidth) return fade();
      const left = scrollToShow(tabs.scrollLeft, tabs.clientWidth, c.offsetLeft - tabs.firstElementChild.offsetLeft, c.offsetWidth);
      if (left !== tabs.scrollLeft) tabs.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
      fade();
    };
    tabs.addEventListener('scroll', fade, { passive: true });
    new MutationObserver(() => show()).observe(tabs, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-current', 'aria-pressed'] });
    addEventListener('resize', () => show(false));
    requestAnimationFrame(() => show(false));
    // a mouse wheel scrolls the row sideways on a desktop when it overflows
    tabs.addEventListener('wheel', e => {
      if (tabs.scrollWidth <= tabs.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      tabs.scrollLeft += e.deltaY; e.preventDefault();
    }, { passive: false });
  }

  // ---- sheets (Help and ☰): one at a time, Esc / the × / a tap outside closes, focus returns to the button
  let open = null;
  const sheets = {};   // more sheet kinds (report, link): kind -> render
  const shade = h('div', 'th-shade modal'); shade.hidden = true;
  const sheet = h('section', 'th-sheet'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
  shade.append(sheet);
  document.body.append(shade);
  shade.addEventListener('pointerdown', e => { if (e.target === shade) { e.preventDefault(); close(); } });
  function frame(kind, heading, body) {
    sheet.className = `th-sheet th-sheet-${kind}`;
    sheet.setAttribute('aria-label', heading);
    sheet.innerHTML = `<div class="th-sheet-head"><h2>${esc(heading)}</h2><button type="button" class="th-btn th-close" aria-label="Close">${ICON.close}</button></div>`;
    const scroller = h('div', 'th-sheet-body'); scroller.append(body); sheet.append(scroller);
    sheet.querySelector('.th-close').addEventListener('click', () => close());
  }
  function show(kind, opener) {
    if (open && open.kind === kind) return close();
    if (open) close(false);
    open = { kind, opener };
    if (kind === 'help') renderHelp(); else if (kind === 'menu') renderMenu(); else sheets[kind]?.();
    shade.hidden = false; shade.dataset.kind = kind;
    document.body.classList.add('th-sheet-open');
    opener?.setAttribute('aria-expanded', 'true');
    const first = sheet.querySelector('.th-sheet-body a, .th-sheet-body button, .th-sheet-body select, .th-sheet-body input') || sheet.querySelector('.th-close');
    first?.focus({ preventScroll: true });
  }
  function close(refocus = true) {
    if (!open) return;
    const { opener } = open;
    // the page's own tools go back to the header before the sheet empties
    if (toolsBox.dataset.inMenu) parkTools();
    shade.hidden = true; open = null; sheet.innerHTML = '';
    document.body.classList.remove('th-sheet-open');
    opener?.setAttribute('aria-expanded', 'false');
    if (refocus) opener?.focus({ preventScroll: true });
  }

  function renderHelp() {
    store.set(helpSeenKey, '1'); helpBtn.classList.remove('th-unseen');
    const help = o.help || {};
    const body = h('div', 'th-help');
    const about = help.about || o.sub;
    if (about) body.append(h('p', 'th-about', esc(about)));
    // the hint line's live text, when the page has changed it (a static line is already in the key lists)
    const now = hint?.textContent.trim();
    const lists = ['keys', 'touch', 'pad'].some(k => help[k]?.length);
    if (now && (now !== firstHint() || !lists)) { const s = h('div', 'th-now'); s.append(h('h3', null, 'Right now'), h('p', null, esc(now))); body.append(s); }
    for (const [k, label] of helpOrder(help, deviceInHand())) {
      const s = h('div', 'th-keys');
      s.append(h('h3', null, label));
      const dl = h('dl');
      for (const [key, what] of help[k]) dl.append(h('dt', null, esc(key)), h('dd', null, esc(what)));
      s.append(dl); body.append(s);
    }
    if (help.links?.length) {
      const s = h('div', 'th-links');
      for (const l of help.links) { const a = h('a', 'th-row-btn', `<span>${esc(l.label)}</span>${ICON.go}`); a.href = l.href; s.append(a); }
      body.append(s);
    }
    if (!body.children.length) body.append(h('p', 'th-about', esc(o.title || '')));
    frame('help', `About ${o.title || 'this tool'}`, body);
  }

  const phone = matchMedia(PHONE);
  function renderMenu() {
    const body = h('div', 'th-menu');
    if (toolsBox.children.length && phone.matches && o.phoneTools !== 'row') {
      const box = h('div', 'th-menu-tools'); body.append(box);
      box.append(toolsBox); toolsBox.hidden = false; toolsBox.dataset.inMenu = '1';
    }
    const list = h('div', 'th-menu-list');
    const rowBtn = (row, extraCls = '') => {
      const badge = typeof row.badge === 'function' ? row.badge() : row.badge;
      const b = h(row.href ? 'a' : 'button', `th-row-btn${row.primary ? ' th-primary' : ''}${extraCls}`, `${row.icon || ''}<span>${esc(row.label)}</span>${badge ? `<em class="th-badge">${esc(badge)}</em>` : ''}${ICON.go}`);
      if (row.href) b.href = row.href; else b.type = 'button';
      if (row.run) b.addEventListener('click', e => { if (!row.href) e.preventDefault(); close(false); row.run(); });
      return b;
    };
    const report = o.report !== false ? [{ label: 'Report a bug', primary: true, icon: ICON.bug, run: () => api.openReport() }] : [];
    for (const row of [...report, ...o.menu]) {
      if (row.when && !row.when()) continue;
      list.append(row.seg ? segRow(row) : rowBtn(row));
    }
    // T3: the page's extra header buttons (Reset view…) folded away here become rows too
    for (const a of extraActions) if (getComputedStyle(a.btn).display === 'none' && !a.btn.hidden) list.append(rowBtn({ label: a.label, icon: a.icon, run: a.run }, ' th-act-row'));
    // the header's own buttons that are folded away here (a phone, a full-screen 3D view) become rows
    const folded = b => b && !b.hidden && getComputedStyle(b).display === 'none';
    if (folded(shareBtn)) list.append(rowBtn({ label: 'Copy a link to this view', icon: ICON.share, run: () => api.share() }, ' th-share-row'));
    if (folded(shotBtn)) list.append(rowBtn({ label: 'Save a picture', icon: ICON.shot, run: () => api.picture() }, ' th-shot-row'));
    if (folded(newsBtn)) list.append(rowBtn({ label: "What's new", icon: ICON.news, badge: news?.unread ? 'New' : '', run: () => news.open() }, ' th-news-row'));
    const help = h('button', 'th-row-btn', `<span>Help and controls</span>${ICON.go}`); help.type = 'button';
    help.addEventListener('click', () => show('help', helpBtn));
    const home = h('a', 'th-row-btn th-home', `${ICON.back}<span>Back to tools</span>`); home.href = TOOLS_URL;
    list.append(help, home);
    body.append(list);
    frame('menu', o.title || 'Menu', body);
  }
  // T3: a row of choices in ☰ (Quality Low / Medium / High): { seg: true, label, options: [[id, text]], value(), pick(id), note }
  function segRow(row) {
    const box = h('div', 'th-seg-row');
    const lab = h('span', 'th-seg-label'); lab.textContent = row.label; box.append(lab);
    const seg = h('div', 'th-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', row.label);
    const mark = () => { for (const b of seg.children) b.setAttribute('aria-checked', String(b.dataset.v === String(row.value()))); };
    for (const [v, text] of row.options) {
      const b = h('button'); b.type = 'button'; b.dataset.v = v; b.textContent = text; b.setAttribute('role', 'radio');
      b.addEventListener('click', () => { row.pick(v); mark(); });
      seg.append(b);
    }
    mark(); box.append(seg);
    if (row.note) { const n = h('p', 'th-seg-note'); n.textContent = row.note; box.append(n); }
    return box;
  }
  function parkTools() {
    delete toolsBox.dataset.inMenu;
    if (overlay) el.querySelector('.th-right').prepend(toolsBox); else actions.before(toolsBox);
    toolsBox.hidden = !toolsBox.children.length;
  }

  helpBtn.addEventListener('click', () => show('help', helpBtn));
  menuBtn.addEventListener('click', () => show('menu', menuBtn));
  phone.addEventListener?.('change', () => { if (open?.kind === 'menu') close(false); });

  // ---- keys: Esc closes a sheet (and nothing else); keys inside a sheet stay there
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key === 'Tab') {   // keep focus inside the sheet
      const f = [...sheet.querySelectorAll('a, button, select, input, textarea')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) e.stopImmediatePropagation();
  }, true);


  // ---- toast: a short line at the bottom of the page (never a browser popup)
  let toastEl = null, toastT = 0;
  function toast(text, ms = 2400) {
    if (!toastEl) { toastEl = h('div', 'th-toast'); toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); document.body.append(toastEl); }
    toastEl.textContent = text; toastEl.classList.add('th-toast-on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('th-toast-on'), ms);
  }

  // ---- Share: the view goes into the address, the address is copied
  const stateNow = () => { try { return o.state?.() || {}; } catch { return {}; } };
  async function copyText(text) {
    try { if (navigator.clipboard && isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* refused: the old way */ }
    const ta = h('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove(); return ok;
  }
  let linkToShow = '';
  async function share() {
    const url = shareUrl(location.href, stateNow());
    if (url !== location.href) { try { history.replaceState(history.state, '', url); } catch { /* sandboxed */ } }
    if (await copyText(url)) toast('Link copied — it opens this same view');
    else { linkToShow = url; show('link', shareBtn); }   // the copy was refused: the link to copy by hand
  }
  sheets.link = () => {
    const body = h('div', 'th-link');
    body.append(h('p', 'th-about', 'Copy this link to come back to this view, or send it to someone.'));
    const inp = h('input', 'th-input'); inp.readOnly = true; inp.value = linkToShow; inp.setAttribute('aria-label', 'Link to this view');
    body.append(inp);
    frame('link', 'Link to this view', body);
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  };

  // ---- Picture: the biggest visible canvas (or the page's own), read straight after the page draws a frame
  const visibleCanvas = () => [...document.querySelectorAll('canvas')]
    .map(c => ({ c, r: c.getBoundingClientRect() }))
    .filter(({ c, r }) => c.width > 50 && r.width >= 120 && r.height >= 90 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(c).visibility !== 'hidden')
    .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0]?.c || null;
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  async function blankImage(url) {
    try {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
      return isBlankPixels(g.getImageData(0, 0, 24, 24).data);
    } catch { return false; }
  }
  /** A data URL of the view (null when there is nothing to take or it came out blank). */
  async function grab(type = 'image/png', quality) {
    let src = null;
    if (typeof o.shot === 'function') { try { src = await o.shot(); } catch { src = null; } }
    if (typeof src === 'string') return src;
    const c = src?.nodeType ? src : visibleCanvas();
    if (!c) return null;
    // (a 3D canvas keeps its picture only until the frame is shown: read it in the frame, after the page has drawn)
    for (let tries = 0; tries < 3; tries++) {
      await nextFrame();
      let url = null; try { url = c.toDataURL(type, quality); } catch { return null; }
      if (!(await blankImage(url))) return url;
    }
    return null;
  }
  const tabName = () => { const t = chosenTab(tabs)?.cloneNode(true); t?.querySelectorAll('kbd').forEach(k => k.remove()); return t?.textContent.trim() || ''; };   // (without key hints)
  const viewName = () => { try { return o.view?.() || tabName(); } catch { return ''; } };
  async function picture() {
    const url = await grab('image/png');
    if (!url) return toast('There is no picture to take on this view');
    const a = h('a'); a.download = pictureName(o.id, viewName()); a.href = url;
    try { a.href = URL.createObjectURL(await (await fetch(url)).blob()); } catch { /* the data URL works too */ }
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => { if (a.href.startsWith('blob:')) URL.revokeObjectURL(a.href); }, 4000);
    toast('Picture saved');
  }
  shareBtn?.addEventListener('click', () => share());
  shotBtn?.addEventListener('click', () => picture());
  if (shotBtn) {   // the button shows once the page has a view to take (3D views load after the header)
    const look = () => { if (o.shot && typeof o.shot === 'function' || visibleCanvas()) { shotBtn.hidden = false; return true; } return false; };
    if (!look()) { const t = setInterval(() => { if (look()) clearInterval(t); }, 1200); setTimeout(() => clearInterval(t), 60000); }
  }

  // ---- What's new (shared/whats-new.js): a dot on the button (or on ☰ when it is folded) while something is unread
  let news = null;
  if (newsBtn) {
    if (!document.querySelector('link[href$="whats-new.css"]')) {
      const l = h('link'); l.rel = 'stylesheet'; l.href = new URL('./whats-new.css', import.meta.url).href; document.head.append(l);
    }
    const n = typeof o.news === 'string' ? { url: o.news } : o.news;
    news = createWhatsNew({ url: new URL(n.url, location.href), key: n.key || o.id, title: `What's new in ${o.title || 'this tool'}` });
    news.onUnread(k => { newsBtn.classList.toggle('th-unread', k > 0); menuBtn.classList.toggle('th-news-unread', k > 0); });
    newsBtn.addEventListener('click', () => news.open());
  }

  // ---- Report a bug: UI Kit's reporter (saved on the device first, sent when it can), API slug `tools`
  let reporterP = null;
  const reporter = () => (reporterP ||= import('../uikit/js/report.js').then(m => ({
    m,
    R: m.createReporter({ game: 'tools', page: o.id || 'tools', key: 'tools.reports',
      context: () => ({ build: 'tools', tool: o.id || '', toolTitle: o.title || '', url: location.href, view: viewName(), state: stateNow() }),
      // through the account API (games.radgh.com from any copy of the page: this PC, the LAN, GitHub Pages), as Realm Kit
      fetch: async (url, opt) => {
        const { account } = await import('./rgs-account.js');
        await account.call(`/report/${REPORT_SLUG}`, { method: 'POST', body: JSON.parse(opt.body), signal: opt.signal });
        return { ok: true };
      } }),
  })));
  // reports that could not go on an earlier visit go by themselves (the reporter sends them a few seconds after it starts)
  if (o.report !== false && store.get('tools.reports')) setTimeout(() => reporter().catch(() => {}), 3000);
  let reportShot = null;
  async function openReport() {
    close(false);
    reportShot = null;
    const [rep] = await Promise.all([reporter(), (async () => {
      let s = await grab('image/jpeg', 0.6);
      if (s && s.length > 400000) s = await grab('image/jpeg', 0.35);
      reportShot = s && s.length <= 400000 ? s : null;
    })()]);
    open = null;
    show('report', menuBtn);
    return rep;
  }
  sheets.report = () => {
    const body = h('div', 'th-report');
    body.innerHTML = `<label class="th-label" for="th-rep-text">What went wrong, or what would you like?</label>
      <textarea id="th-rep-text" class="th-input th-textarea" rows="6" maxlength="4000" placeholder="Plain words are perfect."></textarea>
      <p class="th-note">${reportShot ? 'A picture of the view and the page you are on go with it.' : 'The page you are on goes with it.'}</p>
      <p class="th-msg" role="status" aria-live="polite"></p>
      <div class="th-foot"><button type="button" class="th-row-btn th-cancel" data-close><span>Cancel</span></button><button type="button" class="th-row-btn th-primary th-send"><span>Send</span></button></div>`;
    frame('report', 'Report a bug', body);
    const ta = body.querySelector('textarea'), msg = body.querySelector('.th-msg'), foot = body.querySelector('.th-foot');
    setTimeout(() => ta.focus(), 40);
    body.querySelector('.th-cancel').addEventListener('click', () => close());
    const done = out => {
      msg.textContent = out.msg; msg.dataset.state = out.state; ta.readOnly = true;
      foot.innerHTML = (out.buttons.includes('retry') ? '<button type="button" class="th-row-btn th-retry"><span>Try again</span></button>' : '')
        + '<button type="button" class="th-row-btn th-primary th-done"><span>Close</span></button>';
      foot.querySelector('.th-done').addEventListener('click', () => close());
      foot.querySelector('.th-done').focus();
      const r = foot.querySelector('.th-retry');
      if (r) r.addEventListener('click', async () => { r.disabled = true; msg.textContent = 'Sending…'; const { m, R } = await reporter(); done(m.reportOutcome(await R.send(null), { why: R.lastError })); });
      if (out.autoClose) setTimeout(() => { if (open?.kind === 'report') close(); }, out.autoClose);
    };
    body.querySelector('.th-send').addEventListener('click', async e => {
      if (!ta.value.trim()) { msg.textContent = 'Write a few words first.'; ta.focus(); return; }
      e.currentTarget.disabled = true; body.querySelector('.th-cancel').disabled = true; msg.textContent = 'Sending…';
      const { m, R } = await reporter();
      const ok = await R.send(R.payload(ta.value, { kind: 'bug', shot: reportShot }));
      done(m.reportOutcome(ok, { why: R.lastError }));
    });
  };

  // ---- controller: UI Kit's pad navigation over the page and its windows; Select / View opens ☰; LB / RB switch tabs
  const busyFns = [];
  const layerOpen = () => [...document.querySelectorAll(PAD_LAYERS)].some(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).display !== 'none'; });
  const pageBusy = () => (overlay && !o.padPage) || busyFns.some(f => { try { return f(); } catch { return false; } });
  let nav = null;
  function padBack() {
    if (open) return close();
    const top = [...document.querySelectorAll(PAD_LAYERS)].filter(e => e.getBoundingClientRect().width > 2).pop();
    top?.querySelector('[data-close], .th-close, [aria-label="Close"]')?.click();
  }
  function tabStep(d) {
    const bs = tabs ? [...tabs.querySelectorAll('button')].filter(b => b.offsetParent) : [];
    if (bs.length < 2) return;
    const i = bs.indexOf(chosenTab(tabs));
    bs[(i + d + bs.length) % bs.length].click();
  }
  {
    let raf = 0, prev = [];
    const step = () => {
      raf = 0;
      const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
      if (!pad) return;
      if (!nav && o.pad !== false) {
        nav = createPadNav({ layers: PAD_LAYERS, root: () => document.body, busy: () => !layerOpen() && pageBusy(), back: padBack, ranges: true, focusable: `${FOCUSABLE}, summary` });
      }
      const now = pad.buttons.map(b => b.pressed);
      const hit = i => now[i] && !prev[i];
      if (hit(8)) { if (open) close(); else show('menu', menuBtn); }
      else if (!open && !layerOpen() && !pageBusy()) { if (hit(4)) tabStep(-1); else if (hit(5)) tabStep(1); }
      prev = now;
      raf = requestAnimationFrame(step);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(step); };
    addEventListener('gamepadconnected', wake);
    wake();
  }

  const api = {
    el, back, tabs, sheet,
    setTitle(t) { title.textContent = t; },
    setSub(t) { sub.textContent = t; sub.hidden = !t; },
    setTab(id) { if (!tabs) return; for (const b of tabs.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === id)); },
    addMenu(...rows) { o.menu.push(...rows.flat()); if (open?.kind === 'menu') renderMenu(); },
    /** T3: one more header button (an icon + word on a wide bar, a ☰ row on a phone / over a full-screen view). */
    addAction({ id, label, icon = '', run }) {
      if (extraActions.some(a => a.id === id)) return;
      const btn = extra(`th-act-${id}`, icon, label);
      btn.addEventListener('click', () => run());
      actions.insertBefore(btn, shareBtn || shotBtn || newsBtn || helpBtn);
      extraActions.push({ id, btn, label, icon, run });
      return btn;
    },
    addTools(...els) { for (const e of els.flat()) { const x = $(e); if (x) toolsBox.append(x); } toolsBox.hidden = !toolsBox.children.length; },
    setHelp(help) { o.help = { ...o.help, ...help }; if (open?.kind === 'help') renderHelp(); },
    openHelp() { show('help', helpBtn); },
    openMenu() { show('menu', menuBtn); },
    close,
    toast, share, picture, grab, openReport,
    /** What Share puts in the address, for page scripts that load after the header: () => ({ key: value }). */
    setState(fn) { o.state = fn; },
    /** Picture for a page whose 3D canvas keeps no picture between frames: () => canvas (drawn just now) | data URL. */
    setShot(fn) { o.shot = fn; if (shotBtn) shotBtn.hidden = false; },
    /** Tell the header when the page's own play owns the controller (walking, flying): menus wait. */
    padBusy(fn) { busyFns.push(fn); },
    get pad() { return nav; },
    get news() { return news; },
    get open() { return open?.kind || null; },
  };
  current = api;
  if (typeof window !== 'undefined') window.__toolHeader = api;
  return api;
}

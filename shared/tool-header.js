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
//   });
//   head.setTitle(t); head.setSub(t); head.addMenu(row); head.openHelp(); head.openMenu(); head.close(); head.el
//
// Rules it carries: the back button is always first and always the same (chevron + "Tools", 44 px, goes to
// https://games.radgh.com/tools/); no title= tooltips; Esc only closes a sheet (never leaves the page); every sheet
// scrolls on a 360 x 640 phone; the controller's Select / View button opens ☰ and the d-pad walks a sheet.
// The header is made before the page's 3D loads, so loading cards always have a way back.

export const TOOLS_URL = 'https://games.radgh.com/tools/';
const PHONE = '(max-width: 699px)';
let current = null;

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
  actions.append(helpBtn, menuBtn);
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
    if (kind === 'help') renderHelp(); else renderMenu();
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
    for (const row of o.menu) {
      if (row.when && !row.when()) continue;
      const b = h(row.href ? 'a' : 'button', `th-row-btn${row.primary ? ' th-primary' : ''}`, `<span>${esc(row.label)}</span>${ICON.go}`);
      if (row.href) b.href = row.href; else b.type = 'button';
      if (row.run) b.addEventListener('click', e => { if (!row.href) e.preventDefault(); close(false); row.run(); });
      list.append(b);
    }
    const help = h('button', 'th-row-btn', `<span>Help and controls</span>${ICON.go}`); help.type = 'button';
    help.addEventListener('click', () => show('help', helpBtn));
    const home = h('a', 'th-row-btn th-home', `${ICON.back}<span>Back to tools</span>`); home.href = TOOLS_URL;
    list.append(help, home);
    body.append(list);
    frame('menu', o.title || 'Menu', body);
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
      const f = [...sheet.querySelectorAll('a, button, select, input')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) e.stopImmediatePropagation();
  }, true);

  // ---- controller: Select / View opens ☰; in a sheet the d-pad walks it, A presses, B closes
  if (o.pad !== false) {
    let raf = 0, prev = [];
    const step = () => {
      raf = 0;
      const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
      if (!pad) return;
      const now = pad.buttons.map(b => b.pressed);
      const hit = i => now[i] && !prev[i];
      if (hit(8)) { if (open) close(); else show('menu', menuBtn); }
      else if (open) {
        const f = [...sheet.querySelectorAll('a, button, select, input')];
        const i = f.indexOf(document.activeElement);
        if (hit(13) || hit(15)) f[Math.min(f.length - 1, i + 1)]?.focus();
        else if (hit(12) || hit(14)) f[Math.max(0, i - 1)]?.focus();
        else if (hit(0)) document.activeElement?.click?.();
        else if (hit(1)) close();
      }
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
    addTools(...els) { for (const e of els.flat()) { const x = $(e); if (x) toolsBox.append(x); } toolsBox.hidden = !toolsBox.children.length; },
    setHelp(help) { o.help = { ...o.help, ...help }; if (open?.kind === 'help') renderHelp(); },
    openHelp() { show('help', helpBtn); },
    openMenu() { show('menu', menuBtn); },
    close,
    get open() { return open?.kind || null; },
  };
  current = api;
  if (typeof window !== 'undefined') window.__toolHeader = api;
  return api;
}

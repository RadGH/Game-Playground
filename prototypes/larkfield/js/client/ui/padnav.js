// A controller in every menu (PLAN §3.0, lessons rule 27) — copied from Tumblefair js/client/padnav.js and widened for
// Larkfield: d-pad / left stick moves a highlight to the nearest control in that direction, A presses, B backs out,
// LB / RB switch tabs, X / Y go to the screen's own handler (creator: Y random, X close-up; shop: X add, Y compare),
// LT / RT step a quantity. Only the TOP layer is reachable: a shared dialog, else the top window, else the front screen.
// While the game is being played with no window open (`busy()` true) the pad belongs to the lead's input layer.
// The focus is found again after a redraw by the control's signature (rule 27).
const FOCUSABLE = 'button:not([disabled]), [data-act]:not([disabled]), input:not([type=hidden]), select, textarea, a[href]';
const visible = el => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none'; };

export function createPadNav({ busy = () => false, back = () => false, buttons = () => false } = {}) {
  let cur = null, curSig = '', raf = 0, lastPad = 0;
  const held = new Map();
  const sig = el => [el.tagName, el.dataset.act, el.dataset.tab, el.dataset.row, el.dataset.step, el.dataset.item, el.dataset.slot, el.dataset.i, el.dataset.set, el.textContent.trim().slice(0, 40)].join('|');
  const layer = () => [...document.querySelectorAll('.gdlg-modal, .wn-modal, .cr-modal, .rgs-signin')].filter(visible).pop()
    || [...document.querySelectorAll('.lf-shade')].pop() || document.querySelector('.lf-front') || document.body;
  const items = () => [...layer().querySelectorAll(FOCUSABLE)].filter(visible);
  function mark(el) {
    if (cur === el) return;
    cur?.classList.remove('pad-focus'); cur = el; curSig = el ? sig(el) : '';
    if (el) { el.classList.add('pad-focus'); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); try { el.focus({ preventScroll: true }); } catch { /* gone */ } }
  }
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  function first() {
    const L = layer();
    return L.querySelector('[data-primary]:not([disabled])') || items().find(el => !el.matches('[data-close], [data-act="back"]')) || items()[0] || null;
  }
  function move(dx, dy) {
    const all = items(); if (!all.length) return mark(null);
    if (!cur || !all.includes(cur)) return mark(first());
    const a = mid(cur), ra = cur.getBoundingClientRect(); let best = null, score = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const b = mid(el), rb = el.getBoundingClientRect(), along = (b.x - a.x) * dx + (b.y - a.y) * dy, side = Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx);
      if (along <= 4) continue;
      const inLine = dy ? rb.right > ra.left + 2 && rb.left < ra.right - 2 : rb.bottom > ra.top + 2 && rb.top < ra.bottom - 2;
      const s = along + side * (inLine ? 0.5 : 2.5);
      if (s < score) { score = s; best = el; }
    }
    if (best) mark(best);
  }
  function press() {
    if (!cur || !items().includes(cur)) return mark(first());
    if (cur.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range)$/.test(cur.type)) { cur.focus(); return; }
    cur.click();
  }
  function tabs(d) {
    const L = layer(); const list = [...L.querySelectorAll('[role="tab"]')].filter(visible);
    if (!list.length) return false;
    const i = Math.max(0, list.findIndex(t => t.getAttribute('aria-selected') === 'true'));
    list[(i + d + list.length) % list.length].click();
    mark(null); return true;
  }
  function edge(id, down, t, repeat) {
    const h = held.get(id);
    if (!down) { held.delete(id); return false; }
    if (!h) { held.set(id, { at: t, next: t + 380 }); return true; }
    if (repeat && t >= h.next) { h.next = t + 130; return true; }
    return false;
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    if (!pad) { if (cur && t - lastPad > 8000) mark(null); return; }
    if (busy()) { held.clear(); mark(null); return; }
    const B = i => !!pad.buttons[i]?.pressed, ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    const dirs = [['u', B(12) || ay < -0.6, 0, -1], ['d', B(13) || ay > 0.6, 0, 1], ['l', B(14) || ax < -0.6, -1, 0], ['r', B(15) || ax > 0.6, 1, 0]];
    let any = false;
    for (const [id, down, dx, dy] of dirs) if (edge(id, down, t, true)) { move(dx, dy); any = true; }
    if (edge('a', B(0), t, false)) { press(); any = true; }
    if (edge('b', B(1), t, false)) { back(); mark(null); any = true; }
    for (const [id, i] of [['x', 2], ['y', 3]]) if (edge(id, B(i), t, false)) { buttons(id); any = true; }
    if (edge('lb', B(4), t, false)) { if (!buttons('lb')) tabs(-1); any = true; }
    if (edge('rb', B(5), t, false)) { if (!buttons('rb')) tabs(1); any = true; }
    if (edge('lt', B(6), t, true)) { buttons('lt'); any = true; }
    if (edge('rt', B(7), t, true)) { buttons('rt'); any = true; }
    if (edge('start', B(9), t, false)) { buttons('start'); any = true; }
    if (any) { lastPad = t; document.body.classList.add('lf-pad'); }
    if (cur && !cur.isConnected) {
      const same = items().find(el => sig(el) === curSig), keep = curSig;
      cur = null; mark(same || null); if (!same) curSig = keep;
    }
  }
  if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf), get current() { return cur; }, focusFirst: () => mark(first()) };
}

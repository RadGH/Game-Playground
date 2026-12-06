// COPY of the playground's shared/touch-guard.js (this game also runs from its own server, where the playground's shared/ isn't served). Keep in sync.
// Touch guard: a game page stays a game on a phone. One line in a game's index.html (after the viewport meta):
//
//   <script type="module" src="../../shared/touch-guard.js"></script>
//
// It runs by itself when a <script> tag loads it. Pages that import it from code call guardTouch() once instead.
// Safe to run more than once.
//
// Why (Deepmark on an iPhone, 2026-12-06, lessons rule 30): a long press anywhere in play started a TEXT SELECTION
// over the whole page (everything tinted blue, drag handles on the XP bar), opened the copy / look-up bubble and took
// the finger away from the game, so the hero stopped. A quick double tap zoomed the page and it stayed zoomed:
// iOS ignores `user-scalable=no`, and a full-screen game has nothing left to pinch back out with.
//
// What it does:
//   - touch-guard.css (added here if the page didn't link it): nothing selectable, no callout bubble, no grey tap
//     flash, no image dragging, no pull-to-refresh, `touch-action: manipulation` page-wide (no double-tap zoom).
//     Typing and copying still work in inputs, text areas, editable text and anything marked
//     class="selectable" / data-selectable (chat, names, the bug report box).
//   - clears a selection that starts outside those places anyway (on touch-start and on selectionchange).
//   - no long-press / right-click browser menu over the game (contextmenu default refused; the game's own
//     listeners still get the event, so right-click actions keep working).
//   - refuses Safari's pinch gesture (gesturestart / gesturechange / gestureend). A game's own two-finger zoom
//     runs on pointer / touch events and still works.
//   - a second tap within 300 ms on something that isn't a control or a text box is not allowed to zoom
//     (touchend default refused; the tapped element still gets its click and dblclick).
//   - the viewport meta gets maximum-scale=1 and user-scalable=no (and is created if missing).
//   - if the page is zoomed anyway (visualViewport.scale > 1), it is put back to 1 once the fingers are up,
//     and on every turn of the phone.
const EDIT = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), .selectable, [data-selectable]';
const CONTROL = 'button, a, input, select, textarea, label, [role="button"], [contenteditable]';
let done = false;

/** True when the node sits where the player may type or copy text. */
export function canSelect(node) {
  const el = node && (node.nodeType === 1 ? node : node.parentElement);
  return !!el?.closest?.(EDIT);
}

/** Install the guard on a document (default: this page). Returns the document's guard state. */
export function guardTouch(doc = globalThis.document) {
  if (!doc) return null;
  const win = doc.defaultView || globalThis;
  if (doc.__touchGuard) return doc.__touchGuard;
  const state = doc.__touchGuard = { resets: 0, cleared: 0, blockedTaps: 0 };
  done = true;

  // 1. The stylesheet (once).
  if (!doc.querySelector('link[href*="touch-guard.css"]')) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./touch-guard.css', import.meta.url).href;
    (doc.head || doc.documentElement).appendChild(link);
  }
  // Inline backup for the moments before the stylesheet arrives.
  const root = doc.documentElement.style;
  root.touchAction = 'manipulation';
  root.webkitUserSelect = 'none'; root.userSelect = 'none';
  root.webkitTouchCallout = 'none';

  // 2. Viewport: no zoom.
  let vp = doc.querySelector('meta[name="viewport"]');
  if (!vp) {
    vp = doc.createElement('meta'); vp.name = 'viewport'; vp.content = 'width=device-width, initial-scale=1';
    (doc.head || doc.documentElement).prepend(vp);
  }
  let base = vp.content.split(',').map(s => s.trim()).filter(s => s && !/^(maximum-scale|user-scalable|minimum-scale)\s*=/.test(s));
  if (!base.some(s => /^initial-scale/.test(s))) base.push('initial-scale=1');
  const fixed = [...base, 'maximum-scale=1', 'user-scalable=no'].join(', ');
  vp.content = fixed;

  // 3. Selection: never outside text boxes / marked text.
  const clearSel = () => {
    const sel = win.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    if (canSelect(sel.anchorNode) && canSelect(sel.focusNode)) return;
    sel.removeAllRanges(); state.cleared++;
  };
  doc.addEventListener('selectionchange', clearSel);
  doc.addEventListener('selectstart', e => { if (!canSelect(e.target)) e.preventDefault(); }, true);

  // 4. Long-press / right-click menu.
  doc.addEventListener('contextmenu', e => { if (!canSelect(e.target)) e.preventDefault(); }, true);
  doc.addEventListener('dragstart', e => { if (!canSelect(e.target) && /^(IMG|CANVAS|SVG|VIDEO)$/i.test(e.target?.nodeName || '')) e.preventDefault(); }, true);

  // 5. Safari pinch + double tap.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) doc.addEventListener(ev, e => e.preventDefault(), { passive: false });
  doc.addEventListener('dblclick', e => { if (!canSelect(e.target)) e.preventDefault(); }, { passive: false });
  // On the window in the capture phase: first to see every touch, even one a game stops from going further.
  let lastEnd = 0, fingers = 0, lastTouch = 0;
  const count = e => { fingers = e.touches.length; lastTouch = Date.now(); };
  win.addEventListener('touchstart', e => { count(e); clearSel(); }, { capture: true, passive: true });
  win.addEventListener('touchmove', count, { capture: true, passive: true });
  win.addEventListener('touchend', e => {
    count(e);
    const now = e.timeStamp || Date.now();
    const t = e.target, quick = now - lastEnd < 300 && e.changedTouches.length === 1 && e.touches.length === 0;
    lastEnd = now;
    if (quick && !t?.closest?.(CONTROL) && e.cancelable) {
      e.preventDefault(); state.blockedTaps++;
      // preventDefault also drops the click (and the dblclick); hand both back, so a quick second tap still counts
      // for HUD elements and canvases that listen for clicks (minimaps, a world map's double-tap zoom).
      if (t && typeof t.dispatchEvent === 'function') {
        const p = e.changedTouches[0], o = { bubbles: true, cancelable: true, view: win, clientX: p.clientX, clientY: p.clientY, screenX: p.screenX, screenY: p.screenY };
        t.dispatchEvent(new MouseEvent('click', { ...o, detail: 2 }));
        t.dispatchEvent(new MouseEvent('dblclick', { ...o, detail: 2 }));
      }
    }
    if (!fingers) resetZoomSoon();
  }, { capture: true, passive: false });
  win.addEventListener('touchcancel', e => { count(e); if (!fingers) resetZoomSoon(); }, { capture: true, passive: true });

  // 6. Stuck zoom: put it back.
  const vv = win.visualViewport;
  let timer = 0;
  function resetZoom() {
    timer = 0;
    if (!vv || vv.scale <= 1.01) return;
    // fingers still down (iOS can skip touchend, rule 30: trust the count only while touches keep arriving)
    if (fingers && Date.now() - lastTouch < 1500) { resetZoomSoon(); return; }
    state.resets++;
    // Changing the viewport meta makes iOS re-apply it, which snaps the zoom back to 1.
    vp.content = fixed.replace('maximum-scale=1', 'maximum-scale=1.0');
    win.setTimeout(() => { vp.content = fixed; }, 60);
    win.scrollTo?.(win.scrollX, win.scrollY);
  }
  function resetZoomSoon() { if (!timer) timer = win.setTimeout(resetZoom, 350); }
  vv?.addEventListener('resize', resetZoomSoon);
  win.addEventListener('orientationchange', resetZoomSoon);
  win.screen?.orientation?.addEventListener?.('change', resetZoomSoon);
  state.resetZoom = resetZoom;
  return state;
}

/** Has the guard been installed on this page? */
export const touchGuarded = () => done;

// Loaded by a <script> tag (not imported by code that opts in itself): run straight away.
if (globalThis.document && document.querySelector('script[src*="touch-guard.js"]')) guardTouch(document);

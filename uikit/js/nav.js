// Menu navigation with a controller (and, if the game wants it, the arrow keys): a highlight ("focus ring", the class
// `pad-focus`) walks the buttons of the TOP layer only — the last open window or dialog, else the screen — and
//   d-pad / left stick   move the highlight to the nearest button in that direction (held = repeats)
//   A                    presses it (a select steps to its next option; a text box takes the typing focus)
//   B                    goes back (the game's `back()`: close the top window, else the screen's Back button)
// The highlighted button is scrolled into view, follows the game when it moves the focus itself (a window opening on
// its first useful control), and finds the same button again when the screen is redrawn under it.
//
// Merged from the 12 copies that started as Tumblefair's js/client/padnav.js (report #14, 2026-10-23: "Controller
// doesn't work on the lobby menu") — Oathwild, Wyrmroad, Overdrive Frame, Arcline, Spirehold, Grimring, Hullforge,
// Voidwright, Rogueloot, Lodestar, Larkfield all carried the same code with a different list of layers.
//
//   const nav = createPadNav({ layers: '.modal, .ow-win', root: () => document.getElementById('ui'), busy, back })
//   nav.stop() · nav.current (the highlighted element) · nav.move(dx, dy) · nav.press() · nav.mark(el)
//
// `pickNext(items, cur, dx, dy)` is the pure part (plain rectangles in, the chosen one out) so it is unit-tested.

export const FOCUSABLE = 'button:not([disabled]), [data-act]:not([disabled]), input:not([type=hidden]), select, textarea, a[href]';
/** Shared windows every game can have open: dialogs, What's new, credits, sign-in. Games add their own window class. */
export const SHARED_LAYERS = '.modal, .wn-root, .cr-root, .rgs-signin, .gdlg';

const mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/**
 * The next item from `cur` in direction (dx, dy) ∈ {(0,±1), (±1,0)}. Items are `{ rect: {left, top, width, height} }`
 * (anything else on them is carried through). Scored by the distance along the move plus a sideways cost: small for
 * an item in line with the current one (their edges overlap across the move), big for one off to the side, so a long
 * row is walked in order and a grid moves like a grid. Returns null when nothing lies that way.
 */
export function pickNext(items, cur, dx, dy) {
  if (!cur) return items[0] || null;
  const ra = cur.rect, a = mid(ra);
  let best = null, score = Infinity;
  for (const it of items) {
    if (it === cur) continue;
    const rb = it.rect, b = mid(rb);
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy, side = Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx);
    if (along <= 4) continue;
    const inLine = dy ? rb.left + rb.width > ra.left + 2 && rb.left < ra.left + ra.width - 2
      : rb.top + rb.height > ra.top + 2 && rb.top < ra.top + ra.height - 2;
    const s = along + side * (inLine ? 0.5 : 2.5);
    if (s < score) { score = s; best = it; }
  }
  return best;
}

/** Held-button timing: a press counts once when it goes down, then repeats while held (380 ms first, then every 130). */
export function createRepeater({ first = 380, every = 130 } = {}) {
  const held = new Map();
  return {
    edge(id, down, t, repeat) {
      const h = held.get(id);
      if (!down) { held.delete(id); return false; }
      if (!h) { held.set(id, { at: t, next: t + first }); return true; }
      if (repeat && t >= h.next) { h.next = t + every; return true; }
      return false;
    },
    clear() { held.clear(); },
  };
}

/** Standard-mapping pad → menu directions and buttons (d-pad 12-15 or the left stick past 0.6; A = 0, B = 1). */
export function padMenuState(pad) {
  const B = i => !!pad.buttons[i]?.pressed, ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
  return { u: B(12) || ay < -0.6, d: B(13) || ay > 0.6, l: B(14) || ax < -0.6, r: B(15) || ax > 0.6, a: B(0), b: B(1) };
}

/** A slider's value one step along (`dir` ±1), kept inside min / max (the pad's left / right on a focused slider). */
export function nudgeRange({ value, min = 0, max = 100, step = 1 }, dir) {
  const st = Number(step) > 0 ? Number(step) : 1, lo = min === '' ? 0 : Number(min), hi = max === '' ? 100 : Number(max);
  const v = Math.min(hi, Math.max(lo, Number(value) + st * dir));
  return Number.isFinite(v) ? +v.toFixed(6) : Number(value);
}

const visibleDefault = el => {
  const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none';
};

/**
 * @param {object} o
 * @param {string} [o.layers]   CSS selector of everything that counts as a window over the screen (the game's window
 *                              class + SHARED_LAYERS). The last visible match is the top layer.
 * @param {string} [o.top]      a selector that, when present, is the top layer whatever else is open (Tumblefair's big QR)
 * @param {Function} [o.root]   the screen when no window is open (default #ui, else body)
 * @param {Function} [o.busy]   true while the game owns the pad (play): no highlight, nothing pressed
 * @param {Function} [o.back]   B pressed: close the top window or go back
 * @param {string} [o.capture]  while an element matching this exists the pad is someone else's (a "press a button" box)
 * @param {boolean} [o.keys]    also move with the arrow keys / Enter / Backspace while a window is open (off by default)
 * @param {boolean} [o.follow]  the highlight follows the game's own focus moves (default true)
 * @param {Function} [o.readPad] the pad to read (default: the first connected navigator gamepad)
 * @param {Function} [o.isVisible] override the visibility test (tests)
 * @param {boolean} [o.excludeLayersFromRoot] on the screen, skip buttons that sit inside a layer (Tumblefair style)
 * @param {boolean} [o.ranges]  left / right on a highlighted slider change its value instead of moving (tool pages)
 * @param {string} [o.focusable] what counts as a control (default FOCUSABLE; tool pages add `summary` section heads)
 */
export function createPadNav({
  layers = SHARED_LAYERS, top = null, root = () => document.getElementById('ui') || document.body, busy = () => false,
  back = () => false, capture = '[data-pad-capture]', keys = false, follow = true,
  readPad = () => [...(navigator.getGamepads?.() || [])].find(p => p && p.connected) || null,
  isVisible = visibleDefault, excludeLayersFromRoot = false, ranges = false, focusable = FOCUSABLE,
} = {}) {
  let cur = null, curSig = '', raf = 0, lastPad = 0, lastAe = null, stopped = false;
  const rep = createRepeater();
  const sig = el => [el.tagName, el.id, el.dataset.act, el.dataset.key, el.dataset.value, el.dataset.num, el.dataset.bool, el.dataset.i, el.dataset.pid, el.textContent.trim().slice(0, 40)].join('|');
  const layer = () => (top && document.querySelector(top)) || [...document.querySelectorAll(layers)].filter(isVisible).pop() || root() || document.body;
  const items = () => {
    const L = layer(), onRoot = !L.matches?.(layers);
    return [...L.querySelectorAll(focusable)].filter(el => isVisible(el) && !(excludeLayersFromRoot && onRoot && el.closest(layers)));
  };
  function mark(el) {
    if (cur === el) return;
    cur?.classList.remove('pad-focus'); cur = el; curSig = el ? sig(el) : '';
    if (el) {
      el.classList.add('pad-focus'); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      // real focus: text boxes take typing, and anything with a tooltip opens it (lessons rule 10)
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.matches('[data-tip],[data-tip-html],[data-tip-render]')) el.focus({ preventScroll: true });
    }
  }
  function move(dx, dy) {
    if (ranges && dx && cur?.type === 'range' && cur.isConnected) {   // a slider takes left / right as its value
      cur.value = String(nudgeRange(cur, dx));
      cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const all = items(); if (!all.length) return mark(null);
    if (!cur || !all.includes(cur)) return mark(all[0]);
    const wrapped = all.map(el => ({ el, rect: el.getBoundingClientRect() }));
    const best = pickNext(wrapped, wrapped.find(w => w.el === cur), dx, dy);
    if (best) mark(best.el);
  }
  function press() {
    if (!cur || !items().includes(cur)) return move(0, 1);
    if (cur.tagName === 'SELECT') {
      cur.focus(); const n = cur.options.length;
      if (n) { cur.selectedIndex = (cur.selectedIndex + 1) % n; cur.dispatchEvent(new Event('change', { bubbles: true })); cur.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (cur.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/.test(cur.type)) { cur.focus(); return; }
    if (cur.tagName === 'SUMMARY') { cur.parentElement.open = !cur.parentElement.open; return; }   // a section head opens / closes
    cur.click();
  }
  function frame(t) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const pad = readPad();
    if (!pad) { if (cur && t - lastPad > 8000) mark(null); return; }
    if (busy() || (capture && document.querySelector(capture))) { rep.clear(); if (busy()) mark(null); return; }
    const s = padMenuState(pad);
    let any = false;
    for (const [id, dx, dy] of [['u', 0, -1], ['d', 0, 1], ['l', -1, 0], ['r', 1, 0]]) if (rep.edge(id, s[id], t, true)) { move(dx, dy); any = true; }
    if (rep.edge('a', s.a, t, false)) { press(); any = true; }
    if (rep.edge('b', s.b, t, false)) { back(); mark(null); any = true; }
    if (any) lastPad = t;
    if (cur && !cur.isConnected) {                 // the screen was redrawn under us: the same button again, if still there
      const same = items().find(el => sig(el) === curSig), keep = curSig;
      cur = null; mark(same || null); if (!same) curSig = keep;
    }
    if (follow) {
      // the game moved the focus itself (a window opened on its first useful control): the highlight follows it
      const ae = document.activeElement;
      if (ae !== lastAe) { lastAe = ae; if (ae && ae !== cur && ae !== document.body && items().includes(ae)) mark(ae); }
    }
  }
  const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const onKey = e => {
    if (busy() || !document.querySelector(layers)) return;
    if (e.target?.closest?.('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select')) return;
    const d = KEYS[e.key];
    // (a key counts as menu use like a pad press: without it the frame loop, finding no controller, cleared the
    // highlight the arrow keys had just set — keyboard-only menu navigation showed nothing; Farhaul H11)
    if (d) { e.preventDefault(); lastPad = performance.now(); move(...d); return; }
    if (e.key === 'Enter' && cur && cur !== document.activeElement) { e.preventDefault(); lastPad = performance.now(); press(); }
  };
  if (keys) addEventListener('keydown', onKey);
  raf = requestAnimationFrame(frame);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); if (keys) removeEventListener('keydown', onKey); mark(null); },
    get current() { return cur; },
    move, press, mark, items, layer,
  };
}

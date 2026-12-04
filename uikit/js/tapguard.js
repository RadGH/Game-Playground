// The 350 ms tap guard (lessons rule 86): the tap that OPENED a window must never answer it. On a phone the finger
// lifts, the window appears, and that same tap's click lands on the backdrop (= Cancel) or on a button under the
// finger — the window just flashes. So a click inside a freshly opened window is dropped when the press it belongs to
// started before the window opened and the window is younger than `ms`. Clicks from a press made AFTER the window
// opened always work (a quick player, a test), and so do keyboard / controller presses (no pointer press at all).
// shared/dialog.js drops every click in its first 350 ms; windows use this narrower form so nothing real is lost.

let lastDown = -1e9;
let installed = false;
function install() {
  if (installed || typeof addEventListener !== 'function') return;
  installed = true;
  addEventListener('pointerdown', () => { lastDown = performance.now(); }, true);
}

/** Pure rule (unit-tested): drop this click? */
export function swallowClick({ now, openedAt, lastDownAt, ms = 350, window: win = 1500 }) {
  return now - openedAt < ms && lastDownAt <= openedAt && openedAt - lastDownAt < win;
}

/** Guard `root` from the moment it opens. Returns a function that removes the guard. */
export function tapGuard(root, { ms = 350 } = {}) {
  install();
  const openedAt = performance.now();
  const fn = e => {
    if (swallowClick({ now: performance.now(), openedAt, lastDownAt: lastDown, ms })) { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  root.addEventListener('click', fn, true);
  // a backdrop that closes on pointerdown is safe already (the opening press went down before the window existed)
  return () => root.removeEventListener('click', fn, true);
}

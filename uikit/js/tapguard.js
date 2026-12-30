// The tap guard (lessons rule 86): the tap that OPENED a window must never answer it. On a phone the finger
// lifts, the window appears, and that same tap's click lands on the backdrop (= Cancel) or on a button under the
// finger — the window just flashes, or worse: it bought a horse (Far Wilds, 2026-12-29). So a click inside a window is
// dropped when the finger or mouse button it belongs to went down before the window opened, however long it was held.
// (It used to let go after 350 ms, so a slow tap or a slow frame got through; and it began to listen for presses only
// when the first window opened, so a session's first window had no guard at all.) Clicks from a press made AFTER the window
// opened always work (a quick player, a test), and so do keyboard / controller presses (no pointer press at all).
// shared/dialog.js drops every click in its first 350 ms; windows use this narrower form so nothing real is lost.

let lastDown = -1e9;
let installed = false;
function install() {
  if (installed || typeof addEventListener !== 'function') return;
  installed = true;
  addEventListener('pointerdown', () => { lastDown = performance.now(); }, true);
}

install();

/** Pure rule (unit-tested): drop this click? pointer = it came from a finger or a mouse (not a key, a controller, code). */
export function swallowClick({ openedAt, lastDownAt, pointer = true }) { return pointer && lastDownAt <= openedAt; }

/** Guard `root` from the moment it opens. Returns a function that removes the guard. */
export function tapGuard(root) {
  const openedAt = performance.now();
  const fn = e => {
    if (swallowClick({ openedAt, lastDownAt: lastDown, pointer: e.isTrusted && e.detail > 0 })) { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  root.addEventListener('click', fn, true);
  // a backdrop that closes on pointerdown is safe already (the opening press went down before the window existed)
  return () => root.removeEventListener('click', fn, true);
}

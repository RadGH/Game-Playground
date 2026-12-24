// Phaseglass touch feedback: a short buzz under the thumb when a light is taken, tapped, when a target fills and when
// a level is solved. Two roads, both silent when the device has neither, and neither ever asks or pops anything up:
//   vibrate   navigator.vibrate — Android phones (Chrome, Firefox, Samsung). The patterns below, in milliseconds.
//   tick      iPhone has no navigator.vibrate. Safari 17.4 and later gives a light system tick when a switch-style
//             checkbox (<input type="checkbox" switch>) is toggled, and toggling one through its label counts. That is
//             the only road on an iPhone that needs no permission; it is NOT a documented feature, Apple may limit it
//             to presses (or remove it) in any release, and then this simply does nothing. One tick per toggle: a
//             pattern becomes a few ticks in a row. Never checked on a real iPhone from this PC.
// Settings → Vibration turns either off. PATTERNS and `hapticKind` are pure (the node test reads them).

export const PATTERNS = {
  grab: { ms: 6, ticks: 1 },                       // a light taken in hand
  tap: { ms: 10, ticks: 1 },                       // a light turned, tuned or changed in colour
  fill: { ms: 8, ticks: 1 },                       // a target has held long enough
  wake: { ms: 6, ticks: 1 },                       // a bud of the ending opens
  solved: { ms: [14, 60, 14, 60, 22], ticks: 3 },  // the level is solved
};

/** Which road this device has: 'vibrate', 'tick' or 'none'. env = { vibrate: bool, ios: bool, switchInput: bool }. */
export function hapticKind({ vibrate = false, ios = false, switchInput = false } = {}) {
  return vibrate ? 'vibrate' : ios && switchInput ? 'tick' : 'none';
}

export function createHaptics({ enabled = () => true } = {}) {
  const nav = globalThis.navigator || {};
  const ios = /iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1);
  const kind = hapticKind({ vibrate: typeof nav.vibrate === 'function', ios, switchInput: typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype });
  const H = { kind, count: 0, last: null };
  let label = null;
  const tick = () => {
    if (!label) {                                                    // made once: a hidden switch inside its label (never focusable, never read out)
      label = document.createElement('label'); label.setAttribute('aria-hidden', 'true'); label.style.display = 'none';
      const box = document.createElement('input'); box.type = 'checkbox'; box.setAttribute('switch', ''); box.tabIndex = -1;
      label.append(box); document.body.append(label);
    }
    label.click();
  };
  /** One of PATTERNS by name. Safe anywhere: it does nothing when the setting is off or the device has no road. */
  H.pulse = name => {
    const p = PATTERNS[name];
    if (!p || kind === 'none' || !enabled()) return false;
    H.count++; H.last = name;
    try {
      if (kind === 'vibrate') nav.vibrate(p.ms);
      else for (let k = 0; k < p.ticks; k++) { if (k) setTimeout(tick, k * 90); else tick(); }
    } catch { /* not allowed just now */ }
    return true;
  };
  return H;
}

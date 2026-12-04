// Key bindings: ONE table of actions per game (lessons rule 34: every key has one owner), the player's changes saved
// per game and per device, conflicts found, and the short label for a button on the device in use (rule 18: hints
// follow the device — a key, a controller button, or nothing on touch, where the button IS the control).
// Merged from Oathwild js/client/input/bindings.js, Wyrmroad js/input/bindings.js, Overdrive Frame, Thousandvale,
// Bannerline and Farhold's tables.
//
//   const B = createBindings({ game: 'oathwild', actions: [
//     { group: 'Move', id: 'dodge', name: 'Dodge roll', keys: ['Space'], pad: [0], mode: 'press' }, … ] })
//     (a row may also be the tuple [group, id, name, keys, pad, mode])
//   const b = B.load()            → { dodge: { keys: ['Space'], pad: [0] }, … }  (defaults + this device's changes)
//   B.rebind(b, 'dodge', 'KeyV')  gives KeyV to dodge and takes it from any other action; B.save(b); B.reset()
//   B.conflicts(b)                → [{ code, pad, actions: ['a', 'b'] }] (codes owned twice — empty when sound)
//   B.hint(b, 'dodge', 'pad')     → 'A'      keyName('KeyV') → 'V'   padName(0) → 'A'
//
// Codes are KeyboardEvent.code, or 'Mouse0' / 'Mouse1' / 'Mouse2'; pad buttons are standard-mapping numbers:
// 0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 Back · 9 Start · 10 L3 · 11 R3 · 12-15 d-pad up/down/left/right.

export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
export const padName = i => PAD_NAMES[i] ?? `Button ${i}`;
const KEY_NAMES = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Tab: 'Tab', Escape: 'Esc', Backquote: '`', AltLeft: 'Alt', AltRight: 'Right Alt',
  ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backspace: 'Backspace',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backslash: '\\',
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click',
};
/** How a key code is written on screen ('KeyE' → 'E', 'Digit1' → '1', 'ShiftLeft' → 'Shift', 'Mouse0' → 'Left click'). */
export function keyName(code) {      // (one argument only: it is used as list.map(keyName))
  if (!code) return '';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return code.replace(/^(Numpad|Key)/, '');
}

/** Turn a row (object or Oathwild-style tuple) into { group, id, name, keys, pad, mode, fixedPad? }. */
export function normalizeAction(a) {
  if (Array.isArray(a)) { const [group, id, name, keys = [], pad = [], mode = 'press'] = a; return { group, id, name, keys, pad, mode }; }
  return { group: a.group || '', id: a.id, name: a.name || a.id, keys: a.keys || [], pad: a.pad || [], mode: a.mode || 'press', fixedPad: a.fixedPad || null };
}

/** Every code owned by more than one action. `allow`: [[a, b], …] pairs that may share (e.g. two menus on Esc). */
export function findConflicts(bindings, { allow = [] } = {}) {
  const okPair = (a, b) => allow.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const out = [];
  for (const pad of [false, true]) {
    const owners = new Map();
    for (const [id, b] of Object.entries(bindings)) for (const c of (pad ? b.pad : b.keys) || []) { if (!owners.has(c)) owners.set(c, []); owners.get(c).push(id); }
    for (const [code, ids] of owners) {
      if (ids.length < 2) continue;
      const clash = ids.some((a, i) => ids.slice(i + 1).some(b => !okPair(a, b)));
      if (clash) out.push({ code, pad, actions: ids });
    }
  }
  return out;
}

const memoryStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const browserStore = () => { try { return globalThis.localStorage || memoryStore(); } catch { return memoryStore(); } };

/**
 * @param {object} o
 * @param {string} o.game          the game's folder name; the saved key is `<game>.bindings` unless `key` is given
 * @param {Array}  o.actions       the table (objects or tuples)
 * @param {number} [o.max=2]       codes kept per action and device kind (a rebind pushes the oldest out)
 * @param {object} [o.storage]     a localStorage-like store (tests); try/catch round every use
 * @param {Function} [o.padHint]   (actionId) → a special pad label (Oathwild's LB+A chords), else the first button
 */
export function createBindings({ game, key = `${game}.bindings`, actions, max = 2, storage = null, padHint = null } = {}) {
  const rows = actions.map(normalizeAction);
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const store = () => storage || browserStore();
  const defaults = () => Object.fromEntries(rows.map(r => [r.id, { keys: [...r.keys], pad: [...r.pad] }]));
  function load() {
    let o = {}; try { o = JSON.parse(store().getItem(key) || '{}') || {}; } catch { o = {}; }
    const out = {};
    for (const r of rows) out[r.id] = { keys: Array.isArray(o[r.id]?.keys) ? o[r.id].keys : [...r.keys], pad: Array.isArray(o[r.id]?.pad) ? o[r.id].pad : [...r.pad] };
    return out;
  }
  /** Only the actions that differ from the defaults are saved, so a new default reaches players who never changed it. */
  function save(b) {
    const diff = {};
    for (const r of rows) if (JSON.stringify(b[r.id]) !== JSON.stringify({ keys: r.keys, pad: r.pad })) diff[r.id] = b[r.id];
    try { store().setItem(key, JSON.stringify(diff)); } catch { /* private window */ }
    return diff;
  }
  /** Give `code` to `action` and take it away from every other action (one owner per key). */
  function rebind(b, action, code, { pad = false } = {}) {
    for (const id of Object.keys(b)) { const list = pad ? b[id].pad : b[id].keys; const i = list.indexOf(code); if (i >= 0) list.splice(i, 1); }
    const list = pad ? b[action].pad : b[action].keys;
    list.unshift(code);
    if (list.length > max) list.length = max;
    return b;
  }
  function reset() { try { store().removeItem(key); } catch { /* blocked */ } return load(); }
  /** Which actions would lose `code` if it went to `action` (for "Shift moves from Sprint" before the change). */
  function wouldTake(b, action, code, { pad = false } = {}) {
    return Object.keys(b).filter(id => id !== action && (pad ? b[id].pad : b[id].keys).includes(code));
  }
  /** The short label for an action on the device in use: 'keys' | 'pad' | 'touch'. */
  function hint(b, action, device = 'keys') {
    const x = b[action]; if (!x) return '';
    if (device === 'pad') { const special = padHint?.(action); if (special != null) return special; return x.pad.length ? padName(x.pad[0]) : ''; }
    if (device === 'touch') return '';
    return keyName(x.keys[0]);
  }
  return { key, rows, byId, defaults, load, save, rebind, reset, wouldTake, hint, conflicts: (b, o) => findConflicts(b, o), keyName, padName };
}

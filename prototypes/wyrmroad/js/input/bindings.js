// THE one binding table (lessons rule 34: every key has one owner). Every scheme a player can join with, every action
// it has, the keys/buttons for it and the short label shown on buttons and hints (rule 18: hints follow the device).
// FOUR BUTTONS (round 3, owner 2026-12-16: "simplify controls to just four buttons"): Light, Heavy, Spell/Action (the
// class spell, or what is in reach: pick up, talk, open) and Defend (block with a shield, else a dodge roll). Revive is
// automatic (stand beside a partner).
//
//   SCHEMES.kbm  keyboard + mouse (one player, THE DEFAULT — owner #93): WASD walk, left click Light, right click Heavy,
//                E Spell/Action, Space Defend (Left Shift too, for old hands). Never Ctrl: Ctrl+W closes the browser tab.
//                These keys never touch the arrows or the right-half keys, so a second player can share the keyboard.
//   SCHEMES.kb   keyboard only: J Light, K Heavy, L Spell/Action, Space Defend (both Shifts too) — picked in Settings
//   SCHEMES.kbL / kbR   left / right half (two people, one keyboard): F G R C · K L I Period
//   SCHEMES.pad  a game controller (standard mapping): A Light, X Heavy, Y Spell/Action, B Defend; RB Spell/Action,
//                LB / LT / RT Defend (held buttons under the fingers); Start the menu
//   SCHEMES.touch  on-screen stick + four buttons in a diamond (one player)
//
import { keyName, padName, createBindings } from '../../../../uikit/js/bindings.js';

// Moves: `up` is UP the screen (into the street, mz −), `down` toward the camera (mz +). W = up (rule 26).
export const ACTIONS = ['attack', 'heavy', 'spell', 'defend'];
/** Actions read as presses (`defend` is held: a shield keeps its guard up; a roll starts on the press). */
export const EDGE_ACTIONS = ['attack', 'heavy', 'spell'];
export const ACTION_NAMES = {
  attack: 'Light', heavy: 'Heavy', spell: 'Spell / Action', defend: 'Defend', pause: 'Menu',
  left: 'Left', right: 'Right', up: 'Up the street', down: 'Down the street', move: 'Move',
};
export const ACTION_HELP = {
  attack: 'Three quick hits in a row; the last one knocks the enemy back',
  heavy: 'Slow and strong: breaks a raised shield, knocks the enemy down. Throws a road weapon you hold',
  spell: 'Casts your spell when it is charged. Picks up a road weapon at your feet, or talks to and opens what is in reach',
  defend: 'With a shield: hold to block (block just as a hit lands to stagger the attacker). Without one: tap to dodge-roll; roll just as a blow lands to ready a counter, then Light strikes back',
  pause: 'Open the menu',
};

// Keyboard codes (KeyboardEvent.code). Each scheme: move keys + one list of codes per action.
export const SCHEMES = {
  kbm: {
    name: 'Keyboard and mouse', short: 'Keyboard and mouse', kind: 'keyboard', mouse: true,
    move: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'] },
    keys: { attack: [], heavy: [], spell: ['KeyE'], defend: ['Space', 'ShiftLeft'], pause: ['Escape'] },
    buttons: { attack: 0, heavy: 2 },      // MouseEvent.button: 0 left, 2 right
    join: ['Enter'],
  },
  kb: {
    name: 'Keyboard only', short: 'Keyboard', kind: 'keyboard',
    move: { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'] },
    keys: { attack: ['KeyJ'], heavy: ['KeyK'], spell: ['KeyL'], defend: ['Space', 'ShiftLeft', 'ShiftRight'], pause: ['Escape'] },
    join: ['Enter', 'KeyJ'],
  },
  kbL: {
    name: 'Keyboard, left half', short: 'Left keys', kind: 'keyboard',
    move: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'] },
    keys: { attack: ['KeyF'], heavy: ['KeyG'], spell: ['KeyR'], defend: ['KeyC'], pause: ['Escape'] },
    join: ['KeyF'],
  },
  kbR: {
    name: 'Keyboard, right half', short: 'Right keys', kind: 'keyboard',
    move: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] },
    keys: { attack: ['KeyK'], heavy: ['KeyL'], spell: ['KeyI'], defend: ['Period'], pause: ['Escape'] },
    join: ['KeyK'],
  },
  pad: {
    name: 'Controller', short: 'Controller', kind: 'pad',
    // standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 L3, 11 R3, 12-15 d-pad
    buttons: { attack: [0], heavy: [2], spell: [3, 5], defend: [1, 4, 6, 7], pause: [9] },
    dpad: { up: 12, down: 13, left: 14, right: 15 },
    join: [0, 9],
  },
  touch: { name: 'Touch', short: 'Touch', kind: 'touch' },
};

/** The two whole-keyboard layouts a player can pick in Settings (the default first). The device id 'kb' (one player
 *  on the whole keyboard) plays with whichever is picked: schemeFor('kb') → 'kbm' | 'kb'. */
export const KEYBOARD_LAYOUTS = ['kbm', 'kb'];
let layout = 'kbm';
export function setKeyboardLayout(id) { layout = KEYBOARD_LAYOUTS.includes(id) ? id : 'kbm'; }
export const keyboardLayout = () => layout;
export const schemeFor = device => (device === 'kb' ? layout : device);
export const MOUSE_LABELS = { 0: 'Left click', 1: 'Middle click', 2: 'Right click', 3: 'Back button', 4: 'Forward button' };
export const MOUSE_SHORT = { 0: 'LMB', 1: 'MMB', 2: 'RMB', 3: 'M4', 4: 'M5' };
// how keys and pad buttons are written on screen: the playground UI Kit's names (uikit/js/bindings.js), one list for
// every game ('KeyJ' → 'J', 'ShiftRight' → 'Right Shift', 12 → 'D-pad up')
export { keyName, padName };

/** The label to print on a button / hint for this action on this scheme ('' on touch: the button IS the control). */
export function keyLabel(scheme, action) {
  const S = SCHEMES[schemeFor(scheme)]; if (!S) return '';
  if (S.kind === 'pad') return (S.buttons[action] || []).map(padName)[0] || '';
  if (S.kind === 'keyboard') {
    if (S.move[action]) return S.move[action].map(keyName)[0];
    if (S.mouse && S.buttons?.[action] != null) return MOUSE_SHORT[S.buttons[action]];
    return (S.keys[action] || []).map(keyName)[0] || '';
  }
  return '';
}

/** Every keyboard code → [scheme, action] (for the Controls screen and the one-owner test). */
export function keyOwners(schemes = ['kbm']) {
  const out = new Map();
  for (const id of schemes) {
    const S = SCHEMES[id];
    for (const [a, codes] of [...Object.entries(S.move || {}), ...Object.entries(S.keys || {})]) for (const c of codes) {
      if (!out.has(c)) out.set(c, []);
      out.get(c).push([id, a]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// R9.3 (2026-12-17): every button can be changed, per way of playing — the whole keyboard (each of its two layouts), the
// left and right halves (two on one keyboard) and the controller — through the playground UI Kit (createBindings: the
// player's changes saved on this device under wyrmroad.bindings.<scheme>, only what differs from the default; a key
// moves from whatever action had it). The changes are written into SCHEMES itself, so every reader, hint, the Controls
// screen and the one-owner rule all read one table (rule 34). Esc always opens the menu and can't be taken.
const clone = o => JSON.parse(JSON.stringify(o));
const DEFAULTS = clone(Object.fromEntries(['kbm', 'kb', 'kbL', 'kbR', 'pad'].map(id => [id, SCHEMES[id]])));
export const REBIND_SCHEMES = ['kbm', 'kb', 'kbL', 'kbR', 'pad'];
export const MOVE_ROWS = [['up', 'Up the street'], ['left', 'Left'], ['down', 'Down the street'], ['right', 'Right']];
/** The rows a scheme's Controls table shows (move first on keyboards; the controller walks with its stick / d-pad). */
export function rebindRows(id) {
  const D = DEFAULTS[id]; if (!D) return [];
  const acts = ACTIONS.map(a => ({ group: 'Buttons', id: a, name: ACTION_NAMES[a], keys: D.kind === 'pad' ? [] : [...(D.keys[a] || []), ...(D.mouse && D.buttons?.[a] != null ? ['Mouse' + D.buttons[a]] : [])], pad: D.kind === 'pad' ? [...(D.buttons[a] || [])] : [] }));
  if (D.kind === 'pad') return [...acts, { group: 'Buttons', id: 'pause', name: ACTION_NAMES.pause, keys: [], pad: [...D.buttons.pause] }];
  return [...MOVE_ROWS.map(([d, name]) => ({ group: 'Move', id: d, name, keys: [...D.move[d]], pad: [] })), ...acts];
}
const BIND = {};
/** The UI Kit's binding helper for one scheme (three keys an action — Defend had Space and both Shifts —, four pad buttons). */
export function bindingsFor(id, storage = null) {
  if (!BIND[id] || storage) { const B = createBindings({ game: 'wyrmroad', key: `wyrmroad.bindings.${id}`, actions: rebindRows(id), max: DEFAULTS[id].kind === 'pad' ? 4 : 3, storage }); if (storage) return B; BIND[id] = B; }
  return BIND[id];
}
let version = 0;
/** Goes up whenever a binding changes (the keyboard readers rebuild their key map). */
export const bindVersion = () => version;
/** Write a scheme's bindings (B.load() shape) into SCHEMES. */
export function applyBindings(id, b) {
  const S = SCHEMES[id], D = DEFAULTS[id]; if (!S || !b) return;
  if (D.kind === 'pad') { for (const a of [...ACTIONS, 'pause']) if (b[a]) S.buttons[a] = [...b[a].pad]; version++; return; }
  for (const [d] of MOVE_ROWS) if (b[d]) S.move[d] = b[d].keys.filter(c => !c.startsWith('Mouse'));
  if (S.mouse) S.buttons = {};
  for (const a of ACTIONS) {
    if (!b[a]) continue;
    S.keys[a] = b[a].keys.filter(c => !c.startsWith('Mouse'));
    const m = b[a].keys.find(c => c.startsWith('Mouse'));
    if (S.mouse && m) S.buttons[a] = +m.slice(5);
  }
  // joining from Local co-op is the action's own Light key (kbL F, kbR K by default)
  if (id === 'kbL' || id === 'kbR') S.join = S.keys.attack.length ? [S.keys.attack[0]] : [];   // no Light key: that half can't join until it has one
  version++;
}
/** At start: this device's saved changes for every scheme. */
export function loadAllBindings() { for (const id of REBIND_SCHEMES) { try { applyBindings(id, bindingsFor(id).load()); } catch { /* a broken store keeps the defaults */ } } }
// two people on one keyboard: a key given to one half (or to the mouse layout, which can share with the right half) is
// taken from the other — one owner per key across the players at the same keyboard
const PARTNERS = { kbL: ['kbR'], kbR: ['kbL', 'kbm'], kbm: ['kbR'], kb: [], pad: [] };
/** Give `code` to scheme `id`'s action `action`; saved, applied. → the [scheme, action] pairs it was taken from. */
export function rebindAction(id, action, code, { pad = false } = {}) {
  const B = bindingsFor(id), b = B.load();
  const taken = B.wouldTake(b, action, code, { pad }).map(a => [id, a]);
  B.rebind(b, action, code, { pad }); B.save(b); applyBindings(id, b);
  if (!pad) for (const p of PARTNERS[id] || []) {
    const P = bindingsFor(p), pb = P.load();
    for (const a of Object.keys(pb)) { const i = pb[a].keys.indexOf(code); if (i >= 0) { pb[a].keys.splice(i, 1); taken.push([p, a]); } }
    P.save(pb); applyBindings(p, pb);
  }
  return taken;
}
/** Back to the default buttons for these schemes. */
export function resetBindings(ids = REBIND_SCHEMES) { for (const id of ids) applyBindings(id, bindingsFor(id).reset()); }
/** Has this scheme been changed from its defaults? */
export function bindingsChanged(id) { try { return JSON.stringify(bindingsFor(id).load()) !== JSON.stringify(bindingsFor(id).defaults()); } catch { return false; } }

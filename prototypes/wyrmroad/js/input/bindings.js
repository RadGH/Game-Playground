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
import { keyName, padName } from '../../../../uikit/js/bindings.js';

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
export const MOUSE_LABELS = { 0: 'Left click', 2: 'Right click' };
export const MOUSE_SHORT = { 0: 'LMB', 2: 'RMB' };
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

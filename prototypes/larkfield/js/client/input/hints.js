// Larkfield — what a hint shows for an action on the device used last (PLAN §3.0; rule 18: no keyboard letters on a
// phone). Pure (node-tested with the bindings). Glyph families as Thousandvale input/bindings.js GLYPHS.
//
//   hintFor(B, actionId, device, family?) → 'E' | 'A' | '✕' | 'Tap' …     device = keys | mouse | pad | touch
//   keyName(code) → 'E' | 'Space' | 'Esc' …   ·   padFamily(gamepad.id) → xbox | playstation | generic
export const GLYPHS = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu', ls: 'LS', rs: 'RS', up: '▲', down: '▼', left: '◀', right: '▶' },
  playstation: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', ls: 'L3', rs: 'R3', up: '▲', down: '▼', left: '◀', right: '▶' },
  generic: { a: '1', b: '2', x: '3', y: '4', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Select', start: 'Start', ls: 'L3', rs: 'R3', up: '▲', down: '▼', left: '◀', right: '▶' },
};
export function padFamily(id = '') {
  const s = String(id).toLowerCase();
  if (/dualsense|dualshock|playstation|sony|054c/.test(s)) return 'playstation';
  if (/xbox|xinput|microsoft|045e|steam|28de/.test(s) || !s) return 'xbox';
  return 'generic';
}
const NAMES = { Space: 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backquote: '`', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export function keyName(code) {
  if (!code) return '';
  if (NAMES[code]) return NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return code.replace(/^(Numpad|F)/, m => m);
}
const MOUSE = { left: 'Click', right: 'Right-click', wheel_up: 'Wheel', wheel_down: 'Wheel' };
export function hintFor(B, id, device = 'keys', family = 'xbox') {
  const a = B.get(id); if (!a) return '';
  if (device === 'touch') return '';                                   // a phone shows the button itself, never a letter
  if (device === 'pad') return a.pad.length ? (GLYPHS[family] || GLYPHS.xbox)[a.pad[0]] : '';
  if (device === 'mouse' && a.mouse) return MOUSE[a.mouse];
  return a.keys.length ? keyName(a.keys[0]) : (a.mouse ? MOUSE[a.mouse] : '');
}

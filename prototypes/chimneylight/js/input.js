// Chimneylight controls. One thumb: drag anywhere to fly up and down, tap a gift button to drop that gift (a quick tap
// on the sky drops the last colour again). Keys: W S / arrows fly, 1 2 3 (or J K L) drop red, green, gold, Space drops
// the last colour, Esc or P opens the menu. Controller: left stick or d-pad flies, B red, A green, Y gold (their own
// colours on the pad), X the last colour, Start the menu. Each step of the rules takes one reading (take()).
export const KEYS = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  red: ['Digit1', 'Numpad1', 'KeyJ'], green: ['Digit2', 'Numpad2', 'KeyK'], gold: ['Digit3', 'Numpad3', 'KeyL'],
  last: ['Space'], menu: ['Escape', 'KeyP'],
};
export const PAD = { red: 1, green: 0, gold: 3, last: 2, menu: 9 };
export const HINTS = { keys: { red: '1', green: '2', gold: '3' }, pad: { red: 'B', green: 'A', gold: 'Y' }, touch: { red: '', green: '', gold: '' } };

export function createInput({ stage, scale, tuning, active, onDrop, onMenu, onDevice, onTouch }) {
  const I = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', selected: 'red', moved: 0 };
  const held = new Set(), queue = [];
  let dy = 0, ptr = null, padWas = {};
  const device = d => { if (I.device !== d) { I.device = d; onDevice?.(d); } };
  const drop = colour => { if (!active()) return; const c = colour || I.selected; I.selected = c; if (queue.length < 3) queue.push(c); onDrop?.(c); };
  I.drop = drop;

  // ---- touch and mouse: a drag flies, a quick tap drops
  stage.addEventListener('pointerdown', e => {
    onTouch?.(); device(e.pointerType === 'mouse' ? I.device === 'pad' ? 'keys' : I.device === 'touch' ? 'keys' : I.device : 'touch');
    if (!active()) return;
    ptr = { id: e.pointerId, y: e.clientY, x: e.clientX, at: performance.now(), moved: 0 };       // a fresh press always takes over (an iPhone can lose a pointerup)
    try { stage.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  });
  stage.addEventListener('pointermove', e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const d = ptr.y - e.clientY; ptr.y = e.clientY; ptr.moved += Math.abs(d) + Math.abs(e.clientX - ptr.x); ptr.x = e.clientX;
    if (active()) { dy += d / scale() * tuning.dragGain; I.moved += Math.abs(d) / scale(); }
  });
  const up = e => { if (!ptr || e.pointerId !== ptr.id) return; const tap = e.type === 'pointerup' && ptr.moved < 9 && performance.now() - ptr.at < 260; ptr = null; if (tap) drop(null); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('contextmenu', e => e.preventDefault());

  // ---- keys
  const codeIs = (name, code) => KEYS[name].includes(code);
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    if (codeIs('menu', e.code)) { if (onMenu?.('key')) e.preventDefault(); return; }
    if (!active()) return;
    onTouch?.();
    let used = true;
    if (codeIs('up', e.code) || codeIs('down', e.code)) held.add(e.code);
    else if (codeIs('red', e.code)) drop('red'); else if (codeIs('green', e.code)) drop('green'); else if (codeIs('gold', e.code)) drop('gold');
    else if (codeIs('last', e.code)) drop(null); else used = false;
    if (used) { device('keys'); e.preventDefault(); }
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  /** One reading for one step of the rules: { move, dy, drop }. */
  I.take = () => {
    let move = (KEYS.up.some(k => held.has(k)) ? 1 : 0) - (KEYS.down.some(k => held.has(k)) ? 1 : 0);
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    if (pad) {
      const ay = pad.axes[1] || 0, stick = Math.abs(ay) > 0.2 ? -ay : 0, dpad = (pad.buttons[12]?.pressed ? 1 : 0) - (pad.buttons[13]?.pressed ? 1 : 0);
      if (stick || dpad) { move = Math.max(-1, Math.min(1, stick + dpad)); device('pad'); }
      for (const [name, i] of Object.entries(PAD)) {
        const on = !!pad.buttons[i]?.pressed;
        if (on && !padWas[name]) { device('pad'); if (name === 'menu') onMenu?.('pad'); else if (active()) drop(name === 'last' ? null : name); }
        padWas[name] = on;
      }
    }
    if (move) I.moved += Math.abs(move) * tuning.climbSpeed / 60;
    const out = { move, dy, drop: queue.shift() || null }; dy = 0;
    return out;
  };
  I.reset = () => { held.clear(); queue.length = 0; dy = 0; ptr = null; I.moved = 0; };
  return I;
}

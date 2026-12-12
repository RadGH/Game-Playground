// Drive Kit — driving input from keys, a controller and touch (UI Kit), one owner per key (lessons rule 34).
//
//   const din = createDriveInput({ touchHost, onAction })
//   din.active = true while the player sits in a vehicle (keys are only read then; touch shows the driving layout)
//   din.read(dt) → { throttle −1..1 (− = brake, then reverse), steer −1..1 (+ = right), handbrake 0..1, look: [dx, dy] }
//   onAction(name): 'exit' · 'swap' · 'seat0'..'seat3' · 'camera' · 'shiftUp' · 'shiftDown' · 'tuning' · 'upright' · 'recover'
//   din.showUpright(on)   the touch "Flip back" button (shown only while the vehicle lies on its side or roof, still)
//
// Keys: W / ↑ gas · S / ↓ brake, then reverse · A D / ← → steer · Space handbrake · E get out · X next seat ·
// 1–4 a seat · C camera · R / F gear up / down (gearbox set to "by hand") · T tuning · Q flip back upright (V3) · G recover to the road / last safe spot (H6).
// Controller: right trigger gas · left trigger brake / reverse · left stick steer · A handbrake · Y get out · X next seat ·
// right shoulder camera · d-pad up / down gears · right stick looks round · Back (View) tuning · B flip back upright · d-pad left recover (H6).
// Touch: the stick steers (left / right) and drives (up = gas, down = brake / reverse); buttons Handbrake, Get out,
// Next seat, Camera, and Flip back while the vehicle lies on its side or roof.
import { createTouchControls } from '../../uikit/js/touch.js';

export const DRIVE_KEYS = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], exit: ['KeyE'], swap: ['KeyX'], camera: ['KeyC'], shiftUp: ['KeyR'], shiftDown: ['KeyF'], tuning: ['KeyT'], upright: ['KeyQ'], recover: ['KeyG'],
  seat0: ['Digit1'], seat1: ['Digit2'], seat2: ['Digit3'], seat3: ['Digit4'],
};
const ACTIONS = ['exit', 'swap', 'camera', 'shiftUp', 'shiftDown', 'tuning', 'upright', 'recover', 'seat0', 'seat1', 'seat2', 'seat3'];
const PAD_ACTIONS = { 3: 'exit', 2: 'swap', 1: 'upright', 5: 'camera', 12: 'shiftUp', 13: 'shiftDown', 8: 'tuning', 14: 'recover' };

export function createDriveInput({ touchHost = null, onAction = () => {}, hide = [], coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches } = {}) {
  const held = new Set();
  let active = false, steer = 0, touchMove = [0, 0], touchHand = false;
  const padPrev = {};
  const isTyping = e => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
  const down = e => {
    if (!active || isTyping(e)) return;
    if (!held.has(e.code)) for (const a of ACTIONS) if (DRIVE_KEYS[a].includes(e.code)) onAction(a);
    held.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };
  const up = e => held.delete(e.code);
  const blur = () => held.clear();
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
  const touch = touchHost ? createTouchControls({
    host: touchHost,
    layout: { prefix: 'uk', stick: { size: 136 }, buttons: [{ id: 'handbrake', label: 'Handbrake', big: true }, { id: 'exit', label: 'Get out' }, { id: 'swap', label: 'Next seat' }, { id: 'camera', label: 'Camera' }, { id: 'upright', label: 'Flip back', big: true }] },
    onMove: (x, y) => { touchMove = [x, -y]; },
    onDown: id => { if (id === 'handbrake') touchHand = true; else onAction(id); },
    onUp: id => { if (id === 'handbrake') touchHand = false; },
  }) : null;
  touch?.el.classList.add('dk-touch');
  for (const a of hide) touch?.el.querySelector(`[data-a="${a}"]`)?.remove();      // H8: buttons a host doesn't offer
  touch?.show(false);
  const uprightBtn = touch?.el.querySelector('[data-a="upright"]');
  if (uprightBtn) uprightBtn.hidden = true;
  const k = a => DRIVE_KEYS[a].some(c => held.has(c));
  return {
    touch,
    showUpright(on) { if (uprightBtn && uprightBtn.hidden === !!on) uprightBtn.hidden = !on; },
    get active() { return active; },
    set active(on) { active = on; if (!on) { held.clear(); steer = 0; touchMove = [0, 0]; touchHand = false; } touch?.show(on && coarse); },
    read(dt) {
      if (!active) return { throttle: 0, steer: 0, handbrake: 0, look: [0, 0] };
      let gas = (k('gas') ? 1 : 0) - (k('brake') ? 1 : 0);
      const keySteer = (k('right') ? 1 : 0) - (k('left') ? 1 : 0);
      // keys: the wheels turn at a steady rate and come back faster (a quick tap is a small correction)
      const rate = keySteer === 0 || Math.sign(keySteer) !== Math.sign(steer) ? 5 : 2.6;
      steer += Math.max(-rate * dt, Math.min(rate * dt, keySteer - steer));
      let st = steer, hand = k('handbrake') || touchHand ? 1 : 0;
      const look = [0, 0];
      if (Math.abs(touchMove[0]) > 0 || Math.abs(touchMove[1]) > 0) { st = touchMove[0]; gas = touchMove[1]; }
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      for (const p of pads) {
        const ax = a => (Math.abs(p.axes[a] || 0) > 0.12 ? p.axes[a] : 0);
        const rt = p.buttons[7]?.value || 0, lt = p.buttons[6]?.value || 0;
        if (rt > 0.05 || lt > 0.05) gas = rt - lt;
        if (ax(0)) st = ax(0);
        if (p.buttons[0]?.pressed) hand = 1;
        look[0] += ax(2) * 12; look[1] += ax(3) * 12;
        for (const [b, a] of Object.entries(PAD_ACTIONS)) {
          const on = !!p.buttons[b]?.pressed, key = p.index + ':' + b;
          if (on && !padPrev[key]) onAction(a);
          padPrev[key] = on;
        }
      }
      return { throttle: Math.max(-1, Math.min(1, gas)), steer: Math.max(-1, Math.min(1, st)), handbrake: hand, look };
    },
    dispose() { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); touch?.destroy(); },
  };
}

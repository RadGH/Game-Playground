// Dungeon Kit — the free walk's controls on the review page (S6). Browser only.
//   keys     W A S D / arrows move, Shift runs, E uses, V switches the camera, Esc leaves
//   mouse    drag on the 3D view to look (no pointer lock: it shows a browser banner — lessons rule 8)
//   touch    the UI Kit stick (left) + Use / Run / View buttons (right); drag anywhere else on the view to look
//   gamepad  left stick moves, right stick looks, A uses, X runs (or click the left stick), Y switches the camera, B leaves
//
//   const input = createWalkInput({ canvas, host, onLeave })   input.enable(on)   input.read(dt) → { mx, my, lx, ly, run, use, view }
//   input.device → 'keys' | 'touch' | 'pad' (the hint line follows it: lessons rule 18)
import { createTouchControls } from '../../uikit/js/touch.js';

const LOOK_MOUSE = 0.005, LOOK_TOUCH = 0.008, LOOK_PAD = 2.6;
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export function createWalkInput({ canvas, host, onLeave = () => {}, onDevice = () => {} }) {
  let on = false, device = 'keys';
  const held = new Set();
  let use = false, view = false, run = false, lookX = 0, lookY = 0, stickX = 0, stickY = 0, touchRun = false;
  const padWas = { a: false, y: false, b: false };
  const setDevice = d => { if (d !== device) { device = d; onDevice(d); } };

  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  addEventListener('keydown', e => {
    if (!on || typing()) return;
    if (e.code in MOVE_KEYS || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE' || e.code === 'KeyV' || e.code === 'Escape' || e.code === 'Space') e.preventDefault();
    setDevice('keys');
    if (e.code === 'KeyE' && !e.repeat) use = true;
    if (e.code === 'KeyV' && !e.repeat) view = true;
    if (e.code === 'Escape') onLeave();
    held.add(e.code);
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  // look: a drag on the view (mouse or a finger that isn't on the stick or a button)
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (!on) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    setDevice(drag.touch ? 'touch' : 'keys');
  });
  canvas.addEventListener('pointermove', e => {
    if (!on || !drag || e.pointerId !== drag.id) return;
    const k = drag.touch ? LOOK_TOUCH : LOOK_MOUSE;
    lookX += (e.clientX - drag.x) * k; lookY += (e.clientY - drag.y) * k;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (drag?.id === e.pointerId) drag = null; });

  // touch: the UI Kit stick and buttons, shown only while walking on a touch screen
  const coarse = matchMedia('(pointer: coarse)').matches;
  const touch = createTouchControls({
    host,
    layout: { stick: { size: 120 }, buttons: [{ id: 'use', label: 'Use', big: true }, { id: 'run', label: 'Run' }, { id: 'view', label: 'View' }] },
    onMove: (x, y) => { stickX = x; stickY = -y; if (x || y) setDevice('touch'); },
    onDown: id => { setDevice('touch'); if (id === 'use') use = true; else if (id === 'view') view = true; else if (id === 'run') touchRun = !touchRun; },
  });
  touch.el.id = 'walk-touch';
  touch.el.querySelector('.uk-stick')?.setAttribute('id', 'walk-stick');
  touch.show(false);

  const pad = () => [...(navigator.getGamepads?.() || [])].find(p => p && p.connected) || null;
  return {
    get device() { return device; },
    get touchRun() { return touchRun; },
    enable(v) {
      on = v; held.clear(); drag = null; stickX = stickY = 0; lookX = lookY = 0; use = view = false;
      touch.show(v && (coarse || device === 'touch'));
    },
    read(dt) {
      let mx = 0, my = 0;
      for (const c of held) if (MOVE_KEYS[c]) { mx += MOVE_KEYS[c][0]; my += MOVE_KEYS[c][1]; }
      mx += stickX; my += stickY;
      run = held.has('ShiftLeft') || held.has('ShiftRight') || touchRun;
      const p = pad();
      let lx = lookX, ly = lookY;
      if (p) {
        const dz = v => (Math.abs(v) < 0.18 ? 0 : v);
        const ax = dz(p.axes[0] || 0), ay = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
        if (ax || ay || rx || ry || p.buttons.some(b => b?.pressed)) setDevice('pad');
        mx += ax; my -= ay; lx += rx * LOOK_PAD * dt; ly += ry * LOOK_PAD * dt;
        if (p.buttons[2]?.pressed || p.buttons[10]?.pressed) run = true;
        const a = !!p.buttons[0]?.pressed, y = !!p.buttons[3]?.pressed, b = !!p.buttons[1]?.pressed;
        if (a && !padWas.a) use = true;
        if (y && !padWas.y) view = true;
        if (b && !padWas.b) onLeave();
        Object.assign(padWas, { a, y, b });
      }
      const out = { mx: Math.max(-1, Math.min(1, mx)), my: Math.max(-1, Math.min(1, my)), lx, ly, run, use, view };
      lookX = lookY = 0; use = view = false;
      return out;
    },
    showTouch(v) { touch.show(v); },
  };
}

/** The hint line under the view while walking, in the words of the device in hand. */
export function walkHint(device) {
  if (device === 'pad') return 'Left stick to walk · right stick to look · X to run · A to use · Y to switch the camera · B to stop walking';
  if (device === 'touch') return 'Stick to walk · drag the view to look · Use, Run and View on the right';
  return 'W A S D to walk · drag the view to look · Shift to run · E to use · V to switch the camera · Esc to stop walking';
}

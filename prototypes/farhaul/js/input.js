// Farhaul — keys, mouse, touch and a controller turned into one input a frame. The walker (Realm Kit's controls) reads
// `read()` → { move: [x, y], look: [dx, dy], zoom, jump, walk, boost: false, dragPan: false, lift: 0 }; one-shot actions
// (use, bag, map, belt, menu, home) go to `onAction(id)` once per press, through the one key table (js/keys.js).
//
//   const input = createInput({ dom, touchHost, keys: () => bindingsNow, onAction, busy: () => bool })
//   input.read(force)       every frame (consumes the look / zoom deltas); force = read even while busy (the full map)
//   input.device            'keys' | 'pad' | 'touch' — what was used last (the hints follow it: lessons 18)
//   input.showTouch(on)     the stick and the Use / Jump / Bag buttons (phones, while walking)
//   input.building(on, scanning?)  Use reads Place while the Builder is in hand (H12: Pulse while the scanner is)
//   input.held(id)          true while that action's key is down (hold-to-use)
//   input.active()          anything pressed or moving (the frame-rate idle rule)
//   driving() (H8)          true while you sit in a vehicle: Drive Kit owns the keys and the stick; only Bag (the vehicle
//                           screen), Map, Menu and Return home reach the game (the controller: Map, Menu, hold Back)
//   input.showRepair(on)    the touch Repair button (beside a damaged vehicle of yours); onRepair(down) while held
// busy() true (a window open, the title) → keys and pad buttons go to the menus, not the walker.
import { createTouchControls } from '../../../uikit/js/touch.js';

const DEAD = 0.18;
const HOLD_HOME_MS = 700;           // the pad's Back held this long = Return home (a tap does nothing: no accidents)

export function createInput({ dom, touchHost, keys, onAction = () => {}, busy = () => false, driving = () => false, onRepair = () => {} }) {
  const DRIVE_OK = new Set(['bag', 'map', 'menu', 'home']), DRIVE_PAD = new Set(['map', 'menu']);
  const down = new Set();
  let look = [0, 0], zoom = 0, jumpQ = false, dragging = false, pid = null, last = null;
  let touchMove = [0, 0], touchUse = false;
  let device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  const padPrev = [];
  let backHeldAt = 0;
  const isTyping = e => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
  const actionsFor = code => Object.entries(keys()).filter(([, b]) => b.keys.includes(code)).map(([id]) => id);
  const padActions = btn => Object.entries(keys()).filter(([, b]) => b.pad.includes(btn)).map(([id]) => id);
  const ONE_SHOT = new Set(['use', 'bag', 'map', 'blueprints', 'menu', 'home', 'belt1', 'belt2', 'belt3', 'belt4', 'belt5', 'beltPrev', 'beltNext', 'buildRemove', 'buildTurn', 'buildPrev', 'buildNext']);

  addEventListener('keydown', e => {
    if (isTyping(e)) return;
    device = 'keys';
    const ids = actionsFor(e.code);
    if (!down.has(e.code)) {
      for (const id of ids) {
        // the bag and the menu keys also close what they opened; everything else waits while a window is up
        if (busy() && !['bag', 'map', 'blueprints'].includes(id)) continue;
        if (driving() && !DRIVE_OK.has(id)) continue;
        if (id === 'jump') jumpQ = true;
        if (ONE_SHOT.has(id)) onAction(id);
      }
    }
    down.add(e.code);
    if (ids.length && !busy() && (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow'))) e.preventDefault();
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('blur', () => { down.clear(); touchMove = [0, 0]; });

  // drag the view to turn the camera (no pointer lock: it shows a browser banner and leaks under automation)
  dom.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.target !== dom) return;
    if (e.pointerType !== 'mouse') device = 'touch';
    pid = e.pointerId; last = [e.clientX, e.clientY]; dragging = true;
    try { dom.setPointerCapture(e.pointerId); } catch { /* gone */ }
  });
  dom.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== pid) return;
    look[0] += e.clientX - last[0]; look[1] += e.clientY - last[1]; last = [e.clientX, e.clientY];
  });
  const end = e => { if (e.pointerId === pid) { dragging = false; pid = null; } };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  dom.addEventListener('wheel', e => { zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

  const touch = createTouchControls({
    host: touchHost,
    layout: { stick: { size: 128 }, buttons: [{ id: 'repair', label: 'Repair' }, { id: 'bag', label: 'Bag' }, { id: 'jump', label: 'Jump' }, { id: 'use', label: 'Use', big: true }] },
    onMove: (x, y) => { device = 'touch'; touchMove = [x, -y]; },
    onDown: id => { device = 'touch'; if (id === 'jump') jumpQ = true; else if (id === 'use') { touchUse = true; onAction('use'); } else if (id === 'repair') onRepair(true); else onAction(id); },
    onUp: id => { if (id === 'use') touchUse = false; else if (id === 'repair') onRepair(false); },
  });
  touch.show(false);
  const repairBtn = touch.el.querySelector('[data-a="repair"]');
  if (repairBtn) repairBtn.hidden = true;
  /** While the Builder is in hand the big Use button reads Place (Take down and Turn sit in the piece menu on phones). */
  function building(on, scanning = false) { touch.setLabel('use', on ? 'Place' : scanning ? 'Pulse' : 'Use'); }
  building(false);

  const held = id => {
    const b = keys()[id]; if (!b) return false;
    if (b.keys.some(c => down.has(c))) return true;
    if (id === 'use' && touchUse) return true;
    const p = pad(); return !!p && b.pad.some(i => p.buttons[i]?.pressed);
  };
  const pad = () => (navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null) || null;

  /** Pad buttons → actions (edges), polled every frame even while a window is open (Y closes the bag it opened). */
  function pollPad() {
    const p = pad(); if (!p) return;
    const anyAxis = p.axes.some(a => Math.abs(a) > 0.35);
    p.buttons.forEach((b, i) => {
      const was = padPrev[i]; padPrev[i] = b.pressed;
      if (b.pressed) device = 'pad';
      if (i === 8) { // Back: hold for Return home
        if (b.pressed && !was) backHeldAt = performance.now();
        if (b.pressed && backHeldAt && performance.now() - backHeldAt > HOLD_HOME_MS && !busy()) { backHeldAt = 0; onAction('home'); }
        if (!b.pressed) backHeldAt = 0;
        return;
      }
      if (!b.pressed || was) return;
      for (const id of padActions(i)) {
        if (busy() && id !== 'bag' && id !== 'blueprints') continue;
        if (driving() && !DRIVE_PAD.has(id)) continue;
        if (id === 'jump') jumpQ = true;
        if (ONE_SHOT.has(id)) onAction(id);
      }
    });
    if (anyAxis) device = 'pad';
  }

  return {
    touch,
    get device() { return device; },
    building,
    showRepair(on) { if (repairBtn && repairBtn.hidden === !!on) { repairBtn.hidden = !on; if (!on) onRepair(false); } },
    showTouch(on) { touch.show(on); if (!on) { touchMove = [0, 0]; touchUse = false; } },
    held,
    active: () => down.size > 0 || dragging || touchMove[0] !== 0 || touchMove[1] !== 0,
    pollPad,
    read(force = false) {
      const free = (force || !busy()) && !driving();
      const k = id => keys()[id]?.keys.some(c => down.has(c));
      let mx = 0, my = 0, walk = false;
      if (free) {
        mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0); my = (k('fwd') ? 1 : 0) - (k('back') ? 1 : 0);
        mx += touchMove[0]; my += touchMove[1];
        walk = !!k('walk');
        const p = pad();
        if (p) {
          const ax = a => (Math.abs(p.axes[a] || 0) > DEAD ? p.axes[a] : 0);
          mx += ax(0); my -= ax(1);
          look[0] += ax(2) * 14; look[1] += ax(3) * 14;
          if (held('walk')) walk = true;
        }
      }
      const seatedLook = driving() && (force || !busy());          // driving: the drag still turns the drive camera
      const out = { move: [Math.max(-1, Math.min(1, mx)), Math.max(-1, Math.min(1, my))], lift: 0, look: free || seatedLook ? look : [0, 0], zoom: free || seatedLook ? zoom : 0, jump: jumpQ && free, walk, boost: false, dragPan: false };
      look = [0, 0]; zoom = 0; jumpQ = false;
      return out;
    },
  };
}

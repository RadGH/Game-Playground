// Phaseglass controls: touch and mouse on the field, keys, a controller. Everything ends in the same few calls on the
// play object (grab / moveTo / nudge / flip / cycle), so every device plays by the same rules.
//   Touch / mouse   drag a light (or drag anywhere: the picked light moves by as much as the finger), tap a light to flip it
//   Keys            arrows / W A S D move (Shift = fine), Space flips, Tab or Q / E picks, R starts over, H hint, Esc menu (Enter presses Next once a level is solved: it has the focus)
//   Controller      left stick moves, right stick moves finely, A flips, LB / RB or d-pad picks, X starts over, Y hint, Start menu
import { canMove } from './rules/field.js';

const TAP_MS = 350, TAP_PX = 8;

export function createInput({ canvas, view, play, tuning, active, keysActive = active, act, onDevice = () => {}, onTouch = () => {} }) {
  const I = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', drag: null };
  const held = new Set();
  const setDevice = d => { if (d !== I.device) { I.device = d; onDevice(d); } };
  const padWas = {};

  // ---- pointer (touch, mouse, pen)
  canvas.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    onTouch(e);
    I.drag = null;                                             // a finger iOS never lifted is forgotten here (lessons rule 30)
    if (!active()) return;
    const r = canvas.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    const [wx, wy] = view.toWorld(cx, cy);
    view.ripple(wx, wy, 1);
    const reach = Math.max(1.1, 44 / view.scale);
    let i = play.nearest(wx, wy, reach), direct = i >= 0;
    if (i < 0) i = play.picked;
    if (i < 0 || !play.usable(i)) return;
    if (direct) play.grab(i);
    const s = play.state.sources[i];
    I.drag = { id: e.pointerId, i, direct, cx, cy, sx: s.x, sy: s.y, moved: false, t0: performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    const d = I.drag;
    if (!d || d.id !== e.pointerId) return;
    const r = canvas.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    if (!d.moved && Math.hypot(cx - d.cx, cy - d.cy) < TAP_PX) return;
    if (!d.moved) { d.moved = true; if (!d.direct) play.grab(d.i); }
    const k = tuning.dragGain || 1;
    play.moveTo(d.i, d.sx + (cx - d.cx) / view.scale * k, d.sy + (cy - d.cy) / view.scale * k);
  });
  const end = e => {
    const d = I.drag;
    if (!d || d.id !== e.pointerId) return;
    I.drag = null;
    if (e.type === 'pointerup' && !d.moved && d.direct && performance.now() - d.t0 < TAP_MS) play.flip(d.i);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // ---- keys
  const MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
  addEventListener('keydown', e => {
    if (e.target?.closest?.('input, textarea, select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    onTouch(e);
    if (e.code === 'Escape') { if (act('menu', 'key')) e.preventDefault(); return; }
    if (!keysActive()) return;
    if (MOVE[e.code]) { held.add(e.code); setDevice('keys'); e.preventDefault(); return; }
    if (e.repeat) return;
    const map = { Space: 'flip', Tab: e.shiftKey ? 'prev' : 'next', KeyE: 'next', KeyQ: 'prev', KeyR: 'restart', KeyH: 'hint' };
    if (map[e.code]) { setDevice('keys'); if (act(map[e.code], 'key') !== false) e.preventDefault(); }
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); I.drag = null; });

  /** Once a frame: held keys and the controller move the picked light. */
  I.frame = dt => {
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    if (pad) {
      const b = n => !!pad.buttons[n]?.pressed, edge = (n, name) => { const on = b(n); if (on && !padWas[n]) { setDevice('pad'); if (keysActive() || name === 'menu') act(name, 'pad'); } padWas[n] = on; };
      edge(9, 'menu');
      if (keysActive()) { edge(0, 'flipOrAdvance'); edge(4, 'prev'); edge(5, 'next'); edge(14, 'prev'); edge(15, 'next'); edge(2, 'restart'); edge(3, 'hint'); }
      else for (const n of [0, 4, 5, 14, 15, 2, 3]) padWas[n] = b(n);            // a press that closed a menu does not also flip a light
    }
    if (!keysActive()) { held.clear(); return; }
    let dx = 0, dy = 0, fine = false;
    for (const c of held) if (MOVE[c]) { dx += MOVE[c][0]; dy += MOVE[c][1]; }
    if (dx || dy) { const n = Math.hypot(dx, dy); dx /= n; dy /= n; fine = held.has('ShiftLeft') || held.has('ShiftRight'); }
    if (pad) {
      const dead = v => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8);
      const lx = dead(pad.axes[0] || 0), ly = dead(pad.axes[1] || 0), rx = dead(pad.axes[2] || 0), ry = dead(pad.axes[3] || 0);
      if (lx || ly) { dx += lx; dy += ly; setDevice('pad'); }
      else if (rx || ry) { dx += rx * 0.22; dy += ry * 0.22; setDevice('pad'); }
    }
    const i = play.picked;
    if ((dx || dy) && i >= 0 && play.level && canMove(play.level.sources[i])) {
      const v = (tuning.keySpeed || 3) * (fine ? 0.2 : 1) * dt;
      if (!I.keyMoving) { I.keyMoving = true; play.grab(i); }
      play.nudge(i, dx * v, dy * v);
    } else I.keyMoving = false;
  };
  addEventListener('keydown', e => { if (e.code.startsWith('Shift')) held.add(e.code); });
  return I;
}

/** The one line under the field that says how this device plays (nothing for touch and mouse: dragging explains itself). */
export function controlsLine(device) {
  if (device === 'keys') return 'Arrows move · Space turns · Tab picks';
  if (device === 'pad') return 'Stick moves · A turns · LB RB pick';
  return '';
}

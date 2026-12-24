// Phaseglass controls: touch and mouse on the field, keys, a controller. Everything ends in the same few calls on the
// play object (grab / moveTo / nudge / flip / cycle), so every device plays by the same rules.
//   Touch / mouse   drag a light (or drag anywhere: the picked light moves by as much as the finger), tap the picked light to flip it (a tap on another
//                   light only picks it, so switching never changes the water) (or, a light that can be tuned, to step its pitch: play.flip does whichever the light does).
//                   A finger moving slowly moves the light by less than itself (tuning dragFine), so the last few
//                   pixels onto a bright band can be placed with care; a quick drag is one to one.
//   Keys            arrows / W A S D move (Shift = fine), Space flips, Tab or Q / E picks, R starts over, H hint, Esc menu (Enter presses Next once a level is solved: it has the focus)
//   Controller      left stick moves, right stick moves finely, A flips, LB / RB or d-pad picks, X starts over, Y hint, Start menu
import { canMove } from './rules/field.js';

const TAP_MS = 350, TAP_PX = { touch: 12, mouse: 6 };          // a thumb wobbles more than a mouse: a tap may slip 12 px and still be a tap
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of a finger's move the light makes, for a finger moving at `speed` px a second (pure: tests read it). */
export function dragScale(speed, tuning = {}) {
  const fine = tuning.dragFine ?? 0.5, below = tuning.dragFineBelow ?? 120;
  return (tuning.dragGain || 1) * (fine + (1 - fine) * sstep(below * 0.4, below * 1.5, speed));
}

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
    // a tap on a light that isn't the picked one only picks it: switching lights must never change the water (owner 12-24).
    // A light that can't move has nothing to pick it for, so a tap on it acts at once.
    const act = !direct || i === play.picked || !canMove(play.level.sources[i]);
    if (direct) play.grab(i);
    const s = play.state.sources[i];
    I.drag = { id: e.pointerId, i, direct, cx, cy, lx: cx, ly: cy, lt: performance.now(), v: 0, touch: e.pointerType !== 'mouse', moved: false, act, t0: performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    const d = I.drag;
    if (!d || d.id !== e.pointerId) return;
    const r = canvas.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    const now = performance.now();
    if (!d.moved) {
      if (Math.hypot(cx - d.cx, cy - d.cy) < (d.touch ? TAP_PX.touch : TAP_PX.mouse)) return;
      d.moved = true; d.lx = cx; d.ly = cy; d.lt = now; d.v = 400;       // the slack before a drag starts is not paid back as a jump
      if (!d.direct) play.grab(d.i);
      return;
    }
    // step by step (not "where the finger is"): a light held at the edge comes straight back when the finger turns round
    const dx = cx - d.lx, dy = cy - d.ly, ms = Math.max(4, now - d.lt);
    d.v += (Math.hypot(dx, dy) / ms * 1000 - d.v) * 0.45;
    const k = d.touch ? dragScale(d.v, tuning) : (tuning.dragGain || 1);
    d.lx = cx; d.ly = cy; d.lt = now;
    play.nudge(d.i, dx / view.scale * k, dy / view.scale * k);
  });
  const end = e => {
    const d = I.drag;
    if (!d || d.id !== e.pointerId) return;
    I.drag = null;
    if (e.type === 'pointerup' && !d.moved && d.direct && d.act && performance.now() - d.t0 < TAP_MS) play.flip(d.i);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // the mouse pointer hides while keys or a controller are in use (css: html[data-device]) and comes back when the mouse really moves (lessons rule 71)
  addEventListener('mousemove', e => { if ((I.device === 'keys' || I.device === 'pad') && Math.hypot(e.movementX || 0, e.movementY || 0) > 3) setDevice('mouse'); });
  // A finger that leaves the water still moving must not start a browser "fling": with nothing to scroll it never ends,
  // and the browser swallows the next tap to stop it (seen in R1: a quick upward drag, then a tap on a button that did
  // nothing). The water has nothing a browser gesture is for, so its touches are ours alone; pointer events still come.
  canvas.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });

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
      else {
        for (const [n, name] of [[4, 'page-prev'], [5, 'page-next']]) { const on = b(n); if (on && !padWas[n]) { setDevice('pad'); act(name, 'pad'); } padWas[n] = on; }      // LB / RB turn the map's pages
        for (const n of [0, 14, 15, 2, 3]) padWas[n] = b(n);                      // a press that closed a menu does not also flip a light
      }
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
export function controlsLine(device, verb = 'turns', tools = false) {
  if (verb === true) verb = 'tunes'; else if (!verb) verb = 'turns';
  if (device === 'keys') return `Arrows move · Space ${verb} · Tab picks${tools ? ' · H tools' : ''}`;
  if (device === 'pad') return `Stick moves · A ${verb} · LB RB pick${tools ? ' · Y tools' : ''}`;
  return '';
}

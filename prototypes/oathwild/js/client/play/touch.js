// Phone controls (PLAN §0: phones can join with a simpler set — twin stick, aim assist, tap to place zones): a move
// stick on the left, dragging anywhere on the right turns the camera, a big round Attack with Dodge beside it (no Block
// or Run since 2026-11-25: a shield blocks by itself and walking is faster; no Use button since 2026-11-26 — owner: "Why
// is there a use button because every interaction I've seen has its own popup on screen": the on-screen prompt
// (hud.js .hud-prompt) is the button — tap to use, hold to bring a fallen friend back — and tapping a thing uses it),
// a round flask (the healing draught, D9) above Attack, and the action bar's own buttons cast (a ground spell then waits for a tap on the ground to place it; touch and drag moves its marker, lifting places it).
// Stuck fingers are cleared on a fresh pointerdown BEFORE the control takes the new finger (lessons rule 30).
import { esc } from '../ui/kit.js';
import { glyph } from '../ui/icons.js';

export function createTouch(app, input, play) {
  const root = document.createElement('div');
  root.className = 'hud-touch';
  root.innerHTML = `
    <div class="hud-stick" data-stick><i></i></div>
    <div class="hud-look" data-look></div>
    <div class="hud-tbtns">
      <button type="button" class="hud-tb" data-tb="dodge">${glyph('dodge', 22)}<span>Dodge</span></button>
      <button type="button" class="hud-tb big" data-tb="attack">${glyph('sword', 34)}<span>Attack</span></button>
      <button type="button" class="hud-tb hud-potion" data-tb="potion" data-potion aria-label="Drink a healing draught">${glyph('flask', 24)}<i class="hud-cd"></i><b class="hud-cd-t"></b><small class="hud-potion-n"></small><span class="hud-key"></span></button>
    </div>
    <div class="hud-place" hidden><span></span><button type="button" class="ow-btn ow-small" data-tb="cancel">Cancel</button></div>`;
  document.getElementById('hud').append(root);
  // the stick and buttons sit just above the action bar, however many rows it wraps to on this screen
  const bottom = document.querySelector('#hud .hud-bottom');
  // (set on #hud so the interact prompt, which lives outside the touch layer, can sit above the buttons too)
  const lift = () => { const h = bottom ? Math.ceil(bottom.getBoundingClientRect().height) : 80; document.getElementById('hud').style.setProperty('--tb-lift', `${h + 22}px`); };
  const ro = new ResizeObserver(lift); if (bottom) ro.observe(bottom); lift();
  const stick = root.querySelector('[data-stick]'), knob = stick.querySelector('i');
  const fingers = new Map();
  const T = input.touch;
  let stickId = null, sx = 0, sy = 0;
  // capture throws when the pointer is already gone (a finger lifted between events): the stick still works without it
  const capture = (el, e) => { try { el.setPointerCapture?.(e.pointerId); } catch { /* no capture */ } };
  const R = 56;
  function clearStale(e) {
    // iOS can skip pointerup: a primary pointerdown means every other finger is gone
    if (e.isPrimary) { for (const id of [...fingers.keys()]) if (id !== e.pointerId) fingers.delete(id); if (stickId !== null && stickId !== e.pointerId) endStick(); T.held.clear(); }
  }
  function endStick() { stickId = null; T.move.x = T.move.y = 0; knob.style.transform = ''; }
  stick.addEventListener('pointerdown', e => {
    clearStale(e);
    e.preventDefault(); capture(stick, e);
    const r = stick.getBoundingClientRect(); stickId = e.pointerId; sx = r.left + r.width / 2; sy = r.top + r.height / 2;
    move(e);
  });
  function move(e) {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    T.move.x = dx / R; T.move.y = -dy / R;
  }
  stick.addEventListener('pointermove', move);
  for (const ev of ['pointerup', 'pointercancel']) stick.addEventListener(ev, e => { if (e.pointerId === stickId) endStick(); });
  const look = root.querySelector('[data-look]');
  look.addEventListener('pointerdown', e => {
    clearStale(e);
    capture(look, e);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, place: !!play.placing?.() });
    if (play.placing?.()) play.placeAim(e.clientX, e.clientY);     // a spell waiting to be placed: the marker goes under the finger
  });
  look.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (f.place) { play.placeAim(e.clientX, e.clientY); return; }   // drag the marker; lift to place (report #153)
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    T.look.dx += dx * 1.4; T.look.dy += dy * 1.4;
    f.moved += Math.abs(dx) + Math.abs(dy); f.x = e.clientX; f.y = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) look.addEventListener(ev, e => {
    const f = fingers.get(e.pointerId); fingers.delete(e.pointerId);
    if (f?.place && ev === 'pointerup' && play.placing?.()) { play.tapAt(e.clientX, e.clientY); return; }   // lift: the spell lands under the finger
    if (f && ev === 'pointerup' && f.moved < 12 && performance.now() - f.t < 350) play.tapAt(e.clientX, e.clientY);   // a tap: place a zone / pick a target
  });
  for (const b of root.querySelectorAll('[data-tb]')) {
    const id = b.dataset.tb;
    b.addEventListener('pointerdown', e => {
      clearStale(e); e.preventDefault();
      if (id === 'cancel') { play.cancelPlace(); return; }
      T.held.add(id); T.presses.add(id === 'attack' ? 'attackTap' : id);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => T.held.delete(id));
  }
  return {
    root,
    placing(text) { const p = root.querySelector('.hud-place'); p.hidden = !text; if (text) p.querySelector('span').textContent = text; },
    show(on) { root.hidden = !on; },
    destroy() { ro.disconnect(); root.remove(); },
    esc,
  };
}

// Phone controls (PLAN §0: phones can join with a simpler set — twin stick, aim assist, tap to place zones): a move
// stick on the left, dragging anywhere on the right turns the camera, a big round Attack with Dodge beside it (no Block
// or Run since 2026-11-25: a shield blocks by itself and walking is faster; no Use button since 2026-11-26 — owner: "Why
// is there a use button because every interaction I've seen has its own popup on screen": the on-screen prompt
// (hud.js .hud-prompt) is the button — tap to use, hold to bring a fallen friend back — and tapping a thing uses it),
// a round flask (the healing draught, D9) above Attack, and the action bar's own buttons cast (a ground spell then waits for a tap on the ground to place it; touch and drag moves its marker, lifting places it).
// Stuck fingers are cleared on a fresh pointerdown BEFORE the control takes the new finger (lessons rule 30). The stick,
// the buttons and that clearing are the playground UI Kit's (uikit/js/touch.js); the look area and spell placing are ours.
import { esc } from '../ui/kit.js';
import { glyph } from '../ui/icons.js';
import { createStick, bindButtons, freshTouchReset } from '../../../../../uikit/js/touch.js';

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
  const fingers = new Map();
  const T = input.touch;
  // capture throws when the pointer is already gone (a finger lifted between events): the look area still works without it
  const capture = (el, e) => { try { el.setPointerCapture?.(e.pointerId); } catch { /* no capture */ } };
  // iOS can skip pointerup: a fresh touch means every other finger is gone (runs before the stick / a button takes it)
  const stick = createStick(root.querySelector('[data-stick]'), { radius: 56, onMove: (x, y) => { T.move.x = x; T.move.y = -y; } });
  const buttons = bindButtons(root.querySelector('.hud-tbtns'), {
    attr: 'data-tb', slideOff: true,
    onDown: id => { T.held.add(id); T.presses.add(id === 'attack' ? 'attackTap' : id); },
    onUp: id => { T.held.delete(id); },
  });
  const offFresh = freshTouchReset(root, () => { fingers.clear(); stick.reset(); buttons.reset(); T.held.clear(); });
  const look = root.querySelector('[data-look]');
  look.addEventListener('pointerdown', e => {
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
  root.querySelector('[data-tb="cancel"]').addEventListener('pointerdown', e => { e.preventDefault(); play.cancelPlace(); });
  return {
    root,
    placing(text) { const p = root.querySelector('.hud-place'); p.hidden = !text; if (text) p.querySelector('span').textContent = text; },
    show(on) { root.hidden = !on; },
    destroy() { ro.disconnect(); offFresh(); stick.reset(); root.remove(); },
    esc,
  };
}

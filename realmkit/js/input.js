// Realm Kit — keys, mouse, touch and a controller turned into one input each frame (js/controls.js reads it).
//
//   const inp = createInput({ dom, touchHost, onKey })
//   inp.read(mode) → { move: [x, y], lift, look: [dx, dy], zoom, jump, walk, boost, dragPan }   (consumes the deltas)
//   inp.setMode(mode)           shows the right touch buttons (fly: Up / Down; walk: Jump)
// One owner per key (lessons rule 34): the table below.
import { createTouchControls } from '../../uikit/js/touch.js';

export const KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  up: ['KeyE', 'Space'], down: ['KeyQ', 'KeyC'], boost: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  fly: ['Digit1'], top: ['Digit2'], walk: ['Digit3'], map: ['KeyM'], drop: ['KeyF'],
};

export function createInput({ dom, touchHost, onKey = () => {} }) {
  const held = new Set();
  let look = [0, 0], zoom = 0, jumpQ = false, dragging = false, dragPan = false;
  let touchMove = [0, 0], touchLift = 0, touchJump = false;
  let mode = 'fly';
  const isTyping = e => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
  addEventListener('keydown', e => {
    if (isTyping(e)) return;
    if (!held.has(e.code)) { if (KEYS.jump.includes(e.code)) jumpQ = true; onKey(e.code); }
    held.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  // drag to look (fly / walk) or to pan (top)
  let last = null, pid = null;
  dom.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.target !== dom) return; pid = e.pointerId; last = [e.clientX, e.clientY]; dragging = true; try { dom.setPointerCapture(e.pointerId); } catch { /* gone */ } });
  dom.addEventListener('pointermove', e => { if (!dragging || e.pointerId !== pid) return; look[0] += e.clientX - last[0]; look[1] += e.clientY - last[1]; last = [e.clientX, e.clientY]; });
  const end = e => { if (e.pointerId === pid) { dragging = false; pid = null; } };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  dom.addEventListener('wheel', e => { zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  // touch: a stick and named buttons (UI Kit)
  const touch = createTouchControls({
    host: touchHost,
    layout: { stick: { size: 128 }, buttons: [{ id: 'up', label: 'Up' }, { id: 'down', label: 'Down' }, { id: 'jump', label: 'Jump', big: true }] },
    onMove: (x, y) => { touchMove = [x, -y]; },
    onDown: id => { if (id === 'jump') { touchJump = true; jumpQ = true; } if (id === 'up') touchLift = 1; if (id === 'down') touchLift = -1; },
    onUp: id => { if (id === 'up' || id === 'down') touchLift = 0; if (id === 'jump') touchJump = false; },
  });
  const coarse = matchMedia('(pointer: coarse)').matches;
  touch.show(coarse);
  const showButtons = () => { for (const b of touch.el.querySelectorAll('[data-a]')) b.style.display = (mode === 'walk' ? b.dataset.a === 'jump' : mode === 'fly' ? b.dataset.a !== 'jump' : false) ? '' : 'none'; };
  showButtons();
  const k = name => KEYS[name].some(c => held.has(c));
  return {
    touch,
    /** R6: is the player doing anything right now (a key or button held, a drag, the touch stick)? (the idle frame rate) */
    active: () => held.size > 0 || dragging || touchMove[0] !== 0 || touchMove[1] !== 0 || touchLift !== 0,
    setMode(m) { mode = m; showButtons(); },
    read(m) {
      let mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), my = (k('forward') ? 1 : 0) - (k('back') ? 1 : 0);
      let lift = m === 'walk' ? 0 : (k('up') ? 1 : 0) - (k('down') ? 1 : 0);
      mx += touchMove[0]; my += touchMove[1]; lift += touchLift;
      // a controller: left stick moves, right stick looks, A jumps / rises, B lowers, triggers boost / zoom
      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      let boost = k('boost') && m !== 'walk', walk = m === 'walk' && k('boost');
      for (const p of pads) {
        const ax = a => (Math.abs(p.axes[a] || 0) > 0.15 ? p.axes[a] : 0);
        mx += ax(0); my -= ax(1);
        look[0] += ax(2) * 14; look[1] += ax(3) * 14;
        if (p.buttons[0]?.pressed) { if (m === 'walk') { if (!this._padJump) jumpQ = true; } else lift += 1; }
        this._padJump = p.buttons[0]?.pressed;
        if (p.buttons[1]?.pressed && m !== 'walk') lift -= 1;
        if (p.buttons[7]?.value > 0.3) boost = true;
        if (p.buttons[6]?.value > 0.3 && m === 'walk') walk = true;
      }
      const out = { move: [Math.max(-1, Math.min(1, mx)), Math.max(-1, Math.min(1, my))], lift: Math.max(-1, Math.min(1, lift)), look, zoom, jump: jumpQ || touchJump && m === 'walk' && false, walk, boost, dragPan: m === 'top' };
      look = [0, 0]; zoom = 0; jumpQ = false;
      return out;
    },
  };
}

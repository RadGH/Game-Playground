// Tower City input — one table per device (lessons rule 34: every key has one owner).
//   Touch / mouse: a tap on the picture drops the piece (with the stress overlay on, a tap looks at a part instead);
//     drag up or down (or the mouse wheel) looks down the tower; the HUD buttons do the rest.
//   Keys: Space / Enter drop, Q or E turn, X the stress overlay, T back to the top, Up / Down / Page keys look,
//     F finish the run, Esc the menu.
//   Controller: A drop, X turn, Y the stress overlay, the right stick looks, R3 or RB back to the top, Start the menu.
//     In menus the UI Kit's navigation takes the pad (d-pad / stick moves, A presses, B backs).
export const KEYS = { Space: 'drop', Enter: 'drop', NumpadEnter: 'drop', KeyQ: 'turn', KeyE: 'turn', KeyX: 'stress', KeyT: 'top', Home: 'top', KeyF: 'finish', Escape: 'menu' };
export const LOOK_KEYS = { ArrowUp: 1, ArrowDown: -1, PageUp: 4, PageDown: -4 };
export const PAD = { 0: 'drop', 2: 'turn', 3: 'stress', 5: 'top', 11: 'top', 9: 'menu' };
export const HINTS = {
  keys: { drop: 'Space', turn: 'Q', stress: 'X', top: 'T', finish: 'F' },
  pad: { drop: 'A', turn: 'X', stress: 'Y', top: 'RB', finish: '' },
  touch: { drop: '', turn: '', stress: '', top: '', finish: '' },
};

export function createInput({ canvas, active, act, onTap, onLook, onDevice }) {
  const I = { device: 'mouse', padWas: [] };
  const setDevice = d => { if (d !== I.device) { I.device = d; onDevice?.(d); } };
  let down = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.isPrimary) down = null;               // (a fresh first finger: iOS can lose pointerup — lessons rule 30)
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    if (!active() || down) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* old browser */ }
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, ly: e.clientY, t: performance.now(), moved: 0 };
  });
  canvas.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id) return;
    const dy = e.clientY - down.ly; down.ly = e.clientY; down.moved += Math.abs(dy) + Math.abs(e.clientX - down.x) * 0.2;
    if (down.moved > 10) onLook(dy, 'drag');
  });
  const up = e => {
    if (!down || e.pointerId !== down.id) return;
    const tap = e.type === 'pointerup' && down.moved <= 10 && performance.now() - down.t < 500;
    const at = down; down = null;
    if (tap && active()) onTap(at.x, at.y);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (!active()) return; e.preventDefault(); setDevice('mouse'); onLook(-Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)), 'wheel'); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (LOOK_KEYS[e.code] && active()) { setDevice('keys'); onLook(LOOK_KEYS[e.code] * 60, 'key'); e.preventDefault(); return; }
    const a = KEYS[e.code]; if (!a || e.repeat) return;
    if (a !== 'menu' && !active()) return;
    setDevice('keys'); e.preventDefault(); act(a, { from: 'key' });
  });
  /** Called each frame: the controller. */
  I.frame = (dt, menuOpen) => {
    const pads = navigator.getGamepads?.() || [];
    for (const p of pads) {
      if (!p) continue;
      const was = I.padWas[p.index] || [];
      p.buttons.forEach((b, i) => {
        const on = b.pressed || b.value > 0.5;
        if (on && !was[i]) { setDevice('pad'); const a = PAD[i]; if (a === 'menu') act('menu', { from: 'pad' }); else if (a && !menuOpen && active()) act(a, { from: 'pad' }); }
        was[i] = on;
      });
      I.padWas[p.index] = was;
      const ry = p.axes[3] || 0;
      if (!menuOpen && active() && Math.abs(ry) > 0.25) { setDevice('pad'); onLook(-ry * dt * 900, 'pad'); }
    }
  };
  return I;
}

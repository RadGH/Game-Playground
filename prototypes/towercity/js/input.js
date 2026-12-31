// Tower City input — one table per device (lessons rule 34: every key has one owner).
//   Touch / mouse: a tap on the picture drops the piece (with the stress overlay on, a tap looks at a part instead);
//     drag sideways and the crane's trolley follows your finger; drag up or down (or the mouse wheel) looks down the
//     tower; pinch (or Ctrl + wheel) zooms; the HUD buttons do the rest (the arrows drive the trolley while held).
//   Keys: A / D or Left / Right drive the trolley, Space / Enter drop, Q or E turn, X the stress overlay, T back to the
//     top, Up / Down / Page keys look, + / - zoom, F finish the run, Esc the menu.
//   Controller: the left stick or the d-pad drives the trolley, A drop, X turn, Y the stress overlay, the right stick
//     looks, R3 or RB back to the top, Start the menu.
//     In menus the UI Kit's navigation takes the pad (d-pad / stick moves, A presses, B backs).
export const KEYS = { Space: 'drop', Enter: 'drop', NumpadEnter: 'drop', KeyQ: 'turn', KeyE: 'turn', KeyX: 'stress', KeyT: 'top', Home: 'top', KeyF: 'finish', Escape: 'menu' };
export const LOOK_KEYS = { ArrowUp: 1, ArrowDown: -1, PageUp: 4, PageDown: -4 };
export const STEER_KEYS = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
export const ZOOM_KEYS = { Equal: -1, NumpadAdd: -1, Minus: 1, NumpadSubtract: 1 };
export const PAD = { 0: 'drop', 2: 'turn', 3: 'stress', 5: 'top', 11: 'top', 9: 'menu' };
export const HINTS = {
  keys: { drop: 'Space', turn: 'Q', stress: 'X', top: 'T', finish: 'F', left: 'A', right: 'D' },
  pad: { drop: 'A', turn: 'X', stress: 'Y', top: 'RB', finish: '', left: '', right: '' },
  touch: { drop: '', turn: '', stress: '', top: '', finish: '', left: '', right: '' },
};

/** onSteer(source, dir): dir -1 / 0 / 1 from the keys or the pad; onAim(x | null): a screen x the trolley should follow
 *  (a sideways drag); onZoom(factor): pinch, Ctrl + wheel, + / -. */
export function createInput({ canvas, active, act, onTap, onLook, onDevice, onSteer, onAim, onZoom }) {
  const I = { device: 'mouse', padWas: [], held: new Set(), padDir: 0 };
  const touches = new Map(); let pinch = 0;
  const setDevice = d => { if (d !== I.device) { I.device = d; onDevice?.(d); } };
  let down = null;
  // forget every finger: a lost pointerup would leave one behind, and the next drag would count as a pinch
  const drop = () => { touches.clear(); pinch = 0; if (down?.mode === 'steer') onAim(null); down = null; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.isPrimary) drop();                     // (a fresh first finger: iOS can lose pointerup — lessons rule 30)
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    if (!active() || down) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* old browser */ }
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, ly: e.clientY, t: performance.now(), moved: 0, mode: null };
  });
  // a second finger: pinch to zoom (the first finger's drag stops)
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (down?.mode === 'steer') onAim(null); if (down) down.mode = 'pinch'; } });
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2 && pinch > 0) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 10) { onZoom(pinch / d); pinch = d; } return; } }
    if (!down || e.pointerId !== down.id) return;
    const dy = e.clientY - down.ly, dx = e.clientX - down.x; down.ly = e.clientY; down.moved += Math.abs(dy) + Math.abs(dx) * 0.2;
    // the first clear move decides: sideways drives the trolley, up or down looks
    if (!down.mode && Math.hypot(dx, e.clientY - down.y) > 10) down.mode = Math.abs(dx) > Math.abs(e.clientY - down.y) * 1.2 && active() ? 'steer' : 'look';
    if (down.mode === 'steer') { down.moved = 99; onAim(e.clientX); }
    else if (down.mode === 'look') onLook(dy, 'drag');
  });
  const up = e => {
    touches.delete(e.pointerId); if (touches.size < 2) pinch = 0;
    if (!down || e.pointerId !== down.id) return;
    const tap = e.type === 'pointerup' && !down.mode && down.moved <= 10 && performance.now() - down.t < 500;
    const at = down; down = null;
    if (at.mode === 'steer') onAim(null);
    if (tap && active()) onTap(at.x, at.y);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  addEventListener('blur', drop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
  canvas.addEventListener('wheel', e => {
    if (!active()) return; e.preventDefault(); setDevice('mouse');
    if (e.ctrlKey) { onZoom(Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY * 0.01)))); return; }      // (a trackpad pinch is Ctrl + wheel)
    onLook(-Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)), 'wheel');
  }, { passive: false });
  const keyDir = () => { let d = 0; for (const k of I.held) d += STEER_KEYS[k]; return Math.sign(d); };
  addEventListener('keyup', e => { if (I.held.delete(e.code)) onSteer('keys', keyDir()); });
  addEventListener('blur', () => { if (I.held.size) { I.held.clear(); onSteer('keys', 0); } });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (LOOK_KEYS[e.code] && active()) { setDevice('keys'); onLook(LOOK_KEYS[e.code] * 60, 'key'); e.preventDefault(); return; }
    if (STEER_KEYS[e.code] && active()) { setDevice('keys'); e.preventDefault(); if (!I.held.has(e.code)) { I.held.add(e.code); onSteer('keys', keyDir()); } return; }
    if (ZOOM_KEYS[e.code] && active()) { setDevice('keys'); e.preventDefault(); onZoom(ZOOM_KEYS[e.code] > 0 ? 1.15 : 1 / 1.15); return; }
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
      // the trolley: left stick or d-pad left / right
      const lx = p.axes[0] || 0, dl = p.buttons[14]?.pressed, dr = p.buttons[15]?.pressed;
      const dir = menuOpen || !active() ? 0 : dl ? -1 : dr ? 1 : lx < -0.4 ? -1 : lx > 0.4 ? 1 : 0;
      if (dir !== I.padDir) { I.padDir = dir; if (dir) setDevice('pad'); onSteer('pad', dir); }
    }
  };
  return I;
}

// Camera and pointer input for the map, every device (game-standards §1):
//   touch  — one finger: the active tool (or pan when looking); two fingers: pan + pinch zoom + twist turn
//   mouse  — left: tool (or pan); right drag: pan; middle drag: turn + tilt; wheel: zoom toward the pointer
//   keys   — W A S D / arrows pan (W = screen north), Q / E turn, R / F tilt, + / − zoom
//   pad    — left stick pans, right stick turns / zooms, A uses the tool at the screen centre, B backs out
// The tool gets { down, move, up, cancel, hover, tap } with ground points; a short still press is a tap.
// `paused` (option, and a getter / setter on the result): while true the map takes no input at all — the drive mini game
// (js/drive/) owns the camera then. Pausing drops any finger, drag or held key in progress.
export function createControls({ canvas, view, tool, onTap, keysEnabled = () => true, paused: startPaused = false }) {
  const { rig } = view;
  let paused = !!startPaused;
  const ptrs = new Map();
  let mode = null;         // 'tool' | 'pan' | 'gesture' | 'turn'
  let grab = null, start = null, gesture = null, toolLive = false;

  const pt = (e) => ({ ...view.pick(e.clientX, e.clientY) || {}, sx: e.clientX, sy: e.clientY, touch: e.pointerType === 'touch' });
  const panTo = (sx, sy) => {
    const p = view.pick(sx, sy, grab.y);
    if (!p) return;
    rig.tx += grab.x - p.x; rig.tz += grab.z - p.z; view.place();
  };

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    // a first finger down means no other finger is down: anything still listed is a finger whose lift never arrived
    // (iPhones skip pointerup now and then — lessons 30). Left in, it turned every later one-finger drag into a
    // two-finger pan / zoom and no tool worked until the page was reloaded.
    if (e.pointerType === 'touch' && e.isPrimary && ptrs.size) { if (toolLive) { tool.cancel(); toolLive = false; } ptrs.clear(); mode = null; grab = null; gesture = null; }
    canvas.setPointerCapture?.(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (ptrs.size === 2) {
      // a second finger: leave the tool, start a gesture
      if (toolLive) { tool.cancel(); toolLive = false; }
      const [a, b] = [...ptrs.values()];
      gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, dist: rig.dist, yaw: rig.yaw };
      const g = view.pick(gesture.mx, gesture.my); grab = g ? { x: g.x, z: g.z, y: g.y } : null;
      mode = 'gesture'; return;
    }
    if (ptrs.size > 2) return;
    start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    if (e.pointerType === 'mouse' && e.button === 2) { const g = view.pick(e.clientX, e.clientY); if (g) { grab = { x: g.x, z: g.z, y: g.y }; mode = 'pan'; } return; }
    if (e.pointerType === 'mouse' && e.button === 1) { mode = 'turn'; e.preventDefault(); return; }
    if (tool.active()) { mode = 'tool'; toolLive = true; tool.down(pt(e)); }
    else { const g = view.pick(e.clientX, e.clientY); if (g) { grab = { x: g.x, z: g.z, y: g.y }; mode = 'pan'; } }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (paused) return;
    const P = ptrs.get(e.pointerId);
    if (!P) { if (e.pointerType === 'mouse' && tool.active()) tool.hover(pt(e)); return; }
    const dx = e.clientX - P.x, dy = e.clientY - P.y;
    P.x = e.clientX; P.y = e.clientY;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) start.moved = true;
    if (mode === 'gesture' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      rig.dist = gesture.dist * gesture.d / Math.max(20, d);
      rig.yaw = gesture.yaw - (ang - gesture.ang);
      view.place();
      if (grab) panTo(mx, my);
      return;
    }
    if (mode === 'pan' && grab) { panTo(e.clientX, e.clientY); return; }
    if (mode === 'turn') { rig.yaw -= dx * 0.008; rig.pitch = Math.max(30, Math.min(85, rig.pitch + dy * 0.25)); view.place(); return; }
    if (mode === 'tool') tool.move(pt(e));
  });
  const end = (e) => {
    const P = ptrs.get(e.pointerId);
    if (!P) return;
    ptrs.delete(e.pointerId);
    if (mode === 'gesture') { if (ptrs.size === 0) { mode = null; grab = null; } else { const g = [...ptrs.values()][0]; const p = view.pick(g.x, g.y); grab = p ? { x: p.x, z: p.z, y: p.y } : null; mode = 'pan'; } start = null; return; }
    const isTap = start && !start.moved && performance.now() - start.t < 450 && e.type === 'pointerup';
    if (mode === 'tool') { toolLive = false; if (e.type === 'pointerup') tool.up(pt(e), isTap); else tool.cancel(); }
    else if (isTap && onTap) onTap(pt(e));
    mode = null; grab = null; start = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (paused) return;
    const before = view.pick(e.clientX, e.clientY);
    rig.dist *= Math.exp(Math.sign(e.deltaY) * Math.min(0.35, Math.abs(e.deltaY) * 0.0016));
    view.place();
    if (before) { const after = view.pick(e.clientX, e.clientY, before.y); if (after) { rig.tx += before.x - after.x; rig.tz += before.z - after.z; view.place(); } }
  }, { passive: false });

  // ---- keys (held) and the controller, applied every frame
  const held = new Set();
  addEventListener('keydown', (e) => { if (paused || !keysEnabled() || e.target.closest?.('input, textarea, select')) return; held.add(e.code); });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  let padA = false, padB = false;
  function update(dt) {
    if (paused) return;
    let px = 0, pz = 0, turn = 0, tilt = 0, zoom = 0;
    if (held.has('KeyW') || held.has('ArrowUp')) pz += 1;
    if (held.has('KeyS') || held.has('ArrowDown')) pz -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) px += 1;
    if (held.has('KeyA') || held.has('ArrowLeft')) px -= 1;
    if (held.has('KeyQ')) turn -= 1; if (held.has('KeyE')) turn += 1;
    if (held.has('KeyR')) tilt += 1; if (held.has('KeyF')) tilt -= 1;
    if (held.has('Equal') || held.has('NumpadAdd')) zoom -= 1; if (held.has('Minus') || held.has('NumpadSubtract')) zoom += 1;
    const pad = navigator.getGamepads?.()[0] || [...(navigator.getGamepads?.() || [])].find(Boolean);
    let padActive = false;
    if (pad && pad.connected) {
      const ax = (v) => Math.abs(v) > 0.18 ? v : 0;
      px += ax(pad.axes[0]); pz -= ax(pad.axes[1]); turn += ax(pad.axes[2]) * 0.8; zoom += ax(pad.axes[3]);
      padActive = !!(ax(pad.axes[0]) || ax(pad.axes[1]) || ax(pad.axes[2]) || ax(pad.axes[3]));
      const a = pad.buttons[0]?.pressed, b = pad.buttons[1]?.pressed;
      if (a && !padA && keysEnabled()) { const r = canvas.getBoundingClientRect(); const c = view.pick(r.left + r.width / 2, r.top + r.height / 2); if (c) { if (tool.active()) { tool.down({ ...c, pad: true }); tool.up({ ...c, pad: true }, true); } else onTap?.({ ...c, pad: true }); } }
      if (b && !padB && keysEnabled()) tool.back?.();
      padA = a; padB = b;
      if (padActive && tool.active()) { const r = canvas.getBoundingClientRect(); const c = view.pick(r.left + r.width / 2, r.top + r.height / 2); if (c) tool.hover({ ...c, pad: true }); }
    }
    if (px || pz || turn || tilt || zoom) {
      const n = view.north(), e = view.east(), sp = rig.dist * 0.9 * dt * (window.__railTune?.camPanSpeed || 1);
      rig.tx += (n[0] * pz + e[0] * px) * sp; rig.tz += (n[1] * pz + e[1] * px) * sp;
      rig.yaw += turn * dt * 1.6; rig.pitch += tilt * dt * 40; rig.dist *= Math.exp(zoom * dt * 1.4);
      view.place();
    }
  }
  function setPaused(v) {
    v = !!v;
    if (v === paused) return;
    paused = v;
    if (v) { if (toolLive) { tool.cancel(); toolLive = false; } ptrs.clear(); mode = null; grab = null; start = null; gesture = null; held.clear(); }
  }
  return {
    update, held, busy: () => ptrs.size > 0,
    get paused() { return paused; }, set paused(v) { setPaused(v); }, setPaused,
  };
}

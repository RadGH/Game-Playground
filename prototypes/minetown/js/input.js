// Mine Town input: one table per device (lessons rule 34: every key has one owner).
//   Touch: the stick walks, climbs and digs; Drop / Use / Build buttons; tap a tile beside the miner to dig it, any
//     other tile to see what it is; drag the picture to look round, two fingers to zoom. In Build: tap or drag to
//     place, two fingers pan and zoom.
//   Keys + mouse: A D / arrows walk, W S climb and dig up / down, Space drop, E use, B build, R turn the piece,
//     X remove, T town, M map, C back to the miner, + - zoom, Esc back / menu; click as a tap, right-drag to look
//     round, the wheel zooms.
//   Controller: left stick or d-pad moves, A use (in Build: place), X drop (in Build: remove), Y build, B back,
//     LB / RB the piece before / after (else zoom), the right stick moves the build cursor, Start menu, Select town.
export const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  Space: 'drop', KeyE: 'use', KeyB: 'build', KeyR: 'turn', KeyX: 'removeTool', KeyT: 'town', KeyM: 'map', KeyC: 'centre', Equal: 'zoomin', NumpadAdd: 'zoomin', Minus: 'zoomout', NumpadSubtract: 'zoomout', Escape: 'back' };
export const MOVES = new Set(['left', 'right', 'up', 'down']);
export const PAD = { 0: 'padA', 1: 'back', 2: 'padX', 3: 'build', 4: 'padLB', 5: 'padRB', 8: 'town', 9: 'menu' };
export const HINTS = {
  keys: { drop: 'Space', use: 'E', build: 'B', turn: 'R', removeTool: 'X', town: 'T', map: 'M', centre: 'C' },
  pad: { drop: 'X', use: 'A', build: 'Y', turn: '', removeTool: 'X', town: 'Select', map: '', centre: '' },
  touch: {},
};

export function createInput({ canvas, app }) {
  const I = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', held: new Set(), stick: { x: 0, y: 0 }, padWas: [], mx: 0, my: 0, cursorT: 0 };
  const setDevice = d => { if (d !== I.device) { I.device = d; app.onDevice?.(d); } };
  const pts = new Map(); let pinch = null, lastCell = -1;
  const play = () => app.mode === 'play' && !app.overlay();
  const painting = () => app.build.on && app.build.tool && !app.build.hand;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.isPrimary) { pts.clear(); pinch = null; }          // (a fresh first finger: iOS can lose pointerup, lessons rule 30)
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    if (!play()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* old browser */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, button: e.button, t: performance.now() });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; for (const p of pts.values()) p.moved = 99; }
    else if (pts.size === 1 && painting() && e.button === 0) { lastCell = app.view.cellAt(e.clientX, e.clientY); app.hover(lastCell); if (app.paintLine()) app.buildAt(lastCell, 'down'); }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && play() && app.build.on) app.hover(app.view.cellAt(e.clientX, e.clientY)); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; app.view.cam.free = true; if (pinch.d > 8) app.view.zoomBy(d / pinch.d, cx, cy); app.view.pan(cx - pinch.cx, cy - pinch.cy); pinch = { d, cx, cy }; app.zoomed(); return; }
    if (painting() && p.button === 0) { const c = app.view.cellAt(e.clientX, e.clientY); app.hover(c); if (c !== lastCell) { lastCell = c; if (app.paintLine()) app.buildAt(c, 'drag'); } return; }
    if (p.moved > 8) app.view.pan(dx, dy);
  });
  const up = e => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (!play() || e.type !== 'pointerup') return;
    const c = app.view.cellAt(e.clientX, e.clientY), tap = p.moved <= 8;
    if (p.button === 2) { if (tap && app.build.on) app.removeAt(c); return; }
    if (painting()) { if (!app.paintLine() && tap) app.buildAt(c, 'tap'); return; }
    if (tap) app.tapCell(c);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', e => { if (!play()) return; e.preventDefault(); setDevice('mouse'); app.view.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); app.zoomed(); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const a = KEYS[e.code]; if (!a) return;
    if (MOVES.has(a)) { if (play()) { setDevice('keys'); I.held.add(a); e.preventDefault(); } return; }
    if (e.repeat) return;
    if (a !== 'back' && !play()) return;
    setDevice('keys'); e.preventDefault(); app.act(a, { from: 'key' });
  });
  addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) I.held.delete(a); });
  addEventListener('blur', () => { I.held.clear(); pts.clear(); });

  /** Called each frame: the controller, and the move the sim gets. */
  I.frame = dt => {
    let px = 0, py = 0, cx = 0, cy = 0;
    for (const p of navigator.getGamepads?.() || []) {
      if (!p) continue; const was = I.padWas[p.index] || [];
      p.buttons.forEach((b, i) => { const on = b.pressed || b.value > 0.5; if (on && !was[i]) { setDevice('pad'); const a = PAD[i]; if (a === 'menu') app.act('menu', { from: 'pad' }); else if (a && play()) app.act(a, { from: 'pad' }); } was[i] = on; });
      I.padWas[p.index] = was;
      if (Math.abs(p.axes[0] || 0) > 0.35) px = p.axes[0]; if (Math.abs(p.axes[1] || 0) > 0.35) py = p.axes[1];
      if (p.buttons[14]?.pressed) px = -1; if (p.buttons[15]?.pressed) px = 1; if (p.buttons[12]?.pressed) py = -1; if (p.buttons[13]?.pressed) py = 1;
      if (Math.abs(p.axes[2] || 0) > 0.5) cx = Math.sign(p.axes[2]); if (Math.abs(p.axes[3] || 0) > 0.5) cy = Math.sign(p.axes[3]);
      if (px || py || cx || cy) setDevice('pad');
    }
    if (!play()) { I.held.clear(); I.mx = I.my = 0; return; }
    if (app.build.on && (cx || cy)) { I.cursorT -= dt; if (I.cursorT <= 0) { I.cursorT = 0.14; app.moveCursor(cx, cy); } } else I.cursorT = 0;
    const kx = (I.held.has('right') ? 1 : 0) - (I.held.has('left') ? 1 : 0), ky = (I.held.has('down') ? 1 : 0) - (I.held.has('up') ? 1 : 0);
    I.mx = kx || I.stick.x || px; I.my = ky || I.stick.y || py;
  };
  I.setDevice = setDevice;
  return I;
}

// Dig and Haul input: one table per device (lessons rule 34: every key has one owner).
//   Touch: the stick drives and drills; Build / Head / Charge buttons; tap a tile to see what it is. In Build the stick
//     stays: tap a tile to place, drag to lay a run, two fingers (or Move) to pan and zoom; the stick's own finger never
//     places (it is not on the picture), so placing and driving work at once.
//   Keys + mouse: WASD / arrows drive, B build, R flip, X remove, Q head, F charge, H HQ, M map, C back to the machine,
//     + - zoom, 1-9 pick a piece, L lay as I drive, I about the picked piece, Esc back / menu; click or drag to place, right-drag to look round, the wheel zooms.
//   Controller: left stick or d-pad drives, Y build, A place (HQ when driving), X remove (head when driving), B back,
//     LB / RB the piece before / after (zoom when driving), right stick the build cursor, RT charge, Select map, Start menu,
//     L3 (left stick press) lay as I drive, R3 about the picked piece.
//   The build bar never stops the machine (report #337): with it open the stick, keys and controller still drive and drill.
export const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyB: 'build', KeyR: 'flip', KeyX: 'removeTool', KeyQ: 'head', KeyF: 'charge', KeyH: 'hq', KeyM: 'map', KeyC: 'centre', Equal: 'zoomin', NumpadAdd: 'zoomin', Minus: 'zoomout', NumpadSubtract: 'zoomout', Escape: 'back',
  Digit1: 'pick1', Digit2: 'pick2', Digit3: 'pick3', Digit4: 'pick4', Digit5: 'pick5', Digit6: 'pick6', Digit7: 'pick7', Digit8: 'pick8', Digit9: 'pick9', KeyL: 'lay', KeyI: 'info' };
export const MOVES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export const PAD = { 0: 'padA', 1: 'back', 2: 'padX', 3: 'build', 4: 'padLB', 5: 'padRB', 7: 'charge', 8: 'map', 9: 'menu', 10: 'lay', 11: 'info' };
export const HINTS = {
  keys: { build: 'B', flip: 'R', removeTool: 'X', head: 'Q', charge: 'F', hq: 'H', map: 'M', centre: 'C', lay: 'L', info: 'I' },
  pad: { build: 'Y', flip: '', removeTool: 'X', head: 'X', charge: 'RT', hq: 'A', map: 'Select', centre: '', lay: 'L3', info: 'R3' },
  touch: {},
};

export function createInput({ canvas, app }) {
  const I = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', held: [], stick: { x: 0, y: 0 }, padWas: [], mx: 0, my: 0, cursorT: 0 };
  const setDevice = d => { if (d !== I.device) { I.device = d; app.onDevice?.(d); } };
  const pts = new Map(); let pinch = null, lastCell = -1;
  const play = () => app.mode === 'play' && !app.overlay();
  const painting = () => app.build.on && app.build.tool && !app.build.hand;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.isPrimary) { pts.clear(); pinch = null; }          // (a fresh first finger: iOS can lose pointerup, lessons rule 30)
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    if (!play()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger already lifted */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, button: e.button });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; for (const p of pts.values()) p.moved = 99; }
    else if (pts.size === 1 && painting() && e.button === 0) { lastCell = app.view.cellAt(e.clientX, e.clientY); app.hover(lastCell); app.stroke = { first: lastCell, n: 0 }; }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && play() && app.build.on) app.hover(app.view.cellAt(e.clientX, e.clientY)); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; if (pinch.d > 8) app.view.zoomBy(d / pinch.d, cx, cy); app.view.pan(cx - pinch.cx, cy - pinch.cy); pinch = { d, cx, cy }; app.zoomed(); return; }
    if (painting() && p.button === 0 && app.stroke) { const c = app.view.cellAt(e.clientX, e.clientY); app.hover(c); if (c !== lastCell && c >= 0) { app.strokeTo(lastCell, c); lastCell = c; } return; }
    if (p.moved > 8) app.view.pan(dx, dy);
  });
  const up = e => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    const stroke = app.stroke; app.stroke = null;
    if (!play() || e.type !== 'pointerup') return;
    const c = app.view.cellAt(e.clientX, e.clientY), tap = p.moved <= 10;
    if (p.button === 2) { if (tap && app.build.on) app.removeAt(c); return; }
    // a tap places on the tile under the finger as it landed: the view may have followed the machine since (#337)
    if (painting()) { if (stroke && !stroke.n && tap) app.buildAt(stroke.first >= 0 ? stroke.first : c, 'tap'); if (e.pointerType === 'touch' && performance.now() - (app.refused || 0) > 300) app.hover(-1); return; }
    if (tap) app.tapCell(c);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', e => { if (!play()) return; e.preventDefault(); setDevice('mouse'); app.view.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); app.zoomed(); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const a = KEYS[e.code]; if (!a) return;
    if (MOVES[a]) { if (play()) { setDevice('keys'); if (!I.held.includes(a)) I.held.push(a); e.preventDefault(); } return; }
    if (e.repeat) return;
    if (a !== 'back' && !play()) return;
    setDevice('keys'); e.preventDefault(); app.act(a, { from: 'key' });
  });
  addEventListener('keyup', e => { const a = KEYS[e.code], i = I.held.indexOf(a); if (i >= 0) I.held.splice(i, 1); });
  addEventListener('blur', () => { I.held.length = 0; pts.clear(); });

  /** Called each frame: the controller, and the one direction the machine gets (the key pressed last wins). */
  I.frame = dt => {
    let px = 0, py = 0, cx = 0, cy = 0;
    for (const p of navigator.getGamepads?.() || []) {
      if (!p) continue; const was = I.padWas[p.index] || [];
      p.buttons.forEach((b, i) => { const on = b.pressed || b.value > 0.5; if (on && !was[i]) { setDevice('pad'); const a = PAD[i]; if (a === 'menu') app.act('menu', { from: 'pad' }); else if (a && play()) app.act(a, { from: 'pad' }); } was[i] = on; });
      I.padWas[p.index] = was;
      if (Math.abs(p.axes[0] || 0) > 0.4) px = p.axes[0]; if (Math.abs(p.axes[1] || 0) > 0.4) py = p.axes[1];
      if (p.buttons[14]?.pressed) px = -1; if (p.buttons[15]?.pressed) px = 1; if (p.buttons[12]?.pressed) py = -1; if (p.buttons[13]?.pressed) py = 1;
      if (Math.abs(p.axes[2] || 0) > 0.5) cx = Math.sign(p.axes[2]); if (Math.abs(p.axes[3] || 0) > 0.5) cy = Math.sign(p.axes[3]);
      if (px || py || cx || cy) setDevice('pad');
    }
    if (!play()) { I.held.length = 0; I.mx = I.my = 0; return; }
    if (app.build.on && (cx || cy)) { I.cursorT -= dt; if (I.cursorT <= 0) { I.cursorT = 0.14; app.moveCursor(cx, cy); } } else I.cursorT = 0;
    const last = I.held[I.held.length - 1]; let mx = 0, my = 0;
    if (last) [mx, my] = MOVES[last]; else if (I.stick.x || I.stick.y) { mx = I.stick.x; my = I.stick.y; } else if (px || py) { if (Math.abs(px) >= Math.abs(py)) mx = Math.sign(px); else my = Math.sign(py); }
    I.mx = mx; I.my = my;
  };
  I.setDevice = setDevice;
  return I;
}

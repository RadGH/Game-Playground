// Girderfall input: touch (drag turns, pinch zooms, two fingers move, a tap places), mouse (drag turns, wheel zooms,
// right-drag moves, a click places), keys and a controller (a pointer moved by the left stick; A presses what is under
// it, HUD buttons included). One table of keys (lessons rule 34).
const TAP_PX = 9, TAP_MS = 450;
export const KEYS = {
  Digit1: ['tool', { tool: 'charge' }], Digit2: ['tool', { tool: 'cutter' }], Digit3: ['tool', { tool: 'blast' }], Digit4: ['tool', { tool: 'rope' }], Digit5: ['tool', { tool: 'cannon' }], Digit0: ['tool', { tool: '' }], Backquote: null, KeyG: ['multi-step'],
  Space: ['detonate'], Enter: ['detonate'], KeyR: ['restart'], KeyF: ['frame'], Tab: ['slow'], Escape: ['menu'], Delete: ['remove'], Backspace: ['remove'], KeyX: ['cut'], KeyC: ['cut'], KeyV: ['view'],
  Minus: ['fuse', { d: -0.5 }], Equal: ['fuse', { d: 0.5 }], NumpadSubtract: ['fuse', { d: -0.5 }], NumpadAdd: ['fuse', { d: 0.5 }],
};
// held keys: [what, value] — they steer what is picked (a crane or a rope), else the camera
const HELD = { KeyA: ['x', -1], KeyD: ['x', 1], ArrowLeft: ['x', -1], ArrowRight: ['x', 1], KeyW: ['y', 1], KeyS: ['y', -1], ArrowUp: ['lift', 1], ArrowDown: ['lift', -1], KeyQ: ['turn', -1], KeyE: ['turn', 1], KeyZ: ['zoom', -1], KeyB: ['zoom', 1],
  // a machine's boom: I K raise and lower it, J L pull it in and reach out; Space (held, while driving) works its tool
  KeyI: ['boom', 1], KeyK: ['boom', -1], KeyL: ['reach', 1], KeyJ: ['reach', -1], Space: ['work', 1] };

export function createInput({ canvas, view, active, act, onTap, onHover, onDevice, onTouch, lineStart = null, onLine = null, driving = () => false }) {
  const pts = new Map(); let line = false, pinch = 0, mid = null, moved = 0, downAt = 0, downPos = null, button = 0, device = 'mouse';
  const held = new Set(), input = { device, axis: { x: 0, y: 0, lift: 0, turn: 0, zoom: 0, boom: 0, reach: 0, work: 0 }, cursor: { x: innerWidth / 2, y: innerHeight / 2, on: false }, padWas: {} };
  const setDevice = d => { if (d !== device) { device = input.device = d; onDevice(d); } if (d !== 'pad') input.cursor.on = false; };

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') { onTouch?.(); if (e.isPrimary) pts.clear(); }          // a fresh first finger: forget any pointer iOS never ended (lessons rule 30)
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    if (!active()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { moved = 0; downAt = performance.now(); downPos = { x: e.clientX, y: e.clientY }; button = e.button; line = button === 0 && !!lineStart?.(e.clientX, e.clientY); }
    else { moved = 99; if (line) { line = false; onLine(null); } const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) { if (e.pointerType !== 'touch' && active()) { setDevice('mouse'); onHover(e.clientX, e.clientY); } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > TAP_PX) { if (line) onLine(downPos.x, downPos.y, e.clientX, e.clientY, false); else if (button === 2 || button === 1) view.pan(dx, dy); else view.orbit(dx, dy); }
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pinch > 0 && d > 0) view.zoom(pinch / d);
      if (mid) view.pan(m.x - mid.x, m.y - mid.y);
      pinch = d; mid = m;
    }
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (line) { line = false; if (moved > TAP_PX) { if (e.type === 'pointerup') onLine(downPos.x, downPos.y, e.clientX, e.clientY, true); else onLine(null); return; } }
    if (pts.size === 0 && e.type === 'pointerup' && moved <= TAP_PX && performance.now() - downAt < TAP_MS && button === 0 && active()) onTap(downPos.x, downPos.y);
    if (pts.size < 2) { pinch = 0; mid = null; }
    if (pts.size === 1) moved = 99;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (!active()) return; e.preventDefault(); view.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) * 0.0016))); }, { passive: false });

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === 'Space' && !driving()) { /* Space is Detonate unless a machine is being driven */ }
    else if (e.code in HELD && active()) { if (e.code === 'Space' && !e.repeat) act('vprimary', { from: 'key' }); held.add(e.code); setDevice('keys'); e.preventDefault(); return; }
    const k = KEYS[e.code]; if (!k || e.repeat) return;
    if (e.code !== 'Escape' && !active()) return;
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    setDevice('keys'); act(k[0], { ...(k[1] || {}), from: 'key' });
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); pts.clear(); });

  const pad = () => [...(navigator.getGamepads?.() || [])].find(p => p && p.connected) || null;
  const dead = v => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
  /** Once a frame: held keys and the controller. */
  input.frame = dt => {
    const ax = input.axis; ax.x = ax.y = ax.lift = ax.turn = ax.zoom = ax.boom = ax.reach = ax.work = 0;
    for (const c of held) { const h = HELD[c]; ax[h[0]] += h[1]; }
    const p = pad();
    if (p && active()) {
      const b = i => !!p.buttons[i]?.pressed, was = input.padWas, edge = i => { const on = b(i), e = on && !was[i]; was[i] = on; return e; };
      const lx = dead(p.axes[0] || 0), ly = dead(p.axes[1] || 0), rx = dead(p.axes[2] || 0), ry = dead(p.axes[3] || 0);
      if (lx || ly || rx || ry || p.buttons.some(x => x.pressed)) setDevice('pad');
      if (device === 'pad' && driving()) {
        // driving: the left stick moves the machine, the right one its boom, A (or the right trigger) works the tool
        input.cursor.on = false; ax.x += lx; ax.y += -ly; ax.reach += rx; ax.boom += -ry; if (b(0) || (p.buttons[7]?.value || 0) > 0.3) ax.work = 1;
        if (edge(0)) act('vprimary', { from: 'pad' }); if (edge(2)) act('vtool', { from: 'pad' }); if (edge(1)) act('leave', { from: 'pad' }); if (edge(3)) act('slow', { from: 'pad' }); if (edge(9)) act('menu', { from: 'pad' }); if (edge(11)) act('view', { from: 'pad' });
        const tz = (b(5) ? 1 : 0) - (b(4) ? 1 : 0); if (tz) view.orbit(tz * 420 * dt, 0);
        ax.lift += (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
      } else if (device === 'pad') {
        const c = input.cursor; c.on = true; c.x = Math.max(4, Math.min(innerWidth - 4, c.x + lx * 620 * dt)); c.y = Math.max(4, Math.min(innerHeight - 4, c.y + ly * 620 * dt));
        if (lx || ly) onHover(c.x, c.y);
        if (rx || ry) view.orbit(rx * 520 * dt, ry * 380 * dt);
        const z = (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0); if (z) view.zoom(Math.exp(-z * 1.2 * dt));
        ax.x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); ax.lift += (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
        if (edge(0)) {                                                // A: press what is under the pointer
          const el = document.elementFromPoint(c.x, c.y), btn = el?.closest?.('button');
          if (btn && !btn.disabled) { if (btn.hasAttribute('data-hold')) { /* held buttons: the d-pad does these */ } else btn.click(); } else if (el === canvas) onTap(c.x, c.y);
        }
        if (edge(2)) act('detonate', { from: 'pad' }); if (edge(3)) act('slow', { from: 'pad' }); if (edge(1)) act('deselect', { from: 'pad' });
        if (edge(4)) act('tool-step', { d: -1, from: 'pad' }); if (edge(5)) act('tool-step', { d: 1, from: 'pad' }); if (edge(9)) act('menu', { from: 'pad' }); if (edge(8)) act('frame', { from: 'pad' }); if (edge(11)) act('view', { from: 'pad' });
      }
    } else if (p) { for (let i = 0; i < p.buttons.length; i++) input.padWas[i] = !!p.buttons[i]?.pressed; }
    if (ax.turn) view.orbit(-ax.turn * 420 * dt, 0);
    if (ax.zoom) view.zoom(Math.exp(ax.zoom * 1.4 * dt));
  };
  return input;
}

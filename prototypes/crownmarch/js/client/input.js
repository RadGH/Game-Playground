// Crownmarch — the strategy controls, one place for every device (PLAN "Controls"):
//   touch     one finger drags the map, two fingers pinch to zoom and twist to turn; a tap picks a unit or, with units
//             chosen, orders them there; a long press then drag (or the Box button) draws a selection box; double tap
//             = every unit of that kind on screen
//   mouse     left click picks, left drag draws a box (Shift adds, Ctrl toggles), double click = same kind; right click
//             orders; wheel zooms toward the cursor; middle drag turns; the screen edges pan
//   keys      W A S D / arrows pan (W = screen north), Q / E turn, R / F zoom, G grid, X stop, Space centre on the
//             selection, Esc clears the selection (key table: js/client/keys.js, rebindable)
//   pad       left stick pans, right stick turns (and zooms on its up / down), LT / RT zoom; a crosshair in the middle:
//             A picks (or orders, with units chosen), hold A + stick = a box, B clears, X stops, Y grid, Start = ☰
import { pan, turn, zoom } from './camera.js';
import { pickAt, inBox, applyPick, sameKind, TAP_SLOP } from './select.js';

export function createInput({ el, app }) {
  const T = app.tuning;
  const ptrs = new Map();            // pointerId → { x, y, x0, y0, t0, button, type }
  let gesture = null;                // 'pan' | 'box' | 'pinch' | 'turn' | null
  let pinch = null, box = null, lastTap = { t: 0, x: 0, y: 0 }, longTimer = 0;
  const held = new Set();
  let mouse = null;                  // last mouse spot (edge pan)
  app.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';

  const rect = () => el.getBoundingClientRect();
  const local = e => { const r = rect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const metresPerPx = () => app.cam.dist * 2 * Math.tan(app.fov * Math.PI / 360) / Math.max(1, rect().height);

  function setDevice(d) { if (app.device !== d) { app.device = d; app.onDevice?.(d); } }

  // ---------------------------------------------------------------- picking + ordering
  function tapAt(x, y, { add = false, toggle = false, order = false, double = false } = {}) {
    // an attack-move or patrol waiting for its spot: this tap is it (any device)
    if ((app.orderMode && app.units.selected.size) || app.aim) { app.orderAt(x, y); return; }   // (R6: a hero skill aimed: this tap is its spot)
    const pts = app.screenPoints();
    const hit = pickAt(pts, x, y, T.tapRadius);
    const mine = hit && app.canCommand(hit.seat) ? hit : null;
    // R7: a quest giver (a gold mark over his head) under the tap: his quest's offer
    if (!mine && app.questUI?.tap(x, y)) return;
    if (order) { app.orderAt(x, y); return; }
    if (mine) {
      const ids = double ? sameKind(pts.filter(p => app.canCommand(p.seat)), mine.kind) : [mine.id];
      app.select(applyPick(app.units.selected, ids, { add, toggle }));
      return;
    }
    // empty ground: with units chosen a tap (touch / pad) orders them there (a site: build it; a tree: chop it); a
    // mouse click chooses the building there, or clears the choice
    if (app.units.selected.size && (app.device !== 'keys')) app.orderAt(x, y);
    else if (!add && !toggle) { if (!app.chooseAt(x, y)) { app.select(new Set()); app.chooseBuilding(null); } }
  }
  function finishBox(add, toggle) {
    if (!box) return;
    const ids = inBox(app.screenPoints().filter(p => app.canCommand(p.seat)), box.x0, box.y0, box.x1, box.y1);
    app.select(applyPick(app.units.selected, ids, { add, toggle }));
    box = null; app.drawBox(null);
  }

  // ---------------------------------------------------------------- pointers
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    if (app.mode !== 'play' || app.blocked()) return;
    el.setPointerCapture?.(e.pointerId);
    const [x, y] = local(e);
    if (e.pointerType === 'touch' && ptrs.size === 0) { ptrs.clear(); gesture = null; }      // iOS can skip pointerup
    ptrs.set(e.pointerId, { x, y, x0: x, y0: y, t0: performance.now(), button: e.button, type: e.pointerType, moved: 0 });
    setDevice(e.pointerType === 'touch' ? 'touch' : 'keys');
    clearTimeout(longTimer);
    // placing a building: a mouse's left button (or one finger drawing a wall / road) belongs to the builder
    const B = app.builder;
    if (B?.active && ptrs.size === 1) {
      if (e.pointerType === 'mouse' && e.button === 2) { B.cancel(); gesture = 'none'; return; }
      if ((e.pointerType === 'mouse' && e.button === 0) || (e.pointerType !== 'mouse' && B.isLine())) { gesture = 'build'; B.down(x, y); return; }
    }
    if (ptrs.size === 2 && gesture === 'build') { gesture = null; }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
      gesture = 'pinch'; box = null; app.drawBox(null);
    } else if (e.pointerType === 'touch') {
      gesture = app.boxMode ? 'box' : null;
      if (gesture === 'box') box = { x0: x, y0: y, x1: x, y1: y };
      // long press, then drag: a selection box
      longTimer = setTimeout(() => { const p = ptrs.get(e.pointerId); if (p && ptrs.size === 1 && p.moved < TAP_SLOP && !gesture) { gesture = 'box'; box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; app.drawBox(box); navigator.vibrate?.(12); } }, T.longPressMs);
    } else if (e.button === 1) gesture = 'turn';
    else if (e.button === 0) gesture = null;       // decided on move: a drag is a box
  });
  el.addEventListener('pointermove', e => {
    const [x, y] = local(e);
    if (e.pointerType === 'mouse') { mouse = [x, y]; setDevice('keys'); if (!ptrs.size && app.builder?.active && app.mode === 'play' && !app.blocked()) app.builder.hover(x, y); else if (!ptrs.size && app.mode === 'play') app.wonderHover?.(x, y); }
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (gesture === 'build') { p.x = x; p.y = y; p.moved = Math.max(p.moved, Math.hypot(x - p.x0, y - p.y0)); app.builder.move(x, y); return; }
    const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y; p.moved = Math.max(p.moved, Math.hypot(x - p.x0, y - p.y0));
    if (gesture === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (pinch.d > 0 && d > 0) zoom(app.cam, pinch.d / d, app.groundAtScreen((a.x + b.x) / 2, (a.y + b.y) / 2));
      let da = ang - pinch.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      turn(app.cam, -da);
      pinch = { d, ang };
      return;
    }
    if (gesture === 'turn') { turn(app.cam, -dx * 0.006); return; }
    if (p.type === 'touch') {
      if (gesture === 'box') { box.x1 = x; box.y1 = y; app.drawBox(box); return; }
      if (!gesture && p.moved > TAP_SLOP) { gesture = 'pan'; clearTimeout(longTimer); }
      if (gesture === 'pan') { const k = metresPerPx(); pan(app.cam, -dx * k, dy * k); }
      return;
    }
    // mouse: left drag = a box; right drag pans
    if (p.button === 0) {
      if (!gesture && p.moved > TAP_SLOP) { gesture = 'box'; box = { x0: p.x0, y0: p.y0, x1: x, y1: y }; }
      if (gesture === 'box') { box.x1 = x; box.y1 = y; app.drawBox(box); }
    } else if (p.button === 2 && p.moved > TAP_SLOP) { gesture = 'pan'; const k = metresPerPx(); pan(app.cam, -dx * k, dy * k); }
  });
  const up = e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId);
    clearTimeout(longTimer);
    const [x, y] = local(e);
    if (gesture === 'pinch') { if (ptrs.size === 0) gesture = null; return; }
    const add = e.shiftKey, toggle = e.ctrlKey || e.metaKey;
    if (gesture === 'build') { gesture = null; if (app.builder?.active) app.builder.up(x, y, { place: p.type === 'mouse', keep: add }); return; }
    if (gesture === 'none') { gesture = null; return; }
    // placing: a tap puts the ghost there (touch: Build confirms)
    if (app.builder?.active && p.moved <= TAP_SLOP && p.type !== 'mouse') { gesture = null; app.builder.tap(x, y); return; }
    if (gesture === 'box') { finishBox(add, toggle); gesture = null; return; }
    if (gesture === 'pan' || gesture === 'turn') { gesture = null; return; }
    gesture = null;
    if (p.moved > TAP_SLOP) return;
    const now = performance.now(), double = now - lastTap.t < 340 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30;
    lastTap = { t: now, x, y };
    if (p.type === 'mouse' && p.button === 2) { if (app.units.selected.size) app.orderAt(x, y); return; }
    if (p.type === 'mouse' && p.button !== 0) return;
    tapAt(x, y, { add, toggle, double });
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); gesture = null; box = null; app.drawBox(null); });
  el.addEventListener('wheel', e => {
    if (app.mode !== 'play' || app.blocked()) return;
    e.preventDefault();
    const [x, y] = local(e);
    zoom(app.cam, e.deltaY > 0 ? T.camZoomStep : 1 / T.camZoomStep, app.groundAtScreen(x, y));
  }, { passive: false });
  addEventListener('mouseleave', () => { mouse = null; });
  document.addEventListener('mouseout', e => { if (!e.relatedTarget) mouse = null; });

  // ---------------------------------------------------------------- keys
  addEventListener('keydown', e => {
    if (app.mode !== 'play' || app.blocked() || e.target.closest?.('input, textarea')) return;
    const a = app.keyAction(e.code); if (!a) return;
    setDevice('keys'); held.add(a);
    if (a === 'grid') app.toggleGrid();
    else if (a === 'stop') app.stopSelected();
    else if (a === 'centre') app.centreOnSelection();
    else if (a === 'clear' && app.aim) { app.aim = null; app.hud?.card(); }
    else if (a === 'clear') { if (app.orderMode) app.setOrderMode(null); else if (app.builder?.active) app.builder.cancel(); else { app.select(new Set()); app.chooseBuilding(null); } }
    else if (a === 'all') app.selectAllOnScreen();
    else if (a === 'menu' && app.aim) { app.aim = null; app.hud?.card(); }
    else if (a === 'menu') { if (app.orderMode) app.setOrderMode(null); else if (app.builder?.active) app.builder.cancel(); else app.menu(); }
    else if (a === 'amove' || a === 'patrol' || a === 'hold' || a === 'hero' || a === 'taunt' || a === 'camp') app.command(a);
    else if (a === 'skills') app.command('heroskills');
    else if (/^skill[1-9]$/.test(a)) app.command('skillkey', a.slice(5));
    else if (a === 'bag' || a === 'shop' || a === 'quests') app.command(a);
    else if (a === 'build') app.command('menu-build');
    else if (a === 'chop') app.command('chop');
    else if (a === 'unpack') app.command('unpack');
    else if (a === 'town') app.command('town');
    else if (a === 'research') app.command('research');
    if (['panN', 'panS', 'panW', 'panE', 'turnL', 'turnR', 'zoomIn', 'zoomOut'].includes(a)) e.preventDefault();
  });
  addEventListener('keyup', e => { const a = app.keyAction(e.code); if (a) held.delete(a); });
  addEventListener('blur', () => held.clear());

  // ---------------------------------------------------------------- the controller
  let padPrev = [], padBoxFrom = null, padAHeldAt = 0;
  function readPad(dt) {
    const pad = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (!pad) { padPrev = []; return; }
    const down = i => !!pad.buttons[i]?.pressed, edge = i => down(i) && !padPrev[i], rel = i => !down(i) && padPrev[i];
    const dz = v => (Math.abs(v) < 0.18 ? 0 : v);
    const lx = dz(pad.axes[0] || 0), ly = dz(pad.axes[1] || 0), rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
    if (lx || ly || rx || ry || pad.buttons.some(b => b.pressed)) setDevice('pad');
    if (app.mode === 'play' && !app.blocked() && app.device === 'pad') {
      const sp = T.camPanSpeed * app.cam.dist * dt;
      if (lx || ly) pan(app.cam, lx * sp, -ly * sp);
      if (rx) turn(app.cam, -rx * T.camTurnSpeed * dt);
      const zIn = (pad.buttons[7]?.value || 0) + Math.max(0, -ry), zOut = (pad.buttons[6]?.value || 0) + Math.max(0, ry);
      if (zIn > 0.1 || zOut > 0.1) zoom(app.cam, Math.pow(T.camZoomStep, (zOut - zIn) * dt * 6));
      const [cx, cy] = app.screenCentre();
      if (edge(0)) { padAHeldAt = performance.now(); padBoxFrom = app.groundAtScreen(cx, cy); }
      if (down(0) && padBoxFrom && performance.now() - padAHeldAt > 260) {
        const a = app.screenOf(padBoxFrom); if (a) { box = { x0: a[0], y0: a[1], x1: cx, y1: cy }; app.drawBox(box); }
      }
      // placing: A places (a line: A starts it, A again ends it), B cancels
      if (app.builder?.active) {
        if (edge(0)) app.builder.padPress();
        if (edge(1)) app.builder.cancel();
        padPrev = pad.buttons.map(b => b.pressed);
        return;
      }
      if (rel(0)) {
        if (box && Math.hypot(box.x1 - box.x0, box.y1 - box.y0) > TAP_SLOP) finishBox(false, false);
        else { box = null; app.drawBox(null); tapAt(cx, cy, {}); }
        padBoxFrom = null;
      }
      if (edge(1)) { if (app.orderMode) app.setOrderMode(null); else { app.select(new Set()); app.chooseBuilding(null); } }
      if (edge(8)) app.command('amove');
      if (edge(4)) app.command('hero');
      if (edge(2)) app.stopSelected();
      if (edge(3)) app.command('menu-build');
      if (edge(5)) app.command('town');
      if (edge(9)) app.menu();
    }
    padPrev = pad.buttons.map(b => b.pressed);
  }

  // ---------------------------------------------------------------- every frame
  return {
    update(dt) {
      readPad(dt);
      if (app.mode !== 'play' || app.blocked()) return;
      const sp = T.camPanSpeed * app.cam.dist * dt;
      const h = a => held.has(a) ? 1 : 0;
      const ux = h('panE') - h('panW'), uy = h('panN') - h('panS');
      if (ux || uy) pan(app.cam, ux * sp, uy * sp);
      if (h('turnL') || h('turnR')) turn(app.cam, (h('turnL') - h('turnR')) * T.camTurnSpeed * dt);
      if (h('zoomIn') || h('zoomOut')) zoom(app.cam, Math.pow(T.camZoomStep, (h('zoomOut') - h('zoomIn')) * dt * 6));
      // screen edges pan (mouse only, inside the window, nothing held)
      const E = T.camEdge;
      if (E > 0 && mouse && app.device === 'keys' && !ptrs.size && app.settings.edgePan) {
        const r = rect(), [x, y] = mouse;
        const ex = x < E ? -1 : x > r.width - E ? 1 : 0, ey = y < E ? 1 : y > r.height - E ? -1 : 0;
        if (ex || ey) pan(app.cam, ex * sp, ey * sp);
      }
    },
    get box() { return box; },
    state: () => ({ gesture, pointers: ptrs.size, held: [...held] }),
  };
}

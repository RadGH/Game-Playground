// Larkfield — touch (PLAN §3.7; Lead L5). A floating stick: where the thumb lands in the stick zone (left half, lower
// two thirds; mirrored for left-handed — helper C's hudLayout().stickZone) is its middle; no base is drawn until
// touched (C's HUD draws it from st.stick). A short tap anywhere else on the world = walk there and act on that tile /
// person / thing (st.tap). Two fingers pinching = one zoom step. The context button is the HUD's (it calls
// input.press('act', down)). iOS: a pointer that never got its pointerup (a swipe off the edge, a notification) is
// cleared when the next touch starts, before the stick takes the finger (rule 30). Page zoom: shared/no-zoom.js.
//   attachTouch(st, { el, zone: () => rect | null, radius }) → detach()
const TAP_MS = 280, TAP_PX = 14;

export function attachTouch(st, { el, zone = () => null, radius = 56 } = {}) {
  const fingers = new Map();       // pointerId → { x0, y0, x, y, t0, stick }
  let pinch0 = 0, pinched = false;
  const inside = (r, x, y) => !!r && x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;
  const reset = () => { fingers.clear(); st.stick.active = false; st.stickVec = [0, 0]; };
  function down(e) {
    if (e.pointerType === 'mouse') return;
    st.use('touch');
    if (e.isPrimary) reset();       // rule 30: the first finger of a new touch clears anything a lost pointer left behind
    const f = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), stick: false };
    if (!st.stick.active && fingers.size === 0 && inside(zone(), e.clientX, e.clientY)) {
      f.stick = true;
      Object.assign(st.stick, { active: true, cx: e.clientX, cy: e.clientY, x: e.clientX, y: e.clientY });
    }
    fingers.set(e.pointerId, f);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinched = false; }
    el.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }
  function move(e) {
    const f = fingers.get(e.pointerId); if (!f) return;
    f.x = e.clientX; f.y = e.clientY;
    if (f.stick) {
      let dx = f.x - st.stick.cx, dy = f.y - st.stick.cy;
      const d = Math.hypot(dx, dy);
      if (d > radius) { dx *= radius / d; dy *= radius / d; }
      st.stick.x = st.stick.cx + dx; st.stick.y = st.stick.cy + dy;
      st.stickVec = [dx / radius, -dy / radius];              // y up = up the screen
    }
    if (fingers.size === 2 && pinch0 > 0 && !pinched) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (Math.abs(d - pinch0) > 40) { st.fire(d > pinch0 ? 'zoom_in' : 'zoom_out'); pinched = true; }
    }
  }
  function up(e) {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.stick) { st.stick.active = false; st.stickVec = [0, 0]; }
    const quick = performance.now() - f.t0 < TAP_MS && Math.hypot(f.x - f.x0, f.y - f.y0) < TAP_PX;
    if (quick && !pinched && fingers.size === 0) st.tap = { x: f.x, y: f.y, button: 'left' };
    if (fingers.size < 2) pinch0 = 0;
  }
  const evs = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['lostpointercapture', up]];
  for (const [n, f] of evs) el.addEventListener(n, f);
  return () => { for (const [n, f] of evs) el.removeEventListener(n, f); };
}

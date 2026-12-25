// Cairnhollow — the camera and the pointer, every device (game-standards §1):
//   touch: one finger pans (or draws the tool's box), two fingers pinch to zoom, twist to turn and drag to pan; a tap inspects
//   mouse: left drag pans (or draws), right drag turns, wheel zooms, Shift + drag always pans
//   keys: W A S D / arrows pan (W = screen north), Q / E turn, R / F or Page Up / Down change level, + / − zoom
//   controller: left stick pans, right stick turns and zooms, LB / RB change level, A taps the middle of the screen
//   const ctl = createControls({ canvas, view, pick, hooks }) · ctl.update(dt)
import * as THREE from 'three';
import { TILE, LEVEL, W, D, H } from '../sim/consts.js';

export function createControls({ canvas, view, hooks }) {
  const rig = view.rig;
  const pts = new Map();
  let mode = null, start = null, lastMid = null, lastDist = 0, lastAng = 0, moved = 0, downAt = 0, button = 0;
  const keys = new Set();
  const panBy = (dx, dy) => {       // screen pixels → ground metres along the view
    const k = rig.dist / (canvas.clientHeight || 800) * 1.6;
    const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
    rig.tx -= (dx * fz - dy * fx * -1 * 0) * k; // placeholder replaced below
  };
  void panBy;
  function pan(dx, dy) {
    const k = rig.dist / (canvas.clientHeight || 800) * 1.5;
    // camera looks from (sin yaw, cos yaw) toward the target: screen right = (cos yaw, −sin yaw), screen up = (−sin yaw, −cos yaw)
    const rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw), ux = -Math.sin(rig.yaw), uz = -Math.cos(rig.yaw);
    rig.tx += (-dx * rx + dy * ux) * k; rig.tz += (-dx * rz + dy * uz) * k;
    hooks.moved?.();
  }
  const rel = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pts.set(e.pointerId, rel(e));
    if (pts.size === 1) {
      start = rel(e); moved = 0; downAt = performance.now(); button = e.button;
      const tool = hooks.tool?.();
      if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) mode = 'turn';
      else if (tool?.box && !e.shiftKey) { mode = 'box'; hooks.boxStart?.(start[0], start[1]); }
      else mode = 'pan';
    } else if (pts.size === 2) {
      if (mode === 'box') hooks.boxCancel?.();
      mode = 'two'; const [a, b] = [...pts.values()];
      lastMid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; lastDist = Math.hypot(a[0] - b[0], a[1] - b[1]); lastAng = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) { hooks.hover?.(...rel(e)); return; }
    const prev = pts.get(e.pointerId), now = rel(e);
    pts.set(e.pointerId, now);
    const dx = now[0] - prev[0], dy = now[1] - prev[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'pan' && pts.size === 1) pan(dx, dy);
    else if (mode === 'turn') { rig.yaw -= dx * 0.008; rig.pitch += dy * 0.006; view.place(); }
    else if (mode === 'box') hooks.boxMove?.(now[0], now[1]);
    else if (mode === 'two' && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = Math.hypot(a[0] - b[0], a[1] - b[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      pan(mid[0] - lastMid[0], mid[1] - lastMid[1]);
      if (lastDist > 0) rig.dist *= lastDist / Math.max(1, dist);
      let da = ang - lastAng; da = Math.atan2(Math.sin(da), Math.cos(da)); rig.yaw -= da;
      lastMid = mid; lastDist = dist; lastAng = ang; view.place();
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId); pts.delete(e.pointerId);
    if (mode === 'box' && pts.size === 0) { hooks.boxEnd?.(p[0], p[1], moved < 10); mode = null; return; }
    if (pts.size === 0) {
      if (mode === 'pan' && moved < 10 && performance.now() - downAt < 600 && button === 0) hooks.tap?.(p[0], p[1]);
      mode = null;
    } else if (pts.size === 1) { mode = 'pan-wait'; }
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); if (mode === 'box') hooks.boxCancel?.(); mode = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.dist *= Math.exp(e.deltaY * 0.0012); view.place(); }, { passive: false });
  addEventListener('keydown', (e) => { if (!hooks.keysOn?.()) return; if (e.target.closest?.('input, textarea, select')) return; keys.add(e.code); hooks.key?.(e); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  let padPrev = {};
  function update(dt) {
    if (hooks.keysOn?.()) {
      const sp = 0.9 * rig.dist * dt * 10;
      let dx = 0, dy = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) dy += sp; if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= sp;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) dx += sp; if (keys.has('KeyD') || keys.has('ArrowRight')) dx -= sp;
      if (dx || dy) pan(dx, dy);
      if (keys.has('KeyQ')) rig.yaw += dt * 1.6; if (keys.has('KeyE')) rig.yaw -= dt * 1.6;
      if (keys.has('Equal') || keys.has('NumpadAdd')) rig.dist *= Math.exp(-dt * 1.5); if (keys.has('Minus') || keys.has('NumpadSubtract')) rig.dist *= Math.exp(dt * 1.5);
    }
    // controller (only while no window is open: the menus have their own navigation)
    const pad = navigator.getGamepads?.()[0] || [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (pad && hooks.padOn?.()) {
      const dz = v => Math.abs(v) < 0.18 ? 0 : v;
      const lx = dz(pad.axes[0]), ly = dz(pad.axes[1]), rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
      if (lx || ly) pan(-lx * 700 * dt, -ly * 700 * dt);
      if (rx) rig.yaw -= rx * dt * 2; if (ry) rig.dist *= Math.exp(ry * dt * 1.6);
      const b = i => !!pad.buttons[i]?.pressed, was = i => !!padPrev[i];
      if (b(0) && !was(0)) hooks.padA?.();
      if (b(1) && !was(1)) hooks.padB?.();
      if (b(4) && !was(4)) hooks.level?.(-1);
      if (b(5) && !was(5)) hooks.level?.(1);
      if (b(3) && !was(3)) hooks.padY?.();
      if (b(9) && !was(9)) hooks.padStart?.();
      padPrev = Object.fromEntries(pad.buttons.map((x, i) => [i, x.pressed]));
      hooks.usingPad?.();
    }
    view.place();
  }
  return { update, pan, keys };
}

/** Ray → the first cell it meets on a level that is shown (the level looked at is cut at uCut). */
export function pickCell(view, mirror, sx, sy, viewLevel, cutY, canvas) {
  const r = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2((sx / r.width) * 2 - 1, -(sy / r.height) * 2 + 1);
  const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, view.camera);
  const o = ray.ray.origin, d = ray.ray.direction, g = mirror.g;
  let prevOpen = -1;
  for (let t = 0; t < 400; t += 0.25) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y < -1) break;
    const cx = Math.floor(x / TILE), cy = Math.floor(y / LEVEL), cz = Math.floor(z / TILE);
    if (cx < 0 || cz < 0 || cx >= W || cz >= D || cy < 0 || cy >= H) { prevOpen = -1; continue; }
    if (cy > viewLevel) continue;
    if (cy === viewLevel && y > cutY) continue;
    const c = (cy * D + cz) * W + cx;
    if (g.mat[c]) return { solid: c, open: prevOpen >= 0 && prevOpen !== c ? prevOpen : (cy + 1 <= viewLevel ? c + W * D : -1), point: [x, y, z] };
    prevOpen = c;
  }
  return null;
}

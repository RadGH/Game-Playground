// Biome Styles — the two hero cameras and their controls.
//   Third person: over the right shoulder, behind the ranger; drag (mouse / finger) to swing round him, wheel / pinch to
//     zoom; the boom shortens at once when a trunk, a rock or the ground would come between (js/play-maths.js
//     boomLength) and eases back out.
//   First person: his eyes (1.65 m); mouse look with pointer lock on desktop (click the picture; Esc lets go), drag to
//     look on touch; a small optional head bob.
//   Both: WASD / arrows walk (Shift runs), gamepad left stick walks (click it to run), right stick looks, Y swaps the
//     view, V swaps on the keyboard; phones get an on-screen stick (push to the rim to run).
//
// Smoothness (owner: jittery cameras are a recurring bug): each frame the hero moves FIRST, then the camera is set from
// his new position, in the same frame; every follow eases with 1 - exp(-k·dt); nothing is snapped to pixels.
//
//   const P = createPlay({ canvas, wrap, pcam, hero, W, onSwap })
//   P.setMode('third' | 'first' | null)    P.frame(dt)    P.bob = true|false    P.info()
import * as THREE from 'three';
import { damp, clamp, keyMove, padRead, moveWorld, boomLength, boomFollow, orbitDir, headBob } from './play-maths.js';

const EYE = 1.65, PIVOT = 1.55, SHOULDER = 0.42;
const isForm = t => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);

export function createPlay({ canvas, wrap, pcam, hero, W, onSwap = () => {} }) {
  const P = {
    mode: null, bob: true,
    yaw: 0, pitch: 0.28, dist: 4.6, boom: 4.6, look: 0,     // third person: yaw / pitch round the hero; first: look pitch
    pivot: new THREE.Vector3(), lastCam: new THREE.Vector3(), cameraSpeed: 0, pad: false, locked: false,
  };
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  let padRun = false, padRunWas = false, padSwapWas = false;

  // ------------------------------------------------------------------ keyboard
  addEventListener('keydown', e => {
    if (!P.mode || isForm(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyV' && !e.repeat) { onSwap(); e.preventDefault(); return; }
    if (/^(Arrow|Key[WASD]$|Space$|Shift)/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // ------------------------------------------------------------------ mouse / touch look, wheel / pinch zoom
  const fakeLock = typeof navigator !== 'undefined' && navigator.webdriver;   // pointer lock under automation leaks memory (game-standards §8)
  const touches = new Map();   // pointerId → { x, y }
  let pinch = 0;
  const lookBy = (dx, dy, k) => {
    if (P.mode === 'third') { P.yaw -= dx * k; P.pitch = clamp(P.pitch + dy * k, -0.35, 1.25); }
    else if (P.mode === 'first') { P.yaw -= dx * k; P.look = clamp(P.look - dy * k, -1.4, 1.4); }
  };
  canvas.addEventListener('pointerdown', e => {
    if (!P.mode) return;
    if (e.pointerType === 'touch' && e.isPrimary) touches.clear();     // iOS can forget a pointerup (lessons rule 30)
    if (e.pointerType === 'mouse' && P.mode === 'first' && !P.locked) {
      if (fakeLock) P.locked = true; else canvas.requestPointerLock?.()?.catch?.(() => {});
      return;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the browser no longer tracks it */ }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
  });
  canvas.addEventListener('pointermove', e => {
    if (!P.mode) return;
    if (P.locked && e.pointerType === 'mouse') { lookBy(e.movementX, e.movementY, 0.0024); return; }
    const t = touches.get(e.pointerId); if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
    if (touches.size >= 2) {        // two fingers: pinch to zoom (third person)
      const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && P.mode === 'third') P.dist = clamp(P.dist * pinch / Math.max(d, 1), 1.6, 12);
      pinch = d; return;
    }
    lookBy(dx, dy, e.pointerType === 'touch' ? 0.0062 : 0.0048);
  });
  const end = e => { touches.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('wheel', e => { if (P.mode !== 'third') return; e.preventDefault(); P.dist = clamp(P.dist * Math.exp(e.deltaY * 0.0012), 1.6, 12); }, { passive: false });
  document.addEventListener('pointerlockchange', () => { P.locked = document.pointerLockElement === canvas; });

  // ------------------------------------------------------------------ the on-screen stick (touch screens)
  const sEl = document.createElement('div');
  sEl.className = 'bs-stick'; sEl.hidden = true; sEl.setAttribute('aria-label', 'Walk: push to the edge to run');
  sEl.innerHTML = '<i class="bs-stick-ring"></i><i class="bs-stick-knob"></i>';
  wrap.appendChild(sEl);
  const knob = sEl.querySelector('.bs-stick-knob');
  let sid = null, cx = 0, cy = 0;
  const sReset = () => { sid = null; stick.x = 0; stick.y = 0; knob.style.transform = ''; };
  sEl.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    try { sEl.setPointerCapture(e.pointerId); } catch { /* gone */ }
    sid = e.pointerId; const r = sEl.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; sMove(e);
  });
  const sMove = e => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const R = Math.max(30, sEl.clientWidth * 0.36), d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick.x = dx / R; stick.y = -dy / R;
  };
  sEl.addEventListener('pointermove', sMove);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sEl.addEventListener(ev, e => { if (e.pointerId === sid) sReset(); });
  sEl.addEventListener('contextmenu', e => e.preventDefault());
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  // ------------------------------------------------------------------ switching
  P.setMode = m => {
    const was = P.mode; P.mode = m || null;
    keys.clear(); touches.clear(); sReset();
    if (document.pointerLockElement === canvas && P.mode !== 'first') document.exitPointerLock?.();
    if (P.mode !== 'first') P.locked = false;
    sEl.hidden = !(P.mode && coarse);
    hero.group.visible = P.mode !== 'first';
    pcam.near = P.mode === 'first' ? 0.1 : 0.3; pcam.updateProjectionMatrix();
    if (P.mode && !was) { P.yaw = hero.yaw; P.pitch = 0.28; P.look = -0.05; }
    if (P.mode === 'third' && was !== 'third') {
      P.pivot.set(hero.pos.x, hero.pos.y + PIVOT, hero.pos.z);
      P.boom = Math.min(P.dist, 2);      // starts close and eases out (never inside something on the first frame)
      if (was === 'first') P.pitch = clamp(-P.look * 0.8 + 0.2, -0.35, 1.2);
    }
    if (P.mode === 'first' && was === 'third') P.look = clamp(-P.pitch * 0.6, -1.2, 1.2);
  };

  // ------------------------------------------------------------------ every frame: input → hero → camera
  const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Vector3();
  P.frame = dt => {
    if (!P.mode || !hero.ready) return;
    // input
    const k = keyMove(keys);
    let fwd = k.fwd, side = k.side, run = k.run;
    const pads = navigator.getGamepads?.() || [];
    const gp = [...pads].find(p => p && p.connected);
    P.pad = !!gp;
    if (gp) {
      const p = padRead(gp.axes, gp.buttons);
      if (p.runPress && !padRunWas) padRun = !padRun;
      padRunWas = p.runPress;
      if (p.swapPress && !padSwapWas) onSwap();
      padSwapWas = p.swapPress;
      if (Math.hypot(p.fwd, p.side) > 0.05) { fwd = p.fwd; side = p.side; run = run || padRun; }
      else padRun = false;      // the run latch ends when the stick is let go
      if (p.lookX || p.lookY) { const rate = 2.4 * dt; if (P.mode === 'third') { P.yaw -= p.lookX * rate; P.pitch = clamp(P.pitch + p.lookY * rate * 0.7, -0.35, 1.25); } else { P.yaw -= p.lookX * rate; P.look = clamp(P.look - p.lookY * rate * 0.7, -1.4, 1.4); } }
    }
    if (Math.hypot(stick.x, stick.y) > 0.12) { fwd = stick.y; side = stick.x; run = Math.hypot(stick.x, stick.y) > 0.9; }
    // the hero first …
    const [dx, dz] = moveWorld(fwd, side, P.yaw);
    hero.step(dt, { dx, dz, run, face: P.mode === 'first' ? P.yaw : null });
    // … then the camera, from where he is now
    const h = hero.pos;
    if (P.mode === 'third') {
      P.pivot.x = damp(P.pivot.x, h.x, 16, dt); P.pivot.z = damp(P.pivot.z, h.z, 16, dt); P.pivot.y = damp(P.pivot.y, h.y + PIVOT, 9, dt);
      _r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
      _c.copy(P.pivot).addScaledVector(_r, SHOULDER * clamp(P.boom / 3, 0.35, 1));
      const d = orbitDir(P.yaw, P.pitch);
      const want = boomLength([_c.x, _c.y, _c.z], d, P.dist, W.plan?.colliders || [], W.groundAt, { pad: 0.3, min: 0.7 });
      P.boom = boomFollow(P.boom, want, dt, 3.5);
      // cut short by a trunk or a slope: lift the lens a little so you look over his head, not into the back of it
      const lift = clamp((1.7 - P.boom) / 1.0, 0, 1) * 0.3;
      pcam.position.set(_c.x + d[0] * P.boom, _c.y + d[1] * P.boom + lift, _c.z + d[2] * P.boom);
      // look at his shoulder — or, when the lens is lifted close behind him, a few metres ahead (the view stays level)
      _f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      pcam.lookAt(_c.x + _f.x * lift * 2, _c.y, _c.z + _f.z * lift * 2);
      hero.group.visible = P.boom > 0.55;        // only if the lens were inside his head (the 0.7 m minimum keeps it out)
    } else {
      const amt = P.bob ? clamp(hero.speed / 4, 0, 1) : 0;
      const [bs, bu] = headBob(hero.stride / 0.78 * Math.PI, amt);
      _f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); _r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
      pcam.position.set(h.x, h.y + EYE + bu, h.z).addScaledVector(_f, 0.12).addScaledVector(_r, bs);
      pcam.rotation.set(P.look, P.yaw, 0, 'YXZ');
    }
    pcam.updateMatrixWorld();
    P.cameraSpeed = dt > 0 ? pcam.position.distanceTo(P.lastCam) / dt : 0;
    P.lastCam.copy(pcam.position);
    if (P.trace) P.trace.push([dt, pcam.position.x, pcam.position.z, h.x, h.z, P.boom]);   // tests: what each frame did
  };

  /** For tests: where the camera is against the land and the colliders. */
  P.info = () => {
    const c = pcam.position, cols = W.plan?.colliders || [];
    let inside = null;
    for (const k of cols) { const d = Math.hypot(c.x - k.x, c.z - k.z); if (d < k.r && c.y < W.groundAt(k.x, k.z) + (k.h ?? 3)) inside = k.kind; }
    return { mode: P.mode, cam: [c.x, c.y, c.z], aboveGround: c.y - W.groundAt(c.x, c.z), insideCollider: inside, hero: [hero.pos.x, hero.pos.y, hero.pos.z], heroGround: hero.pos.y - W.groundAt(hero.pos.x, hero.pos.z), boom: P.boom, yaw: P.yaw, pad: P.pad, locked: P.locked };
  };
  P.hint = () => P.mode === 'third'
    ? 'WASD or arrows walk · Shift runs · drag to look round him · scroll to zoom · V for first person'
    : P.mode === 'first' ? (P.locked ? 'WASD or arrows walk · Shift runs · move the mouse to look · Esc frees the mouse · V for third person' : 'Click the picture to look with the mouse · WASD or arrows walk · Shift runs · V for third person')
      : 'Drag to turn · scroll or pinch to zoom · right-drag to pan';
  return P;
}

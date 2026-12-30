// Far Wilds — the third-person camera, made for a thumb: it sits behind and above the hero, swings slowly behind a
// running hero (so a phone player rarely has to turn it), and turns by a drag on open ground, the right stick or Q / E.
// It never goes under the ground, and (F2, lead's F1 review: in town it sat inside a market stall and the trainer was
// hidden behind the canopy) never inside a building, a stall or a trunk: the boom is swept back from the hero's
// shoulders against the town's collider boxes and the trees' trunks, comes in at once in front of the first one and
// eases back out when the view clears (Oathwild's cameraBoom idea on open ground). Talking to someone frames them.
// W / the stick's up is always "away from the camera" (screen up).
//
//   const cam = createCamera(camera, { T, phone, groundAt, solidsNear })
//   cam.update(dt, hero {x, y, z}, { moving: {x, z} | null, far })   cam.turn(dx, dy)   cam.zoom(k)   cam.snap(hero)
//   cam.frameTalk(who {x, z}, hero)   the camera behind the hero, looking at who (held for a moment)
//   cam.dirs() → { fwd: {x, z}, right: {x, z} }   cam.project(x, y, z) → { x, y, on }   cam.state
//   cam.setBoom(fn | null)   F3: a dungeon's own boom (Oathwild's cameraBoom on its walk grid) instead of the town's boxes
//   boomClear (js/client/boom.js, pure: tests) → metres the boom may reach
import * as THREE from 'three';

import { boomClear } from './boom.js';
export { boomClear };

const LOOK_UP = -1.05;            // #358: how far the view tips up (about 60 degrees: the sky, a cliff's top, a dragon)

export function createCamera(camera, { T, phone = false, groundAt, shake = null, solidsNear = null }) {
  const st = { yaw: 0, pitch: T.camPitch, dist: phone ? T.camDistancePhone : T.camDistance, zoomK: 1, held: 0, boom: null, talk: 0, far: 1 };
  const target = new THREE.Vector3(), look = new THREE.Vector3();
  const v = new THREE.Vector3();

  function dirs() {
    // the camera looks along -(sin yaw, cos yaw): forward on the ground is that
    const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
    return { fwd: { x: fx, z: fz }, right: { x: -fz, z: fx } };
  }
  function turn(dx, dy = 0) {
    st.yaw -= dx * T.lookSpeed;
    st.pitch = Math.max(LOOK_UP, Math.min(1.25, st.pitch + dy * T.lookSpeed * 0.7));
    st.held = 1.6;                                   // a hand on the camera: no swinging behind for a moment
    st.talk = 0;
  }
  function zoom(k) { st.zoomK = Math.max(0.55, Math.min(1.8, st.zoomK * k)); }
  function place(hero, dt = 0, snap = false) {
    const talkK = st.talk > 0 ? 0.62 : 1;
    // #358: looking up, the camera stays behind the hero just over the ground (it cannot go under it) and only its view
    // tips up: the boom lies flat, a little shorter, and past `flat` the look follows the tilt instead of the hero
    const up = Math.max(0, -st.pitch), lie = Math.max(0, st.pitch);
    const want = st.dist * st.zoomK * talkK * st.far * (1 - 0.35 * Math.min(1, up)), cp = Math.cos(lie), sp = Math.sin(lie);
    target.set(hero.x, hero.y + 1.5, hero.z);
    const dir = { x: Math.sin(st.yaw) * cp, y: sp, z: Math.cos(st.yaw) * cp };
    let d = want;
    if (st.boomFn || solidsNear) {
      // F3: a place with its own walls (a dungeon) answers for itself: how far the boom may go before rock or a gate
      let clear;
      if (st.boomFn) clear = st.boomFn(target, st.yaw, lie, want);
      else { const mid = want / 2, near = solidsNear(target.x + dir.x * mid, target.z + dir.z * mid, mid + 2); clear = boomClear(near.boxes, near.trunks, target, dir, want, groundAt); }
      // in at once in front of what is in the way, back out slowly as the view clears (never pops)
      if (st.boom == null || snap) st.boom = clear;
      else if (clear < st.boom) st.boom = clear;
      else st.boom += (clear - st.boom) * Math.min(1, dt * 2.2);
      d = Math.min(want, st.boom);
    }
    let cx = target.x + dir.x * d, cz = target.z + dir.z * d, cy = target.y + dir.y * d - Math.min(0.9, up * 1.6);
    const g = groundAt(cx, cz) + (up ? 0.8 - 0.25 * Math.min(1, up * 2) : 0.8);
    if (cy < g) cy = g;
    camera.position.set(cx, cy, cz);
    if (shake) camera.position.add(shake);
    if (up) { const c = Math.cos(st.pitch); look.set(camera.position.x - Math.sin(st.yaw) * c, camera.position.y - Math.sin(st.pitch), camera.position.z - Math.cos(st.yaw) * c); camera.lookAt(look); }
    else camera.lookAt(target);
  }
  function update(dt, hero, { moving = null, far = 1 } = {}) {
    // C1: a held view (tests' far pictures of a ring): the camera stays where it was put, looking where it was told
    if (st.view) { camera.position.set(...st.view.pos); camera.lookAt(...st.view.at); return; }
    st.held = Math.max(0, st.held - dt);
    st.talk = Math.max(0, st.talk - dt);
    st.far += (far - st.far) * Math.min(1, dt * 1.5);
    // swing behind a running hero, gently (none while the player holds the camera, none when running at the camera)
    if (moving && st.held <= 0 && T.camFollow > 0) {
      const want = Math.atan2(-moving.x, -moving.z);
      let d = want - st.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 2.4) st.yaw += d * Math.min(1, dt * T.camFollow * 0.35);
    }
    st.dist = phone ? T.camDistancePhone : T.camDistance;
    place(hero, dt);
  }
  function snap(hero, yaw = null) { if (yaw != null) st.yaw = yaw; place(hero, 0, true); }
  /** Talking to someone: the camera goes behind the hero, looking at them, closer in (held while the talk lasts). */
  function frameTalk(who, hero, seconds = 6) {
    st.yaw = Math.atan2(hero.x - who.x, hero.z - who.z);
    st.held = seconds; st.talk = seconds;
    place({ x: hero.x, y: hero.y ?? groundAt(hero.x, hero.z), z: hero.z }, 0, true);
  }
  // F5 (phone frame): the page's size is read on resize, not on every projection (reading innerWidth after the HUD moved
  // its plates made the browser lay the page out again, several times a frame)
  let vw = innerWidth, vh = innerHeight;
  addEventListener('resize', () => { vw = innerWidth; vh = innerHeight; });
  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    const on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    return { x: (v.x + 1) / 2 * vw, y: (1 - v.y) / 2 * vh, on };
  }
  /** F3: fn(target, yaw, pitch, want) → metres the boom may reach (a dungeon), or null for the open land again. */
  function setBoom(fn) { st.boomFn = fn || null; st.boom = null; }
  /** C1: hold the camera at pos looking at at (null lets go) */
  function hold(v) { st.view = v ? { pos: [...v.pos], at: [...v.at] } : null; }
  return { update, turn, zoom, snap, hold, frameTalk, dirs, project, setBoom, state: st };
}

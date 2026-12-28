// Far Wilds — the third-person camera, made for a thumb: it sits behind and above the hero, swings slowly behind a
// running hero (so a phone player rarely has to turn it), and turns by a drag on open ground, the right stick or Q / E.
// It never goes under the ground. W / the stick's up is always "away from the camera" (screen up).
//
//   const cam = createCamera(camera, { T, phone, groundAt })
//   cam.update(dt, hero {x, y, z}, { moving: {x, z} | null })   cam.turn(dx, dy)   cam.zoom(k)   cam.snap(hero)
//   cam.dirs() → { fwd: {x, z}, right: {x, z} }   cam.project(x, y, z) → { x, y, on }   cam.state
import * as THREE from 'three';

export function createCamera(camera, { T, phone = false, groundAt, shake = null }) {
  const st = { yaw: 0, pitch: T.camPitch, dist: phone ? T.camDistancePhone : T.camDistance, zoomK: 1, held: 0 };
  const target = new THREE.Vector3();
  const v = new THREE.Vector3();
  let first = true;

  function dirs() {
    // the camera looks along -(sin yaw, cos yaw): forward on the ground is that
    const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
    return { fwd: { x: fx, z: fz }, right: { x: -fz, z: fx } };
  }
  function turn(dx, dy = 0) {
    st.yaw -= dx * T.lookSpeed;
    st.pitch = Math.max(0.08, Math.min(1.25, st.pitch + dy * T.lookSpeed * 0.7));
    st.held = 1.6;                                   // a hand on the camera: no swinging behind for a moment
  }
  function zoom(k) { st.zoomK = Math.max(0.55, Math.min(1.8, st.zoomK * k)); }
  function place(hero) {
    const d = st.dist * st.zoomK, cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    target.set(hero.x, hero.y + 1.5, hero.z);
    let cx = hero.x + Math.sin(st.yaw) * cp * d, cz = hero.z + Math.cos(st.yaw) * cp * d, cy = target.y + sp * d;
    const g = groundAt(cx, cz) + 0.8;
    if (cy < g) cy = g;
    camera.position.set(cx, cy, cz);
    if (shake) camera.position.add(shake);
    camera.lookAt(target);
  }
  function update(dt, hero, { moving = null } = {}) {
    if (first) { first = false; }
    st.held = Math.max(0, st.held - dt);
    // swing behind a running hero, gently (none while the player holds the camera, none when running at the camera)
    if (moving && st.held <= 0 && T.camFollow > 0) {
      const want = Math.atan2(-moving.x, -moving.z);
      let d = want - st.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 2.4) st.yaw += d * Math.min(1, dt * T.camFollow * 0.35);
    }
    st.dist = phone ? T.camDistancePhone : T.camDistance;
    place(hero);
  }
  function snap(hero, yaw = null) { if (yaw != null) st.yaw = yaw; place(hero); }
  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    const on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on };
  }
  return { update, turn, zoom, snap, dirs, project, state: st };
}

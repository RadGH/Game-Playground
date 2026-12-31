// Drive Kit — the vehicle cameras.
//   chase: behind and above, on a spring (the position lags, the look leads by the velocity), turned by dragging or the
//          right stick and drifting back behind after ~2 s; never under the ground; wider with speed
//   seat:  from the rider's own head (the driver's is the hood view), looking along the vehicle; drag to look round
//
//   const cam = createDriveCamera({ THREE, camera, ground })
//   cam.mode = 'chase' | 'seat';  cam.toggle()
//   cam.update(dt, veh, { seatPos, look: [dx, dy] px, zoom })      (veh.pose / veh.state from Drive Kit)
import { rotate } from './drive.js';

export function createDriveCamera({ THREE, camera, ground, fov = 60 }) {
  const S = { mode: 'chase', yawOff: 0, pitch: 0.34, dist: 0, idle: 0, lookYaw: 0, lookPitch: 0 };
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), want = new THREE.Vector3(), q = new THREE.Quaternion();
  // scratch, so a frame makes no new objects of its own
  const lookQ = new THREE.Quaternion(), lookE = new THREE.Euler(), eye = [0, 0, 0];
  const FWD = [0, 0, 1], NO_SEAT = { at: [0, 0, 0], role: 'passenger' };
  let first = true;
  function heading(veh) {
    const P = veh.pose, f = rotate(P.quat, FWD);
    const v = veh.state.vel, sp = Math.hypot(v[0], v[2]);
    let yaw = Math.atan2(f[0], f[2]);
    if (sp > 3 && veh.state.forward < -1) yaw += Math.PI;   // reversing fast: the camera looks back the way it goes
    return yaw;
  }
  const api = {
    get mode() { return S.mode; }, set mode(m) { S.mode = m; first = true; S.lookYaw = S.lookPitch = 0; },
    toggle() { api.mode = S.mode === 'chase' ? 'seat' : 'chase'; return S.mode; },
    snap() { first = true; },
    update(dt, veh, { seatPos = null, seat = null, look = [0, 0], zoom = 0 } = {}) {
      const P = veh.pose, dims = veh.spec.dims;
      if (S.mode === 'seat' && seatPos) {
        S.lookYaw = Math.max(-2.4, Math.min(2.4, S.lookYaw - look[0] * 0.004));
        S.lookPitch = Math.max(-0.9, Math.min(0.7, S.lookPitch - look[1] * 0.003));
        // the driver: a hood view on the middle line just over the dash (an open buggy's posts stay at the edges);
        // a passenger: their own eyes
        const s = seat || NO_SEAT;
        if (s.role === 'driver') { eye[0] = 0; eye[1] = s.at[1] + 0.76; eye[2] = s.at[2] + 0.5; }
        else { eye[0] = s.at[0]; eye[1] = s.at[1] + 0.74; eye[2] = s.at[2] + 0.12; }
        const e = rotate(P.quat, eye);
        camera.position.set(P.pos[0] + e[0], P.pos[1] + e[1], P.pos[2] + e[2]);
        q.set(...P.quat);
        camera.quaternion.copy(q).multiply(lookQ.setFromEuler(lookE.set(S.lookPitch, Math.PI + S.lookYaw, 0, 'YXZ')));
        camera.fov = fov + 6; camera.near = 0.08; camera.updateProjectionMatrix();
        return;
      }
      // chase
      if (look[0] || look[1]) { S.yawOff -= look[0] * 0.005; S.pitch = Math.max(-0.1, Math.min(1.2, S.pitch + look[1] * 0.003)); S.idle = 0; }
      else { S.idle += dt; if (S.idle > 2) S.yawOff *= Math.exp(-dt * 1.5); }
      if (zoom) S.dist = Math.max(-3, Math.min(14, S.dist + zoom * 0.8));
      const back = Math.max(dims.length * 1.6 + 1.2, 6) + S.dist, up = dims.height * 0.75 + 1.1;
      const yaw = heading(veh) + S.yawOff;
      tgt.set(P.pos[0], P.pos[1] + dims.height * 0.62, P.pos[2]);
      const v = veh.state.vel;
      tgt.x += v[0] * 0.15; tgt.z += v[2] * 0.15;
      want.set(tgt.x - Math.sin(yaw) * back * Math.cos(S.pitch * 0.5), tgt.y + up * (0.6 + S.pitch * 1.4), tgt.z - Math.cos(yaw) * back * Math.cos(S.pitch * 0.5));
      if (first) { pos.copy(want); first = false; }
      const k = 1 - Math.exp(-dt * 6);
      pos.lerp(want, k);
      const g = ground.heightAt(pos.x, pos.z) + 0.7;
      if (pos.y < g) pos.y = g;
      camera.position.copy(pos);
      camera.lookAt(tgt);
      const sp = Math.hypot(v[0], v[2]);
      camera.fov = fov + Math.min(10, sp * 0.3); camera.near = 0.2; camera.updateProjectionMatrix();
    },
  };
  return api;
}

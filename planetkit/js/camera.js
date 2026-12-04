// Planet Kit — the free-flight camera. Its position is kept in full precision (metres from the planet's centre); the
// three.js camera itself never moves from 0,0,0 — only turns (the world is drawn around it).
//
// Heading 0 = north, pitch 0 = level with the local horizon, −90° = straight down. Speed follows height (walking pace
// near the ground, hundreds of km a second in orbit), so one set of keys works from 2 m to 30,000 km.
import * as THREE from 'three';

export const MIN_ALT = 1.6, MAX_ALT = 3.0e7;

export function createFlyCam({ gen, camera }) {
  const R = gen.R;
  const s = { pos: [0, 0, R + 1000], heading: 0, pitch: -0.2, ground: 0, alt: 1000 };
  const groundAt = (x, y, z) => { const l = Math.hypot(x, y, z); return gen.heightAt([x / l, y / l, z / l], 0.5); };

  /** The local frame at a position: up, north, east (unit vectors). */
  function frame(p = s.pos) {
    const l = Math.hypot(p[0], p[1], p[2]);
    const up = [p[0] / l, p[1] / l, p[2] / l];
    let nx = -up[1] * up[0], ny = 1 - up[1] * up[1], nz = -up[1] * up[2];        // (0,1,0) minus its "up" part
    let nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-6) { nx = 0; ny = 0; nz = up[1] > 0 ? -1 : 1; nl = 1; }          // at a pole
    const north = [nx / nl, ny / nl, nz / nl];
    const east = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]];
    return { up, north, east };
  }

  /** Put the camera over a direction (unit), at a height above the ground. */
  function place(dir, alt) {
    const g = Math.max(0, gen.heightAt(dir, 0.5));
    const r = R + g + alt;
    s.pos = [dir[0] * r, dir[1] * r, dir[2] * r];
    clampGround();
  }
  function clampGround() {
    const l = Math.hypot(...s.pos);
    s.ground = Math.max(0, groundAt(...s.pos));
    const min = R + s.ground + MIN_ALT;
    if (l < min) s.pos = s.pos.map(v => v / l * min);
    s.alt = Math.hypot(...s.pos) - R - s.ground;
  }
  /** Set the height above the ground, keeping the spot under you. */
  function setAlt(alt) {
    alt = Math.min(MAX_ALT, Math.max(MIN_ALT, alt));
    const l = Math.hypot(...s.pos);
    const dir = s.pos.map(v => v / l);
    s.ground = Math.max(0, gen.heightAt(dir, 0.5));
    const r = R + s.ground + alt;
    s.pos = dir.map(v => v * r);
    s.alt = alt;
  }
  /** Move along the ground: fwd / right in metres (heading-relative); keeps the height above the ground. */
  function travel(fwd, right) {
    const { up, north, east } = frame();
    const ch = Math.cos(s.heading), sh = Math.sin(s.heading);
    const f = [north[0] * ch + east[0] * sh, north[1] * ch + east[1] * sh, north[2] * ch + east[2] * sh];
    const rt = [east[0] * ch - north[0] * sh, east[1] * ch - north[1] * sh, east[2] * ch - north[2] * sh];
    const l = Math.hypot(...s.pos), alt = s.alt;
    // move along the sphere (angle = distance / radius), then turn the heading so it stays "the same way"
    const dx = fwd * f[0] + right * rt[0], dy = fwd * f[1] + right * rt[1], dz = fwd * f[2] + right * rt[2];
    const np = [s.pos[0] + dx, s.pos[1] + dy, s.pos[2] + dz];
    const nl = Math.hypot(...np);
    const dir = np.map(v => v / nl);
    // keep heading: the old forward direction, seen from the new spot
    const nf = frame([dir[0] * l, dir[1] * l, dir[2] * l]);
    const fdotUp = f[0] * nf.up[0] + f[1] * nf.up[1] + f[2] * nf.up[2];
    const ff = [f[0] - nf.up[0] * fdotUp, f[1] - nf.up[1] * fdotUp, f[2] - nf.up[2] * fdotUp];
    const hn = ff[0] * nf.north[0] + ff[1] * nf.north[1] + ff[2] * nf.north[2], he = ff[0] * nf.east[0] + ff[1] * nf.east[1] + ff[2] * nf.east[2];
    if (Math.hypot(hn, he) > 1e-9 && fwd !== 0) s.heading = Math.atan2(he, hn);
    s.pos = dir.map(v => v * l);
    setAlt(alt);
  }
  /** The view direction (unit, world axes). */
  function look() {
    const { up, north, east } = frame();
    const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), ch = Math.cos(s.heading), sh = Math.sin(s.heading);
    return [0, 1, 2].map(k => cp * (ch * north[k] + sh * east[k]) + sp * up[k]);
  }
  const _m = new THREE.Matrix4(), _o = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3();
  /** Turn the three.js camera (it stays at the origin). */
  function apply() {
    const { up } = frame();
    const d = look();
    _t.set(d[0], d[1], d[2]); _u.set(up[0], up[1], up[2]);
    _m.lookAt(_o, _t, _u);
    camera.quaternion.setFromRotationMatrix(_m);
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld(true);
  }
  return { state: s, frame, place, setAlt, travel, look, apply, clampGround, R };
}

// Larkfield — the fixed orthographic camera (PLAN §5.3, Lead L1). It never turns: it looks north, pitched down
// `cam.pitch` degrees, so W / up on the stick is up the screen (game-standards §1). Zoom comes in steps — Near / Normal /
// Far, and Drive (automatic in a vehicle) — measured as ground metres across the screen's short side, eased over ~0.35 s.
// The target is the DRAWN position (rule 51) plus an eased look-ahead; then the camera stands on whole pixel cells and
// the pixel pass slides the picture by the leftover (view-maths snapSlide, Splat Town's fix).
//
//   const cam = createCamera({ tune })            tune(key) → number (data/tuning.json through shared/tune.js) or a plain object
//   cam.setZoom('near' | 'normal' | 'far') · cam.zoomStep(+1 | −1) · cam.driving = true / false
//   cam.update(dt, drawnPos, velocity, layout) → snap { er, eu, sr, su, sub, pos, cell }   once a frame, after moving everyone
//   cam.camera (THREE.OrthographicCamera) · cam.basis · cam.snap · cam.zoomId
//   cam.screenOf([x, y, z]) → [cssX, cssY]   ·   cam.groundAt(cssX, cssY, heightAt?) → [x, y, z]   (picking, overlays)
import * as THREE from 'three';
import { basis, cellMetres, createFollow, createZoom, snapSlide, zoomMetres, ZOOMS, screenOfWorld, worldRayOfScreen, rayPlaneY } from './view-maths.js';

const DIST = 160;      // metres from what the camera looks at, back along VIEW (ortho: only the near / far planes care)

export function createCamera({ tune = {} } = {}) {
  const T = k => (typeof tune === 'function' ? tune(k) : tune[k]);
  const pitch = T('cam.pitch') ?? 50;
  const b = basis(pitch);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DIST * 2 + 200);
  const VIEW = new THREE.Vector3(...b.VIEW);
  const follow = createFollow({ lookAhead: T('cam.lookAhead') ?? 2.5, k: T('cam.ease') ?? 4 });
  let zoomId = 'normal';
  const zoom = createZoom(zoomMetres(T, zoomId));
  let snap = null, layout = null, lastCell = 0, drivingNow = false, driveExtra = -2;
  const look = new THREE.Vector3();

  const api = {
    camera, basis: b,
    get snap() { return snap; }, get zoomId() { return zoomId; }, get zoomMetres() { return zoom.value; },
    get follow() { return follow; },
    get driving() { return drivingNow; },
    set driving(v) { drivingNow = !!v; zoom.set(zoomMetres(T, drivingNow ? 'drive' : zoomId) + (drivingNow ? driveExtra : 0)); },
    /** Drive zoom eases out with speed (PLAN §5.3: 30–34 m): `cam.zoomDrive` at a standstill, +4 m at 15 m/s and over */
    set driveSpeed(sp) { driveExtra = Math.min(1, Math.abs(sp || 0) / 15) * 4 - 2; },
    setZoom(id, now = false) { if (!ZOOMS.includes(id)) return; zoomId = id; if (!drivingNow) zoom.set(zoomMetres(T, id), now); },
    zoomStep(d) { api.setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoomId) + Math.sign(d)))]); return zoomId; },
    /** Jump straight to a spot (loading, a teleport to bed): no easing. */
    jump(p) { follow.reset(p); },
    update(dt, p, v = [0, 0, 0], lay) {
      layout = lay;
      zoom.step(dt);
      const t = follow.step(dt, p, v, { lookAhead: drivingNow ? (T('cam.lookAheadDrive') ?? 9) : (T('cam.lookAhead') ?? 2.5), speedRef: drivingNow ? 20 : 4.5 });
      // phone portrait: the short side is the width, so the same metres leave the farmer small on a tall screen — come closer
      const tall = lay && lay.lowH > lay.lowW * 1.15;
      const cell = cellMetres(zoom.value * (tall ? (T('cam.portraitZoom') ?? 0.72) : 1), lay, pitch);
      snap = snapSlide(t, b, cell);
      // one cell wider each side than the screen: the screen pass slides inside that margin
      if (cell !== lastCell || camera.userData.lw !== lay.lowW || camera.userData.lh !== lay.lowH) {
        camera.left = -(lay.lowW / 2 + 1) * cell; camera.right = (lay.lowW / 2 + 1) * cell;
        camera.top = (lay.lowH / 2 + 1) * cell; camera.bottom = -(lay.lowH / 2 + 1) * cell;
        camera.updateProjectionMatrix();
        lastCell = cell; camera.userData.lw = lay.lowW; camera.userData.lh = lay.lowH;
      }
      look.set(...snap.pos);
      camera.position.copy(look).addScaledVector(VIEW, DIST);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      return snap;
    },
    screenOf(p) { return snap && layout ? screenOfWorld(p, snap, b, layout) : [0, 0]; },
    /** The ground under a CSS pixel: walks the ray down to the height field (a few steps; flat ground needs one). */
    groundAt(x, y, heightAt = () => 0) {
      if (!snap || !layout) return null;
      const ray = worldRayOfScreen(x, y, snap, b, layout);
      let h = heightAt(snap.pos[0], snap.pos[2]), q = rayPlaneY(ray, h);
      for (let i = 0; i < 4; i++) { h = heightAt(q[0], q[2]); q = rayPlaneY(ray, h); }
      return q;
    },
  };
  return api;
}

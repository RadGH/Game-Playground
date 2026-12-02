// Fauna Kit — a rider on a four-legged mount (three.js). The rider sits ON the saddle bone: it rises and falls with
// the mount's stride, tips with it up and down a slope, leans with it into a bend, and never drifts off the saddle.
//
// Why (herd + mount check, 2026-12-01): Oathwild seats its rider at a fixed spot on the actor (art.json mount.seat
// scaled by 0.98 / 0.4) while the horse under it bobs, tips on slopes and crouches on the gait — the rider floated
// above the saddle going uphill, sank into it going down and sat 0.22 m ahead of the measured seat.
//
//   import { attachRider } from '<playground>/faunakit/js/rider.js';
//   const seat = attachRider(horse.group, rider.group, { saddle: RIGS.models.horse_fal.saddle });   // horse in its rest pose
//   every frame, AFTER the gait:  horse.update(dt, …); seat.update();
//   seat.detach()  — the rider goes back where it was
//
// `saddle` = { bone: 'spine_2', seat: [x right, y up, z forward] metres from the mount's origin at its rest pose }
// (data/rigs.json rows of mounts carry one). No seat: measured from the mesh — the top of the back over the bone.
// The rider may hang anywhere in the scene (its own group, a sibling of the mount): it is placed in its parent's space.
// Its sitting point (`pelvis`, in the rider's own units) lands on the seat; no pelvis given: a bone named like
// pelvis / hips is measured once, else the rider's origin; it rides `sit` metres (default 0.1) above the saddle's surface. `follow` (0..1, default 0.85) = how much of the mount's
// pitch and roll the rider takes (a rider keeps a little more upright than the horse's back).
import * as THREE from 'three';
import { findBone } from './gait.js';

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const ID = new THREE.Quaternion(), _e = new THREE.Euler();

/**
 * The seat measured from the mesh — metres from the mount's origin, mount axes. The top line of the back is traced from
 * the hips bone to the neck bone; the seat is its lowest point in the middle half (a saddle's dip between pommel and
 * cantle, a bare back's dip behind the withers), the flattest-and-most-central one when the back is level. Measured on
 * the model as it is set up, so it is right whatever the game did to the model's origin (centred, scaled, turned).
 * No hips / neck bone: straight above the middle of the saddle bone.
 */
export function measureSeat(mount, boneName = 'spine_2', { from = 'hips', to = 'neck' } = {}) {
  const bone = findBone(mount, boneName); if (!bone) return null;
  mount.updateMatrixWorld(true);
  const inv = _m.copy(mount.matrixWorld).invert();
  mount.getWorldScale(_s);
  const at = o => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const b = bone.getWorldPosition(new THREE.Vector3()); const next = bone.children.find(c => c.isBone); if (next) b.lerp(next.getWorldPosition(_p), 0.5); b.applyMatrix4(inv);
  const h = findBone(mount, from), n = findBone(mount, to);
  const z0 = h && n ? at(h).z : b.z, z1 = h && n ? at(n).z : b.z;
  let size = 0;
  mount.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) { o.geometry.computeBoundingBox(); size = Math.max(size, o.geometry.boundingBox.getSize(_v).length() * o.matrixWorld.getMaxScaleOnAxis() / _s.y); } });
  const reach = Math.max(0.05, size * 0.06), BINS = 16, tops = new Array(BINS).fill(-Infinity);
  const span = z1 - z0, cx = b.x;
  let single = -Infinity;
  mount.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const P = o.geometry.attributes.position, M = _m2.multiplyMatrices(inv, o.matrixWorld), skin = o.isSkinnedMesh && o.skeleton && o.getVertexPosition;
    if (skin) o.skeleton.update();
    for (let i = 0; i < P.count; i++) {
      if (skin) o.getVertexPosition(i, _v).applyMatrix4(M); else _v.fromBufferAttribute(P, i).applyMatrix4(M);   // skinned: where it is drawn
      if (Math.abs(_v.x - cx) > reach) continue;
      if (Math.abs(span) > 1e-6) { const k = Math.floor((_v.z - z0) / span * BINS); if (k >= 0 && k < BINS && _v.y > tops[k]) tops[k] = _v.y; }
      if (Math.hypot(_v.x - b.x, _v.z - b.z) < reach && _v.y > single) single = _v.y;
    }
  });
  // the middle half of the back: the lowest top (ties within 1 % of the size → the most central). A bin far below the
  // back's typical top has only a strap or a flap in it (a sparse mesh), not the back: skipped.
  const seen = tops.filter(Number.isFinite).sort((p, q) => p - q), typical = seen[Math.floor(seen.length / 2)] ?? 0;
  for (let k = 0; k < BINS; k++) if (tops[k] < typical - size * 0.12) tops[k] = -Infinity;
  mount.userData.backLine = { z0, z1, tops: [...tops] };   // for checks
  let best = -1;
  for (let k = Math.floor(BINS * 0.25); k < Math.ceil(BINS * 0.75); k++) {
    if (!Number.isFinite(tops[k])) continue;
    if (best < 0 || tops[k] < tops[best] - size * 0.01 || (Math.abs(tops[k] - tops[best]) <= size * 0.01 && Math.abs(k + 0.5 - BINS / 2) < Math.abs(best + 0.5 - BINS / 2))) best = k;
  }
  if (best < 0) return [b.x * _s.x, (Number.isFinite(single) ? single : b.y) * _s.y, b.z * _s.z];
  return [cx * _s.x, tops[best] * _s.y, (z0 + (best + 0.5) / BINS * span) * _s.z];
}

function pelvisOf(rider) {
  let found = null;
  rider.traverse(o => { if (!found && o.isBone && /^(pelvis|hips?|mixamorig:?hips)$/i.test(o.name)) found = o; });
  if (!found) return null;
  rider.updateMatrixWorld(true);
  return found.getWorldPosition(new THREE.Vector3()).applyMatrix4(_m.copy(rider.matrixWorld).invert()).toArray();
}

export function attachRider(mount, rider, { saddle = {}, pelvis = null, follow = 0.85, sit = 0.1 } = {}) {
  const boneName = saddle.bone || 'spine_2';
  const bone = findBone(mount, boneName);
  const seat = saddle.seat || measureSeat(mount, boneName) || [0, 1, 0];
  const pel = pelvis || pelvisOf(rider) || [0, 0, 0];
  const restPos = rider.position.clone(), restQ = rider.quaternion.clone();
  // the seat in the bone's own space, taken in the mount's rest pose: from then on it rides on the bone
  mount.updateMatrixWorld(true);
  mount.getWorldScale(_s);
  const seatLocal = new THREE.Vector3(seat[0] / _s.x, (seat[1] + sit) / _s.y, seat[2] / _s.z);   // the pelvis bone rides `sit` m above the saddle's surface
  const boneInMount = new THREE.Matrix4(), seatInBone = new THREE.Vector3(), boneRestQ = new THREE.Quaternion();
  const mountInv = new THREE.Matrix4();
  const boneMat = () => { mountInv.copy(mount.matrixWorld).invert(); return boneInMount.multiplyMatrices(mountInv, bone.matrixWorld); };
  if (bone) { boneMat(); seatInBone.copy(seatLocal).applyMatrix4(_m.copy(boneInMount).invert()); boneRestQ.setFromRotationMatrix(_m2.extractRotation(boneInMount)).normalize(); }
  const world = new THREE.Vector3(), tilt = new THREE.Quaternion();
  const api = {
    bone, seat, pelvis: pel,
    /** The seat point now (world), and how the mount's back is tipped from its rest (mount space). */
    get seatWorld() { return world; }, get tilt() { return tilt; },
    update() {
      mount.updateMatrixWorld(true);
      if (bone) {
        boneMat();
        _p.copy(seatInBone).applyMatrix4(boneInMount);                       // the seat where the bone has carried it (mount space)
        _q.setFromRotationMatrix(_m2.extractRotation(boneInMount)).normalize();
        tilt.copy(_q).multiply(_q2.copy(boneRestQ).invert());               // the bone's turn since rest, in mount space
        // keep only pitch and roll (the rider faces where the mount goes; a spine bending into a turn shouldn't twist it)
        _e.setFromQuaternion(tilt, 'YXZ'); _e.y = 0; tilt.setFromEuler(_e);
        tilt.slerp(ID, 1 - follow);
      } else { _p.copy(seatLocal); tilt.identity(); }
      world.copy(_p).applyMatrix4(mount.matrixWorld);
      // rider orientation: the mount's, tipped by the back; then its sitting point onto the seat
      mount.getWorldQuaternion(_q); _q.multiply(tilt);
      const parent = rider.parent;
      if (parent) { parent.updateMatrixWorld(true); parent.getWorldQuaternion(_q2); rider.quaternion.copy(_q2.invert().multiply(_q)); }
      else rider.quaternion.copy(_q);
      rider.updateMatrix();
      rider.getWorldScale(_s);
      // where the pelvis would be with the rider's origin at 0 (rider rotation + scale applied), in world terms
      _v.set(pel[0], pel[1], pel[2]).multiply(_s).applyQuaternion(_q);
      _p.copy(world).sub(_v);
      if (parent) parent.worldToLocal(_p);
      rider.position.copy(_p);
      rider.updateMatrixWorld(true);
      return api;
    },
    detach() { rider.position.copy(restPos); rider.quaternion.copy(restQ); rider.updateMatrixWorld(true); },
  };
  return api;
}

// Drive Kit — Tabard people in the seats. The driver plays the library's Driving_Loop, passengers Sitting_Idle_Loop,
// each blended in (no get-in clip exists yet); every frame, after the clip has posed the body, its pelvis is pinned to
// the seat's hip point (Vehicle Kit `seats[i].at`) so it rides the bouncing chassis exactly (Fauna Kit attachRider's
// idea, for a car seat).
//
//   seatRider(tabard, group)          → a seat pin for any Tabard body (the walker's hero or a passenger)
//   pin.sit(pose)                     'drive' | 'sit' — plays the clip (0.4 s blend)
//   pin.place(seatPos, quat, dt, feet?) updates the clip (dt) then puts the pelvis on seatPos, facing the vehicle's way;
//                                     feet = [left, right] soles (world): R6 bends each leg (two-bone IK, knees forward
//                                     and up) so the feet rest there — the sitting clips are for a chair, and these
//                                     vehicles' seats are 10–15 cm over the floor: the feet went through it
//   createPassenger({ THREE, seed, quality }) → { ready, group, tabard, dispose }   a dressed townsperson for a seat
export const SIT_CLIP = { drive: 'Driving_Loop', sit: 'Sitting_Idle_Loop', pedal: 'Sitting_Idle_Loop', stand: 'Idle_Loop', row: 'Sitting_Idle_Loop', paddle: 'Sitting_Idle_Loop' };
const TABARD = '../../avatar-3d/tabard/js/';

/** R6: how high the ankle (the foot bone) stands over the sole, metres. */
export const ANKLE_H = 0.125;

/**
 * Two-bone IK: turn `upper` and `lower` (world swing only, the clip's twist kept) so `end` lands on `target`, the
 * middle joint bending toward `pole`; `end` keeps the world turn it had (a foot stays as the clip held it).
 * Pure three.js on any skeleton; returns how far the end still is from the target (0 when it reaches).
 */
export function twoBoneIK(THREE, upper, lower, end, target, pole) {
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  const wp = b => b.getWorldPosition(V());
  const endQ = end.getWorldQuaternion(Q());
  const a = wp(upper), l1 = a.distanceTo(wp(lower)), l2 = wp(lower).distanceTo(wp(end));
  const toT = target.clone().sub(a), dist = toT.length();
  const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, dist));
  const dir = toT.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const side = pole.clone().sub(a); side.sub(dir.clone().multiplyScalar(side.dot(dir)));
  if (side.lengthSq() < 1e-8) side.set(0, 1, 0); side.normalize();
  const knee = a.clone().addScaledVector(dir, x).addScaledVector(side, h), ankle = a.clone().addScaledVector(dir, d);
  const aim = (bone, child, to) => {
    const p = wp(bone), from = wp(child).sub(p).normalize(), want = to.clone().sub(p).normalize();
    const dq = Q().setFromUnitVectors(from, want), bq = bone.getWorldQuaternion(Q()), pq = bone.parent.getWorldQuaternion(Q()).invert();
    bone.quaternion.copy(pq.multiply(dq.multiply(bq)));
    bone.updateMatrixWorld(true);
  };
  aim(upper, lower, knee);
  aim(lower, end, ankle);
  end.quaternion.copy(end.parent.getWorldQuaternion(Q()).invert().multiply(endQ));
  end.updateMatrixWorld(true);
  return wp(end).distanceTo(target);
}

export function seatRider(THREE, tabard, group) {
  const pel = tabard.bones.pelvis || Object.values(tabard.bones).find(b => /pelvis|hips/i.test(b.name));
  const inv = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion();
  const B = tabard.bones, legs = [['thigh_l', 'calf_l', 'foot_l'], ['thigh_r', 'calf_r', 'foot_r']].map(n => n.map(k => B[k]));
  const hasLegs = legs.every(l => l.every(Boolean));
  // F4 (craft): the arms reach for the oars / paddle / handlebar (two-bone IK on the arms, elbows out and down), the back
  // leans with the stroke; a standing rider (raft, sled) stands on the feet points (the pelvis over the seat point)
  const arms = [['upperarm_l', 'lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r', 'hand_r']].map(n => n.map(k => B[k]));
  const hasArms = arms.every(l => l.every(Boolean)), spine = B.spine_01 || null;
  const right = new THREE.Vector3(), sh = new THREE.Vector3();
  const tgt = new THREE.Vector3(), pole = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3();
  let pose = null;
  // R6: a weapon sheathed at the hip hangs point-down from the pelvis — seated, it stuck through the floor under the
  // jeep. Hidden while seated (weapons on the back stay: they clear the seat back).
  let hidden = [];
  const hideHip = on => {
    for (const o of hidden) o.visible = true;
    hidden = [];
    if (!on) return;
    tabard.group.traverse(o => { if (o.userData?.held && o.parent === pel && o.visible) { o.visible = false; hidden.push(o); } });
  };
  return {
    sit(p = 'sit', fade = 0.4) { hideHip(true); if (p === pose) return; pose = p; tabard.play(SIT_CLIP[p] || SIT_CLIP.sit, fade); },
    get pose() { return pose; },
    stand() { pose = null; hideHip(false); },
    place(seatPos, quat, dt = 0, feet = null, crew = null) {
      if (dt) tabard.update(dt);
      q.set(quat[0], quat[1], quat[2], quat[3]);
      group.quaternion.copy(q);
      group.position.set(0, 0, 0);
      group.updateMatrixWorld(true);
      // the pelvis in the group's own frame (the clip moves it), then the group placed so it lands on the seat
      v.setFromMatrixPosition(pel.matrixWorld).applyMatrix4(inv.copy(group.matrixWorld).invert());
      v.applyQuaternion(q);
      if (pose === 'stand' && feet && hasLegs) {
        // standing: the lowest foot bone at the feet points' height (+ the ankle), the pelvis over the seat point
        let fy = Infinity; for (const l of legs) fy = Math.min(fy, l[2].getWorldPosition(tgt).applyMatrix4(inv).y);
        const floor = Math.min(feet[0][1], feet[1][1]) + ANKLE_H, dy = floor - fy;
        group.position.set(seatPos[0] - v.x, 0, seatPos[2] - v.z); group.position.y = dy;
      } else group.position.set(seatPos[0] - v.x, seatPos[1] - v.y, seatPos[2] - v.z);
      group.updateMatrixWorld(true);
      if (crew?.lean && spine) { right.set(-1, 0, 0).applyQuaternion(q); spine.rotateOnWorldAxis(right, crew.lean); spine.updateMatrixWorld(true); }
      if (feet && hasLegs) {
        fwd.set(0, 0, 1).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q);
        legs.forEach(([th, ca, ft], k) => {
          const f = feet[k]; if (!f) return;
          tgt.set(f[0], f[1], f[2]).addScaledVector(up, ANKLE_H);
          // the knee bends forward and up, a little out to its own side
          th.getWorldPosition(pole).addScaledVector(fwd, 1).addScaledVector(up, 1.2);
          twoBoneIK(THREE, th, ca, ft, tgt, pole);
        });
      }
      if (crew?.hands && hasArms) {
        fwd.set(0, 0, 1).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); right.set(-1, 0, 0).applyQuaternion(q);
        arms.forEach(([ua, la, hd], k) => {
          const h = crew.hands[k]; if (!h) return;
          tgt.set(h[0], h[1], h[2]);
          // the elbow bends out to its own side and down a little
          ua.getWorldPosition(sh); pole.copy(sh).addScaledVector(right, k ? 0.6 : -0.6).addScaledVector(up, -0.5).addScaledVector(fwd, -0.2);
          twoBoneIK(THREE, ua, la, hd, tgt, pole);
        });
      }
    },
  };
}

/** A townsperson dressed by trade (Tabard trades), for a passenger seat. */
export function createPassenger({ THREE, seed = 1, quality = 'low' }) {
  const out = { group: new THREE.Group(), tabard: null, pin: null };
  out.group.name = 'drive passenger';
  out.ready = (async () => {
    const [tb, trades] = await Promise.all([import(TABARD + 'tabard.js'), import(TABARD + 'trades.js')]);
    const [W, D] = await Promise.all([trades.loadTrades(), tb.loadTabardData()]);
    const p = { id: 'rider-' + seed, role: 'villager', seed: trades.hashOf('drivekit-rider', seed) };
    const body = trades.hashOf(p.seed, 'body') % 2 ? 'female' : 'male';
    const d = trades.dressFor(p, W, D.items, { sex: body, tools: false });
    const t = await tb.createTabard({ body, items: d.items, clip: 'idle', texSize: quality === 'high' ? 'auto' : 512, clothDetail: 'low' });
    t.sheathe?.(true);
    t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    out.group.add(t.group);
    out.tabard = t;
    out.pin = seatRider(THREE, t, out.group);
    return out;
  })();
  out.dispose = () => { out.group.parent?.remove(out.group); out.tabard?.dispose(); };
  return out;
}

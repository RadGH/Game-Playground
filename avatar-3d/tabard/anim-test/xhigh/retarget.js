// Tabard anim test (xhigh): Chibi 2.6 weapon clips retargeted onto Tabard's 65-bone bodies, plus a new grounded run.
//
//   import { addAnimTestClips } from './retarget.js';
//   const t = await createTabard({ body: 'male', items: [...] });
//   const kit = await addAnimTestClips(t);          // builds this body's clips once (cached per body)
//   kit.play('xh_twohand'); … t.update(dt)          // or t.play('xh_twohand') — play() is wrapped
//
// Clips: xh_twohand (Chibi `twinSlam`, the two-hander attack: one great weapon in both hands), xh_dual (Chibi
// `dualCross`), xh_dual_r / xh_dual_l (`dualSlashR` / `dualSlashL`), xh_bow (Chibi `shoot`, re-timed: draw, hold,
// release), xh_run (new: a grounded run — short strides, low feet, hip bob, arm pump). The library run is untouched.
//
// How a Chibi frame becomes a Tabard frame (buildFrame):
//   1. Sample Chibi's own baked clip (chibi2-motion.js createClips: keyframes + follow-through) on a Chibi 2.6 rig.
//      Every Chibi bone rests at identity, so a bone's world rotation IS its turn away from rest.
//   2. Mirror it: Chibi's "R" arm sits at +X, which is the character's anatomical LEFT (eyeL is at -X, the face at +Z).
//      Tabard's hand_r is at -X. Mirroring through x = 0 (quaternion (x,-y,-z,w), vector x -> -x) makes the Chibi
//      weapon arm Tabard's right arm and keeps every clip's handedness sensible (stance: weapon-side foot back).
//   3. Re-pose: Tabard bone world = (mirrored Chibi world turn) × T0, where T0 is the Tabard bone in Chibi's rest pose
//      (arms hanging, palms in, thumbs forward: Tabard's T-pose arms turned down 90° about the forward axis; every
//      other bone at its own rest). The chest turn is spread over spine_01..03, the head turn over neck_01 + Head.
//   4. Proportions: hip moves are scaled by leg length; feet are PLANTED with leg IK (Chibi's hip twist would slide
//      them); the hips drop when a leg cannot reach. Torso / head / leg turns are toned down per clip (`tone`).
//   5. Weapons: the weapon direction and edge come from Chibi's grip bone; the hand turns so the Tabard prop (on its
//      real socket in models/props/sockets.json) points there. A fist can only tilt a handle so far against the
//      forearm (wrist deviation), so the angle is held inside a range and the rest is reported as aim error; the turn
//      about the forearm goes into the forearm (pronation), not the wrist. Edges: a double-edged blade may use either.
//   6. Two hands on one weapon: the left hand is the right hand mirrored through the blade's plane, 10 cm down the
//      handle, reached with two-bone IK. Bow: the bow arm reaches so the arrow line runs through an anchor on the
//      cheek; the draw hand IKs onto that line at Chibi's draw fraction.
import * as THREE from 'three';
import { createClips, CHIBI2_CLIP_SECONDS } from '../../../js/chibi2-motion.js';
import '../../../js/chibi2-motion-dual.js';
import { CHIBI2_DUAL_SECONDS } from '../../../js/chibi2-motion-dual.js';
import { createRig } from '../../../js/chibi2-geometry.js';
import { applyBody26 } from '../../../js/chibi26-body.js';
import { holdFor } from '../../../js/chibi2-weapon-ids.js';
import { blendTo } from '../../../js/anim-blend.js';

const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const I = new THREE.Quaternion();
const ss = (u, a, b) => THREE.MathUtils.smoothstep(u, a, b);
const clamp = THREE.MathUtils.clamp;
const mq = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);         // mirror a rotation through x = 0
const mv = v => V(-v.x, v.y, v.z);
const qmul = (...qs) => qs.reduce((a, b) => a.multiply(b), new THREE.Quaternion());
const slerpI = (q, k) => new THREE.Quaternion().slerp(q, k);          // k of the way from identity to q
const fromTo = (a, b) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const axisAngle = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax.clone().normalize(), a);
/** A rotation whose Y axis is y exactly and whose X axis is as close to x as allowed. */
function basisXY(x, y) {
  const Y = y.clone().normalize(), X = x.clone().addScaledVector(Y, -x.dot(Y)).normalize(), Z = V().crossVectors(X, Y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
/** Twist angle of q about unit axis a (swing-twist split). */
function twistAbout(q, a) {
  const p = V(q.x, q.y, q.z).projectOnVector(a);
  const t = new THREE.Quaternion(p.x, p.y, p.z, q.w).normalize();
  const ang = 2 * Math.atan2(V(t.x, t.y, t.z).dot(a), t.w);
  return Math.atan2(Math.sin(ang), Math.cos(ang));
}

// ------------------------------------------------------------------------------------------------ the Tabard skeleton
/** Rest transforms of every bone of a freshly loaded body scene, in the scene's (= the Tabard group's) frame. */
export function restSkeleton(scene) {
  scene.updateMatrixWorld(true);
  const inv = scene.matrixWorld.clone().invert(), S = { names: [], by: {} };
  const dec = o => { const m = inv.clone().multiply(o.matrixWorld), p = V(), q = new THREE.Quaternion(), s = V(); m.decompose(p, q, s); return { p, q }; };
  scene.traverse(o => {
    if (!o.isBone) return;
    const w = dec(o), pw = dec(o.parent);
    S.by[o.name] = { name: o.name, parent: o.parent.isBone ? o.parent.name : null, pq: pw.q, pp: pw.p, lq: o.quaternion.clone(), lp: o.position.clone(), wq: w.q, wp: w.p };
    S.names.push(o.name);
  });
  const L = (a, b) => S.by[a].wp.distanceTo(S.by[b].wp);
  S.len = { upper: L('upperarm_r', 'lowerarm_r'), fore: L('lowerarm_r', 'hand_r'), thigh: L('thigh_r', 'calf_r'), shin: L('calf_r', 'foot_r') };
  S.ankleY = S.by.foot_r.wp.y;
  return S;
}

/** A pose being built: local rotations of every bone + the pelvis position, with world transforms on demand. */
class Pose {
  constructor(S) { this.S = S; this.local = {}; for (const n of S.names) this.local[n] = S.by[n].lq.clone(); this.pelvisLP = S.by.pelvis.lp.clone(); this.fk(); }
  fk() {
    const { S } = this; this.wq = {}; this.wp = {};
    for (const n of S.names) {
      const b = S.by[n], pq = b.parent ? this.wq[b.parent] : b.pq, pp = b.parent ? this.wp[b.parent] : b.pp;
      this.wq[n] = pq.clone().multiply(this.local[n]);
      this.wp[n] = (n === 'pelvis' ? this.pelvisLP : b.lp).clone().applyQuaternion(pq).add(pp);
    }
    return this;
  }
  parentQ(n) { const b = this.S.by[n]; return b.parent ? this.wq[b.parent] : b.pq; }
  setWorld(n, W) { this.local[n] = this.parentQ(n).clone().invert().multiply(W); this.fk(); }
  setPelvisWorld(p) { const b = this.S.by.pelvis; this.pelvisLP = p.clone().sub(b.pp).applyQuaternion(b.pq.clone().invert()); this.fk(); }
  /** two-bone IK: bones a (upper) -> b (lower) -> c (end); the end's world position goes to `target`, the middle joint
   *  bends toward `pole` (a direction from a). The end keeps its world rotation. Returns the miss (m). */
  ik(a, b, c, target, pole, reach = 0.9995) {
    const Wc = this.wq[c].clone();
    const A = this.wp[a].clone(), B = this.wp[b].clone(), C = this.wp[c].clone();
    const la = A.distanceTo(B), lb = B.distanceTo(C), dv = target.clone().sub(A), dist = dv.length();
    const d = clamp(dist, Math.abs(la - lb) + 1e-4, (la + lb) * reach), u = dv.clone().divideScalar(dist || 1);
    const pv = pole.clone().addScaledVector(u, -pole.dot(u)); if (pv.lengthSq() < 1e-8) pv.copy(B).sub(A).addScaledVector(u, -B.clone().sub(A).dot(u));
    pv.normalize();
    const ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const E = A.clone().addScaledVector(u, la * ca).addScaledVector(pv, la * sa);
    this.setWorld(a, fromTo(B.clone().sub(A), E.clone().sub(A)).multiply(this.wq[a]));
    const B2 = this.wp[b].clone(), C2 = this.wp[c].clone(), T = A.clone().addScaledVector(u, d);
    this.setWorld(b, fromTo(C2.clone().sub(B2), T.clone().sub(B2)).multiply(this.wq[b]));
    this.setWorld(c, Wc);
    return this.wp[c].distanceTo(target);
  }
}

/** Tabard bones in Chibi's rest pose (see 3. above). */
function makeT0(S) {
  const T0 = {};
  for (const n of S.names) T0[n] = S.by[n].wq.clone();
  for (const [s, sg] of [['r', 1], ['l', -1]]) for (const n of ['upperarm_', 'lowerarm_', 'hand_']) T0[n + s] = axisAngle(V(0, 0, 1), sg * 90 * DEG).multiply(S.by[n + s].wq);
  return T0;
}

const FINGERS = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
// A closed fist round a handle: the library's own clenched hand (Idle_Loop frame 0, both hands), local rotations.
const FIST = {
  r: { index_01: [90, -12, 90], index_02: [77, 0, 0], index_03: [77, 0, 0], middle_01: [87, -12, 90], middle_02: [77, 0, 0], middle_03: [77, 0, 0],
    ring_01: [88, -12, 90], ring_02: [77, 0, 0], ring_03: [77, 0, 0], pinky_01: [92, -7, 84], pinky_02: [77, 1, -3], pinky_03: [77, 0, 0],
    thumb_01: [-168, -6, 147], thumb_02: [25, -3, 1], thumb_03: [87, 0, 0] },
};
FIST.l = Object.fromEntries(Object.entries(FIST.r).map(([k, [x, y, z]]) => [k, [x, -y, -z]]));
const fistQ = (side, k) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...FIST[side][k].map(a => a * DEG)));
/** Finger pose: amount 0 = open (identity, what calm eases toward), 1 = the fist. hook > 0: the draw hand — index,
 *  middle and ring hooked at the last two joints round the string, little finger and thumb tucked. */
function setFingers(P, side, amount, hook = 0) {
  for (const k of Object.keys(FIST.r)) {
    const n = `${k}_${side}`; if (!P.S.by[n]) continue;
    let a = amount;
    if (hook > 0) a = /^(index|middle|ring)_0[23]$/.test(k) ? 0.85 * hook : /^(index|middle|ring)_01$/.test(k) ? 0.3 * hook : 0.75;
    P.local[n] = slerpI(fistQ(side, k), a);
  }
}
/** The draw hand's string point, in hand_r's own frame (palm is -X, fingers +Y, thumb +Z): in the hooked fingers. */
export const BOW_PINCH = V(-0.025, 0.088, 0.008);

// ------------------------------------------------------------------------------------------------ Chibi side
let chibiCache = null;
function chibiRig(hold) {
  const rig = createRig({}, null); applyBody26(rig, { body: { form: 'masc' } });
  rig.v25 = rig.v26 = true; rig.hold = hold; return rig;
}
/** Chibi's own clip, baked as the game bakes it, sampled by interpolants: local rotations + hip / root offsets. */
function chibiSampler(name, hold) {
  const rig = chibiRig(hold), [clip] = createClips(rig, [name]);
  const ip = {}; for (const t of clip.tracks) ip[t.name] = t.createInterpolant();
  const restY = rig.byName.hips.position.y;
  return {
    rig, duration: clip.duration,
    at(t) {
      const q = n => { const r = ip[n + '.quaternion']; return r ? new THREE.Quaternion().fromArray(r.evaluate(t)) : new THREE.Quaternion(); };
      const lq = {}; for (const n of ['root', 'hips', 'chest', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'gripL', 'gripR', 'legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR']) lq[n] = q(n);
      const hp = ip['hips.position'].evaluate(t), rp = ip['root.position'].evaluate(t);
      return { lq, sway: hp[0], bob: hp[1] - restY, surge: hp[2], rootY: rp[1], rootZ: rp[2] };
    },
  };
}
const PARENT = { root: null, hips: 'root', chest: 'hips', head: 'chest', armL: 'chest', armR: 'chest', elbowL: 'armL', elbowR: 'armR', handL: 'elbowL', handR: 'elbowR', gripL: 'handL', gripR: 'handR', legL: 'hips', legR: 'hips', kneeL: 'legL', kneeR: 'legR', footL: 'kneeL', footR: 'kneeR' };
function chibiWorld(lq) { const W = {}; for (const n of Object.keys(PARENT)) W[n] = PARENT[n] ? W[PARENT[n]].clone().multiply(lq[n]) : lq[n].clone(); return W; }

// ------------------------------------------------------------------------------------------------ weapons
/** The rotation from a hand bone to a prop file's own frame (file Y = along the weapon, X = edge / the bow's string
 *  side), exactly as tabard.js attach() seats it: socket matrix, then the file turned +90° about X (and `turn`). */
function gripFrame(matrixArr, turnDeg = 0, shift = 0) {
  const m = new THREE.Matrix4().fromArray(matrixArr), p = V(), q = new THREE.Quaternion(), s = V(); m.decompose(p, q, s);
  const inner = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, turnDeg * DEG, 0));
  // the file origin: the socket point plus `shift` up the weapon (holder +Z)
  const origin = p.clone().add(V(0, 0, shift).multiply(s).applyQuaternion(q));
  return { q: q.clone().multiply(inner), p, origin, scale: s.x };
}
/** The same grip on the other hand: mirrored through x = 0 in the rest pose (left frames are the right ones mirrored
 *  with their X turned round), so a one-hander sits in the left fist as it sits in the right. */
function mirrorGrip(S, g, from = 'hand_r', to = 'hand_l') {
  const Wf = S.by[from].wq, Wt = S.by[to].wq;
  const wq = Wf.clone().multiply(g.q), m = new THREE.Matrix4().makeRotationFromQuaternion(wq), X = V(), Y = V(), Z = V(); m.extractBasis(X, Y, Z);
  const Xm = mv(X).negate(), Ym = mv(Y), Zm = mv(Z);                          // S R S: a proper rotation
  const qm = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xm, Ym, Zm));
  const pW = g.p.clone().applyQuaternion(Wf).add(S.by[from].wp), oW = g.origin.clone().applyQuaternion(Wf).add(S.by[from].wp);
  const inv = Wt.clone().invert();
  return { q: inv.clone().multiply(qm), p: mv(pW).sub(S.by[to].wp).applyQuaternion(inv), origin: mv(oW).sub(S.by[to].wp).applyQuaternion(inv), scale: g.scale, mirroredEdge: true };
}

/** What each clip holds. sockets = one body's models/props/sockets.json entry. */
export function weaponSetup(S, sockets, clip) {
  if (clip === 'xh_twohand') {
    // Wraith greatsword (fal): 1.5 m, so tabard.js holds it on pole_r and slides it 10 cm up (attach(): 27 cm of
    // handle below the fist, < 30% of its length -> shift = min(0.1, below - 0.06))
    const main = gripFrame(sockets._grips.pole_r[0].matrix, 0, 0.1);
    return { item: 'fal:wraith-greatsword', main, left: mirrorGrip(S, main), twoHand: true };
  }
  if (/^xh_dual/.test(clip)) {
    const g = gripFrame(sockets.sword_arming[0].matrix, 0, 0);
    return { item: 'sword_arming', offItem: 'sword_arming', main: g, off: mirrorGrip(S, g) };
  }
  if (clip === 'xh_bow') return { item: 'fal:bow', bow: gripFrame(sockets._grips.palm_l[0].matrix, 180, 0) };
  return {};
}

// The bow file (avatar-3d/fal Horn Recurve): limbs along file Y (tips ±0.6), the string at file x ≈ +0.2, the riser
// at x ≈ -0.05. Before the 180° turn tabard.js gives every left-hand bow, so these are file-frame numbers.
export const BOW = { stringX: 0.2, tipY: 0.6, restY: 0.03, riserX: -0.04 };
/** Where the string comes to at full draw: beside the right corner of the mouth, in the Head bone's frame. */
export const BOW_ANCHOR = V(-0.05, 0.03, 0.085);

/**
 * THE WRIST. Chibi's hands are balls: its grip bone turns freely, so its blades often run straight on from the forearm
 * (twinSlam's wind-up: 5-30° off the forearm line, on the LITTLE-FINGER side, 160-170° round from the thumb). A fist
 * holds a handle across the palm: the blade leaves past the thumb at the socket's own angle to the forearm (pole grip
 * 90°, one-hander 108°), and the wrist bends only ~40° toward the little finger (ulnar) or ~30° toward the thumb.
 * So Chibi's grip is read as three wrist movements, in the hand's frame (canonical space: the hand hanging, long axis
 * -Y, thumb +Z, palm toward the body — the same for both rigs, mirrored):
 *   - which way round the forearm the blade leans (azimuth)  -> forearm twist (pronation / supination, up to ±100°).
 *     A lean past the little finger can't be held in a fist; it is REFLECTED to the thumb side (same plane, so a
 *     two-handed slam stays a slam; clamping it instead swung the blade out sideways — the first try).
 *   - how far from the forearm line it leans (polar angle)     -> wrist deviation, REMAPPED into what a fist can do:
 *     Chibi 0° (along the arm) -> socket - 40°, Chibi's fist at the ready (63°) -> the socket's own angle, 165° -> +28°;
 *     a little-finger-side lean -> the closest the fist gets to the forearm line (socket - 40°).
 *   - the edge's roll about the blade                         -> flexion / extension, up to ±55° (a double-edged blade
 *     may take either edge).
 * Two ways were tried and dropped: clamping Chibi's blade to the fist's cone (sideways blades) and solving the arm
 * blade-first with Chibi's exact blade + fist position (wrist bends of 70-100° overhead: Chibi raises its blade along
 * its straight arms, which no fist can do).
 */
const REMAP = [[0, -40], [63, 0], [165, 28], [180, 30]];
const MAX_TURN = 7 * DEG;   // per key at 120 keys a second (840°/s)
/** The forearm's roll, rate-limited the same way (a sudden roll of the forearm reads as the skin twisting). */
function rollForearm(ctx, key, t) {
  const last = ctx?.rollPrev?.[key];
  if (last != null) t = last + clamp(wrap(t - last), -MAX_TURN * 1.5, MAX_TURN * 1.5);
  if (ctx) (ctx.rollPrev ||= {})[key] = t;
  return t;
}            // Chibi polar (deg) -> socket angle + (deg)
function remapPolar(th) { const d = th / DEG; for (let i = 1; i < REMAP.length; i++) if (d <= REMAP[i][0]) { const [a, b] = [REMAP[i - 1], REMAP[i]]; return (a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0])) * DEG; } return 30 * DEG; }
const CA = V(0, -1, 0), CT = V(0, 0, 1), CW = V().crossVectors(CA, CT);          // canonical long axis, thumb, third axis
const azim = v => Math.atan2(v.dot(CW), v.dot(CT));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function aimHand(P, T0, side, grip, Hc, tip, edge, doubleEdged = true, room = 35, ctx = null) {
  const la = 'lowerarm_' + side, hd = 'hand_' + side;
  // the socket's own blade and edge in canonical space (Tabard hand in its Chibi-rest pose)
  const sC = V(0, 1, 0).applyQuaternion(grip.q).applyQuaternion(T0[hd]).normalize(), eC = V(1, 0, 0).applyQuaternion(grip.q).applyQuaternion(T0[hd]).normalize();
  const th0 = Math.acos(clamp(sC.dot(CA), -1, 1));
  let inv = Hc.clone().invert(), b = tip.clone().applyQuaternion(inv).normalize();
  // MAKE ROOM: when Chibi's blade runs closer to the forearm line than a fist allows (thumb side), turn the forearm
  // away from the blade at the elbow (up to `room` degrees) so the blade can point where Chibi's does — a heavy
  // chop ends with the arms reaching down and the blade forward-low, not with the blade stuck level
  {
    const th = Math.acos(clamp(b.dot(CA), -1, 1)), psi = wrap(azim(b) - azim(sC));
    const need = (th0 - 40 * DEG) - th;
    if (room > 0 && need > 0 && Math.abs(psi) < Math.PI / 2 && th > 3 * DEG) {
      const f = V(0, 1, 0).applyQuaternion(P.wq[la]), ax = V().crossVectors(tip, f).normalize(), k = Math.min(need, room * DEG);
      const R = axisAngle(ax, k);
      P.setWorld(la, R.clone().multiply(P.wq[la])); Hc = R.clone().multiply(Hc);
      inv = Hc.clone().invert(); b = tip.clone().applyQuaternion(inv).normalize();
    }
  }
  const e = edge.clone().applyQuaternion(inv).normalize();
  const th = Math.acos(clamp(b.dot(CA), -1, 1));
  const psi = wrap(azim(b) - azim(sC)), pinky = ss(Math.abs(psi) / DEG, 75, 105);
  // little-finger side: reflect round to the thumb side; a lean along the forearm line has no clear side -> thumb
  let tw = (Math.abs(psi) <= Math.PI / 2 ? psi : Math.sign(psi) * (Math.PI - Math.abs(psi))) * ss(th / DEG, 8, 35);
  // no snapping: when Chibi's blade passes along the forearm line its side flips within a frame or two; the wrist
  // follows at most MAX_TURN per key (the frames are baked in order), so the forearm turns instead of popping
  const last = ctx?.wristPrev?.[side];
  if (last) tw = last.tw + clamp(wrap(tw - last.tw), -MAX_TURN, MAX_TURN);
  const twC = clamp(tw, -100 * DEG, 100 * DEG);
  const Rtw = axisAngle(CA, twC), s1 = sC.clone().applyQuaternion(Rtw);
  const thT = th0 + remapPolar(th) * (1 - pinky) + (-40 * DEG) * pinky;
  const devAx = V().crossVectors(CA, s1).normalize(), Rdev = axisAngle(devAx, thT - th0);
  const C0 = Rdev.clone().multiply(Rtw), b1 = sC.clone().applyQuaternion(C0), e0 = eC.clone().applyQuaternion(C0);
  const et = e.clone().addScaledVector(b1, -e.dot(b1)); let roll = 0;
  if (et.lengthSq() > 1e-6) {
    et.normalize(); roll = Math.atan2(V().crossVectors(e0, et).dot(b1), e0.dot(et));
    if (doubleEdged && Math.abs(roll) > Math.PI / 2) roll = wrap(roll + Math.PI);
  }
  let rollC = clamp(roll, -55 * DEG, 55 * DEG);
  if (last) rollC = last.roll + clamp(rollC - last.roll, -MAX_TURN, MAX_TURN);
  if (ctx) (ctx.wristPrev ||= {})[side] = { tw: twC, roll: rollC };
  const C = axisAngle(b1, rollC).multiply(C0);
  const Wh = qmul(Hc, C, T0[hd]);
  // the turn about the forearm goes into the forearm (up to ±100°); the wrist keeps the rest
  const L = P.wq[la].clone().invert().multiply(Wh), t2 = twistAbout(L, V(0, 1, 0)), tF = rollForearm(ctx, la, clamp(t2, -100 * DEG, 100 * DEG));
  P.setWorld(la, P.wq[la].clone().multiply(axisAngle(V(0, 1, 0), tF)));
  P.setWorld(hd, Wh);
  const got = V(0, 1, 0).applyQuaternion(grip.q).applyQuaternion(Wh);
  const Lw = P.wq[la].clone().invert().multiply(Wh), bend = 2 * Math.acos(Math.min(1, Math.abs(Lw.w))) / DEG;
  return { th: th / DEG, psi: psi / DEG, err: got.angleTo(tip) / DEG, twist: tF / DEG, wristTwist: (t2 - tF) / DEG, bend, clampRoll: Math.abs(roll - rollC) / DEG };
}

/** The two-hander's left hand: the right fist mirrored through the blade's plane, one hand-width UP the handle, reached
 *  with two-bone IK. Tabard's own grip (pole_r + attach()'s 10 cm slide) puts the right fist at the pommel end of the
 *  greatsword's 25 cm handle (file y -0.13..+0.12, palm at -0.10), so the free handle is above it, toward the guard. */
export const TWOHAND = { spacing: 0.095, handle: [-0.13, 0.12], pommel: -0.22, belly: 0.17 };
function twoHandLeft(P, S, wp, ctx = null) {
  // where the left fist goes for the right hand as it is now: the right fist mirrored through the blade's plane,
  // one hand-width up the handle
  const target = () => {
    const F = propFrame(P, 'r', wp.main), tip = F.y, n = V().crossVectors(tip, F.x).normalize();
    const refl = v => v.clone().addScaledVector(n, -2 * v.dot(n));
    const palmR = wp.main.p.clone().applyQuaternion(P.wq.hand_r).add(P.wp.hand_r);     // on the weapon's axis
    const m = new THREE.Matrix4().makeRotationFromQuaternion(P.wq.hand_r), X = V(), Y = V(), Z = V(); m.extractBasis(X, Y, Z);
    const Wl = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(refl(X).negate(), refl(Y), refl(Z)));
    return { Wl, wrist: palmR.clone().add(refl(P.wp.hand_r.clone().sub(palmR))).addScaledVector(tip, TWOHAND.spacing) };
  };
  // Both fists on one handle, pommel out of the belly. Chibi's right arm alone often puts the handle out of the left
  // arm's reach (Chibi's shoulders are narrow, its arms long), and in the low guard the handle points back into the
  // trunk. So the whole weapon slides — the right arm IKs there with its fist keeping its turn (the blade keeps its
  // direction) — forward until the pommel clears the belly, and up / toward the left shoulder (never back toward the
  // body) until the left wrist is in reach. Then the left fist is placed on the handle where the right one really is.
  const reach = (S.len.upper + S.len.fore) * 0.97;
  const moveR = d => { const Wr = P.wq.hand_r.clone(); P.ik('upperarm_r', 'lowerarm_r', 'hand_r', P.wp.hand_r.clone().add(d), P.wp.lowerarm_r.clone().sub(P.wp.upperarm_r)); P.setWorld('hand_r', Wr); };
  let shifted = 0;
  for (let it = 0; it < 4; it++) {
    const fw = V(0, 0, 1).applyQuaternion(P.wq.spine_01).setY(0).normalize(), side = V(1, 0, 0).applyQuaternion(P.wq.spine_01).setY(0).normalize();
    let moved = false;
    // pommel
    const F = propFrame(P, 'r', wp.main), pommel = F.o.clone().addScaledVector(F.y, TWOHAND.pommel);
    const rel = pommel.clone().sub(P.wp.spine_01), ahead = rel.dot(fw), lateral = Math.abs(rel.dot(side));
    const inBand = pommel.y > P.wp.pelvis.y - 0.2 && pommel.y < P.wp.spine_03.y + 0.05 && lateral < 0.22;
    if (inBand && TWOHAND.belly - ahead > 0.005) { const d = fw.clone().multiplyScalar(TWOHAND.belly - ahead + 0.01); moveR(d); shifted += d.length(); moved = true; }
    // left reach
    const dl = target().wrist.sub(P.wp.upperarm_l), over = dl.length() - reach;
    if (over > 0.002) {
      const dir = dl.normalize().negate(); if (dir.dot(fw) < 0) dir.addScaledVector(fw, -dir.dot(fw));
      const d = dir.normalize().multiplyScalar(over + 0.005); moveR(d); shifted += d.length(); moved = true;
    }
    if (!moved) break;
  }
  const shift = V(shifted, 0, 0);
  const { Wl, wrist } = target();
  const pole = P.wp.lowerarm_l.clone().sub(P.wp.upperarm_l).normalize().add(V(0, -1, 0)).add(V(1, 0, 0).applyQuaternion(P.wq.spine_03).multiplyScalar(0.6));
  P.setWorld('hand_l', Wl);
  const miss = P.ik('upperarm_l', 'lowerarm_l', 'hand_l', wrist, pole);
  const L = P.wq.lowerarm_l.clone().invert().multiply(Wl), tw = rollForearm(ctx, 'lowerarm_l2', clamp(twistAbout(L, V(0, 1, 0)), -100 * DEG, 100 * DEG));
  P.setWorld('lowerarm_l', P.wq.lowerarm_l.clone().multiply(axisAngle(V(0, 1, 0), tw))); P.setWorld('hand_l', Wl);
  const Lw = P.wq.lowerarm_l.clone().invert().multiply(Wl);
  // check: the left grip point (Tabard's pole grip mirrored onto hand_l) against the handle's axis
  const F2 = propFrame(P, 'r', wp.main), pl = wp.left.p.clone().applyQuaternion(P.wq.hand_l).add(P.wp.hand_l);
  const off = pl.clone().sub(F2.o), along = off.dot(F2.y), axisGap = off.addScaledVector(F2.y, -along).length();
  return { miss, shift: shift.length(), axisGap, along, bend: 2 * Math.acos(Math.min(1, Math.abs(Lw.w))) / DEG, twist: tw / DEG };
}

/**
 * BLADE KEPT, FOREARM MOVES (the dual-wield clips). Chibi's blade direction is kept exactly; when it runs closer to
 * the forearm line than a fist allows (its blades hang along the arms at rest and leave past the little finger in
 * the strikes), the forearm swings away from the blade at the elbow until the angle is one a fist can hold (the
 * socket's own angle - 40°), at most 75°. The fist then turns round the handle to keep the wrist as straight as it
 * can (the wrist bends only what is left, inside ±40°), and the turn about the forearm goes into the forearm.
 */
function bladeKept(P, T0, side, grip, tip, ctx = null) {
  const la = 'lowerarm_' + side, hd = 'hand_' + side;
  const sockY = V(0, 1, 0).applyQuaternion(grip.q), th0 = Math.acos(clamp(sockY.y, -1, 1));   // socket angle to the hand's long axis
  const d = tip.clone().normalize(), lo = th0 - 40 * DEG, hi = th0 + 30 * DEG;
  let f = V(0, 1, 0).applyQuaternion(P.wq[la]).normalize(), th = Math.acos(clamp(f.dot(d), -1, 1)), moved = 0;
  if (th < lo || th > hi) {
    let ax = V().crossVectors(d, f); if (ax.lengthSq() < 1e-8) ax = V(1, 0, 0).applyQuaternion(P.wq[la]); ax.normalize();
    const want = th < lo ? lo - th : hi - th, k = clamp(want, -75 * DEG, 75 * DEG);   // + = away from the blade
    P.setWorld(la, axisAngle(ax, k).multiply(P.wq[la])); moved = k / DEG;
    f = V(0, 1, 0).applyQuaternion(P.wq[la]).normalize(); th = Math.acos(clamp(f.dot(d), -1, 1));
  }
  // the hand: blade along d; its long axis on the cone th0 round d, as close to the forearm as the cone allows
  const fp = f.clone().addScaledVector(d, -f.dot(d)); if (fp.lengthSq() < 1e-8) fp.set(0, 1, 0).addScaledVector(d, -d.y);
  fp.normalize();
  const hY = d.clone().multiplyScalar(Math.cos(th0)).addScaledVector(fp, Math.sin(th0)).normalize();
  // hand frame from (Y = hY, blade = d): the socket's blade in hand space is sockY; solve the rotation taking
  // (Y, sockY) to (hY, d)
  const A = basisXY(sockY, V(0, 1, 0)), B = basisXY(d, hY);
  const Wh = B.clone().multiply(A.clone().invert());
  const L = P.wq[la].clone().invert().multiply(Wh), t2 = twistAbout(L, V(0, 1, 0)), tF = rollForearm(ctx, la, clamp(t2, -100 * DEG, 100 * DEG));
  P.setWorld(la, P.wq[la].clone().multiply(axisAngle(V(0, 1, 0), tF)));
  P.setWorld(hd, Wh);
  const got = V(0, 1, 0).applyQuaternion(grip.q).applyQuaternion(Wh);
  const Lw = P.wq[la].clone().invert().multiply(Wh);
  return { err: got.angleTo(d) / DEG, moved, twist: tF / DEG, wristTwist: (t2 - tF) / DEG, bend: 2 * Math.acos(Math.min(1, Math.abs(Lw.w))) / DEG };
}

/** The prop's file frame in the world for a hand (for measuring and for the bow). */
function propFrame(P, side, grip) {
  const q = P.wq['hand_' + side].clone().multiply(grip.q);
  const o = grip.origin.clone().applyQuaternion(P.wq['hand_' + side]).add(P.wp['hand_' + side]);
  return { q, o, x: V(1, 0, 0).applyQuaternion(q), y: V(0, 1, 0).applyQuaternion(q), z: V(0, 0, 1).applyQuaternion(q) };
}

// ------------------------------------------------------------------------------------------------ retargeted clips
const SOURCES = {
  xh_twohand: { chibi: 'twinSlam', hold: () => holdFor({ held: { id: 'greatsword' } }), tone: { torso: 0.8, head: 0.8, legs: 0.85, bob: 0.55 } },
  xh_dual: { chibi: 'dualCross', arms: 'blade', hold: () => holdFor({ held: { id: 'sword' }, offhand: { id: 'sword' } }), tone: { torso: 0.85, head: 0.8, legs: 0.85, bob: 0.6, arms: 0.85 } },
  xh_dual_r: { chibi: 'dualSlashR', arms: 'blade', hold: () => holdFor({ held: { id: 'sword' }, offhand: { id: 'sword' } }), tone: { torso: 0.8, head: 0.8, legs: 0.85 } },
  xh_dual_l: { chibi: 'dualSlashL', arms: 'blade', hold: () => holdFor({ held: { id: 'sword' }, offhand: { id: 'sword' } }), tone: { torso: 0.8, head: 0.8, legs: 0.85 } },
  xh_bow: { chibi: 'shoot', archer: true, hold: () => holdFor({ held: { id: 'bow' } }), tone: { torso: 0.9, head: 1, legs: 0.85 },
    // Chibi's shot is 0.6 s with a 0.04 s hold; a tall body reads better slower, with a real hold: [mine, Chibi's] u
    seconds: 1.7, warp: [[0, 0], [0.14, 0.08], [0.52, 0.6], [0.8, 0.66], [0.86, 0.78], [1, 1]] },
};
export const CLIP_LIST = ['xh_twohand', 'xh_dual', 'xh_dual_r', 'xh_dual_l', 'xh_bow', 'xh_run'];
export const CLIP_LABELS = { xh_twohand: 'Two-hander swing', xh_dual: 'Dual cross', xh_dual_r: 'Dual cut (right)', xh_dual_l: 'Dual cut (left)', xh_bow: 'Bow draw, hold, release', xh_run: 'Grounded run (new)' };
const warpU = (w, u) => { for (let i = 1; i < w.length; i++) if (u <= w[i][0]) { const [a, b] = [w[i - 1], w[i]]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); } return 1; };

/** Spread a chest turn over the spine and a head turn over the neck (world deltas x T0). */
function poseTrunk(P, T0, Qroot, Qhips, Qchest, Qhead) {
  const Qh = Qroot.clone().multiply(Qhips);
  P.setWorld('pelvis', Qh.clone().multiply(T0.pelvis));
  for (const [n, k] of [['spine_01', 0.3], ['spine_02', 0.65], ['spine_03', 1]]) P.setWorld(n, qmul(Qh, slerpI(Qchest, k), T0[n]));
  const Qc = Qh.clone().multiply(Qchest);
  P.setWorld('neck_01', qmul(Qc, slerpI(Qhead, 0.45), T0.neck_01));
  P.setWorld('Head', qmul(Qc, Qhead, T0.Head));
  for (const s of ['l', 'r']) P.setWorld('clavicle_' + s, P.wq.spine_03.clone().multiply(P.S.by['clavicle_' + s].lq));
}
/** Raise a clavicle with its arm (a shoulder shrugs a little when the arm goes above level). */
function shrug(P, s, maxDeg = 18) {
  const up = V(0, 1, 0).applyQuaternion(P.wq.spine_03);
  const dir = P.wp['lowerarm_' + s].clone().sub(P.wp['upperarm_' + s]).normalize();
  const elev = Math.asin(clamp(dir.dot(up), -1, 1));                  // 0 level, +90 straight up
  const k = clamp(elev / (80 * DEG), 0, 1) * maxDeg * DEG;
  if (k < 1e-4) return;
  const fw = V(0, 0, 1).applyQuaternion(P.wq.spine_03), W = P.wq['upperarm_' + s].clone(), WL = P.wq['lowerarm_' + s].clone(), WH = P.wq['hand_' + s].clone();
  P.setWorld('clavicle_' + s, axisAngle(fw, s === 'l' ? k : -k).multiply(P.wq['clavicle_' + s]));
  P.setWorld('upperarm_' + s, W); P.setWorld('lowerarm_' + s, WL); P.setWorld('hand_' + s, WH);
}

/** Swing the upper arm forward (about the trunk's side axis) until the fist is `min` m in front of the hips' line,
 *  while it is below the chest. */
function handsForward(P, s, min) {
  const fw = V(0, 0, 1).applyQuaternion(P.wq.spine_01).setY(0).normalize(), side = V(1, 0, 0).applyQuaternion(P.wq.spine_01).setY(0).normalize();
  for (let it = 0; it < 4; it++) {
    const palm = V(0, 0.08, 0).applyQuaternion(P.wq['hand_' + s]).add(P.wp['hand_' + s]);
    const ahead = palm.clone().sub(P.wp.pelvis).dot(fw), low = 1 - ss(palm.y, P.wp.spine_02.y, P.wp.spine_03.y + 0.1);
    const short = (min - ahead) * low; if (short < 0.01) return;
    const sh = P.wp['upperarm_' + s], r = Math.max(0.2, palm.distanceTo(sh));
    P.setWorld('upperarm_' + s, axisAngle(side, -Math.min(0.6, short / r)).multiply(P.wq['upperarm_' + s]));
  }
}
/** Keep the fist, the hilt and the BLADE out of the head and chest: after the hand is solved, points along the weapon
 *  (pommel to tip, every 8 cm) are tested against the skull (a ball) and the chest (a capsule spine_02 -> neck); the
 *  deepest one moves the wrist straight out (two-bone IK; the hand keeps its turn, so the blade still points where the
 *  clip says). Chibi's dual cross raises its blades crossed in front of its face — on a tall body that ran them
 *  through the chest and head. */
function clearHead(P, s, grip, solve) {
  const r = solve();
  const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  for (let it = 0; it < 4; it++) {
    const hc = V(0, 0.09, 0.03).applyQuaternion(P.wq.Head).add(P.wp.Head);
    const c0 = P.wp.spine_02, c1 = P.wp.neck_01;
    const palm = grip.p.clone().applyQuaternion(P.wq['hand_' + s]).add(P.wp['hand_' + s]);
    const blade = V(0, 1, 0).applyQuaternion(grip.q).applyQuaternion(P.wq['hand_' + s]);
    let worst = null;
    for (let y = -0.12; y <= 0.8; y += 0.08) {
      const p = palm.clone().addScaledVector(blade, y);
      const dh = p.distanceTo(hc), inH = 0.17 - dh;
      if (inH > 0 && (!worst || inH > worst.d)) worst = { d: inH, dir: p.clone().sub(hc).normalize() };
      const dc = segDist(p, c0, c1), inC = 0.19 - dc;
      if (inC > 0 && (!worst || inC > worst.d)) { const ab = c1.clone().sub(c0), t = clamp(p.clone().sub(c0).dot(ab) / ab.lengthSq(), 0, 1); worst = { d: inC, dir: p.clone().sub(c0.clone().addScaledVector(ab, t)).normalize() }; }
    }
    if (!worst) break;
    const wrist = P.wp['hand_' + s].clone().addScaledVector(worst.dir, worst.d + 0.01);
    P.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, wrist, P.wp['lowerarm_' + s].clone().sub(P.wp['upperarm_' + s]));
    r.cleared = (r.cleared || 0) + 1;
  }
  return r;
}
function retargetFrame(S, T0, src, u, ctx) {
  const def = SOURCES[ctx.name], tone = def.tone, P = new Pose(S);
  const cu = def.warp ? warpU(def.warp, u) : u;
  const c = src.at(cu * src.duration);
  // tone down: torso, head and leg turns ease toward rest (the weapon arms are not toned: the aim comes from the grip)
  const lq = { ...c.lq };
  if (tone.arms) for (const n of ['armL', 'armR']) lq[n] = slerpI(lq[n], tone.arms);
  lq.hips = slerpI(lq.hips, tone.torso); lq.chest = slerpI(lq.chest, tone.torso); lq.head = slerpI(lq.head, tone.head);
  for (const s of ['L', 'R']) for (const n of ['leg', 'knee', 'foot']) lq[n + s] = slerpI(lq[n + s], tone.legs);
  const W = chibiWorld(lq), M = {}; for (const n of Object.keys(W)) M[n] = mq(W[n]);
  // hips: Chibi offsets scaled by leg length, mirrored
  const k = (S.len.thigh + S.len.shin) / (src.rig.leg);
  const pel = S.by.pelvis.wp.clone().add(V(-c.sway * k, (c.bob * (tone.bob ?? 1) + c.rootY) * k, (c.surge + c.rootZ) * k));
  P.setPelvisWorld(pel);
  if (def.archer) {
    // the archer's trunk (see bowPose): Chibi's square-on twist turns the bow shoulder AWAY from the target, which on
    // a real-proportioned body leaves a 25 cm draw. Same timing, turned side-on: bow shoulder toward the target, head
    // turned back to look along the arrow, a little lean away from the bow.
    const draw = ss(cu, 0.08, 0.6), rec = 1 - ss(cu, 0.86, 1), on = ss(cu, 0, 0.12) * rec;
    const Rx = a => axisAngle(V(1, 0, 0), a), Ry = a => axisAngle(V(0, 1, 0), a), Rz = a => axisAngle(V(0, 0, 1), a);
    poseTrunk(P, T0, I.clone(), qmul(Ry(-28 * DEG * on), Rx(3 * DEG * on)), qmul(Ry(-(44 + 6 * draw) * DEG * on), Rz(-4 * DEG * on), Rx(-3 * DEG * on)), qmul(Ry((66 + 6 * draw) * DEG * on), Rx(10 * DEG * on), Rz(6 * DEG * on)));
  } else poseTrunk(P, T0, mq(lq.root), mq(lq.hips), mq(lq.chest), mq(lq.head));
  const side = { r: 'R', l: 'L' };
  for (const s of ['r', 'l']) {
    P.setWorld('upperarm_' + s, M['arm' + side[s]].clone().multiply(T0['upperarm_' + s]));
    P.setWorld('lowerarm_' + s, M['elbow' + side[s]].clone().multiply(T0['lowerarm_' + s]));
    P.setWorld('hand_' + s, M['hand' + side[s]].clone().multiply(T0['hand_' + s]));
    P.setWorld('thigh_' + s, M['leg' + side[s]].clone().multiply(T0['thigh_' + s]));
    P.setWorld('calf_' + s, M['knee' + side[s]].clone().multiply(T0['calf_' + s]));
    P.setWorld('foot_' + s, M['foot' + side[s]].clone().multiply(T0['foot_' + s]));
  }
  for (const s of ['r', 'l']) shrug(P, s);
  // a fist low by the hips stays in FRONT of the body: Chibi's short trunk lets its arms hang straight with the hands
  // still before the belly; on Tabard's long trunk the same angles put the fists into the thighs
  for (const s of ctx.weapons.twoHand ? ['r'] : ctx.weapons.off ? ['r', 'l'] : ctx.weapons.main ? ['r'] : []) handsForward(P, s, ctx.weapons.twoHand ? 0.3 : 0.24);
  // ---- feet: planted where the clip's first frame puts them; the hips come down if a leg cannot reach
  plantFeet(P, S, T0, ctx);
  // ---- weapons
  const info = { err: {}, twist: {}, miss: {} };
  const wp = ctx.weapons, edgeOf = (Wg, h) => (h === '-z' ? V(0, 0, -1) : h === '-x' ? V(-1, 0, 0) : V(1, 0, 0)).applyQuaternion(Wg);
  const chibiTip = Wg => mv(V(0, -1, 0).applyQuaternion(Wg));
  info.wrist = {};
  const arm = (s, C, grip) => def.arms === 'blade'
    ? clearHead(P, s, grip, () => bladeKept(P, T0, s, grip, chibiTip(W['grip' + C]), ctx))
    : aimHand(P, T0, s, grip, M['hand' + C], chibiTip(W['grip' + C]), mv(edgeOf(W['grip' + C], src.rig.hold['edge' + C])), true, 35, ctx);
  if (wp.main) info.wrist.r = arm('r', 'R', wp.main);
  if (wp.off) info.wrist.l = arm('l', 'L', wp.off);
  if (wp.twoHand) info.wrist.l = twoHandLeft(P, S, wp, ctx);
  if (wp.bow) Object.assign(info, bowPose(P, S, T0, wp, u, cu, W, ctx));
  // fingers: closed on handles; the bow hand closed on the grip; the draw hand hooked on the string
  setFingers(P, 'r', wp.main || wp.twoHand ? 1 : wp.bow ? 0 : 0.35, wp.bow ? info.hook ?? 1 : 0);
  setFingers(P, 'l', wp.off || wp.twoHand || wp.bow ? 1 : 0.35);
  P.fk();
  return { P, info };
}

/** Plant each foot where it stands in the clip's first frame (flat, its own heading), legs by IK. */
function plantFeet(P, S, T0, ctx) {
  const plant = ctx.plant;
  if (!plant) return;
  const L = (S.len.thigh + S.len.shin) * 0.985;
  // hips down until both legs reach
  let drop = 0;
  for (const s of ['l', 'r']) {
    const H = P.wp['thigh_' + s], T = plant[s].p, h = Math.hypot(T.x - H.x, T.z - H.z);
    const need = (H.y - T.y) - Math.sqrt(Math.max(0, L * L - h * h)); drop = Math.max(drop, need);
  }
  if (drop > 0) { P.setPelvisWorld(P.wp.pelvis.clone().add(V(0, -drop, 0))); }
  const fw = V(0, 0, 1).applyQuaternion(P.wq.pelvis).setY(0).normalize();
  for (const s of ['l', 'r']) {
    const Wf = plant[s].q;
    // knee toward the foot's own forward (and the body's), never backward
    const pole = V(0, 0, 1).applyQuaternion(Wf).setY(0).normalize().add(fw).normalize();
    P.setWorld('foot_' + s, Wf);
    P.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, plant[s].p, pole);
  }
}
/** Where the clip's first frame puts each foot: ankle on the ground (rest ankle height), flat, keeping its heading. */
function plantFrom(P, S, T0) {
  const out = {};
  for (const s of ['l', 'r']) {
    const p = P.wp['foot_' + s].clone(); p.y = S.ankleY;
    const fw = V(0, 0, 1).applyQuaternion(P.wq['foot_' + s].clone().multiply(T0['foot_' + s].clone().invert())).setY(0);
    const yaw = Math.atan2(fw.x, fw.z);
    out[s] = { p, q: axisAngle(V(0, 1, 0), yaw).multiply(T0['foot_' + s]) };
  }
  return out;
}

/**
 * The bow: the body, head and draw timing come from Chibi's `shoot`; the arms are placed the archer's way. The arrow
 * line runs from an anchor at the corner of the mouth (right side) toward the target; the bow hand reaches along it
 * (two-bone IK, elbow turned out of the string's path); the draw hand IKs onto the line at Chibi's draw fraction and
 * flies back on the loose.
 */
function bowPose(P, S, T0, wp, u, cu, W, ctx) {
  const draw = ss(cu, 0.08, 0.6), loose = ss(cu, 0.66, 0.78), rec = 1 - ss(cu, 0.86, 1);
  const head = P.wq.Head, hp = P.wp.Head;
  const anchor = BOW_ANCHOR.clone().applyQuaternion(head).add(hp);           // right corner of the mouth, in the Head's frame
  // aim: along the character's facing (the game turns the body to the target), level
  const aim = V(0, 0, 1);
  const sh = P.wp.upperarm_l, reach = (S.len.upper + S.len.fore) * 0.985;
  // the bow hand's wrist sits on the arrow line minus the grip offset: solve |anchor + aim*s - sh| = reach for s
  const ao = anchor.clone().sub(sh), bq = ao.dot(aim), cq = ao.lengthSq() - reach * reach, s = -bq + Math.sqrt(Math.max(0, bq * bq - cq));
  // the bow frame: limbs nearly upright (a slight cant), string toward the archer
  const up = V(0, 1, 0).addScaledVector(V().crossVectors(aim, V(0, 1, 0)).normalize(), -0.12).normalize();
  const fileY = up.clone().addScaledVector(aim, -up.dot(aim)).normalize(), fileX = aim.clone().negate();     // file +X = string side
  const Wfile = basisXY(fileX, fileY), Wh = Wfile.clone().multiply(wp.bow.q.clone().invert());
  // the arrow rests on the bow at (riserX, restY) in the file: put that point on the line at distance s
  const restF = V(BOW.riserX, BOW.restY, 0.02).applyQuaternion(Wfile);       // file point (rel. file origin) in world
  const gripW = wp.bow.origin.clone().applyQuaternion(Wh);                   // file origin rel. hand_l
  const restPt = anchor.clone().addScaledVector(aim, s * rec + (1 - rec) * s * 0.92);
  const wristL = restPt.clone().sub(restF).sub(gripW);
  const lowered = 1 - rec;                                                    // recovery: the bow comes down a little
  if (lowered > 0) wristL.add(V(0, -0.25 * lowered, 0));
  P.setWorld('hand_l', Wh);
  const fwd = aim.clone(), out = V().crossVectors(V(0, 1, 0), aim).normalize();   // the archer's left of the line
  const missL = P.ik('upperarm_l', 'lowerarm_l', 'hand_l', wristL, out.clone().multiplyScalar(0.8).add(V(0, -1, 0)));
  // forearm roll for the bow hand
  const Lr = P.wq.lowerarm_l.clone().invert().multiply(Wh), tw = clamp(twistAbout(Lr, V(0, 1, 0)), -90 * DEG, 90 * DEG);
  P.setWorld('lowerarm_l', P.wq.lowerarm_l.clone().multiply(axisAngle(V(0, 1, 0), tw))); P.setWorld('hand_l', Wh);
  // ---- the string and the draw hand
  const Fq = P.wq.hand_l.clone().multiply(wp.bow.q), Fo = wp.bow.origin.clone().applyQuaternion(P.wq.hand_l).add(P.wp.hand_l);
  const fp = (x, y, z) => V(x, y, z).applyQuaternion(Fq).add(Fo);
  const nockRest = fp(BOW.stringX, BOW.restY, 0), restOnBow = fp(BOW.riserX, BOW.restY, 0.02);
  const lineDir = restOnBow.clone().sub(anchor).normalize();
  const full = anchor.clone();                                               // full draw: the string at the anchor
  const pinch0 = nockRest.clone().lerp(full, draw);
  // on the loose the hand flies back past the face and opens; the string snaps home
  const fly = loose * (1 - ss(cu, 0.9, 1));
  const pinch = pinch0.clone().addScaledVector(lineDir, -0.09 * fly).add(V(0, 0.01 * fly, 0)).addScaledVector(out, -0.05 * fly);
  const handBack = loose > 0.02;                                             // after the loose the string is home
  const stringPt = handBack ? nockRest.clone() : pinch.clone();
  // the draw hand: knuckles out, fingers hooked round the string, forearm in line with the arrow
  const drawIn = ss(cu, 0.0, 0.08);                                          // the hand comes to the string first
  // hand_r: X = back of the hand (out to the archer's right), Y = fingers (toward the bow, a little down)
  const Wd = basisXY(out.clone().negate(), lineDir.clone().add(V(0, -0.15, 0)).normalize());
  const pinchLocal = BOW_PINCH;
  const Wrest = P.wq.hand_r.clone();
  const Wdraw = new THREE.Quaternion().slerpQuaternions(Wrest, Wd, Math.min(1, drawIn * rec + (1 - rec) * 0));
  P.setWorld('hand_r', Wdraw);
  const wristTarget = pinch.clone().sub(pinchLocal.clone().applyQuaternion(Wdraw));
  const behind = lineDir.clone().negate().add(V(0, 0.35, 0)).add(out.clone().multiplyScalar(-0.3));
  let missR = 0;
  const kArm = drawIn * rec;                                                  // in the recovery the arm drops back to the clip's
  if (kArm > 0.001) {
    const before = { ua: P.wq.upperarm_r.clone(), la: P.wq.lowerarm_r.clone() };
    missR = P.ik('upperarm_r', 'lowerarm_r', 'hand_r', wristTarget, behind);
    if (kArm < 0.999) {
      const ua = P.wq.upperarm_r.clone(), la = P.wq.lowerarm_r.clone(), hd = P.wq.hand_r.clone();
      P.setWorld('upperarm_r', before.ua.clone().slerp(ua, kArm)); P.setWorld('lowerarm_r', before.la.clone().slerp(la, kArm)); P.setWorld('hand_r', hd);
    }
  }
  const pinchNow = pinchLocal.clone().applyQuaternion(P.wq.hand_r).add(P.wp.hand_r);
  return { miss: { l: missL, r: missR }, string: stringPt, pinch: pinchNow, wantPinch: pinch, anchor, aim, nockRest, restOnBow, drawn: !handBack && draw > 0.02, arrow: draw > 0.0 && !handBack && cu >= 0.04, hook: 1 - fly * 0.8, s, bowGrip: restOnBow };
}

// ------------------------------------------------------------------------------------------------ the grounded run
/**
 * A NEW run, made for Tabard. The library's Jog_Fwd_Loop floats: 0.96 s a cycle, 23 cm of hip bounce, the ankle
 * kicked up to 54 cm, ~2.4 m steps and a long flight. This one: quick short steps, the feet stay low, a small hip
 * bob, arms pumping. It is planned in the ground frame and made in-place: a planted foot's ball moves back at exactly
 * RUN.speed, so a game that moves the body at RUN.speed (or plays the clip at speed / RUN.speed) sees no sliding.
 */
export const RUN = {
  cycle: 0.62,           // s per two steps (194 steps a minute: short, quick steps)
  duty: 0.40,            // share of the cycle a foot is on the ground (flight 0.06 s a step: the feet barely leave it)
  sweep: 0.80,           // m the planted ball travels back during a contact
  ahead: 0.33,           // m the ankle lands ahead of its hip joint
  flat: 0.58,            // share of the contact with the whole sole down; then the heel peels up over the ball
  heelUp: 32,            // degrees the heel has rolled up at toe-off
  lift: 0.24,            // m the ankle rises at most above its standing height in the swing (the library jog: 45 cm)
  peak: 0.30,            // where in the swing it is highest: early, the heel behind the body; the foot comes forward low
  knee: 48,              // knee bend (deg) at the lowest point of a step (sets the hip height)
  bob: 0.017,            // m half-height of the hip bob (3.4 cm in all; the library jog: 23 cm)
  lean: 10,              // forward lean of the trunk (deg)
  width: 0.085,          // m each foot lands off the centre line
  yaw: 8, list: 4,       // pelvis turn with the forward leg, drop on the swing side (deg)
  armSwing: [40, 28],    // shoulder swing forward / back (deg)
  elbow: [102, 78],      // elbow bend at the front / back of the swing (deg)
  abduct: 10, inward: 22, // arms a little off the body; forearms come in toward the middle at the front (deg)
};
RUN.speed = RUN.sweep / (RUN.duty * RUN.cycle);
const Rx = a => axisAngle(V(1, 0, 0), a), Ry = a => axisAngle(V(0, 1, 0), a), Rz = a => axisAngle(V(0, 0, 1), a);
/** One frame of the run at phase u (0..1, 0 = left touchdown). Returns the pose and the planned contact points. */
export function runFrame(S, T0, u, R = RUN) {
  const P = new Pose(S), T = R.cycle, st = R.duty * T, v = R.sweep / st;
  const hipZ = S.by.thigh_r.wp.z, A0 = S.by.foot_r.wp, B0 = S.by.ball_r.wp;
  const offB = V(0, A0.y, A0.z - B0.z);                                       // ground under the ball -> ankle, at rest
  const zTD = hipZ + R.ahead - offB.z;                                        // the ball's ground point at touchdown
  const plan = {};
  for (const [s, k] of [['l', 0], ['r', 0.5]]) {
    const p = ((u - k) % 1 + 1) % 1, x = (s === 'l' ? 1 : -1) * R.width;
    let ankle, pitch, contact = null, flatToe = false;
    if (p < R.duty) {                                                         // stance: ball planted, sliding back at v
      const C = V(x, 0, zTD - v * p * T);
      pitch = R.heelUp * DEG * ss(p / R.duty, R.flat, 1);
      ankle = C.clone().add(offB.clone().applyAxisAngle(V(1, 0, 0), pitch));
      contact = C; flatToe = true;
    } else {                                                                  // swing: a low arc forward
      const q = (p - R.duty) / (1 - R.duty);
      const TO = V(x, 0, zTD - R.sweep).add(offB.clone().applyAxisAngle(V(1, 0, 0), R.heelUp * DEG));
      const TD = V(x, 0, zTD).add(offB);
      // forward travel: a Hermite curve that leaves and meets the ground at ground speed (-v in place), so the foot
      // never skates as it lifts or lands — it carries on back a little after toe-off and paws back before landing
      // (half the ground speed at lift-off and 0.65 at landing: the full speed takes the foot further back / forward
      // than the leg reaches)
      const m = -v * (1 - R.duty) * T, h01 = 3 * q * q - 2 * q * q * q, h10 = q * q * q - 2 * q * q + q, h11 = q * q * q - q * q;
      const z = TO.z + (TD.z - TO.z) * h01 + 0.5 * m * h10 + 0.65 * m * h11;
      const base = TO.y + (TD.y - TO.y) * ss(q, 0, 1);
      // the heel comes up behind early in the swing (knee folds), then the foot reaches forward low and lands flat
      // the heel comes up BEHIND early in the swing (the leg folds: that is what reads as running), then the foot
      // passes under the hips and reaches forward LOW to land: peak at R.peak of the swing, back down by 0.9
      const w = q < R.peak ? 0.5 * q / R.peak : 0.5 + 0.5 * Math.min(1, (q - R.peak) / (0.9 - R.peak));
      const bump = R.lift * Math.pow(Math.sin(Math.PI * w), 0.8) * (q < 0.9 ? 1 : 0);
      ankle = V(x, Math.max(base + bump, A0.y + bump * 0.6), z);
      pitch = (R.heelUp * (1 - ss(q, 0, 0.55)) - 9 * Math.sin(Math.PI * ss(q, 0.5, 1))) * DEG;
    }
    plan[s] = { ankle, pitch, contact, flatToe, phase: p, pushing: p >= R.duty && p < R.duty + 0.06 };
  }
  // ---- hips: lowest at each mid-stance (knee R.knee), up R.bob*2 in the air; turn, drop and lean
  const cyc = u, mid = R.duty / 2;
  const fwdL = Math.cos(2 * Math.PI * (cyc + 0.03));                          // +1 when the left leg is forward
  const yaw = -R.yaw * DEG * fwdL, list = R.list * DEG * Math.cos(2 * Math.PI * (cyc - mid));
  const bob = R.bob * (1 - Math.cos(2 * Math.PI * 2 * (cyc - mid)));          // 0 at mid-stance, 2*bob mid-flight
  const kn = R.knee * DEG, dLow = Math.sqrt(S.len.thigh ** 2 + S.len.shin ** 2 + 2 * S.len.thigh * S.len.shin * Math.cos(kn));
  const hipAbovePelvis = S.by.thigh_r.wp.y - S.by.pelvis.wp.y;
  let pelY = A0.y + Math.sqrt(dLow * dLow - 0.03 * 0.03) - hipAbovePelvis + bob;
  const pelZ = S.by.pelvis.wp.z + 0.01;
  const Qpel = qmul(Ry(yaw), Rz(list), Rx(R.lean * 0.45 * DEG));
  const Qchest = qmul(Ry(-yaw * 1.7), Rz(-list * 0.7), Rx(R.lean * 0.55 * DEG + bob * 0.6));
  const Qhead = qmul(Ry(yaw * 0.7), Rx(-R.lean * 0.75 * DEG));
  P.setPelvisWorld(V(S.by.pelvis.wp.x, pelY, pelZ));
  poseTrunk(P, T0, I.clone(), Qpel, Qchest, Qhead);
  // a planted leg must reach its ankle with the knee a little bent: otherwise the hips come down
  const L = (S.len.thigh + S.len.shin) * Math.cos(4 * DEG);
  for (const s of ['l', 'r']) if (plan[s].contact || plan[s].pushing) {
    const H = P.wp['thigh_' + s], A = plan[s].ankle, h = Math.hypot(A.x - H.x, A.z - H.z);
    const need = (H.y - A.y) - Math.sqrt(Math.max(0, L * L - h * h));
    if (need > 0) { pelY -= need; P.setPelvisWorld(V(S.by.pelvis.wp.x, pelY, pelZ)); }
  }
  // ---- legs: IK to the planned ankles, knees forward; feet pitched as planned, a little toe-out
  for (const s of ['l', 'r']) {
    const toe = Ry((s === 'l' ? 1 : -1) * 5 * DEG);
    P.setWorld('foot_' + s, qmul(toe, Rx(plan[s].pitch), T0['foot_' + s]));
    plan[s].miss = P.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, plan[s].ankle, V(0, 0.1, 1));
    if (plan[s].flatToe) P.setWorld('ball_' + s, toe.clone().multiply(T0['ball_' + s]));   // toes stay flat while the heel peels
  }
  // ---- arms: pump opposite the legs, elbows bent ~90°, forearms toward the middle at the front
  const Qch = P.wq.spine_03.clone().multiply(T0.spine_03.clone().invert());
  for (const s of ['l', 'r']) {
    const sg = s === 'l' ? 1 : -1, sw = s === 'l' ? -fwdL : fwdL;              // +1 = this arm fully forward
    const fwd = (sw > 0 ? sw * R.armSwing[0] : sw * R.armSwing[1]) * DEG;
    const el = ((R.elbow[0] + R.elbow[1]) / 2 + (R.elbow[0] - R.elbow[1]) / 2 * sw) * DEG;
    const inw = R.inward * DEG * (0.35 + 0.65 * Math.max(0, sw));
    const Qa = qmul(Qch, Rx(-fwd), Rz(sg * R.abduct * DEG), Ry(-sg * inw));
    P.setWorld('upperarm_' + s, Qa.clone().multiply(T0['upperarm_' + s]));
    const Ql = Qa.clone().multiply(Rx(-el));
    P.setWorld('lowerarm_' + s, Ql.clone().multiply(T0['lowerarm_' + s]));
    P.setWorld('hand_' + s, qmul(Ql, Rx(-8 * DEG), Rz(-sg * 6 * DEG)).multiply(T0['hand_' + s]));
  }
  setFingers(P, 'l', 0.6); setFingers(P, 'r', 0.6);
  P.fk();
  return { P, info: { plan, pelY, speed: v } };
}

// ------------------------------------------------------------------------------------------------ baking
const FPS = 120;   // keys a second: fast strikes (a greatsword crosses ~150° in 0.15 s) need them for two hands to stay on one handle between keys
/** Bake one clip for one body. Returns { clip, frames } (frames: per-key info for tests). */
export function bakeClip(S, sockets, name) {
  const T0 = makeT0(S);
  const weapons = weaponSetup(S, sockets, name);
  const tracks = [], frames = [];
  let duration, sample;
  if (name === 'xh_run') { duration = RUN.cycle; sample = u => runFrame(S, T0, u); }
  else {
    const def = SOURCES[name], src = chibiSampler(def.chibi, def.hold());
    duration = def.seconds || src.duration;
    const ctx = { name, weapons };
    // the first frame decides where the feet stand
    ctx.plant = null; const first = retargetFrame(S, T0, src, 0, ctx); ctx.plant = plantFrom(first.P, S, T0); ctx.wristPrev = null; ctx.rollPrev = null;
    sample = u => retargetFrame(S, T0, src, u, ctx);
  }
  const n = Math.max(2, Math.round(duration * FPS)), times = [];
  const vals = Object.fromEntries(S.names.map(k => [k, []])), pel = [];
  for (let i = 0; i <= n; i++) {
    const u = name === 'xh_run' ? (i % n) / n : i / n, { P, info } = sample(u);
    times.push(i / n * duration);
    for (const k of S.names) { const q = P.local[k]; vals[k].push(q.x, q.y, q.z, q.w); }
    pel.push(P.pelvisLP.x, P.pelvisLP.y, P.pelvisLP.z);
    frames.push({ u, info });
  }
  for (const k of S.names) tracks.push(new THREE.QuaternionKeyframeTrack(k + '.quaternion', times, vals[k]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pel));
  return { clip: new THREE.AnimationClip(name, duration, tracks), frames, weapons };
}

// ------------------------------------------------------------------------------------------------ on a live Tabard
const cache = new Map();   // body -> Promise<{ S, clips }>
/**
 * Add the test clips to a Tabard instance (tabard.js createTabard). Wraps t.play so t.play('xh_…') works and the
 * library clips still do; fades the runtime's `calm` out while a test clip plays (calm re-poses arms and hands on top
 * of any clip — these clips are already calm, and a two-handed grip must not be pulled apart).
 */
export async function addAnimTestClips(t, { loadScene, sockets } = {}) {
  const body = t.body;
  if (!cache.has(body)) cache.set(body, (async () => {
    const scene = await loadScene(body);
    const S = restSkeleton(scene), clips = {}, frames = {}, weapons = {};
    for (const n of CLIP_LIST) { const b = bakeClip(S, sockets, n); clips[n] = b.clip; frames[n] = b.frames; weapons[n] = b.weapons; }
    return { S, clips, frames, weapons, bowPinch: BOW_PINCH };
  })());
  const kit = await cache.get(body);
  const mixer = t._mixer, basePlay = t.play.bind(t), calm0 = t.calm, baseUpdate = t.update.bind(t);
  let mine = null;
  const ONCE = /^xh_(twohand|dual|bow)/;
  t.play = (name, fade = 0.2) => {
    const c = kit.clips[name];
    if (!c) { mine = null; return basePlay(name, fade); }
    blendTo(mixer, mixer.clipAction(c), fade, ONCE.test(name)); mine = mixer.clipAction(c); return true;
  };
  t.update = dt => {
    // calm fades out with the test clip's weight
    const w = mine ? mine.getEffectiveWeight() : 0;
    t.calm = calm0 * (1 - w);
    baseUpdate(dt);
  };
  Object.defineProperty(t, 'xhClip', { get: () => mine?.getClip().name || null, configurable: true });
  return kit;
}

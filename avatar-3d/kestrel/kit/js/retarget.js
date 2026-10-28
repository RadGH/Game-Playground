// Kestrel kit — Chibi 2's clips played on the Kestrel rig (Thousandvale batch 1, 2026-10-27).
//
// A game written for Chibi 2 plays ~45 clip names, many of them HOLD-AWARE (the same `attack` is an overhead chop with a
// sword, a thrust with a spear, a shot with a bow; chibi2-motion.js reads `rig.hold`). Writing them again for Kestrel
// would be months; instead every Chibi clip is baked for a Chibi rig with the same look and hold, then converted pose by
// pose onto the Kestrel bones:
//
//   * Both rigs rest with every bone UNROTATED (world-aligned), so a bone's world turn is what a clip says. A Kestrel bone
//     whose rest points somewhere else than Chibi's gets a fixed correction `off`: W_kestrel(b) = W_chibi(b) · off(b), so
//     its local turn is off(parent)⁻¹ · q_chibi(b) · off(b). Arms rest in an A-pose on Kestrel and hang straight on
//     Chibi: off(arm/elbow) turns the Kestrel segment onto "straight down, ABDUCT out" (Kestrel's torso is narrower than
//     its arms are long, so the hands hang a little wider than Chibi's to clear the hips). The hand's `off` maps Chibi's
//     hand axes (+y up the forearm, +z the thumb side) onto the real hand (handLayout d/t/n), so a weapon a clip AIMS
//     with the grip bone points exactly where Chibi points it, with the hilt through the real fist.
//   * Chibi has one spine bone and one neck: its chest turn is shared half and half by Kestrel's spine and chest, its
//     head turn by neck and head. Hips and root move by the leg-length ratio. Legs and feet map one to one.
//   * Two hands on one haft (a polearm, a staff, a two-hander, the lute's neck): Chibi's proportions are not Kestrel's,
//     so the left hand would miss. Wherever Chibi's left grip sits on the right item's axis, the left arm is solved
//     (two-bone IK) to put the Kestrel left grip at the same place on the RESIZED item (hold-scale.js), turned the same.
//   * Fingers: a grip preset round anything held, relaxed otherwise (Chibi has no fingers).
//   * idle / walk / run are hybrids: the kit's own legs, hips and spine (feet planted by IK, a real stride — see
//     `walkTV`/`runTV` in clips.js) with Chibi's arms, so a weapon is carried the way Chibi carries it.
//
//   const clip = retargetClip(krig, chibiRigFor(look), 'attack');
import * as THREE from 'three';
import { createRig as createChibiRig } from '../../../js/chibi2-geometry.js';
import { createClips as createChibiClips, ONE_SHOTS as CHIBI_ONE_SHOTS, HANDS_FREE as CHIBI_HANDS_FREE, CHIBI2_CLIP_SECONDS } from '../../../js/chibi2-motion.js';
import '../../../js/chibi2-motion-dual.js';      // registers dual / angling / standUp
import '../../../js/chibi2-motion-prof.js';      // registers the work loops
import '../../../js/chibi2-motion-rest.js';      // registers swimCrawl / swimTread / sitHold
import { createClips as createKitClips, Pose, helpers } from './clips.js';
import { itemRule, stretchPoint } from './hold-scale.js';

export const ABDUCT = 0.12;                 // extra arm spread (rad) over Chibi's at rest
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Qt = () => new THREE.Quaternion();
const I = new THREE.Quaternion();
const SIDES = [['L', -1], ['R', 1]];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Clip names that are a one-shot / want empty hands, on either system (a Chibi name keeps Chibi's meaning). */
export const isOneShot = name => CHIBI_ONE_SHOTS.has(name);
export const isHandsFree = name => CHIBI_HANDS_FREE.has(name);
/** Every clip a Chibi 2 rig can bake (the built-in ones and everything registered by the opt-in files above). */
export const chibiClipNames = () => Object.keys(CHIBI2_CLIP_SECONDS);
export const chibiClipSeconds = name => CHIBI2_CLIP_SECONDS[name];

/** A Chibi 2 rig for a look (only for baking its clips: proportions, race posture, roundness, hold). */
export function chibiRigFor({ body = {}, race = null, hold = null, heldId = null, stride = null } = {}) {
  const rig = createChibiRig(body, race);
  if (stride) rig.stride = { swing: stride.swing, kick: stride.kick, lift: stride.lift };   // batch 4: Chibi's gaits read it (a robe's shorter step)
  rig.hold = hold || { right: 'none', left: 'none', twoHand: false, dualTwo: false, dual: false };
  rig.heldId = heldId;       // which two-hander it is (a sword's hands meet at the hilt, an axe's spread up the haft)
  rig.v25 = true;            // the 2.5 arm placements (held a little off the chest: Kestrel's ribs are deeper than Chibi 2's)
  return rig;
}

// --------------------------------------------------------------------------------------------- the per-rig mapping
const maps = new WeakMap();
/** The fixed corrections for one Kestrel rig (cached on the rig). */
export function retargetMap(krig) {
  let m = maps.get(krig);
  if (m) return m;
  const W = n => V(...krig.byName[n].userData.world);
  m = { offArm: {}, offElbow: {}, offHand: {}, qB: {}, armDown: {}, legK: 0 };
  for (const [s, sg] of SIDES) {
    const target = V(sg * Math.sin(ABDUCT), -Math.cos(ABDUCT), 0);
    m.offArm[s] = Qt().setFromUnitVectors(W('elbow' + s).sub(W('arm' + s)).normalize(), target);
    m.offElbow[s] = Qt().setFromUnitVectors(W('hand' + s).sub(W('elbow' + s)).normalize(), target);
    m.armDown[s] = target;
    // Chibi hand axes in Kestrel bind space: +y back up the forearm (-d), +z the thumb side (t), +x = y × z
    const H = krig.hands[s], y = V(...H.d).negate().normalize();
    const z = V(...H.t); z.addScaledVector(y, -z.dot(y)).normalize();
    const x = V().crossVectors(y, z);
    m.qB[s] = Qt().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    m.offHand[s] = m.qB[s].clone().invert();
  }
  m.legK = W('legR').y - W('footR').y;
  maps.set(krig, m);
  return m;
}

// --------------------------------------------------------------------------------------------- reading a Chibi clip
function readClip(clip) {
  const q = {}, v = {};
  let times = null;
  for (const t of clip.tracks) {
    const [bone, prop] = t.name.split('.');
    times ||= t.times;
    if (prop === 'quaternion') q[bone] = t.values; else (v[bone] ||= {})[prop] = t.values;
  }
  return { q, v, times };
}
const quatAt = (arr, i, out) => arr ? out.set(arr[i * 4], arr[i * 4 + 1], arr[i * 4 + 2], arr[i * 4 + 3]) : out.identity();

/** Chibi world matrices for the bones on the way to both grips (frame i). */
function chibiWorld(crig, R, i) {
  const out = {}, m = new THREE.Matrix4(), q = Qt(), p = V(), one = V(1, 1, 1);
  for (const b of crig.bones) {
    if (!/^(root|hips|chest|head|arm|elbow|hand|grip)/.test(b.name)) continue;
    quatAt(R.q[b.name], i, q);
    p.copy(b.position);
    const pv = R.v[b.name]?.position;
    if (pv) p.set(pv[i * 3], pv[i * 3 + 1], pv[i * 3 + 2]);
    m.compose(p, q, one);
    out[b.name] = b.parent && b.parent.isBone ? out[b.parent.name].clone().multiply(m) : m.clone();
  }
  return out;
}

// --------------------------------------------------------------------------------------------- fingers
const TOOL_R = /^(prof|fish)/;
function fingerPlan(name, hold, gripScale) {
  const plan = {};
  for (const [s] of SIDES) {
    const kind = s === 'R' ? hold.right : hold.left;
    let f = 'relaxed';
    if (kind && kind !== 'none' && gripScale[s] > 0.5) f = kind === 'bow' ? 'bow' : 'grip';
    if (s === 'R' && TOOL_R.test(name) && name !== 'profGather') f = 'grip';      // the game's own tool / rod is in this hand
    if (s === 'L' && name === 'fishShow') f = 'grip';
    if (name === 'wave' && s === 'R') f = 'open';
    if (name === 'point' && s === 'R') f = 'point';
    if (name === 'cheer' || name === 'dance') f = 'open';
    plan[s] = f;
  }
  return plan;
}

// --------------------------------------------------------------------------------------------- the conversion
/** How both hands share the right-hand item: 'haft' (a two-hander: the left fist goes ON the haft), 'rel' (the lute:
 *  the left hand keeps Chibi's place on the neck), or null. */
const twoHandMode = h => !h || h.dualTwo ? null : h.twoHand ? 'haft' : h.right === 'lute' && (h.left || 'none') === 'none' ? 'rel' : null;
const SWIM = new Set(['swim', 'swimBack', 'swimSide', 'swimCrawl', 'swimTread']);
const NO_FLOOR = new Set([...SWIM, 'ride', 'rideGallop', 'boat', 'sit']);

/**
 * One Chibi clip as a Kestrel clip. `krig` = the Kestrel rig (kit rig.js createRig); `crig` = chibiRigFor(...).
 * `bones` limits which Kestrel bones get tracks (null = every body bone).
 */
export function retargetClip(krig, crig, name, { bones = null } = {}) {
  const chibiClip = createChibiClips(crig, [name])[0];
  const R = readClip(chibiClip), n = R.times.length;
  const M = retargetMap(krig), B = krig.byName, hold = crig.hold;
  const ratio = M.legK / crig.leg;
  const restC = crig.byName.hips.position.y, hipsRest = B.hips.userData.rest;
  const keyed = krig.bones.filter(b => !/^(jaw|lip|mouth|eye|pupil|lid|brow|cheek|hair)/.test(b.name) && (!bones || bones.has(b.name)));
  const Q = new Pose(krig), H = helpers(krig);
  const qv = keyed.map(() => new Float32Array(n * 4)), hv = new Float32Array(n * 3), rv = new Float32Array(n * 3);
  const sv = { L: new Float32Array(n * 3), R: new Float32Array(n * 3) };
  const qc = {}, tmp = Qt(), tmp2 = Qt();
  const both = isHandsFree(name) ? null : twoHandMode(hold), rule = itemRule(hold.right);
  const floor = P_floor(krig), swim = SWIM.has(name), noFloor = NO_FLOOR.has(name);
  const get = bn => quatAt(R.q[bn], 0, qc[bn] ||= Qt());
  for (let i = 0; i < n; i++) {
    Q.reset();
    const c = bn => quatAt(R.q[bn], i, qc[bn] ||= Qt());
    Q.set('root', c('root'));
    Q.set('hips', c('hips'));
    const ch = Qt().slerpQuaternions(I, c('chest'), 0.5), hd = Qt().slerpQuaternions(I, c('head'), 0.5);
    Q.set('spine', ch).set('chest', ch).set('neck', hd).set('head', hd);
    const gripScale = {};
    for (const [s, sg] of SIDES) {
      // the upper arm, with the clavicle riding up as the arm rises above the shoulder
      const armW = c('arm' + s).clone().multiply(M.offArm[s]);
      const up = M.armDown[s].clone().applyQuaternion(c('arm' + s)).y;
      const clav = Qt().setFromAxisAngle(V(0, 0, 1), sg * 0.24 * smooth(-0.35, 0.95, up));
      Q.set('clav' + s, clav);
      Q.set('arm' + s, clav.clone().invert().multiply(armW));
      Q.set('elbow' + s, M.offArm[s].clone().invert().multiply(c('elbow' + s)).multiply(M.offElbow[s]));
      Q.set('hand' + s, M.offElbow[s].clone().invert().multiply(c('hand' + s)).multiply(M.offHand[s]));
      Q.set('grip' + s, M.qB[s].clone().multiply(c('grip' + s)).multiply(M.offHand[s]));
      for (const lb of ['leg', 'knee', 'foot']) Q.set(lb + s, c(lb + s));
      const g = R.v['grip' + s]?.scale;
      gripScale[s] = g ? g[i * 3] : 1;
      sv[s].set([gripScale[s], gripScale[s], gripScale[s]], i * 3);
    }
    const hp = R.v.hips?.position, rp = R.v.root?.position;
    if (hp) Q.hips((hp[i * 3]) * ratio, (hp[i * 3 + 1] - restC) * ratio, (hp[i * 3 + 2]) * ratio);
    const root = rp ? V(rp[i * 3] * ratio, rp[i * 3 + 1] * ratio, rp[i * 3 + 2] * ratio) : V();
    // swimming: the game puts the feet a fixed depth under the surface for Chibi's body, so the Kestrel body is lifted to
    // where Chibi's is (its neck at Chibi's head bone), not by the leg ratio, or it would swim half out of the water
    if (swim) {
      const Wc = chibiWorld(crig, R, i), hy = V().setFromMatrixPosition(Wc.head).y;
      root.y += hy - (V().setFromMatrixPosition(Q.world('neck')).y + root.y);
    }
    // two hands on one haft
    if (both && gripScale.R > 0.5) twoHandFix(Q, krig, crig, R, i, M, rule, both);
    // feet never under the ground (Chibi's short shins hid it; sitting and kneeling put Kestrel's through the floor)
    if (!noFloor) for (const [s] of SIDES) {
      const fw = Q.world('foot' + s), fy = V().setFromMatrixPosition(fw).y + root.y;
      if (fy >= floor) continue;
      const ft = V().setFromMatrixPosition(fw); ft.y += floor - fy;
      const fq = Qt(); fw.decompose(V(), fq, V());
      const kn = V().setFromMatrixPosition(Q.world('knee' + s)), lg = V().setFromMatrixPosition(Q.world('leg' + s));
      const pole = kn.sub(lg), along = ft.clone().sub(lg).normalize(); pole.addScaledVector(along, -pole.dot(along));
      Q.ik('leg' + s, 'knee' + s, 'foot' + s, ft, pole.lengthSq() > 1e-6 ? pole.normalize() : V(0, 0, 1));
      Q.worldRot('foot' + s, fq);
    }
    // fingers last (children of the hands: independent of the IK)
    const fp = fingerPlan(name, hold, gripScale);
    for (const [s] of SIDES) H.fingers(Q, s, fp[s]);
    keyed.forEach((b, j) => { const q = Q.q.get(b.name) || I; tmp.copy(q).normalize(); qv[j].set([tmp.x, tmp.y, tmp.z, tmp.w], i * 4); });
    hv.set([hipsRest.x + Q.hipOff.x, hipsRest.y + Q.hipOff.y, hipsRest.z + Q.hipOff.z], i * 3);
    rv.set([root.x, root.y, root.z], i * 3);
  }
  void get; void tmp2;
  for (const arr of qv) for (let i = 4; i < arr.length; i += 4) {
    if (arr[i] * arr[i - 4] + arr[i + 1] * arr[i - 3] + arr[i + 2] * arr[i - 2] + arr[i + 3] * arr[i - 1] < 0) for (let k = 0; k < 4; k++) arr[i + k] = -arr[i + k];
  }
  const tracks = keyed.map((b, j) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', R.times, qv[j]));
  if (!bones || bones.has('hips')) tracks.push(new THREE.VectorKeyframeTrack('hips.position', R.times, hv));
  if (!bones || bones.has('root')) tracks.push(new THREE.VectorKeyframeTrack('root.position', R.times, rv));
  for (const [s] of SIDES) if (!bones || bones.has('grip' + s)) tracks.push(new THREE.VectorKeyframeTrack('grip' + s + '.scale', R.times, sv[s]));
  return new THREE.AnimationClip(name, chibiClip.duration, tracks);
}

/** The ankle may not go below this (bind ankle height, a little under for a rolled foot). */
const P_floor = krig => krig.byName.footR.userData.world[1] * 0.8;
/**
 * The Kestrel left grip onto the right-hand item. 'haft': Chibi's left fist is only NEAR a two-hander's haft (its fists
 * are balls; in `ready` it sits 27 cm off it), so while it is within reach it is put ON the haft — a sword's at the
 * pommel end of the hilt, an axe's or a halberd's further up — turned like the right fist. 'rel': exactly where Chibi
 * has it (the lute's neck), resized.
 */
function twoHandFix(Q, krig, crig, R, i, M, rule, mode) {
  const Wc = chibiWorld(crig, R, i);
  const rel = Wc.gripR.clone().invert().multiply(Wc.gripL);
  const rp = V().setFromMatrixPosition(rel), rq = Qt().setFromRotationMatrix(rel);
  const off = Math.hypot(rp.x, rp.z);
  let w = 1;
  if (mode === 'haft') {
    w = 1 - smooth(0.45, 0.75, off);
    if (w <= 0.001 || Math.abs(rp.y) > 1.2) return;
    const sword = /sword|blade|katana|claymore/.test(String(crig.heldId || ''));
    const [lo, hi] = sword ? [0.09, 0.1] : crig.hold.right === 'heavy' ? [0.2, 0.34] : [0.24, 0.5];
    const sy = sword ? 1 : (rp.y < 0 ? -1 : 1);
    rp.set(0, sy * Math.max(lo, Math.min(hi, Math.abs(rp.y))), 0);
    rq.identity();
  }
  const before = ['armL', 'elbowL', 'handL'].map(b => (Q.q.get(b) || I).clone());
  // the Chibi grip frame in Kestrel world = gripR bone world · B_R
  const WgR = Q.world('gripR'), frameR = WgR.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(M.qB.R));
  const p = stretchPoint(rule, rp.x, rp.y, rp.z);
  const target = V(...p).applyMatrix4(frameR);
  const qFrameR = Qt().setFromRotationMatrix(frameR);
  const gripLWorld = qFrameR.clone().multiply(rq).multiply(M.offHand.L);          // bone gripL world rotation
  const handLWorld = gripLWorld.clone().multiply((Q.q.get('gripL') || I).clone().invert());
  const gOff = krig.byName.gripL.userData.rest.clone().applyQuaternion(handLWorld);
  let wrist = target.clone().sub(gOff);
  const sh = V().setFromMatrixPosition(Q.world('armL')), el = V().setFromMatrixPosition(Q.world('elbowL'));
  // out of the left arm's reach (Kestrel's arms are shorter for its shoulders than Chibi's): bring the item — the right
  // hand with it — that much nearer the left shoulder, turned as it was
  const reach = (krig.byName.elbowL.userData.rest.length() + krig.byName.handL.userData.rest.length()) * 0.96;
  const short = wrist.distanceTo(sh) - reach;
  if (short > 0) {
    const shift = sh.clone().sub(wrist).normalize().multiplyScalar(short);
    const hR = Q.world('handR'), hRq = Qt(); hR.decompose(V(), hRq, V());
    const hRp = V().setFromMatrixPosition(hR).add(shift);
    const shR = V().setFromMatrixPosition(Q.world('armR')), elR = V().setFromMatrixPosition(Q.world('elbowR'));
    const poleR = elR.sub(shR), alR = hRp.clone().sub(shR).normalize(); poleR.addScaledVector(alR, -poleR.dot(alR));
    Q.ik('armR', 'elbowR', 'handR', hRp, poleR.lengthSq() > 1e-6 ? poleR.normalize() : V(1, -0.4, -0.3));
    Q.worldRot('handR', hRq);
    wrist = wrist.add(shift);
  }
  const pole = el.clone().sub(sh);
  const along = wrist.clone().sub(sh).normalize();
  pole.addScaledVector(along, -pole.dot(along));
  if (pole.lengthSq() < 1e-6) pole.set(-1, -0.4, -0.3);
  Q.ik('armL', 'elbowL', 'handL', wrist, pole.normalize());
  Q.worldRot('handL', handLWorld);
  if (w < 0.999) ['armL', 'elbowL', 'handL'].forEach((b, k) => Q.get(b).slerpQuaternions(before[k], Q.get(b).clone(), w));
  return w;
}

// --------------------------------------------------------------------------------------------- hybrids
const ARM_BONES = /^(clav|arm|elbow|hand|grip|thumb|index|middle|ring|pinky)/;
const HYBRID = { idle: 'idle', walk: 'walkTV', run: 'runTV' };
/** How far one cycle of the hybrid gait carries the body (m), for a game that sets the rate from its speed. */
export function gaitDistance(krig, name) {
  const k = krig.P.k, sw = krig.stride?.swing || 1;     // batch 4: a robe's shorter step covers less ground per cycle
  return name === 'walk' ? 0.84 * k * sw / 0.6 : name === 'run' ? 1.3 * k * sw / 0.36 : 0;
}
/** The angle a leg points forward at, per frame, for phase matching. */
function legForward(clip, legName, rest) {
  const t = clip.tracks.find(tr => tr.name === legName + '.quaternion');
  const q = Qt(), out = [];
  for (let i = 0; i < t.times.length; i++) out.push(rest.clone().applyQuaternion(quatAt(t.values, i, q)).z);
  return { times: t.times, z: out };
}
const argmax = a => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);

/**
 * A Kestrel clip for a game clip name: the hybrid for idle / walk / run, the plain conversion otherwise.
 * Never throws for a name Chibi does not know (it bakes Chibi's fallback, idle).
 */
export function gameClip(krig, crig, name) {
  const kitName = HYBRID[name];
  if (!kitName) return retargetClip(krig, crig, name);
  const kit = createKitClips(krig, [kitName])[0];
  const arms = new Set(krig.bones.map(b => b.name).filter(b => ARM_BONES.test(b)));
  const conv = retargetClip(krig, crig, name, { bones: arms });
  // phase: the left leg furthest forward in both
  let shift = 0;
  if (name !== 'idle') {
    const chibiClip = createChibiClips(crig, [name])[0];
    const c = legForward(chibiClip, 'legL', V(0, -1, 0));
    const kRest = V(...krig.byName.kneeL.userData.world).sub(V(...krig.byName.legL.userData.world)).normalize();
    const k = legForward(kit, 'legL', kRest);
    shift = c.times[argmax(c.z)] / chibiClip.duration - k.times[argmax(k.z)] / kit.duration;
  }
  const D = kit.duration, Dc = conv.duration, tracks = kit.tracks.filter(t => !arms.has(t.name.split('.')[0]));
  const steps = Math.max(8, Math.round(D * 30)), times = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++) times[i] = i / steps * D;
  for (const t of conv.tracks) {
    const size = t.getValueSize(), out = new Float32Array((steps + 1) * size), it = t.createInterpolant();
    for (let i = 0; i <= steps; i++) {
      const u = (((i / steps) + shift) % 1 + 1) % 1;
      out.set(it.evaluate(u * Dc), i * size);
    }
    tracks.push(t.name.endsWith('.quaternion') ? new THREE.QuaternionKeyframeTrack(t.name, times, out) : new THREE.VectorKeyframeTrack(t.name, times, out));
  }
  return new THREE.AnimationClip(name, D, tracks);
}

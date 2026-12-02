// Extra clips for Tabard, ported from Chibi 2.6's procedural motion (effort test "medium", 2026-12-02).
//
//   import { addAnims } from './tabard-anims.js';
//   const t = await createTabard({ body: 'male', items: [...] });
//   const x = await addAnims(t);           // once per Tabard
//   x.play('twohand');                     // twohand | dual | dualR | dualL | bow | run2
//   ... each frame: t.update(dt)           // (addAnims wraps update: calm is faded out while these clips play)
//
// HOW THE CLIPS ARE MADE (all at load time, per body and per weapon in the hands — no Blender, no baked Tabard data):
//   chibi-src.json   Chibi 2.6's own clips (twinSlam with a greatsword, dualCross / dualSlashR / dualSlashL with two
//                    swords, shoot with a bow), sampled at 60 fps on a real 2.6 rig by bake.html: every bone's turn and
//                    place in the body's frame. Chibi's rest pose is arms straight down, so a bone's turn IS its change
//                    from rest.
//   retarget         Chibi's "R" side is the +x side, Tabard's hand_r the -x side: the motion is mirrored across the
//                    body's middle first, so the main hand stays the main hand. Each Tabard bone then gets the same
//                    change from a MATCHING rest: Tabard rests in a T-pose, so its arms are first swung straight down
//                    (palms in, elbow hinge on the side axis — Chibi's rest). Spine: Chibi has one chest bone, Tabard
//                    three spine bones + neck; the turn is shared out along them. Clavicles shrug a little when an arm
//                    goes overhead (Chibi has none; a Tabard shoulder pinches without it).
//   tone-down        Chibi is a cartoon: hips and chest turn up to 70°, stances are wide. Those are scaled down
//                    (TONE below) for a tall body; arm directions are kept, since they carry the weapon.
//   weapons          The weapon is not left to the hand: Chibi's grip bone says where the blade points and which way
//                    its edge faces; Tabard's hand is turned so ITS weapon (on its own socket) points the same way.
//                    Twist the wrist cannot take goes half into the forearm. A two-hander's off hand and the bow's
//                    draw hand are put ON the weapon by two-bone IK (elbow hinge kept, elbow down and out).
//   run2             Authored here, not from Chibi: a grounded jog. The feet follow a path in the body's frame that moves
//                    backwards at exactly the running speed while planted (no sliding by construction, then measured),
//                    heel → flat → toe pivots, a low swing (feet barely leave the ground), the hips drop on each step,
//                    pelvis / chest counter-turn, the arms pump with bent elbows. Legs by two-bone IK.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { blendTo } from '../../../js/anim-blend.js';
import { fitCapsules } from '../../js/cloth.js';

const HERE = new URL('./', import.meta.url);
const TABARD = new URL('../../', import.meta.url);
const DEG = Math.PI / 180, FPS = 60;
let SRC = null, LIB = null;
const srcData = () => SRC ??= fetch(new URL('chibi-src.json', HERE)).then(r => r.json());
const libData = () => LIB ??= new GLTFLoader().loadAsync(new URL('models/anims.glb', TABARD).href);

/** How much of Chibi's cartoon motion a tall body keeps (1 = all). */
export const TONE = { hipsTurn: 0.6, chestTurn: 0.7, lean: 0.8, legs: 0.75, bob: 0.7, stanceDrop: 0.7 };

/** The clips this module adds: name -> [Chibi source clip, what it is]. */
export const EXTRA_CLIPS = {
  twohand: ['twohand:twinSlam', 'Two-handed overhead swing (Chibi twinSlam)'],
  dual: ['dual:dualCross', 'Dual-wield cross cut, both blades (Chibi dualCross)'],
  dualR: ['dual:dualSlashR', 'Dual-wield main-hand cut (Chibi dualSlashR)'],
  dualL: ['dual:dualSlashL', 'Dual-wield off-hand cut (Chibi dualSlashL)'],
  bow: ['bow:shoot', 'Bow draw, hold, release (Chibi shoot, retimed with a hold)'],
  run2: [null, 'Grounded run (new, authored for Tabard)'],
};
const ONCE = new Set(['twohand', 'dual', 'dualR', 'dualL', 'bow']);

// ------------------------------------------------------------------------------------------------ small math helpers
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const mirrorQ = a => new THREE.Quaternion(a[3], -a[4], -a[5], a[6]);          // from a chibi record [px,py,pz,qx,qy,qz,qw]
const mirrorP = a => V(-a[0], a[1], a[2]);
const rawQ = a => new THREE.Quaternion(a[3], a[4], a[5], a[6]);
const mirrorV = v => V(-v.x, v.y, v.z);
const fromTo = (a, b) => Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const ss = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const scaleQ = (q, k) => Q().slerp(q, k);                                     // identity -> q by k
/** Split q into a twist about `axis` and the swing that is left: q = swing * twist. */
function swingTwist(q, axis) {
  const p = V(q.x, q.y, q.z).projectOnVector(axis);
  const tw = new THREE.Quaternion(p.x, p.y, p.z, q.w); if (tw.lengthSq() < 1e-12) tw.identity(); else tw.normalize();
  const sw = q.clone().multiply(tw.clone().invert());
  return { swing: sw, twist: tw };
}
const qAngle = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

// ------------------------------------------------------------------------------------------------ the Tabard skeleton
/** Bind-pose locals and the body-frame FK for one Tabard instance. */
function skeletonInfo(t) {
  let body = null; t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') body = o; });
  const keep = Object.values(t.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]);
  body.skeleton.pose();
  const bind = {}; for (const [n, b] of Object.entries(t.bones)) bind[n] = { q: b.quaternion.clone(), p: b.position.clone() };
  for (const [b, q, p] of keep) { b.quaternion.copy(q); b.position.copy(p); }
  // bones in parent-first order, and the static frame above 'root' (Armature) in the body (group) frame
  const order = []; (function walk(b) { order.push(b.name); for (const c of b.children) if (c.isBone) walk(c); })(t.bones.root);
  const parent = {}; for (const n of order) parent[n] = t.bones[n].parent?.isBone ? t.bones[n].parent.name : null;
  t.group.updateMatrixWorld(true);
  const top = new THREE.Matrix4().copy(t.group.matrixWorld).invert().multiply(t.bones.root.parent.matrixWorld);
  const topQ = Q(), topP = V(), s = V(); top.decompose(topP, topQ, s);
  /** body-frame world turn + place of every bone from locals {name: {q, p}} */
  function fk(loc) {
    const W = {};
    for (const n of order) {
      const l = loc[n] || bind[n], pa = parent[n];
      if (!pa) W[n] = { q: topQ.clone().multiply(l.q), p: l.p.clone().multiply(s).applyQuaternion(topQ).add(topP) };
      else { const P = W[pa]; W[n] = { q: P.q.clone().multiply(l.q), p: l.p.clone().applyQuaternion(P.q).add(P.p) }; }
    }
    return W;
  }
  const rest = fk(bind);
  const kids = {}; for (const n of order) if (parent[n]) (kids[parent[n]] ||= []).push(n);
  /** set bone n's body-frame turn (and place, if given); everything under it keeps its local turn and rides along */
  function setBone(W, n, q, p = null) {
    const sub = []; (function g(m) { for (const c of kids[m] || []) { sub.push(c); g(c); } })(n);
    const locs = sub.map(c => W[parent[c]].q.clone().invert().multiply(W[c].q));
    W[n].q.copy(q); if (p) W[n].p.copy(p);
    sub.forEach((c, i) => { const P = W[parent[c]]; W[c].q = P.q.clone().multiply(locs[i]); W[c].p = bind[c].p.clone().applyQuaternion(P.q).add(P.p); });
  }
  const len = (a, b) => rest[a].p.distanceTo(rest[b].p);
  return { body, bind, order, parent, fk, rest, topQ, topP, len, setBone };
}

// ------------------------------------------------------------------------------------------------ two-bone IK
/**
 * Put the end of a two-bone chain (a -> b -> c) at `target`. W = body-frame pose (edited in place for a and b).
 * `pole`: where the middle joint should point (a direction). `hingeLocal`: the joint's hinge axis in a's own frame
 * (the side the chain bends toward is kept). Returns the reach error (m) — 0 when the target is in reach.
 */
function ik2(W, S, a, b, c, target, pole, hingeLocal) {
  const A = W[a].p, L1 = S.len(a, b), L2 = S.len(b, c);
  const d0 = target.clone().sub(A), dist = d0.length();
  const d = THREE.MathUtils.clamp(dist, Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4), u = d0.clone().divideScalar(dist || 1);
  const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)); if (n.lengthSq() < 1e-8) n.set(0, 0, 1).addScaledVector(u, -u.z); n.normalize();
  const E = A.clone().addScaledVector(u, x).addScaledVector(n, h);
  const T = A.clone().addScaledVector(u, d);
  // upper bone: its +Y onto A->E, rolled so its hinge axis lies along the bend plane's normal
  const up = E.clone().sub(A).normalize();
  let qa = fromTo(V(0, 1, 0).applyQuaternion(W[a].q), up).multiply(W[a].q);
  // the bend plane's normal: up x (T - E) = -h d (u x n), so it is -(u x n) — defined even when the arm is straight
  // (taking it from the bent segments made the roll jump the moment a straight arm started to bend)
  const plane = u.clone().cross(n).negate().normalize();
  {
    const hw = hingeLocal.clone().applyQuaternion(qa); hw.addScaledVector(up, -hw.dot(up)).normalize();
    const pl = plane.clone().addScaledVector(up, -plane.dot(up)).normalize();
    const ang = Math.atan2(hw.clone().cross(pl).dot(up), hw.dot(pl));
    qa = Q().setFromAxisAngle(up, ang).multiply(qa);
  }
  S.setBone(W, a, qa);                                                // b rides along (its local turn kept)
  const qb = fromTo(V(0, 1, 0).applyQuaternion(W[b].q), T.clone().sub(W[b].p)).multiply(W[b].q);
  S.setBone(W, b, qb);
  return Math.max(0, dist - d);
}

// ------------------------------------------------------------------------------------------------ the module
export async function addAnims(t, opts = {}) {
  const [src, lib] = await Promise.all([srcData(), libData()]);
  const S = skeletonInfo(t);
  const R = S.rest;
  // the arms' matching rest: the T-pose arm swung straight down about the shoulder (palms in, elbow hinge on the side)
  const armDown = { r: Q().setFromAxisAngle(V(0, 0, 1), 90 * DEG), l: Q().setFromAxisAngle(V(0, 0, 1), -90 * DEG) };
  const cal = {};
  for (const s of ['l', 'r']) for (const b of ['upperarm', 'lowerarm', 'hand']) cal[`${b}_${s}`] = armDown[s].clone().multiply(R[`${b}_${s}`].q);
  // hinge axes in the upper bone's own frame (elbow: forearm comes forward; knee: shin goes back)
  const hinge = {};
  for (const s of ['l', 'r']) {
    hinge['upperarm_' + s] = V(-1, 0, 0).applyQuaternion(cal['upperarm_' + s].clone().invert());
    hinge['thigh_' + s] = V(1, 0, 0).applyQuaternion(R['thigh_' + s].q.clone().invert());
  }
  // a closed hand holding a handle: the library's Sword_Idle fist (fingers only), eased a little open
  const fingerRe = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
  const fist = {};
  {
    const clip = lib.animations.find(c => c.name === 'Sword_Idle') || lib.animations.find(c => c.name === 'Idle_Loop');
    for (const tr of clip.tracks) {
      const [bn, prop] = tr.name.split('.'); if (prop !== 'quaternion' || !fingerRe.test(bn) || !S.bind[bn]) continue;
      fist[bn] = new THREE.Quaternion().fromArray(tr.values, 0);
    }
    // the left hand in Sword_Idle is not on a handle: use the right fist mirrored (bone frames are mirror images)
    for (const n of Object.keys(fist)) if (n.endsWith('_r')) {
      const l = n.slice(0, -1) + 'l', q = fist[n];
      if (S.bind[l]) fist[l] = new THREE.Quaternion(q.x, -q.y, -q.z, q.w);
    }
  }
  const handPose = (loc, side, k) => {
    for (const n of Object.keys(fist)) if (n.endsWith('_' + side)) loc[n] = { q: S.bind[n].q.clone().slerp(fist[n], k), p: S.bind[n].p };
  };

  // ---- weapons in the hands: holder (socket) frames and the weapon's own axes, read from what is attached right now
  function weaponInfo(side) {
    const hb = t.bones['hand_' + side]; let holder = null;
    for (const c of hb.children) if (!c.isBone && c.visible !== false && c.userData.tbExtra !== 'string') { holder = c; break; }
    if (!holder) return null;
    const pos = V(), q = Q(), sc = V(); holder.matrix.decompose(pos, q, sc);
    // the weapon's extent in the holder frame
    holder.updateWorldMatrix(true, true);
    const inv = holder.matrixWorld.clone().invert(), box = new THREE.Box3(), v = V();
    holder.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, mm = inv.clone().multiply(m.matrixWorld);
      for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(mm)); });
    // sample points along the weapon (holder frame; the part in and next to the fist left out) for the body-clear pass
    const pts = []; holder.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, mm = inv.clone().multiply(m.matrixWorld), st = Math.max(1, Math.floor(p.count / 160));
      for (let i = 0; i < p.count; i += st) { const x = V().fromBufferAttribute(p, i).applyMatrix4(mm); if (x.length() > 0.13 / sc.x) pts.push(x); } });
    const size = box.getSize(V());
    // long axis is +Z (the props / fal files are turned so); the edge (blade width / bow depth) is the wider of X, Y
    const edge = size.x >= size.y ? V(1, 0, 0) : V(0, 1, 0);
    return { holder, pos, q, scale: sc.x, box, size, long: V(0, 0, 1), edge, tip: box.max.z, butt: box.min.z, pts };
  }

  /** the left-hand copy of the main-hand weapon (dual wield): the right holder mirrored across the body's middle */
  function holdOffhandCopy(on = true) {
    for (const c of [...t.bones.hand_l.children]) if (c.userData.tbExtra === 'offcopy') c.parent.remove(c);
    if (!on) return null;
    const w = weaponInfo('r'); if (!w) return null;
    const M = new THREE.Matrix4().makeScale(-1, 1, 1);
    const hr = new THREE.Matrix4().compose(R.hand_r.p, R.hand_r.q, V(1, 1, 1)), hl = new THREE.Matrix4().compose(R.hand_l.p, R.hand_l.q, V(1, 1, 1));
    const Wr = hr.clone().multiply(w.holder.matrix), Wl = M.clone().multiply(Wr).multiply(M);
    const copy = w.holder.clone(true); copy.userData.tbExtra = 'offcopy'; copy.name = w.holder.name.replace('@hand_r', '@hand_l');
    copy.matrixAutoUpdate = false; copy.matrix.copy(hl.invert().multiply(Wl));
    t.bones.hand_l.add(copy); return copy;
  }

  // ---- Chibi frame -> Tabard body-frame pose
  const CPAR = { hips: null, chest: 'hips', head: 'chest' };
  for (const s of ['L', 'R']) Object.assign(CPAR, { ['arm' + s]: 'chest', ['elbow' + s]: 'arm' + s, ['hand' + s]: 'elbow' + s, ['grip' + s]: 'hand' + s, ['leg' + s]: 'hips', ['knee' + s]: 'leg' + s, ['foot' + s]: 'knee' + s });
  const tone = (q, kTurn, kLean) => {     // a turn about the up axis scaled by kTurn, the rest (lean / bend) by kLean
    const { swing, twist } = swingTwist(q, V(0, 1, 0));
    return scaleQ(swing, kLean).multiply(scaleQ(twist, kTurn));
  };
  /**
   * One Chibi frame on Tabard. Chibi's turns are read as locals (child relative to parent), toned, and put back
   * together, so everything above a toned joint rides the toned turn (the arms ride the toned chest). `yaw`: an
   * extra turn of the upper body about the up axis (the bow: so the arrow flies along the body's facing).
   */
  function chibiPose(clipKey, fi, { yaw = 0 } = {}) {
    const c = src.clips[clipKey], rig = src.rigs[c.rig], fr = c.frames[Math.min(fi, c.frames.length - 1)], rest = rig.rest;
    const ix = n => rig.names.indexOf(n), g = n => fr[ix(n)];
    // mirrored: Chibi 'R' (+x) becomes the body's right (-x) = Tabard *_r
    const Dw = n => mirrorQ(g(n));
    const loc = n => (CPAR[n] ? Dw(CPAR[n]).invert() : Q()).multiply(Dw(n));
    const Dh = tone(Dw('hips'), TONE.hipsTurn, TONE.lean);
    const Y = Q().setFromAxisAngle(V(0, 1, 0), yaw);
    const Dc = Y.clone().multiply(Dh).multiply(tone(loc('chest'), TONE.chestTurn, TONE.lean));
    const Dhd = Dc.clone().multiply(tone(loc('head'), 0.8, 0.8));
    const C = Dc.clone().multiply(Dw('chest').invert());          // what toning did to the upper body: the arms ride it
    const tw = {};
    const Dh2 = Q().setFromAxisAngle(V(0, 1, 0), yaw * 0.25).multiply(Dh);
    tw.pelvis = Dh2.clone().multiply(R.pelvis.q);
    tw.spine_01 = Dh2.clone().slerp(Dc, 0.34).multiply(R.spine_01.q);
    tw.spine_02 = Dh2.clone().slerp(Dc, 0.67).multiply(R.spine_02.q);
    tw.spine_03 = Dc.clone().multiply(R.spine_03.q);
    tw.neck_01 = Dc.clone().slerp(Dhd, 0.5).multiply(R.neck_01.q);
    tw.Head = Dhd.clone().multiply(R.Head.q);
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      tw['upperarm_' + ts] = C.clone().multiply(Dw('arm' + cs)).multiply(cal['upperarm_' + ts]);
      tw['lowerarm_' + ts] = C.clone().multiply(Dw('elbow' + cs)).multiply(cal['lowerarm_' + ts]);
      tw['hand_' + ts] = C.clone().multiply(Dw('hand' + cs)).multiply(cal['hand_' + ts]);
    }
    // hips place: Chibi's change from its rest (mirrored), toned, scaled to the longer leg
    const legScale = S.len('thigh_r', 'foot_r') / (rest[ix('hips')][1] - rest[ix('footR')][1]);
    const dP = mirrorP(g('hips')).sub(mirrorP(rest[ix('hips')]));
    dP.y *= TONE.stanceDrop; dP.x *= TONE.bob; dP.z *= TONE.bob;
    const pelvisP = R.pelvis.p.clone().add(dP.multiplyScalar(legScale));
    // feet: where Chibi's foot moved from its rest, scaled and toned (a narrower, shorter stance) — for leg IK
    const feet = {};
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      const d = mirrorP(g('foot' + cs)).sub(mirrorP(rest[ix('foot' + cs)])).multiplyScalar(legScale);
      d.x *= TONE.legs; d.z *= TONE.legs;
      feet[ts] = { ank: R['foot_' + ts].p.clone().add(d), rot: tone(Dw('foot' + cs), TONE.legs, TONE.legs), knee: Dw('leg' + cs) };
    }
    // the grips (weapon frames): axis directions, mirrored exactly, turned with the toned upper body
    const grip = {};
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      const q = rawQ(g('grip' + cs)), ax = v => mirrorV(v.applyQuaternion(q)).applyQuaternion(C);
      grip[ts] = { down: ax(V(0, -1, 0)), x: ax(V(1, 0, 0)), y: ax(V(0, 1, 0)), z: ax(V(0, 0, 1)) };
    }
    return { tw, pelvisP, grip, feet };
  }
  /** legs onto the feet (two-bone IK, knee forward and a little out), the foot turned as Chibi's, toned */
  function plantFeet(W, feet) {
    let err = 0;
    for (const s of ['l', 'r']) {
      const f = feet[s];
      const pole = V(0, 0, 1).applyQuaternion(f.knee).add(V(s === 'l' ? 0.15 : -0.15, 0, 0));
      err += ik2(W, S, 'thigh_' + s, 'calf_' + s, 'foot_' + s, f.ank, pole, hinge['thigh_' + s]);
      S.setBone(W, 'foot_' + s, f.rot.clone().multiply(R['foot_' + s].q));
    }
    return err;
  }

  /** body-frame target turns -> locals for every bone, FK'd (W) */
  function solveLocals(tw, pelvisP) {
    const loc = {};
    let W = {};
    for (const n of S.order) {
      const pa = S.parent[n], b = S.bind[n];
      const Pq = pa ? W[pa].q : S.topQ, Pp = pa ? W[pa].p : S.topP;
      let q = b.q.clone(), p = b.p.clone();
      if (tw[n]) q = Pq.clone().invert().multiply(tw[n]);
      if (n === 'pelvis' && pelvisP) p = pelvisP.clone().sub(Pp).applyQuaternion(Pq.clone().invert());
      loc[n] = { q, p };
      const wq = Pq.clone().multiply(q), wp = pa ? p.clone().applyQuaternion(Pq).add(Pp) : p.clone().applyQuaternion(S.topQ).add(S.topP);
      W[n] = { q: wq, p: wp };
    }
    return { loc, W };
  }
  const relocal = W => {    // body-frame turns -> locals (after IK edits)
    const loc = {};
    for (const n of S.order) { const pa = S.parent[n]; loc[n] = { q: (pa ? W[pa].q : S.topQ).clone().invert().multiply(W[n].q), p: null }; }
    return loc;
  };

  /** turn hand `side` so its weapon points along `dir` with its edge along `edgeDir`; wrist twist shared with the forearm */
  const prevHand = {};      // last frame's solved hand turn per side: the edge sign that keeps the wrist steady wins
  function aimWeapon(W, side, w, dir, edgeDir, maxWrist = 80 * DEG) {
    const hb = 'hand_' + side, lb = 'lowerarm_' + side;
    const A = dir.clone().normalize(), Cn = edgeDir.clone().addScaledVector(A, -edgeDir.dot(A)).normalize();
    // the blade points where Chibi points it; the roll about the blade is chosen: Chibi's edge, or up to 90 degrees off
    // it (or the other edge) when that spares the wrist — Chibi's wrists are cartoon-loose, Tabard's are not
    const rolls = []; for (let k = -6; k <= 6; k++) rolls.push(k * 15 * DEG);
    let best = null;
    for (const sg of [1, -1]) for (const r of rolls) {
      const C = Cn.clone().multiplyScalar(sg).applyAxisAngle(A, r), B = A.clone().cross(C);
      const a = w.long, c = w.edge, b = a.clone().cross(c);
      const Mt = new THREE.Matrix4().makeBasis(C, B, A), Ms = new THREE.Matrix4().makeBasis(c, b, a);
      const H = Q().setFromRotationMatrix(Mt.multiply(Ms.invert()));      // holder world turn
      const hand = H.multiply(w.q.clone().invert());
      const wrist = W[lb].q.clone().invert().multiply(hand).angleTo(S.bind[hb].q);
      const ang = wrist + Math.abs(r) * (w.rollCost ?? 0.35) + (prevHand[side] ? 1.5 * hand.angleTo(prevHand[side]) : 0);
      if (!best || ang < best.ang) best = { hand, ang, sg, r };
    }
    let local = W[lb].q.clone().invert().multiply(best.hand);
    // the wrist relative to its bind turn: twist about the forearm goes half into the forearm, the bend is limited
    const rel = S.bind[hb].q.clone().invert().multiply(local), axis = V(0, 1, 0);
    const { swing, twist } = swingTwist(rel, axis);
    const half = scaleQ(twist, 0.5);
    // forearm takes half the twist (about its own long axis): the forearm stays where it is, its roll changes
    S.setBone(W, lb, W[lb].q.clone().multiply(half));
    let sw = swing, wristLimited = 0;
    if (qAngle(sw) > maxWrist) { wristLimited = qAngle(sw) - maxWrist; sw = scaleQ(swing, maxWrist / qAngle(swing)); }
    local = S.bind[hb].q.clone().multiply(sw).multiply(half);
    S.setBone(W, hb, W[lb].q.clone().multiply(local));
    prevHand[side] = best.hand.clone();
    return wristLimited;
  }

  // ---- keep weapons and hands out of the trunk and legs: the body as capsules (cloth.js, fitted to this body)
  const CAPS = fitCapsules(S.body, [['pelvis', 'spine_01'], ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['thigh_l', 'calf_l'], ['thigh_r', 'calf_r']]);
  const capsIn = W => CAPS.map(c => ({ a: c.a.clone().applyQuaternion(W[c.bone].q).add(W[c.bone].p), b: c.b.clone().applyQuaternion(W[c.bone].q).add(W[c.bone].p), r: c.r }));
  const segD = (p, a, b) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  /** deepest a point list goes into the body (m), points given in body frame */
  const depth = (W, pts, pad = 0) => { const cs = capsIn(W); let d = 0; for (const p of pts) for (const c of cs) d = Math.max(d, c.r + pad - segD(p, c.a, c.b)); return d; };
  /**
   * Swing the whole arm outward (about the body's forward axis, at the shoulder) a little at a time until the given points
   * clears the body — at most maxDeg. Returns what was left inside (m).
   */
  function clearArm(W, side, pointsOf, pad = 0, maxDeg = 24) {
    const out = side === 'r' ? -1 : 1, ub = 'upperarm_' + side;
    let d = depth(W, pointsOf(W), pad);
    for (let k = 0; k < maxDeg / 3 && d > 0.004; k++) {
      // the arm's own side axis: out from the body, square to the upper arm
      S.setBone(W, ub, Q().setFromAxisAngle(V(0, 0, 1), out * 3 * DEG).multiply(W[ub].q));
      d = depth(W, pointsOf(W), pad);
    }
    return d;
  }
  const weaponPts = (side, w) => W => { const H = holderWorld(W, side, w); return w.pts.map(p => p.clone().multiplyScalar(H.s).applyQuaternion(H.q).add(H.p)); };
  const forearmPts = side => W => { const e = W['lowerarm_' + side].p, h = W['hand_' + side].p; return [0.35, 0.7, 1].map(k => e.clone().lerp(h, k)); };

  function holderWorld(W, side, w) {
    const hq = W['hand_' + side].q, hp = W['hand_' + side].p;
    return { q: hq.clone().multiply(w.q), p: w.pos.clone().applyQuaternion(hq).add(hp), s: w.scale };
  }
  const gripOffset = side => (side === 'r' ? V(-0.034, 0.0765, 0.010) : V(0.034, 0.0765, 0.010));   // palm sockets (sockets.json _grips)

  /** off hand onto a point of the main weapon's handle (two-hander). Returns the reach error. */
  function offHandOnHandle(W, w) {
    const H = holderWorld(W, 'r', w), A = w.long.clone().applyQuaternion(H.q).normalize();
    // the left fist goes just below the right one on the handle (thumbs toward the tip)
    const below = Math.min(0.105, Math.max(0.04, -w.butt * H.s - 0.035));
    const P = H.p.clone().addScaledVector(A, -below);
    // left palm socket: its +Z along the handle toward the tip; roll picked so the forearm leads back toward the shoulder
    const Sl = { pos: gripOffset('l'), q: Q() };
    // palm_l socket turn (sockets.json _grips.palm_l, bow grip) — the shaft through the fist
    const m = new THREE.Matrix4().fromArray([0, 0.75283, 0.70228, 0, -1.02915, 0.01942, -0.02082, 0, -0.02848, -0.70201, 0.75254, 0, 0.03399, 0.0765, 0.01002, 1]);
    const sc = V(); m.decompose(Sl.pos, Sl.q, sc);
    const shoulder = W.upperarm_l.p;
    let best = null;
    // first frame: every roll about the handle; after that, last frame's grip carried onto the new handle direction
    // (the shortest turn) and only small rolls from there, so the off arm never jumps to another solution
    const prevHolder = prevHand.offL ? prevHand.offL.clone().multiply(Sl.q) : null;
    const base = prevHolder ? fromTo(V(0, 0, 1).applyQuaternion(prevHolder), A).multiply(prevHolder) : fromTo(V(0, 0, 1), A);
    const rollsL = prevHolder ? Array.from({ length: 13 }, (_, k) => (k - 6) * 3 * DEG) : Array.from({ length: 48 }, (_, k) => k / 48 * Math.PI * 2);
    for (const roll of rollsL) {
      const Hq = Q().setFromAxisAngle(A, roll).multiply(base);
      const hand = Hq.clone().multiply(Sl.q.clone().invert());
      const wrist = P.clone().sub(Sl.pos.clone().applyQuaternion(hand));
      const fore = V(0, -1, 0).applyQuaternion(hand);                 // from the hand back toward the elbow
      const toSh = shoulder.clone().sub(wrist).normalize();
      const reach = wrist.distanceTo(shoulder) / (S.len('upperarm_l', 'lowerarm_l') + S.len('lowerarm_l', 'hand_l'));
      // the wrist stays in front of the trunk (never round the back or inside the belly)
      const behind = Math.max(0, W.spine_02.p.z + 0.13 - wrist.z) * (1 - ss(wrist.y, W.spine_03.p.y, W.neck_01.p.y));   // (overhead it may be above the head)
      const keepSteady = prevHand.offL ? hand.angleTo(prevHand.offL) * 3 : 0;   // no flipping between frames
      const score = fore.angleTo(toSh) + (reach > 0.98 ? (reach - 0.98) * 20 : 0) + behind * 12 + keepSteady;
      if (!best || score < best.score) best = { score, hand, wrist };
    }
    // pole: where the FK (Chibi) elbow points, leaning down and out — follows the clip, so it never flips between frames
    const fkPole = W.lowerarm_l.p.clone().sub(W.upperarm_l.p).normalize().add(V(0.5, -0.4, -0.1));
    const err = ik2(W, S, 'upperarm_l', 'lowerarm_l', 'hand_l', best.wrist, fkPole, hinge.upperarm_l);
    S.setBone(W, 'hand_l', best.hand); prevHand.offL = best.hand.clone();
    return err;
  }

  /** a little shrug when an arm goes overhead (Chibi has no clavicle) */
  function shrug(tw, W) {
    for (const s of ['l', 'r']) {
      const dir = V(0, 1, 0).applyQuaternion(tw['upperarm_' + s]);
      const elev = Math.acos(THREE.MathUtils.clamp(-dir.y, -1, 1));        // 0 = hanging, PI = straight up
      const k = Math.max(0, elev - 80 * DEG) * 0.3;
      if (k <= 0) continue;
      // turn about the forward axis: the shoulder end rises
      const sgn = s === 'r' ? -1 : 1;
      tw['clavicle_' + s] = Q().setFromAxisAngle(V(0, 0, 1), sgn * k).multiply(W['clavicle_' + s].q);
    }
  }

  // ---- building a clip from a list of body-frame poses
  function toClip(name, poses, duration) {
    const times = poses.map((_, i) => i / (poses.length - 1) * duration);
    const tracks = [];
    const keyed = S.order.filter(n => n !== 'root');
    for (const n of keyed) {
      const vals = []; for (const p of poses) { const q = p.loc[n].q; vals.push(q.x, q.y, q.z, q.w); }
      // make neighbouring keys take the short way round
      for (let i = 4; i < vals.length; i += 4) if (vals[i] * vals[i - 4] + vals[i + 1] * vals[i - 3] + vals[i + 2] * vals[i - 2] + vals[i + 3] * vals[i - 1] < 0) for (let k = 0; k < 4; k++) vals[i + k] *= -1;
      tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, vals));
    }
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, poses.flatMap(p => p.loc.pelvis.p.toArray())));
    const clip = new THREE.AnimationClip('tb_' + name, duration, tracks);
    clip.userData = { metrics: poses.map(p => p.m || {}) };
    return clip;
  }

  // ---- the ported attack clips
  function buildChibi(name, opts2 = {}) {
    const [key] = EXTRA_CLIPS[name];
    const c = src.clips[key];
    const wr = weaponInfo('r'), wl = weaponInfo('l');
    const isBow = key.startsWith('bow');
    // bow: Chibi's shoot draws over 0.08–0.6 and looses at 0.66 — a hold is added at full draw
    let duration = c.duration, umap = u => u;
    if (isBow) {
      duration = 1.9;
      umap = x => { const tt = x * duration;   // seconds -> Chibi u
        if (tt < 0.85) return (tt / 0.85) * 0.6;                     // nock + draw
        if (tt < 1.3) return 0.6 + (tt - 0.85) / 0.45 * 0.03;       // hold (barely moving: aiming)
        return 0.63 + (tt - 1.3) / 0.6 * 0.37;                       // release + recover
      };
    }
    // the bow: turn the upper body so the arrow (jaw -> bow hand at full draw) flies along the body's facing
    let yaw = 0; const drawRef = {};
    if (isBow && wl) for (let it = 0; it < 3; it++) {
      const fi = Math.round(0.6 * (c.frames.length - 1)), P = chibiPose(key, fi, { yaw });
      const { W } = solveLocals(P.tw, P.pelvisP);
      aimWeapon(W, 'l', { ...wl, edge: V(1, 0, 0) }, P.grip.l.z, P.grip.l.down.clone().negate());
      const H = holderWorld(W, 'l', wl), anchor = W.Head.p.clone().add(V(-0.07, -0.07, 0.08).applyQuaternion(W.Head.q));
      const d = H.p.clone().sub(anchor); yaw -= Math.atan2(d.x, d.z);
      // the draw hand's turn and the elbow's direction at full draw, kept for the whole draw (the FK arm snaps about)
      drawRef.q = W.hand_r.q.clone().premultiply(Q().setFromAxisAngle(V(0, 1, 0), 0)); drawRef.pole = V(-1, 0.25, -0.15).normalize();   // out to the side: never along the draw line (it flipped there)
    }
    const N = Math.round(duration * FPS), poses = [];
    if (isBow) bowDraw.ref = drawRef;
    delete prevHand.r; delete prevHand.l; delete prevHand.offL;
    for (let f = 0; f <= N; f++) {
      const u = umap(f / N), fi = u * (c.frames.length - 1);
      const f0 = Math.floor(fi), f1 = Math.min(c.frames.length - 1, f0 + 1), a = fi - f0;
      // blend two Chibi frames (turns by slerp)
      const A = chibiPose(key, f0, { yaw }), B = chibiPose(key, f1, { yaw });
      const tw = {}; for (const n in A.tw) tw[n] = A.tw[n].clone().slerp(B.tw[n], a);
      const pelvisP = A.pelvisP.clone().lerp(B.pelvisP, a);
      const grip = {}; for (const s of ['l', 'r']) { grip[s] = {}; for (const k in A.grip[s]) grip[s][k] = A.grip[s][k].clone().lerp(B.grip[s][k], a); }
      const feet = {}; for (const s of ['l', 'r']) feet[s] = { ank: A.feet[s].ank.clone().lerp(B.feet[s].ank, a), rot: A.feet[s].rot.clone().slerp(B.feet[s].rot, a), knee: A.feet[s].knee.clone().slerp(B.feet[s].knee, a) };
      let { W } = solveLocals(tw, pelvisP);
      shrug(tw, W); ({ W } = solveLocals(tw, pelvisP));
      const m = { u };
      m.legErr = plantFeet(W, feet);
      // two-hander: Chibi's main hand hangs at the hip after the blow (short arms, round belly); a tall body holding a
      // great sword with both hands has the fists in front of the belly. While both hands hold, the main fist is moved
      // in toward the middle and out in front of the trunk (arm by IK), so the off hand can reach the handle.
      if (name === 'twohand' && wr) {
        const w2 = ss(u, 0, 0.1) * (1 - ss(u, 0.7, 0.92));
        // how much: fully while the fists are low (in front of the belly), none once they are above the shoulders
        const hp = W.hand_r.p.clone(), k = w2 * (1 - ss(hp.y, W.spine_03.p.y, W.neck_01.p.y + 0.1));
        if (k > 0.001) {
          const goal = hp.clone(); goal.x = THREE.MathUtils.lerp(hp.x, -0.04, 0.55); goal.z = Math.max(hp.z, W.spine_02.p.z + 0.32);
          const hq = W.hand_r.q.clone(), fk = ['upperarm_r', 'lowerarm_r'].map(n => W[n].q.clone());
          const pole = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.5, -0.4, -0.1));
          m.reachR = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', goal, pole, hinge.upperarm_r);
          if (k < 0.999) ['upperarm_r', 'lowerarm_r'].forEach((n, i) => { const ik = W[n].q.clone(); S.setBone(W, n, fk[i].clone().slerp(ik, k)); });
          S.setBone(W, 'hand_r', hq);
        }
      }
      // fists on anything held
      if (wr) m.wristR = aimWeapon(W, 'r', wr, isBow ? grip.r.down : grip.r.down, grip.r.x);
      // tall body, wider hips: the arm swings out a little wherever the forearm or the blade would go into the trunk / legs
      if (wr && !isBow) { m.clearR = clearArm(W, 'r', forearmPts('r'), 0.035); m.clearR = Math.max(m.clearR, clearArm(W, 'r', weaponPts('r', wr), 0)); }
      if (name === 'twohand' && wr) {
        // the off hand takes the handle for the blow and lets go in the recovery, so the clip ends in Tabard's own
        // one-handed carry (the idle the game goes back to): IK weight in over the first 10%, out from 70% to 92%
        const wL = ss(u, 0, 0.1) * (1 - ss(u, 0.7, 0.92)); m.wL = wL;
        const keep = ['upperarm_l', 'lowerarm_l', 'hand_l'].map(n => [n, W[n].q.clone()]);
        if (wL > 0.001) {
          m.reachL = offHandOnHandle(W, wr);
          if (wL < 0.999) for (const [n, q] of keep) { const ik = W[n].q.clone(); S.setBone(W, n, q.clone()); S.setBone(W, n, q.clone().slerp(ik, wL)); }
        }
      }
      // a free (or letting-go) off arm keeps out of the hips and thighs too
      if (name === 'twohand' && (m.wL ?? 0) < 0.5) m.clearL = clearArm(W, 'l', forearmPts('l'), 0.035, 18);
      if ((name === 'dual' || name === 'dualR' || name === 'dualL') && wl) {
        m.wristL = aimWeapon(W, 'l', wl, grip.l.down, grip.l.x);
        m.clearL = Math.max(clearArm(W, 'l', forearmPts('l'), 0.035), clearArm(W, 'l', weaponPts('l', wl), 0));
      }
      if (isBow && wl) {
        // the bow: limbs along Chibi's grip +z, the string toward the archer (Chibi: belly toward -y)
        const limbs = grip.l.z, toString = grip.l.down;
        // Tabard bow holder: limbs along +Z, string on -X  => aim "long" = limbs, "edge" (X) = away from the string
        m.wristL = aimWeapon(W, 'l', { ...wl, edge: V(1, 0, 0) }, limbs, toString.clone().negate());
        m.draw = bowDraw(W, wl, u);
      }
      const loc = relocal(W);
      loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
      const holding = { r: !!wr && !isBow, l: !!wl || name === 'twohand' };
      if (isBow) { holding.l = true; }
      for (const s of ['l', 'r']) if (holding[s]) handPose(loc, s, 0.85);
      if (isBow) handPose(loc, 'r', m.draw?.k > 0.05 ? 0.55 : 0.3);
      for (const n of S.order) if (!loc[n].q) loc[n].q = S.bind[n].q.clone();
      poses.push({ loc: fillLoc(loc), m });
    }
    return toClip(name, poses, duration);
  }
  const fillLoc = loc => { for (const n of S.order) { if (!loc[n]) loc[n] = { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() }; if (!loc[n].p) loc[n].p = S.bind[n].p.clone(); } return loc; };

  /** bow: the draw hand onto the string, back to the jaw, held, released. Chibi's arm is kept outside the draw. */
  const bowGeo = {};
  function bowDraw(W, wl, u) {
    const H = holderWorld(W, 'l', wl);
    // string: the holder's -X side of the bow at its middle height; nocking point = where the arrow sits (grip height)
    const stringOff = wl.box.min.x * H.s;     // holder x of the string (negative)
    const nock = V(stringOff, 0, 0.02).applyQuaternion(H.q).add(H.p);
    const fwd = V(1, 0, 0).applyQuaternion(H.q);                   // from the string out through the bow = arrow direction
    const anchor = W.Head.p.clone().add(V(-0.07, -0.07, 0.08).applyQuaternion(W.Head.q));   // under the right cheekbone
    const draw = ss(u, 0.06, 0.58), loose = ss(u, 0.64, 0.7), back = ss(u, 0.7, 0.86);
    const k = draw * (1 - loose);                                     // how far the string is pulled
    // during the draw the hand travels from the nock to the anchor; after the loose it flicks back past the jaw then lets go
    const onString = nock.clone().lerp(anchor, k);
    let target = onString, wIK = ss(u, 0.0, 0.08) * (1 - back);
    if (loose > 0) target = anchor.clone().addScaledVector(fwd, -0.05 * loose).add(V(-0.04 * loose, 0.02 * loose, 0)), wIK = (1 - back);
    // the side-on archer's jaw is close to the draw shoulder: never fold the arm so the hand comes nearer the shoulder than 30% of the arm's reach
    { const sh = W.upperarm_r.p, reach = S.len('upperarm_r', 'lowerarm_r') + S.len('lowerarm_r', 'hand_r'), d = target.distanceTo(sh);
      if (d < 0.3 * reach) target = sh.clone().add(target.clone().sub(sh).multiplyScalar(0.3 * reach / Math.max(d, 1e-3))); }
    const before = W.hand_r.p.clone();
    let err = 0;
    if (wIK > 0.001) {
      // where the palm grip point must go -> where the wrist must go (keep the hand's present turn)
      const ref = bowDraw.ref || {}, fkHand = W.hand_r.q.clone(), fk = ['upperarm_r', 'lowerarm_r'].map(n => W[n].q.clone());
      const handQ = ref.q ? ref.q.clone().slerp(fkHand, 1 - wIK) : fkHand;
      const want = target.clone().sub(gripOffset('r').applyQuaternion(handQ));
      // elbow out to the side and back (a pole straight back lies along the draw line and flips)
      const fkPole = ref.pole ? ref.pole.clone() : W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.6, 0.1, -0.3));
      err = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', want, fkPole, hinge.upperarm_r);
      if (wIK < 0.999) ['upperarm_r', 'lowerarm_r'].forEach((n, i) => { const ik = W[n].q.clone(); S.setBone(W, n, fk[i].clone().slerp(ik, wIK)); });
      S.setBone(W, 'hand_r', handQ);
    }
    const tipU = V(0, 0, wl.box.max.z * H.s).applyQuaternion(H.q).add(H.p), tipD = V(0, 0, wl.box.min.z * H.s).applyQuaternion(H.q).add(H.p);
    const hand = W.hand_r.p.clone().add(gripOffset('r').applyQuaternion(W.hand_r.q));
    return { k, nock, onString, target, hand, err, tipU, tipD, fwd, released: loose > 0.01 };
  }

  // ---- the new grounded run (authored on Tabard)
  function buildRun() {
    const legL = S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r');
    const sc = legL / 0.885;                        // the man's leg = 1
    const T = 0.68, v = 2.4 * sc, STANCE = 0.44;    // cycle (s), speed (m/s), share of the cycle a foot is down
    const N = Math.round(T * FPS), poses = [];
    const contact = v * T * STANCE;                 // ground covered while a foot is down
    const zTD = 0.32 * sc;                          // ball lands this far ahead of the hips
    // foot points (body frame, rest): ankle, ball (on the ground), heel (on the ground)
    const foot = s => {
      const out = V(s === 'l' ? 0.012 : -0.012, 0, 0);
      const ank = R['foot_' + s].p.clone().add(out), ball = R['ball_' + s].p.clone().add(out); ball.y = 0;
      const heel = V(ank.x, 0, ank.z - 0.045 * sc);
      return { ank, ball, heel, len: ball.z - heel.z };
    };
    const F = { l: foot('l'), r: foot('r') };
    const lift = 0.10 * sc;                         // ball's highest point in the swing above the ground (low!)
    const footAt = (s, ph) => {
      const f = F[s];
      // returns ankle target + foot pitch (positive = toes up)
      let pitch = 0, pivot, pivotIsBall, ballP;
      const TDp = 7 * DEG, TOp = -32 * DEG;
      if (ph < STANCE) {
        const q = ph / STANCE;
        const bz = zTD - contact * q;                // ball's ground spot while planted: moves back at the run speed
        if (q < 0.14) { pitch = TDp * (1 - ss(q, 0, 0.14)); pivotIsBall = false; }
        else if (q > 0.62) { pitch = TOp * ss(q, 0.62, 1) ** 1.3; pivotIsBall = true; }
        else { pitch = 0; pivotIsBall = true; }
        ballP = V(f.ball.x, 0, bz);
        pivot = pivotIsBall ? ballP.clone() : V(f.heel.x, 0, bz - f.len);
      } else {
        const q = (ph - STANCE) / (1 - STANCE);
        const z0 = zTD - contact, z1 = zTD;
        // Hermite path: leaves the ground still moving back at the ground speed, swings through, and lands moving back
        // at the ground speed again (a foot that lands already matching the ground does not skid)
        const m = -v * T * (1 - STANCE), q2 = q * q, q3 = q2 * q;
        const bz = (2 * q3 - 3 * q2 + 1) * z0 + (q3 - 2 * q2 + q) * m + (-2 * q3 + 3 * q2) * z1 + (q3 - q2) * m;
        const hgt = lift * Math.sin(Math.PI * q) ** 0.6 * (1 - 0.3 * q);
        pitch = TOp + (TDp - TOp) * ss(q, 0.0, 0.8);
        ballP = V(f.ball.x, hgt, bz); pivotIsBall = true; pivot = ballP.clone();
        // lift the whole foot with the toe-off angle easing (the ball leaves the ground a touch after the heel)
      }
      const rot = Q().setFromAxisAngle(V(1, 0, 0), -pitch);
      // the foot as a rigid piece turned about the pivot
      const ref = pivotIsBall ? f.ball : f.heel;
      const ank = f.ank.clone().sub(ref).applyQuaternion(rot).add(pivot);
      const ball = f.ball.clone().sub(ref).applyQuaternion(rot).add(pivot);
      // in the swing the toes come up before the landing: never let the heel dip under the ground (or the path)
      if (ph >= STANCE) {
        const heel = f.heel.clone().sub(ref).applyQuaternion(rot).add(pivot), floor = Math.min(pivot.y, Math.max(0, pivot.y));
        if (heel.y < floor) { const up = floor - heel.y; ank.y += up; ball.y += up; }
      }
      return { ank, rot, ball, planted: ph < STANCE, pitch };
    };
    for (let i = 0; i <= N; i++) {
      const ph = i / N, cy = ph * Math.PI * 2;
      const phR = ph, phL = (ph + 0.5) % 1;
      // hips: lowest in mid-stance of each foot, a sway over the standing foot, turn with the forward leg
      const drop = 0.056 * sc + 0.021 * sc * Math.cos(2 * cy - 2 * Math.PI * STANCE + Math.PI) * -1;
      const swayX = 0.012 * sc * Math.cos(cy - Math.PI * STANCE);           // toward the right (-x) foot in its stance
      const yaw = 7 * DEG * Math.cos(cy - 0.35);                            // right hip back while the right foot is down
      const list = -3.5 * DEG * Math.cos(cy - Math.PI * STANCE);           // the free side's hip drops a little
      const lean = 14 * DEG;
      const pelvisQ = Q().setFromEuler(new THREE.Euler(lean * 0.6, yaw, 0, 'YXZ')).multiply(Q().setFromAxisAngle(V(0, 0, 1), list));
      const chestQ = Q().setFromEuler(new THREE.Euler(lean, -yaw * 1.3, 0, 'YXZ'));
      const tw = {};
      tw.pelvis = pelvisQ.clone().multiply(R.pelvis.q);
      tw.spine_01 = pelvisQ.clone().slerp(chestQ, 0.4).multiply(R.spine_01.q);
      tw.spine_02 = pelvisQ.clone().slerp(chestQ, 0.75).multiply(R.spine_02.q);
      tw.spine_03 = chestQ.clone().multiply(R.spine_03.q);
      const headQ = Q().setFromEuler(new THREE.Euler(-lean * 0.35 + 0.01 * Math.sin(2 * cy), -yaw * 0.25, 0, 'YXZ'));
      tw.neck_01 = chestQ.clone().slerp(headQ, 0.6).multiply(R.neck_01.q);
      tw.Head = headQ.clone().multiply(R.Head.q);
      // arms pump against the legs (right arm forward while the left leg is forward), elbows ~85°
      for (const [s, sg, ph0] of [['r', -1, 0], ['l', 1, Math.PI]]) {
        const swing = Math.sin(cy + ph0 + Math.PI / 2 - 0.25);           // +1 = forward
        const fwd = 0.55 * swing + 0.08, el = 1.35 + 0.35 * Math.max(0, swing) - 0.15 * Math.max(0, -swing);
        const abd = 0.2;
        const across = 0.16 * Math.max(0, swing);
        const Du = Q().setFromAxisAngle(V(0, 1, 0), sg * across * -1).multiply(Q().setFromAxisAngle(V(0, 0, 1), -sg * abd)).multiply(Q().setFromAxisAngle(V(1, 0, 0), -fwd));
        const De = Du.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -el));
        const Dh = De.clone().multiply(Q().setFromAxisAngle(V(0, 0, 1), sg * 0.15));
        // the arms ride the chest's turn
        tw['upperarm_' + s] = chestQ.clone().multiply(Du).multiply(cal['upperarm_' + s]);
        tw['lowerarm_' + s] = chestQ.clone().multiply(De).multiply(cal['lowerarm_' + s]);
        tw['hand_' + s] = chestQ.clone().multiply(Dh).multiply(cal['hand_' + s]);
      }
      const pelvisP = R.pelvis.p.clone().add(V(swayX, -drop, 0));
      let { W } = solveLocals(tw, pelvisP);
      const m = { feet: {} };
      for (const [s, p] of [['r', phR], ['l', phL]]) {
        const ft = footAt(s, p);
        m.reach = (m.reach || 0) + ik2(W, S, 'thigh_' + s, 'calf_' + s, 'foot_' + s, ft.ank, V(0.3 * (s === 'l' ? 1 : -1), 0, 1), hinge['thigh_' + s]);
        S.setBone(W, 'foot_' + s, ft.rot.clone().multiply(R['foot_' + s].q));
        m.feet[s] = { planted: ft.planted, ball: ft.ball.toArray(), pitch: ft.pitch };
      }
      m.clear = clearArm(W, 'r', forearmPts('r'), 0.035, 15) + clearArm(W, 'l', forearmPts('l'), 0.035, 15);
      const loc = relocal(W); loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
      handPose(loc, 'l', 0.45); handPose(loc, 'r', 0.45);
      poses.push({ loc: fillLoc(loc), m });
    }
    const clip = toClip('run2', poses, T);
    clip.userData.speed = v; clip.userData.stride = v * T;
    return clip;
  }

  // ---- playing
  const mixer = t._mixer, cache = new Map(), extras = { string: null, arrow: null };
  const keyFor = name => `${name}|${t.worn.mainhand || ''}|${t.worn.offhand || ''}|${offOn}`;
  let offOn = false, current = null;
  function clipFor(name) {
    const k = keyFor(name);
    if (!cache.has(k)) cache.set(k, name === 'run2' ? buildRun() : buildChibi(name));
    return cache.get(k);
  }
  function play(name, fade = 0.2) {
    if (!EXTRA_CLIPS[name]) { current = null; return t.play(name, fade); }
    const c = clipFor(name), a = mixer.clipAction(c);
    blendTo(mixer, a, fade, ONCE.has(name));
    current = { name, action: a, clip: c };
    return true;
  }
  // calm (the library's posture softener) must not touch these clips: it is faded out by their weight
  const baseUpdate = t.update.bind(t);
  t.update = dt => {
    let w = 0;
    for (const c of cache.values()) { const a = mixer.existingAction(c); if (a?.isRunning() || (a && a.getEffectiveWeight() > 0 && a.enabled)) w += a.getEffectiveWeight(); }
    const k = t.calm; t.calm = k * (1 - Math.min(1, w));
    baseUpdate(dt);
    t.calm = k;
    updateBowExtras();
  };
  // bow string + arrow stand-ins while the bow clip plays
  function updateBowExtras() {
    const on = current?.name === 'bow' && current.action.getEffectiveWeight() > 0.5 && !!weaponInfo('l');
    if (!on) { if (extras.string) extras.string.visible = false; if (extras.arrow) extras.arrow.visible = false; return; }
    const wl = weaponInfo('l');
    if (!extras.string) {
      extras.string = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: 0xe8e0c8 }));
      extras.string.frustumCulled = false; extras.string.userData.tbExtra = 'string';
      const g = new THREE.Group(); g.userData.tbExtra = 'string';
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.72, 5), new THREE.MeshLambertMaterial({ color: 0x8a6a42 }));
      shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.36;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.04, 5), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }));
      head.rotation.x = Math.PI / 2; head.position.z = 0.74;
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.022, 0.07), new THREE.MeshLambertMaterial({ color: 0xc83a2a }));
      fl.position.z = 0.05;
      g.add(shaft, head, fl); extras.arrow = g;
      t.group.add(extras.string, extras.arrow);
    }
    t.group.updateMatrixWorld(true);
    const inv = t.group.matrixWorld.clone().invert();
    const H = wl.holder.matrixWorld;
    const tipU = V(wl.box.min.x * 0.6, 0, wl.box.max.z * 0.97).applyMatrix4(H).applyMatrix4(inv);
    const tipD = V(wl.box.min.x * 0.6, 0, wl.box.min.z * 0.97).applyMatrix4(H).applyMatrix4(inv);
    const restStr = V(wl.box.min.x, 0, 0.02).applyMatrix4(H).applyMatrix4(inv);
    const hand = gripOffset('r').applyMatrix4(t.bones.hand_r.matrixWorld).applyMatrix4(inv);
    const time = current.action.time / current.clip.duration;
    const u = time < 0.85 / 1.9 ? (time * 1.9 / 0.85) * 0.6 : time * 1.9 < 1.3 ? 0.6 : 0.63 + (time * 1.9 - 1.3) / 0.6 * 0.37;
    const pulled = u > 0.06 && u < 0.645;
    const mid = pulled ? hand : restStr;
    const p = extras.string.geometry.attributes.position;
    p.setXYZ(0, tipU.x, tipU.y, tipU.z); p.setXYZ(1, mid.x, mid.y, mid.z); p.setXYZ(2, tipD.x, tipD.y, tipD.z); p.needsUpdate = true;
    extras.string.visible = true;
    // the arrow: nocked from the start of the draw until the loose, along the line from the string through the bow
    const grip = V(0, 0, 0.02).applyMatrix4(H).applyMatrix4(inv);
    extras.arrow.visible = pulled;
    if (pulled) {
      const dir = grip.clone().sub(mid).normalize();
      extras.arrow.position.copy(mid); extras.arrow.quaternion.copy(fromTo(V(0, 0, 1), dir));
    }
  }
  return {
    play, names: Object.keys(EXTRA_CLIPS), clipFor, get current() { return current?.name || null; },
    /** dual wield: a mirrored copy of the main-hand weapon in the left hand (on) or not */
    offhandCopy(on = true) { offOn = !!on; return holdOffhandCopy(on); },
    weaponInfo, skeleton: S, duration: name => clipFor(name).duration,
  };
}

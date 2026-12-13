// Tabard's extra clips: Chibi 2.6's animations moved onto Tabard, plus a new run and a reworked bow. The animation round
// (2026-12-03): the method is test A's (anim-test/medium, the owner's pick in the blind A/B test), made into a module.
//
//   import { addAnims } from './anims-extra.js';
//   const t = await createTabard({ body: 'male', items: [...] });
//   const x = await addAnims(t);         // once per Tabard; t.play / t.update / t.duration / t.clip now know the extras
//   t.play('slash');                     // any name in EXTRA (js/anims-catalog.js) or a library clip (CLIPS)
//   await x.preload(['slash', 'bow']);   // optional: fetch the Chibi source files first (otherwise play() fetches, then plays)
//
// `run` plays the new run once the extras are added; the library run is still there as `runOld`. The same for `walk`
// (P1b, js/anims-walk.js: a grounded walk, no sliding feet) and the library's `walkOld`.
//
// HOW A CLIP IS MADE (at play time, once per body and per pair of things in the hands; ~10-60 ms each; no Blender):
//   source     data/anims/chibi-<kit>.json: Chibi's own clips, sampled on a real Chibi 2.6 rig holding that kit's kind of
//              weapon (tools/anim-bake.mjs): every bone's turn and place in the body's frame. Chibi rests arms-down, so a
//              bone's turn IS its change from rest.
//   mirror     Chibi's "R" arm is on +x, Tabard's hand_r on -x: the motion is mirrored so the main hand stays the main hand.
//   retarget   each Tabard bone gets the same change from a MATCHING rest (Tabard's T-pose arms are first swung down,
//              palms in); Chibi's one chest bone is shared out over three spine bones + neck.
//   tone       Chibi is a cartoon (hips and chest turn up to 70°, wide stances): per clip that is scaled down (TONES).
//   weapons    the weapon is aimed, not left to the hand: Chibi's grip bone says where the business end points and which
//              way the edge (an axe's bit) faces; Tabard's hand turns so ITS weapon points the same way, wrist twist
//              shared with the forearm. Two-handed clips put the off hand on the handle by two-bone IK (spears and
//              staffs with the hands apart, as Chibi holds them); bows draw the string to the jaw.
//   reach      clips where the hands meet or touch the face (clap, pray, drink, salute, crossed arms) put the hands by
//              IK where Chibi's hands are relative to the chest / head (the arms are a different length).
//   body       weapons and forearms are kept out of the trunk and thighs (capsules fitted to this body); legs by IK onto
//              Chibi's feet; a shrug when an arm goes overhead (Chibi has no clavicles).
//   empty      clips with empty hands (emotes, swimming, work, fishing) hide what is held while they play, as Chibi does.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { blendTo } from '../../js/anim-blend.js';
import { fitCapsules } from './cloth.js';
import { loadTabardData, itemPropKeys } from './tabard.js';
import { EXTRA, TONES, stanceFor } from './anims-catalog.js';
import { buildRun, RUN } from './anims-run.js';
import { buildWalk, WALK } from './anims-walk.js';
import { bowPlan, BOW } from './anims-bow.js';
import { buildStance, STANCES } from './anims-stance.js';
import { buildStrike, STRIKES } from './anims-strike.js';
import { buildWork, WORK } from './anims-work.js';
export { EXTRA, RUN, WALK, BOW };

const TABARD = new URL('../', import.meta.url);
const DEG = Math.PI / 180;
const SRC = new Map();
let LIB = null;
/** One kit's Chibi source file (fetched once per page). */
export const srcKit = kit => { if (!SRC.has(kit)) SRC.set(kit, fetch(new URL(`data/anims/chibi-${kit}.json`, TABARD)).then(r => { if (!r.ok) throw new Error('no ' + kit); return r.json(); })); return SRC.get(kit); };
const libData = () => LIB ??= new GLTFLoader().loadAsync(new URL('models/anims.glb', TABARD).href);
const loadedKits = new Map();          // kit -> parsed file (sync access once fetched)
// kits fetched one clip at a time (data/anims/chibi-<kit>/<clip>.json, tools/anim-split.mjs): the bare-hands kit is 1.3 MB
// of emotes, work and fishing — a game that only wants a stagger, a fall and riding fetches those three (~70 kB)
const SPLIT = new Set(['bare']);
const CLIP_SRC = new Map();
function srcClip(kit, src) {
  const key = kit + '/' + src;
  if (!CLIP_SRC.has(key)) CLIP_SRC.set(key, fetch(new URL(`data/anims/chibi-${kit}/${src}.json`, TABARD)).then(r => { if (!r.ok) throw new Error('no ' + key); return r.json(); }).then(f => {
    const into = loadedKits.get(kit) || { ...f, clips: {} }; loadedKits.set(kit, into); Object.assign(into.clips, f.clips); return into;
  }));
  return CLIP_SRC.get(key);
}
const MIRROR_LIB = { cast: 'Spell_Simple_Shoot', channel: 'Spell_Simple_Idle_Loop' };
const SHARED = new Map();              // body|clip|held -> built clip, shared by every character of that body (newest 400)
/** How many clips were built (and their ms) vs taken from another character's build — games measure with this. */
export const BUILD_STATS = { built: 0, shared: 0, ms: 0 };

// ------------------------------------------------------------------------------------------------ small math helpers
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const mirrorQ = a => new THREE.Quaternion(a[3], -a[4], -a[5], a[6]);          // a Chibi record [px,py,pz,qx,qy,qz,qw]
const mirrorP = a => V(-a[0], a[1], a[2]);
const rawQ = a => new THREE.Quaternion(a[3], a[4], a[5], a[6]);
const mirrorV = v => V(-v.x, v.y, v.z);
const fromTo = (a, b) => Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const ss = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const scaleQ = (q, k) => Q().slerp(q, k);
function swingTwist(q, axis) {
  const p = V(q.x, q.y, q.z).projectOnVector(axis);
  const tw = new THREE.Quaternion(p.x, p.y, p.z, q.w); if (tw.lengthSq() < 1e-12) tw.identity(); else tw.normalize();
  return { swing: q.clone().multiply(tw.clone().invert()), twist: tw };
}
const qAngle = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
export const MATH = { V, Q, fromTo, ss, scaleQ, swingTwist, DEG };

// ------------------------------------------------------------------------------------------------ the Tabard skeleton
function skeletonInfo(t) {
  let body = null; t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') body = o; });
  const keep = Object.values(t.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]);
  body.skeleton.pose();
  const bind = {}; for (const [n, b] of Object.entries(t.bones)) bind[n] = { q: b.quaternion.clone(), p: b.position.clone() };
  for (const [b, q, p] of keep) { b.quaternion.copy(q); b.position.copy(p); }
  const order = []; (function walk(b) { order.push(b.name); for (const c of b.children) if (c.isBone) walk(c); })(t.bones.root);
  const parent = {}; for (const n of order) parent[n] = t.bones[n].parent?.isBone ? t.bones[n].parent.name : null;
  t.group.updateMatrixWorld(true);
  const top = new THREE.Matrix4().copy(t.group.matrixWorld).invert().multiply(t.bones.root.parent.matrixWorld);
  const topQ = Q(), topP = V(), s = V(); top.decompose(topP, topQ, s);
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
  const subs = {}; for (const n of order) { const sub = []; (function g(m) { for (const c of kids[m] || []) { sub.push(c); g(c); } })(n); subs[n] = sub; }
  /** set bone n's body-frame turn (and place); everything under it keeps its local turn and rides along */
  // (every turn is kept at unit length: three.js inverts a quaternion by its conjugate, so a turn 0.1 % too long grew
  // with every setBone below it — after a few hundred calls in one frame the finger tips' turns were 500 000 long and the
  // skinned hand blew up across the screen for a frame at the start of the 2h sweep, owner round G 2026-12-03)
  function setBone(W, n, q, p = null) {
    const sub = subs[n];
    const locs = sub.map(c => W[parent[c]].q.clone().invert().multiply(W[c].q).normalize());
    W[n].q.copy(q).normalize(); if (p) W[n].p.copy(p);
    sub.forEach((c, i) => { const P = W[parent[c]]; W[c].q = P.q.clone().multiply(locs[i]).normalize(); W[c].p = bind[c].p.clone().applyQuaternion(P.q).add(P.p); });
  }
  const len = (a, b) => rest[a].p.distanceTo(rest[b].p);
  return { body, bind, order, parent, fk, rest, topQ, topP, len, setBone };
}

// ------------------------------------------------------------------------------------------------ two-bone IK
/** Put the end of a -> b -> c at `target` (W edited in place); pole = where the middle joint points. Returns the miss (m). */
function ik2(W, S, a, b, c, target, pole, hingeLocal) {
  const A = W[a].p, L1 = S.len(a, b), L2 = S.len(b, c);
  const d0 = target.clone().sub(A), dist = d0.length();
  const d = THREE.MathUtils.clamp(dist, Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4), u = d0.clone().divideScalar(dist || 1);
  const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)); if (n.lengthSq() < 1e-8) n.set(0, 0, 1).addScaledVector(u, -u.z); n.normalize();
  const E = A.clone().addScaledVector(u, x).addScaledVector(n, h);
  const T = A.clone().addScaledVector(u, d);
  const up = E.clone().sub(A).normalize();
  let qa = fromTo(V(0, 1, 0).applyQuaternion(W[a].q), up).multiply(W[a].q);
  const plane = u.clone().cross(n).negate().normalize();
  {
    const hw = hingeLocal.clone().applyQuaternion(qa); hw.addScaledVector(up, -hw.dot(up)).normalize();
    const pl = plane.clone().addScaledVector(up, -plane.dot(up)).normalize();
    const ang = Math.atan2(hw.clone().cross(pl).dot(up), hw.dot(pl));
    qa = Q().setFromAxisAngle(up, ang).multiply(qa);
  }
  S.setBone(W, a, qa);
  const qb = fromTo(V(0, 1, 0).applyQuaternion(W[b].q), T.clone().sub(W[b].p)).multiply(W[b].q);
  S.setBone(W, b, qb);
  return Math.max(0, dist - d);
}

// ------------------------------------------------------------------------------------------------ the module
/** Emotes that show a face (P1c): clip → [expression, talking]. Any other clip puts the chosen expression back. */
export const EMOTE_FACE = { cheer: ['smile'], laugh: ['smile', true], wave: ['smile'], clap: ['smile'], dance2: ['smile'], bowGreet: ['smile'], sleep: ['closed'], pray: ['closed'] };
export async function addAnims(t, opts = {}) {
  if (t._extra) return t._extra;
  const [lib, D] = await Promise.all([libData(), loadTabardData()]);
  const S = skeletonInfo(t);
  const R = S.rest;
  const armDown = { r: Q().setFromAxisAngle(V(0, 0, 1), 90 * DEG), l: Q().setFromAxisAngle(V(0, 0, 1), -90 * DEG) };
  const cal = {};
  for (const s of ['l', 'r']) for (const b of ['upperarm', 'lowerarm', 'hand']) cal[`${b}_${s}`] = armDown[s].clone().multiply(R[`${b}_${s}`].q);
  const hinge = {};
  for (const s of ['l', 'r']) {
    hinge['upperarm_' + s] = V(-1, 0, 0).applyQuaternion(cal['upperarm_' + s].clone().invert());
    hinge['thigh_' + s] = V(1, 0, 0).applyQuaternion(R['thigh_' + s].q.clone().invert());
  }
  // a closed hand holding a handle: the library's Sword_Idle fist (fingers only); the left one mirrored from the right
  const fingerRe = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
  const fist = {};
  {
    const clip = lib.animations.find(c => c.name === 'Sword_Idle') || lib.animations.find(c => c.name === 'Idle_Loop');
    for (const tr of clip.tracks) {
      const [bn, prop] = tr.name.split('.'); if (prop !== 'quaternion' || !fingerRe.test(bn) || !S.bind[bn]) continue;
      fist[bn] = new THREE.Quaternion().fromArray(tr.values, 0);
    }
    for (const n of Object.keys(fist)) if (n.endsWith('_r')) { const l = n.slice(0, -1) + 'l', q = fist[n]; if (S.bind[l]) fist[l] = new THREE.Quaternion(q.x, -q.y, -q.z, q.w); }
  }
  const handPose = (loc, side, k) => {
    for (const n of Object.keys(fist)) if (n.endsWith('_' + side)) loc[n] = { q: S.bind[n].q.clone().slerp(fist[n], k), p: S.bind[n].p };
  };
  // the library idle's first frame (locals): one-shots that ease back to idle end on it (the bow)
  const idleLoc = {};
  {
    let libPelvis = null; lib.scene.traverse(o => { if (o.isBone && o.name === 'pelvis') libPelvis = o.position.clone(); });
    const clip = lib.animations.find(c => c.name === 'Idle_Loop');
    for (const tr of clip.tracks) {
      const [bn, prop] = tr.name.split('.'); if (!S.bind[bn]) continue;
      if (prop === 'quaternion') (idleLoc[bn] ||= { p: S.bind[bn].p.clone() }).q = new THREE.Quaternion().fromArray(tr.values, 0);
      if (prop === 'position' && bn === 'pelvis') (idleLoc[bn] ||= {}).p = V().fromArray(tr.values, 0).sub(libPelvis).add(S.bind.pelvis.p);
    }
    for (const n of S.order) { idleLoc[n] ||= { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() }; idleLoc[n].q ||= S.bind[n].q.clone(); }
  }
  // the library idle at any moment, softened as tabard.js calm softens it (spine + head eased up): the weapon idles
  // (js/anims-stance.js) keep its breathing, weight shift and planted feet and re-pose only the arms
  let idleS = null;
  const idleSampler = () => idleS ??= (() => {
    let libPelvis = null; lib.scene.traverse(o => { if (o.isBone && o.name === 'pelvis') libPelvis = o.position.clone(); });
    const clip = lib.animations.find(c => c.name === 'Idle_Loop');
    const ips = [];
    for (const tr of clip.tracks) { const [bn, prop] = tr.name.split('.'); if (S.bind[bn] && (prop === 'quaternion' || (prop === 'position' && bn === 'pelvis'))) ips.push([bn, prop, tr.createInterpolant()]); }
    const calm = 0.6, soft = { spine_01: 0.35, spine_02: 0.35, spine_03: 0.35, neck_01: 0.35, Head: 0.5 };
    return {
      duration: clip.duration,
      at(tt) {
        const loc = {};
        for (const n of S.order) loc[n] = { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() };
        for (const [bn, prop, ip] of ips) {
          const r = ip.evaluate(tt);
          if (prop === 'quaternion') loc[bn].q.fromArray(r).normalize();
          else loc[bn].p = V().fromArray(r).sub(libPelvis).add(S.bind.pelvis.p);
        }
        for (const [n, k] of Object.entries(soft)) if (loc[n]) loc[n].q.slerp(Q(), k * calm);
        return { loc0: loc, W: S.fk(loc) };
      },
    };
  })();

  // ---- what is in the hands right now: holder (socket) frames and the item's own axes
  const heldPrefixes = () => {
    const out = [];
    for (const slot of ['mainhand', 'offhand']) {
      const id = t.worn[slot]; const it = id && D.items.items[id]; if (!it) continue;
      out.push(...(it.fal ? ['fal:' + it.fal] : [].concat(it.attach || [])).map(p => p + '@'));
    }
    return out;
  };
  function weaponInfo(side) {
    const hb = t.bones['hand_' + side]; let holder = null;
    for (const c of hb.children) if (!c.isBone && (c.visible !== false || c.userData.tbHidden) && !c.userData.tbExtra) { holder = c; break; }
    // a weapon put away (t.sheathe: Oathwild out of combat) hangs at the hip / on the back: its place in the hand is kept
    // in userData.held — a strike built then still knows the weapon (round G: Oathwild's great sword fell back to the
    // library swing because its strikes were asked for while it was put away)
    let M = holder?.matrix;
    if (!holder) t.group.traverse(o => { if (!holder && o.userData?.held?.parent === hb && !o.userData.tbExtra) { holder = o; M = o.userData.held.matrix; } });
    if (!holder) return null;
    const pos = V(), q = Q(), sc = V(); M.decompose(pos, q, sc);
    holder.updateWorldMatrix(true, true);
    const inv = holder.matrixWorld.clone().invert(), box = new THREE.Box3(), v = V();
    holder.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, mm = inv.clone().multiply(m.matrixWorld);
      for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(mm)); });
    const pts = [], head = [];
    holder.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, mm = inv.clone().multiply(m.matrixWorld), st = Math.max(1, Math.floor(p.count / 160));
      for (let i = 0; i < p.count; i += st) { const x = V().fromBufferAttribute(p, i).applyMatrix4(mm); if (x.length() > 0.13 / sc.x) pts.push(x); head.push(x); } });
    const size = box.getSize(V());
    // the edge: the wider of X / Y. An axe or hammer head sticks out to ONE side: that side is its edge, kept (never flipped)
    let edge = size.x >= size.y ? V(1, 0, 0) : V(0, 1, 0), fixedEdge = false;
    {
      const top = head.filter(p => p.z > box.max.z - 0.3 * size.z);
      if (top.length > 8) {
        const mx = top.reduce((a, p) => a + p.x, 0) / top.length, my = top.reduce((a, p) => a + p.y, 0) / top.length;
        const ext = Math.max(...top.map(p => Math.abs(p.x))), eyt = Math.max(...top.map(p => Math.abs(p.y)));
        const k = Math.abs(mx) > Math.abs(my) ? 'x' : 'y', m = k === 'x' ? mx : my, e = k === 'x' ? ext : eyt;
        if (Math.abs(m) > 0.25 * e && e > 0.05) { edge = k === 'x' ? V(Math.sign(m), 0, 0) : V(0, Math.sign(m), 0); fixedEdge = true; }
      }
    }
    return { holder, pos, q, scale: sc.x, box, size, long: V(0, 0, 1), edge, fixedEdge, tip: box.max.z, butt: box.min.z, pts };
  }
  const shieldOn = () => { for (const c of t.bones.lowerarm_l.children) if (!c.isBone && /@lowerarm_l$/.test(c.name) && heldPrefixes().some(p => c.name.startsWith(p))) return true; return false; };
  function holdOffhandCopy(on = true) {
    for (const c of [...t.bones.hand_l.children]) if (c.userData.tbExtra === 'offcopy') c.parent.remove(c);
    if (!on) return null;
    const w = weaponInfo('r'); if (!w) return null;
    const M = new THREE.Matrix4().makeScale(-1, 1, 1);
    const hr = new THREE.Matrix4().compose(R.hand_r.p, R.hand_r.q, V(1, 1, 1)), hl = new THREE.Matrix4().compose(R.hand_l.p, R.hand_l.q, V(1, 1, 1));
    const Wl = M.clone().multiply(hr.clone().multiply(new THREE.Matrix4().compose(w.pos, w.q, V(w.scale, w.scale, w.scale)))).multiply(M);
    const copy = w.holder.clone(true); copy.userData.tbExtra = 'offcopy'; copy.name = w.holder.name.replace('@hand_r', '@hand_l');
    copy.matrixAutoUpdate = false; copy.matrix.copy(hl.invert().multiply(Wl));
    t.bones.hand_l.add(copy); return copy;
  }
  const leftItem = () => { for (const c of t.bones.hand_l.children) if (!c.isBone && c.visible !== false && c.userData.tbExtra !== 'string') return c; return null; };

  // ---- Chibi frame -> Tabard body-frame pose
  const CPAR = { hips: null, chest: 'hips', head: 'chest' };
  for (const s of ['L', 'R']) Object.assign(CPAR, { ['arm' + s]: 'chest', ['elbow' + s]: 'arm' + s, ['hand' + s]: 'elbow' + s, ['grip' + s]: 'hand' + s, ['leg' + s]: 'hips', ['knee' + s]: 'leg' + s, ['foot' + s]: 'knee' + s });
  const tone = (q, kTurn, kLean) => { const { swing, twist } = swingTwist(q, V(0, 1, 0)); return scaleQ(swing, kLean).multiply(scaleQ(twist, kTurn)); };
  const ixCache = new WeakMap();
  const rec = (file, fr, n) => { let ix = ixCache.get(file); if (!ix) { ix = Object.fromEntries(file.rig.names.map((m, i) => [m, i])); ixCache.set(file, ix); } const i = ix[n] * 7; return fr.slice(i, i + 7); };
  /**
   * One Chibi frame on Tabard (test A's chibiPose). `trunk`: body-frame turns that replace the toned hips / chest / head
   * (the bow's side-on archer), blended in by trunk.k.
   */
  // swap: the clip is NOT mirrored, so Chibi's left arm (the casting hand of its orb / wand clips) becomes Tabard's main
  // (right) arm — owner round G: "all wand / orb / tome casts with the MAIN hand, the off hand may hold a shield"
  const swapLR = n => n.replace(/([LR])$/, (_, c) => (c === 'L' ? 'R' : 'L'));
  function chibiPose(file, clip, fi, TONE, trunk = null, swap = false) {
    const c = file.clips[clip], fr = c.frames[Math.min(fi, c.frames.length - 1)], rest = file.rig.rest;
    const g = swap ? n => rec(file, fr, swapLR(n)) : n => rec(file, fr, n), gr = swap ? n => rec(file, rest, swapLR(n)) : n => rec(file, rest, n);
    const mQ = swap ? rawQ : mirrorQ, mP = swap ? a => V(a[0], a[1], a[2]) : mirrorP, mV = swap ? v => v : mirrorV;
    const Dw = n => mQ(g(n));
    const loc = n => (CPAR[n] ? Dw(CPAR[n]).invert() : Q()).multiply(Dw(n));
    let Dh = tone(Dw('hips'), TONE.hipsTurn, TONE.lean);
    let Dc = Dh.clone().multiply(tone(loc('chest'), TONE.chestTurn, TONE.lean));
    let Dhd = Dc.clone().multiply(tone(loc('head'), 0.8, 0.8));
    if (trunk && trunk.k > 0) { Dh = Dh.slerp(trunk.hips, trunk.k); Dc = Dc.slerp(trunk.chest, trunk.k); Dhd = Dhd.slerp(trunk.head, trunk.k); }
    const C = Dc.clone().multiply(Dw('chest').invert());
    const tw = {};
    tw.pelvis = Dh.clone().multiply(R.pelvis.q);
    tw.spine_01 = Dh.clone().slerp(Dc, 0.34).multiply(R.spine_01.q);
    tw.spine_02 = Dh.clone().slerp(Dc, 0.67).multiply(R.spine_02.q);
    tw.spine_03 = Dc.clone().multiply(R.spine_03.q);
    tw.neck_01 = Dc.clone().slerp(Dhd, 0.5).multiply(R.neck_01.q);
    tw.Head = Dhd.clone().multiply(R.Head.q);
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      tw['upperarm_' + ts] = C.clone().multiply(Dw('arm' + cs)).multiply(cal['upperarm_' + ts]);
      tw['lowerarm_' + ts] = C.clone().multiply(Dw('elbow' + cs)).multiply(cal['lowerarm_' + ts]);
      tw['hand_' + ts] = C.clone().multiply(Dw('hand' + cs)).multiply(cal['hand_' + ts]);
    }
    const legScale = S.len('thigh_r', 'foot_r') / (gr('hips')[1] - gr('footR')[1]);
    const dP = mP(g('hips')).sub(mP(gr('hips')));
    dP.y *= TONE.stanceDrop; dP.x *= TONE.bob; dP.z *= TONE.bob;
    const pelvisP = R.pelvis.p.clone().add(dP.multiplyScalar(legScale));
    const feet = {};
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      const d = mP(g('foot' + cs)).sub(mP(gr('foot' + cs))).multiplyScalar(legScale);
      d.x *= TONE.legs; d.z *= TONE.legs;
      feet[ts] = { ank: R['foot_' + ts].p.clone().add(d), rot: tone(Dw('foot' + cs), TONE.legs, TONE.legs), knee: Dw('leg' + cs) };
    }
    const grip = {}, hand = {};
    for (const [cs, ts] of [['R', 'r'], ['L', 'l']]) {
      const q = rawQ(g('grip' + cs)), ax = v => mV(v.applyQuaternion(q)).applyQuaternion(C);
      grip[ts] = { down: ax(V(0, -1, 0)), x: ax(V(1, 0, 0)), y: ax(V(0, 1, 0)), z: ax(V(0, 0, 1)) };
      hand[ts] = mP(g('grip' + cs));
    }
    // Chibi points kept for the reach IK and the two-handed grip: hands, chest and head places (body frame, Chibi size)
    const pts = { chest: mP(g('chest')), head: mP(g('head')), gripR: hand.r, gripL: hand.l, legScale, C };
    return { tw, pelvisP, grip, feet, pts };
  }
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
  // ---- kneeling (report 323): Chibi's legs are short and thick, so on Tabard a kneeling knee hovered and its shin
  // pointed up with the foot in the air. A knee lower than KNEEL.from (scaled to the leg) is put on the ground, the shin
  // back along it and the foot behind, toes down and the shoe's tip on the ground — blended in as the knee goes down —
  // and no sole goes below the ground (getting up sank a foot 19 cm into it).
  const legK = (S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r')) / 0.885;
  // from / full: knee heights where the pass starts / is whole; kneeH: the knee joint's height on the ground; toeDown: the
  // back foot's toes-down angle; tipH: the shoe tip's height; hips: pelvis heights where it may start / is whole (lying down
  // — the start of getting up — is left alone)
  const KNEEL = { from: 0.42, full: 0.17, kneeH: 0.045, toeDown: 58, tipH: 0.03, hips: [0.27, 0.36], rate: 4 };
  const footRest = {};
  for (const s of ['l', 'r']) {
    const inv = R['foot_' + s].q.clone().invert(), ank = R['foot_' + s].p, ball = R['ball_' + s].p;
    const tip = V(ball.x, 0, ball.z + 0.07);           // the shoe's tip (measured against the mesh: 5 cm left the toes 4 cm in the ground)
    footRest[s] = { heel: V(ank.x, 0, ank.z - 0.045).sub(ank).applyQuaternion(inv), ball: V(ball.x, 0, ball.z).sub(ank).applyQuaternion(inv),
      tip: tip.clone().sub(ank).applyQuaternion(inv), fwd: ball.clone().sub(ank).setY(0).normalize() };
  }
  const soleLow = (W, s, q = W['foot_' + s].q, p = W['foot_' + s].p) => Math.min(...['heel', 'ball', 'tip'].map(k => footRest[s][k].clone().applyQuaternion(q).add(p).y));
  // (the lower knee only: the front knee of a kneel stays at standing height; a wide band, so the foot turns over ~0.4 s)
  const kneelW = (W, s) => ss(W['calf_' + (s === 'l' ? 'r' : 'l')].p.y - W['calf_' + s].p.y, 0, 0.12 * legK) * (1 - ss(W['calf_' + s].p.y, KNEEL.full * legK, KNEEL.from * legK)) * ss(W.pelvis.p.y, KNEEL.hips[0] * legK, KNEEL.hips[1] * legK);
  /** how far the hips must come down for a kneeling knee to reach the ground (Tabard's thigh is shorter than Chibi's kneel asks) */
  const kneelDrop = (W, kws) => Math.max(0, ...['l', 'r'].map(s => kws[s] * (W['thigh_' + s].p.y - S.len('thigh_' + s, 'calf_' + s) * 0.97 - KNEEL.kneeH * legK)));
  // kws: each leg's kneel weight, read from Chibi's pose before the hips are lowered (read after, it fed on itself)
  const kneelPrev = {};
  function kneelLegs(W, kws) {
    const out = { kw: 0, lift: 0 };
    for (const s of ['l', 'r']) {
      const th = 'thigh_' + s, ca = 'calf_' + s, fo = 'foot_' + s;
      const hip = W[th].p.clone(), knee = W[ca].p.clone(), ank = W[fo].p.clone(), L1 = S.len(th, ca), L2 = S.len(ca, fo);
      const kw = kws[s];
      let target = ank, pole = knee.clone().sub(hip.clone().add(ank).multiplyScalar(0.5)), footQ = W[fo].q.clone();
      if (kw > 0) {
        out.kw = Math.max(out.kw, kw);
        // the body's forward on the ground (from the pelvis): the shin lies back along its opposite — taken from Chibi's ankle
        // it flipped round as the ankle passed under the knee (an 86° one-frame turn of the foot)
        const fb = V(0, 0, 1).applyQuaternion(W.pelvis.q.clone().multiply(R.pelvis.q.clone().invert())).setY(0);
        if (fb.lengthSq() < 1e-6) fb.set(0, 0, 1); fb.normalize();
        // the knee on the ground, keeping its heading from the hip (leaning forward when the knee is nearly under the hip)
        const hd = V(knee.x - hip.x, 0, knee.z - hip.z).addScaledVector(fb, 0.06).normalize();
        const K = V(0, Math.max(KNEEL.kneeH * legK, hip.y - L1 * 0.999), 0);
        K.addScaledVector(hd, Math.sqrt(Math.max(0, L1 * L1 - (hip.y - K.y) ** 2))).add(V(hip.x, 0, hip.z));
        // the foot behind the knee, toes down (the shoe's tip on the ground): its turn first, then where the ankle must be
        const bd = fb.clone().negate();
        const f1 = bd.clone().multiplyScalar(Math.cos(KNEEL.toeDown * DEG)).add(V(0, -Math.sin(KNEEL.toeDown * DEG), 0)).normalize();
        const side = V().crossVectors(f1, V(0, 1, 0)).normalize(), u1 = V().crossVectors(side, f1).normalize();
        const f0 = footRest[s].fwd.clone(), s0 = V().crossVectors(f0, V(0, 1, 0)).normalize(), u0 = V().crossVectors(s0, f0).normalize();
        const turn = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, u1, f1).multiply(new THREE.Matrix4().makeBasis(s0, u0, f0).invert()));
        const kneelQ = turn.multiply(R[fo].q);
        // ankle: L2 from the knee, behind it, at the height that puts the shoe's tip on the ground
        const tipOff = footRest[s].tip.clone().applyQuaternion(kneelQ);
        const ay = KNEEL.tipH - tipOff.y, dy = Math.min(L2 * 0.98, Math.abs(K.y - ay));
        const A = K.clone().addScaledVector(bd, Math.sqrt(L2 * L2 - dy * dy)); A.y = ay;
        target = ank.clone().lerp(A, kw);
        pole.lerp(K.clone().sub(hip.clone().add(A).multiplyScalar(0.5)), kw);
        // the way round that stays nearest the last frame's foot (Chibi's foot and the kneeling one are nearly opposite: the
        // shortest way swapped sides mid-blend, a 46° one-frame turn)
        const nq = kneelQ.clone().set(-kneelQ.x, -kneelQ.y, -kneelQ.z, -kneelQ.w);
        const a1 = slerpFixed(footQ, kneelQ, kw), a2 = slerpFixed(footQ, nq, kw), pf = kneelPrev[s];
        footQ = !pf || a1.angleTo(pf) <= a2.angleTo(pf) ? a1 : a2;
        kneelPrev[s] = footQ.clone();
      }
      // no sole below the ground (only where the foot is not kneeling: a kneeling foot stands on its toes)
      const low = soleLow(W, s, footQ, target) * (1 - kw);
      if (low < 0) { target = target.clone(); target.y -= low; out.lift = Math.max(out.lift, -low); }
      if (kw <= 0) delete kneelPrev[s];
      if (kw > 0 || low < 0) { ik2(W, S, th, ca, fo, target, pole, hinge[th]); S.setBone(W, fo, footQ); }
    }
    return out;
  }
  function solveLocals(tw, pelvisP) {
    const loc = {}, W = {};
    for (const n of S.order) {
      const pa = S.parent[n], b = S.bind[n];
      const Pq = pa ? W[pa].q : S.topQ, Pp = pa ? W[pa].p : S.topP;
      let q = b.q.clone(), p = b.p.clone();
      if (tw[n]) q = Pq.clone().invert().multiply(tw[n]);
      if (n === 'pelvis' && pelvisP) p = pelvisP.clone().sub(Pp).applyQuaternion(Pq.clone().invert());
      loc[n] = { q, p };
      W[n] = { q: Pq.clone().multiply(q), p: pa ? p.clone().applyQuaternion(Pq).add(Pp) : p.clone().applyQuaternion(S.topQ).add(S.topP) };
    }
    return { loc, W };
  }
  const relocal = W => { const loc = {}; for (const n of S.order) { const pa = S.parent[n]; loc[n] = { q: (pa ? W[pa].q : S.topQ).clone().invert().multiply(W[n].q), p: null }; } return loc; };
  const fillLoc = loc => { for (const n of S.order) { if (!loc[n]) loc[n] = { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() }; if (!loc[n].p) loc[n].p = S.bind[n].p.clone(); } return loc; };

  /** turn hand `side` so its weapon points along `dir` with its edge along `edgeDir`; wrist twist shared with the forearm */
  const prevHand = {}, prevTw = {};
  function aimWeapon(W, side, w, dir, edgeDir, maxWrist = 55 * DEG, shoulder = true) {   // 55°: a glove cuff hides a bend that size (80° poked through it, qa-poke 2026-12-03)
    const left = aimOnce(W, side, w, dir, edgeDir, maxWrist);
    if (!shoulder || left.limited < 4 * DEG) return left.limited;
    // Chibi's ball hands hold a blade along the forearm or past the little finger, which no wrist can: what the wrist
    // cannot take is turned at the shoulder instead (the elbow keeps its bend), so the weapon still points where Chibi's does
    const ub = 'upperarm_' + side, Rr = left.want.clone().multiply(W['hand_' + side].q.clone().invert());
    S.setBone(W, ub, scaleQ(Rr, 0.85).multiply(W[ub].q));
    return aimOnce(W, side, w, dir, edgeDir, maxWrist).limited;
  }
  function aimOnce(W, side, w, dir, edgeDir, maxWrist) {
    const hb = 'hand_' + side, lb = 'lowerarm_' + side;
    const A = dir.clone().normalize(), Cn = edgeDir.clone().addScaledVector(A, -edgeDir.dot(A)).normalize();
    const rolls = []; if (w.fullRoll) for (let k = -12; k < 12; k++) rolls.push(k * 15 * DEG); else for (let k = -6; k <= 6; k++) rolls.push(k * 15 * DEG);
    let best = null;
    const signs = w.fixedEdge || w.fullRoll ? [1] : [1, -1], rollCost = w.rollCost ?? (w.fixedEdge ? 1.2 : 0.35);
    for (const sg of signs) for (const r of rolls) {
      const Cv = Cn.clone().multiplyScalar(sg).applyAxisAngle(A, r), B = A.clone().cross(Cv);
      const a = w.long, c = w.edge, b = a.clone().cross(c);
      const Mt = new THREE.Matrix4().makeBasis(Cv, B, A), Ms = new THREE.Matrix4().makeBasis(c, b, a);
      const hand = Q().setFromRotationMatrix(Mt.multiply(Ms.invert())).multiply(w.q.clone().invert());
      let wrist = W[lb].q.clone().invert().multiply(hand).angleTo(S.bind[hb].q);
      // w.twistCost (authored strikes): the turn about the forearm's own line is cheap (the forearm shares it), the bend is not
      if (w.twistCost != null) { const st = swingTwist(S.bind[hb].q.clone().invert().multiply(W[lb].q.clone().invert().multiply(hand)), V(0, 1, 0)); wrist = qAngle(st.swing) + w.twistCost * qAngle(st.twist); }
      const ang = wrist + Math.abs(r) * rollCost + (prevHand[side] ? (w.keep ?? 1.5) * hand.angleTo(prevHand[side]) : 0);
      if (!best || ang < best.ang) best = { hand, ang };
    }
    // half the wrist's twist goes into the forearm (a turn about its own long axis), then the hand takes exactly what
    // is left — test A applied the leftover in the wrong frame, which was harmless for small twists but turned a
    // crossbow (a large twist) to point at the ground
    let local = W[lb].q.clone().invert().multiply(best.hand);
    const { twist } = swingTwist(S.bind[hb].q.clone().invert().multiply(local), V(0, 1, 0));
    // (the twist's angle is taken the way round nearest the last frame's: a twist just past 180° read as -179° flipped the
    // forearm's half share 180° in one frame — owner round G: "the right hand turns inside out" in the orb channel)
    let tAng = 2 * Math.atan2(twist.y, twist.w);
    tAng = Math.atan2(Math.sin(tAng), Math.cos(tAng));
    if (!prevHand[side]) delete prevTw[side];
    if (prevTw[side] != null) { while (tAng - prevTw[side] > Math.PI) tAng -= 2 * Math.PI; while (tAng - prevTw[side] < -Math.PI) tAng += 2 * Math.PI; }
    tAng = THREE.MathUtils.clamp(tAng, -1.4 * Math.PI, 1.4 * Math.PI); prevTw[side] = tAng;
    S.setBone(W, lb, W[lb].q.clone().multiply(Q().setFromAxisAngle(V(0, 1, 0), tAng / 2)));
    local = W[lb].q.clone().invert().multiply(best.hand);
    const rel = S.bind[hb].q.clone().invert().multiply(local);
    const st = swingTwist(rel, V(0, 1, 0));
    let sw = st.swing, wristLimited = 0;
    if (qAngle(sw) > maxWrist) { wristLimited = qAngle(sw) - maxWrist; sw = scaleQ(st.swing, maxWrist / qAngle(st.swing)); }
    local = S.bind[hb].q.clone().multiply(sw).multiply(st.twist);
    S.setBone(W, hb, W[lb].q.clone().multiply(local));
    prevHand[side] = best.hand.clone();
    return { limited: wristLimited, want: best.hand };
  }

  // ---- keep weapons and forearms out of the trunk and legs
  const CAPS = fitCapsules(S.body, [['pelvis', 'spine_01'], ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['thigh_l', 'calf_l'], ['thigh_r', 'calf_r']]);
  const capsIn = W => CAPS.map(c => ({ a: c.a.clone().applyQuaternion(W[c.bone].q).add(W[c.bone].p), b: c.b.clone().applyQuaternion(W[c.bone].q).add(W[c.bone].p), r: c.r }));
  const segD = (p, a, b) => { const ab = b.clone().sub(a), u = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, u)); };
  // + the head (dual wield, P1a: a pommel came down into the head in the cross cut's wind-up)
  const capsHead = W => capsIn(W).concat({ a: W.neck_01.p.clone(), b: W.Head.p.clone().add(V(0, 0.13, 0.02)), r: 0.11 });
  const depth = (W, pts, pad = 0, caps = capsIn) => { const cs = caps(W); let d = 0; for (const p of pts) for (const c of cs) d = Math.max(d, c.r + pad - segD(p, c.a, c.b)); return d; };
  function clearArm(W, side, pointsOf, pad = 0, maxDeg = 24, caps = capsIn) {
    const out = side === 'r' ? -1 : 1, ub = 'upperarm_' + side;
    let d = depth(W, pointsOf(W), pad, caps);
    for (let k = 0; k < maxDeg / 3 && d > 0.004; k++) { S.setBone(W, ub, Q().setFromAxisAngle(V(0, 0, 1), out * 3 * DEG).multiply(W[ub].q)); d = depth(W, pointsOf(W), pad, caps); }
    return d;
  }
  const holderWorld = (W, side, w) => { const hq = W['hand_' + side].q, hp = W['hand_' + side].p; return { q: hq.clone().multiply(w.q), p: w.pos.clone().applyQuaternion(hq).add(hp), s: w.scale }; };
  const weaponPts = (side, w) => W => { const H = holderWorld(W, side, w); return w.pts.map(p => p.clone().multiplyScalar(H.s).applyQuaternion(H.q).add(H.p)); };
  // the end below the fist (a pommel, a dagger's butt): weaponPts leaves out the 13 cm round the grip
  const buttPts = (side, w) => W => { const H = holderWorld(W, side, w); return [0.6, 1].map(k => V(0, 0, w.butt * k).multiplyScalar(H.s).applyQuaternion(H.q).add(H.p)); };
  const forearmPts = side => W => { const e = W['lowerarm_' + side].p, h = W['hand_' + side].p; return [0.35, 0.7, 1].map(k => e.clone().lerp(h, k)); };
  const gripOffset = side => (side === 'r' ? V(-0.034, 0.0765, 0.010) : V(0.034, 0.0765, 0.010));
  const PALM_L = new THREE.Matrix4().fromArray([0, 0.75283, 0.70228, 0, -1.02915, 0.01942, -0.02082, 0, -0.02848, -0.70201, 0.75254, 0, 0.03399, 0.0765, 0.01002, 1]);

  /** off hand onto the main weapon's handle, `along` metres from the main fist (negative = toward the butt). */
  function offHandOnHandle(W, w, along) {
    const H = holderWorld(W, 'r', w), A = w.long.clone().applyQuaternion(H.q).normalize();
    const P = H.p.clone().addScaledVector(A, along);
    const Sl = { pos: V(), q: Q() }; PALM_L.decompose(Sl.pos, Sl.q, V());
    const shoulder = W.upperarm_l.p;
    let best = null;
    const prevHolder = prevHand.offL ? prevHand.offL.clone().multiply(Sl.q) : null;
    const base = prevHolder ? fromTo(V(0, 0, 1).applyQuaternion(prevHolder), A).multiply(prevHolder) : fromTo(V(0, 0, 1), A);
    const rollsL = prevHolder ? Array.from({ length: 13 }, (_, k) => (k - 6) * 3 * DEG) : Array.from({ length: 48 }, (_, k) => k / 48 * Math.PI * 2);
    for (const roll of rollsL) {
      const Hq = Q().setFromAxisAngle(A, roll).multiply(base);
      const hand = Hq.clone().multiply(Sl.q.clone().invert());
      const wrist = P.clone().sub(Sl.pos.clone().applyQuaternion(hand));
      const fore = V(0, -1, 0).applyQuaternion(hand);
      const toSh = shoulder.clone().sub(wrist).normalize();
      const reach = wrist.distanceTo(shoulder) / (S.len('upperarm_l', 'lowerarm_l') + S.len('lowerarm_l', 'hand_l'));
      const behind = Math.max(0, W.spine_02.p.z + 0.13 - wrist.z) * (1 - ss(wrist.y, W.spine_03.p.y, W.neck_01.p.y));
      const keepSteady = prevHand.offL ? hand.angleTo(prevHand.offL) * 3 : 0;
      const score = fore.angleTo(toSh) + (reach > 0.98 ? (reach - 0.98) * 20 : 0) + behind * 12 + keepSteady;
      if (!best || score < best.score) best = { score, hand, wrist };
    }
    const fkPole = W.lowerarm_l.p.clone().sub(W.upperarm_l.p).normalize().add(V(0.5, -0.4, -0.1));
    const err = ik2(W, S, 'upperarm_l', 'lowerarm_l', 'hand_l', best.wrist, fkPole, hinge.upperarm_l);
    S.setBone(W, 'hand_l', best.hand); prevHand.offL = best.hand.clone();
    return err;
  }
  function shrug(tw, W) {
    for (const s of ['l', 'r']) {
      const dir = V(0, 1, 0).applyQuaternion(tw['upperarm_' + s]);
      const k = Math.max(0, Math.acos(THREE.MathUtils.clamp(-dir.y, -1, 1)) - 80 * DEG) * 0.3;
      if (k <= 0) continue;
      tw['clavicle_' + s] = Q().setFromAxisAngle(V(0, 0, 1), (s === 'r' ? -1 : 1) * k).multiply(W['clavicle_' + s].q);
    }
  }
  /** hands where Chibi's are, measured from its chest / head and scaled to this body (clap, pray, drink, salute) */
  function reachHands(W, P, spec) {
    const ref = spec.ref === 'head' ? 'Head' : 'spine_03', cref = spec.ref === 'head' ? P.pts.head : P.pts.chest;
    const k = P.pts.legScale * 0.92;
    let err = 0;
    for (const s of spec.sides || ['r', 'l']) {
      const cp = s === 'r' ? P.pts.gripR : P.pts.gripL;
      const d = cp.clone().sub(cref).multiplyScalar(k).applyQuaternion(P.pts.C);
      const target = W[ref].p.clone().add(d);
      if (spec.meet) target.x += (s === 'l' ? 1 : -1) * 0.028;                  // palms meet: a hand's thickness apart
      if (spec.out) target.addScaledVector(V(0, 0, 1).applyQuaternion(W.spine_03.q), spec.out);
      const hq = W['hand_' + s].q.clone();
      const want = target.sub(gripOffset(s).applyQuaternion(hq));
      const pole = W['lowerarm_' + s].p.clone().sub(W['upperarm_' + s].p).normalize().add(V(s === 'l' ? 0.5 : -0.5, -0.5, -0.2));
      err += ik2(W, S, 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, want, pole, hinge['upperarm_' + s]);
      S.setBone(W, 'hand_' + s, hq);
    }
    return err;
  }

  // ---- building a clip from a list of poses
  function toClip(name, poses, duration) {
    const times = poses.map((_, i) => i / (poses.length - 1) * duration);
    const tracks = [];
    for (const n of S.order.filter(n => n !== 'root')) {
      const vals = []; for (const p of poses) { const q = p.loc[n].q.clone().normalize(); if (!(Math.abs(q.w) <= 1)) q.identity(); vals.push(q.x, q.y, q.z, q.w); }   // unit length, never NaN
      for (let i = 4; i < vals.length; i += 4) if (vals[i] * vals[i - 4] + vals[i + 1] * vals[i - 3] + vals[i + 2] * vals[i - 2] + vals[i + 3] * vals[i - 1] < 0) for (let k = 0; k < 4; k++) vals[i + k] *= -1;
      tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, vals));
    }
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, poses.flatMap(p => p.loc.pelvis.p.toArray())));
    const clip = new THREE.AnimationClip('tbx_' + name, duration, tracks);
    clip.userData = { metrics: poses.map(p => p.m || {}) };
    return clip;
  }
  /** ease the last `secs` of a pose list back to the library idle's first frame (so the fade to idle has nothing to do) */
  // world: blend each bone's turn in the body's frame, not against its parent — a weapon idle's forearm can be twisted
  // the other way round from the clip's, and blending the forearm and hand each on their own short path flipped the bow
  // hand 130° in one frame (qa-anim 2026-12-03); in the body's frame each bone takes its own shortest path
  // (and each bone keeps ONE way round for the whole ease: picked where the blend is half way, so a bone whose clip turn
  // passes the far side of the target does not swap to the other way round mid-ease)
  const slerpFixed = (a, b, t) => {
    const c = THREE.MathUtils.clamp(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, -1, 1), th = Math.acos(c), sn = Math.sin(th);
    if (sn < 1e-4) return (t < 0.5 ? a : b).clone();
    const wa = Math.sin((1 - t) * th) / sn, wb = Math.sin(t * th) / sn;
    return new THREE.Quaternion(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb, a.w * wa + b.w * wb).normalize();
  };
  function easeToIdle(poses, duration, secs, inSecs = 0, to = idleLoc, world = false) {
    const n = poses.length, Wto = world ? S.fk(to) : null;
    const ks = poses.map((_, i) => { const tt = i / (n - 1) * duration; return Math.max(ss(tt, duration - secs, duration), inSecs ? 1 - ss(tt, 0, inSecs) : 0); });
    if (world) {
      // each bone's body-frame turn, its sign kept the same from frame to frame (a quaternion and its negative are the same
      // turn, but slerp takes the long way round from the other one: a 140° one-frame swing of the upper arm, round G)
      const Wq = poses.map((p, i) => (ks[i] > 0 ? S.fk(p.loc) : null));
      for (const seg of ['in', 'out']) {
        const idx = ks.map((k, i) => [k, i]).filter(([k, i]) => k > 0 && (seg === 'in' ? i < n / 2 : i >= n / 2)).map(x => x[1]);
        if (!idx.length) continue;
        for (let j = 1; j < idx.length; j++) for (const bn of S.order) { const A = Wq[idx[j - 1]][bn].q, B = Wq[idx[j]][bn].q; if (A.dot(B) < 0) B.set(-B.x, -B.y, -B.z, -B.w); }
        // each bone keeps ONE way round for the whole ease: picked where the blend is half way
        const mid = idx.reduce((m, i) => (Math.abs(ks[i] - 0.5) < Math.abs(ks[m] - 0.5) ? i : m), idx[0]);
        const side = {}; for (const bn of S.order) side[bn] = Wq[mid][bn].q.dot(Wto[bn].q) < 0 ? -1 : 1;
        for (const i of idx) {
          const e = ks[i] * ks[i] * (3 - 2 * ks[i]), out = {};
          for (const bn of S.order) { const T = Wto[bn].q.clone(); if (side[bn] < 0) T.set(-T.x, -T.y, -T.z, -T.w); out[bn] = slerpFixed(Wq[i][bn].q, T, e); }
          for (const bn of S.order) { const pa = S.parent[bn], L = poses[i].loc[bn]; L.q = (pa ? out[pa] : S.topQ).clone().invert().multiply(out[bn]); if (bn === 'pelvis') L.p = L.p.clone().lerp(to.pelvis.p, e); }
        }
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      const k = ks[i];
      if (k <= 0) continue;
      const e = k * k * (3 - 2 * k);                      // smoother at both ends
      for (const b of S.order) { const L = poses[i].loc[b]; L.q = L.q.clone().slerp(to[b].q, e); if (b === 'pelvis') L.p = L.p.clone().lerp(to.pelvis.p, e); }
    }
  }

  // ---- a ported Chibi clip
  function buildPorted(name) {
    const spec = EXTRA[name], file = loadedKits.get(spec.kit), c = file.clips[spec.src];
    const TONE = TONES[spec.tone || 'combat'];
    const hands = spec.hands;
    let wr = ['one', 'two', 'dual', 'shield', 'focus'].includes(hands) ? weaponInfo('r') : null;
    let wl = hands === 'dual' ? weaponInfo('l') : null;
    const leftFree = !leftItem() && !shieldOn();
    const twoHanded = hands === 'two' && wr && leftFree;
    const once = c.once, duration = c.seconds;
    const fps = duration <= 1.3 ? 60 : 30, N = Math.round(duration * fps), poses = [];
    const hold = file.rig.hold || {};
    const edgeOf = (g, e) => e === '-z' ? g.z.clone().negate() : e === '-x' ? g.x.clone().negate() : g.x;
    // P1a dual wield with two real blades: Chibi's ready pose hangs both straight down along the shins (where the trunk
    // capsules do not reach) — a blade pointing steeply down is tipped forward, ahead of the feet
    const dual = hands === 'dual';
    // (and out to its own side, clear of a thigh stepping forward)
    const dualDown = (d, side) => { if (!dual || !d) return d; const k = ss(-d.y / d.length(), 0.3, 0.9); return k > 0 ? d.clone().normalize().add(V((side === 'l' ? 0.45 : -0.45) * k, 0.3 * k, 0.8 * k)).normalize() : d; };
    delete prevHand.r; delete prevHand.l; delete prevHand.offL; for (const k of ['l', 'r', 'wl', 'wr']) delete kneelPrev[k];
    // where the off hand takes the handle: spec.gap metres from the main fist along the weapon (a great sword: just
    // below it, toward the pommel; a spear or staff: well up the shaft; a crossbow: under the front). Chibi's own off hand
    // only hovers beside the haft (its ball hands are 20-35 cm off it at Tabard's size), so it is not copied.
    let along = 0;
    if (twoHanded) {
      const lo = wr.butt * wr.scale + 0.05, hi = wr.tip * wr.scale - 0.2;
      along = THREE.MathUtils.clamp(spec.gap ?? -0.1, Math.min(lo, -0.09), Math.max(hi, 0.09));
    }
    const holdK = new Array(N + 1).fill(1);
    // probe: how far the off hand would have to reach for a given grip spacing (the shoulder to the handle point, beyond
    // the arm's length), worst frame of the clip — the spacing used is the widest that the arm can reach
    const armLen = S.len('upperarm_l', 'lowerarm_l') + S.len('lowerarm_l', 'hand_l');
    let probeWorst = 0;
    const frame = (f, probe) => {
      const u = f / N, fi = u * (c.frames.length - 1);
      const f0 = Math.floor(fi), f1 = Math.min(c.frames.length - 1, f0 + 1), a = fi - f0;
      const A = chibiPose(file, spec.src, f0, TONE, null, !!spec.main), B = chibiPose(file, spec.src, f1, TONE, null, !!spec.main);
      const tw = {}; for (const n in A.tw) tw[n] = A.tw[n].clone().slerp(B.tw[n], a);
      const pelvisP = A.pelvisP.clone().lerp(B.pelvisP, a);
      const grip = {}; for (const s of ['l', 'r']) { grip[s] = {}; for (const k in A.grip[s]) grip[s][k] = A.grip[s][k].clone().lerp(B.grip[s][k], a); }
      const feet = {}; for (const s of ['l', 'r']) feet[s] = { ank: A.feet[s].ank.clone().lerp(B.feet[s].ank, a), rot: A.feet[s].rot.clone().slerp(B.feet[s].rot, a), knee: A.feet[s].knee.clone().slerp(B.feet[s].knee, a) };
      const pts = { ...A.pts }; for (const k of ['chest', 'head', 'gripR', 'gripL']) pts[k] = A.pts[k].clone().lerp(B.pts[k], a);
      let { W } = solveLocals(tw, pelvisP);
      shrug(tw, W); ({ W } = solveLocals(tw, pelvisP));
      const m = { u };
      m.legErr = plantFeet(W, feet);
      if (spec.kneel) {
        // (at most KNEEL.rate a second each way: Chibi's getting-up snaps the knee to the ground in one sample, and the foot
        // turning over with it was a 95° one-frame turn)
        const kws = {}; for (const s of ['l', 'r']) { const w = kneelW(W, s), p = kneelPrev['w' + s], st = KNEEL.rate * duration / N; kws[s] = p == null ? w : THREE.MathUtils.clamp(w, p - st, p + st); kneelPrev['w' + s] = kws[s]; }
        const drop = kneelDrop(W, kws);
        if (drop > 0.002) { pelvisP.y -= drop; ({ W } = solveLocals(tw, pelvisP)); shrug(tw, W); ({ W } = solveLocals(tw, pelvisP)); m.legErr = plantFeet(W, feet); }
        const k = kneelLegs(W, kws); m.kneel = k.kw; m.lift = k.lift; m.drop = drop;
      }
      // a weapon held low with both hands: the main fist comes in toward the middle and out in front of the belly
      // (Chibi's short arms hang it at the hip), so the off hand can reach the handle (test A's twohand; spears too)
      if (twoHanded) {
        const w2 = once ? ss(u, 0, 0.1) * (1 - ss(u, 0.7, 0.92)) : 1;
        const hp = W.hand_r.p.clone(), k = w2 * (1 - ss(hp.y, W.spine_03.p.y, W.neck_01.p.y + 0.1));
        if (k > 0.001) {
          const goal = hp.clone(); goal.x = THREE.MathUtils.lerp(hp.x, -0.04, 0.55); goal.z = Math.max(hp.z, W.spine_02.p.z + 0.32);
          const hq = W.hand_r.q.clone(), fk = ['upperarm_r', 'lowerarm_r'].map(n => W[n].q.clone());
          const pole = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.5, -0.4, -0.1));
          ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', goal, pole, hinge.upperarm_r);
          if (k < 0.999) ['upperarm_r', 'lowerarm_r'].forEach((n, i) => { const ik = W[n].q.clone(); S.setBone(W, n, fk[i].clone().slerp(ik, k)); });
          S.setBone(W, 'hand_r', hq);
        }
      }
      if (wr) {
        // a crossbow points along its grip's +z (its muzzle, chibi2-weapon-ids.js), with the limbs across (x)
        if (spec.main) {
          // the casting hand is Chibi's empty off hand: the wand points on along the forearm (a straight wrist), never
          // back through the palm (owner round G: "the right hand turns inside out and backwards")
          const fore = W.hand_r.p.clone().sub(W.lowerarm_r.p).normalize(), up = V(0, 1, 0).addScaledVector(fore, -fore.y);
          m.wristR = aimWeapon(W, 'r', { ...wr, rollCost: 0.2 }, fore.clone().add(V(0, 0.15, 0.1)).normalize(), up.lengthSq() > 1e-6 ? up : V(0, 0, 1), 45 * DEG, false);
        } else if (spec.upright) {
          // a staff turned end for end (report 322): its head goes where Chibi's "down" end is not. The turn is taken about
          // the forearm (cheap twist), so the elbow keeps Chibi's line instead of swinging round
          const wU = { ...wr, twistCost: 0.25 }, dir = grip.r.down.clone().negate(), edge = edgeOf(grip.r, hold.edgeR);
          m.wristR = aimWeapon(W, 'r', wU, dir, edge);
          // plant: the hand slides down (or up) until the butt rests on the ground, the elbow pointing out and back
          if (spec.plant) for (let pass = 0; pass < 2; pass++) {
            const H = holderWorld(W, 'r', wr), butt = H.p.clone().addScaledVector(wr.long.clone().applyQuaternion(H.q), wr.butt * H.s);
            const dy = THREE.MathUtils.clamp(0.015 - butt.y, -0.9, 0.3);
            if (Math.abs(dy) < 0.004) break;
            const hq = W.hand_r.q.clone(), pole = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.6, -0.2, -0.5));
            m.plant = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', W.hand_r.p.clone().add(V(0, dy, 0)), pole, hinge.upperarm_r);
            S.setBone(W, 'hand_r', hq);
            m.wristR = aimWeapon(W, 'r', wU, dir, edge, 55 * DEG, false);
          }
        } else m.wristR = hold.right === 'crossbow' ? aimWeapon(W, 'r', wr, grip.r.z, grip.r.x) : aimWeapon(W, 'r', wr, dualDown(grip.r.down, 'r'), edgeOf(grip.r, hold.edgeR));
        // dual: the fist (and the hilt in it: weaponPts leaves out the 13 cm round the grip) kept 7 cm off the trunk — Chibi
        // rests its off hand on the hip, which pressed the off-hand blade's hilt into it
        m.clearR = clearArm(W, 'r', forearmPts('r'), dual ? 0.07 : 0.035, dual ? 36 : 24); m.clearR = Math.max(m.clearR, clearArm(W, 'r', weaponPts('r', wr), dual ? 0.015 : 0, dual ? 36 : 24));
        if (dual) m.clearR = Math.max(m.clearR, clearArm(W, 'r', buttPts('r', wr), 0.03, 45, capsHead));
      }
      if (twoHanded && probe) {
        const H = holderWorld(W, 'r', wr), P = H.p.clone().addScaledVector(wr.long.clone().applyQuaternion(H.q), along);
        const wL = once ? ss(u, 0, 0.1) * (1 - ss(u, 0.7, 0.92)) : 1;
        probeWorst = Math.max(probeWorst, wL * (P.distanceTo(W.upperarm_l.p) - 0.95 * armLen));
        return;
      }
      if (twoHanded) {
        const wL = (once ? ss(u, 0, 0.1) * (1 - ss(u, 0.7, 0.92)) : 1) * holdK[f]; m.wL = wL;
        const keep = ['upperarm_l', 'lowerarm_l', 'hand_l'].map(n => [n, W[n].q.clone()]);
        if (wL > 0.001) {
          // the off hand's point on the handle out of its reach (Chibi thrusts a spear one-handed, arm out to the side):
          // the weapon slides toward the off shoulder, the main arm following by IK, keeping where the weapon points
          {
            const H = holderWorld(W, 'r', wr), P = H.p.clone().addScaledVector(wr.long.clone().applyQuaternion(H.q), along);
            const shL = W.upperarm_l.p, ex = (P.distanceTo(shL) - 0.95 * armLen) * wL;
            if (ex > 0.005) {
              const delta = shL.clone().sub(P).normalize().multiplyScalar(ex), hq = W.hand_r.q.clone();
              const pole = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.5, -0.5, -0.1));
              m.slide = ex; m.reachR = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', W.hand_r.p.clone().add(delta), pole, hinge.upperarm_r);
              S.setBone(W, 'hand_r', hq);
            }
          }
          // a handle out of reach (a wide sweep on longer arms): let go rather than hover beside it
          const miss = offHandOnHandle(W, wr, along), wEff = wL * (1 - ss(miss, 0.03, 0.12));
          m.reachL = miss * wEff; m.wL = wEff; m.missL = miss;                  // what shows: the miss times how firmly it holds
          if (wEff < 0.999) for (const [n, q] of keep) { const ik = W[n].q.clone(); S.setBone(W, n, q.clone()); S.setBone(W, n, q.clone().slerp(ik, wEff)); }
        }
      }
      if (wl) { m.wristL = aimWeapon(W, 'l', wl, dualDown(grip.l.down, 'l'), edgeOf(grip.l, hold.edgeL)); m.clearL = Math.max(clearArm(W, 'l', forearmPts('l'), 0.07, 36), clearArm(W, 'l', weaponPts('l', wl), 0.015, 36), clearArm(W, 'l', buttPts('l', wl), 0.03, 45, capsHead)); }
      if (spec.reach) m.reach = reachHands(W, { pts }, spec.reach);
      // a free off arm (and empty hands) keep out of the hips and thighs
      if (!twoHanded || (m.wL ?? 0) < 0.5) m.clearL = Math.max(m.clearL || 0, clearArm(W, 'l', forearmPts('l'), 0.03, 18));
      if (!wr) m.clearR = clearArm(W, 'r', forearmPts('r'), 0.03, 18);
      const loc = relocal(W);
      loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
      // a main-hand cast: the off arm (a shield, an orb) stays as the idle holds it, riding the chest
      if (spec.main) { const I = idleSampler().at(u * duration % idleSampler().duration).loc0; for (const n of ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l']) loc[n] = { q: I[n].q.clone(), p: null }; }
      const holding = { r: !!wr, l: !!wl || twoHanded || (hands !== 'free' && !!leftItem()) };
      for (const s of ['l', 'r']) handPose(loc, s, holding[s] ? 0.85 : spec.reach?.meet ? 0.05 : 0.3);
      if (twoHanded && (m.wL ?? 1) < 0.5) handPose(loc, 'l', 0.3);
      poses.push({ loc: fillLoc(loc), m });
    };
    if (twoHanded) {
      const g = along, steps = [1, 0.85, 0.7, 0.55, 0.4].map(k => g * k).filter(x => Math.abs(x) >= 0.09);
      let best = steps[0], bestMiss = Infinity;
      for (const cand of steps) {
        along = cand; probeWorst = 0; delete prevHand.r;
        for (let f = 0; f <= N; f += 3) frame(f, true);
        if (probeWorst < bestMiss - 0.01) { bestMiss = probeWorst; best = cand; }
        if (probeWorst <= 0) break;
      }
      along = best; delete prevHand.r; delete prevHand.offL;
    }
    for (let f = 0; f <= N; f++) frame(f, false);
    // a loop must meet itself: some Chibi loops (guard) start from the rest pose and only then settle, which popped
    // 40°+ at the seam — the last 25% blends into the first frame
    if (!once) {
      const n = poses.length, from = Math.floor(n * 0.75);
      for (let i = from; i < n; i++) {
        const k = ss(i, from, n - 1);
        for (const b of S.order) { const L = poses[i].loc[b], F = poses[0].loc[b]; L.q = L.q.clone().slerp(F.q, k); if (b === 'pelvis') L.p = L.p.clone().lerp(F.p, k); }
        // a kneel loop rises back to its first (standing) frame here, joint by joint: that pushed the feet up to 19 cm into
        // the ground (report 323) — each sole is lifted back onto it
        if (spec.kneel) {
          const W = S.fk(poses[i].loc); let moved = false;
          for (const s of ['l', 'r']) {
            const low = soleLow(W, s); if (low >= -0.002) continue;
            const fo = 'foot_' + s, fq = W[fo].q.clone(), hip = W['thigh_' + s].p, ank = W[fo].p;
            ik2(W, S, 'thigh_' + s, 'calf_' + s, fo, ank.clone().add(V(0, -low, 0)), W['calf_' + s].p.clone().sub(hip.clone().add(ank).multiplyScalar(0.5)), hinge['thigh_' + s]);
            S.setBone(W, fo, fq); moved = true;
          }
          if (moved) { const pp = poses[i].loc.pelvis.p.clone(), loc = fillLoc(relocal(W)); loc.pelvis.p = pp; poses[i].loc = loc; }
        }
      }
    }
    // settle (report 322, the staff swing): the end eases into the idle the hands call for, blended in the body's frame
    if (once && spec.settle) easeToIdle(poses, duration, spec.settle, 0, settleTarget(), true);
    const clip = toClip(name, poses, duration);
    clip.userData.once = once;
    return clip;
  }

  // ---- the bow: B's side-on archer on A's method, a long hold, a smooth ease back to idle (anims-bow.js has the timing)
  const bowState = {};
  function buildBow() {
    const file = loadedKits.get('bow'), src = file.clips.shoot;
    const TONE = TONES.combat;
    const wl = weaponInfo('l');
    const duration = BOW.seconds, N = Math.round(duration * 60), poses = [];
    delete prevHand.r; delete prevHand.l;
    for (let f = 0; f <= N; f++) {
      const tt = f / N * duration, B = bowPlan(tt);
      const fi = B.chibiU * (src.frames.length - 1), f0 = Math.floor(fi), f1 = Math.min(src.frames.length - 1, f0 + 1), a = fi - f0;
      const trunk = { k: B.on, hips: B.trunk.hips, chest: B.trunk.chest, head: B.trunk.head };
      const P0 = chibiPose(file, 'shoot', f0, TONE, trunk), P1 = chibiPose(file, 'shoot', f1, TONE, trunk);
      const tw = {}; for (const n in P0.tw) tw[n] = P0.tw[n].clone().slerp(P1.tw[n], a);
      const pelvisP = P0.pelvisP.clone().lerp(P1.pelvisP, a);
      const feet = {}; for (const s of ['l', 'r']) feet[s] = { ank: P0.feet[s].ank.clone().lerp(P1.feet[s].ank, a), rot: P0.feet[s].rot.clone().slerp(P1.feet[s].rot, a), knee: P0.feet[s].knee.clone().slerp(P1.feet[s].knee, a) };
      // the archer's stance: front (left) foot turned toward the target, the back foot square to the line
      let { W } = solveLocals(tw, pelvisP);
      shrug(tw, W); ({ W } = solveLocals(tw, pelvisP));
      const m = { t: tt };
      m.legErr = plantFeet(W, feet);
      if (wl) {
        // the bow arm: reaches along the arrow line (anchor under the right cheekbone, straight ahead) — two-bone IK
        const anchor = W.Head.p.clone().add(V(-0.07, -0.07, 0.08).applyQuaternion(W.Head.q));
        const aim = V(0, Math.sin(B.aimPitch), Math.cos(B.aimPitch));
        const sh = W.upperarm_l.p, reach = (S.len('upperarm_l', 'lowerarm_l') + S.len('lowerarm_l', 'hand_l')) * 0.97;
        const ao = anchor.clone().sub(sh), bq = ao.dot(aim), cq = ao.lengthSq() - reach * reach, sAlong = -bq + Math.sqrt(Math.max(0, bq * bq - cq));
        const fkHandL = W.hand_l.q.clone(), fkL = ['upperarm_l', 'lowerarm_l'].map(n => W[n].q.clone());
        // the bow frame: limbs nearly upright with a slight cant, string toward the archer (holder: limbs +Z, string -X)
        const side = V().crossVectors(aim, V(0, 1, 0)).normalize();
        const limbs = V(0, 1, 0).addScaledVector(side, -0.15); limbs.addScaledVector(aim, -limbs.dot(aim)).normalize();
        // the bow hand's turn is set outright (limbs up, string toward the face): with the arm straight out the wrist
        // limit used to leave the whole bow leaning 30° toward the target
        const bowW = { ...wl, edge: V(1, 0, 0), fixedEdge: true, rollCost: 100 };
        const Hq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(aim, limbs.clone().cross(aim), limbs));
        const handQ = Hq.multiply(wl.q.clone().invert());
        const restPt = V(wl.box.max.x * 0.5, 0, 0.02).multiplyScalar(wl.scale).applyQuaternion(handQ.clone().multiply(wl.q)).add(wl.pos.clone().applyQuaternion(handQ));
        const wrist = anchor.clone().addScaledVector(aim, sAlong).sub(restPt).add(V(0, -0.28 * (1 - B.raise), 0.05 * (1 - B.raise)));
        const pole = side.clone().multiplyScalar(0.8).add(V(0, -1, 0));
        m.missL = ik2(W, S, 'upperarm_l', 'lowerarm_l', 'hand_l', wrist, pole, hinge.upperarm_l);
        aimOnce(W, 'l', bowW, limbs, aim, Math.PI);        // the same turn, its twist shared with the forearm
        const aimedL = W.hand_l.q.clone();
        if (B.on < 0.999) { ['upperarm_l', 'lowerarm_l'].forEach((n, i) => { const ik = W[n].q.clone(); S.setBone(W, n, fkL[i].clone().slerp(ik, B.on)); }); S.setBone(W, 'hand_l', fkHandL.clone().slerp(aimedL, B.on)); }
        m.draw = bowDraw(W, wl, B, anchor);
      }
      const loc = relocal(W); loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
      handPose(loc, 'l', 0.85); handPose(loc, 'r', B.hook > 0.5 ? 0.55 : 0.3);
      poses.push({ loc: fillLoc(loc), m });
    }
    // starts from the idle too (no snap into the archer's stance) — the bow idle when there is one, so a shot from the
    // bow idle and back into it never passes through the plain idle's arms
    const stand = clipFor('bowIdle')?.userData.first;
    easeToIdle(poses, duration, BOW.ease, 0.3, stand ? fillLoc(Object.fromEntries(Object.entries(stand).map(([k, v]) => [k, { q: v.q.clone(), p: v.p.clone() }]))) : idleLoc, !!stand);
    const clip = toClip('bow', poses, duration); clip.userData.once = true;
    return clip;
  }
  /** the draw hand: onto the string, back to the anchor, held, loosed (flies back past the jaw), then down */
  function bowDraw(W, wl, B, anchor) {
    const H = holderWorld(W, 'l', wl);
    const nock = V(wl.box.min.x * H.s, 0, 0.02).applyQuaternion(H.q).add(H.p);
    const fwd = V(1, 0, 0).applyQuaternion(H.q);
    const onString = nock.clone().lerp(anchor, B.pull);
    let target = onString;
    if (B.loosed > 0) target = anchor.clone().addScaledVector(fwd, -0.07 * B.loosed).add(V(-0.05 * B.loosed, 0.02 * B.loosed, 0));
    const sh = W.upperarm_r.p, reach = S.len('upperarm_r', 'lowerarm_r') + S.len('lowerarm_r', 'hand_r'), d = target.distanceTo(sh);
    if (d < 0.3 * reach) target = sh.clone().add(target.clone().sub(sh).multiplyScalar(0.3 * reach / Math.max(d, 1e-3)));
    let err = 0;
    const wIK = B.onString;
    if (wIK > 0.001) {
      const fkHand = W.hand_r.q.clone(), fk = ['upperarm_r', 'lowerarm_r'].map(n => W[n].q.clone());
      // the draw hand: back of the hand out to the archer's right, fingers hooked toward the bow
      const lineDir = nock.clone().sub(anchor).normalize();
      const xAxis = V().crossVectors(V(0, 1, 0), lineDir).normalize().negate();
      const yAxis = lineDir.clone().add(V(0, -0.15, 0)).normalize();
      const zAxis = V().crossVectors(xAxis, yAxis).normalize(); const y2 = V().crossVectors(zAxis, xAxis);
      const hookQ = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, y2, zAxis));
      bowState.ref ??= hookQ;
      const handQ = fkHand.clone().slerp(hookQ, wIK);
      const want = target.clone().sub(gripOffset('r').applyQuaternion(handQ));
      const pole = V(-1, 0.25, -0.15).normalize();
      err = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', want, pole, hinge.upperarm_r);
      if (wIK < 0.999) ['upperarm_r', 'lowerarm_r'].forEach((n, i) => { const ik = W[n].q.clone(); S.setBone(W, n, fk[i].clone().slerp(ik, wIK)); });
      S.setBone(W, 'hand_r', handQ);
    }
    return { pull: B.pull, err, loosed: B.loosed };
  }

  // ---- playing
  const mixer = t._mixer, cache = new Map(), extras = { string: null, arrow: null };
  let offOn = false, current = null, wanted = null;
  const keyFor = name => `${name}|${t.worn.mainhand || ''}|${t.worn.offhand || ''}|${offOn}`;
  const bodyKey = t.group.name;   // 'tabard-male' / 'tabard-female': one skeleton per body
  const kitOf = name => name === 'bow' ? 'bow' : EXTRA[name]?.kit;
  const ctx = { S, R, cal, hinge, ik2, solveLocals, relocal, handPose, fillLoc, clearArm, forearmPts, toClip, V, Q, ss, DEG };
  const stanceCtx = { ...ctx, THREE, aimOnce, weaponInfo, holderWorld, offHandOnHandle, depth, weaponPts, idleSampler, prevHand, prevTw, gripOffset, swingTwist };
  // the pose a strike starts from and settles into: the first frame of the weapon idle the hands call for, else the
  // library idle's (js/anims-strike.js)
  const settleTarget = () => {
    const st = stanceFor(t.worn.mainhand, t.worn.offhand, D.items.items), first = st && clipFor(st)?.userData.first;
    return first ? fillLoc(Object.fromEntries(Object.entries(first).map(([k, v]) => [k, { q: v.q.clone(), p: v.p.clone() }]))) : idleLoc;
  };
  const strikeCtx = { ...stanceCtx, easeToIdle, settleTarget };
  // work and home poses (js/anims-work.js) run over a base clip: the library idle, the new walk or the seated clip
  const baseSampler = name => {
    if (name === 'idle') return idleSampler();
    const c = clipFor(name); if (!c) return null;
    const ips = c.tracks.map(tr => { const [bn, prop] = tr.name.split('.'); return [bn, prop, tr.createInterpolant()]; }).filter(([bn]) => S.bind[bn]);
    return { duration: c.duration, at(tt) {
      const loc = {}; for (const n of S.order) loc[n] = { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() };
      for (const [bn, prop, ip] of ips) { const r = ip.evaluate(tt); if (prop === 'quaternion') loc[bn].q.fromArray(r).normalize(); else loc[bn].p = V().fromArray(r); }
      return { loc0: loc, W: S.fk(loc) };
    } };
  };
  const workCtx = { ...stanceCtx, easeToIdle, baseSampler };
  // the library's spell clips cast with the LEFT hand (the shield arm): with the extras on, 'cast' and 'channel' play a
  // mirrored copy so the main hand casts (owner round G). Mirrored in the body's frame: each bone's change from rest is
  // reflected across the body's middle and given to its partner on the other side.
  function buildMirrorLib(name) {
    const src = lib.animations.find(c => c.name === MIRROR_LIB[name]); if (!src) return null;
    let libPelvis = null; lib.scene.traverse(o => { if (o.isBone && o.name === 'pelvis') libPelvis = o.position.clone(); });
    const ips = [];
    for (const tr of src.tracks) { const [bn, prop] = tr.name.split('.'); if (S.bind[bn] && (prop === 'quaternion' || (prop === 'position' && bn === 'pelvis'))) ips.push([bn, prop, tr.createInterpolant()]); }
    const partner = n => n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n;
    const N = Math.max(12, Math.round(src.duration * 30)), poses = [];
    for (let f = 0; f <= N; f++) {
      const loc = {}; for (const n of S.order) loc[n] = { q: S.bind[n].q.clone(), p: S.bind[n].p.clone() };
      for (const [bn, prop, ip] of ips) { const r = ip.evaluate(f / N * src.duration); if (prop === 'quaternion') loc[bn].q.fromArray(r).normalize(); else loc[bn].p = V().fromArray(r).sub(libPelvis).add(S.bind.pelvis.p); }
      const W = S.fk(loc), W2 = {};
      for (const n of S.order) {
        const p = partner(n); if (!W[p]) { W2[n] = W[n]; continue; }
        const d = W[p].q.clone().multiply(R[p].q.clone().invert());
        W2[n] = { q: new THREE.Quaternion(d.x, -d.y, -d.z, d.w).multiply(R[n].q), p: V(-W[p].p.x, W[p].p.y, W[p].p.z) };
      }
      const l2 = relocal(W2); l2.pelvis.p = loc.pelvis.p.clone(); l2.pelvis.p.x = -l2.pelvis.p.x;
      poses.push({ loc: fillLoc(l2) });
    }
    const c = toClip(name, poses, src.duration); c.userData.once = name === 'cast'; return c;
  }
  function clipFor(name) {
    if (MIRROR_LIB[name]) { const k = keyFor(name); if (!cache.has(k)) { const sk = bodyKey + '|' + k; let c = SHARED.get(sk); if (!c) { c = buildMirrorLib(name); SHARED.set(sk, c); } cache.set(k, c); } return cache.get(k); }
    if (!EXTRA[name]) return null;
    const k = keyFor(name);
    if (!cache.has(k)) {
      const kit = kitOf(name);
      if (kit && !hasSrc(name)) return null;
      if (EXTRA[name].hands === 'library') return null;   // (idleOld: the library idle itself, played by play())
      // characters of the same body holding the same things share one built clip (games: a crowd of heroes builds each
      // clip once, not once each; the build is 5-40 ms)
      const sk = bodyKey + '|' + k;
      let c = SHARED.get(sk);
      if (!c) {
        const t0 = performance.now();
        c = name === 'run' ? buildRun(ctx) : name === 'walk' ? buildWalk(ctx) : name === 'bow' ? buildBow() : STANCES[name] ? buildStance(name, stanceCtx) : STRIKES[name] ? buildStrike(name, strikeCtx) : WORK[name] ? buildWork(name, workCtx) : buildPorted(name);
        if (!c) return null;                       // a stance with nothing in the hand to hold
        BUILD_STATS.built++; BUILD_STATS.ms += performance.now() - t0;
        SHARED.set(sk, c); if (SHARED.size > 400) SHARED.delete(SHARED.keys().next().value);
      } else BUILD_STATS.shared++;
      cache.set(k, c);
    }
    return cache.get(k);
  }
  /** fetch the Chibi source files the named clips need (all extras when no list) */
  async function preload(names = Object.keys(EXTRA)) {
    names = [...names, ...names.filter(n => WORK[n]?.base === 'seated').map(() => 'seated')];   // a seated work pose needs the seated clip
    const kits = [...new Set(names.filter(n => !SPLIT.has(kitOf(n))).map(kitOf).filter(Boolean))];
    const split = [...new Set(names.filter(n => SPLIT.has(kitOf(n))))];
    await Promise.all([
      ...kits.map(async k => { if (!loadedKits.has(k)) loadedKits.set(k, await srcKit(k)); }),
      ...split.map(async n => { if (!hasSrc(n)) await srcClip(kitOf(n), EXTRA[n].src); }),
    ]);
  }
  const hasSrc = name => { const kit = kitOf(name); if (name === 'bow') return loadedKits.has('bow'); return !!loadedKits.get(kit)?.clips?.[EXTRA[name].src]; };
  const basePlay = t.play.bind(t), baseDuration = t.duration.bind(t);
  // one-shots that settle back into the idle by themselves when they end (the rest — a fall, a death — stay down)
  const HOLD_END = new Set(['fall']), LIB_RETURN = new Set(['attack', 'cast', 'punch', 'hit', 'interact']);
  const clipDesc = Object.getOwnPropertyDescriptor(t, 'clip');
  /** play a clip by name: an extra one (EXTRA), `runOld` (the library run) or any library clip */
  function play(name, fade = 0.2) {
    wanted = name; settled = null;
    { const f = EMOTE_FACE[name]; t.layers?.face?.setEmoteExpression?.(f ? f[0] : null, f ? !!f[1] : false); }
    if (name === 'runOld') { current = null; return basePlay('run', fade); }
    if (name === 'walkOld') { current = null; return basePlay('walk', fade); }
    if (name === 'idleOld') { current = null; return basePlay('idle', fade); }
    // standing with a bow, a crossbow, a two-hander, a staff or a spear: that weapon's idle (js/anims-stance.js)
    if (name === 'idle' || name === 'ready') {
      const st = stanceNow(), c = st && clipFor(st);
      if (c) { const action = mixer.clipAction(c); action.timeScale = rate; blendTo(mixer, action, fade, false); current = { name: st, asked: name, action, clip: c }; stanceKey = gearKey(); return true; }
      current = null; stanceKey = gearKey(); return basePlay(name, fade);
    }
    if (MIRROR_LIB[name] && opts.mirrorCasts !== false) {
      const c = clipFor(name);
      if (c) { const action = mixer.clipAction(c); action.timeScale = rate; blendTo(mixer, action, fade, !!c.userData.once); current = { name, action, clip: c }; return true; }
    }
    if (!EXTRA[name]) { current = null; return basePlay(name, fade); }
    let c = clipFor(name);
    if (!c && WORK[name]?.base === 'seated' && !hasSrc('seated') && !play.tried?.has(name)) {   // a seated work pose: fetch the seated clip first (once)
      (play.tried ||= new Set()).add(name); preload([name]).then(() => { if (wanted === name) play(name, fade); }).catch(e => console.warn('Tabard anims:', e.message)); return true;
    }
    if (!c && !kitOf(name)) { current = null; return basePlay('idle', fade); }   // a weapon idle (or a tool clip) with nothing in the hand to hold
    if (!c) { preload([name]).then(() => { if (wanted === name) play(name, fade); }).catch(e => console.warn('Tabard anims:', e.message)); return true; }
    const action = mixer.clipAction(c);
    action.timeScale = rate;
    blendTo(mixer, action, fade, !!c.userData.once);
    current = { name, action, clip: c };
    return true;
  }
  let rate = 1, settled = null;
  t.play = play;
  t.duration = () => current ? current.clip.duration : baseDuration();
  Object.defineProperty(t, 'clip', { configurable: true, enumerable: true, get: () => current ? (current.asked || current.name) : (wanted === 'runOld' || wanted === 'walkOld' || wanted === 'idleOld' ? wanted : clipDesc.get.call(t)) });
  // which stance the hands call for now (null: the plain idle); re-checked each frame while standing, so a weapon put
  // in the hand, sheathed or drawn changes the idle without the game asking again
  let stanceKey = '', stanceMemo = ['', null];
  const gearKey = () => `${t.worn.mainhand || ''}|${t.worn.offhand || ''}|${t.sheathed ? 1 : 0}|${offOn}`;
  const stanceNow = () => {
    const k = gearKey();
    if (stanceMemo[0] !== k) stanceMemo = [k, t.sheathed || offOn ? null : stanceFor(t.worn.mainhand, t.worn.offhand, D.items.items)];
    return stanceMemo[1];
  };
  // calm (the library's posture softener) must not touch these clips; empty-hand clips hide what is held
  const baseUpdate = t.update.bind(t);
  t.update = dt => {
    let w = 0, free = 0;
    for (const c of cache.values()) {
      const a = mixer.existingAction(c); if (!a || !a.enabled || !a.isScheduled()) continue;
      const ew = a.getEffectiveWeight(); const nm = c.name.slice(4);
      if (!MIRROR_LIB[nm]) w += ew;                   // (the mirrored library casts are softened by calm like the library's own)
      if (EXTRA[nm]?.hands === 'free') free += ew;
    }
    if ((wanted === 'idle' || wanted === 'ready') && stanceKey !== gearKey()) play(wanted, 0.3);
    // a finished one-shot eases back into the idle the hands call for (the weapon idle when there is one) and keeps
    // breathing (owner round G: "after Slash it goes to an A-pose and freezes"); addAnims(t, { settle: false }) opts out
    if (opts.settle !== false && wanted && wanted !== 'idle' && wanted !== 'ready') {
      const a = current ? current.action : mixer._actions.find(x => x.enabled && x.loop === THREE.LoopOnce && x.getEffectiveWeight() > 0.99);
      const once = current ? !!current.clip.userData.once && !HOLD_END.has(current.name) : LIB_RETURN.has(wanted);
      if (once && a && a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 1e-3) { const back = wanted; play('idle', 0.3); settled = back; }
    }
    const k = t.calm; t.calm = k * (1 - Math.min(1, w));
    baseUpdate(dt);
    t.calm = k;
    hideHeld(free > 0.5 && !t.sheathed);
    updateBowExtras();
  };
  let hidden = [];
  function hideHeld(on) {
    if (!on) { for (const h of hidden) { h.visible = true; delete h.userData.tbHidden; } hidden = []; return; }
    if (hidden.length) return;
    const pre = heldPrefixes();
    t.group.traverse(o => { if (o.name && o.visible && pre.some(p => o.name.startsWith(p)) && /@(hand_[lr]|lowerarm_l)$/.test(o.name)) hidden.push(o); });
    for (const c of t.bones.hand_l.children) if (c.userData.tbExtra === 'offcopy') hidden.push(c);
    for (const h of hidden) { h.visible = false; h.userData.tbHidden = true; }
  }
  // bow string + arrow while the bow clip plays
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
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.022, 0.07), new THREE.MeshLambertMaterial({ color: 0xc83a2a })); fl.position.z = 0.05;
      g.add(shaft, head, fl); extras.arrow = g;
      t.group.add(extras.string, extras.arrow);
    }
    t.group.updateMatrixWorld(true);
    const inv = t.group.matrixWorld.clone().invert(), H = wl.holder.matrixWorld;
    const tipU = V(wl.box.min.x * 0.6, 0, wl.box.max.z * 0.97).applyMatrix4(H).applyMatrix4(inv);
    const tipD = V(wl.box.min.x * 0.6, 0, wl.box.min.z * 0.97).applyMatrix4(H).applyMatrix4(inv);
    const restStr = V(wl.box.min.x, 0, 0.02).applyMatrix4(H).applyMatrix4(inv);
    const hand = gripOffset('r').applyMatrix4(t.bones.hand_r.matrixWorld).applyMatrix4(inv);
    const B = bowPlan(current.action.time);
    const pulled = B.onString > 0.6 && B.loosed < 0.02;
    const mid = pulled ? hand : restStr;
    const p = extras.string.geometry.attributes.position;
    p.setXYZ(0, tipU.x, tipU.y, tipU.z); p.setXYZ(1, mid.x, mid.y, mid.z); p.setXYZ(2, tipD.x, tipD.y, tipD.z); p.needsUpdate = true;
    extras.string.visible = true;
    const grip = V(0, 0, 0.02).applyMatrix4(H).applyMatrix4(inv);
    extras.arrow.visible = pulled;
    if (pulled) { extras.arrow.position.copy(mid); extras.arrow.quaternion.copy(fromTo(V(0, 0, 1), grip.clone().sub(mid))); }
  }
  const api = {
    play, preload, clipFor, names: Object.keys(EXTRA), get current() { return current?.name || null; },
    /** the one-shot that last ended and settled back into the idle by itself (null after the next play) */
    get settled() { return settled; },
    /** playback speed for the extra clips (1 = their own pace); library clips keep the mixer's */
    setRate(k) { rate = k; for (const c of cache.values()) { const a = mixer.existingAction(c); if (a) a.timeScale = k; } },
    /** dual wield: a mirrored copy of the main-hand weapon in the left hand (on) or not */
    offhandCopy(on = true) { offOn = !!on; return holdOffhandCopy(on); },
    /** forget built clips (after a body or gear change the cache key changes anyway; this frees the old ones) */
    clear() { for (const c of cache.values()) mixer.uncacheClip(c); cache.clear(); },
    weaponInfo, skeleton: S, duration: name => clipFor(name)?.duration ?? 0,
    /** the ground speed (m/s) the new run is planned for on THIS body: play it at speed / runSpeed and the feet don't slide */
    runSpeed: RUN.speed * (S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r')) / 0.885,
    /** the ground speed (m/s) the new walk (js/anims-walk.js, P1b) is planned for on THIS body: play it at speed / walkSpeed */
    walkSpeed: WALK.speed * (S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r')) / 0.885,
    /** playback speed of the extra clip playing now (games: the run scaled to the ground speed, a swing to its blow) */
    setCurrentRate(k) { if (current) current.action.timeScale = rate * k; },
    /** jump the extra clip playing now to `sec` (a game starts the long bow clip near its draw) */
    seek(sec) { if (current) current.action.time = Math.max(0, Math.min(current.clip.duration - 1e-3, sec)); },
    /** build these clips ahead, one per animation frame, so the first swing never stalls a frame */
    async warm(names) {
      await preload(names);
      for (const n of names) { if (!EXTRA[n] || cache.has(keyFor(n))) continue; clipFor(n); await new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout)(r)); }
    },
  };
  t._extra = api;
  if (opts.preload) await preload(opts.preload === true ? undefined : opts.preload);
  return api;
}

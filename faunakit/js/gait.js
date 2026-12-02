// Fauna Kit — four-legged locomotion on any rigged model (three.js). The timing is js/gait-core.js (pure); this file
// turns it into bones: each foot is PLACED on the ground (two-bone reach for every leg, knee bent the right way: front
// middle joint forward, hind hock back), the hoof rolls over the toe as it leaves and lands heel first, the withers and
// hips ride up and down on the legs that carry them, the head nods with the fore feet, the body leans over the feet
// bearing its weight and bends into turns, the tail follows through on a spring; standing animals breathe, look
// about and graze.
//
//   import { createGait } from '<playground>/faunakit/js/gait.js';
//   const g = createGait(group, RIGS.rigs.quad_rig, { hip: 1.3, style: { trot: 'pace' }, groundAt });
//   every frame, AFTER moving `group`:  g.update(dt, { speed })   (metres per second along the group's +Z)
//                                       g.update(dt)              (no speed: it is measured from how the group moved)
//                                       g.update(dt, { fallback: 1.1 })  (and if it isn't moving, walk on the spot at 1.1 hip heights a second)
//   g.gait → 'walk' | 'trot' | 'pace' | 'canter' | 'gallop'; g.pose = 'auto' | 'idle' | 'graze'
//
// `group` = the object the game moves, facing +Z, feet on its y = 0. It may be scaled (a game scales a 1 m model to its
// size): everything here works in the group's own units, and speeds / ground heights given in world metres are
// converted. The rig map (data/rigs.json) names the bones; `ends` (optional) names a node at the bottom of each leg
// chain, `hoofs` (optional) bones that are not children of the leg (an IK hoof) — they are carried to the leg's end.
import * as THREE from 'three';
import { PropertyBinding } from 'three';
import { gaitClock, LEGS } from './gait-core.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3();

/** Our free four-leg rig (avatar-3d/fal/tools/blender/quad_rig.py) — the same map as data/rigs.json "quad_rig" (a test keeps them equal), here so a game can use the gait without loading the json. */
export const QUAD_RIG = Object.freeze({"hips":"hips","spine":["spine_1","spine_2","spine_3"],"neck":["neck"],"head":"head","tail":["tail_1","tail_2","tail_3","tail_4"],"legs":{"lf":["leg_fl_1","leg_fl_2","leg_fl_3"],"rf":["leg_fr_1","leg_fr_2","leg_fr_3"],"lh":["leg_bl_1","leg_bl_2","leg_bl_3"],"rh":["leg_br_1","leg_br_2","leg_br_3"]}});

export function findBone(root, name) {
  if (!name) return null;
  return root.getObjectByName(name) || root.getObjectByName(PropertyBinding.sanitizeNodeName(name)) || null;
}

export function createGait(root, rig, { hip = null, style = {}, groundAt = null, poles = null } = {}) {
  const missing = [];
  const get = n => { const b = findBone(root, n); if (n && !b) missing.push(n); return b; };
  const hips = get(rig.hips);
  const spine = (rig.spine || []).map(get).filter(Boolean);
  const neck = (rig.neck || []).map(get).filter(Boolean);
  const head = get(rig.head);
  const tail = (rig.tail || []).map(get).filter(Boolean);
  const legs = {};
  for (const k of LEGS) {
    const chain = (rig.legs?.[k] || []).map(get);
    if (chain.length === 2 && chain.every(Boolean)) legs[k] = { single: true, upper: chain[0], lower: chain[1], foot: chain[1], end: null, hoof: null };   // a one-bone leg (older free models)
    else if (chain.length === 3 && chain.every(Boolean)) legs[k] = { upper: chain[0], lower: chain[1], foot: chain[2], end: rig.ends?.[k] ? get(rig.ends[k]) : null, hoof: rig.hoofs?.[k] ? get(rig.hoofs[k]) : null };
  }
  const all = [...new Set([hips, ...spine, ...neck, head, ...tail, ...Object.values(legs).flatMap(l => [l.upper, l.lower, l.foot, l.hoof])].filter(Boolean))];
  const rest = new Map(all.map(b => [b, { q: b.quaternion.clone(), p: b.position.clone() }]));

  // measure the rest pose in the group's own space
  root.updateMatrixWorld(true);
  const toLocal = v => root.worldToLocal(v);
  const wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
  let hipH = 0;
  const rq0 = new THREE.Quaternion(); root.getWorldQuaternion(rq0);
  for (const [k, L] of Object.entries(legs)) {
    const H = toLocal(wp(L.upper)), K = toLocal(wp(L.lower)), A = toLocal(wp(L.foot));
    L.l1 = H.distanceTo(K); L.l2 = K.distanceTo(A);
    L.home = A.clone(); L.ankleH = Math.max(0.005, A.y);
    hipH = Math.max(hipH, H.y);
    // knee direction: fore legs bend their middle joint forward (the wrist / "knee"), hind legs bend the hock back
    const fore = k[1] === 'f';
    L.pole = new THREE.Vector3(0, 0, (poles?.[k] ?? (fore ? 1 : -1)));
    const fq = new THREE.Quaternion(); L.foot.getWorldQuaternion(fq);
    L.footRest = rq0.clone().invert().multiply(fq);
    if (L.hoof) { const hq = new THREE.Quaternion(); L.hoof.getWorldQuaternion(hq); L.hoofRest = rq0.clone().invert().multiply(hq); L.hoofOff = toLocal(wp(L.hoof)).sub(L.end ? toLocal(wp(L.end)) : A.clone()); }
    L.fore = fore;
  }
  const H = hip || hipH || 1;                      // in the group's units (the caller's `hip` is too)
  const clock = gaitClock({ hipHeight: H, style });
  const len = (legs.lf && legs.lh) ? Math.abs(legs.lf.home.z - legs.lh.home.z) || H : H;
  // the body tips on a slope about its MIDDLE (between the fore and hind feet), not about the hip bone — tipping about
  // the hips lifted the hind end off an uphill slope (hind feet 0.15 m in the air on a 25 % slope, 2026-12-01)
  const zMid = (legs.lf && legs.lh) ? (legs.lf.home.z + legs.lh.home.z) / 2 : 0;
  const hipsZ = hips ? toLocal(wp(hips)).z : zMid;
  let pose = 'auto', still = 0, graze = 0, grazeTarget = 0, clockT = 0, lastStep = null;
  let lastPos = null, lastYaw = null, turn = 0, smooth = 0, crouch = 0;
  const tailSpring = { a: 0, v: 0 };
  const lookSeed = Math.random() * 10;

  const scaleOf = () => { root.getWorldScale(_s); return _s.y || 1; };
  /** Turn bone b about an axis given in the GROUP's space, by angle a (after its rest turn). */
  function turnBy(b, axisLocal, a) {
    if (!b || !a) return;
    root.getWorldQuaternion(_rq);
    _a.copy(axisLocal).applyQuaternion(_rq).normalize();
    b.parent.getWorldQuaternion(_pq);
    _q.setFromAxisAngle(_a, a);
    _q2.copy(_pq).invert().multiply(_q).multiply(_pq);
    b.quaternion.premultiply(_q2);
    b.updateMatrixWorld(true);
  }
  /** Move bone b by a vector given in the group's space (group units). */
  function shiftBy(b, vLocal) {
    if (!b) return;
    const p = toLocal(wp(b, _b)).add(vLocal);
    root.localToWorld(p);
    b.parent.worldToLocal(p);
    b.position.copy(p);
    b.updateMatrixWorld(true);
  }
  /** Aim bone b so the point `fromW` (world, moved with it) heads toward `toW` (world) — the smallest turn. */
  function aim(b, fromW, toW) {
    const o = wp(b, _c);
    const u = _d.copy(fromW).sub(o).normalize(), v = _t.copy(toW).sub(o).normalize();
    if (!Number.isFinite(u.x) || !Number.isFinite(v.x)) return;
    _q.setFromUnitVectors(u, v);
    b.parent.getWorldQuaternion(_pq);
    _q2.copy(_pq).invert().multiply(_q).multiply(_pq);
    b.quaternion.premultiply(_q2);
    b.updateMatrixWorld(true);
  }

  const Hl = new THREE.Vector3(), Kw = new THREE.Vector3(), Aw = new THREE.Vector3(), Pl = new THREE.Vector3(), kneeW = new THREE.Vector3(), endW = new THREE.Vector3(), dir = new THREE.Vector3();
  // two-bone reach, worked out in the group's space (so a scaled group is fine)
  function solveLeg(L, target) {
    root.updateMatrixWorld(false);
    if (L.single) {   // one bone: swing it so its end points at the spot (it cannot shorten; a lifted foot swings a little forward)
      toLocal(wp(L.upper, Hl)); dir.copy(target).sub(Hl).normalize();
      endW.copy(Hl).addScaledVector(dir, L.l1 + L.l2); root.localToWorld(endW);
      aim(L.upper, wp(L.lower, Aw), endW); return;
    }
    toLocal(wp(L.upper, Hl));
    const l1 = L.l1, l2 = L.l2;
    dir.copy(target).sub(Hl); let d = dir.length();
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
    dir.normalize();
    Pl.copy(L.pole).sub(_b.copy(dir).multiplyScalar(L.pole.dot(dir)));
    if (Pl.lengthSq() < 1e-8) Pl.set(0, 0, L.fore ? 1 : -1);
    Pl.normalize();
    const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    kneeW.copy(Hl).addScaledVector(dir, a).addScaledVector(Pl, h); root.localToWorld(kneeW);
    endW.copy(Hl).addScaledVector(dir, d); root.localToWorld(endW);
    wp(L.lower, Kw);
    aim(L.upper, Kw, kneeW);
    wp(L.foot, Aw);
    aim(L.lower, Aw, endW);
  }
  function setFoot(L, pitch) {
    if (L.single) return;
    // the foot keeps its rest turn relative to the group, tipped by `pitch` (+ = toe down / heel up)
    root.getWorldQuaternion(_rq);
    const want = _q.copy(_rq).multiply(L.footRest);
    if (pitch) want.premultiply(_q2.setFromAxisAngle(_a.copy(X).applyQuaternion(_rq), pitch));
    L.foot.parent.getWorldQuaternion(_pq);
    L.foot.quaternion.copy(_pq.invert().multiply(want));
    L.foot.updateMatrixWorld(true);
    if (L.hoof) {   // an IK hoof bone that is not a child of the leg: carry it to the bottom of the leg
      const end = L.end ? wp(L.end, _a) : wp(L.foot, _a);
      toLocal(end).add(L.hoofOff); root.localToWorld(end);
      L.hoof.parent.worldToLocal(end); L.hoof.position.copy(end);
      root.getWorldQuaternion(_rq);
      const hw = _q.copy(_rq).multiply(L.hoofRest);
      if (pitch) hw.premultiply(_q2.setFromAxisAngle(_b.copy(X).applyQuaternion(_rq), pitch));
      L.hoof.parent.getWorldQuaternion(_pq); L.hoof.quaternion.copy(_pq.invert().multiply(hw));
      L.hoof.updateMatrixWorld(true);
    }
  }

  const tgt = new THREE.Vector3(), wpos = new THREE.Vector3(), fwd = new THREE.Vector3();
  const api = {
    missing, legs: Object.keys(legs), hip: H,
    get gait() { return lastStep?.gait || 'walk'; },
    get step() { return lastStep; },
    get pose() { return pose; }, set pose(v) { pose = v; },
    /** world speed in m/s (optional: measured from the group's movement when left out) */
    update(dt, { speed = null, fallback = 0 } = {}) {
      dt = Math.min(Math.max(dt, 1e-4), 0.1); clockT += dt;
      const sc = scaleOf();
      // how the group moved since last frame: forward speed and turn rate
      root.updateMatrixWorld(true);
      root.getWorldPosition(wpos); root.getWorldQuaternion(_rq);
      fwd.copy(Z).applyQuaternion(_rq); const yaw = Math.atan2(fwd.x, fwd.z);
      let measured = 0, yawRate = 0;
      if (lastPos) { measured = _a.copy(wpos).sub(lastPos).dot(fwd) / dt; let dy = yaw - lastYaw; dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; yawRate = dy / dt; }
      lastPos = (lastPos || new THREE.Vector3()).copy(wpos); lastYaw = yaw;
      if (speed == null) smooth += (measured - smooth) * Math.min(1, dt * 8);   // a game's positions jitter a little
      // fallback (body heights a second): a clip that asks to walk while the group stands still walks on the spot
      const sp = speed != null ? Math.max(0, speed) / sc : smooth < 0.05 * sc && fallback ? fallback * H : Math.max(0, smooth) / sc;
      turn += (Math.max(-2, Math.min(2, yawRate)) - turn) * Math.min(1, dt * 5);
      // turning steps too (on the spot it is the only stepping): quick enough that the body turns at most ~0.45 rad
      // over one planted foot (a slow walk on the spot while spinning had each foot down for 2.5 s = 3 rad of turn)
      const turnF = Math.abs(turn) > 0.05 ? 0.66 * Math.abs(turn) / 0.45 : 0;
      const st = clock.step(dt, sp, turnF); lastStep = st;
      const stanceT = st.f > 0 ? st.duty / st.f : 0;   // seconds a foot stays down
      for (const [b, r] of rest) { b.quaternion.copy(r.q); b.position.copy(r.p); }
      root.updateMatrixWorld(true);
      // standing: breathe, look about, graze now and then
      still = st.move < 0.05 ? still + dt : 0;
      if (pose === 'graze') grazeTarget = 1; else if (pose === 'idle') grazeTarget = 0;
      else grazeTarget = still > 3 && Math.sin(clockT * 0.21 + lookSeed) > 0.1 ? 1 : 0;
      graze += (grazeTarget - graze) * Math.min(1, dt * 1.6);
      const breath = Math.sin(clockT * 2.2) * (1 - st.move);
      const look = Math.sin(clockT * 0.5 + lookSeed) * 0.35 * (1 - st.move) * (1 - graze) + turn * 0.12 * st.move;
      // slope: tip the body to the ground under the fore and hind feet
      let slope = 0, ground0 = 0, gF = 0, gH = 0;
      if (groundAt) {
        const p0 = root.localToWorld(_a.set(0, 0, 0)); ground0 = groundAt(p0.x, p0.z);
        const zf = (legs.lf?.home.z ?? 0.5), zh = (legs.lh?.home.z ?? -0.5);
        const pf = root.localToWorld(_b.set(0, 0, zf)), ph = root.localToWorld(_c.set(0, 0, zh));
        gF = (groundAt(pf.x, pf.z) - ground0) / sc; gH = (groundAt(ph.x, ph.z) - ground0) / sc;
        slope = Math.atan2(gF - gH, zf - zh || 1);
      }
      // tip about the middle: the hips go down (uphill) / up (downhill) by their distance behind it
      const tipY = (hipsZ - zMid) * Math.sin(slope * 0.8);
      // body: the hips and withers ride on their legs (pitch = the difference), lean over the weight-bearing side,
      // bank into turns, gait rock (canter / gallop), breathing
      const b = st.body, rise = (b.front + b.back) / 2, rock = Math.atan2(b.front - b.back, len);
      shiftBy(hips, _t.set(b.sway * H * 0.25, rise + breath * 0.006 * H + tipY, 0));
      turnBy(hips, X, -(slope * 0.8) - b.pitch - rock);
      turnBy(hips, Z, b.roll - b.sway * 0.6 + turn * 0.05 * st.move);
      spine.forEach((s, i) => { turnBy(s, Y, turn * 0.06 * st.move + look * 0.08 + b.sway * 0.3 * (i % 2 ? -1 : 1)); turnBy(s, X, breath * 0.01 + rock / Math.max(1, spine.length) * 0.5); });
      // neck and head: nod with the fore feet, look about and into turns, down to graze; eyes level on a slope
      const nk = neck.length || 1;
      neck.forEach(n => { turnBy(n, X, (b.nod + graze * 0.85 + slope * 0.4 + rock * 0.6) / nk); turnBy(n, Y, look * 0.5 / nk); });
      turnBy(head, X, -b.nod * 0.4 + graze * 0.35);
      turnBy(head, Y, look * 0.4);
      // tail: a spring that lags behind turns and bounces, swishes when standing
      tailSpring.v += (-(tailSpring.a) * 18 - tailSpring.v * 5 - turn * 6 - (b.front - b.back) * 40) * dt; tailSpring.a += tailSpring.v * dt;
      tail.forEach((t, i) => {
        const w = (i + 1) / tail.length;
        turnBy(t, Y, (tailSpring.a * 0.6 + Math.sin(st.cycle * Math.PI * 2 - i * 0.6) * 0.08 * st.move + Math.sin(clockT * 1.7 - i * 0.8) * 0.15 * (1 - st.move)) * (0.5 + w));
        turnBy(t, X, (-0.06 * st.move + tailSpring.a * 0.2) * w);
      });
      // legs: every foot to its spot. First the spots, then the body crouches by whatever a leg could not reach (a
      // foot far forward / back at the end of a long stride, or down a slope — before, such a foot hung in the air),
      // coming back up gently; then each leg reaches its spot.
      root.updateMatrixWorld(true);
      let need = 0;
      for (const k of Object.keys(legs)) {
        const L = legs[k], f = st.feet[k], tgt = L.tgt || (L.tgt = new THREE.Vector3());
        // where the body is, tau seconds from this foot's mid-stance, moving at its real speed (not the clock's) round
        // its real turn: a planted foot stays where it was put while the body walks and turns over it — so on a bend it
        // sweeps sideways under the body, not just backwards (before: feet skated on every bend and spun with the body
        // on the spot, 2026-12-01)
        const v = sp * st.move, w = turn * st.move, tau = -f.along * stanceT;
        const bx = Math.abs(w) < 1e-4 ? 0 : v / w * (1 - Math.cos(w * tau)), bz = Math.abs(w) < 1e-4 ? v * tau : v / w * Math.sin(w * tau);
        const a = -w * tau, ca = Math.cos(a), sa = Math.sin(a), dx = L.home.x - bx, dz = L.home.z - bz;
        const lift = f.lift * st.lift * H * Math.min(1, st.move * 1.5);
        tgt.set(dx * ca + dz * sa, L.ankleH + lift, -dx * sa + dz * ca);
        if (groundAt) {
          const fw = root.localToWorld(_a.copy(tgt).setY(0));
          tgt.y += (groundAt(fw.x, fw.z) - ground0) / sc;
        }
        if (!L.single) {
          toLocal(wp(L.upper, Hl));
          const max = (L.l1 + L.l2) * 0.985, hx = tgt.x - Hl.x, hz = tgt.z - Hl.z, h2 = hx * hx + hz * hz;
          if (Hl.distanceTo(tgt) > max) need = Math.max(need, Hl.y - tgt.y - Math.sqrt(Math.max(0, max * max - h2)));
        }
      }
      crouch = Math.min(H * 0.25, Math.max(need, crouch - dt * H * 0.4));
      if (crouch > 1e-4) { shiftBy(hips, _t.set(0, -crouch, 0)); root.updateMatrixWorld(true); }
      for (const k of Object.keys(legs)) {
        const L = legs[k], f = st.feet[k];
        solveLeg(L, L.tgt);
        setFoot(L, (f.pitch || 0) * Math.min(1, st.move * 1.5) * (L.fore ? 1 : 0.8));
      }
      return st;
    },
  };
  return api;
}

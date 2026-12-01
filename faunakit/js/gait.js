// Fauna Kit — four-legged locomotion on any rigged model (three.js). The timing is js/gait-core.js (pure); this file
// turns it into bones: each foot is PLACED on the ground (two-bone reach for every leg, knee bent the right way: front
// mid-joint forward, hind hock back), the body is kept level with a small natural bob / sway / nod, the tail swings, and
// standing animals breathe, look about and graze.
//
//   import { createGait, rigFor } from '<playground>/faunakit/js/gait.js';
//   const g = createGait(group, rigFor('quad_rig'), { hip: 1.3, style: { trot: 'pace' }, groundAt });
//   every frame, AFTER moving `group`:  g.update(dt, { speed })   (speed = metres per second along the group's +Z)
//   g.gait → 'walk' | 'trot' | 'pace' | 'canter' | 'gallop'; g.pose = 'auto' | 'idle' | 'graze'
//
// `group` = the object the game moves (unscaled, facing +Z, feet on its y = 0); the model can be scaled inside it.
// The rig map (data/rigs.json) names the bones; a missing bone is skipped and listed in g.missing.
import * as THREE from 'three';
import { PropertyBinding } from 'three';
import { gaitClock, LEGS } from './gait-core.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();

function findBone(root, name) {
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
    if (chain.length === 3 && chain.every(Boolean)) legs[k] = { upper: chain[0], lower: chain[1], foot: chain[2] };
  }
  const all = [hips, ...spine, ...neck, head, ...tail, ...Object.values(legs).flatMap(l => [l.upper, l.lower, l.foot])].filter(Boolean);
  const rest = new Map(all.map(b => [b, { q: b.quaternion.clone(), p: b.position.clone() }]));

  // measure the rest pose in the group's own space (metres)
  root.updateMatrixWorld(true);
  const toLocal = v => root.worldToLocal(v);
  const wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
  let hipH = 0;
  for (const [k, L] of Object.entries(legs)) {
    const H = toLocal(wp(L.upper)), K = toLocal(wp(L.lower)), A = toLocal(wp(L.foot));
    L.l1 = H.distanceTo(K); L.l2 = K.distanceTo(A);
    L.home = A.clone(); L.ankleH = Math.max(0.005, A.y);
    L.hipY = H.y; hipH = Math.max(hipH, H.y);
    // knee direction: fore legs bend their middle joint forward (the wrist / "knee"), hind legs bend the hock back
    const fore = k[1] === 'f';
    L.pole = new THREE.Vector3(0, 0, (poles?.[k] ?? (fore ? 1 : -1)));
    // the foot's rest turn relative to the group (kept flat on the ground)
    const fq = new THREE.Quaternion(); L.foot.getWorldQuaternion(fq);
    const rq = new THREE.Quaternion(); root.getWorldQuaternion(rq);
    L.footRest = rq.invert().multiply(fq);
    L.fore = fore;
  }
  const H = hip || hipH || 1;
  const clock = gaitClock({ hipHeight: H, style });
  let pose = 'auto', still = 0, graze = 0, grazeTarget = 0, clockT = 0, lastStep = null;
  const lookSeed = Math.random() * 10;

  /** Turn bone b about an axis given in the GROUP's space, by angle a (after its rest turn). */
  function turnBy(b, axisLocal, a) {
    if (!b || !a) return;
    root.getWorldQuaternion(_rq);
    _a.copy(axisLocal).applyQuaternion(_rq).normalize();
    b.parent.getWorldQuaternion(_pq);
    _q.setFromAxisAngle(_a, a);
    // local' = parentWorld⁻¹ · Δ · parentWorld · local
    _q2.copy(_pq).invert().multiply(_q).multiply(_pq);
    b.quaternion.premultiply(_q2);
    b.updateMatrixWorld(true);
  }
  /** Move bone b by a vector given in the group's space. */
  function shiftBy(b, vLocal) {
    if (!b) return;
    root.getWorldQuaternion(_rq);
    _a.copy(vLocal).applyQuaternion(_rq);                      // world direction × metres (group unscaled)
    const p = wp(b, _b).add(_a);
    b.parent.worldToLocal(p);
    b.position.copy(p);
    b.updateMatrixWorld(true);
  }
  /** Aim bone b so the point `from` (world, moved with it) heads toward `to` (world) — the smallest turn. */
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

  const tgt = new THREE.Vector3(), Hw = new THREE.Vector3(), Kw = new THREE.Vector3(), Aw = new THREE.Vector3(), Tw = new THREE.Vector3(), Pw = new THREE.Vector3();
  function solveLeg(L, targetLocal) {
    root.updateMatrixWorld(false);
    wp(L.upper, Hw); wp(L.lower, Kw); wp(L.foot, Aw);
    Tw.copy(targetLocal); root.localToWorld(Tw);
    const l1 = L.l1, l2 = L.l2;
    const toT = _a.copy(Tw).sub(Hw); let d = toT.length();
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-4);
    const dir = toT.normalize();
    root.getWorldQuaternion(_rq);
    const pole = Pw.copy(L.pole).applyQuaternion(_rq);
    pole.sub(_b.copy(dir).multiplyScalar(pole.dot(dir))).normalize();
    const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const kneeW = _c.copy(Hw).addScaledVector(dir, a).addScaledVector(pole, h);
    const kneeTo = new THREE.Vector3().copy(kneeW);
    aim(L.upper, Kw, kneeTo);
    wp(L.lower, Kw); wp(L.foot, Aw);
    const end = new THREE.Vector3().copy(Hw).addScaledVector(dir, d);
    aim(L.lower, Aw, end);
  }
  function setFoot(L, pitch) {
    // keep the foot at its rest turn relative to the group, tipped by `pitch` (toe down while lifted)
    root.getWorldQuaternion(_rq);
    const want = _q.copy(_rq).multiply(L.footRest);
    if (pitch) want.premultiply(_q2.setFromAxisAngle(_a.copy(X).applyQuaternion(_rq), pitch));
    L.foot.parent.getWorldQuaternion(_pq);
    L.foot.quaternion.copy(_pq.invert().multiply(want));
    L.foot.updateMatrixWorld(true);
  }

  const api = {
    missing, legs: Object.keys(legs), hip: H,
    get gait() { return lastStep?.gait || 'walk'; },
    get step() { return lastStep; },
    get pose() { return pose; }, set pose(v) { pose = v; },
    update(dt, { speed = 0 } = {}) {
      dt = Math.min(dt, 0.1); clockT += dt;
      const st = clock.step(dt, speed); lastStep = st;
      for (const [b, r] of rest) { b.quaternion.copy(r.q); b.position.copy(r.p); }
      root.updateMatrixWorld(true);
      // standing: breathe, look about, graze now and then
      still = st.move < 0.05 ? still + dt : 0;
      if (pose === 'graze') grazeTarget = 1; else if (pose === 'idle') grazeTarget = 0;
      else grazeTarget = still > 3 && Math.sin(clockT * 0.21 + lookSeed) > 0.1 ? 1 : 0;
      graze += (grazeTarget - graze) * Math.min(1, dt * 1.6);
      const breath = Math.sin(clockT * 2.2) * (1 - st.move);
      const look = Math.sin(clockT * 0.5 + lookSeed) * 0.35 * (1 - st.move) * (1 - graze);
      // slope: tip the body to the ground under the fore and hind feet
      let slope = 0, ground0 = 0;
      if (groundAt) {
        root.updateMatrixWorld(false);
        const p0 = root.localToWorld(_a.set(0, 0, 0)); ground0 = groundAt(p0.x, p0.z);
        const zf = (legs.lf?.home.z ?? 0.5), zh = (legs.lh?.home.z ?? -0.5);
        const pf = root.localToWorld(_b.set(0, 0, zf)), ph = root.localToWorld(_c.set(0, 0, zh));
        slope = Math.atan2(groundAt(pf.x, pf.z) - groundAt(ph.x, ph.z), zf - zh || 1);
      }
      // body: bob, pitch (slope + gait rock), roll (pacers), sway along the spine, breathing
      shiftBy(hips, _t.set(0, st.body.bob + breath * 0.006 * H, 0));
      turnBy(hips, X, -(slope * 0.8) - st.body.pitch);
      turnBy(hips, Z, st.body.roll);
      spine.forEach((b, i) => { turnBy(b, Y, st.body.sway * (i % 2 ? -1 : 1) * 0.6 + look * 0.08); turnBy(b, X, breath * 0.01); });
      // neck and head: nod with the stride, look about, down to graze; keep the eyes level on a slope
      const nk = neck.length || 1;
      neck.forEach(b => { turnBy(b, X, (st.body.nod + graze * 0.85 + slope * 0.4) / nk); turnBy(b, Y, look * 0.5 / nk); });
      turnBy(head, X, -st.body.nod * 0.5 + graze * 0.35);
      turnBy(head, Y, look * 0.4);
      // tail: swings with the stride, swishes when standing
      tail.forEach((b, i) => {
        const w = (i + 1) / tail.length;
        turnBy(b, Y, (Math.sin(st.cycle * Math.PI * 2 - i * 0.6) * 0.12 * st.move + Math.sin(clockT * 1.7 - i * 0.8) * 0.15 * (1 - st.move)) * (0.5 + w));
        turnBy(b, X, -0.05 * st.move * w);
      });
      // legs: every foot to its spot
      root.updateMatrixWorld(true);
      for (const k of Object.keys(legs)) {
        const L = legs[k], f = st.feet[k];
        const reach = st.reach * st.move;
        const lift = f.lift * st.lift * H * Math.min(1, st.move * 1.5);
        tgt.set(L.home.x, L.ankleH + lift, L.home.z + f.along * reach);
        if (groundAt) {
          const fw = root.localToWorld(_a.copy(tgt).setY(0));
          tgt.y += groundAt(fw.x, fw.z) - ground0;
        }
        solveLeg(L, tgt);
        setFoot(L, f.stance ? 0 : 0.7 * f.lift * st.move);
      }
      return st;
    },
  };
  return api;
}

/** A rig map from data/rigs.json by id (pass the loaded RIGS, or it is fetched by kit.js). */
export function rigFrom(rigs, id) { return rigs.rigs[id]; }

// Fauna Kit — farm-animal pose clips for any four-legged rig the gait walks (three.js). Layered ON TOP of the gait: call
// poser.update(dt) right after gait.update(dt), every frame. Rotations are given in the animal's own frame (it faces +Z,
// left = +X): pitch about X (+ = front end / foot goes down / back), yaw about Y, roll about Z — so the same numbers
// work on our free quad rig (every fal animal) and the Quaternius rigs, whatever way their bones point.
//
//   import { createPoser, POSE_CLIPS } from '<playground>/faunakit/js/poses.js';
//   const pose = createPoser(animal.group, RIGS.rigs.quad_rig, { hip: def.hip });
//   pose.play('lie')            loops: lie · sleep · eat · eat_trough · drink · stand · lean
//   pose.play('shake')          one-shots (back to the last loop, or nothing, when done): shake · startle · hop_up
//   pose.play(null)             back to plain walking / standing (eases out over `fade` s)
//   every frame: gait.update(dt, …); pose.update(dt)       pose.lift → metres the hop-up raises the body (add to y)
//
// What each clip is for (Larkfield PLAN §4.5 "Animal pose clips"): lie down (legs folded under, body low, gets up through
// the fade), sleep (lying, head round to the flank, slow breathing), eat from the ground / a trough, drink, stand to be
// milked or brushed (weight shifts, tail swishes, a look back), lean into petting (head turned and tipped toward the
// person, tail wagging), shake (after shearing or a swim), startle (a jump, head up), goat hop-up onto a low wall.
// Hen sitting (laying) is a bird pose: makeBird(…).pose({ mode: 'sit' }) (js/draw.js).
import * as THREE from 'three';
import { findBone, QUAD_RIG } from './gait.js';

const LOOPS = new Set(['lie', 'sleep', 'eat', 'eat_trough', 'drink', 'stand', 'lean']);
export const POSE_CLIPS = Object.freeze({
  lie: { label: 'Lie down', loop: true },
  sleep: { label: 'Sleep', loop: true },
  eat: { label: 'Eat from the ground', loop: true },
  eat_trough: { label: 'Eat from a trough', loop: true },
  drink: { label: 'Drink', loop: true },
  stand: { label: 'Stand (milking / brushing)', loop: true },
  lean: { label: 'Lean into petting', loop: true },
  shake: { label: 'Shake', loop: false, len: 1.3 },
  startle: { label: 'Startle', loop: false, len: 1.1 },
  hop_up: { label: 'Hop up (onto a wall)', loop: false, len: 1.2 },
});

const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));

/** The pose of a clip at time t (s) and, for one-shots, its share u (0..1). → { drop (share of hip height, + = lower), parts } */
function clipPose(name, t, u, side = 1) {
  const P = { drop: 0, spine: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], tail: [0, 0, 0], lf: [0, 0, 0], rf: [0, 0, 0], lh: [0, 0, 0], rh: [0, 0, 0] };
  const lieLegs = () => {
    // fore legs folded under (knee forward, cannon bone back along the belly), hind legs tucked in with the hock flat
    P.lf = [0.25, 2.1, 0.6]; P.rf = [0.3, 2.0, 0.6]; P.lh = [-0.95, 1.85, 0.4]; P.rh = [-0.9, 1.8, 0.4];
    P.drop = 0.62;
  };
  switch (name) {
    case 'lie': lieLegs(); P.neck = [0.12 + 0.04 * Math.sin(t * 0.4), 0.15 * Math.sin(t * 0.21), 0]; P.head = [0.1, 0, 0]; P.spine = [0, 0, 0.02 * Math.sin(t * 1.3)]; P.tail = [0.2, 0.2 * Math.sin(t * 0.8), 0]; break;
    case 'sleep': lieLegs(); P.drop = 0.66; P.neck = [0.35, 1.05 * side, 0.25 * side]; P.head = [0.45, 0.35 * side, 0.3 * side]; P.spine = [0.03 * Math.sin(t * 1.6), 0, 0]; P.tail = [0.25, -0.3 * side, 0]; break;
    case 'eat': P.spine = [0.12, 0, 0]; P.neck = [1.2, 0.12 * Math.sin(t * 0.5), 0]; P.head = [0.45 + 0.07 * Math.sin(t * 7), 0, 0.04 * Math.sin(t * 3.5)]; P.lf = [-0.1, 0.1, 0]; P.rf = [-0.12, 0.08, 0]; P.tail = [0, 0.35 * Math.sin(t * 1.4), 0]; break;
    case 'eat_trough': P.spine = [0.06, 0, 0]; P.neck = [0.75, 0.08 * Math.sin(t * 0.6), 0]; P.head = [0.35 + 0.06 * Math.sin(t * 6.5), 0, 0]; P.tail = [0, 0.3 * Math.sin(t * 1.3), 0]; break;
    case 'drink': P.spine = [0.1, 0, 0]; P.neck = [1.1, 0, 0]; P.head = [0.65 + 0.05 * Math.max(0, Math.sin(t * 9)), 0, 0]; P.lf = [-0.18, 0.15, 0]; P.rf = [-0.2, 0.15, 0]; P.drop = 0.04; break;
    case 'stand': P.spine = [0, 0, 0.03 * Math.sin(t * 0.5)]; P.neck = [0.05, -0.35 * side + 0.15 * Math.sin(t * 0.3), 0]; P.head = [0, -0.2 * side, 0]; P.tail = [0.1, 0.7 * Math.sin(t * 1.7) * (0.5 + 0.5 * Math.sin(t * 0.23)), 0]; P.lh = [0.05 * Math.sin(t * 0.5), 0, 0]; break;
    case 'lean': P.spine = [0, 0.06 * side, 0.08 * side]; P.neck = [0.1, 0.8 * side, 0.2 * side]; P.head = [-0.2, 0.25 * side, 0.35 * side + 0.06 * Math.sin(t * 2)]; P.tail = [-0.25, 0.65 * Math.sin(t * 9), 0]; break;
    case 'shake': {
      const k = (1 - sst(0.75, 1, u)) * sst(0, 0.12, u), w = Math.sin(t * 15);
      P.spine = [0, 0, 0.28 * w * k]; P.neck = [0, 0.2 * w * k, 0.35 * w * k]; P.head = [0, 0.15 * w * k, 0.4 * w * k]; P.tail = [0, 0.5 * w * k, 0]; P.drop = 0.04 * k;
      break;
    }
    case 'startle': {
      const up = bump(u, 0, 0.45), k = 1 - sst(0.4, 1, u);
      P.drop = -0.16 * up; P.neck = [-0.55 * k, 0, 0]; P.head = [-0.25 * k, 0.3 * Math.sin(t * 9) * k, 0]; P.tail = [-0.5 * k, 0, 0];
      P.lf = [-0.35 * up, 0.6 * up, 0]; P.rf = [-0.3 * up, 0.55 * up, 0];
      break;
    }
    case 'hop_up': {
      // crouch, spring (fore legs tucked, hind legs push long), land on the wall and stand
      const crouch = bump(u, 0, 0.3), air = bump(u, 0.22, 0.72), land = bump(u, 0.62, 0.95);
      P.drop = 0.18 * crouch - 0.12 * air + 0.1 * land;
      P.lf = [-0.85 * air + 0.1 * crouch, 1.5 * air + 0.3 * crouch, 0]; P.rf = P.lf.slice();
      P.lh = [0.6 * air - 0.35 * crouch, -0.2 * air + 0.5 * crouch, 0]; P.rh = P.lh.slice();
      P.spine = [-0.18 * air + 0.08 * land, 0, 0]; P.neck = [-0.3 * air + 0.15 * land, 0, 0];
      break;
    }
  }
  return P;
}

/** How high the hop-up has lifted the animal (share of the wall height): 0 → 1 over the clip. */
const hopLift = u => sst(0.25, 0.7, u);

export function createPoser(root, rig = QUAD_RIG, { hip = null, side = 1, wall = 0.6 } = {}) {
  const get = n => findBone(root, n);
  const B = {
    hips: get(rig.hips), spine: (rig.spine || []).map(get).filter(Boolean), neck: (rig.neck || []).map(get).filter(Boolean),
    head: get(rig.head), tail: (rig.tail || []).map(get).filter(Boolean), legs: {},
  };
  for (const k of ['lf', 'rf', 'lh', 'rh']) B.legs[k] = (rig.legs?.[k] || []).map(get);
  // hip height in the group's units (for the drop): measured from the hips bone, or given
  root.updateMatrixWorld(true);
  const _v = new THREE.Vector3();
  const H = hip ?? (B.hips ? root.worldToLocal(B.hips.getWorldPosition(_v)).y : 1);
  let loop = null, prev = null, xf = 1, shot = null, shotT = 0, t = 0, wLoop = 0, wShot = 0, fade = 0.5;
  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _ax = new THREE.Vector3(), _e = new THREE.Euler();
  const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

  /** Turn bone b by `ang` [pitch, yaw, roll] radians about the ANIMAL's axes (root space), times w. */
  function turn(b, ang, w) {
    if (!b || !ang) return;
    root.getWorldQuaternion(_rq);
    b.parent.getWorldQuaternion(_pq).invert();
    for (let i = 0; i < 3; i++) {
      const a = ang[i] * w; if (Math.abs(a) < 1e-5) continue;
      _ax.copy(AX[i]).applyQuaternion(_rq).applyQuaternion(_pq).normalize();
      b.quaternion.premultiply(_q.setFromAxisAngle(_ax, a));
    }
    b.updateMatrixWorld(true);
  }
  function apply(P, w) {
    if (w < 1e-4) return;
    // the drop: the hips (and everything hanging off them) lower toward the ground
    if (B.hips && P.drop) {
      root.getWorldQuaternion(_rq); B.hips.parent.getWorldQuaternion(_pq).invert();
      const ps = new THREE.Vector3(); B.hips.parent.getWorldScale(ps); const rs = new THREE.Vector3(); root.getWorldScale(rs);
      _ax.set(0, -1, 0).applyQuaternion(_rq).applyQuaternion(_pq);
      B.hips.position.addScaledVector(_ax, P.drop * H * w * rs.y / Math.max(1e-6, ps.y));
      B.hips.updateMatrixWorld(true);
    }
    const n = B.spine.length;
    for (const b of B.spine) turn(b, P.spine.map(v => v / Math.max(1, n)), w);
    const nn = B.neck.length;
    for (const b of B.neck) turn(b, P.neck.map(v => v / Math.max(1, nn)), w);
    turn(B.head, P.head, w);
    B.tail.forEach((b, i) => turn(b, P.tail.map(v => v * (i ? 0.5 : 1)), w));
    for (const k of ['lf', 'rf', 'lh', 'rh']) { const L = B.legs[k]; if (!L.length) continue; const a = P[k]; for (let i = 0; i < Math.min(3, L.length); i++) if (a[i]) turn(L[i], [a[i], 0, 0], w); }
  }

  const api = {
    get clip() { return shot || loop; },
    get weight() { return Math.max(wLoop, wShot); },
    get busy() { return !!shot; },
    /** metres a hop-up has raised the body (the game adds it to the animal's y while the clip runs; 0 otherwise) */
    lift: 0,
    play(name, { fade: f = 0.5, side: s } = {}) {
      fade = f; if (s) side = s;
      if (!name) { if (loop) { prev = loop; xf = 0; } loop = null; return api; }
      if (!POSE_CLIPS[name]) throw new Error('faunakit: unknown pose ' + name);
      if (LOOPS.has(name)) { if (name !== loop) { prev = loop && wLoop > 0.01 ? loop : null; xf = prev ? 0 : 1; loop = name; } }
      else { shot = name; shotT = 0; }
      return api;
    },
    update(dt) {
      t += dt;
      const k = 1 - Math.exp(-dt * 3 / Math.max(0.05, fade));
      // a new loop cross-fades from the last one; play(null) fades the last one out
      if (loop) { wLoop += (1 - wLoop) * k; xf += (1 - xf) * k; if (xf > 0.998) { xf = 1; prev = null; } }
      else { wLoop += (0 - wLoop) * k; if (wLoop < 0.002) { wLoop = 0; prev = null; } }
      api.lift = 0;
      if (shot) {
        shotT += dt; const len = POSE_CLIPS[shot].len, u = Math.min(1, shotT / len);
        // the one-shot eases in and out (a quarter of its length) and the loop under it gives way smoothly
        wShot = sst(0, 0.25, u) * (1 - sst(0.75, 1, u));
        apply(clipPose(shot, t, u, side), wShot);
        if (shot === 'hop_up') api.lift = hopLift(u) * wall;
        if (u >= 1) { shot = null; wShot = 0; }
        if (shot) { if (loop) apply(clipPose(loop, t, 0, side), wLoop * (1 - 0.7 * wShot)); return; }
      }
      if (wLoop <= 0) return;
      if (loop) { if (prev && xf < 1) apply(clipPose(prev, t, 0, side), wLoop * (1 - xf)); apply(clipPose(loop, t, 0, side), wLoop * xf); }
      else if (prev) apply(clipPose(prev, t, 0, side), wLoop);
    },
    /** For tests: the clip's numbers at time t. */
    sample: (name, time = 0, u = 0.5) => clipPose(name, time, u, side),
  };
  return api;
}

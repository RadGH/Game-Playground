// Authored strikes (owner round G, 2026-12-03): blows built here from a few key poses instead of copied from Chibi 2.6.
// Owner: "Slash and Backhand Slash are too quick — more wind-up, follow-through and whole-body movement"; "2h Overhead
// Cleave: the arm goes completely backwards at the start"; "2h Crushing Blow: mid swing the weapon flips out"; "2h Swing
// and Slam look identical — Swing: from above the LEFT shoulder down at an angle to beside the RIGHT leg, hands together";
// "2h Sweep: the off hand doesn't grab"; "Spinning Sweep and Whirl: point the weapon outward more, second hand on the grip".
//
// A strike is a list of KEYS. Each key says, at a moment (seconds):
//   grip   where the main fist is: metres from the middle between the shoulders, in the CHEST's frame (+X the body's
//          left, +Y up, +Z forward) — it turns with the hips + chest twist, so "beside the right shoulder" stays beside it
//   point  where the weapon's business end points (same frame)
//   hips, chest   twist about the up axis, degrees (+ = turned to the body's left); lean = forward bend, degrees
//   drop   how far the hips sink (m: knees bend); stepL / stepR = [x, z] where a foot steps to (m, the body's frame)
//   spin   the whole body turned on the spot (degrees; spins)
//   ease   how the move INTO this key runs: 'io' (settle), 'in' (speeding up: the blow), 'out' (slowing: follow-through), 'lin'
// Between keys the fist runs on a smooth curve, the weapon's direction turns on the shortest way, and the edge leads the
// cut (taken from where the weapon's tip is going). Every frame: the trunk is twisted and bent, the feet stay planted (or
// step) by leg IK, the main hand is put on its fist place with the weapon pointing as asked (the elbow swung to whichever
// side keeps the wrist straightest and closest to the last frame: no flips), a two-hander's off hand on the grip by IK
// (the weapon is pulled toward the off shoulder when the grip is out of its reach). The first and last moments are eased
// in the body's frame into the idle the hands call for (the weapon idle when there is one), so a strike starts from and
// settles back into the stance with nothing for the mixer to do. The library idle's breathing runs under it all.
export const STRIKES = {
  // ---- one-handed sword: forehand diagonal, high right to low left
  slash: { seconds: 1.3, hands: 'one', keys: [
    { t: 0, grip: [-0.2, -0.48, 0.24], point: [-0.05, 0.25, 1] },
    { t: 0.4, grip: [-0.3, 0.12, 0.0], point: [-0.4, 0.75, -0.55], hips: -18, chest: -26, drop: 0.02, ease: 'io' },
    { t: 0.56, grip: [-0.06, -0.02, 0.44], point: [0.15, 0.5, 0.85], hips: 2, chest: 6, lean: 8, drop: 0.06, stepL: [0.02, 0.13], ease: 'in' },
    { t: 0.7, grip: [0.22, -0.36, 0.32], point: [0.6, -0.5, -0.5], hips: 18, chest: 26, lean: 14, drop: 0.07, stepL: [0.02, 0.13], ease: 'out' },
    { t: 0.98, grip: [0.08, -0.42, 0.32], point: [0.5, -0.45, 0.4], hips: 8, chest: 8, lean: 6, drop: 0.04, stepL: [0.01, 0.07], ease: 'io' },
    { t: 1.3, grip: [-0.18, -0.48, 0.24], point: [-0.05, 0.2, 1], ease: 'io' },
  ] },
  // ---- one-handed sword: backhand, across from the left shoulder out to the right
  slashBack: { seconds: 1.3, hands: 'one', keys: [
    { t: 0, grip: [-0.2, -0.48, 0.24], point: [-0.05, 0.25, 1] },
    { t: 0.4, grip: [0.16, -0.04, 0.2], point: [0.55, 0.4, -0.75], hips: 16, chest: 28, drop: 0.02, ease: 'io' },
    { t: 0.56, grip: [-0.1, -0.06, 0.48], point: [0.15, 0.05, 1], hips: -2, chest: -6, lean: 6, drop: 0.05, stepR: [-0.05, 0.11], ease: 'in' },
    { t: 0.7, grip: [-0.44, -0.06, 0.24], point: [-0.85, 0.15, -0.15], hips: -18, chest: -26, lean: 8, drop: 0.06, stepR: [-0.05, 0.11], ease: 'out' },
    { t: 0.98, grip: [-0.3, -0.34, 0.26], point: [-0.35, -0.15, 0.85], hips: -8, chest: -8, drop: 0.03, stepR: [-0.03, 0.05], ease: 'io' },
    { t: 1.3, grip: [-0.18, -0.48, 0.24], point: [-0.05, 0.2, 1], ease: 'io' },
  ] },
  // ---- two-handers (hands together on the grip)
  // Swing: from above the LEFT shoulder, down at an angle to beside the RIGHT leg
  twohand: { seconds: 1.5, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.46, grip: [0.2, 0.08, 0.1], point: [0.4, 0.75, -0.5], hips: 14, chest: 24, drop: 0.02, ease: 'io' },
    { t: 0.66, grip: [-0.04, -0.2, 0.44], point: [-0.4, -0.05, 0.92], hips: -4, chest: -8, lean: 10, drop: 0.07, stepL: [0.02, 0.2], ease: 'in' },
    { t: 0.8, grip: [-0.3, -0.52, 0.34], point: [-0.55, -0.5, 0.65], hips: -20, chest: -24, lean: 18, drop: 0.09, stepL: [0.02, 0.2], ease: 'out' },
    { t: 1.12, grip: [-0.14, -0.44, 0.34], point: [-0.1, -0.5, 0.85], hips: -6, chest: -6, lean: 6, drop: 0.04, stepL: [0.01, 0.1], ease: 'io' },
    { t: 1.5, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Overhead cleave: lifted up in FRONT first, over the head, then straight down in front
  overhead2h: { seconds: 1.5, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.24, grip: [-0.04, -0.16, 0.4], point: [0.05, 0.9, 0.42], drop: 0.01, ease: 'io' },
    { t: 0.48, grip: [-0.03, 0.3, 0.14], point: [0.02, 0.45, -0.9], lean: -6, drop: 0.0, ease: 'io' },
    { t: 0.68, grip: [-0.03, -0.06, 0.5], point: [0.0, 0.3, 0.95], lean: 10, drop: 0.06, stepL: [0.02, 0.2], ease: 'in' },
    { t: 0.8, grip: [-0.03, -0.46, 0.44], point: [0.0, -0.6, 0.8], lean: 22, drop: 0.11, stepL: [0.02, 0.2], ease: 'out' },
    { t: 1.1, grip: [-0.04, -0.44, 0.34], point: [0.2, -0.55, 0.8], lean: 8, drop: 0.05, stepL: [0.01, 0.1], ease: 'io' },
    { t: 1.5, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Crushing blow: cocked over the RIGHT shoulder, a big blow down into the ground in front, deep in the knees
  smash2h: { seconds: 1.6, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.52, grip: [-0.22, 0.1, 0.02], point: [-0.3, 0.7, -0.65], hips: -18, chest: -24, drop: 0.03, ease: 'io' },
    { t: 0.74, grip: [-0.06, -0.12, 0.48], point: [0.08, 0.45, 0.88], hips: 0, chest: 2, lean: 12, drop: 0.08, stepL: [0.03, 0.24], ease: 'in' },
    { t: 0.88, grip: [0.0, -0.58, 0.48], point: [0.08, -0.72, 0.68], hips: 6, chest: 8, lean: 28, drop: 0.16, stepL: [0.03, 0.24], ease: 'out' },
    { t: 1.08, grip: [0.0, -0.58, 0.46], point: [0.08, -0.72, 0.68], hips: 6, chest: 8, lean: 26, drop: 0.15, stepL: [0.03, 0.24], ease: 'io' },
    { t: 1.6, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Sweep: level, right to left at the hips, both hands on
  sweep: { seconds: 1.4, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.42, grip: [-0.16, -0.38, 0.24], point: [-0.8, -0.05, -0.55], hips: -24, chest: -30, drop: 0.04, ease: 'io' },
    { t: 0.62, grip: [-0.06, -0.38, 0.44], point: [-0.25, -0.08, 1], hips: -2, chest: 0, drop: 0.07, stepL: [0.05, 0.16], ease: 'in' },
    { t: 0.78, grip: [0.08, -0.36, 0.36], point: [0.85, -0.08, 0.2], hips: 24, chest: 30, lean: 6, drop: 0.07, stepL: [0.05, 0.16], ease: 'out' },
    { t: 1.04, grip: [0.0, -0.4, 0.32], point: [0.6, -0.35, 0.65], hips: 10, chest: 10, drop: 0.04, stepL: [0.02, 0.08], ease: 'io' },
    { t: 1.4, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Spinning sweep: wind up to the right, one full turn to the left with the blade held far out, back to the front
  spinSweep: { seconds: 1.7, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.36, grip: [-0.1, -0.3, 0.38], point: [-0.85, -0.05, -0.4], hips: -22, chest: -30, drop: 0.05, ease: 'io' },
    { t: 0.56, grip: [0.0, -0.26, 0.5], point: [0.55, 0.0, 0.84], spin: 60, drop: 0.07, ease: 'in' },
    { t: 0.9, grip: [0.0, -0.26, 0.5], point: [0.55, 0.0, 0.84], spin: 250, drop: 0.07, ease: 'lin' },
    { t: 1.16, grip: [0.04, -0.3, 0.44], point: [0.75, -0.1, 0.5], spin: 360, hips: 10, chest: 14, drop: 0.06, ease: 'out' },
    { t: 1.7, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], spin: 360, ease: 'io' },
  ] },
  // ---- farm tools (Larkfield wardrobe, 2026-12-03): the same key poses, held tools (data/props.json tool_*). `gap` = where
  // the off hand takes the handle (metres from the main fist along the tool). Point = the way the tool's head points.
  // Hoe: lift the blade up in front, chop it into the ground ahead, draw it back a little
  hoeChop: { seconds: 1.4, hands: 'two', gap: 0.45, keys: [
    { t: 0, grip: [-0.12, -0.44, 0.2], point: [0.05, -0.55, 0.84] },
    { t: 0.45, grip: [-0.14, -0.12, 0.2], point: [0.04, 0.8, 0.6], lean: -4, drop: 0.01, ease: 'io' },
    { t: 0.7, grip: [-0.1, -0.5, 0.2], point: [0.1, -0.62, 0.78], lean: 18, drop: 0.08, stepL: [0.02, 0.12], ease: 'in' },
    { t: 0.98, grip: [-0.12, -0.54, 0.12], point: [0.1, -0.7, 0.7], lean: 14, drop: 0.06, stepL: [0.02, 0.12], ease: 'out' },
    { t: 1.4, grip: [-0.12, -0.44, 0.2], point: [0.05, -0.55, 0.84], ease: 'io' },
  ] },
  // Watering can (a loop): the can held out in front, tipped so the rose points down, swept slowly left and right
  water: { seconds: 2.4, hands: 'one', loop: true, keys: [
    { t: 0, grip: [-0.1, -0.36, 0.36], point: [0.05, -0.72, 0.7], lean: 6, drop: 0.02 },
    { t: 0.8, grip: [-0.02, -0.38, 0.38], point: [0.3, -0.75, 0.6], hips: 6, chest: 8, lean: 8, drop: 0.03, ease: 'io' },
    { t: 1.6, grip: [-0.18, -0.36, 0.34], point: [-0.25, -0.75, 0.6], hips: -6, chest: -8, lean: 8, drop: 0.03, ease: 'io' },
    { t: 2.4, grip: [-0.1, -0.36, 0.36], point: [0.05, -0.72, 0.7], lean: 6, drop: 0.02, ease: 'io' },
  ] },
  // Wood axe: cocked over the right shoulder, a slanting chop into a trunk ahead and to the left at waist height
  axeChop: { seconds: 1.5, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.5, grip: [-0.26, 0.08, 0.04], point: [-0.45, 0.75, -0.48], hips: -18, chest: -26, drop: 0.02, ease: 'io' },
    { t: 0.72, grip: [-0.02, -0.22, 0.46], point: [0.45, -0.12, 0.88], hips: 6, chest: 10, lean: 10, drop: 0.06, stepL: [0.02, 0.16], ease: 'in' },
    { t: 0.92, grip: [0.0, -0.24, 0.46], point: [0.45, -0.14, 0.88], hips: 8, chest: 12, lean: 10, drop: 0.06, stepL: [0.02, 0.16], ease: 'out' },
    { t: 1.5, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Splitting maul: lifted up in front and over the head, brought straight down onto a log on the block, deep in the knees
  splitMaul: { seconds: 1.7, hands: 'two', keys: [
    { t: 0, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75] },
    { t: 0.3, grip: [-0.04, -0.16, 0.4], point: [0.05, 0.9, 0.42], drop: 0.01, ease: 'io' },
    { t: 0.6, grip: [-0.03, 0.3, 0.12], point: [0.02, 0.4, -0.92], lean: -6, ease: 'io' },
    { t: 0.8, grip: [-0.03, -0.08, 0.5], point: [0.0, 0.3, 0.95], lean: 12, drop: 0.07, ease: 'in' },
    { t: 0.92, grip: [-0.03, -0.46, 0.46], point: [0.0, -0.45, 0.89], lean: 24, drop: 0.14, ease: 'out' },
    { t: 1.2, grip: [-0.03, -0.46, 0.44], point: [0.0, -0.45, 0.89], lean: 22, drop: 0.13, ease: 'io' },
    { t: 1.7, grip: [-0.04, -0.4, 0.28], point: [0.45, -0.5, 0.75], ease: 'io' },
  ] },
  // Scythe (a loop): the blade low by the ground, a long sweep from right to left with the whole trunk, back round again
  scytheSweep: { seconds: 1.8, hands: 'two', gap: -0.42, loop: true, keys: [
    { t: 0, grip: [-0.22, -0.3, 0.26], point: [-0.75, -0.55, 0.35], hips: -24, chest: -22, lean: 12, drop: 0.06 },
    { t: 0.75, grip: [-0.02, -0.34, 0.36], point: [0.15, -0.62, 0.77], hips: 0, chest: 0, lean: 14, drop: 0.07, ease: 'in' },
    { t: 1.15, grip: [0.1, -0.32, 0.3], point: [0.75, -0.55, 0.35], hips: 20, chest: 20, lean: 12, drop: 0.06, ease: 'out' },
    { t: 1.8, grip: [-0.22, -0.3, 0.26], point: [-0.75, -0.55, 0.35], hips: -24, chest: -22, lean: 12, drop: 0.06, ease: 'io' },
  ] },
  // Fishing rod: up and back over the right shoulder, a flick forward, the rod held out at 45 degrees
  rodCast: { seconds: 1.6, hands: 'one', keys: [
    { t: 0, grip: [-0.12, -0.3, 0.34], point: [0.0, 0.55, 0.84] },
    { t: 0.5, grip: [-0.2, 0.02, 0.14], point: [-0.1, 0.85, -0.5], hips: -10, chest: -14, ease: 'io' },
    { t: 0.72, grip: [-0.1, -0.14, 0.42], point: [0.0, 0.62, 0.78], hips: 4, chest: 6, lean: 8, drop: 0.03, stepL: [0.0, 0.1], ease: 'in' },
    { t: 1.0, grip: [-0.1, -0.24, 0.42], point: [0.0, 0.4, 0.92], lean: 6, drop: 0.03, stepL: [0.0, 0.1], ease: 'out' },
    { t: 1.6, grip: [-0.12, -0.3, 0.34], point: [0.0, 0.55, 0.84], ease: 'io' },
  ] },
  // Waiting for a bite (a loop): the rod held out, the tip bobbing a little
  rodWait: { seconds: 2.4, hands: 'one', loop: true, keys: [
    { t: 0, grip: [-0.12, -0.3, 0.36], point: [0.0, 0.5, 0.87] },
    { t: 1.2, grip: [-0.12, -0.31, 0.37], point: [0.03, 0.44, 0.9], ease: 'io' },
    { t: 2.4, grip: [-0.12, -0.3, 0.36], point: [0.0, 0.5, 0.87], ease: 'io' },
  ] },
  // Reeling in (a loop): the rod tip up, the off hand on the reel under the grip, pulling back in little jerks
  rodReel: { seconds: 0.9, hands: 'two', gap: -0.12, loop: true, keys: [
    { t: 0, grip: [-0.08, -0.26, 0.34], point: [0.0, 0.7, 0.71], lean: -4 },
    { t: 0.3, grip: [-0.08, -0.22, 0.3], point: [0.0, 0.85, 0.52], lean: -8, ease: 'out' },
    { t: 0.9, grip: [-0.08, -0.26, 0.34], point: [0.0, 0.7, 0.71], lean: -4, ease: 'io' },
  ] },
  // Whirl (a loop): turning on the spot, the blade held far out in front-left, both hands on
  whirl: { seconds: 0.9, hands: 'two', loop: true, keys: [
    { t: 0, grip: [0.0, -0.24, 0.5], point: [0.6, 0.02, 0.8], spin: 0, drop: 0.06, lean: -4 },
    { t: 0.9, grip: [0.0, -0.24, 0.5], point: [0.6, 0.02, 0.8], spin: 360, drop: 0.06, lean: -4, ease: 'lin' },
  ] },
};

/** Build a strike clip. ctx: the pieces of js/anims-extra.js it needs. Returns a THREE.AnimationClip (null: nothing held). */
export function buildStrike(name, ctx) {
  const { S, THREE, V, Q, DEG, ik2, hinge, aimOnce, weaponInfo, holderWorld, offHandOnHandle, depth, weaponPts, forearmPts,
    clearArm, handPose, fillLoc, relocal, toClip, idleSampler, prevHand, prevTw = {}, swingTwist, easeToIdle, settleTarget } = ctx;
  const P = STRIKES[name];
  const w = weaponInfo('r');
  if (!w) return null;
  const two = P.hands === 'two';
  const idle = idleSampler();
  const fps = 60, N = Math.round(P.seconds * fps), poses = [];
  for (const k of Object.keys(prevHand)) delete prevHand[k];
  for (const k of Object.keys(prevTw)) delete prevTw[k];
  const R = S.rest;
  const armK = (S.len('upperarm_r', 'lowerarm_r') + S.len('lowerarm_r', 'hand_r')) / 0.495;
  const legK = (S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r')) / 0.888;
  const armLen = S.len('upperarm_l', 'lowerarm_l') + S.len('lowerarm_l', 'hand_l');
  const tipLen = w.tip * w.scale;
  const armLenR = S.len('upperarm_r', 'lowerarm_r') + S.len('lowerarm_r', 'hand_r'), gripLen = w.pos.length();
  const v3 = a => (a ? V(a[0], a[1], a[2]) : null);
  const Ry = d => Q().setFromAxisAngle(V(0, 1, 0), d * DEG);
  // ---- the keys at any moment
  const keys = P.keys.map(k => ({ ...k }));
  const prevOf = (i, f) => { for (let j = i; j >= 0; j--) if (keys[j][f] != null) return keys[j][f]; return null; };
  for (const [i, k] of keys.entries()) {                    // missing numbers carry over from the key before (0 / none at the start)
    for (const f of ['hips', 'chest', 'lean', 'drop', 'spin']) k[f] ??= f === 'spin' ? (prevOf(i, 'spin') ?? 0) : 0;
    for (const f of ['stepL', 'stepR']) k[f] ??= [0, 0];
    k.gripV = v3(k.grip).multiplyScalar(armK); k.pointV = v3(k.point).normalize();
  }
  const ease = (u, e) => e === 'in' ? u * u * (1.6 - 0.6 * u) : e === 'out' ? 1 - (1 - u) * (1 - u) * (1.6 - 0.6 * (1 - u)) : e === 'lin' ? u : u * u * (3 - 2 * u);
  const cr = (p0, p1, p2, p3, u) => { const u2 = u * u, u3 = u2 * u; return p1.clone().multiplyScalar(2).add(p2.clone().sub(p0).multiplyScalar(u)).add(p0.clone().multiplyScalar(2).sub(p1.clone().multiplyScalar(5)).add(p2.clone().multiplyScalar(4)).sub(p3).multiplyScalar(u2)).add(p0.clone().negate().add(p1.clone().multiplyScalar(3)).sub(p2.clone().multiplyScalar(3)).add(p3).multiplyScalar(u3)).multiplyScalar(0.5); };
  const slerpV = (a, b, u) => { const q = Q().setFromUnitVectors(a, b); return a.clone().applyQuaternion(Q().slerp(q, u)); };
  function at(tt) {
    let i = 0; while (i < keys.length - 2 && tt > keys[i + 1].t) i++;
    const A = keys[i], B = keys[i + 1], u0 = THREE.MathUtils.clamp((tt - A.t) / (B.t - A.t), 0, 1), u = ease(u0, B.ease);
    const lerp = f => A[f] + (B[f] - A[f]) * u, lerp2 = f => [A[f][0] + (B[f][0] - A[f][0]) * u, A[f][1] + (B[f][1] - A[f][1]) * u];
    const g0 = keys[Math.max(0, i - 1)].gripV, g3 = keys[Math.min(keys.length - 1, i + 2)].gripV;
    return { grip: cr(g0, A.gripV, B.gripV, g3, u), point: slerpV(A.pointV, B.pointV, u).normalize(), hips: lerp('hips'), chest: lerp('chest'), lean: lerp('lean'), drop: lerp('drop') * legK, spin: lerp('spin'), stepL: lerp2('stepL').map(x => x * legK), stepR: lerp2('stepR').map(x => x * legK), stepSpeed: (B.stepL[1] - A.stepL[1] + B.stepR[1] - A.stepR[1]) / (B.t - A.t) };
  }
  // where the weapon's tip is (the chest frame, untwisted): its path gives the edge that leads the cut
  const tipAt = tt => { const k = at(tt), y = Ry(k.hips + k.chest); return k.grip.clone().add(k.point.clone().multiplyScalar(tipLen)).applyQuaternion(y); };
  // the main arm: the fist on its place, the weapon pointing as asked; the elbow swung round the shoulder-hand line to
  // whichever side leaves the wrist straightest, the forearm out of the body, and nearest the last frame's choice
  const cloneW = W => { const o = {}; for (const n in W) o[n] = { q: W[n].q.clone(), p: W[n].p.clone() }; return o; };
  const copyW = (dst, src) => { for (const n in src) { dst[n].q.copy(src[n].q); dst[n].p.copy(src[n].p); } };
  const wristBend = (W, s) => { const rel = S.bind['hand_' + s].q.clone().invert().multiply(W['lowerarm_' + s].q.clone().invert().multiply(W['hand_' + s].q)); const sw = swingTwist(rel, V(0, 1, 0)).swing; return 2 * Math.acos(Math.min(1, Math.abs(sw.w))); };
  let lastSwing = null, lastHand = null, lastElbow = null;
  // the elbow's swing round the shoulder-fist line: the whole range on the first frame, then a few steps either side of
  // the last frame's (the elbow moves smoothly, never jumping round to the far side)
  const SWINGS = [0, -20, 20, -40, 40, -60, 60, -85, 85, -110, 110], STEPS = [0, -6, 6, -12, 12, -20, 20];
  // A fist holds its weapon square across the forearm; the wrist bends at most ALONG toward the forearm's line. A way asked
  // nearer the forearm's line than that is tipped back to it (smoothly: no wrist folded back, and no flip — limiting the
  // bend afterwards spun the hand round when the asked way was nearly straight back along the forearm)
  // The fist's own way (no bend) is NEUTRAL degrees from the forearm's line (a sword ~108°: square across, leaning a touch
  // back); the weapon is kept within BEND of it (a glove's cuff shows a bigger bend: qa-poke)
  const NEUTRAL = Math.acos(THREE.MathUtils.clamp(V(0, 0, 1).applyQuaternion(w.q).y, -1, 1)), BEND = 50 * DEG;
  const lo = Math.max(5 * DEG, NEUTRAL - BEND), hi = Math.min(175 * DEG, NEUTRAL + BEND);
  let lastPerp = null;
  const reachable = (W, dir) => {
    const F = W.hand_r.p.clone().sub(W.lowerarm_r.p).normalize(), d = THREE.MathUtils.clamp(dir.dot(F), -1, 1), ang = Math.acos(d);
    if (ang >= lo && ang <= hi) return dir;
    let perp = dir.clone().addScaledVector(F, -d);
    if (perp.lengthSq() < 1e-4) perp = lastPerp ? lastPerp.clone().addScaledVector(F, -lastPerp.dot(F)) : V(0, 1, 0).addScaledVector(F, -F.y);
    perp.normalize();
    const a = ang < lo ? lo : hi;
    return F.clone().multiplyScalar(Math.cos(a)).addScaledVector(perp, Math.sin(a)).normalize();
  };
  const wa = { ...w, rollCost: w.fixedEdge ? 0.5 : 0.12, twistCost: 0.35, keep: 0.6, fullRoll: true };   // the edge leads the cut only as far as an easy wrist allows
  const place = (W, target, dir, edge) => {
    const start = cloneW(W), ph0 = prevHand.r?.clone(), pt0 = prevTw.r;
    const base = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.6, -0.5, -0.4));
    const axis = target.clone().sub(W.upperarm_r.p).normalize();
    let best = null;
    for (const a of lastSwing == null ? SWINGS : STEPS.map(d => THREE.MathUtils.clamp(lastSwing + d, -140, 140))) {
      copyW(W, start); if (ph0) prevHand.r = ph0.clone(); else delete prevHand.r; if (pt0 != null) prevTw.r = pt0; else delete prevTw.r;
      const pole = base.clone().applyAxisAngle(axis, a * DEG);
      let miss = 0;
      for (let it = 0; it < 3; it++) {
        const H = holderWorld(W, 'r', w), delta = target.clone().sub(H.p);
        if (it > 0 && delta.length() < 0.002) break;
        const hq = W.hand_r.q.clone();
        miss = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', W.hand_r.p.clone().add(delta), pole, hinge.upperarm_r);
        S.setBone(W, 'hand_r', hq);
        aimOnce(W, 'r', wa, reachable(W, dir), edge, Math.PI);
      }
      const Fd = W.hand_r.p.clone().sub(W.lowerarm_r.p).normalize(), angF = Math.acos(THREE.MathUtils.clamp(dir.dot(Fd), -1, 1)) / DEG;
      const bend = wristBend(W, 'r'), body = depth(W, forearmPts('r')(W), 0.03), wIn = depth(W, weaponPts('r', w)(W), 0);
      const elbowUp = Math.max(0, W.lowerarm_r.p.y - W.upperarm_r.p.y - 0.05);   // an elbow cocked above the shoulder reads as "arm backwards"
      const Hn = holderWorld(W, 'r', w), dirErr = w.long.clone().applyQuaternion(Hn.q).angleTo(dir);
      const handJump = lastHand ? W.hand_r.q.angleTo(lastHand) : 0, elbowJump = lastElbow ? W.lowerarm_r.p.distanceTo(lastElbow) : 0;
      const score = Math.max(0, bend - 40 * DEG) * 3 + bend * 0.5 + dirErr * 2 + Math.abs(a - (lastSwing ?? 0)) * DEG * (lastSwing == null ? 0.1 : 0.4) + miss * 20 + body * 30 + wIn * 10 + elbowUp * 2 + Math.max(0, handJump - 12 * DEG) * 4 + Math.max(0, elbowJump - 0.04) * 20;
      if (!best || score < best.score) best = { score, a, angF, W: cloneW(W), miss, bend, dirErr, ph: prevHand.r?.clone(), pt: prevTw.r };
    }
    copyW(W, best.W); if (best.ph) prevHand.r = best.ph; if (best.pt != null) prevTw.r = best.pt; lastSwing = best.a;
    lastHand = W.hand_r.q.clone(); lastElbow = W.lowerarm_r.p.clone();
    { const F = W.hand_r.p.clone().sub(W.lowerarm_r.p).normalize(); lastPerp = dir.clone().addScaledVector(F, -dir.dot(F)); if (lastPerp.lengthSq() > 1e-4) lastPerp.normalize(); else lastPerp = null; }
    return best;
  };
  // the forearm's roll about its own line is shared with the hand so neither is far from the idle's (the hand's place and
  // turn unchanged): the mixer blends each bone against its parent, so a forearm rolled ~180° from the idle's flipped the
  // hand in one frame on the way in and out (as in js/anims-stance.js)
  // (each frame's roll is also kept near the last frame's in the body's frame: the IK sets the forearm by the shortest
  // turn from the idle's, which flips its roll when the fist passes behind the elbow — a 166° one-frame forearm flip)
  const lastLow = {};
  const untwist = (W, s, ref) => {
    const lb = 'lowerarm_' + s, hb = 'hand_' + s, up = W['upperarm_' + s].q, low0 = W[lb].q.clone(), hand0 = W[hb].q.clone();
    let best = null;
    for (let a = -180; a < 180; a += 5) {
      const low = low0.clone().multiply(Q().setFromAxisAngle(V(0, 1, 0), a * DEG));
      const Ll = up.clone().invert().multiply(low), Lh = low.clone().invert().multiply(hand0);
      const step = lastLow[s] ? low.angleTo(lastLow[s]) : 0;
      const sc = Math.max(Ll.angleTo(ref[lb].q), Lh.angleTo(ref[hb].q)) * 0.6 + Math.max(0, step - 6 * DEG) * 3 + step * 0.3;
      if (!best || sc < best.sc) best = { sc, a, low };
    }
    lastLow[s] = best.low.clone(); S.setBone(W, lb, best.low); S.setBone(W, hb, hand0);
    return best.a;
  };
  let edgePrev = null, along = -0.1;
  // P.gap (farm tools 2026-12-03): where the off hand takes the handle, metres from the main fist along it (a hoe 0.45 up the
  // shaft, a scythe -0.42 down the snath); the two-handers default to just below the main fist (-0.1)
  if (two) { const lo = w.butt * w.scale + 0.05, hi = w.tip * w.scale - 0.2; along = THREE.MathUtils.clamp(P.gap ?? -0.1, Math.min(lo, -0.09), Math.max(hi, 0.09)); }
  const idleDur = idle.duration, frames = [];
  for (let f = 0; f <= N; f++) {
    const tt = f / N * P.seconds, k = at(tt), m = { t: tt };
    const { loc0, W } = idle.at(tt % idleDur);
    const pel0 = W.pelvis.p.clone();
    // 1. the whole body turned on the spot (spins): the legs ride along (the feet pivot)
    const spinQ = Ry(k.spin);
    if (Math.abs(k.spin) > 1e-3) S.setBone(W, 'pelvis', spinQ.clone().multiply(W.pelvis.q));
    const feet = {};
    for (const s of ['l', 'r']) {
      const st = s === 'l' ? k.stepL : k.stepR;
      const p = W['foot_' + s].p.clone().add(V(st[0], 0, st[1]).applyQuaternion(spinQ));
      const moving = Math.abs(k.stepSpeed) > 0.05 && (s === 'l' ? k.stepL : k.stepR).some(x => Math.abs(x) > 1e-3);
      if (moving) p.y += Math.min(0.06, Math.abs(k.stepSpeed) * 0.05) * Math.sin(Math.PI * THREE.MathUtils.clamp(Math.hypot(...st) / 0.2 / legK, 0, 1));
      feet[s] = { p, q: W['foot_' + s].q.clone() };
    }
    // 2. the trunk: hips turn, sink and move toward the stepping foot; the spine shares the chest's twist and the lean;
    //    the neck and head turn back so the eyes stay on the target
    const up = V(0, 1, 0), leftAx = yaw => V(1, 0, 0).applyQuaternion(Ry(k.spin + yaw));
    const shift = V((k.stepL[0] + k.stepR[0]) * 0.35, -k.drop, (k.stepL[1] + k.stepR[1]) * 0.35).applyQuaternion(spinQ);
    S.setBone(W, 'pelvis', Q().setFromAxisAngle(leftAx(k.hips), k.lean * 0.2 * DEG).multiply(Ry(k.hips)).multiply(W.pelvis.q), W.pelvis.p.clone().add(shift));
    for (const [n, kk] of [['spine_01', 0.3], ['spine_02', 0.35], ['spine_03', 0.35]]) {
      const yaw = k.chest * kk;
      S.setBone(W, n, Q().setFromAxisAngle(leftAx(k.hips + k.chest), k.lean * 0.8 * kk * DEG).multiply(Ry(yaw)).multiply(W[n].q));
    }
    const back = -(k.hips + k.chest);
    S.setBone(W, 'neck_01', Q().setFromAxisAngle(leftAx(0), -k.lean * 0.35 * DEG).multiply(Ry(back * 0.35)).multiply(W.neck_01.q));
    S.setBone(W, 'Head', Q().setFromAxisAngle(leftAx(0), -k.lean * 0.3 * DEG).multiply(Ry(back * 0.3)).multiply(W.Head.q));
    // 3. legs by IK onto the feet (knees forward and a little out)
    m.legErr = 0;
    for (const s of ['l', 'r']) {
      const pole = V(s === 'l' ? 0.05 : -0.05, 0, 1).applyQuaternion(Ry(k.spin + k.hips * 0.5));
      m.legErr += ik2(W, S, 'thigh_' + s, 'calf_' + s, 'foot_' + s, feet[s].p, pole, hinge['thigh_' + s]);
      S.setBone(W, 'foot_' + s, feet[s].q);
    }
    // 4. the main hand: fist place and weapon direction in the chest's frame (turned with the whole twist)
    const trunkQ = Ry(k.spin + k.hips + k.chest);
    const C = W.upperarm_l.p.clone().add(W.upperarm_r.p).multiplyScalar(0.5);
    let target = C.clone().add(k.grip.clone().applyQuaternion(trunkQ));
    const dir = k.point.clone().applyQuaternion(trunkQ);
    // the tip never goes into the ground (a long two-hander low in front): the point is lifted
    const tipY = target.y + dir.y * tipLen;
    if (tipY < 0.06) { const want = (0.06 - target.y) / tipLen, hz = Math.hypot(dir.x, dir.z) || 1, dy = Math.max(-1, want), kz = Math.sqrt(Math.max(0, 1 - dy * dy)) / hz; dir.set(dir.x * kz, dy, dir.z * kz); m.ground = 1; }
    // the edge leads the cut: the tip's way of travel, square to the weapon (kept from the last frame while it is slow)
    const h = 1 / 120, vel = tipAt(Math.min(P.seconds, tt + h)).sub(tipAt(Math.max(0, tt - h))).applyQuaternion(Ry(k.spin));
    vel.addScaledVector(dir, -vel.dot(dir));
    let edge = edgePrev ? edgePrev.clone().addScaledVector(dir, -edgePrev.dot(dir)) : V(0, 1, 0).addScaledVector(dir, -dir.y);
    if (vel.length() / (2 * h) > 0.6) { const e2 = vel.normalize(); edge = edgePrev ? edge.normalize().lerp(e2, 0.35) : e2; }
    if (edge.lengthSq() < 1e-6) edge = V(1, 0, 0).cross(dir);
    edge.normalize(); edgePrev = edge.clone();
    // a fist place out of the arm's reach is brought in toward the shoulder (the elbow keeps a little bend)
    { const sh = W.upperarm_r.p, d = target.distanceTo(sh), reach = 0.94 * armLenR + gripLen;
      if (d > reach) { target = sh.clone().add(target.clone().sub(sh).multiplyScalar(reach / d)); m.pulled = d - reach; } }
    const W0 = cloneW(W), base = W.lowerarm_r.p.clone().sub(W.upperarm_r.p).normalize().add(V(-0.6, -0.5, -0.4));
    const pl = place(W, target, dir, edge);
    frames.push({ W0, base, target, dir, edge, pl, loc0, m, F: W.hand_r.p.clone().sub(W.lowerarm_r.p).normalize(), low: W.lowerarm_r.q.clone(), dirR: reachable(W, dir) });
  }
  // ---- the hand's turn about the weapon, chosen over the WHOLE strike at once: each frame offers 24 turns (every 15°)
  // costed by how far the wrist bends (its turn about the forearm is cheap — the forearm shares it) and how far the edge
  // is from leading; the path through the frames with the least bending and the smallest frame-to-frame turns wins.
  // Picking frame by frame either stuck in a folded-back wrist or flipped the hand over in one frame.
  const ROLLS = Array.from({ length: 24 }, (_, i) => (i - 12) * 15 * DEG);
  const rollC = w.fixedEdge ? 0.5 : 0.12;
  const cand = frames.map(fr => {
    const A = fr.dirR, Cn = fr.edge.clone().addScaledVector(A, -fr.edge.dot(A)); if (Cn.lengthSq() < 1e-8) Cn.copy(V(1, 0, 0).cross(A)); Cn.normalize();
    const a = w.long, c = w.edge, b = a.clone().cross(c), Ms = new THREE.Matrix4().makeBasis(c, b, a).invert(), winv = w.q.clone().invert();
    return ROLLS.map(r => {
      const Cv = Cn.clone().applyAxisAngle(A, r), B = A.clone().cross(Cv);
      const hand = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Cv, B, A).multiply(Ms)).multiply(winv);
      const st = swingTwist(S.bind.hand_r.q.clone().invert().multiply(fr.low.clone().invert().multiply(hand)), V(0, 1, 0));
      const sw = 2 * Math.acos(Math.min(1, Math.abs(st.swing.w))), tw = 2 * Math.acos(Math.min(1, Math.abs(st.twist.w)));
      return { hand, cost: sw + Math.max(0, sw - 45 * DEG) * 5 + 0.35 * tw + rollC * Math.abs(r) };   // (past ~45° a glove's cuff shows the bend: qa-poke)
    });
  });
  const step = (qa, qb) => { const d = qa.angleTo(qb); return d * 0.6 + Math.max(0, d - 10 * DEG) * 3; };
  let acc = cand[0].map(c => c.cost); const back = [];
  for (let i = 1; i < cand.length; i++) {
    const nx = [], bk = [];
    for (const c of cand[i]) { let bi = 0, bv = Infinity; cand[i - 1].forEach((p, j) => { const v = acc[j] + step(p.hand, c.hand); if (v < bv) { bv = v; bi = j; } }); nx.push(bv + c.cost); bk.push(bi); }
    acc = nx; back.push(bk);
  }
  const pick = new Array(cand.length); pick[cand.length - 1] = acc.indexOf(Math.min(...acc));
  for (let i = cand.length - 2; i >= 0; i--) pick[i] = back[i][pick[i + 1]];
  for (const [fi, fr] of frames.entries()) {
    const { W0, base, dir, loc0, m } = fr; let target = fr.target;
    const W = W0, H = cand[fi][pick[fi]].hand;
    // the arm again, the fist on its place with the chosen turn (the elbow as the first pass swung it)
    const armTo = tgt => {
      const pole = base.clone().applyAxisAngle(tgt.clone().sub(W.upperarm_r.p).normalize(), fr.pl.a * DEG);
      const miss = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', tgt.clone().sub(w.pos.clone().applyQuaternion(H)), pole, hinge.upperarm_r);
      S.setBone(W, 'hand_r', H); return miss;
    };
    const pl = { ...fr.pl, miss: armTo(target), bend: wristBend(W, 'r') };
    // 5. a two-hander's off hand on the grip; out of reach, the weapon comes toward the off shoulder first
    if (two) {
      const H = holderWorld(W, 'r', w), Pg = H.p.clone().addScaledVector(w.long.clone().applyQuaternion(H.q), along);
      const ex = Pg.distanceTo(W.upperarm_l.p) - 0.92 * armLen;
      if (ex > 0.005) { target = target.clone().add(W.upperarm_l.p.clone().sub(Pg).normalize().multiplyScalar(ex)); pl.miss = armTo(target); pl.bend = wristBend(W, 'r'); m.slide = ex; }
      m.missL = offHandOnHandle(W, w, along);
    } else {
      // the free / shield arm: out of the hips and thighs
      m.clearL = clearArm(W, 'l', forearmPts('l'), 0.03, 18);
    }
    m.swing = pl.a; m.dirErr = pl.dirErr; m.angF = pl.angF; m.missR = pl.miss; m.wristR = pl.bend; m.weaponIn = depth(W, weaponPts('r', w)(W), 0);
    m.twistR = untwist(W, 'r', loc0); if (two) m.twistL = untwist(W, 'l', loc0);
    const loc = relocal(W);
    const pa = S.parent.pelvis, Pq = pa ? W[pa].q : S.topQ, Pp = pa ? W[pa].p : S.topP;
    loc.pelvis.p = W.pelvis.p.clone().sub(Pp).applyQuaternion(Pq.clone().invert());
    if (!pa) loc.pelvis.p = W.pelvis.p.clone().sub(S.topP).applyQuaternion(S.topQ.clone().invert());
    handPose(loc, 'r', 0.85); handPose(loc, 'l', two ? 0.85 : 0.3);
    for (const n of ['ball_l', 'ball_r']) if (loc0[n]) loc[n] = { q: loc0[n].q.clone(), p: loc0[n].p.clone() };
    poses.push({ loc: fillLoc(loc), m });
  }
  if (P.loop) {
    const n = poses.length, from = Math.floor(n * 0.85);
    for (let i = from; i < n; i++) {
      const kk = THREE.MathUtils.smoothstep(i, from, n - 1);
      for (const b of S.order) { if (b === 'pelvis') continue; const L = poses[i].loc[b], F = poses[0].loc[b]; L.q = L.q.clone().slerp(F.q, kk); }
    }
  } else {
    // start from and settle back into the idle the hands call for (the weapon idle), blended in the body's frame
    easeToIdle(poses, P.seconds, 0.4, 0.28, settleTarget(), true);
  }
  const clip = toClip(name, poses, P.seconds);
  clip.userData.once = !P.loop;
  return clip;
}

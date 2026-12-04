// The new run (animation round, owner 2026-12-03: both test runs looked stiff — "only the hands and legs move"). Authored
// on Tabard, whole body: a clear forward lean; hips that rise, fall, twist toward the forward leg and drop on the swing
// side; the chest twisting against the hips so the shoulders swing against them; clavicles carried forward and back with
// the arms; a small head bob with the eyes kept level and forward; arms carried bent at ~90°, crossing a little in front.
//
// No foot sliding, by construction: the feet are planned in the ground's frame and the clip is made in place. While a
// foot is down its ball moves backwards at exactly RUN.speed (scaled to the body's leg), and the swing foot leaves and
// meets the ground at that same speed, so a game that moves the body at RUN.speed (or plays the clip at
// actualSpeed / RUN.speed) sees no skating. The legs reach their planned feet by two-bone IK; the measured miss is kept
// in clip.userData.metrics (tests/anim-round.mjs checks it).
export const RUN = {
  // owner round G15 (2026-12-03, from Oathwild's camera): "a little too fast — longer strides, slower". Planned for a
  // faster ground speed with longer strides, so a game running at 6.2 m/s plays it at 1.3× (~190 steps a minute) instead
  // of 2× (was cycle 0.7 s at 3.1 m/s: ~340 steps a minute in Oathwild)
  cycle: 0.82,          // s for two steps (~146 steps a minute at 1×)
  speed: 4.8,           // m/s on the man's leg (scaled per body): a 3.9 m stride
  duty: 0.22,           // share of the cycle a foot is on the ground (a longer flight between steps)
  ahead: 0.33,          // m the ball lands ahead of the hips
  lift: 0.34,           // m the ball rises at most behind the body (heel kicks up toward the seat)
  leanHips: 9,          // deg the pelvis tips forward
  leanChest: 19,        // deg the chest leans forward (world)
  hipsUpDown: 0.036,    // m the hips rise and fall (each way)
  hipsDrop: 0.085,      // m the hips sit below standing on average (knees soft: the legs reach every planned foot)
  hipsTwist: 10,        // deg the pelvis turns toward the forward leg
  chestTwist: 9,        // deg the chest turns the other way (world): ~19° between them
  hipsList: 4,          // deg the swing side's hip drops
  clavicle: 7,          // deg the shoulders are carried forward / back with the arms
};

export function buildRun({ S, R, cal, hinge, ik2, solveLocals, relocal, handPose, fillLoc, clearArm, forearmPts, toClip, V, Q, ss, DEG }) {
  const THREE_Euler = (x, y, z) => Q().setFromAxisAngle(V(0, 1, 0), y).multiply(Q().setFromAxisAngle(V(1, 0, 0), x)).multiply(Q().setFromAxisAngle(V(0, 0, 1), z));
  const legL = S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r');
  const sc = legL / 0.885;
  const T = RUN.cycle, v = RUN.speed * sc, STANCE = RUN.duty;
  const N = Math.round(T * 60), poses = [];
  const contact = v * T * STANCE;
  const zTD = RUN.ahead * sc;
  const foot = s => {
    const out = V(s === 'l' ? 0.015 : -0.015, 0, 0);
    const ank = R['foot_' + s].p.clone().add(out), ball = R['ball_' + s].p.clone().add(out); ball.y = 0;
    const heel = V(ank.x, 0, ank.z - 0.045 * sc);
    return { ank, ball, heel, len: ball.z - heel.z };
  };
  const F = { l: foot('l'), r: foot('r') };
  const lift = RUN.lift * sc;
  const footAt = (s, ph) => {
    const f = F[s];
    let pitch = 0, pivot, pivotIsBall, ballP, swingRef = null;
    const TDp = 6 * DEG, TOp = -34 * DEG, FOLD = -58 * DEG;
    if (ph < STANCE) {
      const q = ph / STANCE, bz = zTD - contact * q;          // planted: the ball's ground spot moves back at the run speed
      if (q < 0.12) { pitch = TDp * (1 - ss(q, 0, 0.12)); pivotIsBall = false; }
      else if (q > 0.6) { pitch = TOp * ss(q, 0.6, 1) ** 1.3; pivotIsBall = true; }
      else { pitch = 0; pivotIsBall = true; }
      ballP = V(f.ball.x, 0, bz);
      pivot = pivotIsBall ? ballP.clone() : V(f.heel.x, 0, bz - f.len);
    } else {
      // the path is for a point of the foot that slides from the ball (leaving the ground on the toes) to the heel
      // (landing on it): both ends then move exactly at ground speed (an earlier version landed on the ball's path and
      // the heel skidded ~1.3 cm in the last 1/100 s before touchdown)
      const q = (ph - STANCE) / (1 - STANCE), z0 = zTD - contact, z1 = zTD - f.len;
      // Hermite path: leaves the ground still moving back at ground speed and lands moving back at ground speed
      const m = -v * T * (1 - STANCE), q2 = q * q, q3 = q2 * q;
      const bz = (2 * q3 - 3 * q2 + 1) * z0 + (q3 - 2 * q2 + q) * m + (-2 * q3 + 3 * q2) * z1 + (q3 - q2) * m;
      // the heel comes up behind early (the foot folds toward the seat), then the foot comes through and down
      const hgt = lift * Math.sin(Math.PI * q) ** 0.75 * (1 - 0.55 * q);
      pitch = q < 0.3 ? TOp + (FOLD - TOp) * ss(q, 0, 0.3) : FOLD + (TDp - FOLD) * ss(q, 0.3, 0.92);
      const w = ss(q, 0.45, 0.95);
      swingRef = f.ball.clone().lerp(f.heel, w); swingRef.y = 0;
      pivot = V(swingRef.x, hgt, bz); pivotIsBall = true;
    }
    const rot = Q().setFromAxisAngle(V(1, 0, 0), -pitch);
    const ref = swingRef || (pivotIsBall ? f.ball : f.heel);
    const ank = f.ank.clone().sub(ref).applyQuaternion(rot).add(pivot);
    const ball = f.ball.clone().sub(ref).applyQuaternion(rot).add(pivot);
    if (ph >= STANCE) {
      const heel = f.heel.clone().sub(ref).applyQuaternion(rot).add(pivot);
      if (heel.y < 0) { ank.y -= heel.y; ball.y -= heel.y; }
    }
    return { ank, rot, ball, planted: ph < STANCE, pitch };
  };
  for (let i = 0; i <= N; i++) {
    const ph = i / N, cy = ph * Math.PI * 2;
    const phi = cy - Math.PI * STANCE;                          // 0 = the right foot's mid-stance, PI = the left's
    // hips: lowest at each mid-stance (the leg takes the weight), highest in the flight between steps
    const y = -RUN.hipsDrop * sc - RUN.hipsUpDown * sc * Math.cos(2 * phi);
    const swayX = -0.012 * sc * Math.cos(phi);                  // over the standing foot (right = -x)
    const twist = Math.cos(cy - 0.3);                           // +1 = right hip forward (just after the right foot lands)
    const yawH = RUN.hipsTwist * DEG * twist, yawC = -RUN.chestTwist * DEG * twist;
    const list = RUN.hipsList * DEG * Math.cos(phi);            // the swing side (left, while the right stands) drops
    const absorb = 3 * DEG * Math.max(0, Math.cos(2 * phi));    // the trunk folds a little more as each step lands
    const pelvisQ = THREE_Euler(RUN.leanHips * DEG, yawH, list);
    const chestQ = THREE_Euler(RUN.leanChest * DEG + absorb, yawC, -list * 0.5);
    const headQ = THREE_Euler(2 * DEG + 1.2 * DEG * Math.sin(2 * phi + 0.6), 0, 0);   // eyes level and forward, a small nod
    const tw = {};
    tw.pelvis = pelvisQ.clone().multiply(R.pelvis.q);
    tw.spine_01 = pelvisQ.clone().slerp(chestQ, 0.35).multiply(R.spine_01.q);
    tw.spine_02 = pelvisQ.clone().slerp(chestQ, 0.7).multiply(R.spine_02.q);
    tw.spine_03 = chestQ.clone().multiply(R.spine_03.q);
    tw.neck_01 = chestQ.clone().slerp(headQ, 0.55).multiply(R.neck_01.q);
    tw.Head = headQ.clone().multiply(R.Head.q);
    // arms: against the legs (right arm back as the right foot lands), elbows ~80–100°, across a little in front
    for (const [s, sg] of [['r', -1], ['l', 1]]) {
      const swing = (s === 'r' ? -1 : 1) * Math.cos(cy - 0.3);  // +1 = forward
      const fwd = 0.78 * swing + 0.06;
      const el = 1.4 + 0.3 * Math.max(0, swing) - 0.25 * Math.max(0, -swing);   // straighter going back (hand by the hip), bent coming forward
      // (G15: "the arms are way too close to the body" from behind — carried further out from the trunk, elbows out)
      const abd = 0.3 + 0.05 * Math.max(0, -swing);   // (out from the trunk: the sign was inward before G15, the body clearance pushed it back to the side)
      const across = 0.06 * Math.max(0, swing);
      const Du = Q().setFromAxisAngle(V(0, 1, 0), -sg * across).multiply(Q().setFromAxisAngle(V(0, 0, 1), sg * abd)).multiply(Q().setFromAxisAngle(V(1, 0, 0), -fwd));
      const De = Du.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -el));
      const Dh = De.clone().multiply(Q().setFromAxisAngle(V(0, 0, 1), sg * 0.2)).multiply(Q().setFromAxisAngle(V(1, 0, 0), 0.15));
      tw['upperarm_' + s] = chestQ.clone().multiply(Du).multiply(cal['upperarm_' + s]);
      tw['lowerarm_' + s] = chestQ.clone().multiply(De).multiply(cal['lowerarm_' + s]);
      tw['hand_' + s] = chestQ.clone().multiply(Dh).multiply(cal['hand_' + s]);
      // the shoulder goes with its arm: clavicle turned about the up axis (right forward = +, left forward = -)
      tw['clavicle_' + s] = Q().setFromAxisAngle(V(0, 1, 0), -sg * RUN.clavicle * DEG * swing).multiply(chestQ).multiply(R['clavicle_' + s].q);
    }
    const pelvisP = R.pelvis.p.clone().add(V(swayX, y, 0));
    let { W } = solveLocals(tw, pelvisP);
    const m = { feet: {}, reach: 0 };
    for (const [s, p] of [['r', ph], ['l', (ph + 0.5) % 1]]) {
      const ft = footAt(s, p);
      m.reach += ik2(W, S, 'thigh_' + s, 'calf_' + s, 'foot_' + s, ft.ank, V(-0.07 * (s === 'l' ? 1 : -1), 0, 1), hinge['thigh_' + s]);   // knees over the feet, a touch inward (G15: they read bow-legged)
      S.setBone(W, 'foot_' + s, ft.rot.clone().multiply(R['foot_' + s].q));
      m.feet[s] = { planted: ft.planted, ball: ft.ball.toArray(), pitch: ft.pitch };
    }
    m.clear = clearArm(W, 'r', forearmPts('r'), 0.035, 15) + clearArm(W, 'l', forearmPts('l'), 0.035, 15);
    const loc = relocal(W); loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
    handPose(loc, 'l', 0.5); handPose(loc, 'r', 0.5);
    poses.push({ loc: fillLoc(loc), m });
  }
  const clip = toClip('run', poses, T);
  clip.userData.speed = v; clip.userData.stride = v * T; clip.userData.once = false;
  return clip;
}

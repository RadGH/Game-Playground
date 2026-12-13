// The new walk (polish round P1b, 2026-12-03). The library walk slides its planted feet 2–4.7 cm a step. Authored on
// Tabard the way the new run is (js/anims-run.js), whole body:
//   feet   planted in the ground's frame: the heel lands toes-up, the foot rolls down flat, the heel peels up and the
//          foot rolls over the ball to push off the toes; the swing foot leaves and lands at ground speed (no skating)
//   hips   highest over the standing leg, lowest as weight passes from one foot to the other (a walk vaults over each
//          leg); they sway over the standing foot, turn toward the leg stepping forward and drop on the swing side
//   chest  turns the other way (the shoulders swing against the hips), a slight lean, head steady with level eyes
//   arms   swing against the legs from the shoulder, out from the body (not hugging it), elbows soft, bending more as
//          they come forward; the clavicles go with them
//   knees  over the feet (two-bone IK aimed forward, a touch inward)
// Made in place: a game moving the body at WALK.speed (scaled to the body's leg) — or playing the clip at
// groundSpeed / walkSpeed (anims-extra `walkSpeed`) — sees no sliding. tests/anim-round.mjs slide measures it.
export const WALK = {
  cycle: 1.08,          // s for two steps (~111 steps a minute at 1×)
  speed: 1.45,          // m/s on the man's leg (scaled per body): a 1.57 m stride, 0.78 m a step
  duty: 0.61,           // share of the cycle a foot is on the ground (both down around each heel strike)
  ahead: 0.36,          // m the heel lands ahead of the hips
  lift: 0.075,          // m the foot clears the ground at most in the swing
  heelStrike: 17,       // deg toes-up at heel strike
  toeOff: 48,           // deg heel-up at toe-off (was 38: report 321 — the trailing foot should read as pushing off)
  pushHold: 0.6,        // share of the swing the foot takes to level out after toe-off (was 0.35: it swung up flat)
  leanHips: 2,          // deg the pelvis tips forward
  leanChest: 4,         // deg the chest leans forward (world)
  hipsUpDown: 0.019,    // m the hips rise and fall (each way)
  hipsDrop: 0.034,      // m the hips sit below standing on average (soft knees: every planned foot is reached)
  hipsSway: 0.022,      // m the hips move sideways over the standing foot
  hipsTwist: 7,         // deg the pelvis turns toward the forward leg
  chestTwist: 6,        // deg the chest turns the other way (world): ~13° between them
  hipsList: 4,          // deg the swing side's hip drops
  clavicle: 5,          // deg the shoulders are carried forward / back with the arms
  armSwing: 0.42,       // rad each way the upper arm swings from the shoulder
  armOut: 0.26,         // rad the upper arms are held out from the trunk (owner G15 on the run: "arms too close to the body")
};

export function buildWalk({ S, R, cal, hinge, ik2, solveLocals, relocal, handPose, fillLoc, clearArm, forearmPts, toClip, V, Q, ss, DEG }) {
  const E = (x, y, z) => Q().setFromAxisAngle(V(0, 1, 0), y).multiply(Q().setFromAxisAngle(V(1, 0, 0), x)).multiply(Q().setFromAxisAngle(V(0, 0, 1), z));
  const legL = S.len('thigh_r', 'calf_r') + S.len('calf_r', 'foot_r');
  const sc = legL / 0.885;
  const T = WALK.cycle, v = WALK.speed * sc, STANCE = WALK.duty;
  const N = Math.round(T * 60), poses = [];
  const contact = v * T * STANCE;                    // how far the ground moves under a planted foot
  const zTD = WALK.ahead * sc;                       // where the heel lands (ahead of the hips)
  const foot = s => {
    const out = V(s === 'l' ? 0.01 : -0.01, 0, 0);
    const ank = R['foot_' + s].p.clone().add(out), ball = R['ball_' + s].p.clone().add(out); ball.y = 0;
    const heel = V(ank.x, 0, ank.z - 0.045 * sc);
    const toe = ball.clone().add(V(0, 0.012 * sc, 0.05 * sc));       // the shoe's tip, ahead of the ball joint
    return { ank, ball, heel, toe, len: ball.z - heel.z };
  };
  const F = { l: foot('l'), r: foot('r') };
  const TDp = WALK.heelStrike * DEG, TOp = -WALK.toeOff * DEG;
  /** One foot at its own phase (0 = heel strike): the ankle point, the foot's pitch (+ = toes up) and whether it is down. */
  const footAt = (s, ph) => {
    const f = F[s];
    let pitch, pivot, ref;
    if (ph < STANCE) {
      const q = ph / STANCE, hz = zTD - contact * q;         // the heel's ground spot moves back at the walk speed
      if (q < 0.16) { pitch = TDp * (1 - ss(q, 0, 0.16)); ref = f.heel; pivot = V(f.heel.x, 0, hz); }          // heel rocker
      else if (q < 0.6) { pitch = 0; ref = f.heel; pivot = V(f.heel.x, 0, hz); }                              // flat
      else { pitch = TOp * ss(q, 0.6, 1) ** 1.2; ref = f.ball; pivot = V(f.ball.x, 0, hz + f.len); }          // over the ball
    } else {
      // the swing path is for a point sliding from the ball (leaving on the toes) to the heel (landing on it), so both
      // ends move exactly at ground speed
      const q = (ph - STANCE) / (1 - STANCE), z0 = zTD - contact + f.len, z1 = zTD;
      const m = -v * T * (1 - STANCE), q2 = q * q, q3 = q2 * q;
      const z = (2 * q3 - 3 * q2 + 1) * z0 + (q3 - 2 * q2 + q) * m + (-2 * q3 + 3 * q2) * z1 + (q3 - q2) * m;
      // toes come off pointing down and STAY pointing down through the first part of the swing (the push-off: report 321,
      // 2026-12-12 — the foot used to be level 0.13 s after toe-off, reading as a flat foot swung up), level out under the
      // body and are toes-up just before the heel lands
      const H = WALK.pushHold;
      pitch = q < H ? TOp + (4 * DEG - TOp) * ss(q, 0.04, H) : 4 * DEG + (TDp - 4 * DEG) * ss(q, H + 0.05, 0.97);
      const hgt = WALK.lift * sc * Math.sin(Math.PI * q) ** 1.1;
      ref = f.ball.clone().lerp(f.heel, ss(q, H * 0.8, 0.95)); ref.y = 0;
      pivot = V(ref.x, hgt, z);
    }
    const rot = Q().setFromAxisAngle(V(1, 0, 0), -pitch);
    const ank = f.ank.clone().sub(ref).applyQuaternion(rot).add(pivot);
    if (ph >= STANCE) {                                       // the swing foot never dips into the ground (toe tip too: it points down longer now)
      const at = p => p.clone().sub(ref).applyQuaternion(rot).add(pivot).y;
      const low = Math.min(at(f.heel), at(f.ball), at(f.toe));
      if (low < 0) ank.y -= low;
    }
    return { ank, rot, planted: ph < STANCE, pitch };
  };
  for (let i = 0; i <= N; i++) {
    const ph = i / N, cy = ph * Math.PI * 2;
    const phi = cy - Math.PI * STANCE;                          // 0 = the right foot's mid-stance, PI = the left's
    // hips: highest over each standing leg, lowest as the weight passes from foot to foot
    const y = -WALK.hipsDrop * sc + WALK.hipsUpDown * sc * Math.cos(2 * phi);
    const swayX = -WALK.hipsSway * sc * Math.cos(phi);          // over the standing foot (right = -x)
    const twist = Math.cos(cy - 0.25);                          // +1 = right hip forward (the right foot just landed)
    const yawH = WALK.hipsTwist * DEG * twist, yawC = -WALK.chestTwist * DEG * twist;
    const list = WALK.hipsList * DEG * Math.cos(phi);           // the swing side drops
    const pelvisQ = E(WALK.leanHips * DEG, yawH, list);
    const chestQ = E(WALK.leanChest * DEG, yawC, -list * 0.6);
    const headQ = E(1 * DEG + 0.8 * DEG * Math.sin(2 * phi + 0.8), -yawC * 0.3, 0);   // eyes level and forward
    const tw = {};
    tw.pelvis = pelvisQ.clone().multiply(R.pelvis.q);
    tw.spine_01 = pelvisQ.clone().slerp(chestQ, 0.35).multiply(R.spine_01.q);
    tw.spine_02 = pelvisQ.clone().slerp(chestQ, 0.7).multiply(R.spine_02.q);
    tw.spine_03 = chestQ.clone().multiply(R.spine_03.q);
    tw.neck_01 = chestQ.clone().slerp(headQ, 0.55).multiply(R.neck_01.q);
    tw.Head = headQ.clone().multiply(R.Head.q);
    // arms against the legs (the right arm swings back as the right foot lands), from the shoulder, out from the trunk
    for (const [s, sg] of [['r', -1], ['l', 1]]) {
      const swing = (s === 'r' ? -1 : 1) * Math.cos(cy - 0.35);   // +1 = forward (lags the legs a little)
      const fwd = WALK.armSwing * swing + 0.04;
      const el = 0.3 + 0.32 * ss(swing, -0.2, 1);                 // elbows soft going back, bending as the arm comes forward
      const abd = WALK.armOut + 0.04 * Math.max(0, -swing);
      const across = 0.04 * Math.max(0, swing);
      const Du = Q().setFromAxisAngle(V(0, 1, 0), -sg * across).multiply(Q().setFromAxisAngle(V(0, 0, 1), sg * abd)).multiply(Q().setFromAxisAngle(V(1, 0, 0), -fwd));
      const De = Du.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -el));
      const Dh = De.clone().multiply(Q().setFromAxisAngle(V(0, 0, 1), sg * 0.12)).multiply(Q().setFromAxisAngle(V(1, 0, 0), 0.1));
      tw['upperarm_' + s] = chestQ.clone().multiply(Du).multiply(cal['upperarm_' + s]);
      tw['lowerarm_' + s] = chestQ.clone().multiply(De).multiply(cal['lowerarm_' + s]);
      tw['hand_' + s] = chestQ.clone().multiply(Dh).multiply(cal['hand_' + s]);
      tw['clavicle_' + s] = Q().setFromAxisAngle(V(0, 1, 0), -sg * WALK.clavicle * DEG * swing).multiply(chestQ).multiply(R['clavicle_' + s].q);
    }
    const pelvisP = R.pelvis.p.clone().add(V(swayX, y, 0));
    const { W } = solveLocals(tw, pelvisP);
    const m = { feet: {}, reach: 0 };
    for (const [s, p] of [['r', ph], ['l', (ph + 0.5) % 1]]) {
      const ft = footAt(s, p);
      m.reach += ik2(W, S, 'thigh_' + s, 'calf_' + s, 'foot_' + s, ft.ank, V(-0.06 * (s === 'l' ? 1 : -1), 0, 1), hinge['thigh_' + s]);   // knees over the feet, a touch inward
      S.setBone(W, 'foot_' + s, ft.rot.clone().multiply(R['foot_' + s].q));
      m.feet[s] = { planted: ft.planted, pitch: ft.pitch };
    }
    m.clear = clearArm(W, 'r', forearmPts('r'), 0.04, 12) + clearArm(W, 'l', forearmPts('l'), 0.04, 12);
    const loc = relocal(W); loc.pelvis.p = solveLocals(tw, pelvisP).loc.pelvis.p;
    handPose(loc, 'l', 0.35); handPose(loc, 'r', 0.35);
    poses.push({ loc: fillLoc(loc), m });
  }
  const clip = toClip('walk', poses, T);
  clip.userData.speed = v; clip.userData.stride = v * T; clip.userData.once = false;
  return clip;
}

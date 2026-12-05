// Weapon idles (owner 2026-12-03: "Idle animation with a bow clips with his shoulders, and also isn't how someone would
// stand. Can we add a separate idle animation for when holding a bow? (and maybe crossbow, 2her). For the bow he should
// hold it with both arms at an angle, not ready to shoot, but in place so he could quickly draw it.")
//
// Each stance is the library idle (Idle_Loop: its breathing and weight shift, feet planted — so no foot sliding, and
// it blends with walk / run exactly as the plain idle does) with the arms re-posed by IK every frame, the targets
// measured from the body's own hips and chest so the hands ride the breathing instead of floating:
//   bowIdle       bow in the bow hand (left) in front of the hip, held diagonally: upper limb up and out past the left
//                 shoulder, lower limb forward toward the right; the draw hand rests on the string by the nocking point
//   crossbowIdle  both hands on the crossbow at the waist, muzzle down and forward
//   twohandIdle   great sword / axe / maul in both hands, held low across the body, head down and forward to the left
//   poleIdle      staff or spear upright at the right side, butt by the right foot, the other arm loose
// The library idle's posture softener (tabard.js calm) is switched off while an extra clip plays, so the same softening
// is baked in here (spine and head eased up, the free arm a little out from the hip).
// addAnims (js/anims-extra.js) plays these in place of 'idle' / 'ready' whenever the hands hold that kind of weapon.
// Which kind of weapon uses which stance: js/anims-catalog.js IDLE_STANCES / stanceFor.

// The poses, in the body's frame (metres, +X = the body's left, +Y up, +Z forward), measured from the hips (pelvis
// bone) unless noted. Tuned by eye on both bodies (shots/weapon-idles/) and by tests/qa-stance-poke.mjs.
export const STANCES = {
  bowIdle: {
    grip: [0.13, 0.03, 0.28],          // the bow hand: just left of the middle, a hand above the hip, out in front
    limbs: [0.60, 0.79, -0.02],        // upper limb: up, out past the left shoulder, a touch back (lower limb forward-right)
    back: [0.70, 0, 0.72],             // the bow's back faces forward-left, so its string faces the draw hand
    drawOn: [0, -0.04, 0.02],          // the draw hand's hook: on the string, a little below the arrow rest
  },
  crossbowIdle: {
    grip: [0.10, 0.27, 0.24],          // the grip in front of the belly, the forearm level across it (elbow out to the right)
    muzzle: [0.05, -0.45, 0.89],       // down and forward (square to the forearm: a straight wrist)
    limbs: [1, 0.15, 0],               // the bow arms across, level
    along: 0.15,                       // the off hand under the fore-stock, this far toward the muzzle
    rollCost: 0.3,                     // the prod may cant (a level prod would bend the wrist past 120°)
  },
  twohandIdle: {
    grip: [-0.04, 0.10, 0.25],         // the main fist in front of the belt, right of the middle, elbow bent
    point: [0.45, -0.55, 0.70],        // the head / point down, forward and across to the left
    edge: [0, 1, 0],                   // the blade's width upright (flat to the side), an axe bit facing up and forward
    along: -0.1,                       // the off hand just above the main fist (toward the pommel)
    buttRise: 0.26,                    // the butt end of a long haft rises at most this far above the main fist
  },
  // P3a (2026-12-04, lead: "the lute is held by its neck like a club"): the lute carried across the chest, ready to play —
  // the right hand on the body by its lower rim (tool_lute's fist), the neck up to the left, the left hand on the neck;
  // lutePlay is the same with the right hand strumming (the lute rocks a little with each stroke), the left hand moving
  // along the neck, the head tipped toward the fingers and the body swaying to the beat.
  luteIdle: {
    grip: [-0.1, 0.13, 0.21],          // the right hand on the lute's lower body, in front of the right of the belly
    point: [0.78, 0.52, 0.22],         // the neck up to the left, a little forward
    face: [0.05, 0.25, 1],             // the soundboard faces forward and a little up
    along: 0.44,                       // the left hand on the neck, this far from the right hand (metres on the man)
  },
  lutePlay: { from: 'luteIdle', strum: 0.5, rock: 6, bob: 0.018, slide: 0.035, head: [14, 10], sway: 2.5 },
  poleIdle: {
    grip: [-0.27, 0, 0.14],            // the main fist by the right side (y: from the shoulder, see below)
    gripBelowShoulder: 0.33,
    up: [-0.04, 1, 0.06],              // the shaft upright, leaning a little forward and out
    edge: [0, 0, 1],                   // a spear's blade / a staff's head facing forward
    ground: 0.015,                     // the butt rests this high (it is lifted when the shaft is too long to reach down)
  },
};

/**
 * Build one stance clip. ctx: the pieces of js/anims-extra.js it needs (skeleton, IK, weapon aim, body capsules).
 * Returns a looping THREE.AnimationClip (userData.first = the first frame's locals, for clips that ease into it).
 */
export function buildStance(name, ctx) {
  const { S, THREE, V, Q, DEG, ik2, hinge, aimOnce, weaponInfo, holderWorld, offHandOnHandle, depth, weaponPts, forearmPts,
    clearArm, handPose, fillLoc, relocal, toClip, idleSampler, prevHand, gripOffset, swingTwist } = ctx;
  const P = STANCES[name].from ? { ...STANCES[STANCES[name].from], ...STANCES[name] } : STANCES[name];
  const v3 = a => V(a[0], a[1], a[2]);
  const side = name === 'bowIdle' ? 'l' : 'r';
  const w = weaponInfo(side);
  if (!w) return null;
  const idle = idleSampler();
  const duration = idle.duration, N = Math.max(24, Math.round(duration * 30)), poses = [];
  for (const k of Object.keys(prevHand)) delete prevHand[k];
  const armLen = s => S.len('upperarm_' + s, 'lowerarm_' + s) + S.len('lowerarm_' + s, 'hand_' + s);
  const poleOf = s => (W) => W['lowerarm_' + s].p.clone().sub(W['upperarm_' + s].p).normalize().add(V(s === 'l' ? 0.6 : -0.6, -0.5, -0.4));
  /**
   * Put hand `s` so the weapon's point `anchor` (holder frame, metres before the holder's scale) lands on `target`, the
   * weapon pointing along `dir` with its edge along `edge`. A few rounds of: move the wrist by IK, then turn the hand.
   */
  // The weapon's direction is set outright (a stance has no Chibi motion to follow); the elbow is swung round the
  // shoulder-to-hand line to whichever side leaves the wrist straightest and the forearm out of the body, keeping close
  // to the last frame's choice so it never flips mid-loop.
  const cloneW = W => { const o = {}; for (const n in W) o[n] = { q: W[n].q.clone(), p: W[n].p.clone() }; return o; };
  const copyW = (dst, src) => { for (const n in src) { dst[n].q.copy(src[n].q); dst[n].p.copy(src[n].p); } };
  const wristBend = (W, s) => {
    const rel = S.bind['hand_' + s].q.clone().invert().multiply(W['lowerarm_' + s].q.clone().invert().multiply(W['hand_' + s].q));
    const sw = swingTwist(rel, V(0, 1, 0)).swing; return 2 * Math.acos(Math.min(1, Math.abs(sw.w)));
  };
  const lastSwing = {};
  let xbowDir = null;
  const lastTwist = {};
  const untwist = (W, s, ref) => {
    const lb = 'lowerarm_' + s, hb = 'hand_' + s, up = W['upperarm_' + s].q, low0 = W[lb].q.clone(), hand0 = W[hb].q.clone();
    let best = null;
    for (let a = -180; a < 180; a += 7.5) {
      const low = low0.clone().multiply(Q().setFromAxisAngle(V(0, 1, 0), a * DEG));
      const Ll = up.clone().invert().multiply(low), Lh = low.clone().invert().multiply(hand0);
      const sc = Math.max(Ll.angleTo(ref[lb].q), Lh.angleTo(ref[hb].q)) + Math.abs(a - (lastTwist[s] ?? a)) * DEG * 0.3;
      if (!best || sc < best.sc) best = { sc, a, low };
    }
    lastTwist[s] = best.a;
    S.setBone(W, lb, best.low); S.setBone(W, hb, hand0);
    return best.a;
  };
  const SWINGS = [0, -25, 25, -50, 50, -75, 75, -100, 100];
  const place = (W, s, wi, anchor, target, dir, edge, turn = null) => {
    const start = cloneW(W), ph0 = prevHand[s]?.clone(), base = poleOf(s)(W);
    const axis = target.clone().sub(W['upperarm_' + s].p).normalize();
    let best = null;
    for (const a of SWINGS) {
      copyW(W, start); if (ph0) prevHand[s] = ph0.clone(); else delete prevHand[s];
      const pole = base.clone().applyAxisAngle(axis, a * DEG);
      let miss = 0;
      for (let it = 0; it < 4; it++) {
        const H = holderWorld(W, s, wi);
        const A = anchor.clone().multiplyScalar(H.s).applyQuaternion(H.q).add(H.p);
        const delta = target.clone().sub(A);
        if (it > 0 && delta.length() < 0.002) break;
        const hq = W['hand_' + s].q.clone();
        miss = ik2(W, S, 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, W['hand_' + s].p.clone().add(delta), pole, hinge['upperarm_' + s]);
        S.setBone(W, 'hand_' + s, hq);
        if (turn) turn(W); else aimOnce(W, s, wi, dir, edge, Math.PI);
      }
      const bend = wristBend(W, s), body = depth(W, forearmPts(s)(W), 0.03);
      const elbowIn = Math.max(0, (s === 'r' ? 1 : -1) * (W['lowerarm_' + s].p.x - W['upperarm_' + s].p.x) + 0.02);   // elbow toward the middle of the body
      const score = Math.max(0, bend - 35 * DEG) * 2 + bend * 0.5 + Math.abs(a - (lastSwing[s] ?? 0)) * DEG * (lastSwing[s] == null ? 0.15 : 1.2) + miss * 20 + body * 30 + elbowIn * 4;
      if (!best || score < best.score) best = { score, a, W: cloneW(W), miss, bend, ph: prevHand[s]?.clone() };
    }
    copyW(W, best.W); if (best.ph) prevHand[s] = best.ph; lastSwing[s] = best.a;
    return best;
  };
  for (let f = 0; f <= N; f++) {
    const tt = f / N * duration;
    const { loc0, W } = idle.at(tt);
    const pel = W.pelvis.p, m = { t: tt };
    if (name === 'bowIdle') {
      // the bow hand: grip in front of the hip, the bow set outright (limbs diagonal, string toward the body)
      const limbs = v3(P.limbs).normalize();
      const back = v3(P.back); back.addScaledVector(limbs, -back.dot(limbs)).normalize();
      const bowW = { ...w, edge: V(1, 0, 0), fixedEdge: true, rollCost: 100 };
      const target = pel.clone().add(v3(P.grip));
      const pl = place(W, 'l', bowW, V(0, 0, 0.02), target, limbs, back, Wd => aimOnce(Wd, 'l', bowW, limbs, back, Math.PI));
      m.missL = pl.miss; m.wristL = pl.bend;
      // the draw hand on the string by the nocking point: fingers hooked toward the bow, back of the hand out to the right
      const H = holderWorld(W, 'l', w);
      const nock = V(w.box.min.x * H.s, 0, 0.02).applyQuaternion(H.q).add(H.p).add(v3(P.drawOn));
      const toBow = V(1, 0, 0).applyQuaternion(H.q);
      const yAxis = toBow.clone().add(V(0, -0.35, 0)).normalize();
      const xAxis = V().crossVectors(V(0, 1, 0), yAxis).normalize().negate();
      const zAxis = V().crossVectors(xAxis, yAxis).normalize(), y2 = V().crossVectors(zAxis, xAxis);
      const hookQ = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, y2, zAxis));
      const want = nock.clone().sub(gripOffset('r').applyQuaternion(hookQ));
      const pole = V(-1, -0.6, -0.3).normalize();
      m.missR = ik2(W, S, 'upperarm_r', 'lowerarm_r', 'hand_r', want, pole, hinge.upperarm_r);
      S.setBone(W, 'hand_r', hookQ);
      m.clearR = clearArm(W, 'r', forearmPts('r'), 0.03, 12);
      m.bowIn = depth(W, weaponPts('l', w)(W), 0);
    } else if (name === 'crossbowIdle' || name === 'twohandIdle') {
      const dir = v3(name === 'crossbowIdle' ? P.muzzle : P.point).normalize();
      if (name === 'twohandIdle') {
        // a long haft held mid-shaft (great axes, mauls): its butt end rises behind the hands — kept below the chest, away
        // from the shoulder guards, by holding the weapon flatter; the head / point kept off the ground
        const lb = Math.max(0, -w.butt * w.scale), lt = w.tip * w.scale, handY = pel.y + P.grip[1];
        const down = Math.min(-dir.y, lb > 0.05 ? P.buttRise / lb : 1, lt > 0.05 ? (handY - 0.1) / lt : 1);
        const hz = Math.hypot(dir.x, dir.z), k = Math.sqrt(Math.max(0, 1 - down * down)) / hz;
        dir.set(dir.x * k, -down, dir.z * k);
        m.down = down;
      }
      const edge = v3(name === 'crossbowIdle' ? P.limbs : P.edge);
      const base = pel.clone().add(v3(P.grip));
      // the roll about the weapon's own line is held to the asked one (the wrist search would otherwise turn a blade flat
      // to the front); a crossbow's prod is its wider side, whatever a stirrup at the front makes weaponInfo guess
      const wa = name === 'crossbowIdle' ? { ...w, edge: w.size.x >= w.size.y ? V(1, 0, 0) : V(0, 1, 0), fixedEdge: false, rollCost: P.rollCost } : { ...w, fixedEdge: false, rollCost: 1 };   // a two-hander may turn its edge or bit either way (a straighter wrist)
      // a crossbow is held like a sword (its stock across the fist): pointing it straight down-forward would bend the wrist
      // ~120° (through a glove cuff, qa-poke). The muzzle is tipped (once, on the first frame) to the nearest way within
      // 30° that keeps the wrist bend under 40° (the stance is laid out so the asked way already nearly does).
      if (name === 'crossbowIdle') {
        if (!xbowDir) {
          const start = cloneW(W), ph = Object.fromEntries(Object.entries(prevHand).map(([k, q]) => [k, q.clone()])), ls = { ...lastSwing };
          const perp = V().crossVectors(dir, V(0, 1, 0)).normalize();
          let best = null;
          for (const tilt of [0, 10, 20, 30]) for (let az = 0; az < 360; az += tilt ? 30 : 360) {
            const d = dir.clone().applyAxisAngle(perp.clone().applyAxisAngle(dir, az * DEG), tilt * DEG);
            copyW(W, start); for (const k of Object.keys(prevHand)) delete prevHand[k]; Object.assign(prevHand, ph); for (const k of Object.keys(lastSwing)) delete lastSwing[k]; Object.assign(lastSwing, ls);
            const pl = place(W, 'r', wa, V(0, 0, 0), base, d, edge);
            const score = Math.max(0, pl.bend - 40 * DEG) * 4 + tilt * DEG * 0.6 + pl.miss * 20 + depth(W, weaponPts('r', w)(W), 0.01) * 20 + Math.max(0, d.y + 0.05) * 2;
            if (!best || score < best.score) best = { score, d, tilt, az };
          }
          copyW(W, start); for (const k of Object.keys(prevHand)) delete prevHand[k]; Object.assign(prevHand, ph); for (const k of Object.keys(lastSwing)) delete lastSwing[k]; Object.assign(lastSwing, ls);
          xbowDir = best.d; m.tilt = best.tilt;
        }
        dir.copy(xbowDir);
      }
      // forward until the weapon and both forearms are out of the trunk and thighs (a long stock, a big axe head)
      let target = base.clone();
      const out = V(-0.4, 0, 1).normalize();          // forward and a little out to the right
      for (let k = 0; k < 14; k++) {
        const pl = place(W, 'r', wa, V(0, 0, 0), target, dir, edge); m.missR = pl.miss; m.wristR = pl.bend;
        if (depth(W, weaponPts('r', w)(W), name === 'crossbowIdle' ? 0.035 : 0.01) <= 0.004 && depth(W, forearmPts('r')(W), 0.03) <= 0.004) break;   // (a crossbow's stock end sits by the belly: more room)
        target.addScaledVector(out, 0.015);
      }
      m.pushed = target.distanceTo(base);
      const lo = w.butt * w.scale + 0.05, hi = w.tip * w.scale - 0.2;
      const along = THREE.MathUtils.clamp(P.along, Math.min(lo, -0.09), Math.max(hi, 0.09));
      m.missL = offHandOnHandle(W, w, along);
      m.weaponIn = depth(W, weaponPts('r', w)(W), 0);
    } else if (name === 'luteIdle' || name === 'lutePlay') {
      // one beat = one down-stroke; the loop holds a whole number of them
      const beats = P.strum ? Math.max(2, Math.round(duration / P.strum)) : 0, ph = beats ? (tt / duration) * beats : 0;
      const stroke = beats ? Math.pow(Math.abs(Math.sin(Math.PI * ph)), 0.6) : 0;          // 0 at each beat, quick swing between
      const dir = v3(P.point).normalize();
      const face = v3(P.face).normalize(); face.addScaledVector(dir, -face.dot(dir)).normalize();
      if (P.rock) dir.applyAxisAngle(face, -P.rock * stroke * DEG);                          // the stroke rocks the neck down a touch
      const back = face.clone().negate();                                                    // the lute's +Y (its back) toward the body
      const lw = { ...w, edge: V(0, 1, 0), fixedEdge: true, rollCost: 100 };
      const base = pel.clone().add(v3(P.grip)).add(V(0, -(P.bob || 0) * stroke, 0));
      if (P.sway) for (const [n, kk] of [['spine_02', 0.5], ['spine_03', 0.5]]) S.setBone(W, n, Q().setFromAxisAngle(V(0, 1, 0), P.sway * Math.sin(2 * Math.PI * ph / 2) * kk * DEG).multiply(W[n].q));
      // forward (once, on the first frame) until the lute and the forearm are out of the belly
      const turn = Wd => aimOnce(Wd, 'r', lw, dir, back, Math.PI);
      if (!xbowDir) {
        const start = cloneW(W), ph0 = Object.fromEntries(Object.entries(prevHand).map(([k, q]) => [k, q.clone()])), ls = { ...lastSwing };
        const out = V(-0.15, 0.1, 1).normalize(); let push = 0;
        for (let k = 0; k < 14; k++) {
          place(W, 'r', lw, V(0, 0, 0), base.clone().addScaledVector(out, push), dir, back, turn);
          if (depth(W, weaponPts('r', w)(W), 0.01) <= 0.004 && depth(W, forearmPts('r')(W), 0.03) <= 0.004) break;
          push += 0.012;
        }
        copyW(W, start); for (const k of Object.keys(prevHand)) delete prevHand[k]; Object.assign(prevHand, ph0); for (const k of Object.keys(lastSwing)) delete lastSwing[k]; Object.assign(lastSwing, ls);
        xbowDir = out.multiplyScalar(push); m.pushed = push;
      }
      const pl = place(W, 'r', lw, V(0, 0, 0), base.clone().add(xbowDir), dir, back, turn); m.missR = pl.miss; m.wristR = pl.bend;
      const along = (P.along + (P.slide || 0) * Math.sin(2 * Math.PI * ph / 4)) * w.scale;
      m.missL = offHandOnHandle(W, w, along);
      m.weaponIn = depth(W, weaponPts('r', w)(W), 0);
      if (P.head) {
        const hq = Q().setFromAxisAngle(V(0, 1, 0), P.head[0] * DEG).multiply(Q().setFromAxisAngle(V(1, 0, 0), (P.head[1] + 2 * stroke) * DEG));
        S.setBone(W, 'neck_01', Q().slerp(hq, 0.4).multiply(W.neck_01.q)); S.setBone(W, 'Head', Q().slerp(hq, 0.6).multiply(W.Head.q));
      }
    } else if (name === 'poleIdle') {
      const up = v3(P.up).normalize();
      const sh = W.upperarm_r.p;
      const target = V(pel.x + P.grip[0], sh.y - P.gripBelowShoulder, pel.z + P.grip[2]);
      ({ miss: m.missR, bend: m.wristR } = place(W, 'r', w, V(0, 0, 0), target, up, v3(P.edge)));
      // the butt on the ground: lift the hand (up to 18 cm) when the shaft would go into it; lower it when it floats
      const H = holderWorld(W, 'r', w);
      const butt = V(0, 0, w.butt).multiplyScalar(H.s).applyQuaternion(H.q).add(H.p);
      const dy = THREE.MathUtils.clamp(P.ground - butt.y, -0.12, 0.18);
      if (Math.abs(dy) > 0.004) { target.y += dy; ({ miss: m.missR, bend: m.wristR } = place(W, 'r', w, V(0, 0, 0), target, up, v3(P.edge))); }
      m.lift = dy;
      // the free arm as the softened library idle has it: a little out from the hip
      S.setBone(W, 'upperarm_l', Q().setFromAxisAngle(V(0, 0, 1), 0.24 * 0.6).multiply(W.upperarm_l.q));
      m.clearL = clearArm(W, 'l', forearmPts('l'), 0.03, 18);
    }
    // the forearm's twist about its own line is shared with the hand so that neither is turned far from where the
    // plain idle / walk / run hold them: the mixer blends each bone against its parent, and a forearm turned ~180° from
    // the walk's flipped the hand over in one frame when walking off (qa-anim 2026-12-03). The hand's own place and turn
    // are unchanged by this.
    for (const s2 of ['l', 'r']) m['twist' + s2] = untwist(W, s2, loc0);
    const loc = relocal(W);
    loc.pelvis.p = loc0.pelvis.p.clone();
    for (const n of ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r']) if (loc0[n]) loc[n] = { q: loc0[n].q.clone(), p: loc0[n].p.clone() };
    const holds = { bowIdle: { l: 0.85, r: 0.5 }, crossbowIdle: { l: 0.85, r: 0.85 }, twohandIdle: { l: 0.85, r: 0.85 }, poleIdle: { l: 0.3, r: 0.85 }, luteIdle: { l: 0.8, r: 0.45 }, lutePlay: { l: 0.8, r: 0.45 } }[name];
    for (const s of ['l', 'r']) handPose(loc, s, holds[s]);
    poses.push({ loc: fillLoc(loc), m });
  }
  // the loop meets itself (the hand's roll search can settle differently on the last frames than the first)
  const n = poses.length, from = Math.floor(n * 0.85);
  for (let i = from; i < n; i++) {
    const k = THREE.MathUtils.smoothstep(i, from, n - 1);
    for (const b of S.order) { const L = poses[i].loc[b], F = poses[0].loc[b]; L.q = L.q.clone().slerp(F.q, k); if (b === 'pelvis') L.p = L.p.clone().lerp(F.p, k); }
  }
  const clip = toClip(name, poses, duration);
  clip.userData.once = false;
  clip.userData.first = poses[0].loc;
  return clip;
}

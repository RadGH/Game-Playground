// Hands-free work and home poses (Larkfield wardrobe, 2026-12-03 — Tabard checklist item 10, Larkfield T5): carrying a
// box or a sack, eating, reading — standing or sitting. Built at play time like the authored strikes (js/anims-strike.js):
// a BASE clip runs underneath (the library idle with its breathing, the new walk, or the seated clip), and each frame
// the arms are put by IK on hand places given as KEYS, the trunk leant and the head tipped. Tool clips (hoe, can, axe,
// maul, scythe, rod) are strikes: they need the tool in the hand, so they live in js/anims-strike.js.
//
// A key, at a moment (seconds):
//   l, r     where each hand goes: metres from the middle between the shoulders, in the shoulders' own frame (+X the
//            body's left, +Y up, +Z forward), scaled by the body's arm length; null = the base clip's own arm
//   lean     forward bend of the trunk (degrees); head = the head tipped down (degrees); ease 'io' | 'in' | 'out' | 'lin'
// base: 'idle' | 'walk' | 'seated'. A loop's last frames blend into its first; a one-shot eases into the idle at its end.
const SACK_HAND = [-0.19, 0.0, 0.1];
// arm: per side, pole = where the elbow points (shoulders' frame, as the hand places); wrist = degrees the hand tips back from
// straight along the forearm (null: the base clip's own hand turn, as before)
const SACK_ARM = { r: { pole: [-0.35, -1, 0.3], wrist: 45 } };
export const WORK = {
  // carrying a crate in front with both hands, under its bottom corners (leaning back a touch against the weight)
  carryBox: { base: 'idle', seconds: 2.0, loop: true, keys: [
    { t: 0, l: [0.2, -0.36, 0.3], r: [-0.2, -0.36, 0.3], lean: -4, head: 4 },
    { t: 1.0, l: [0.2, -0.355, 0.3], r: [-0.2, -0.355, 0.3], lean: -4, head: 4, ease: 'io' },
    { t: 2.0, l: [0.2, -0.36, 0.3], r: [-0.2, -0.36, 0.3], lean: -4, head: 4, ease: 'io' },
  ] },
  carryBoxWalk: { base: 'walk', loop: true, keys: [
    { t: 0, l: [0.2, -0.36, 0.3], r: [-0.2, -0.36, 0.3], lean: -3, head: 4 },
  ] },
  // a sack over the right shoulder: the right hand up holding its neck in front of the shoulder, the left arm swinging free.
  // (report 324, 2026-12-12: the hand was 10 cm from the middle — beside the neck — so the forearm crossed the chest and went
  // through it, the wrist bent back by the base clip's swinging hand. Now the hand is in front of the right shoulder, the
  // elbow points down and a little out and forward, and the wrist is kept straight, fingers over the shoulder.)
  carrySack: { base: 'idle', seconds: 2.0, loop: true, arm: SACK_ARM, keys: [
    { t: 0, r: SACK_HAND, lean: 4, head: 0 },
    { t: 1.0, r: [SACK_HAND[0], SACK_HAND[1] - 0.005, SACK_HAND[2]], lean: 4, head: 0, ease: 'io' },
    { t: 2.0, r: SACK_HAND, lean: 4, head: 0, ease: 'io' },
  ] },
  carrySackWalk: { base: 'walk', loop: true, arm: SACK_ARM, keys: [
    { t: 0, r: SACK_HAND, lean: 5 },
  ] },
  // eating: a plate or bowl held in the left hand, the right hand bringing food up to the mouth twice
  eat: { base: 'idle', seconds: 3.2, loop: true, keys: [
    { t: 0, l: [0.1, -0.32, 0.3], r: [-0.05, -0.3, 0.32], head: 14 },
    { t: 0.6, l: [0.1, -0.31, 0.3], r: [-0.02, 0.14, 0.13], head: 2, ease: 'io' },
    { t: 1.1, l: [0.1, -0.31, 0.3], r: [-0.02, 0.14, 0.13], head: 0, ease: 'io' },
    { t: 1.7, l: [0.1, -0.32, 0.3], r: [-0.05, -0.3, 0.32], head: 14, ease: 'io' },
    { t: 2.3, l: [0.1, -0.31, 0.3], r: [-0.02, 0.14, 0.13], head: 2, ease: 'io' },
    { t: 2.7, l: [0.1, -0.31, 0.3], r: [-0.02, 0.14, 0.13], head: 0, ease: 'io' },
    { t: 3.2, l: [0.1, -0.32, 0.3], r: [-0.05, -0.3, 0.32], head: 14, ease: 'io' },
  ] },
  sitEat: { base: 'seated', seconds: 3.2, loop: true, from: 'eat' },
  // reading: a book or newspaper held open in both hands in front of the chest, the head tipped down, a page turned
  read: { base: 'idle', seconds: 4.0, loop: true, keys: [
    { t: 0, l: [0.13, -0.2, 0.32], r: [-0.13, -0.2, 0.32], head: 22, lean: 3 },
    { t: 2.4, l: [0.13, -0.2, 0.32], r: [-0.13, -0.2, 0.32], head: 24, lean: 3, ease: 'io' },
    { t: 2.9, l: [0.13, -0.2, 0.32], r: [0.02, -0.15, 0.34], head: 24, lean: 3, ease: 'io' },
    { t: 3.4, l: [0.13, -0.2, 0.32], r: [-0.13, -0.2, 0.32], head: 23, lean: 3, ease: 'io' },
    { t: 4.0, l: [0.13, -0.2, 0.32], r: [-0.13, -0.2, 0.32], head: 22, lean: 3, ease: 'io' },
  ] },
  sitRead: { base: 'seated', seconds: 4.0, loop: true, from: 'read' },
};

/** Build one work clip. ctx: js/anims-extra.js's pieces + baseSampler(name) → { duration, at(t) → { loc0, W } }. */
export function buildWork(name, ctx) {
  const { S, THREE, V, Q, DEG, ik2, hinge, relocal, handPose, fillLoc, toClip, baseSampler, gripOffset, easeToIdle } = ctx;
  const P0 = WORK[name], P = P0.from ? { ...WORK[P0.from], ...P0, keys: WORK[P0.from].keys } : P0;
  const base = baseSampler(P.base);
  if (!base) return null;
  const seconds = P.seconds || base.duration;
  const armK = (S.len('upperarm_r', 'lowerarm_r') + S.len('lowerarm_r', 'hand_r')) / 0.495;
  const keys = P.keys.map(k => ({ lean: 0, head: 0, ...k }));
  const ease = (u, e) => e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : e === 'lin' ? u : u * u * (3 - 2 * u);
  const at = tt => {
    if (keys.length === 1) return keys[0];
    let i = 0; while (i < keys.length - 2 && tt > keys[i + 1].t) i++;
    const A = keys[i], B = keys[i + 1], u = ease(THREE.MathUtils.clamp((tt - A.t) / (B.t - A.t), 0, 1), B.ease);
    const mix = (a, b) => a && b ? a.map((x, j) => x + (b[j] - x) * u) : (u < 0.5 ? a : b);
    return { l: mix(A.l, B.l), r: mix(A.r, B.r), lean: A.lean + (B.lean - A.lean) * u, head: A.head + (B.head - A.head) * u };
  };
  const fps = 30, N = Math.max(12, Math.round(seconds * fps)), poses = [];
  for (let f = 0; f <= N; f++) {
    const tt = f / N * seconds, k = at(tt);
    const { loc0, W } = base.at(tt % base.duration);
    // the shoulders' frame: x = the body's left, y = up, z = forward
    const xL = W.upperarm_l.p.clone().sub(W.upperarm_r.p).setY(0).normalize(), up = V(0, 1, 0), fwd = xL.clone().cross(up).normalize();
    // trunk lean (shared down the spine) and the head tipped forward, about the body's side axis
    if (k.lean) for (const [n, kk] of [['spine_01', 0.3], ['spine_02', 0.35], ['spine_03', 0.35]]) S.setBone(W, n, Q().setFromAxisAngle(xL, k.lean * kk * DEG).multiply(W[n].q));
    if (k.head) { S.setBone(W, 'neck_01', Q().setFromAxisAngle(xL, k.head * 0.4 * DEG).multiply(W.neck_01.q)); S.setBone(W, 'Head', Q().setFromAxisAngle(xL, k.head * 0.6 * DEG).multiply(W.Head.q)); }
    const C = W.upperarm_l.p.clone().add(W.upperarm_r.p).multiplyScalar(0.5);
    const m = { t: tt };
    for (const s of ['l', 'r']) {
      const h = k[s]; if (!h) continue;
      const target = C.clone().addScaledVector(xL, h[0] * armK).addScaledVector(up, h[1] * armK).addScaledVector(fwd, h[2] * armK);
      const A = P.arm?.[s];
      let hq = W['hand_' + s].q.clone();
      const pole = A?.pole ? fwd.clone().multiplyScalar(A.pole[2]).addScaledVector(xL, A.pole[0]).addScaledVector(up, A.pole[1])
        : W['lowerarm_' + s].p.clone().sub(W['upperarm_' + s].p).normalize().add(V(s === 'l' ? 0.5 : -0.5, -0.5, -0.3));
      // a straight wrist (the hand carries on along the forearm, tipped back by A.wrist): solved twice, since where the grip
      // point sits depends on the hand's turn
      const straight = () => Q().setFromAxisAngle(xL, -(A.wrist || 0) * DEG).multiply(W['lowerarm_' + s].q).multiply(S.bind['hand_' + s].q);
      for (let pass = 0; pass < (A?.wrist != null ? 2 : 1); pass++) {
        const want = target.clone().sub(gripOffset(s).applyQuaternion(hq));
        m['miss' + s.toUpperCase()] = ik2(W, S, 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, want, pole, hinge['upperarm_' + s]);
        if (A?.wrist != null) hq = straight();
        S.setBone(W, 'hand_' + s, hq);
      }
    }
    const loc = relocal(W); loc.pelvis.p = loc0.pelvis.p.clone();
    for (const s of ['l', 'r']) handPose(loc, s, k[s] ? 0.6 : 0.3);
    poses.push({ loc: fillLoc(loc), m });
  }
  if (P.loop) {
    const n = poses.length, from = Math.floor(n * 0.85);
    for (let i = from; i < n; i++) {
      const kk = THREE.MathUtils.smoothstep(i, from, n - 1);
      for (const b of S.order) { const L = poses[i].loc[b], F = poses[0].loc[b]; L.q = L.q.clone().slerp(F.q, kk); if (b === 'pelvis') L.p = L.p.clone().lerp(F.p, kk); }
    }
  } else easeToIdle(poses, seconds, 0.4, 0.28);
  const clip = toClip(name, poses, seconds);
  clip.userData.once = !P.loop;
  return clip;
}

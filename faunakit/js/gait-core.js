// Fauna Kit — four-legged gaits, the pure half (no three.js): which gait at which speed, when each foot is down, where
// each foot is under the body. js/gait.js turns this into bone turns (two-bone leg reach + a level spine).
//
// Why this exists (owner 2026-11-30: "the animations for four legged animals is weird. They move both front legs
// together at the same time and look like it's bending"): avatar-3d/fal/js/beast.js swings each leg by a fixed angle
// on a clock. Its 'run' is a bound (both hinds at 0 / 0.1, both fores at 0.5 / 0.6 of the cycle) with the spine flexed
// ±0.2 rad and the hips pitched — so the front legs go together and the back bends; Oathwild plays 'run' from 3.6 m/s
// (a trot speed) and for every lunge. Its legs swing by angle, not to a spot on the ground, so feet slide at any speed
// but one, and a lower leg folds the same way front and back. Here every foot is PLACED: it stays put on the ground
// while the body passes over it and is lifted forward to its next spot, in the right order for each gait.
//
// Legs: lf, rf (fore), lh, rh (hind). Phases are fractions of one stride cycle; a foot touches down at its offset.
export const LEGS = Object.freeze(['lf', 'rf', 'lh', 'rh']);

/** The footfall patterns. duty = share of the cycle a foot is on the ground. */
export const GAITS = Object.freeze({
  // four-beat lateral-sequence walk: left hind, left fore, right hind, right fore — three feet down most of the time
  walk: Object.freeze({ label: 'Walk', offsets: { lh: 0, lf: 0.25, rh: 0.5, rf: 0.75 }, duty: 0.66, stride: 1.05, bob: 0.012, bobs: 2, nod: 0.06, sway: 0.035, pitch: 0, lift: 0.16 }),
  // two-beat diagonal trot: left hind + right fore, then right hind + left fore
  trot: Object.freeze({ label: 'Trot', offsets: { lh: 0, rf: 0, rh: 0.5, lf: 0.5 }, duty: 0.44, stride: 1.55, bob: 0.03, bobs: 2, nod: 0.025, sway: 0.01, pitch: 0, lift: 0.24 }),
  // two-beat lateral pace (camels, some dogs): both left legs, then both right legs — the body rolls side to side
  pace: Object.freeze({ label: 'Pace', offsets: { lh: 0, lf: 0, rh: 0.5, rf: 0.5 }, duty: 0.46, stride: 1.6, bob: 0.025, bobs: 2, nod: 0.03, sway: 0.02, roll: 0.04, pitch: 0, lift: 0.22 }),
  // three-beat canter, right lead: left hind; right hind + left fore together; right fore
  canter: Object.freeze({ label: 'Canter', offsets: { lh: 0, rh: 0.3, lf: 0.3, rf: 0.6 }, duty: 0.38, stride: 2.2, bob: 0.045, bobs: 1, nod: 0.09, sway: 0, pitch: 0.06, lift: 0.3 }),
  // four-beat transverse gallop, right lead: left hind, right hind, left fore, right fore — no two feet together
  gallop: Object.freeze({ label: 'Gallop', offsets: { lh: 0, rh: 0.14, lf: 0.46, rf: 0.62 }, duty: 0.3, stride: 2.9, bob: 0.06, bobs: 1, nod: 0.11, sway: 0, pitch: 0.07, lift: 0.34 }),
});

const G = 9.81;
/** Speeds where an animal of hip height h (metres) changes gait (Froude number v²/gh ≈ 0.5 walk→trot, 2 trot→canter, 3.2 canter→gallop). */
export function gaitSpeeds(h) {
  const s = Math.sqrt(G * Math.max(0.05, h));
  return { walk: 0, trot: s * Math.sqrt(0.45), canter: s * Math.sqrt(1.9), gallop: s * Math.sqrt(3.4) };
}
/** The gait for a speed (with a little stickiness so it doesn't flicker at a border). `style.trot = 'pace'` for pacers. */
export function pickGait(speed, h, current = null, style = {}) {
  const s = gaitSpeeds(h), hy = current ? 0.08 : 0;
  const order = ['walk', 'trot', 'canter', 'gallop'];
  let g = 'walk';
  for (const name of order) if (speed >= s[name] * (name === canon(current, style) ? 1 - hy : 1 + hy)) g = name;
  if (style.noGallop && g === 'gallop') g = 'canter';
  return g === 'trot' && style.trot === 'pace' ? 'pace' : g;
}
const canon = (g, style) => (g === 'pace' ? 'trot' : g);

/** Cycle frequency (strides per second) and stride length for a speed: steps get longer with speed, then quicker. */
export function stride(speed, h, gaitName) {
  const g = GAITS[gaitName];
  const natural = g.stride * h;                              // stride length at an easy pace for this gait
  const fMin = 0.55 * Math.sqrt(G / Math.max(0.05, h)) / (Math.PI * 2) * (gaitName === 'walk' ? 1 : 1.25);
  const f = Math.max(fMin, speed / natural);
  return { f, length: speed / f };                           // length = how far the body moves in one cycle
}

/** Wrap to 0..1. */
export const frac = v => v - Math.floor(v);
/** Circular blend of two phase offsets (0..1), the short way round. */
export function blendPhase(a, b, t) { let d = frac(b - a + 0.5) - 0.5; return frac(a + d * t); }

/**
 * Where a foot is, for a foot whose stride cycle phase is `phi` (0..1, 0 = touch-down): along = −0.5 … +0.5 of the
 * stride (+ = forward of its home spot), lift = 0..1 height of the swing, stance = true while on the ground.
 * Place it at home + along × reach (reach = stride length × duty): in stance it then moves back at exactly the body's
 * speed, so on the ground it stands still.
 */
export function footAt(phi, duty) {
  phi = frac(phi);
  if (phi < duty) { const s = phi / duty; return { along: 0.5 - s, lift: 0, stance: true, s }; }
  const u = (phi - duty) / (1 - duty);
  const e = u * u * (3 - 2 * u);                            // ease in and out of the swing
  return { along: -0.5 + e, lift: Math.sin(Math.PI * u) ** 1.3, stance: false, s: u };
}

/** A blended gait (offsets / duty / numbers) as the animal changes gait: t 0..1 from a to b. */
export function mixGait(a, b, t) {
  const A = GAITS[a] || a, B = GAITS[b] || b;
  if (t >= 1) return B;
  const offsets = {};
  for (const k of LEGS) offsets[k] = blendPhase(A.offsets[k], B.offsets[k], t);
  const o = { offsets };
  for (const k of ['duty', 'stride', 'bob', 'bobs', 'nod', 'sway', 'pitch', 'lift', 'roll']) o[k] = (A[k] || 0) + ((B[k] || 0) - (A[k] || 0)) * t;
  o.bobs = t < 0.5 ? A.bobs : B.bobs;
  return o;
}

/**
 * The gait clock: feed it speed each frame, read each foot's place. Pure — the bone side (gait.js) and the tests use it.
 *   const c = gaitClock({ hipHeight: 1.2, style: { trot: 'pace' } });
 *   c.step(dt, speed) → { gait, cycle, f, length, feet: { lf: { along, lift, stance }, … }, move (0..1), body: { bob, nod, sway, pitch, roll } }
 */
export function gaitClock({ hipHeight = 1, style = {}, settle = 0.35 } = {}) {
  let cycle = 0, gait = 'walk', from = 'walk', blend = 1, move = 0, lastSpeed = 0;
  return {
    get gait() { return gait; },
    step(dt, speed = 0) {
      speed = Math.max(0, speed || 0);
      const want = speed < 0.02 ? gait : pickGait(speed, hipHeight, gait, style);
      if (want !== gait) { from = blend < 1 ? from : gait; gait = want; blend = 0; }
      blend = Math.min(1, blend + dt / settle);
      const g = blend < 1 ? mixGait(from, gait, blend) : GAITS[gait];
      // moving share: 0 standing … 1 walking; feet go home when it reaches 0
      const target = speed > 0.03 ? 1 : 0;
      move += (target - move) * Math.min(1, dt * (target ? 6 : 3));
      const st = stride(Math.max(speed, 0.05), hipHeight, gait);
      cycle = frac(cycle + st.f * dt * (speed > 0.03 ? 1 : Math.max(0, move - 0.02)));
      const feet = {};
      for (const k of LEGS) feet[k] = footAt(cycle - g.offsets[k], g.duty);
      const w = Math.PI * 2 * cycle;
      const body = {
        bob: -g.bob * hipHeight * Math.cos(w * g.bobs) * move,
        nod: g.nod * Math.sin(w * g.bobs + 0.6) * move,
        sway: (g.sway || 0) * Math.sin(w) * move,
        roll: (g.roll || 0) * Math.sin(w) * move,
        pitch: (g.pitch || 0) * Math.sin(w + 0.4) * move,
      };
      lastSpeed = speed;
      const length = speed > 0.03 ? st.length : 0;
      // a foot sits at home + along × reach (forward): reach = the ground the body covers while that foot is down
      return { gait, cycle, f: st.f, length, reach: length * g.duty, duty: g.duty, lift: g.lift, feet, move, body, speed: lastSpeed };
    },
  };
}

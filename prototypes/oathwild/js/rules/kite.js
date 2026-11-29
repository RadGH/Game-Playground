// Oathwild — D2 kiting (owner 2026-11-29: "Kiting is very easy … hold backwards and keep swinging and you land 100% of
// the hits and the enemy can't land any. Attacking and using abilities should cause a 0.5 second of slowness").
// The ONE movement formula for it, shared by the world sim (js/rules/combat.js stepPlayer) and the browser's
// prediction (js/client/play/predict.js), so the predicted hero never snaps back. Numbers: data/combat.json `kite`.
//
//   kiteMoveMult(K, move, facing, slowed, mounted) → the share of walking speed for one step
//   actSlowSteps(C, dt)                            → how many steps an attack / ability start slows you for

/**
 * The share of walking speed for a step that moves along `move` while aiming along `facing`. Slowed (an attack or an
 * ability started in the last actSlowSeconds): × actSlow. Backwards: × backMult straight back, blending to full speed
 * sideways. The horse does not walk backwards slower.
 */
export function kiteMoveMult(K, move, facing, slowed = false, mounted = false) {
  if (!K) return 1;
  let k = slowed ? (K.actSlow ?? 1) : 1;
  if (mounted) return k;
  const l = Math.hypot(move.x, move.z), f = Math.hypot(facing.x, facing.z);
  if (!(l > 1e-6) || !(f > 1e-6)) return k;
  const dot = (move.x * facing.x + move.z * facing.z) / (l * f);
  if (dot < 0) k *= 1 - (1 - (K.backMult ?? 1)) * -dot;
  return k;
}

/** How many 20 Hz steps an attack / ability start slows the hero for (whole steps, the same count in the browser). */
export const actSlowSteps = (C, dt) => Math.max(0, Math.round((C.kite?.actSlowSeconds ?? 0) / dt));

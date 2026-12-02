// Oathwild — D3 / D4 casting (owner 2026-11-29: "everything is basically instant cast … for casters there needs to be
// more channeling, more cast times, more delays"; "I enjoy games that let you move around (at a penalty) while
// channeling/casting though it should only be possible via unlocks").
//
// The ONE set of casting formulas, shared by the world sim (js/rules/combat.js) and the browser's prediction
// (js/client/play/predict.js), so the predicted hero stops, crawls and starts again on the same 20 Hz steps as the
// server. Numbers: data/combat.json `casting`; per spell: `cast` (seconds of wind-up) and `channel: true` (the spell's
// `repeats` pulses only keep coming while you keep channelling) in tools/trees/<class>.mjs.
//
//   castSeconds(row, sheet)          the wind-up after cast speed (0 = instant)
//   castSteps(row, sheet, dt)        …in whole steps
//   channelSeconds(row)              how long a channelled spell holds you (first pulse to last)
//   channelSteps(row, dt)            …in whole steps (0 = not channelled)
//   castPowerOf(K, row)              how much harder a spell with a wind-up hits (or heals): 1 + powerPerSecond × cast
//   castMoveShare(K, sheet)          the share of walking speed while casting (0 = moving stops the cast)
//   castForgiven(K, stepsLeft, total) report #198: a wind-up at least forgiveShare done goes on while you move
//   pushSteps(K, dt), pushCapSteps(K, dt)   a blow taken during the wind-up adds pushSteps, up to pushCapSteps a cast
//
// K = data/combat.json `casting`.

const stepsOf = (s, dt) => (s > 0 ? Math.max(1, Math.round(s / dt)) : 0);

/** The wind-up in seconds after cast speed (gear `castSpeed`, sheet.castSpeedPct): 1.2 s at +20% → 1 s. */
export function castSeconds(row, sheet) {
  const base = row?.cast || 0;
  if (!(base > 0)) return 0;
  return base / (1 + Math.max(0, sheet?.castSpeedPct || 0) / 100);
}
export const castSteps = (row, sheet, dt) => stepsOf(castSeconds(row, sheet), dt);

/** A channelled spell holds you from its first pulse to its last: (repeats − 1) × repeatEvery (+ its delay). */
export function channelSeconds(row) {
  if (!row?.channel) return 0;
  return (row.delay || 0) + Math.max(0, (row.repeats || 1) - 1) * (row.repeatEvery || 0.5);
}
export const channelSteps = (row, dt) => (row?.channel ? Math.max(1, stepsOf(channelSeconds(row), dt)) : 0);

/** A spell you stood still for hits harder: × (1 + powerPerSecond × its base wind-up). Cast speed never lowers it. */
export function castPowerOf(K, row) {
  const c = row?.cast || 0;
  return c > 0 ? 1 + (K?.powerPerSecond || 0) * c : 1;
}

/** The share of walking speed while a cast winds up or a channel runs: Walking Cast + "of the Wanderer", capped. */
export function castMoveShare(K, sheet) {
  const pct = Math.min(K?.moveCap ?? 90, sheet?.castMovePct || 0);
  return pct > 0 ? pct / 100 : 0;
}

/**
 * Cast forgiveness (owner report #198): a wind-up at least `forgiveShare` done (steps left of total) is no longer
 * stopped by moving — it goes off on time while you walk at full speed. Channels never are (stop and the rest never come).
 */
export function castForgiven(K, stepsLeft, total) {
  const share = K?.forgiveShare;
  if (!(share > 0) || !(total > 0) || !(stepsLeft > 0)) return false;
  return (total - stepsLeft) / total >= share - 1e-9;
}

export const pushSteps = (K, dt) => stepsOf(K?.pushbackSeconds || 0, dt);
export const pushCapSteps = (K, dt) => stepsOf(K?.pushbackMaxSeconds || 0, dt);

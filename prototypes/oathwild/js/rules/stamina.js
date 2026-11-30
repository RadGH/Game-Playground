// Oathwild — stamina, the dodge roll's fuel (D9, owner 2026-11-29: "I feel like I have mastered the game already …
// more penalties"; call: "dodge costs stamina (3 rolls, then a refill)"). The ONE set of stamina rules, run step for
// step by the world sim (js/rules/combat.js stepPlayer) and by the browser's prediction (js/client/play/predict.js),
// so a predicted roll is never one the server refuses. Numbers: data/combat.json `stamina`.
//
// A full bar holds `dodgeCharges` rolls (a roll costs max / dodgeCharges, whatever your stamina). Spending pauses the
// refill for `regenDelay` s (whole 20 Hz steps). Spend the bar to empty and you are WINDED: no roll and no power attack
// until it is full again. The refill rate is the sheet's staminaRegen (js/rules/sheet.js: a full bar in
// `refillSeconds`, faster with gear).
//
//   createStamina(max)                 → { v, wait, winded }  a fresh, full bar
//   dodgeCost(S, max)                  → stamina one roll costs
//   canSpend(st, cost)                 → may I spend `cost` now (not winded, enough left)?
//   spend(st, S, cost, dt)             → takes it, pauses the refill, winds you at empty
//   refill(st, rate, max, dt)          → one step of the refill (call it at the START of the step, before any spend)
//   rollsLeft(st, S, max)              → how many rolls the bar holds now (the HUD's notches)

export const createStamina = max => ({ v: max, wait: 0, winded: false });

/** Stamina one dodge roll costs: a share of the bar, so a full bar is always `dodgeCharges` rolls. */
export const dodgeCost = (S, max) => (S?.dodgeCharges > 0 ? max / S.dodgeCharges : (S?.dodge ?? 25));

/** Not winded, and at least `cost` left (a little slack: three thirds of a bar sent with 2 decimals must make three rolls). */
export const canSpend = (st, cost) => !st.winded && st.v >= cost - 0.02;

/** Spend `cost`: the refill pauses for regenDelay (whole steps); an empty bar winds you until it is full again. */
export function spend(st, S, cost, dt) {
  st.v = Math.max(0, st.v - cost);
  if (st.v < 0.05) { st.v = 0; if (S?.dodgeCharges > 0) st.winded = true; }   // (0.05: the network's 2-decimal bar still reaches empty)
  st.wait = Math.max(0, Math.round((S?.regenDelay ?? 1) / dt));
  return st;
}

/** One step of the refill: nothing while paused, else `rate` a second up to `max`; full again ends being winded. */
export function refill(st, rate, max, dt) {
  if (st.wait > 0) { st.wait--; return st; }
  if (st.v < max) st.v = Math.min(max, st.v + rate * dt);
  if (st.winded && st.v >= max - 1e-6) st.winded = false;
  return st;
}

/** Whole rolls left in the bar now (0 while winded). */
export const rollsLeft = (st, S, max) => (st.winded ? 0 : Math.floor((st.v + 1e-6) / dodgeCost(S, max)));

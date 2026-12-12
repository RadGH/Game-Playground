// Farhaul — reading tuning numbers (game-standards §12.3). `data.tuning` is either data/tuning.json as written
// ({ key: { value, min, max, … } }) or the live object shared/tune.js makes from it ({ key: value }); both work, so the
// tuning panel changes the sim at once. Read every time a number is used — never copied into a constant.
// A missing key throws: every number lives in data/tuning.json, none hide in the code.

export function tune(data, key) {
  const e = data?.tuning?.[key];
  if (typeof e === 'number') return e;
  if (e && typeof e === 'object' && typeof e.value === 'number') return e.value;
  throw new Error(`Farhaul tuning: no number for "${key}" in data/tuning.json`);
}

/** Seconds (or minutes) from tuning → milliseconds of game clock. */
export const tuneMs = (data, key) => tune(data, key) * 1000;
export const tuneMinutesMs = (data, key) => tune(data, key) * 60000;

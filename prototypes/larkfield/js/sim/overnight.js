// Larkfield — the night, in this exact order (PLAN §2.1). Each step is a pure function of the night context (the save,
// the data and the day seed), so co-op clients and the server agree. world.js fills the steps it has; the ones a later
// round owns (animals, the woodpile, orders, projects…) are listed now so the order never changes under them.
//
//   STEPS                          the 17 step ids in order
//   runOvernight(ctx, impl)        runs impl[id](ctx) for every step in order; returns the ids that ran (a missing
//                                  step is skipped and listed in ctx.skipped) — the order test reads this
export const STEPS = Object.freeze([
  'lock',          // 1  lock input, fade to the bed scene
  'ship',          // 2  shipping bin sale at today's prices
  'leftovers',     // 3  stall / contract leftovers return to the farm (round 4)
  'crops',         // 4  +1 growth day if watered or rained; quality tally; regrowers re-arm; season grace; giant roll
  'soil',          // 5  watered flags clear; empty tilled tiles revert after 3 days (not in winter); soil health
  'trees',         // 6  saplings, stumps, fruit, forest spawn spots (round 2)
  'animals',       // 7  products, feeding, births, growth (round 2)
  'woodpile',      // 8  seasoning; the stove burns its night's wood (round 2)
  'weather',       // 9  tomorrow becomes today; forecasts recomputed
  'prices',        // 10 every item's index steps; market report and newspaper written
  'orders',        // 11 orders and contracts (round 2 / 4)
  'projects',      // 12 town projects (round 4)
  'skills',        // 13 skills and Farm Level; tomorrow's intro picked
  'mail',          // 14 letters, recipes, gifts, the Sunday recap
  'save',          // 15 the day save
  'summary',       // 16 summary data per player
  'morning',       // 17 06:00, sprinklers fire as the screen fades in, the day's intro
]);

export function runOvernight(ctx, impl = {}) {
  const ran = [];
  ctx.skipped = [];
  for (const id of STEPS) {
    const fn = impl[id];
    if (typeof fn !== 'function') { ctx.skipped.push(id); continue; }
    fn(ctx);
    ran.push(id);
  }
  return ran;
}

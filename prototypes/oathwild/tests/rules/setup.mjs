// Shared by the rules tests: one booted rules engine (fresh data, seed 7).
import { bootRules, bootData } from '../../js/rules/boot.js';
import { createRules } from '../../js/rules/engine.js';
export const rules = await bootRules({ seed: 7 });
/** A second engine on its own copy of the data (for tests that change data in memory). */
export const freshRules = async (seed = 7) => createRules(await bootData(), { seed });

// Shared by the world tests: the rules engine (tests/rules/setup.mjs) + the world (map, placements, quests, NPCs).
import { rules } from '../rules/setup.mjs';
import { bootWorld } from '../../js/world/boot.js';
export { rules };
export const W = await bootWorld({ regions: rules.data.regions });

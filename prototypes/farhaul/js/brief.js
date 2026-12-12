// Farhaul — the realm's brief (Realm Kit generateRealm / createRealmView), in one pure module so the page, the Node tests
// and later the co-op server make the same land.
//
// 8 km takes Realm Kit's small-realm defaults (rings of provinces from the middle, the fantasy provinces past 3 km); the
// start slot is the Landing — House Kit's frontier town at tier 1 (H10; it was a farming village until then); two farming
// villages in the middle ring and the outer-ring outpost as a frontier camp (House Kit frontier-camp), both planned at tier
// 1 (they grow: js/sim/towns.js); four farmsteads. The towns entry repeats Realm Kit's small defaults with the H10 changes.
import { REALM_SIZE } from './sim/world.js';

export const REALM_BRIEF = {
  size: REALM_SIZE,
  start: { name: 'The Landing', preset: 'frontier-town', tier: 1 },
  towns: { 'market-town': 0, 'farming-village': { count: 2, zone: 'middle', tier: 1 }, 'frontier-outpost': { count: 1, zone: 'outer', near: 'crystal-fields', preset: 'frontier-camp', tier: 1 }, farmstead: 4 },
};
/** The town look the brief makes (a save from before it moves its Landing spots: js/sim/world.js moveToFrontier). */
export const TOWN_LOOK = 'frontier-1';

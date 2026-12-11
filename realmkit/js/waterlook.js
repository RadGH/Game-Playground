// Realm Kit W2 — the still-water styles the ground pieces can carry (one number per vertex: the index here). Pure.
// The page turns them into colours with the Water Kit's waterStyle() (js/water3d.js); the order never changes
// (a piece built earlier keeps its numbers).
export const STILL_STYLES = Object.freeze(['temperate_sea', 'northern_sea', 'tropical_lagoon', 'clear_lake', 'glacial_lake', 'lowland_lake', 'peat_tarn', 'swamp_water', 'murky_pond', 'marsh_pool', 'spirit_pool', 'garden_pond']);
const INDEX = new Map(STILL_STYLES.map((s, i) => [s, i]));
/** A style id → its index (unknown → lowland lake). */
export const stillIndex = id => INDEX.get(id) ?? 5;
/** How much swell a still-water style has (0 a pond … 1 the open sea). */
export const SWELL = Object.freeze([1, 1, 0.7, 0.2, 0.15, 0.2, 0.1, 0.05, 0.05, 0.05, 0.05, 0.05]);

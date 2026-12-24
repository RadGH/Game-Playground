// Shared codes for the sim, the host and the page.
export const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];   // bit k of a road's links
export const ROAD = { NONE: 0, STREET: 1, AVENUE: 2, HIGHWAY: 3 };
export const ROAD_KINDS = [null,
  { id: 1, key: 'street', name: 'Street', lanes: 2, capacity: 1, costKey: 'streetCost', frontage: true },
  { id: 2, key: 'avenue', name: 'Avenue', lanes: 4, capacity: 2.4, costKey: 'avenueCost', frontage: true },
  { id: 3, key: 'highway', name: 'Highway', lanes: 6, capacity: 5, costKey: 'highwayCost', frontage: false },
];
export const STRUCT = { GROUND: 0, BRIDGE: 1, TUNNEL: 2 };
export const ZONE = { NONE: 0, RES: 1, COM: 2, IND: 3 };
export const ZONE_KEYS = [null, 'res', 'com', 'ind'];
export const ZONE_NAMES = [null, 'Homes', 'Shops & offices', 'Industry'];
/** A zone cell packs type (2 bits) and wanted density 1–3 (2 bits): v = type | den << 2. */
export const zoneOf = v => v & 3;
export const denOf = v => (v >> 2) & 3;
export const packZone = (type, den) => type ? (type | (den << 2)) : 0;
/** Building state flags. */
export const BST = { OK: 0, BUILDING: 1, NO_POWER: 2, ABANDONED: 3, FIRE: 4 };
export const DAYS_PER_MONTH = 30, MONTHS_PER_YEAR = 12;
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The per-tile layers the host sends to pages when they change (one byte each, bld as Int32). */
export const TILE_LAYERS = ['road', 'roadDir', 'struct', 'zone', 'trees', 'util'];
/** Map layers sent monthly (data views). */
export const MAP_LAYERS = ['lv', 'pol', 'traffic', 'fire', 'health', 'school', 'park', 'bus', 'noise', 'transit'];
export const PLAYER_COLORS = ['#f2b84b', '#5fc4e8', '#e86a8f', '#8fd36a', '#b58cf0', '#f08c5a'];
/** R9: cars drawn per sampled road tile for a traffic-map value (0–255). Traffic comes from people and jobs (maps.js): none → no cars. */
export const carsOn = tr => tr > 0 ? 0.15 + tr / 90 : 0;

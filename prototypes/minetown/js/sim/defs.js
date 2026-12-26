// Mine Town: the grid's constants and the lookup tables built from the data files. Pure (node + browser).
export const W = 144, SKY = 16, DEPTH = 232, H = SKY + DEPTH, G = SKY;      // G: the first row of ground (the grass)
export const N = W * H;
export const TILE_M = 2;                                                     // one tile is 2 m
export const DT = 1 / 30;
export const YARD = { x0: 67, x1: 76, depot0: 71, depot1: 73 };              // the mine yard: the only place you may break the grass
export const F = { LADDER: 1, WIRE: 2, PIPE: 4, PROP: 8, LAMP: 0x30 };       // wall-layer flags of a tile (lamp kind in bits 4-5)
export const lampOf = b => (b >> 4) & 3;
export const ST = { PLANK: 2, BELT: 3, CHUTE: 4, HOPPER: 5, WINCH: 6, RAIL: 7, TIP: 8, BELTLIFT: 9, SORTER: 10, ENGINE: 11, GENERATOR: 12, PUMP: 13, FAN: 14,
  RIG: 16, BORER: 17, COOLER: 18, TUBE: 19, HOIST: 20, LIFT: 21, CHARGE: 22, DEPOT: 30 };
export const ROCK = { SOIL: 1, CLAY: 2, GRAVEL: 3, SANDSTONE: 4, SHALE: 5, LIMESTONE: 6, GRANITE: 7, BASALT: 8, HOT: 9, CRYSTAL: 10, BEDROCK: 11, RUBBLE: 12, OBSIDIAN: 13, FOUNDATION: 14 };
export const WATER = 1, LAVA = 2;
export const REST = 0, FALL = 1, MOVE = 2;

export const depthM = y => Math.max(0, (y - G) * TILE_M);
export const cellOf = (x, y) => y * W + x;

/** Lookup tables from data/materials.json, structures.json and town.json. */
export function buildDefs(data) {
  const rocks = []; for (const r of data.materials.rocks) rocks[r.id] = r;
  const goods = data.materials.goods.map((g, i) => ({ ...g, id: i }));
  const good = {}; for (const g of goods) good[g.key] = g;
  const structs = data.structures.list.map(s => ({ ...s }));
  const struct = {}, byId = [], byLamp = [], byFlag = {};
  for (const s of structs) { struct[s.key] = s; if (s.id) byId[s.id] = s; if (s.lamp) byLamp[s.lamp] = s; if (s.flag) byFlag[s.flag] = s; }
  byId[ST.DEPOT] = { key: 'depot', name: 'Depot', id: ST.DEPOT, layer: 'main', text: 'Every lump that reaches it goes into the yard.' };
  const project = {}; for (const p of data.town.projects) project[p.key] = p;
  const recipe = {}; for (const r of data.town.recipes) recipe[r.key] = r;
  const upgrade = {}; for (const u of data.town.upgrades) upgrade[u.key] = u;
  const hoistIds = new Set(structs.filter(s => s.hoist).map(s => s.id));
  const powered = new Set(structs.filter(s => s.power && s.id).map(s => s.id));
  const makers = new Set(structs.filter(s => s.gen).map(s => s.id));
  return { rocks, goods, good, structs, struct, byId, byLamp, byFlag, project, recipe, upgrade, hoistIds, powered, makers, town: data.town, zones: data.materials.zones };
}

// ---- seeded random numbers and value noise (the same world from the same seed, everywhere)
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = t => t * t * (3 - 2 * t);
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, s, oct = 3) {
  let v = 0, amp = 0.5, f = 1, sum = 0;
  for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, s + i * 31) * amp; sum += amp; amp *= 0.5; f *= 2.03; }
  return v / sum;
}

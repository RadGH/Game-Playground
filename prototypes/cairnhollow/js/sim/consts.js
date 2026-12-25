// Cairnhollow — the grid and its codes (pure; runs in the worker, the page and node tests).
// Cells: x across (west → east), z down the screen (north → south), y up. idx = (y * D + z) * W + x.
// the map size is chosen per settlement (R2: 40, 52 or 64 tiles a side); every module reads these live bindings
export let W = 40, D = 40, N = 40 * 40 * 10, LAYER = 40 * 40;
export const H = 10;
export const SIZES = { small: 40, medium: 52, large: 64 };
export function setMapSize(w, d = w) { W = w; D = d; LAYER = W * D; N = LAYER * H; }
export const TILE = 2, LEVEL = 3;                 // metres
export const GROUND = 5;                          // the valley floor: open air at y = 5 over solid y ≤ 4
export const TICKS = 10;                          // sim steps per game second at 1×

export const idx = (x, y, z) => (y * D + z) * W + x;
export const xOf = i => i % W, zOf = i => Math.floor(i / W) % D, yOf = i => Math.floor(i / (W * D));
export const inside = (x, y, z) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < H;

// materials (0 = open)
export const M = { AIR: 0, SOIL: 1, SAND: 2, STONE: 3, DARK: 4, COPPER: 5, IRON: 6, SILVER: 7, GOLD: 8, GEM: 9, OBSIDIAN: 10, WALL: 11, RUBBLE: 12, TIMBER: 13, LIVEWOOD: 14, ROOF: 15, ANCIENT: 16, DEEPSILVER: 17 };
export const MAT = [
  { id: 'air', name: 'Open air' },
  { id: 'soil', name: 'Soil', hard: 0.6, gives: null },
  { id: 'sand', name: 'Sandy soil', hard: 0.5, gives: null },
  { id: 'stone', name: 'Granite', hard: 1, gives: 'stone' },
  { id: 'dark', name: 'Basalt', hard: 1.3, gives: 'stone' },
  { id: 'copper', name: 'Copper seam', hard: 1.1, gives: 'ore', ore: 'copper' },
  { id: 'iron', name: 'Iron seam', hard: 1.2, gives: 'ore', ore: 'iron' },
  { id: 'silver', name: 'Silver seam', hard: 1.1, gives: 'ore', ore: 'silver' },
  { id: 'gold', name: 'Gold seam', hard: 1.1, gives: 'gold' },
  { id: 'gem', name: 'Gem pocket', hard: 1.2, gives: 'gems' },
  { id: 'obsidian', name: 'Obsidian', hard: 1.6, gives: 'stone' },
  { id: 'wall', name: 'Built stone wall', hard: 1.2, gives: 'stone' },
  { id: 'rubble', name: 'Fallen rubble', hard: 0.5, gives: 'stone' },
  { id: 'timber', name: 'Timber wall', hard: 0.7, gives: 'wood', built: true },
  { id: 'livewood', name: 'Living wood wall', hard: 0.9, gives: 'wood', built: true },
  { id: 'roof', name: 'Plank roof', hard: 0.5, gives: 'wood', built: true },
  { id: 'ancient', name: 'Ancient dressed stone', hard: 2.4, gives: 'stone' },
  { id: 'deepsilver', name: 'Deepsilver seam', hard: 1.7, gives: 'deepsilver' },
];
export const BUILT = new Set([11, 13, 14, 15]);
export const solid = m => m !== 0;

// fluids
export const F = { NONE: 0, WATER: 1, LAVA: 2 };
export const FMAX = 7;

// cell flags
export const FL = { GRASS: 1, STAIRS: 2, DIG: 4, DIGSTAIR: 8, CAVERN: 16, ASH: 32, ROAD: 64, CUT: 128 };

// structures on an open cell (struct array)
export const S = { NONE: 0, DOOR: 1, GATE: 2, FLOODGATE: 3, VAULT: 4 };

// people kinds
export const KIND = { CITIZEN: 'citizen', VISITOR: 'visitor', MERC: 'merc', RAIDER: 'raider', LURKER: 'lurker', BEAST: 'beast', ENGINE: 'engine' };
export const HOSTILE = new Set([KIND.RAIDER, KIND.LURKER, KIND.BEAST, KIND.ENGINE]);

export const NEEDS = ['food', 'drink', 'rest', 'room', 'fun', 'faith', 'social', 'safety'];
export const NEED_NAMES = { food: 'Food', drink: 'Drink', rest: 'Rest', room: 'Own room', fun: 'Fun', faith: 'Faith', social: 'Company', safety: 'Safety' };
export const STATS = ['charm', 'temper', 'courage', 'greed', 'kindness', 'faith', 'curiosity'];
export const STAT_NAMES = { charm: 'Charm', temper: 'Temper', courage: 'Courage', greed: 'Greed', kindness: 'Kindness', faith: 'Faith', curiosity: 'Curiosity' };
export const SKILLS = ['mining', 'building', 'woodcutting', 'farming', 'brewing', 'cooking', 'crafting', 'serving', 'music', 'healing', 'fighting'];
export const SKILL_NAMES = { mining: 'Mining', building: 'Building', woodcutting: 'Woodcutting', farming: 'Farming', brewing: 'Brewing', cooking: 'Cooking', crafting: 'Crafting', serving: 'Serving', music: 'Music', healing: 'Healing', fighting: 'Fighting' };

export const STOCK = ['stone', 'wood', 'ore', 'gold', 'gems', 'deepsilver', 'crops', 'meals', 'drink', 'goods', 'gear', 'coins'];
export const STOCK_NAMES = { stone: 'Stone', wood: 'Wood', ore: 'Ore', gold: 'Gold', gems: 'Gems', deepsilver: 'Deepsilver', crops: 'Mushrooms and grain', meals: 'Meals', drink: 'Ale', goods: 'Crafted goods', gear: 'Weapons and armour', coins: 'Coins' };

export const DAY_TICKS_DEFAULT = 2400;           // a day is 4 minutes at 1× (G9)
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 6;

export const levelName = y => (y === GROUND ? 'Ground' : y > GROUND ? `Hill ${y - GROUND}` : `Deep ${GROUND - y}`);

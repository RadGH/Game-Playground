// STAND-IN material list for the stub world (used only until M1's data/materials.json + js/world/ land).
// Index = the `mat` byte of a §3.1 cell. `rgb` is the live sensor colour; `chart` is the chart-view class.
export const STUB_MATERIALS = [
  { id: 'grass', rgb: [70, 128, 52], chart: 'land' },
  { id: 'dry_grass', rgb: [138, 140, 62], chart: 'land' },
  { id: 'forest', rgb: [34, 88, 40], chart: 'forest' },
  { id: 'sand', rgb: [196, 176, 112], chart: 'sand' },
  { id: 'soil', rgb: [112, 88, 60], chart: 'land' },
  { id: 'rock', rgb: [118, 112, 104], chart: 'rock' },
  { id: 'shallow', rgb: [52, 126, 160], chart: 'shallow' },
  { id: 'deep', rgb: [22, 62, 118], chart: 'deep' },
  { id: 'lava', rgb: [236, 92, 24], chart: 'lava' },
  { id: 'copper_ore', rgb: [196, 104, 56], chart: 'ore' },
  { id: 'iron_ore', rgb: [150, 82, 70], chart: 'ore' },
  { id: 'coal', rgb: [40, 38, 40], chart: 'ore' },
  { id: 'stone', rgb: [160, 156, 146], chart: 'ore' },
  { id: 'crystal', rgb: [120, 210, 230], chart: 'ore' },
  { id: 'scorched', rgb: [52, 44, 38], chart: 'land' },
  { id: 'cliff', rgb: [86, 80, 74], chart: 'cliff' },
  { id: 'basalt', rgb: [62, 56, 56], chart: 'rock' },
];
export const MAT = Object.fromEntries(STUB_MATERIALS.map((m, i) => [m.id, i]));
export const ORE_MATS = new Set(['copper_ore', 'iron_ore', 'coal', 'stone', 'crystal'].map(id => MAT[id]));

// §3.1 cell bit layout
export const CELL = {
  mat: c => c & 0xff, temp: c => (c >>> 8) & 0xff, amt: c => (c >>> 16) & 0xff,
  BURNING: 1 << 24, OWNED: 1 << 25, SCORCHED: 1 << 26, ROAD: 1 << 27, BRIDGE: 1 << 28, RAIL: 1 << 29, EDGE: 1 << 30, WET: 1 << 31,
  make: (mat, temp = 0, amt = 0, flags = 0) => ((mat & 0xff) | ((temp & 0xff) << 8) | ((amt & 0xff) << 16) | flags) >>> 0,
};

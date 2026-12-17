// R6 (2026-12-16): which kit pieces dress each street — plain data, read by js/render/kitstreet.js.
//
//   culture   House Kit culture of the houses the theme places (themes.js house() → a kit house facing the road)
//   broad / conifer   Tree Kit species the theme's trees become (themes.js roundTree() / pine()); `season` for all
//   rock      Biome Kit rock kind the theme's rocks become (themes.js rock()); fence = House Kit fence kind
//   bands     back-strip planting: Biome Kit biome, z range (− = behind the road), density; kept off the road, the
//             theme's own buildings, the kit houses and the river gap. `trees: false` = rocks and plants only.
//   verge     a biome whose LOW plants and stones (≤ 0.6 m, never a tree) line the front of the road (z 3.7 … 7)
//   fauna     Fauna Kit flocks / critters: { bird | critter, count, z, r, y (flight floor) } — one group per ~70 m
//   wind      a weather kind for the ONE Tree Kit wind (calm / breezy / windy / storm)
//   weather   R6b.3: a Biome Kit weather kind (cloudy / rain / storm / fog / snow / heatwave / drought / windy) whose
//             numbers change the street's LIGHT (street-weather.js: sun, sky fill, fog, shadows, sky); weatherK how
//             much of it (0..1, default 1). None = the theme's own clear light.
//   night     House Kit night windows 0..1 (lit windows on a night street)
//   glowCave  R8: the street is underground — its Biome Kit fungus and crystals are repainted to glow in the dark by the
//             Dungeon Kit (dungeonkit/js/glowpaint.js, the same paint as its caverns; Glowroot Hollow, the Underway)
// Trees keep the Tree Kit's real sizes (lessons rule 74: 18–27 m, giants 35–50 m), so the back rows stand over the street.
export const STREET_KITS = {
  // ---- Act I
  village: { culture: 'timber-village', broad: ['oak', 'beech', 'apple', 'birch'], rock: 'mossy_boulder', fence: 'picket', wind: 'breezy',
    bands: [{ biome: 'meadow', z: [-26, -12], density: 0.8 }, { biome: 'temperate_deciduous', z: [-90, -42], density: 0.55 }],
    verge: 'meadow', fauna: [{ bird: 'songbird', count: 10, z: -18, r: 14 }, { critter: 'butterfly', count: 6, z: 5, r: 4 }, { bird: 'hen', count: 5, z: -4.2, r: 2 }] },
  forest: { culture: 'forest-hold', broad: ['ancient_oak', 'oak', 'beech'], rock: 'mossy_boulder', wind: 'breezy',
    bands: [{ biome: 'elder_grove', z: [-34, -9], density: 0.75 }, { biome: 'temperate_deciduous', z: [-90, -36], density: 0.6 }],
    verge: 'temperate_deciduous', fauna: [{ critter: 'firefly', count: 20, z: -3, r: 8 }, { bird: 'crow', count: 5, z: -14, r: 12 }] },
  docks: { culture: 'fishing-hamlet', broad: ['oak'], rock: 'tide_rock', wind: 'breezy', night: 0.45,
    bands: [], fauna: [{ bird: 'gull', count: 10, z: -18, r: 16 }, { critter: 'crab', count: 4, z: -4, r: 2 }] },
  abbey: { culture: 'stone-town', broad: ['beech', 'oak'], conifer: 'cypress_italian', rock: 'stone', wind: 'calm', night: 0.85,
    bands: [{ biome: 'hills', z: [-70, -22], density: 0.5 }], verge: null, fauna: [{ critter: 'glow_moth', count: 10, z: 4, r: 4 }] },
  abbey_wraith: { culture: 'stone-town', broad: ['dead_snag'], conifer: 'dead_pine', rock: 'stone', wind: 'calm', weather: 'fog', weatherK: 0.45, night: 0.6,
    bands: [{ biome: 'haunted_marsh', z: [-70, -22], density: 0.55 }], verge: null, fauna: [{ critter: 'glow_moth', count: 14, z: 3, r: 5 }] },
  spine: { culture: 'frontier', conifer: 'krummholz', rock: 'boulder', wind: 'windy', weather: 'windy',
    bands: [{ biome: 'alpine_treeline', z: [-40, -11], density: 0.4 }, { biome: 'mountain_rock', z: [-90, -42], density: 0.5, trees: false, drop: ['rock_spire'] }],   // R9.13: no far needles (pale cones in the haze)
    fauna: [{ bird: 'hawk', count: 2, z: -30, r: 30, y: 14 }] },
  crown: { culture: 'frontier', broad: ['dead_snag'], rock: 'lava_rock', wind: 'breezy',
    bands: [{ biome: 'volcanic_ashlands', z: [-44, -12], density: 0.55 }], verge: 'volcanic_ashlands', fauna: [] },
  // R7: the two new Act I streets
  fen: { culture: 'fishing-hamlet', broad: ['willow', 'dead_snag'], rock: 'mossy_boulder', wind: 'calm', weather: 'fog', weatherK: 0.5,
    bands: [{ biome: 'fen', z: [-44, -24], density: 0.6 }, { biome: 'swamp_wetland', z: [-95, -46], density: 0.5 }],
    fauna: [{ bird: 'heron', count: 2, z: -9, r: 8 }, { critter: 'frog', count: 8, z: 4.6, r: 3 }, { critter: 'midges', count: 10, z: -5, r: 6 }, { critter: 'dragonfly', count: 5, z: 4, r: 4 }] },
  highpass: { culture: 'frontier', conifer: 'krummholz', rock: 'boulder', wind: 'windy', weather: 'snow',
    bands: [{ biome: 'alpine_treeline', z: [-78, -46], density: 0.22 }, { biome: 'snow_peaks', z: [-130, -80], density: 0.5, trees: false }],
    fauna: [{ bird: 'hawk', count: 2, z: -30, r: 30, y: 16 }] },
  crown_burning: { culture: 'frontier', broad: ['dead_snag'], rock: 'lava_rock', wind: 'windy', weather: 'heatwave', weatherK: 0.6,
    bands: [{ biome: 'volcanic_ashlands', z: [-44, -12], density: 0.7 }], verge: 'ash_plain', fauna: [{ bird: 'crow', count: 6, z: -16, r: 16 }] },
  // ---- Act II, free road
  rift: { culture: 'stone-town', broad: ['dead_snag'], conifer: 'dead_pine', rock: 'cracked_boulder', wind: 'breezy', weather: 'fog', weatherK: 0.55, night: 0.4,
    bands: [{ biome: 'gloom_hills', z: [-80, -44], density: 0.5 }], verge: 'blighted_wood', fauna: [{ bird: 'crow', count: 6, z: -12, r: 10 }] },
  underway: { culture: 'frontier', rock: 'mossy_boulder', wind: 'calm',
    bands: [{ biome: 'mushroom_forest', z: [-9.5, -4.2], density: 0.9, trees: false }], verge: 'crystal_fields', glowCave: true,
    fauna: [{ bird: 'bat', count: 6, z: -6, r: 8, y: 5 }] },
  lake: { culture: 'fishing-hamlet', broad: ['willow'], rock: 'river_stones', wind: 'calm', weather: 'fog', weatherK: 0.45, night: 0.7,
    bands: [], fauna: [{ bird: 'heron', count: 2, z: 6, r: 6 }, { critter: 'dragonfly', count: 6, z: 4, r: 4 }] },
  capital: { culture: 'stone-town', broad: ['beech'], rock: 'stone', wind: 'calm', night: 1,
    bands: [{ biome: 'temperate_mixed', z: [-80, -46], density: 0.4 }], verge: null, fauna: [{ bird: 'owl', count: 2, z: -14, r: 12 }] },
  // ---- Act II, hold road
  kingsway: { culture: 'market-town', broad: ['autumn_maple', 'beech', 'oak'], season: 'autumn', rock: 'stone', fence: 'stone', wind: 'breezy',
    bands: [{ biome: 'orchard', z: [-24, -11], density: 0.6 }, { biome: 'autumn_deciduous', z: [-90, -50], density: 0.55 }],
    verge: 'autumn_deciduous', fauna: [{ bird: 'crow', count: 6, z: -20, r: 16 }] },
  marsh: { culture: 'fishing-hamlet', broad: ['willow', 'mangrove'], rock: 'mossy_boulder', wind: 'calm', weather: 'cloudy', weatherK: 0.7, night: 0.6,
    bands: [], fauna: [{ bird: 'heron', count: 3, z: -10, r: 10 }, { critter: 'frog', count: 8, z: 4.5, r: 3 }, { critter: 'midges', count: 10, z: -4, r: 6 }] },
  kiln: { culture: 'stone-town', rock: 'obsidian_shard', wind: 'calm', night: 0.5,
    bands: [], verge: 'crystal_fields', fauna: [] },
  // R8: one more chapter on each Act II road
  glowroot: { culture: 'frontier', rock: 'mossy_boulder', wind: 'calm', glowCave: true,
    bands: [{ biome: 'mushroom_forest', z: [-16, -9.5], density: 0.85, trees: false }, { biome: 'crystal_fields', z: [-24, -15], density: 0.7, trees: false }],
    verge: 'crystal_fields', fauna: [{ bird: 'bat', count: 6, z: -6, r: 8, y: 5 }, { critter: 'firefly', count: 16, z: -2, r: 8 }] },
  gallows: { culture: 'frontier', broad: ['dead_snag', 'birch'], conifer: 'pine', rock: 'boulder', fence: 'stone', wind: 'windy', weather: 'fog', weatherK: 0.75,
    bands: [{ biome: 'moor', z: [-36, -9.5], density: 0.95 }, { biome: 'gloom_hills', z: [-100, -38], density: 0.55 }],
    verge: 'moor', fauna: [{ bird: 'crow', count: 7, z: -16, r: 14 }] },
  // ---- R8 side paths
  tidecaves: { culture: 'fishing-hamlet', broad: ['mangrove'], rock: 'tide_rock', wind: 'breezy', weather: 'windy', weatherK: 0.8,
    bands: [{ biome: 'tide_shore', z: [-10.5, -5], density: 0.5, trees: false }, { biome: 'mangrove_coast', z: [-60, -24], density: 0.5 }],
    verge: 'tide_shore', fauna: [{ bird: 'gull', count: 9, z: -12, r: 16 }, { critter: 'crab', count: 5, z: 4.4, r: 2 }] },
  bonefields: { culture: 'frontier', broad: ['dead_snag'], rock: 'cracked_boulder', wind: 'breezy', weather: 'cloudy', weatherK: 0.6,
    bands: [{ biome: 'bone_fields', z: [-40, -14], density: 0.6 }], verge: 'bone_fields', fauna: [{ bird: 'crow', count: 6, z: -14, r: 14 }, { bird: 'hawk', count: 1, z: -30, r: 30, y: 16 }] },
  petrified: { culture: 'frontier', broad: ['dead_snag'], conifer: 'dead_pine', rock: 'cracked_boulder', wind: 'calm', weather: 'cloudy', weatherK: 0.7,
    bands: [{ biome: 'petrified_forest', z: [-60, -16], density: 0.6 }], verge: 'petrified_forest', fauna: [{ bird: 'crow', count: 4, z: -14, r: 12 }] },
  frostwood: { culture: 'frontier', conifer: 'spruce', season: 'winter', rock: 'boulder', wind: 'windy', weather: 'snow', weatherK: 0.9,
    bands: [{ biome: 'frostwood', z: [-70, -17], density: 0.35 }], fauna: [{ bird: 'owl', count: 1, z: -14, r: 10 }] },
  // ---- Act III
  sky: { culture: 'frontier', rock: 'boulder', wind: 'windy', weather: 'windy', weatherK: 0.6, bands: [], fauna: [] },
  maw: { culture: 'frontier', rock: 'cracked_boulder', wind: 'calm',
    bands: [{ biome: 'bone_fields', z: [-14, -5], density: 0.5, trees: false }], verge: null, fauna: [] },
  ashfall: { culture: 'timber-village', broad: ['dead_snag'], rock: 'stone', fence: 'wood', wind: 'windy', weather: 'heatwave', weatherK: 0.7,
    bands: [{ biome: 'ash_plain', z: [-60, -22], density: 0.6 }], verge: 'ash_plain', fauna: [{ bird: 'crow', count: 8, z: -20, r: 16 }] },
  foundry: { culture: 'stone-town', rock: 'stone', wind: 'calm', night: 0.6, bands: [], verge: null, fauna: [] },
  belltower: { culture: 'stone-town', rock: 'stone', wind: 'storm', weather: 'storm', bands: [], verge: null, fauna: [] },
  siege: { culture: 'stone-town', broad: ['oak', 'beech'], rock: 'stone', wind: 'breezy', weather: 'cloudy', weatherK: 0.4,
    bands: [{ biome: 'meadow', z: [-22, -10], density: 0.5 }], verge: 'meadow', fauna: [{ bird: 'crow', count: 6, z: -16, r: 14 }] },
  village_night: { culture: 'timber-village', broad: ['oak', 'beech', 'apple', 'birch'], rock: 'mossy_boulder', fence: 'picket', wind: 'calm', night: 1,
    bands: [{ biome: 'meadow', z: [-26, -12], density: 0.8 }, { biome: 'temperate_deciduous', z: [-90, -42], density: 0.55 }],
    verge: 'meadow', fauna: [{ critter: 'moth', count: 8, z: 3, r: 4 }, { bird: 'owl', count: 1, z: -16, r: 10 }] },
  lanternvoid: { culture: 'frontier', rock: 'obsidian_shard', wind: 'calm', bands: [], verge: null, fauna: [] },
  highlands: { culture: 'frontier', broad: ['birch'], conifer: 'pine', rock: 'boulder', fence: 'stone', wind: 'windy', weather: 'windy',
    bands: [{ biome: 'moor', z: [-40, -10], density: 0.7 }, { biome: 'hills', z: [-100, -44], density: 0.45 }],
    verge: 'moor', fauna: [{ bird: 'hawk', count: 2, z: -30, r: 30, y: 16 }] },
};

/** The low things a verge may hold in front of the road (≤ ~0.6 m: they never hide a fighter's feet). */
export const VERGE_KINDS = new Set(['flower_patch', 'grass_tuft', 'dry_grass', 'pebble', 'lichen_patch', 'shells', 'mushroom_cluster', 'pine_cone_scatter', 'bone_scatter', 'ash_patch', 'sand_ripple', 'river_stones', 'scree_patch', 'glowcap', 'mushroom_ring', 'root_mat', 'crystal_cluster', 'glow_plant']);

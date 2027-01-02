// Ship Battles and Harbor Watch: the ships one can buy, what goes on their decks, prices and the two seas.
// Lengths are in map units: 32 are one meter. Angles are measured from the bow.
import { paint, inCircle, anyOf, unitOf, dice } from './paint.js';
// places: how many weapons fit. mounts: where they stand on the model, in meters [along the deck (bow is negative), half the width there, height of the deck, height in the middle]
export const SHIPS = {
  'ship-sloop': { name: 'Sloop', price: 0, hull: 900, speed: 265, turn: 1.6, places: 2, hold: 6, r: 62, skill: 'sail', what: 'Small, quick, free', mounts: [[.7, .86, .36], [-1.5, .7, .42]] },
  'ship-merchant': { name: 'Merchant', price: 600, hull: 1500, speed: 240, turn: 1.25, places: 2, hold: 20, r: 74, skill: 'smoke', what: 'Carries three times the cargo', mounts: [[-2.3, 1.15, .68], [3, 1.05, 1.8]] },
  'ship-brig': { name: 'Brig', price: 700, hull: 1550, speed: 272, turn: 1.45, places: 3, hold: 8, r: 74, skill: 'ram', what: 'An iron ram and three weapons', mounts: [[-2.5, .84, .72], [.35, 1.06, .6], [2.6, .94, .68]] },
  'ship-galley': { name: 'Galley', price: 1200, hull: 2150, speed: 290, turn: 1.7, places: 3, hold: 8, r: 78, skill: 'board', what: 'Turns fast and boards its prey', mounts: [[-2.7, .66, .58, .78], [.9, .97, .5, .78], [2.1, .9, .54, .78]] },
  'ship-frigate': { name: 'Frigate', price: 2200, hull: 2900, speed: 268, turn: 1.3, places: 4, hold: 10, r: 88, skill: 'broadside', what: 'Fast for its size, one great broadside', mounts: [[-1.3, 1.16, .84], [1.3, 1.18, .84], [-3.7, .78, .95], [3.8, .88, 1.95]] },
  'ship-mortar': { name: 'Mortar Ship', price: 2200, hull: 2400, speed: 225, turn: 1.05, places: 4, hold: 8, r: 80, skill: 'anchor', what: 'Drops anchor and outranges everyone', mounts: [[-1.75, 1.32, .72, 1.05], [-.35, 1.34, .7], [1.7, 1.28, .74], [3, 1, .92]] },
  'ship-galleon': { name: 'Galleon', price: 3800, hull: 5200, speed: 222, turn: .95, places: 5, hold: 14, r: 100, skill: 'repair', what: 'Thick sides and a crew of carpenters', mounts: [[-1.3, 1.5, 1.07], [1.3, 1.52, 1.1], [-3.7, 1.02, 2.25], [2.7, 1.3, 2.62], [4.7, 1.04, 3.85]] },
  'ship-rocket': { name: 'Rocket Ship', price: 4400, hull: 3700, speed: 254, turn: 1.25, places: 5, hold: 10, r: 88, skill: 'salvo', what: 'Fills the sky with homing rockets', mounts: [[-1, 1.24, .73], [1.6, 1.28, .76], [-3.5, .94, .92], [2.6, 1.14, 1.88], [4, 1.04, 2.08]] },
  'ship-ironclad': { name: 'Ironclad', price: 6000, hull: 7600, speed: 212, turn: .9, places: 5, hold: 8, r: 92, skill: 'iron', what: 'Steam, iron plates, hardly any way in', mounts: [[-2.1, 1.28, .7], [-3.4, 1, .76], [3, 1.16, .72], [2, 1.3, .7, 1.45], [4, .94, .78]] },
  'ship-raven': { name: 'Night Raven', price: 9000, hull: 6300, speed: 305, turn: 1.55, places: 6, hold: 12, r: 96, skill: 'mist', legend: true, what: 'The black sails nobody sees coming', mounts: [[-1.6, 1.18, .93], [1.3, 1.24, .93], [-3.8, .88, 1.08], [-.6, 1.22, .93], [3.3, 1.02, 2.2], [4.9, .86, 3.25]] },
  'ship-dragon': { name: 'Dragon Ship', price: 9000, hull: 8800, speed: 238, turn: 1.15, places: 6, hold: 12, r: 100, skill: 'breath', legend: true, what: 'Armored from end to end, and it breathes fire', mounts: [[-1.5, 1.52, 1.08, 1.98], [.55, 1.58, 1.08, 2.02], [1.5, 1.54, 1.08, 2], [-2.6, 1.36, 1.1, 1.94], [3.2, 1.3, 1.14, 1.92], [3.9, 1.1, 1.3, 1.9]] },
};
export const SKILLS = {
  sail: { name: 'Full Sail', cd: 22, s: 5, pic: 'ta-wind', what: '+60% speed for 5 s' },
  smoke: { name: 'Smoke', cd: 24, s: 7, r: 330, pic: 'ev-fog', what: 'A cloud for 7 s. Nobody can aim into it from afar' },
  ram: { name: 'Ram', cd: 16, s: 1.3, n: 320, pic: 'rush', what: 'Shoot forward and strike the first ship: 320 damage, and it stands still for 1.5 s' },
  board: { name: 'Boarding Party', cd: 20, s: 2, n: 380, r: 340, pic: 'ev-pirates', what: 'The nearest ship within 11 m is held for 2 s, loses 380 hull and 15% of its captain’s gold, up to 300' },
  broadside: { name: 'Broadside', cd: 15, pic: 'ta-blade', what: 'Every weapon fires at once, with double damage' },
  anchor: { name: 'Drop Anchor', cd: 20, s: 9, pic: 'defense', what: 'For 9 s you stay put: +40% range and weapons load 40% faster' },
  repair: { name: 'Repair Crew', cd: 32, s: 6, pic: 'heal', what: 'Mends 36% of the hull over 6 s' },
  salvo: { name: 'Rocket Salvo', cd: 20, n: 90, shots: 12, r: 1050, pic: 'rain', what: 'Twelve rockets, 90 damage each, at every foe around' },
  iron: { name: 'Iron Shell', cd: 26, s: 6, pic: 'shield', what: 'For 6 s you take 70% less damage' },
  mist: { name: 'Night Mist', cd: 24, s: 6, pic: 'ta-shadow', what: 'Unseen for 6 s, 25% faster, and the first shots after it hit twice as hard' },
  breath: { name: 'Dragon Breath', cd: 20, s: 2.6, n: 420, r: 470, pic: 'ta-fire', what: 'Fire over the bow for 2.6 s: 420 damage a second, and it keeps burning' },
};
// arc: 'side' both beams, 'front', 'all' round, 'aft' over the stern. bld: share of the damage against towers and harbors; 0 = can't hit them
export const WEAPONS = {
  cannon: { name: 'Cannon', model: 'gun-cannon', arc: 'side', range: 640, every: 2, dmg: 62, kind: 'ball', speed: 1150, bld: .8, price: 150, what: 'Cheap, good at everything, fires to the sides' },
  swivel: { name: 'Swivel Gun', model: 'gun-swivel', arc: 'all', range: 480, every: .6, dmg: 14, kind: 'quick', bld: .5, price: 120, what: 'Never misses, all around, and blows up mines' },
  short: { name: 'Short Cannon', model: 'gun-short', arc: 'side', range: 400, every: 1.8, dmg: 104, kind: 'ball', speed: 1000, bld: 1, price: 220, what: 'Hits hard, but only up close' },
  long: { name: 'Long Gun', model: 'gun-long', arc: 'front', range: 980, every: 3.4, dmg: 150, kind: 'ball', speed: 1900, bld: .7, price: 260, what: 'Reaches far over the bow' },
  mortar: { name: 'Mortar', model: 'gun-mortar', arc: 'all', range: 1100, min: 330, every: 5, dmg: 150, kind: 'bomb', speed: 560, r: 170, bld: 2, price: 320, what: 'High shells that burst. Double damage to towers and harbors' },
  rockets: { name: 'Homing Rockets', model: 'gun-rockets', arc: 'all', range: 860, every: 4.4, dmg: 52, shots: 3, kind: 'rocket', speed: 620, bld: .7, price: 420, what: 'Three rockets that follow their target' },
  flame: { name: 'Fire Thrower', model: 'gun-flame', arc: 'front', range: 330, every: .5, dmg: 46, kind: 'flame', burn: 24, bld: .7, price: 300, what: 'Burns everything before the bow, and it keeps burning' },
  mines: { name: 'Mine Layer', model: 'gun-mines', arc: 'aft', range: 800, every: 4.5, dmg: 330, kind: 'mine', r: 150, bld: 0, price: 280, what: 'Drops mines behind you, up to 4 a level' },
  harpoon: { name: 'Harpoon', model: 'gun-harpoon', arc: 'front', range: 580, every: 5.5, dmg: 130, kind: 'hook', ships: true, bld: 0, price: 240, what: 'Pulls a ship closer and slows it by half for 2 s' },
  coil: { name: 'Storm Coil', model: 'gun-coil', arc: 'all', range: 540, every: 2.6, dmg: 74, kind: 'bolt', jumps: 3, bld: .5, price: 460, what: 'Lightning that jumps to three more' },
  frost: { name: 'Frost Gun', model: 'gun-frost', arc: 'all', range: 600, every: 2.4, dmg: 44, kind: 'ball', speed: 1000, slow: [.68, 2.2], ships: true, bld: 0, price: 300, what: 'Slows a ship by 32%' },
  torpedo: { name: 'Torpedoes', model: 'gun-torpedo', arc: 'front', range: 1050, every: 6, dmg: 380, kind: 'torpedo', speed: 430, ships: true, bld: 0, price: 480, what: 'Runs straight on. Deadly, but it can be dodged' },
  // Great weapons: two of level III and gold make one. They go on from level III
  fire: { name: 'Fire Broadside', model: 'gun-fire', arc: 'side', range: 660, every: 2, dmg: 112, kind: 'ball', speed: 1150, burn: 30, r: 90, bld: .9, of: ['cannon', 'flame'], what: 'Burning shot that sets ships alight' },
  storm: { name: 'Storm Rockets', model: 'gun-storm', arc: 'all', range: 900, every: 4.2, dmg: 84, shots: 4, kind: 'rocket', speed: 680, jumps: 1, bld: .7, of: ['rockets', 'coil'], what: 'Four rockets, and lightning leaps from each' },
  cluster: { name: 'Cluster Mortar', model: 'gun-cluster', arc: 'all', range: 1150, min: 300, every: 4.8, dmg: 160, shots: 3, kind: 'bomb', speed: 580, r: 180, bld: 1.9, of: ['mortar', 'mines'], what: 'Three shells at a time. Double damage to towers and harbors' },
  chain: { name: 'Frozen Chain', model: 'gun-chain', arc: 'all', range: 620, every: 3.6, dmg: 240, kind: 'hook', slow: [.45, 2.6], ships: true, bld: 0, of: ['harpoon', 'frost'], what: 'Pulls a ship in and freezes it half still' },
  great: { name: 'Great Gun', model: 'gun-great', arc: 'front', range: 1250, every: 3.4, dmg: 460, kind: 'ball', speed: 2400, r: 110, bld: .9, of: ['long', 'torpedo'], what: 'One shot that is heard on the other shore' },
};
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'], STEP = 1.55, powerOf = lv => STEP ** (lv - 1), GREAT = 1500, SELL = .7, TRADE_IN = .75;
// A great weapon is bought by joining two, and goes up from III to V
export const weaponPrice = (k, lv) => lv > 5 || WEAPONS[k].of && lv < 4 ? null : Math.round((WEAPONS[k].of ? 620 : WEAPONS[k].price) * 1.7 ** (lv - 1) / 10) * 10;
export const worthOfGun = (k, lv) => { let n = 0; if (WEAPONS[k].of) { n = WEAPONS[k].of.reduce((s, q) => s + worthOfGun(q, 3) / SELL, 0) + GREAT; for (let i = 4; i <= lv; i++) n += weaponPrice(k, i); } else for (let i = 1; i <= lv; i++) n += weaponPrice(k, i); return Math.round(n * SELL / 10) * 10; };
export const CARE = {
  planks: { name: 'Planks', pic: 'armor', max: 10, what: '+12% hull', cost: n => 100 + 90 * n }, gunners: { name: 'Gunners', pic: 'weapon', max: 8, what: 'Weapons load 7% faster', cost: n => 140 + 130 * n },
  sails: { name: 'Sails', pic: 'speed', max: 6, what: '+5% speed and quicker turns', cost: n => 120 + 110 * n }, crew: { name: 'Carpenters', pic: 'heal', max: 6, what: 'Mends 0.5% of the hull a second', cost: n => 130 + 130 * n }, hold: { name: 'Hold', pic: 'trade', max: 5, what: '+25% cargo', cost: n => 90 + 80 * n },
};
export const WALLS = { name: 'Harbor walls', pic: 'defense', max: 8, what: 'For everyone: harbor and towers +20% health and +25% damage, and a third mended', cost: n => 180 + 170 * n };
export const WAGE = 7, CRATE = m => 20 + 1.1 * Math.min(25, m), LANES = ['North', 'Middle', 'South'], WAVE = 32, STORM = { short: 840, normal: 1260, long: 1800 }, KRAKEN = 270, WATCH = 15;
export const capNeed = l => Math.round(70 * l ** 1.45);
// The fleets that sail by themselves, sea towers, harbors and monsters. guns: [weapon, level, share of its damage]
const sea = (from, name, hp, speed, turn, r, guns, worth, more = {}) => ({ from, name, hp, speed, turn, radius: r, worth, xp: worth, fleet: true, guns, ...more });
export const stats = {
  ...Object.fromEntries(Object.entries(SHIPS).map(([k, s]) => [k, { from: 'war-galley', name: s.name, hp: s.hull, speed: s.speed, turn: s.turn, radius: s.r, worth: 120 + s.price * .06, arm: 0 }])),
  'fleet-cutter': sea('war-galley', 'Cutter', 520, 205, 1.4, 56, [['cannon', 1, .62]], 40), 'fleet-cog': sea('war-cog', 'Cog', 980, 190, 1.1, 62, [['cannon', 1, .9], ['mortar', 1, .45]], 58), 'fleet-galleon': sea('galleon', 'War Galleon', 2600, 180, .9, 84, [['cannon', 2, 1], ['mortar', 1, .8]], 140), 'fleet-raider': sea('pirate-ship', 'Raider', 760, 255, 1.6, 60, [['short', 1, .7]], 48), 'fleet-rocket': sea('ironclad', 'Steam Gunboat', 1250, 215, 1.2, 66, [['rockets', 1, .8]], 80), 'fleet-iron': sea('destroyer', 'Iron Cruiser', 4200, 190, .9, 84, [['long', 2, 1], ['cannon', 2, 1]], 200), 'fleet-fire': sea('fishing-boat', 'Fire Boat', 420, 300, 1.8, 44, [], 40, { burst: 420 }),
  'boss-pirate': sea('pirate-ship', 'The Red Captain', 9000, 215, 1.2, 130, [['cannon', 3, 1], ['short', 3, .8], ['rockets', 2, 1]], 900, { boss: true, big: 1.8 }), 'boss-iron': sea('battleship', 'The Iron Fortress', 26000, 140, .6, 180, [['cannon', 4, 1], ['mortar', 4, .8], ['rockets', 4, .8], ['coil', 3, 1]], 2500, { boss: true, big: 1.6 }),
  kraken: sea('sea-serpent', 'Kraken', 9000, 150, 2, 130, [['arms', 1, 1], ['ink', 1, 1]], 700, { boss: true, beast: true }), 'sea-serpent': { name: 'Sea Serpent', hp: 1100, speed: 230, turn: 2.4, radius: 56, worth: 95, xp: 95, guns: [['spit', 1, 1]], beast: true },
  'sea-mine': { from: 'war-galley', name: 'Mine', hp: 60, speed: 0, turn: 1, radius: 20, worth: 3, xp: 0 },
  'sea-tower': { from: 'cannon-tower', name: 'Sea Tower', hp: 2700, arm: 15, worth: 260, xp: 260, guns: [['tower', 1, 1]] }, 'sea-harbor': { from: 'harbour-stone', name: 'Harbor', hp: 7200, arm: 15, worth: 500, xp: 500, guns: [['tower', 1, .7]] }, 'sea-port': { from: 'harbour', name: 'Trading Port', hp: 9999 },
};
// Weapons only the computer's own have
export const OWN = { arms: { arc: 'all', range: 300, every: 2.2, dmg: 210, kind: 'slam', r: 230, bld: 1 }, ink: { arc: 'all', range: 760, every: 5, dmg: 90, kind: 'bomb', speed: 620, r: 200, slow: [.55, 3], bld: 1 }, spit: { arc: 'all', range: 430, every: 1.8, dmg: 62, kind: 'ball', speed: 900, bld: .5 }, tower: { arc: 'all', range: 860, every: 1.7, dmg: 105, kind: 'ball', speed: 1500, r: 70, bld: 1 } };
export const gunOf = k => WEAPONS[k] ?? OWN[k];

const BIOMES = ['jungle', 'green', 'savanna', 'autumn', 'snow', 'green'];
const islands = (pads, woods) => ({ open: anyOf(...pads.map(p => inCircle(...p))), rim: (x, y) => woods.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + Math.sin(x * 1.7 + y * .9) * .5) ? 'wood' : 'water' });
const PROPS = () => ({ crates: [], brazier: [], 'keep-banner': [], 'village-hut-a': [], 'village-hut-b': [], well: [], 'flag-post': [] });   // a few homes behind every harbor
// Two harbors on each side, three lanes between them, two trading ports, a deep middle where the Kraken comes up
export function seaLand(g, seed) {
  const n = 96, U = unitOf(n), rnd = dice(seed), X = (t, x) => t ? n - x : x, pads = [], woods = [], props = PROPS(), plan = { kind: 'sea', sides: [], ports: [[48, 6.5, 1], [48, 89.5, -1]].map(([x, y]) => [U(x), U(y)]), lairs: [[U(48), U(33)], [U(48), U(63)]], deep: [U(48), U(48)], lanes: [] }, P = p => p.map(U), jig = () => (rnd() - .5) * 3;
  const towers = [[37, 23, 0], [25.5, 27, 0], [36, 52, 1], [25, 44, 1], [37, 73, 2], [25.5, 69, 2]], spare = [[30 + jig(), 36 + jig(), 2.6 + rnd()], [30 + jig(), 60 + jig(), 2.6 + rnd()], [22 + jig(), 9 + jig() * .6, 3.4 + rnd()], [22 + jig(), 87 + jig() * .6, 3.4 + rnd()], [41 + jig() * .5, 38 + jig() * .5, 1.5], [41 + jig() * .5, 59.5 + jig() * .5, 1.5]];
  for (const t of [0, 1]) {
    const S = { home: P([X(t, 17), 48]), face: t ? Math.PI : 0, harbors: [[X(t, 9), 30], [X(t, 9), 66]].map(P), towers: towers.map(([x, y, l]) => [...P([X(t, x), y]), l]) }; plan.sides.push(S); for (const y of [30, 66]) { pads.push([X(t, 8), y, 4.6], [X(t, 5), y + 3, 3.6]); props.crates.push([X(t, 6.5), y - 2.5, rnd() * 3, 1, 1], [X(t, 7.5), y + 3, rnd() * 3, 1, 1]); for (const s of [-1, 1]) props.brazier.push([X(t, 11), y + s * 2.8, 0, 1, 1]); const w = t ? Math.PI / 2 : -Math.PI / 2; props['village-hut-a'].push([X(t, 5.6), y - .4, w, 1.15, 1]); props['village-hut-b'].push([X(t, 4.7), y + 2.6, w + .5, 1.1, 1], [X(t, 6.2), y + 3, w - .4, 1, 1]); } pads.push([X(t, 6), 48, 3.4]); props['keep-banner'].push([X(t, 8), 47, 0, 1, 1], [X(t, 8), 49, 0, 1, 1]); for (const [x, y] of towers) pads.push([X(t, x), y, 1.9]); for (const [x, y, r] of spare) woods.push([X(t, x), y, r]); woods.push([X(t, 4), 20, 3.4], [X(t, 4), 76, 3.4], [X(t, 3.5), 42, 2.6], [X(t, 3.5), 54, 2.6]);
  }
  for (const [x, y, s] of [[48, 6.5, 1], [48, 89.5, -1]]) { pads.push([x, y - s, 4.2], [x - 3, y - s * 2, 3], [x + 3, y - s * 2, 3]); props.crates.push([x - 3, y - s, 1, 1, 1], [x + 3, y - s, 2, 1, 1]); woods.push([x - 7, y - s * 3, 2.6], [x + 7, y - s * 3, 2.6]); }
  plan.lanes = [[[17, 27], [31, 18.5], [48, 17], [65, 18.5], [79, 27]], [[19, 48], [33, 47.5], [48, 48], [63, 47.5], [77, 48]], [[17, 69], [31, 77.5], [48, 79], [65, 77.5], [79, 69]]].map(l => l.map(P));
  return paint({ name: 'Ship Battles', seed, n, biome: BIOMES[Math.floor(rnd() * 6)], ...islands(pads, woods), rough: .7, props, mode: plan });
}
// One harbor in the middle of the sea, four towers round it, trading ports in two corners
export function watchLand(g, seed) {
  const n = 96, U = unitOf(n), rnd = dice(seed), P = p => p.map(U), pads = [[48, 47, 5], [45.5, 45, 4], [50.5, 45, 4]], woods = [[43, 41.5, 2.6], [53, 41.5, 2.6]], props = PROPS(), ports = [[13, 20], [83, 76]], towers = [[37, 39], [59, 39], [37, 59], [59, 59]]; for (const [x, y] of ports) pads.push([x, y, 3.8]); for (const [x, y] of towers) pads.push([x, y, 1.9]); for (let k = 0, guard = 0; k < 11 && guard < 200; guard++) { const a = rnd() * 6.283, d = 23 + rnd() * 17, x = 48 + Math.cos(a) * d, y = 48 + Math.sin(a) * d, r = 1.6 + rnd() * 2.2; if ([...ports, ...woods].some(([p, q]) => Math.hypot(p - x, q - y) < 11)) continue; woods.push([x, y, r]); k++; }
  props['village-hut-a'].push([44, 46.2, .5, 1.2, 1], [52.2, 46, -.6, 1.2, 1], [47, 43.2, .1, 1.1, 1]); props['village-hut-b'].push([45, 43.9, .3, 1.15, 1], [50.9, 43.6, -.3, 1.15, 1], [44.4, 48.2, .9, 1.05, 1], [51.9, 48.4, -.9, 1.05, 1]); props.well.push([48.8, 44.7, 0, 1.1, 1]); props['flag-post'].push([46.2, 46.4, 0, 1, 1], [49.9, 46.4, 0, 1, 1]); props.crates.push([45.3, 47.6, 1, 1, 1], [50.8, 47.7, 2, 1, 1], [50.2, 48.4, .4, .8, 1]); props['keep-banner'].push([45.5, 49, 0, 1, 1], [50.5, 49, 0, 1, 1]); props.brazier.push([44.5, 48, 0, 1, 1], [51.5, 48, 0, 1, 1]);
  return paint({ name: 'Harbor Watch', seed, n, biome: BIOMES[Math.floor(rnd() * 6)], ...islands(pads, woods), rough: .7, props, mode: { kind: 'watch', sides: [{ home: P([48, 55]), face: Math.PI / 2, harbors: [P([48, 48.5])], towers: towers.map(p => [...P(p), 0]) }], ports: ports.map(P), lairs: [], deep: P([48, 75]), lanes: [] } });
}
const on = (t, a, b) => [t, [['on', a], ['off', b]], 'on'], EXTRA = { arcs: on('Weapons fire', 'Where they point', 'All around'), trade: on('Cargo trade', 'On', 'Off'), great: on('Great weapons', 'On', 'Off') };
const how = [['speed', 'Point where to sail. Your weapons fire by themselves'], ['weapon', 'Cannons fire to the sides, long guns and torpedoes over the bow'], ['trade', 'Sail from your harbor to a trading port: cargo is gold'], ['ta-blade', 'Buy weapons, then bigger ships. You can do it anywhere, at any time']];
export const SHIP_GAMES = {
  ships: { name: 'Ship Battles', pitch: 'Buy ships, load them with cannons and rockets, and sink both enemy harbors.', long: '12 to 21 min', who: '2 sides, up to 6 a side', hero: false, pic: 'speed', teams: () => 2, size: g => +g.size, land: seaLand, stats, rule: {}, opts: { size: ['Captains a side', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], '3'], length: ['Storm breaks harbors after', [['short', '14 min'], ['normal', '21 min'], ['long', '30 min']], 'normal'], beasts: on('Sea monsters', 'On', 'Off'), ...EXTRA }, how: [...how, ['defense', 'Sink both enemy harbors to win']] },
  watch: { name: 'Harbor Watch', pitch: 'One harbor, one crew of captains, and every pirate fleet on the sea. Hold out together.', long: '15 to 20 min', who: '1 to 12 together', hero: false, pic: 'defense', teams: () => 1, size: g => +g.size, land: watchLand, stats, rule: {}, opts: { size: ['Captains', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6'], ['8', '8'], ['12', '12']], '3'], danger: ['The enemy', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'normal'], until: ['Play until', [['last', 'Wave 15 is sunk'], ['endless', 'The harbor falls']], 'last'], ...EXTRA }, how: [...how, ['defense', 'Fleets come from the side marked on the map. Don’t let the harbor fall']] },
};

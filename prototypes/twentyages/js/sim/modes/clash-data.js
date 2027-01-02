// Castle Clash (houses that send soldiers by themselves) and Tug of War (soldiers that push a war cart): prices, soldiers, lands.
import { paint, inBox, inCircle, inLine, anyOf, alongLine, unitOf, dice } from './paint.js';
const RIDERS = 'heavy-cavalier';
// house: what stands on your plot; every: seconds between two soldiers; cost; what: words on the card. Soldiers are the same in both games
export const KINDS = {
  sword: { name: 'Swordsman', unit: 'swordsman', house: 'wooden-barracks', hall: 'Barracks', cost: 100, every: 20, what: 'Steady in front. Cheap' },
  bow: { name: 'Archer', unit: 'archer', house: 'archery-range', hall: 'Archery Range', cost: 120, every: 21, what: 'Shoots 10 m, flyers too' },
  pike: { name: 'Pikeman', unit: 'pikeman', house: 'training-grounds', hall: 'Training Grounds', cost: 130, every: 21, what: 'Three times the damage to riders and giants' },
  troll: { name: 'Troll', unit: 'troll-berserker', house: 'village-hut-a', hall: 'Troll Hut', cost: 180, every: 27, what: 'Throws from 6 m and heals by itself' },
  priest: { name: 'Priest', unit: 'light-priest', house: 'temple', hall: 'Temple', cost: 190, every: 31, what: 'Heals the soldiers around' },
  rider: { name: 'Rider', unit: RIDERS, house: 'stables', hall: 'Stables', cost: 210, every: 28, what: 'Fast and tough. Runs down archers and wizards' },
  wizard: { name: 'Wizard', unit: 'rebel-wizard', house: 'library', hall: 'Library', cost: 300, every: 31, what: 'Blasts whole groups, flyers too' },
  siege: { name: 'Catapult', unit: 'catapult', house: 'siege-workshop', hall: 'Siege Workshop', cost: 280, every: 40, what: 'Breaks castle and towers from afar' },
  dragon: { name: 'Young Dragon', unit: 'dragon-whelp', house: 'lair', hall: 'Dragon Nest', cost: 360, every: 42, what: 'Flies. Only archers, wizards, trolls and dragons can hit it' },
  giant: { name: 'Fire Giant', unit: 'guardian-of-hell', house: 'rift', hall: 'Fire Rift', cost: 620, every: 62, what: 'A wall of fire and stone' },
};
export const MINE = { name: 'Gold Mine', house: 'gold-mine', cost: 150, pay: 13, max: 4, what: 'No soldiers, but +13 income' };
export const PAYDAY = 10, WAGE = 22, BACK = .036, START = 320, PLOTS = 14, SELL = .75, LEVEL_UP = .55, CRUMBLE = { short: 720, normal: 1200, long: 1800 }, STRIKE = { first: 90, every: 150, r: 430, dmg: 420, name: 'Meteor strike', what: 'Meteors fall where you point: 420 damage to every enemy soldier within 13 m, more as the match goes on' };
export const levelCost = (cost, lv) => Math.round(cost * (.7 + .6 * lv) / 10) * 10;            // from level lv to the next
export const MAXLV = 3;
const stats = {
  swordsman: { name: 'Swordsman', hp: 350, dmg: [15, 20], cd: 1, arm: 8, speed: 215, worth: 7 }, archer: { hp: 160, dmg: [20, 26], cd: 1.3, range: 310, type: 'pierce', armor: 'small', speed: 215, worth: 8, hits: 'all' },
  pikeman: { name: 'Pikeman', hp: 360, dmg: [16, 21], cd: 1.1, range: 70, arm: 4, speed: 210, worth: 9, versus: ['heavy-cavalier|guardian-of-hell', 3] }, 'troll-berserker': { name: 'Troll', hp: 400, dmg: [26, 34], cd: 1.2, range: 200, arm: 2, regen: 6, speed: 215, worth: 12, hits: 'all' },
  'light-priest': { name: 'Priest', hp: 220, dmg: [14, 20], cd: 1.6, range: 270, type: 'magic', armor: 'small', speed: 210, worth: 13, mana: 60, gift: { heal: [45, 420, .25, 2] } }, [RIDERS]: { name: 'Rider', hp: 760, dmg: [42, 54], cd: 1.2, arm: 10, armor: 'large', speed: 290, worth: 15 },
  'rebel-wizard': { name: 'Wizard', hp: 210, dmg: [50, 64], cd: 1.9, range: 360, type: 'magic', kind: 'missile', armor: 'small', speed: 205, worth: 17, hits: 'all', splash: [50, 90, 130] }, catapult: { name: 'Catapult', hp: 320, dmg: [80, 105], cd: 3.4, range: 640, type: 'siege', kind: 'artillery', armor: 'large', speed: 170, worth: 19, hits: 'ground', splash: [60, 110, 160] },
  'dragon-whelp': { name: 'Young Dragon', hp: 740, dmg: [40, 54], cd: 1.4, range: 240, type: 'magic', armor: 'large', speed: 230, worth: 25, hits: 'all' }, 'guardian-of-hell': { name: 'Fire Giant', hp: 2600, dmg: [105, 135], cd: 1.5, arm: 18, armor: 'large', range: 90, speed: 180, worth: 45, splash: [60, 90, 120], radius: 40 },
  'steel-town-hall': { name: 'Castle', hp: 16000, arm: 25, worth: 0, dmg: [60, 80], cd: .9, range: 520, type: 'normal', hits: 'all' }, 'guard-tower': { name: 'Castle Tower', hp: 5200, arm: 25, dmg: [70, 95], cd: .9, range: 600, type: 'normal', worth: 60, hits: 'all' },
  ...Object.fromEntries(Object.entries(KINDS).map(([k, K]) => ['h-' + k, { from: K.house, name: K.hall, hp: 9999, cells: 4, kindOf: k }])), 'h-mine': { from: MINE.house, name: MINE.name, hp: 9999, cells: 4 }, 'war-cart': { from: 'settler-wagon', name: 'War Cart', hp: 9999, radius: 60, speed: 100 },
};
const size = g => +g.size, BIOMES = ['green', 'autumn', 'savanna', 'snow', 'jungle', 'desert'];
// What an old battle road looks like: lamps and columns beside it, and what was left behind on the fields. Nothing here stands in the way
function dress(props, rnd, from, to, at, near, far) {
  const put = (id, ...p) => (props[id] ??= []).push(p), side = () => rnd() < .5 ? -1 : 1; props['ruin-arch'] ??= [];
  for (let x = from; x <= to; x += 6) for (const s of [-1, 1]) put(Math.round((x - from) / 6) % 2 ? 'ruin-column' : 'brazier', x, at(x) + s * near, 0, 1, 0);
  for (let x = from; x < to; x += .8) { const y = at(x) + side() * (near + .5 + rnd() * (far - near - .5)), r = rnd(); put(r < .2 ? 'bones' : r < .34 ? 'fallen-log' : r < .46 ? 'camp-fence' : r < .55 ? 'camp-cart' : r < .65 ? 'keep-spikes' : r < .8 ? 'bush' : 'flowers', x, y, rnd() * 6.28, .8 + rnd() * .4, 0); }
}
// Two castles on one broad road; behind each castle a plot for every player of that side
export function clashLand(g, seed) {
  const S = size(g), n = 96, mid = n / 2, U = unitOf(n), rnd = dice(seed), props = { brazier: [], 'keep-banner': [], 'ruin-column': [] }, H = 9, plots = [], sides = [], F = S === 1 ? 7 : 8.5;
  for (const t of [0, 1]) { const m = x => t ? n - x : x, ps = Array.from({ length: S }, (_, i) => { const c = mid + (i - (S - 1) / 2) * H, a = m(6), b = m(18); return [Math.min(a, b), c - H / 2 + .6, Math.max(a, b), c + H / 2 - .6]; }); plots.push(...ps.map(p => ({ team: t, box: p.map(U) }))); sides.push({ castle: [U(m(22)), U(mid)], gate: [U(m(25.5)), U(mid)], towers: [[U(m(27)), U(mid - 5)], [U(m(27)), U(mid + 5)]], face: t ? Math.PI : 0 }); for (const s of [-1, 1]) { props.brazier.push([m(24.5), mid + s * 2.6, 0, 1, 1]); props['keep-banner'].push([m(25), mid + s * 4, 0, 1, 1]); } for (const p of ps) for (const y of [p[1], p[3]]) props['ruin-column'].push([p[2] * (1 - t) + p[0] * t + (t ? -.9 : .9), y, 0, .7, 1]); }
  dress(props, rnd, 30, n - 30, () => mid, 3, F - 1.2); props['ruin-arch'].push([mid, mid - 3.1, Math.PI / 2, 1, 0], [mid, mid + 3.1, Math.PI / 2, 1, 0]);
  const boxes = plots.map(p => p.box.map(v => (v + n * 64) / 128)), road = (x, y) => Math.max(Math.abs(y - mid) - 2.2, 22 - x, x - (n - 22)), tall = S * H / 2, open = anyOf(inBox(26, mid - F, n - 26, mid + F), inBox(18, mid - Math.max(6, tall), 29, mid + Math.max(6, tall)), inBox(n - 29, mid - Math.max(6, tall), n - 18, mid + Math.max(6, tall)), ...boxes.map(b => inBox(b[0] - .8, b[1] - .6, b[2] + .8, b[3] + .6))), on = (x, y) => boxes.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  return paint({ name: 'Castle Clash', seed, n, biome: BIOMES[Math.floor(rnd() * 6)], open, rough: .3, rim: (x, y) => Math.sin(x * .2 + seed) + Math.cos(y * .2) > 0 ? 'wood' : 'cliff', road, paved: anyOf(...sides.map((_, t) => inCircle(t ? n - 22 : 22, mid, 3.2))), build: on, spare: on, props, mode: { kind: 'clash', plots, sides } });
}
// One road with bends; the war cart stands in the middle of it
export function tugLand(g, seed) {
  const n = 80, mid = n / 2, U = unitOf(n), rnd = dice(seed), k = rnd() < .5 ? -1 : 1, bend = [[8, mid], [22, mid], [32, mid + 7 * k], [48, mid - 7 * k], [58, mid], [72, mid]], props = { 'keep-banner': [], brazier: [], 'ruin-column': [] }, way = []; for (let i = 0; i < bend.length - 1; i++) { const [a, b] = bend[i], [c, d] = bend[i + 1]; for (let s = 0; s < 8; s++) { const q = s / 8, e = q * q * (3 - 2 * q); way.push([a + (c - a) * q, b + (d - b) * e]); } } way.push(bend.at(-1)); const road = (x, y) => alongLine(way, x, y).d - 2.1;
  for (const t of [0, 1]) { const x = t ? n - 11 : 11; for (const s of [-1, 1]) { props['keep-banner'].push([x, mid + s * 3.4, 0, 1, 1]); props.brazier.push([x + (t ? -2 : 2), mid + s * 3.4, 0, 1, 1]); } } const yAt = x => { let i = 1; while (i < way.length - 1 && way[i][0] < x) i++; const [a, b] = way[i - 1], [c, d] = way[i]; return b + (d - b) * (x - a) / (c - a); }; dress(props, rnd, 14, n - 14, yAt, 3, 4.9); for (const q of [.25, .5, .75]) { const p = way[Math.round(q * (way.length - 1))]; for (const s of [-1, 1]) props['ruin-column'].push([p[0], p[1] + s * 3, 0, 1, 1]); }
  return paint({ name: 'Tug of War', seed, n, biome: BIOMES[Math.floor(rnd() * 6)], open: anyOf(inLine(way, 5.2), inCircle(8, mid, 6.5), inCircle(n - 8, mid, 6.5)), rough: .5, rim: (x, y) => Math.sin(x * .2 + seed) + Math.cos(y * .2) > 0 ? 'wood' : 'cliff', road, paved: anyOf(inCircle(7, mid, 3.5), inCircle(n - 7, mid, 3.5)), props, mode: { kind: 'tug', way: way.map(p => p.map(U)), sides: [0, 1].map(t => ({ castle: [U(t ? n - 6 : 6), U(mid)], gate: [U(t ? n - 9.5 : 9.5), U(mid)], face: t ? Math.PI : 0 })) } });
}
const sizes = ['Players a side', [['1', '1'], ['2', '2'], ['3', '3']], '1'];
export const CLASH = {
  name: 'Castle Clash', pitch: 'Build houses on your plot. Each one sends soldiers by itself. The side with the better mix breaks the other castle.', long: '12 to 20 min', who: '1 to 3 a side', pic: 'builder', teams: () => 2, size, land: clashLand, stats, rule: {}, opts: { size: sizes, length: ['Castles crumble after', [['short', '12 min'], ['normal', '20 min'], ['long', '30 min']], 'normal'] },
  how: [['builder', 'Pick a house and place it on your plot'], ['infantry', 'Its soldiers come and march by themselves, over and over'], ['ev-goldRush', 'Every house raises what you are paid every 10 s'], ['vision', 'Look at what they build, and answer it: pikes stop riders, archers stop dragons'], ['ev-meteors', 'In trouble? Call a meteor strike']],
};
export const TUG = {
  name: 'Tug of War', pitch: 'One road, one war cart. Your soldiers push it to the enemy’s gate, and theirs push back.', long: '6 to 18 min', who: '1 to 3 a side', pic: 'rush', teams: () => 2, size, land: tugLand, stats, rule: {}, opts: { size: sizes, pace: ['Waves', [['quick', 'Every 16 s'], ['normal', 'Every 22 s']], 'normal'] },
  how: [['infantry', 'Buy soldiers. They come again with every wave, for the rest of the match'], ['rush', 'More of yours than theirs around the war cart pushes it on'], ['defense', 'Push it to the enemy’s gate to win'], ['ev-goldRush', 'You are paid every 10 s. Behind? You are paid more'], ['ev-meteors', 'In trouble? Call a meteor strike']],
};
// Tug of War: one soldier in every wave costs what a house for him would be worth
export const TUGEND = 1080, TUGWAVE = { quick: 16, normal: 22 }, TUGCAP = { 1: 30, 2: 18, 3: 13 }, tugCost = k => Math.round(KINDS[k].cost * KINDS[k].every / 22 / 10) * 10;
export const UPS = { blades: { name: 'Blades', pic: 'weapon', max: 20, what: '+12% damage for all your soldiers', cost: n => 120 + 80 * n + 14 * n * n }, mail: { name: 'Mail', pic: 'armor', max: 20, what: '+12% health for all your soldiers', cost: n => 120 + 80 * n + 14 * n * n } };
// Computer players: pay (easy ones earn less), seconds between two looks at the shop, how wrong they judge, mines and after how many houses, upgrades, seconds before they use a strike
export const SKILL = { easy: { pay: .8, think: 8, noise: 2.2, mines: 1, first: 3, ups: .1, wait: 60 }, normal: { pay: 1, think: 3, noise: 1.4, mines: 2, first: 3, ups: .12, wait: 20 }, hard: { pay: 1, think: 1.5, noise: .1, mines: 2, first: 3, ups: .12, wait: 0 } };

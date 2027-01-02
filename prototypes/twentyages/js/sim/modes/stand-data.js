// Last Stand: heroes round a king, waves from four roads, bosses, gifts to choose from, guards to hire, and the land.
import { paint, inCircle, inLine, anyOf, alongLine, unitOf, dice } from './paint.js';
export const FIRST = 20, REST = 20, LATEST = 100, START = 120, RING = 700, HORN = 40, DIRS = ['north', 'east', 'south', 'west'];
// hp and hit are shares of what one plain creature of that wave has; n: how many come for each step of the wave's size
const F = (name, from, o = {}) => ({ name, from, hp: 1, hit: 1, n: 9, speed: 180, r: 22, cd: 1.3, ...o });
export const FOES = {
  's-spider': F('Spiderlings', 'young-spider', { one: 'Spiderling', hp: .42, hit: .5, n: 16, speed: 220, r: 18, what: 'Many and quick' }),
  's-beetle': F('Beetles', 'beetle', { one: 'Beetle', r: 24, what: 'Plain and steady' }),
  's-stalker': F('Stalkers', 'stalker', { one: 'Stalker', hp: .75, hit: 1.1, speed: 285, r: 20, run: true, what: 'Run past you, straight at the king' }),
  's-thrower': F('Stone Throwers', 'stone-thrower', { one: 'Stone Thrower', hp: .75, hit: 1.1, n: 8, range: 300, r: 20, what: 'Throw from 9 m' }),
  's-crusher': F('Shield Bearers', 'rebel-crusher', { one: 'Shield Bearer', hp: 1.3, hit: 1.1, n: 7, speed: 155, arm: 40, r: 24, what: 'Heavy armor. Spells go through' }),
  's-whelp': F('Young Dragons', 'dragon-whelp', { one: 'Young Dragon', hp: .85, n: 8, range: 230, type: 'magic', fly: true, r: 24, what: 'They fly over everything' }),
  's-fire': F('Fire Beetles', 'beetle-overlord', { one: 'Fire Beetle', hp: .9, hit: .7, n: 8, speed: 200, r: 26, burst: 2.6, big: -.5, what: 'Burst when they die. Keep away' }),
  's-shaman': F('Shamans', 'rebel-shaman', { one: 'Shaman', hp: .9, hit: .6, n: 4, range: 260, type: 'magic', r: 20, heals: true, what: 'Heal the others. Kill them first' }),
  's-troll': F('Trolls', 'troll-berserker', { one: 'Troll', hp: 2, hit: 1.5, n: 5, regen: .012, r: 24, what: 'Tough, and they heal by themselves' }),
  's-wraith': F('Wraiths', 'wraith', { one: 'Wraith', speed: 215, hit: 1.1, gift: { dodge: .3 }, r: 20, what: 'Dodge three hits in ten' }),
  's-rider': F('Dark Riders', 'rebel-fel-raider', { one: 'Dark Rider', hp: 1.3, hit: 1.3, n: 7, speed: 290, r: 26, what: 'Fast and tough' }),
};
// moves: what a boss does. slam: a circle under a hero; rain: several; brood: little ones come to help
export const BOSSES = {
  'b-queen': F('Spider Queen', 'spider-queen', { hp: 26, hit: 3.4, speed: 130, r: 46, big: .8, moves: ['slam', 'brood'], brood: 's-spider', what: 'A boss. Slams the ground and calls spiderlings' }),
  'b-lord': F('Night Lord', 'night-lord', { hp: 24, hit: 3.5, speed: 140, r: 36, big: .9, moves: ['slam', 'slam', 'brood'], brood: 's-wraith', what: 'A boss. Slams the ground and calls wraiths' }),
  'b-dragon': F('Huge Dragon', 'huge-dragon', { hp: 28, hit: 3.4, speed: 135, r: 50, big: .4, range: 280, type: 'magic', fly: true, moves: ['rain'], what: 'A boss that flies and rains fire' }),
  'b-devil': F('The Devil', 'devil', { hp: 42, hit: 4.6, speed: 130, r: 50, big: 1, moves: ['rain', 'slam', 'brood'], brood: 's-fire', what: 'The last boss. Knows every trick' }),
};
export const ALL = { ...FOES, ...BOSSES };
const MIX = [['spider'], ['beetle'], ['beetle', 'thrower'], ['stalker', 'spider'], 0, ['crusher', 'thrower'], ['whelp', 'beetle'], ['fire', 'spider'], ['troll', 'shaman'], 0, ['wraith', 'stalker'], ['crusher', 'shaman'], ['whelp', 'fire'], ['rider', 'thrower'], 0, ['troll', 'fire'], ['rider', 'wraith'], ['whelp', 'crusher'], ['rider', 'troll', 'shaman'], 0], LORDS = ['b-queen', 'b-lord', 'b-dragon', 'b-devil'];
// What comes in wave n: [[kind, share of its numbers]]; the last wave of a match is always The Devil
export function waveOf(n, last) { const m = MIX[(n - 1) % MIX.length]; if (n === last || !m) { const b = n === last ? 'b-devil' : LORDS[(n / 5 - 1) % 4]; return [[b, 1], [n > 10 ? 's-stalker' : 's-beetle', .45]]; } return m.map((k, i) => ['s-' + k, k === 'shaman' ? 1 : m.length === 1 ? 1 : i ? .45 : .7]); }
export const isBoss = k => k in BOSSES, gatesOf = (n, size) => n < 3 ? 1 : Math.min(4, (size > 3 ? 2 : 1) + (n > 7 ? 1 : 0) + (n > 15 ? 1 : 0));
export const LEVEL = { easy: .72, normal: 1, hard: 1.5 }, hpAt = n => (54 * 1.17 ** (n - 1) + 14 * n) * (n > 20 ? 1.05 ** (n - 20) : 1), hitAt = n => (6 * 1.115 ** (n - 1) + .7 * n) * (n > 20 ? 1.04 ** (n - 20) : 1), goldAt = n => 62 + 15 * n, xpAt = n => 130 + 52 * n;
// Gifts: one of three, after the first wave and then after every second. Three times each at most
export const GIFTS = {
  might: { name: 'Might', pic: 'ta-blade', what: 'You hit 18% harder' }, vigor: { name: 'Vigor', pic: 'ta-vigor', what: '22% more health' }, quick: { name: 'Quick hands', pic: 'speed', what: 'You strike 16% faster' }, swift: { name: 'Swift feet', pic: 'wind', what: 'You walk 10% faster' },
  skin: { name: 'Iron skin', pic: 'ta-stone', what: '+10 armor' }, mending: { name: 'Mending', pic: 'ta-mend', what: 'Heal 0.8% of your health every second' }, drain: { name: 'Blood drinker', pic: 'ta-leech', what: 'Hits heal you by 5% of their damage' }, well: { name: 'Deep well', pic: 'orbs', what: '30% more mana, and it comes back faster' },
  burst: { name: 'Chain burst', pic: 'nova', what: 'Foes you kill burst: 10% of their health to all around' }, finish: { name: 'Finisher', pic: 'ta-giant', what: 'Foes under 8% health die at your hit. Not bosses' }, thorns: { name: 'Thorns', pic: 'ta-thorns', what: 'Who hits you takes 30% of it back' }, purse: { name: 'Full purse', pic: 'ta-loot', what: '12% more gold' }, oath: { name: 'Oath to the king', pic: 'ta-guard', what: 'The king takes 7% less damage' }, second: { name: 'Quick return', pic: 'ta-second', what: 'You return 25% sooner when you fall' },
};
GIFTS.oath.pic = 'defense';
export const GUARDS = { 'g-spear': { name: 'Spear Guard', cost: 110, what: 'Steady in front of the king' }, 'g-bow': { name: 'Crossbow Guard', cost: 150, what: 'Shoots 11 m, flyers too' }, 'g-priest': { name: 'Priest', cost: 210, what: 'Heals the king, guards and heroes near him' }, 'g-knight': { name: 'Royal Knight', cost: 420, what: 'The best blade in the land' } };
export const UPS = { king: { name: 'The king’s armor', pic: 'armor', max: 10, what: '+20% health for the king, and he is healed by that much', cost: n => 110 + 90 * n }, train: { name: 'Guard training', pic: 'infantry', max: 10, what: '+18% health and damage for all guards', cost: n => 130 + 100 * n } };
export const guardsFor = size => size < 3 ? 5 : size < 5 ? 4 : 3, KING = 3200;
const stats = Object.fromEntries(Object.entries(ALL).map(([k, c]) => [k, { from: c.from, name: c.one ?? c.name, hp: 100, dmg: [9, 11], cd: c.cd, range: c.range ?? 42, type: c.type ?? 'normal', speed: c.speed, radius: c.r, arm: c.arm ?? 0, armor: 'medium', acquire: c.run ? 90 : c.range ? 420 : 340, gift: { ...c.gift, ...(c.heals && { heal: [.06, 300, .25, 0] }) }, worth: 1, xp: 1, air: false }]));
Object.assign(stats, {
  king: { name: 'The King', hp: KING, dmg: [34, 44], cd: 1.2, arm: 8, speed: 170, armor: 'large', radius: 24, acquire: 160 },
  'g-spear': { from: 'pikeman', name: 'Spear Guard', hp: 420, dmg: [20, 26], cd: 1.1, range: 70, arm: 8, speed: 220 }, 'g-bow': { from: 'crossbowman', name: 'Crossbow Guard', hp: 240, dmg: [30, 38], cd: 1.5, range: 360, type: 'pierce', armor: 'small', speed: 220 },
  'g-priest': { from: 'light-priest', name: 'Priest', hp: 260, dmg: [12, 18], cd: 1.6, range: 260, type: 'magic', armor: 'small', speed: 220, mana: 80, gift: { heal: [34, 420, .25, 2] } }, 'g-knight': { from: 'grand-master-swordsman', name: 'Royal Knight', hp: 1050, dmg: [52, 68], cd: 1, arm: 16, speed: 230, gift: { crit: [15, 2] } },
});
// A round yard with the king in the middle and a winding road from each side of the world
export function land(g, seed) {
  const n = 64, mid = 32, U = unitOf(n), rnd = dice(seed), R = 11, roads = [], gates = [], props = { 'keep-brazier': [], 'keep-banner': [], 'keep-statue': [], 'ruin-column': [], 'keep-tower': [] };
  for (let i = 0; i < 4; i++) { const a = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][i], x = Math.cos(a), y = Math.sin(a), at = (f, s) => [mid + x * f - y * s, mid + y * f + x * s], b = (rnd() - .5) * 6; roads.push([at(0, 0), at(11, 0), at(18, b), at(26.5, b * .3)]); gates.push(at(26, b * .3)); for (const s of [-1, 1]) { props['keep-brazier'].push([...at(10.6, s * 3.4), 0, 1, 1]); props['keep-banner'].push([...at(11.4, s * 4.4), a + Math.PI / 2, 1, 1]); props['ruin-column'].push([...at(18, b + s * 3.2), 0, 1, 1]); } }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; props['keep-statue'].push([mid + Math.cos(a) * 6.6, mid + Math.sin(a) * 6.6, a + Math.PI, 1, 2]); props['keep-tower'].push([mid + Math.cos(a) * 11.2, mid + Math.sin(a) * 11.2, 0, 1, 4]); props['keep-brazier'].push([mid + Math.cos(a) * 4.3, mid + Math.sin(a) * 4.3, 0, .8, 1]); props['keep-banner'].push([mid + Math.cos(a) * 2.1, mid + Math.sin(a) * 2.1, a + Math.PI / 2, .85, 0]); for (const s of [-.34, .34]) props['ruin-column'].push([mid + Math.cos(a + s) * 10, mid + Math.sin(a + s) * 10, 0, 1, 1]); }
  const open = anyOf(inCircle(mid, mid, R), ...roads.map(w => inLine(w, 3.3)), ...gates.map(p => inCircle(p[0], p[1], 3.6))), biome = ['green', 'autumn', 'snow', 'savanna', 'jungle', 'desert'][Math.floor(rnd() * 6)];
  return paint({ name: 'Last Stand', seed, n, biome, open, rough: .7, rim: (x, y) => Math.sin(x * .3 + seed) + Math.cos(y * .27 - seed) > .3 ? 'cliff' : 'wood', road: (x, y) => Math.min(...roads.map(w => alongLine(w, x, y).d - 1.2)), paved: inCircle(mid, mid, 5.2), props, mode: { kind: 'stand', king: [U(mid), U(mid)], gates: gates.map(p => p.map(U)) } });
}
export const STAND = {
  name: 'Last Stand', pitch: 'Stand round the king with your friends. Wave after wave comes down four roads, and every fifth brings a boss.', long: '15 to 30 min', who: '1 to 6, together', hero: true, coop: true, pic: 'defense', teams: () => 1, size: g => +g.size, land, stats, rule: {}, quick: { size: '2', waves: '10' },
  opts: { size: ['Heroes', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], '3'], waves: ['Waves', [['10', '10'], ['20', '20'], ['endless', 'Endless']], '20'], danger: ['Danger', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'normal'] },
  how: [['defense', 'If the king falls, all is lost'], ['horn', 'The red marks on the map show which roads they take next'], ['ta-luck', 'Choose a gift for your hero after every second wave'], ['infantry', 'Between waves buy gear, and hire guards for the king'], ['ev-quake', 'Red circle on the ground? Get out of it']],
};

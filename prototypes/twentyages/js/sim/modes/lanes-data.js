// Hero Lanes: a lane for each player, creatures to send over to the other side, prices, waves and the land.
import { paint, inBox, inCircle, anyOf, unitOf, dice } from './paint.js'; import { TOWER_STATS } from './towers-data.js';
export const LIVES = 30, PAYDAY = 10, EVERY = 30, FIRST = 25, START = 260, WAGE = 14, TOWERS_MAX = 4, FULL = 36;
// cost; inc: what it adds to every payday for good; at: minute it can be sent from; lives: what it costs the other side when it gets through
const C = (name, from, cost, at, o = {}) => ({ name, from, cost, at, inc: +(cost * (o.pay ?? .062)).toFixed(1), lives: 1, hp: cost * 6.4 * (o.tough ?? 1), dps: cost * .36 * (o.bite ?? 1), ...o });
export const SENDS = {
  'l-spider': C('Spiderling', 'young-spider', 20, 0, { speed: 230, r: 18, pay: .075, what: 'Cheap and quick' }),
  'l-beetle': C('Beetle', 'beetle', 45, 0, { speed: 170, r: 24, tough: 1.15, what: 'Slow and hard to crack' }),
  'l-club': C('Club Fighter', 'club-fighter', 90, 2, { speed: 195, r: 20, bite: 1.3, what: 'Hits hard for its price' }),
  'l-thrower': C('Stone Thrower', 'stone-thrower', 120, 3.5, { speed: 190, r: 20, range: 300, tough: .8, what: 'Throws from 9 m' }),
  'l-stalker': C('Stalker', 'stalker', 190, 5, { speed: 300, r: 20, tough: .85, what: 'Very fast. Runs past slow heroes', run: true }),
  'l-troll': C('Troll', 'troll-berserker', 280, 6.5, { speed: 190, r: 24, regen: .02, range: 200, what: 'Heals 2% of its health a second' }),
  'l-whelp': C('Young Dragon', 'dragon-whelp', 420, 8, { speed: 190, r: 24, fly: true, range: 220, tough: .8, what: 'Flies. Swords can’t reach it' }),
  'l-crusher': C('Shield Bearer', 'rebel-crusher', 640, 9.5, { speed: 175, r: 24, arm: 40, what: 'Heavy armor' }),
  'l-sludge': C('Sludge', 'greater-sludge-minion', 950, 11, { speed: 175, r: 28, range: 180, what: 'Spits from 6 m, tough' }),
  'l-elephant': C('War Elephant', 'war-elephant', 1500, 13, { speed: 180, r: 40, lives: 2, tough: 1.2, what: 'A wall on legs. Costs 2 lives' }),
  'l-dragon': C('Dragon', 'dragon', 2400, 15, { speed: 200, r: 44, fly: true, range: 260, lives: 2, what: 'Flies and burns groups. Costs 2 lives', splash: [60, 100, 140] }),
  'l-giant': C('Fire Giant', 'guardian-of-hell', 4200, 17, { speed: 165, r: 44, lives: 3, tough: 1.15, big: .8, what: 'Costs 3 lives' }),
  'l-devil': C('The Devil', 'devil', 8000, 19.5, { speed: 165, r: 50, lives: 5, tough: 1.2, big: 1, what: 'Costs 5 lives' }),
};
// The land's own waves, the same for every lane: they pay for the start
const W = (name, from, o) => ({ name, from, hp: 100, dps: 7, speed: 185, r: 22, lives: 1, ...o });
export const WILD = { 'w-spider': W('Spider', 'spider', {}), 'w-stalker': W('Stalker', 'elder-stalker', { speed: 210 }), 'w-troll': W('Hill Troll', 'troll', { range: 200 }), 'w-duelist': W('Raider', 'rebel-raider', {}), 'w-wraith': W('Wraith', 'wraith', { range: 180 }), 'w-boss': W('Giant Spider', 'spider-queen', { hp: 1100, dps: 30, speed: 150, r: 46, lives: 5, big: .7 }), 'w-boss2': W('Night Lord', 'night-lord', { hp: 1300, dps: 36, speed: 150, r: 34, lives: 5, big: .7 }) };
const LIST = ['w-spider', 'w-stalker', 'w-troll', 'w-duelist', 'w-wraith'];
export const waveOf = n => n % 5 ? { k: LIST[Math.floor((n - 1) / 1.5) % LIST.length], n: 6 + Math.floor(n / 4) } : { k: n % 10 ? 'w-boss' : 'w-boss2', n: 1 };
export const wildHp = n => 70 * 1.125 ** (n - 1) + 14 * n, wildGold = n => 42 + 11 * n;
export const UPS = { claws: { name: 'Sharper claws', pic: 'ta-thorns', max: 15, what: '+12% damage for all creatures you send', cost: n => 90 + 80 * n + 14 * n * n }, hides: { name: 'Thicker hides', pic: 'armor', max: 15, what: '+12% health for all creatures you send', cost: n => 90 + 80 * n + 14 * n * n } };
const stats = Object.fromEntries(Object.entries({ ...SENDS, ...WILD }).map(([k, c]) => { const cd = 1.3, hit = c.dps * cd; return [k, { from: c.from, name: c.name, hp: Math.round(c.hp), dmg: [Math.max(1, Math.round(hit * .85)), Math.max(2, Math.round(hit * 1.15))], cd, range: c.range ?? 42, type: 'normal', speed: c.speed, radius: c.r, arm: c.arm ?? 0, armor: 'medium', splash: c.splash, acquire: c.run ? 120 : 330, worth: 1, xp: 1, air: false }]; }));
const size = g => +g.size, WIDE = 8, LOW = 8, TOP = 42;
// Two blocks of lanes, one for each side, a cliff between; creatures come from the north, the towns lie south, and friends share a yard behind them
export function land(g, seed) {
  const S = size(g), wide = S * 2 * WIDE + 4, n = wide > 64 ? 96 : wide > 44 ? 64 : 48, up = (n - 48) / 2, U = unitOf(n), rnd = dice(seed), mid = n / 2, lanes = [], props = { 'ruin-column': [], brazier: [], 'keep-banner': [], crates: [] };
  for (let t = 0; t < 2; t++) for (let i = 0; i < S; i++) { const c = t ? mid + 2 + WIDE * (i + .5) : mid - 2 - WIDE * (i + .5); lanes.push({ team: t, i, c }); for (const s of [-1, 1]) { props['ruin-column'].push([c + s * 2.4, up + TOP - .5, 0, 1, 1]); props.brazier.push([c + s * 3, up + LOW + 1, 0, 1, 1]); props['keep-banner'].push([c + s * 1.7, up + LOW - 2.3, 0, 1, 1]); } }
  const low = up + LOW, top = up + TOP, block = t => { const l = lanes.filter(a => a.team === t).map(a => a.c); return inBox(Math.min(...l) - 3.4, low - 3, Math.max(...l) + 3.4, low + 1.5); }, open = anyOf(...lanes.map(a => inBox(a.c - 3.4, low - 1, a.c + 3.4, top)), block(0), block(1)), at = (x, y) => lanes.find(a => Math.abs(a.c - x) < 4);
  const biome = ['green', 'autumn', 'savanna', 'jungle', 'snow', 'desert'][Math.floor(rnd() * 6)], side = (x, y) => { const a = at(x, y); return a && Math.abs(x - a.c) > 2.05 && Math.abs(x - a.c) < 3.45 && y > low + 2.4 && y < low + 20; };
  return paint({ name: 'Hero Lanes', seed, n, biome, open, rough: 0, rim: (x, y) => Math.abs(x - mid) < 2 ? 'cliff' : 'wood', road: (x, y) => { const a = at(x, y); return a ? Math.max(Math.abs(x - a.c) - 1.7, low - y) : 9; }, paved: anyOf(...lanes.map(a => inCircle(a.c, low, 2.3))), build: side, spare: () => true, props, mode: { kind: 'lanes', lanes: lanes.map(a => ({ team: a.team, x: U(a.c), gate: [U(a.c), U(top - 1.5)], town: [U(a.c), U(low)], home: [U(a.c), U(low + 3.5)], box: [U(a.c - 3.6), U(low + 2), U(a.c + 3.6), U(low + 20)] })) } });
}
export const LANES = {
  name: 'Hero Lanes', pitch: 'Your hero holds one lane. Send creatures down the enemy’s lanes: each one raises your income for good.', long: '15 to 25 min', who: '1 to 4 a side', hero: true, pic: 'sword', teams: () => 2, size, land, stats: { ...TOWER_STATS, ...stats, 'village-hall': { name: 'Town', hp: 9999 } }, rule: {},
  opts: { size: ['Players a side', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], '1'], lives: ['Lives a side', [['15', '15'], ['30', '30'], ['60', '60']], '30'] },
  how: [['sword', 'Your hero holds the lane. Let nothing reach your town'], ['ta-wolf', 'Send creatures to the enemy. Each one raises what you are paid every 10 s'], ['bow', 'Up to four towers beside your lane help you hold it'], ['ta-blade', 'Buy gear, and better claws and hides for your creatures'], ['defense', 'A side without lives has lost']],
};

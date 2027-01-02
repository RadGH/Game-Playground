// Tower Duel: a field for each player, creatures to send to the next one, prices, upgrades and the land.
import { paint, inBox, inCircle, anyOf, unitOf, dice } from './paint.js'; import { CREEPS, CREEP_STATS, TOWER_STATS } from './towers-data.js';
export const PAYDAY = 10, WAGE = 16, START = 320, FULL = 40, FIRST = 30, BOUNTY = .2, HP = 22, LATE = 8, BITE = 10;
// cost; at: minute it can be sent from; inc: what it adds to every payday for good; lives: what it takes where it gets through; n: how many one order sends
const C = (cost, at, o = {}) => ({ cost, at, inc: +(cost * (o.pay ?? .06)).toFixed(1), lives: 1, tough: 1, n: 1, ...o });
export const SENDS = {
  'young-spider': C(30, 0, { n: 3, pay: .068, tough: .9 }), beetle: C(50, 0, { n: 2, tough: 1.1 }), stalker: C(90, 1.5, { n: 2, tough: .8 }), 'troll-berserker': C(150, 3, { tough: 1.05 }), 'dragon-whelp': C(210, 4.5, { tough: .62 }), 'light-priest': C(290, 6, { n: 2, tough: .9 }), 'rebel-crusher': C(400, 7.5), 'sludge-minion': C(560, 9, { tough: .8 }),
  wraith: C(780, 10.5, { tough: .8 }), 'heavy-cavalier': C(1100, 12, { tough: .85 }), 'spider-queen': C(1800, 13.5, { lives: 2, tough: .9 }), 'huge-dragon': C(2800, 15, { lives: 3, tough: .65 }), 'guardian-of-hell': C(4400, 16.5, { lives: 4, tough: 1.1 }), devil: C(8000, 18, { lives: 6, tough: 1.1 }),
};
export const sendHp = k => SENDS[k].cost * HP * SENDS[k].tough / SENDS[k].n;
export const UPS = { hides: { name: 'Thicker hides', pic: 'armor', max: 15, what: '+12% health for all creatures you send', cost: n => 110 + 90 * n + 16 * n * n }, boots: { name: 'Quick feet', pic: 'speed', max: 6, what: '+5% speed for all creatures you send', cost: n => 160 + 160 * n + 30 * n * n } };
const people = g => +g.size, W = 11, L = 21, STEP = 15, DOWN = 35;
// A field for everybody: one row for up to three, two rows for more. Creatures come in at the top and want out at the bottom
export function duelLand(g, seed) {
  const N = people(g), cols = N <= 3 ? N : Math.ceil(N / 2), rows = Math.ceil(N / cols), n = rows > 1 ? 80 : 64, U = unitOf(n), rnd = dice(seed), fields = [], props = { brazier: [], 'keep-banner': [], 'ruin-column': [] }, parts = [], gates = [], yards = [];
  for (let i = 0; i < N; i++) { // round the table: the next one is always a neighbour
    const r = i < cols ? 0 : 1, c = r ? cols - 1 - (i - cols) : i, x = n / 2 + (c - (cols - 1) / 2) * STEP, y = n / 2 + (r ? -1 : 1) * (rows - 1) * DOWN / 2, x0 = x - W / 2, x1 = x + W / 2, y0 = y - L / 2 + .5, y1 = y + L / 2 + .5; parts.push(inBox(x0, y0, x1, y1), inBox(x - 2, y1 - 1, x + 2, y1 + 4.5), inBox(x - 2, y0 - 4.5, x + 2, y0 + 1)); gates.push(inBox(x - 2.4, y1 - 1, x + 2.4, y1 + 9), inBox(x - 2.4, y0 - 5, x + 2.4, y0 + 1)); yards.push(inCircle(x, y0 - 3.6, 2.1));
    for (const s of [-1, 1]) { props.brazier.push([x + s * 2.7, y1 + .9, 0, 1, 1], [x + s * 2.7, y0 - .9, 0, 1, 1]); props['keep-banner'].push([x + s * 2.6, y0 - 3, 0, 1, 1]); props['ruin-column'].push([x + s * 2.6, y1 + 3.4, 0, 1, 1]); }
    fields.push({ gate: [U(x), U(y1 + 3.6)], end: [U(x), U(y0 - 3.4)], box: [U(x0), U(y0 + 1.5), U(x1), U(y1 - 1.5)], mid: [U(x), U(y)] });
  }
  const road = anyOf(...gates), build = (x, y) => fields.some(f => { const b = f.box.map(v => (v + n * 64) / 128); return x > b[0] - .5 && x < b[2] + .5 && y > b[1] - .5 && y < b[3] + .5; });
  return paint({ name: 'Tower Duel', seed, n, biome: ['green', 'autumn', 'savanna', 'jungle', 'snow', 'desert'][Math.floor(rnd() * 6)], open: anyOf(...parts), rough: 0, rim: () => 'wood', road: (x, y) => road(x, y) + .5, paved: anyOf(...yards), build, spare: () => true, props, mode: { kind: 'duel', fields } });
}
const used = new Set([...Object.keys(SENDS), 'slime']);
export const DUEL = {
  name: 'Tower Duel', pitch: 'Build a maze of towers on your own field, and send creatures into your neighbor’s. Every life they lose is yours.', long: '12 to 22 min', who: '2 to 6, each for themselves', pic: 'ta-thorns', teams: people, size: () => 1, land: duelLand, rule: {},
  stats: { ...TOWER_STATS, ...Object.fromEntries(Object.entries(CREEP_STATS).filter(([k]) => used.has(k))), 'village-hall': { name: 'Town', hp: 9999 } },
  opts: { size: ['Players', [['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], '3'], lives: ['Lives', [['10', '10'], ['20', '20'], ['40', '40']], '20'] },
  how: [['bow', 'Build towers and walls on your field. The longer the way, the longer they shoot'], ['ta-wolf', 'Send creatures to the next player. Each one raises what you are paid every 10 s'], ['defense', 'A creature that gets through takes a life and brings it to you'], ['rush', 'Then it runs on, into the next field'], ['ta-hawk', 'Some fly straight over the maze. Cannons can’t reach them']],
  quick: { lives: '10', size: '3' },
};
export { CREEPS };

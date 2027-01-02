// Party Games: a row of very short games on one square, for two to twelve. Each game's words, and the land.
import { paint, inCircle, unitOf, dice } from './paint.js'; import { CLASSES } from '../hero-data.js';
export const HALF = 900, SEATS = 1470, FIRST = 9, READY = 7, AFTER = 6, PRIZE = [5, 3, 2, 1], DASH = { cd: 6, s: .3, v: 950 }, PUSH = { cd: 5, r: 150, s: .32, v: 900 }, SPEED = 300;
// kind: last = who stays in longest, most = who gathers most. time: when it ends at the latest
export const LIST = {
  stones: { name: 'Falling stones', pic: 'ev-meteors', kind: 'last', time: 75, what: 'Stones fall where the red circles are. The last one standing wins' },
  bomb: { name: 'Hot bomb', pic: 'wand', kind: 'last', time: 200, what: 'Touch somebody to hand over the bomb before it goes off. Everybody else: run' },
  coins: { name: 'Gold rush', pic: 'ev-goldRush', kind: 'most', time: 42, unit: 'gold', what: 'Walk over gold to pick it up. A chest is worth five' },
  hill: { name: 'Hold the circle', pic: 'go-hill', kind: 'most', time: 48, unit: 'points', what: 'Stand in the yellow circle. Alone in it, points count double. Push the others out' },
  floor: { name: 'Falling floor', pic: 'ev-quake', kind: 'last', time: 90, what: 'Every slab you step on breaks. Keep moving, and dash over the gaps. Slabs grow back after a while' },
  rocks: { name: 'Rolling rocks', pic: 'rock', kind: 'most', time: 48, unit: 'crossings', what: 'Run to the other side, then back again. A rock sends you back to where you set off' },
  colours: { name: 'Right colour', pic: 'ta-luck', kind: 'last', time: 110, what: 'Get to the colour that is called. Every other slab falls' },
  wolves: { name: 'Wolves', pic: 'ta-wolf', from: 4, kind: 'most', time: 42, unit: 'points', what: 'Whoever a wolf touches becomes a wolf. Stay a person for as long as you can. Wolves score for every catch' },
};
export const PADS = [['Blue', '#3f83f0'], ['Red', '#e0463a'], ['Green', '#3fae55'], ['Yellow', '#f0c22e']], SLAB = 150, SIDE = 12, PAD = 450;   // the floor: 12 x 12 slabs of 150; the colours: 4 x 4 pads of 450
export const LANE = 224, ROWS = 6, BALL = 74, SPAN = 2400, GOAL = 690, rowY = i => (i - (ROWS - 1) / 2) * LANE;
// Where the rocks of one lane are, by the clock: the rules and the page work it out the same way
export const rocksAt = (lane, t) => Array.from({ length: lane.n }, (_, i) => ((lane.off + i * SPAN / lane.n + lane.v * t) % SPAN + SPAN) % SPAN - SPAN / 2);
export function land(g, seed) {
  const n = 48, mid = 24, rnd = dice(seed), props = { brazier: [], 'keep-banner': [], 'keep-statue': [], 'ruin-column': [], 'flag-post': [] };
  for (let k = 0; k < 20; k++) { const a = (k + .5) * Math.PI / 10, id = k % 5 === 2 ? 'keep-statue' : k % 2 ? 'keep-banner' : 'brazier'; props[id].push([mid + Math.cos(a) * 12.7, mid + Math.sin(a) * 12.7, a + Math.PI / 2, 1.15, 1]); }
  return paint({ name: 'Party Games', seed, n, biome: ['green', 'autumn', 'snow', 'savanna', 'jungle', 'desert'][Math.floor(rnd() * 6)], open: inCircle(mid, mid, 13.2), rough: 0, rim: () => 'wood', level: () => true, paved: (x, y) => Math.max(Math.abs(x - mid), Math.abs(y - mid)) - 7.6, props, mode: { kind: 'party', mid: [unitOf(n)(mid), unitOf(n)(mid)] } });
}
export const lookOf = cls => 'party-' + (CLASSES[cls] ? cls : 'warrior');
export const PARTY = {
  name: 'Party Games', pitch: 'Eight quick games with one rule each: dodge, chase, grab and push. Most points at the end wins.', long: '5 to 13 min', who: '2 to 12, everybody alone', hero: true, looks: true, pic: 'ta-luck', teams: g => +g.size, size: () => 1, land, rule: {}, quick: { size: '4', games: '8' },
  stats: { ...Object.fromEntries(Object.keys(CLASSES).map(k => [lookOf(k), { from: k === 'cleric' ? 'hero-cleric' : k, name: 'Player', hp: 100, speed: SPEED, radius: 22 }])), 'party-wolf': { from: 'companion-wolf', name: 'Wolf', hp: 100, speed: SPEED * 1.09, radius: 24 }, 'party-gold': { from: 'gold', name: 'Gold', hp: 9, radius: 20 }, 'party-chest': { from: 'treasure-chest', name: 'Chest', hp: 9, radius: 24 } },
  opts: { size: ['Players', [['2', '2'], ['4', '4'], ['6', '6'], ['8', '8'], ['12', '12']], '6'], games: ['Games', [['4', '4'], ['6', '6'], ['8', '8']], '6'] },
  how: [['ta-luck', 'One quick game after another. Each has one rule, shown before it starts'], ['rush', 'Dash: a leap forward, also over gaps'], ['volley', 'Push: everybody close to you flies back'], ['go-score', 'The first four of each game get 5, 3, 2 and 1 points'], ['go-crowns', 'Most points after the last game wins']],
};

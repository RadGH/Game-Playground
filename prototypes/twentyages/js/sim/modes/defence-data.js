// Tower Defence: three lands, how hard it is, and the setup options. Towers, creatures and waves are in towers-data.js.
import { paint, inLine, inBox, inCircle, anyOf, alongLine, unitOf, dice } from './paint.js'; import { TOWER_STATS, CREEP_STATS } from './towers-data.js';
export const LIVES = 20, FIRST = 40, GAP = 34, LEVEL = { easy: .8, normal: 1.15, hard: 1.6 }, START = { road: 260, field: 340 };
const size = g => +g.size;
// Ways through the land, in tiles, from the gate of the creatures to your keep. Mirrored and turned by the seed
const ROADS = [
  [[8, 45], [8, 35], [39, 35], [39, 25], [9, 25], [9, 15], [38, 15], [38, 7]],
  [[24, 45], [24, 38], [7, 38], [7, 8], [40, 8], [40, 31], [16, 31], [16, 17], [30, 17]],
  [[7, 45], [7, 11], [17, 11], [17, 37], [28, 37], [28, 11], [40, 11], [40, 38]],
], TWIN = [[[7, 45], [7, 33], [20, 33], [20, 23], [8, 23], [8, 12], [24, 12], [24, 6]], [[41, 45], [41, 33], [28, 33], [28, 23], [40, 23], [40, 12], [24, 12], [24, 6]]];
export function land(g, seed) {
  const n = 64, U = unitOf(n), rnd = dice(seed), flip = rnd() < .5, M = ([x, y]) => [(flip ? 48 - x : x) + 8, y + 8], biome = ['green', 'autumn', 'savanna', 'jungle', 'snow', 'desert'][Math.floor(rnd() * 6)], to = l => l.map(p => p.map(U)), props = { brazier: [], 'keep-banner': [], 'ruin-column': [] };
  if (g.land === 'field') { // one wide meadow: the towers themselves make the way
    const x0 = 25.5, x1 = 38.5, y0 = 17, y1 = 47, open = anyOf(inBox(x0, y0, x1, y1), inBox(29.5, y1 - 1, 34.5, 53), inBox(29.5, 11.5, 34.5, y0 + 1)), gate = anyOf(inBox(28, y1 - 1.5, 36, 64), inBox(28, 0, 36, y0 + 1.5)); for (const s of [-1, 1]) { props.brazier.push([32 + s * 3.4, y1 + 1.2, 0, 1, 1], [32 + s * 3.4, y0 - 1.2, 0, 1, 1]); props['keep-banner'].push([32 + s * 3.2, 13, 0, 1, 1]); }
    return paint({ name: 'Tower Defence', seed, n, biome, open, rough: 0, rim: () => 'wood', road: (x, y) => gate(x, y) + .6, paved: inCircle(32, 12, 2.6), build: (x, y) => inBox(x0 - .5, y0 + 1.5, x1 + .5, y1 - 1.5)(x, y) < 0, spare: () => true, props, mode: { kind: 'field', ways: [to([[32, 52], [32, 12.5]])], keep: [U(32), U(12)], box: [U(x0), U(y0 + 1.5), U(x1), U(y1 - 1.5)] } });
  }
  const ways = (g.land === 'twin' ? TWIN : [ROADS[Math.floor(rnd() * 3)]]).map(w => w.map(M)), road = (x, y) => Math.min(...ways.map(w => alongLine(w, x, y).d)) - 1.35, end = ways[0].at(-1), near = (x, y) => road(x, y) < 5.2, rag = (x, y) => Math.sin(x * .8 + seed) * .5 + Math.cos(y * .7 - seed) * .5;
  for (const w of ways) { const [a, b] = w, dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]); for (const s of [-1, 1]) props['ruin-column'].push([a[0] - dy * s * 2.1, a[1] + dx * s * 2.1, 0, 1, 1]); } for (const s of [-1, 1]) props.brazier.push([end[0] + s * 2.6, end[1] + 1.4, 0, 1, 1]);
  return paint({ name: 'Tower Defence', seed, n, biome, open: (x, y) => road(x, y) - 4.9 + rag(x, y) * .6, rough: .2, road, paved: inCircle(...end, 2.4), build: (x, y) => near(x, y) && road(x, y) > .12 && Math.hypot(x - end[0], y - end[1]) > 3.2, spare: (x, y) => near(x, y), rim: (x, y) => Math.sin(x * .25 + seed) + Math.cos(y * .2 - seed) > -.2 ? 'wood' : 'cliff', props, mode: { kind: 'road', ways: ways.map(to), keep: end.map(U) } });
}
export const DEFENCE = {
  name: 'Tower Defence', pitch: 'Creatures run for your keep. Build towers, improve them, and let nothing through.', long: '12 to 25 min', who: '1 to 6 together', pic: 'defense', teams: () => 1, size, land, stats: { ...TOWER_STATS, ...CREEP_STATS, 'steel-town-hall': { name: 'The Keep', hp: 1000 } }, rule: {}, coop: true,
  opts: { size: ['Players', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], '1'], land: ['The land', [['road', 'Winding road'], ['twin', 'Two roads'], ['field', 'Open field']], 'road'], waves: ['Waves', [['20', '20'], ['30', '30'], ['endless', 'Endless']], '20'], danger: ['Creatures', [['easy', 'Weak'], ['normal', 'Normal'], ['hard', 'Strong']], 'normal'] },
  how: [['bow', 'Open the shop, pick a tower, and place it beside the road'], ['ev-goldRush', 'Everything you stop pays gold. Spend it at once'], ['ta-blade', 'Pick a tower to improve it. At level 3 you choose how it ends'], ['ta-hawk', 'See what comes next, top right. Some fly, and cannons can’t reach them'], ['defense', 'Each one that gets through costs a life']],
  quick: { waves: '20' },
};

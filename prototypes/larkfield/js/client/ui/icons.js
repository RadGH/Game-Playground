// Larkfield's one icon style (PLAN §3.0, lessons rule 17): small pixel-art glyphs drawn from text grids into crisp SVG,
// so they sit with the pixel-art world at any whole-number scale. No emoji anywhere (the coin mark ◉ is text, allowed).
// A grid is rows of characters; '.' is empty, '#' is the current text colour, other letters come from PAL.
//
//   glyph('menu', 22)            → '<svg …>' for a UI glyph (one colour, follows the text colour)
//   weatherIcon('rain', 20)      → a coloured weather picture (Biome Kit weather ids: clear, cloudy, rain, …)
//   itemIcon('radish', 32, data) → the item's own picture (js/client/ui/item-art.js: one per item, crops from the same
//                                  colours as the 3D crop), else its kind's picture — never a letter on a box
//   toolIcon('hoe', 'sturdy', 32, data) → the tool with its tier's metal
//   hearts(6, 10)                → five hearts with halves for a friendship level out of 10
// Pure strings: safe in node tests.
import { artFor } from './item-art.js';

const PAL = {
  k: '#2b2a22', w: '#f4f1e8', g: '#a7b3bd', G: '#6f7d88', y: '#f2c641', o: '#e8962e', r: '#c4506a', R: '#8c2f45',
  b: '#4f93c8', B: '#2d5f8a', l: '#cfe7f5', s: '#f3ead2', n: '#a8683c', N: '#6b4226', m: '#7a4e2c', v: '#6f8f3a', V: '#3f5a2e',
  p: '#e0a1b4', P: '#b5527a', t: '#d9a520', c: '#e3c08a', x: '#8c93a8', d: '#c9b48a', D: '#8a6a3a', f: '#5e8fa8', u: '#9b6bb3',
};

const G = {
  // ---- UI glyphs (one colour)
  menu: ['..........', '.########.', '.########.', '..........', '.########.', '.########.', '..........', '.########.', '.########.', '..........'],
  back: ['..........', '....#.....', '...##.....', '..########', '.#########', '.#########', '..########', '...##.....', '....#.....', '..........'],
  x: ['..........', '.##....##.', '.###..###.', '..######..', '...####...', '...####...', '..######..', '.###..###.', '.##....##.', '..........'],
  check: ['..........', '........##', '.......###', '......###.', '##...###..', '###.###...', '.#####....', '..###.....', '...#......', '..........'],
  star: ['....##....', '....##....', '...####...', '##########', '.########.', '..######..', '..######..', '.###..###.', '.##....##.', '..........'],
  plus: ['..........', '....##....', '....##....', '....##....', '.########.', '.########.', '....##....', '....##....', '....##....', '..........'],
  minus: ['..........', '..........', '..........', '..........', '.########.', '.########.', '..........', '..........', '..........', '..........'],
  next: ['..........', '.....#....', '.....##...', '########..', '#########.', '#########.', '########..', '.....##...', '.....#....', '..........'],
  up: ['....##....', '...####...', '..######..', '.########.', '....##....', '....##....', '....##....', '....##....', '....##....', '..........'],
  down: ['..........', '....##....', '....##....', '....##....', '....##....', '....##....', '.########.', '..######..', '...####...', '....##....'],
  bag: ['...####...', '..#....#..', '..#....#..', '.########.', '##########', '##.####.##', '##########', '##########', '##########', '.########.'],
  book: ['..........', '.###..###.', '#...##...#', '#.#.##.#.#', '#...##...#', '#.#.##.#.#', '#...##...#', '#...##...#', '.###..###.', '..........'],
  map: ['..........', '##..##..##', '#.##.#.#.#', '#..#.##..#', '#.#..#.#.#', '#..#.#..##', '#.#.##.#.#', '##..##..##', '..........', '..........'],
  people: ['..........', '..##...##.', '.####.####', '.####.####', '..##...##.', '.####.####', '##########', '##########', '##########', '..........'],
  sprout: ['..........', '.##....##.', '####..####', '.###..###.', '...####...', '....##....', '....##....', '....##....', '..######..', '.########.'],
  gear: ['....##....', '.#.####.#.', '..######..', '.###..###.', '###....###', '###....###', '.###..###.', '..######..', '.#.####.#.', '....##....'],
  news: ['....#.....', '....#.....', '..#.#.#...', '...###....', '#########.', '...###....', '..#.#.#...', '....#.....', '....#.....', '..........'],
  bug: ['..#....#..', '...#..#...', '...####...', '.########.', '#.######.#', '..######..', '#.######.#', '..######..', '.#.####.#.', '#..####..#'],
  scroll: ['.########.', '#........#', '.#.####.#.', '.#......#.', '.#.####.#.', '.#......#.', '.#.###..#.', '.#......#.', '#........#', '.########.'],
  door: ['..######..', '.#......#.', '.#......#.', '.#......#.', '.#......#.', '.#....#.#.', '.#......#.', '.#......#.', '.#......#.', '##########'],
  mail: ['..........', '##########', '##......##', '#.#....#.#', '#..#..#..#', '#...##...#', '#........#', '#........#', '##########', '..........'],
  search: ['..........', '..####....', '.#....#...', '#......#..', '#......#..', '#......#..', '.#....#...', '..#####...', '......###.', '.......###'],
  basket: ['....##....', '...#..#...', '..#....#..', '##########', '#.#.##.#.#', '#.#.##.#.#', '.#.#..#.#.', '.#.#..#.#.', '..######..', '..........'],
  scales: ['....##....', '.########.', '.#..##..#.', '#.#.##.#.#', '###.##.###', '....##....', '....##....', '....##....', '..######..', '..........'],
  lock: ['..........', '...####...', '..#....#..', '..#....#..', '.########.', '.###..###.', '.###..###.', '.########.', '.########.', '..........'],
  tv: ['.#....#...', '..#..#....', '...##.....', '##########', '#........#', '#.......##', '#........#', '#.......##', '##########', '.#......#.'],
  radio: ['.......#..', '......#...', '.....#....', '##########', '#..###...#', '#.#...#..#', '#.#...#.##', '#..###...#', '##########', '..........'],
  coins: ['..........', '..####....', '.######...', '.######...', '..####.##.', '......####', '.....#####', '......####', '.......##.', '..........'],
  sort: ['...#......', '..###.....', '.#####....', '...#......', '...#..###.', '...#..###.', '......###.', '....#####.', '.....###..', '......#...'],
  undo: ['..........', '...#......', '..##......', '.#######..', '..##....#.', '...#.....#', '.........#', '........#.', '...#####..', '..........'],
  gift: ['..#...#...', '...#.#....', '##########', '#....#...#', '##########', '.#...#..#.', '.#...#..#.', '.#...#..#.', '.########.', '..........'],
  talk: ['..........', '.########.', '#........#', '#.##.##..#', '#........#', '#.####...#', '.#######..', '...#......', '..#.......', '..........'],
  hand: ['...#.#....', '..#.#.#...', '..#.#.#.#.', '..#.#.#.#.', '..#######.', '#.#######.', '.########.', '..######..', '..######..', '..........'],
  clock: ['..######..', '.#......#.', '#....#...#', '#....#...#', '#....###.#', '#........#', '#........#', '.#......#.', '..######..', '..........'],
  bust: ['...####...', '..######..', '..######..', '..######..', '...####...', '....##....', '.########.', '##########', '##########', '##########'],
  paw: ['..........', '.##....##.', '.##.##.##.', '....##....', '##......##', '##.####.##', '..######..', '.########.', '.########.', '..######..'],
  pin: ['...####...', '..######..', '.###..###.', '.###..###.', '..######..', '..######..', '...####...', '....##....', '....##....', '..........'],
  // ---- weather (coloured, 11 × 11)
  w_clear: ['.....y.....', '.y...y...y.', '..y.....y..', '....ooo....', '...ooooo...', 'yy.ooooo.yy', '...ooooo...', '....ooo....', '..y.....y..', '.y...y...y.', '.....y.....'],
  w_moon: ['...........', '....yyy....', '..yyy......', '..yy.......', '.yyy.......', '.yyy.......', '.yyy.......', '..yy.......', '..yyy...y..', '....yyyy...', '...........'],
  w_cloud: ['...........', '...........', '....kkk....', '...kwwwk...', '.kkwwwwwkk.', 'kwwwwwwwwwk', 'kwwwwwwwwwk', 'kgggggggggk', '.kkkkkkkkk.', '...........', '...........'],
  w_rain: ['....kkk....', '...kwwwk...', '.kkwwwwwkk.', 'kwwwwwwwwwk', 'kgggggggggk', '.kkkkkkkkk.', '...........', '.b..b..b...', '..b..b..b..', '.b..b..b...', '..b..b..b..'],
  w_storm: ['....kkk....', '...kGGGk...', '.kkGGGGGkk.', 'kGGGGGGGGGk', 'kGGGGGGGGGk', '.kkkyykkkk.', '....yy.....', '...yy..b...', '..yyyy..b..', '....yy.b...', '....y......'],
  w_fog: ['...........', '.ggggggggg.', '...........', 'ggggggg....', '...........', '..ggggggggg', '...........', '.gggggggg..', '...........', 'gggggg.....', '...........'],
  w_snow: ['.....l.....', '..l..l..l..', '...l.l.l...', '....lll....', 'lllllllllll', '....lll....', '...l.l.l...', '..l..l..l..', '.....l.....', '...........', '...........'],
  w_heat: ['.....r.....', '.r...r...r.', '..r.....r..', '....ooo....', '...ooyoo...', 'rr.oyyyo.rr', '...ooyoo...', '....ooo....', '..r.....r..', '.r...r...r.', '.....r.....'],
  w_dry: ['...........', '...........', '....ooo....', '...ooooo...', '...ooooo...', '....ooo....', '...........', 'ddddddddddd', 'dDddDdddDdd', 'ddDddDdDddd', 'DdddDddddDd'],
  w_wind: ['...........', '......GG...', '.......G...', 'GGGGGGGG...', '...........', 'GGGGGGGGGG.', '.........G.', '......GGG..', '...........', 'GGGGG......', '...........'],
  // ---- hearts (9 × 8)
  heart: ['.kk...kk.', 'krrk.krrk', 'krrrkrrrk', 'krrrrrrrk', '.krrrrrk.', '..krrrk..', '...krk...', '....k....'],
  heart_half: ['.kk...kk.', 'krrk.k..k', 'krrrk...k', 'krrrr...k', '.krrr..k.', '..krr.k..', '...krk...', '....k....'],
  heart_empty: ['.kk...kk.', 'k..k.k..k', 'k...k...k', 'k.......k', '.k.....k.', '..k...k..', '...k.k...', '....k....'],
  // ---- items (10 × 10)
  i_seed_packet: ['..........', '.kkkkkkkk.', '.kcccccck.', '.kcvvvvck.', '.kcvppvck.', '.kcvvvvck.', '.kcccccck.', '.kcnnnnck.', '.kkkkkkkk.', '..........'],
  i_radish: ['...v.v....', '..vVvVv...', '...vVv....', '....v.....', '...PPP....', '..PpPPP...', '..PPPPP...', '...PPP....', '....P.....', '....P.....'],
  i_crop: ['....vv....', '...vVVv...', '..vVvvVv..', '...vVVv...', '....vv....', '...oooo...', '..oooooo..', '..oooooo..', '...oooo...', '..........'],
  i_leaf: ['......vv..', '....vvVv..', '...vVvVv..', '..vVvVvv..', '..vvVvVv..', '.vVvVvv...', '.vvVvv....', '.vVv......', 'V.........', '..........'],
  i_flower: ['...y.y....', '..yyoyy...', '...yyy....', '....v.....', '..v.v.....', '...vv.....', '....v.....', '....v.v...', '....vv....', '....v.....'],
  i_fish: ['..........', '..........', '...ffff...', '.ffwfffff.k', 'ffkfffffkk', 'fffffffffk', '.ffBffff.k', '...ffff...', '..........', '..........'],
  i_worms: ['..........', '..........', '..pp......', '.p..p..pp.', '.p...pp..p', '..pp......', '....pp....', '...p..p...', '..p....pp.', '..........'],
  i_sack: ['...kkkk...', '....nn....', '...kkkk...', '..knnnnk..', '.knnnnnnk.', '.knNnnNnk.', '.knnnnnnk.', '.knnnnnnk.', '..kkkkkk..', '..........'],
  i_hay: ['..........', '.cccccccc.', 'cdcdcdcdcc', 'cccccccccc', 'nnnnnnnnnn', 'cdcdcdcdcc', 'cccccccccc', 'nnnnnnnnnn', '.cccccccc.', '..........'],
  i_dish: ['..........', '...w.w....', '....w.w...', '..........', '.kkkkkkkk.', 'koooyoooyk', 'kyoooyoook', '.kwwwwwwk.', '..kkkkkk..', '..........'],
  i_tool: ['.......kk.', '......kxxk', '.....kxxk.', '....kxxk..', '...knnk...', '..knnk....', '.knnk.....', 'knnk......', 'kkk.......', '..........'],
  i_box: ['..........', '.kkkkkkkk.', '.knnnnnnk.', '.kNNNNNNk.', '.knnnnnnk.', '.knnnnnnk.', '.kNNNNNNk.', '.knnnnnnk.', '.kkkkkkkk.', '..........'],
  i_coin: ['..........', '...kkkk...', '..kttttk..', '.kttyyttk.', '.ktyttytk.', '.ktyttytk.', '.kttyyttk.', '..kttttk..', '...kkkk...', '..........'],
};

const KIND_ICON = { seed: 'i_seed_packet', crop: 'i_crop', fish: 'i_fish', forage: 'i_leaf', dish: 'i_dish', staple: 'i_sack', product: 'i_hay', wood: 'i_box', tool: 'i_tool', placeable: 'i_sack', gift: 'i_box', junk: 'i_box', key: 'i_tool', bait: 'i_worms' };
const ICON_GRID = { seed_packet: 'i_seed_packet', radish: 'i_radish', dandelion: 'i_flower', perch: 'i_fish', worms: 'i_worms', compost: 'i_sack', hay: 'i_hay', flower: 'i_flower', fish: 'i_fish' };
const WEATHER = { clear: 'w_clear', cloudy: 'w_cloud', rain: 'w_rain', storm: 'w_storm', fog: 'w_fog', snow: 'w_snow', heatwave: 'w_heat', drought: 'w_dry', windy: 'w_wind' };

/** A grid → SVG with one rect per run of the same colour in a row (crisp at whole-number scales). */
export function gridSvg(rows, size = 20, { cls = '', label = '', pal = PAL } = {}) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const c = row[x];
      if (c === '.' || c === ' ') { x++; continue; }
      let e = x + 1; while (e < row.length && row[e] === c) e++;
      rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${c === '#' ? 'currentColor' : pal[c] || PAL[c] || 'currentColor'}"/>`;
      x = e;
    }
  });
  const height = Math.round(size * h / w);
  return `<svg class="lf-ico${cls ? ' ' + cls : ''}" viewBox="0 0 ${w} ${h}" width="${size}" height="${height}" shape-rendering="crispEdges" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${rects}</svg>`;
}

export const GLYPHS = Object.keys(G).filter(k => !/^(w_|i_|heart)/.test(k));
export function glyph(name, size = 20) { return gridSvg(G[name] || G.star, size); }
export function weatherIcon(kind, size = 20, label = '', { night = false } = {}) {
  // a clear (or hot, dry) night shows the moon, not the sun
  const g = night && ['clear', 'heatwave', 'drought'].includes(kind) ? 'w_moon' : WEATHER[kind] || 'w_cloud';
  return gridSvg(G[g], size, { cls: 'lf-ico-w', label });
}
/** The item's picture: its own drawing (item-art.js), else the kind's picture. */
export function itemIcon(id, size = 32, data = null) {
  const art = artFor(id, data);
  if (art) return gridSvg(art.rows, size, { cls: 'lf-ico-item', pal: art.pal });
  const it = data?.items?.[id];
  const g = ICON_GRID[it?.icon] || ICON_GRID[id] || KIND_ICON[it?.kind] || (/_seed$/.test(id) ? 'i_seed_packet' : 'i_box');
  return gridSvg(G[g], size, { cls: 'lf-ico-item' });
}
/** A tool's picture, its head in the tier's metal (tools.json look.tiers). */
export function toolIcon(id, tier = 'basic', size = 32, data = null) {
  const art = artFor(id, data?.items?.[id] ? { ...data, items: {} } : data, tier);
  return art ? gridSvg(art.rows, size, { cls: 'lf-ico-item', pal: art.pal }) : gridSvg(G.i_tool, size, { cls: 'lf-ico-item' });
}
/** Friendship level 0–10 → five hearts with halves (G19). */
export function hearts(level, size = 14) {
  const lv = Math.max(0, Math.min(10, Math.round(+level || 0)));
  let h = '';
  for (let i = 0; i < 5; i++) { const left = lv - i * 2; h += gridSvg(G[left >= 2 ? 'heart' : left === 1 ? 'heart_half' : 'heart_empty'], size, { cls: 'lf-ico-heart' }); }
  return `<span class="lf-hearts" role="img" aria-label="${lv} of 10 hearts">${h}</span>`;
}
export const hasWeatherIcon = k => !!WEATHER[k];

// Chimneylight — every small picture, drawn here as rows of letters (one letter = one pixel of the palette below) and
// turned into little canvases once. Nothing is loaded from a file and nothing comes from another game.
export const PAL = {
  k: '#0b1026', e: '#2a2f55', m: '#6f84c2', b: '#9fb3e0', s: '#cfdcf5', w: '#f4f7ff',
  r: '#d8434a', R: '#8f2338', g: '#3fae6a', G: '#1f6b4a', y: '#f6c445', Y: '#b9801f', c: '#fff2b0', o: '#ff8a3c',
  n: '#7a4a3a', N: '#4f2e2c', t: '#c9966b', T: '#8f6044', p: '#f2c6a0', u: '#6fb8ff', v: '#b58cff',
};
export const GIFT_COLOUR = { red: PAL.r, green: PAL.g, gold: PAL.y, any: PAL.w };

const ART = {
  sleigh: [
    '.........w..............',
    '........rrr.............',
    '...GG...rrrw............',
    '..GGGG..ppp.............',
    '..GgGGG.wwp.............',
    'R.GGGgGrrrrr........yy..',
    'RR.GGGrrrrrrr......y..y.',
    'RrrrrrrrrrrrrrrrrrR....y',
    'RryyyyyyyyyyyyyyrrR...y.',
    '.RrrrrrrrrrrrrrrrR..yy..',
    '..RRRRRRRRRRRRRRR..y....',
    '...Y......Y.....Y.y.....',
    '.yyyyyyyyyyyyyyyyyy.....',
  ],
  deerA: [
    '..........N..N..',
    '..........NN.N..',
    '...........NNN..',
    '...........ttt..',
    '.T........ttktt.',
    '.t.......rtttttk',
    '.ttttttttyttt...',
    'tttttttttttt....',
    'ttttttttttt.....',
    '.tTtttttTtt.....',
    '.t.T....t.T.....',
    '.t.T....t.T.....',
    '.k.k....k.k.....',
  ],
  deerB: [
    '..........N..N..',
    '..........NN.N..',
    '...........NNN..',
    '...........ttt..',
    '.T........ttktt.',
    '.t.......rtttttk',
    '.ttttttttyttt...',
    'tttttttttttt....',
    'ttttttttttt.....',
    '.tTtttttTtt.....',
    't...T....t..T...',
    't....T....t..T..',
    'k....k....k..k..',
  ],
  red: ['..y.y..', '...y...', 'rrryrrr', 'rrryrrr', 'yyyyyyy', 'rrryrrr', 'RRRyRRR'],
  green: ['...y...', '..ggg..', '.ggwgg.', 'gggggwg', 'yyyyyyy', '.ggggg.', '..GGG..'],
  gold: ['...c...', '...y...', 'yyycyyy', '.yycyy.', '..yyy..', '.yy.yy.', '.Y...Y.'],
  any: ['..b.b..', '...b...', 'wwwbwww', 'wwwbwww', 'bbbbbbb', 'wwwbwww', 'sssbsss'],
  bell: ['...Y...', '..ycy..', '..yyy..', '.ycyyy.', '.yyyyy.', 'yyyyyyy', '...o...'],
  owlA: ['T...........T', 'TT..n...n..TT', '.TTnnnnnnnTT.', '..TnyknkynT..', '...nnnonnn...', '...ntttttn...', '....nttnn....', '.....Y.Y.....'],
  owlB: ['....n...n....', '...nnnnnnn...', '.TTnyknkynTT.', 'TTTnnnonnnTTT', 'T..ntttttn..T', '....nttnn....', '.....Y.Y.....', '.............'],
  snowman: ['...kkk...', '...kkk...', '..kkkkk..', '...www...', '..wkwkw..', '..wwoww..', '...www...', '.rrrrrr..', '.wwwwwww.', 'wwwkwwwww', 'wwwwwwwws', '.wwkwwws.', '..sssss..'],
  bush: ['....ww.....', '..wwwwww...', '.wwwwsswww.', 'wGwwGGGwwGw', 'GGGGGGGGGGG'],
  sapling: ['....w....', '...wGw...', '...GGG...', '..wGGGw..', '..GGGGG..', '.wwGGGww.', '.GGGGGGG.', 'wwGGGGGww', 'GGGGGGGGG', '....N....', '....N....'],
  fence: ['w...w...w...w', 'N...N...N...N', 'wwwwwwwwwwwww', 'NNNNNNNNNNNNN', 'N...N...N...N', 'N...N...N...N'],
  lamp: ['.kkk.', 'kcyck', 'kyyyk', '.kkk.', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '.kkk.'],
  star: ['...y...', '...y...', 'yyycyyy', '.yycyy.', '..yyy..', '.yy.yy.', '.y...y.'],
  starOff: ['...e...', '...e...', 'eeeeeee', '.eeeee.', '..eee..', '.ee.ee.', '.e...e.'],
  chevron: ['w...w', '.w.w.', '..w..'],
  hand: ['..www...', '..wsw...', '..wsw...', '..wswww.', 'w.wswsww', 'wwwsssww', '.wssssww', '.wsssssw', '..wssssw', '..wwwww.'],
  key: ['.wwwwwww.', 'wsssssssw', 'wsssssssw', 'wsssssssw', 'wsssssssw', 'wsssssssw', 'wbbbbbbbw', '.wwwwwww.'],
};

export function makeSprite(rows, pal = PAL, tint = null) {
  const cv = document.createElement('canvas'); cv.width = rows[0].length; cv.height = rows.length;
  const c = cv.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch === '.') continue; c.fillStyle = tint && ch === 'w' ? tint : pal[ch] || '#f0f'; c.fillRect(x, y, 1, 1); } });
  return cv;
}

let cache = null;
export function sprites() {
  if (cache) return cache;
  cache = {};
  for (const [name, rows] of Object.entries(ART)) cache[name] = makeSprite(rows);
  for (const c of ['red', 'green', 'gold']) cache[`chevron-${c}`] = makeSprite(ART.chevron, PAL, GIFT_COLOUR[c]);
  cache.glow = glow(26, [255, 190, 90]);
  cache.glowBig = glow(44, [255, 200, 110]);
  cache.glowCool = glow(40, [150, 190, 255]);
  return cache;
}
/** A soft round light in a few flat bands (added on top of the picture). */
function glow(size, [r, g, b]) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d'), mid = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - mid, y + 0.5 - mid) / mid;
    const a = d > 1 ? 0 : d > 0.72 ? 0.05 : d > 0.46 ? 0.11 : d > 0.24 ? 0.2 : 0.32;
    if (a) { c.fillStyle = `rgba(${r},${g},${b},${a})`; c.fillRect(x, y, 1, 1); }
  }
  return cv;
}
/** A sprite as a data URL, scaled up by whole pixels (for buttons and cards in the page). */
export function spriteUrl(name, scale = 4) {
  const src = sprites()[name], cv = document.createElement('canvas'); cv.width = src.width * scale; cv.height = src.height * scale;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(src, 0, 0, cv.width, cv.height);
  return cv.toDataURL();
}

// ---- a 3 x 5 pixel alphabet for the words that pop up over the village
const F = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001111', A: '111101111101101', B: '110101110101110', C: '111100100100111', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '111100101101111', H: '101101111101101', I: '111010010010111', J: '001001001101111', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
  O: '111101101101111', P: '111101111100100', Q: '111101101111001', R: '111101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010',
  W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '+': '000010111010000', '-': '000000111000000', x: '000101010101000', '!': '010010010000010', ' ': '000000000000000',
};
export const textWidth = text => String(text).length * 4 - 1;
export function drawText(c, text, x, y, colour, shadow = '#0b1026') {
  text = String(text).toUpperCase().replace(/X(?=\d)/g, 'x');
  const pass = (ox, oy, col) => {
    c.fillStyle = col;
    for (let i = 0; i < text.length; i++) { const g = F[text[i]] || F[' ']; for (let k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(x + ox + i * 4 + (k % 3), y + oy + Math.floor(k / 3), 1, 1); }
  };
  if (shadow) { pass(1, 1, shadow); pass(0, 1, shadow); pass(1, 0, shadow); pass(-1, 0, shadow); pass(0, -1, shadow); }
  pass(0, 0, colour);
}

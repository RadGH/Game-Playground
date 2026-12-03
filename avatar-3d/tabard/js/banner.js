// Tabard banners (checklist item 6, 2026-12-03): a player's or a faction's heraldry as a small versioned JSON object,
// painted only over the branded areas of shields, capes, tabards and some chest armour (js/brand.js does the 3D side).
// Plain data + a 2D-canvas painter, no three.js, so node tests and game servers can read and check banners.
//
//   {
//     "format": "tabard-banner", "v": 1, "name": "Ashford Wardens",
//     "field":  { "division": "quarterly", "colors": ["#b3262d", "#e8e4d8"] },          // 1–3 colours (see DIVISIONS)
//     "layers": [                                                                     // up to 4, drawn in order
//       { "charge": "fess", "color": "#d9a62b" },                                     // an ordinary: spans the field
//       { "charge": "stag", "color": "#e8e4d8", "x": 0.5, "y": 0.45, "scale": 0.62, "mirror": false, "rot": 0 }
//     ],
//     "border": { "color": "#d9a62b", "width": 0.08 },                                 // or null
//     "shape":  "swallowtail"                                                         // optional (F5, 2026-12-03): see BANNER_SHAPES
//   }
//
// x / y: the charge's centre as a share of the field's width / height (0 = left / top); scale: its size as a share of
// the field's shorter side; mirror: faces the other way; rot: degrees clockwise. Colours are any #rrggbb; the editor
// offers PALETTE (heraldic metals and colours).
// shape: the banner's outline on cloth — capes, tabards and chest crests (BANNER_SHAPES). Absent = each item's own outline
// (the look before shapes existed). Shields always keep their own outline (a kite shield shows a kite).
//
//   normalizeBanner(raw)            → a clean v1 banner (drops anything malformed; null stays null)
//   encodeBanner(b) / decodeBanner(s) → a short URL- and preset-safe code ("1_quarterly_re-si_fess.go~stag.si.50.45.62_go.8")
//   generateBanner(text, opts)      → same text ⇒ same banner, heraldically sensible (colour on metal, metal on colour)
//   paintBanner(ctx, b, { w, h, shape, poly, x, y }) → draws it on any 2D canvas context (DOM canvas, OffscreenCanvas)
//   BANNER_AI                       → HOOK for a paid AI-picture option (NOT wired: costs money — see README "Banners")

export const BANNER_FORMAT = 'tabard-banner';
export const BANNER_VERSION = 1;
export const MAX_LAYERS = 4;

// ------------------------------------------------------------------ colours (heraldic tinctures, original names)
/** id → { name, hex, metal, code }. Metals: gold, silver, cream. `code` is the 2-letter form in banner codes. */
export const PALETTE = {
  gold:   { name: 'Gold',   hex: '#d9a62b', metal: true,  code: 'go' },
  silver: { name: 'Silver', hex: '#e8e4d8', metal: true,  code: 'si' },
  cream:  { name: 'Cream',  hex: '#e9d6a6', metal: true,  code: 'cr' },
  red:    { name: 'Red',    hex: '#b3262d', metal: false, code: 're' },
  wine:   { name: 'Wine',   hex: '#6e1f33', metal: false, code: 'wi' },
  orange: { name: 'Orange', hex: '#cf6a1f', metal: false, code: 'or' },
  blue:   { name: 'Blue',   hex: '#1f4f9e', metal: false, code: 'bl' },
  sky:    { name: 'Sky',    hex: '#5b9bd5', metal: false, code: 'sk' },
  teal:   { name: 'Teal',   hex: '#1f6f6a', metal: false, code: 'te' },
  green:  { name: 'Green',  hex: '#2e7a36', metal: false, code: 'gr' },
  purple: { name: 'Purple', hex: '#5b2d82', metal: false, code: 'pu' },
  brown:  { name: 'Brown',  hex: '#6b4524', metal: false, code: 'br' },
  steel:  { name: 'Steel',  hex: '#5e6874', metal: false, code: 'st' },
  black:  { name: 'Black',  hex: '#1d1c22', metal: false, code: 'bk' },
};
const BY_HEX = new Map(Object.entries(PALETTE).map(([id, c]) => [c.hex, id]));
const BY_CODE = new Map(Object.entries(PALETTE).map(([id, c]) => [c.code, id]));
/** The palette id of a hex colour, or null for a custom colour. */
export const paletteId = hex => BY_HEX.get(String(hex).toLowerCase()) || null;
/** A colour counts as a metal (light) when it is a palette metal or a custom colour that bright. */
export function isMetal(hex) {
  const id = paletteId(hex); if (id) return PALETTE[id].metal;
  return luma(hex) > 0.55;
}
export function luma(hex) {
  const n = parseInt(String(hex).slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

// ------------------------------------------------------------------ banner shapes (F5, owner 2026-12-03)
/** id → { name, code: its 2-letter form in banner codes }. Used on capes, tabards and chest crests; never on shields. */
export const BANNER_SHAPES = {
  heater:      { name: 'Heater', code: 'he' },
  kite:        { name: 'Kite', code: 'ki' },
  square:      { name: 'Square', code: 'sq' },
  round:       { name: 'Round', code: 'ro' },
  pennant:     { name: 'Pennant', code: 'pe' },
  swallowtail: { name: 'Swallowtail', code: 'sw' },
  gonfalon:    { name: 'Hanging banner', code: 'go' },
};
const SHAPE_BY_CODE = new Map(Object.entries(BANNER_SHAPES).map(([id, s]) => [s.code, id]));
/** The outline a banner takes on an item field: the banner's own shape on cloth, the field's own (a shield's outline,
 *  'poly') when `own` is true or the banner has none. */
export const fieldShape = (banner, shape, own = false) => (!own && banner?.shape && BANNER_SHAPES[banner.shape] ? banner.shape : shape);

// ------------------------------------------------------------------ divisions of the field
/** id → { name, colors: how many colours it uses }. Drawn by paintField. */
export const DIVISIONS = {
  plain:        { name: 'Plain', colors: 1 },
  pale:         { name: 'Split down', colors: 2 },
  fess:         { name: 'Split across', colors: 2 },
  bend:         { name: 'Diagonal', colors: 2 },
  bendSinister: { name: 'Diagonal, other way', colors: 2 },
  quarterly:    { name: 'Quarters', colors: 2 },
  saltire:      { name: 'Crossed diagonals', colors: 2 },
  chevron:      { name: 'Chevron split', colors: 2 },
  tierced:      { name: 'Three pales', colors: 3 },
  paly:         { name: 'Stripes down', colors: 2 },
  barry:        { name: 'Stripes across', colors: 2 },
  bendy:        { name: 'Diagonal stripes', colors: 2 },
  chequy:       { name: 'Checks', colors: 2 },
  gyronny:      { name: 'Eight wedges', colors: 2 },
};

// ------------------------------------------------------------------ charges: original art, 100 × 100 boxes
// Each charge: parts (filled, outlined together so overlaps show one silhouette), holes (cut out), lines (thin dark
// detail drawn on top). Paths are SVG path data; helpers below build circles, ellipses, stars and mirrored halves.
const f = n => +n.toFixed(2);
const circle = (cx, cy, r) => `M${f(cx - r)} ${cy}A${r} ${r} 0 1 0 ${f(cx + r)} ${cy}A${r} ${r} 0 1 0 ${f(cx - r)} ${cy}Z`;
function ell(cx, cy, rx, ry, deg = 0) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const p1 = [cx - rx * c, cy - rx * s], p2 = [cx + rx * c, cy + rx * s];
  return `M${f(p1[0])} ${f(p1[1])}A${rx} ${ry} ${deg} 1 0 ${f(p2[0])} ${f(p2[1])}A${rx} ${ry} ${deg} 1 0 ${f(p1[0])} ${f(p1[1])}Z`;
}
const poly = pts => 'M' + pts.map(p => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z';
/** a left half (x ≤ 50, listed top → bottom) mirrored into a whole symmetric outline */
const sym = half => poly([...half, ...half.slice().reverse().map(([x, y]) => [100 - x, y])]);
function starPts(cx, cy, n, r0, r1, turn = -90) {
  const out = []; for (let i = 0; i < n * 2; i++) { const a = (turn + i * 180 / n) * Math.PI / 180, r = i % 2 ? r1 : r0; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
function sunRays() {
  const out = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * 22.5 - 90) * Math.PI / 180, long = i % 2 === 0, r1 = long ? 47 : 38, w = long ? 0.17 : 0.13;
    out.push(poly([[50 + 20 * Math.cos(a - w), 50 + 20 * Math.sin(a - w)], [50 + r1 * Math.cos(a), 50 + r1 * Math.sin(a)], [50 + 20 * Math.cos(a + w), 50 + 20 * Math.sin(a + w)]]));
  }
  return out;
}
function waves() {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const y0 = 26 + k * 20, top = [], bot = [];
    for (let i = 0; i <= 20; i++) { const x = 6 + i * 4.4, s = Math.sin(i / 20 * Math.PI * 4) * 4.5; top.push([x, y0 + s]); bot.push([x, y0 + 9 + s]); }
    out.push(poly([...top, ...bot.reverse()]));
  }
  return out;
}

/** id → { name, kind: 'beast'|'bird'|'plant'|'thing'|'sky'|'sea', parts, holes?, lines? } */
export const CHARGES = {
  stag: { name: 'Stag', kind: 'beast', parts: [
    'M12 33Q13 28 19 26L25 23L28 24L33 17L32 26Q37 33 41 42Q56 39 73 41Q82 41 85 45L90 42L88 50Q88 58 83 64L84 78L81 95L76 95L78 80L75 69L72 74L71 95L66 95L67 72L65 66L50 66L48 71L47 95L42 95L42 73L40 71L37 95L32 95L35 72Q33 64 33 56Q32 48 29 42L22 37L14 37Z',
    'M24 24L25 15L19 9L21 7L26 12L27 4L30 4L29 13L33 9L36 2L39 3L36 11L30 19Z',
    'M30 22L37 16L41 7L44 8L41 17L46 14L47 16L40 21L33 25Z'],
    lines: ['M17 31L19 31', 'M42 70L45 66', 'M73 66L76 70'] },
  lion: { name: 'Lion', kind: 'beast', parts: [
    // passant: a big ragged mane, walking, tail curled up with a tuft
    'M30 44Q56 38 74 42Q82 43 84 50L84 60L82 66L84 80L82 94L77 94L78 82L75 70L71 76L70 94L65 94L66 74L62 67L48 67L47 76L48 94L43 94L42 78L39 72L37 94L32 94L34 74Q28 64 28 52Z',
    poly(starPts(25, 34, 13, 20, 14.5, -90)), ell(13, 38, 9, 7, -12),
    'M82 50Q93 47 92 38Q91 31 93 27L96 28Q94 33 95 38Q96 51 84 55Z', 'M93 29L87 22L93 24L96 18L98 27Z'],
    holes: [circle(15, 34, 1.6)],
    lines: ['M5 41L12 42', 'M44 80L48 76', 'M66 80L70 76'] },
  wolf: { name: 'Wolf', kind: 'beast', parts: [
    'M6 40L18 32L20 22L24 30L28 22L30 31Q36 36 40 42Q58 40 74 42Q82 43 84 48L84 62L82 66L84 80L81 95L76 95L78 82L74 70L71 76L70 95L65 95L66 74L62 67L48 67L47 76L48 95L43 95L42 78L39 72L37 95L32 95L34 74Q30 64 30 54L24 48L14 46L6 44Z',
    'M83 48Q94 52 96 66Q97 76 92 82Q92 70 86 62Z'],
    holes: [circle(21, 37, 1.5)],
    lines: ['M6 42L14 43'] },
  boar: { name: 'Boar', kind: 'beast', parts: [
    'M6 48L10 42Q16 36 26 34L30 28L33 34Q40 28 50 30L54 26L58 31L64 28L68 33L74 32Q84 36 86 46L90 44L88 52Q88 62 82 68L82 84L77 84L77 72L70 74L70 84L65 84L64 72L44 72L42 84L37 84L37 74L32 74L30 84L25 84L26 70Q20 62 14 58L8 56L4 52Z'],
    holes: [circle(22, 44, 1.6)],
    lines: ['M10 52Q14 46 18 52', 'M8 50L4 46'] },
  horse: { name: 'Horse', kind: 'beast', parts: [
    'M10 34L20 18L22 10L26 16L32 18Q38 26 40 38Q56 36 72 38Q84 40 86 50L86 62L84 66L86 80L84 95L79 95L80 82L76 70L73 76L72 95L67 95L68 74L64 68L48 68L47 76L48 95L43 95L42 78L39 72L37 95L32 95L34 74Q32 62 32 52L28 40L18 42L12 42L8 38Z',
    'M86 48Q96 54 94 74Q92 84 96 90Q86 84 86 70Z',
    'M22 14L28 16Q36 22 38 32L32 30Q30 22 24 20Z'],
    holes: [circle(22, 26, 1.5)],
    lines: ['M10 38L14 38'] },
  eagle: { name: 'Eagle', kind: 'bird', parts: [
    sym([[50, 24], [44, 25], [40, 30], [31, 22], [20, 14], [8, 10], [4, 14], [11, 20], [3, 26], [12, 30], [5, 36], [14, 40], [8, 46], [18, 48], [14, 55], [27, 54], [38, 50], [40, 60], [35, 66], [28, 74], [36, 73], [33, 80], [41, 73], [44, 72], [40, 90], [46, 86], [50, 94]]),
    circle(50, 18, 7.5),
    'M44 15L35 19L44 22Z'],
    holes: [circle(48, 16, 1.4)],
    lines: ['M50 30L50 62', 'M20 30L36 40', 'M80 30L64 40'] },
  raven: { name: 'Raven', kind: 'bird', parts: [
    'M14 30L24 26Q32 22 38 26Q44 30 46 40Q60 38 74 52L94 60L80 62L88 70L72 66Q62 72 52 70L54 84L60 88L48 88L48 72L44 72L42 84L48 88L36 88L38 72Q30 62 32 46Q30 38 26 34L14 32Z'],
    holes: [circle(31, 29, 1.6)],
    lines: ['M50 48Q62 52 72 62'] },
  tower: { name: 'Tower', kind: 'thing', parts: [
    sym([[50, 8], [44, 8], [44, 15], [38, 15], [38, 8], [29, 8], [29, 24], [33, 28], [33, 88], [26, 92], [26, 95], [50, 95]])],
    holes: ['M44 95L44 76Q44 68 50 68Q56 68 56 76L56 95Z', 'M47 40L47 52L53 52L53 40Q53 36 50 36Q47 36 47 40Z'],
    lines: ['M33 30L67 30', 'M33 58L67 58'] },
  castle: { name: 'Gatehouse', kind: 'thing', parts: [
    'M8 30L8 20L14 20L14 26L18 26L18 20L24 20L24 26L28 26L28 20L34 20L34 44L66 44L66 20L72 20L72 26L76 26L76 20L82 20L82 26L86 26L86 20L92 20L92 30L88 34L88 90L12 90L12 34Z',
    'M38 44L38 36L43 36L43 40L48 40L48 36L52 36L52 40L57 40L57 36L62 36L62 44Z'],
    holes: ['M40 90L40 66Q40 56 50 56Q60 56 60 66L60 90Z', 'M20 40L20 50L26 50L26 40Z', 'M74 40L74 50L80 50L80 40Z'],
    lines: ['M44 60L44 90', 'M50 56L50 90', 'M56 60L56 90'] },
  crown: { name: 'Crown', kind: 'thing', parts: [
    sym([[50, 22], [45, 50], [34, 30], [29, 54], [17, 34], [22, 68], [22, 80], [50, 80]]),
    circle(50, 19, 4.5), circle(34, 27, 4), circle(17, 31, 4), circle(66, 27, 4), circle(83, 31, 4)],
    lines: ['M22 68L78 68'], holes: [circle(36, 74, 2.4), circle(50, 74, 2.4), circle(64, 74, 2.4)] },
  key: { name: 'Key', kind: 'thing', parts: [
    circle(50, 22, 15), 'M46 34L54 34L54 92L46 92Z', 'M54 70L67 70L67 77L54 77Z', 'M54 82L64 82L64 90L54 90Z'],
    holes: [circle(50, 22, 7)] },
  sword: { name: 'Sword', kind: 'thing', parts: [
    'M45 24L50 4L55 24L55 70L45 70Z', 'M28 69L72 69L72 76L28 76Z', 'M47 76L53 76L53 89L47 89Z', circle(50, 93, 5)],
    lines: ['M50 12L50 66'] },
  hammer: { name: 'Hammer', kind: 'thing', parts: ['M22 12L78 12L78 18L84 18L84 30L78 30L78 34L22 34L22 30L16 30L16 18L22 18Z', 'M46 34L54 34L56 94L44 94Z'],
    lines: ['M22 23L78 23'] },
  anvil: { name: 'Anvil', kind: 'thing', parts: ['M5 31Q22 29 30 29L85 29L85 42L71 44L63 58L73 72L75 83L25 83L27 72L37 58L31 44Q17 42 5 31Z'],
    lines: ['M31 44L71 44'] },
  ship: { name: 'Ship', kind: 'sea', parts: [
    'M6 64L94 64L82 84L20 84Z', 'M48 10L52 10L52 64L48 64Z', 'M26 18Q50 27 74 18L71 57Q50 51 29 57Z', 'M52 8L68 12L52 16Z'],
    lines: ['M30 37Q50 43 70 37', 'M14 72L88 72'] },
  anchor: { name: 'Anchor', kind: 'sea', parts: [
    circle(50, 13, 8), 'M47 20L53 20L53 84L47 84Z', 'M33 26L67 26L67 32L33 32Z',
    'M12 66L20 57L28 66L23 68Q27 82 50 83Q73 82 77 68L72 66L80 57L88 66Q86 90 50 92Q14 90 12 66Z'],
    holes: [circle(50, 13, 3.8)] },
  fish: { name: 'Fish', kind: 'sea', parts: ['M6 50Q30 28 62 40L88 25L83 50L88 75L62 60Q30 72 6 50Z', 'M36 36L48 26L52 38Z'],
    holes: [circle(19, 47, 2.6)], lines: ['M30 42Q34 50 30 58', 'M44 50L70 50'] },
  waves: { name: 'Waves', kind: 'sea', parts: waves() },
  sun: { name: 'Sun', kind: 'sky', parts: [circle(50, 50, 21), ...sunRays()], lines: [circle(50, 50, 13)] },
  moon: { name: 'Crescent', kind: 'sky', parts: [circle(50, 50, 36)], holes: [circle(62, 42, 31)] },
  star: { name: 'Star', kind: 'sky', parts: [poly(starPts(50, 52, 5, 46, 19))] },
  compass: { name: 'Eight-point star', kind: 'sky', parts: [poly(starPts(50, 50, 8, 46, 16))], lines: [circle(50, 50, 6)] },
  tree: { name: 'Oak tree', kind: 'plant', parts: [
    'M43 94L46 62L37 54L41 51L47 57L49 44L52 57L58 49L62 52L55 62L57 94Z',
    circle(50, 30, 21), circle(29, 43, 15), circle(71, 43, 15), circle(37, 20, 13), circle(63, 20, 13), circle(50, 48, 14)],
    lines: ['M34 94L66 94'] },
  pine: { name: 'Pine', kind: 'plant', parts: [
    sym([[50, 4], [36, 30], [42, 30], [28, 52], [36, 52], [20, 76], [46, 76], [46, 94], [50, 94]])] },
  wheat: { name: 'Wheat sheaf', kind: 'plant', parts: [
    'M38 94L46 50L54 50L62 94Z',
    ell(50, 22, 5, 13), ell(38, 28, 5, 12, -25), ell(62, 28, 5, 12, 25), ell(28, 38, 4.5, 11, -45), ell(72, 38, 4.5, 11, 45),
    ell(44, 40, 4.5, 10, -12), ell(56, 40, 4.5, 10, 12)],
    lines: ['M38 66L62 66', 'M38 70L62 70', 'M50 50L50 92', 'M44 52L40 92', 'M56 52L60 92'] },
  rose: { name: 'Rose', kind: 'plant', parts: [
    circle(50, 28, 16), circle(71, 44, 16), circle(63, 69, 16), circle(37, 69, 16), circle(29, 44, 16),
    poly(starPts(50, 52, 5, 44, 30, -54))],
    lines: [circle(50, 52, 12), circle(50, 52, 4)] },
  lily: { name: 'Lily', kind: 'plant', parts: [
    'M50 4Q63 22 56 44L44 44Q37 22 50 4Z',
    'M44 46Q24 47 17 31Q12 19 23 15Q20 28 31 36Q38 40 44 39Z', 'M56 46Q76 47 83 31Q88 19 77 15Q80 28 69 36Q62 40 56 39Z',
    'M32 45L68 45L68 54L32 54Z',
    'M45 54L40 70Q31 78 25 70Q29 84 44 77L50 62L56 77Q71 84 75 70Q69 78 60 70L55 54Z'] },
  heart: { name: 'Heart', kind: 'thing', parts: ['M50 88Q14 62 10 38Q8 18 28 14Q42 13 50 28Q58 13 72 14Q92 18 90 38Q86 62 50 88Z'] },
  bell: { name: 'Bell', kind: 'thing', parts: [circle(50, 14, 6), 'M29 72Q29 30 50 21Q71 30 71 72L80 80L20 80Z', circle(50, 86, 6)],
    holes: [circle(50, 14, 2.8)], lines: ['M28 66L72 66'] },
  flame: { name: 'Flame', kind: 'thing', parts: ['M50 4Q66 28 62 44Q72 38 70 24Q87 46 81 66Q75 92 50 93Q25 92 19 66Q15 48 30 33Q30 48 38 50Q30 28 50 4Z'],
    lines: ['M50 90Q36 82 40 66Q44 56 50 50Q52 62 58 66Q62 78 50 90'] },
  mountain: { name: 'Mountain', kind: 'thing', parts: ['M3 88L33 30L44 46L60 16L97 88Z'],
    lines: ['M33 30L28 44L36 40L40 46', 'M60 16L53 32L61 28L66 34L68 26'] },
  chalice: { name: 'Cup', kind: 'thing', parts: [sym([[50, 14], [26, 14], [28, 34], [36, 48], [46, 54], [46, 76], [32, 84], [32, 90], [50, 90]])],
    lines: ['M28 22L72 22'] },
  book: { name: 'Open book', kind: 'thing', parts: ['M6 26Q28 18 49 28L49 82Q28 72 6 80Z', 'M51 28Q72 18 94 26L94 80Q72 72 51 82Z'],
    lines: ['M14 38Q28 33 42 39', 'M14 48Q28 43 42 49', 'M14 58Q28 53 42 59', 'M58 39Q72 33 86 38', 'M58 49Q72 43 86 48', 'M58 59Q72 53 86 58'] },
  // ordinaries: bands across the whole field (no x / y / scale; mirror flips a diagonal one)
  fess:    { name: 'Band across', kind: 'ordinary' },
  pale:    { name: 'Band down', kind: 'ordinary' },
  bend:    { name: 'Diagonal band', kind: 'ordinary' },
  chevron: { name: 'Chevron', kind: 'ordinary' },
  cross:   { name: 'Cross', kind: 'ordinary' },
  saltire: { name: 'Diagonal cross', kind: 'ordinary' },
  chief:   { name: 'Top band', kind: 'ordinary' },
  pile:    { name: 'Wedge', kind: 'ordinary' },
  canton:  { name: 'Corner square', kind: 'ordinary' },
};
export const isOrdinary = id => CHARGES[id]?.kind === 'ordinary';
export const CHARGE_KINDS = { beast: 'Beasts', bird: 'Birds', sea: 'Sea', sky: 'Sky', plant: 'Plants', thing: 'Things', ordinary: 'Bands' };

// ------------------------------------------------------------------ the format
const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v, d) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : typeof v === 'string' && PALETTE[v] ? PALETTE[v].hex : d);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const r3 = n => Math.round(n * 1000) / 1000;
/** The plain default a brand-new editor starts from. */
export const DEFAULT_BANNER = { format: BANNER_FORMAT, v: BANNER_VERSION, field: { division: 'plain', colors: [PALETTE.blue.hex] },
  layers: [{ charge: 'tower', color: PALETTE.silver.hex, x: 0.5, y: 0.45, scale: 0.6, mirror: false, rot: 0 }], border: null };

/** A clean v1 banner from anything (a code string, an older/newer object); null / undefined stay null. */
export function normalizeBanner(raw) {
  if (raw == null) return null;
  if (typeof raw === 'string') { const s = raw.trim(); if (!s) return null; if (s[0] === '{') { try { return normalizeBanner(JSON.parse(s)); } catch { return null; } } return decodeBanner(s); }
  if (typeof raw !== 'object') return null;
  const div = DIVISIONS[raw.field?.division] ? raw.field.division : 'plain';
  const cols = (Array.isArray(raw.field?.colors) ? raw.field.colors : []).map(c => hex(c, null)).filter(Boolean);
  const want = DIVISIONS[div].colors;
  const fallback = [PALETTE.blue.hex, PALETTE.silver.hex, PALETTE.red.hex];
  while (cols.length < want) cols.push(fallback.find(c => !cols.includes(c)));
  const out = { format: BANNER_FORMAT, v: BANNER_VERSION, field: { division: div, colors: cols.slice(0, want) }, layers: [], border: null };
  if (typeof raw.name === 'string' && raw.name.trim()) out.name = raw.name.trim().slice(0, 40);
  for (const l of (Array.isArray(raw.layers) ? raw.layers : []).slice(0, 16)) {
    if (!l || !CHARGES[l.charge] || out.layers.length >= MAX_LAYERS) continue;
    const L = { charge: l.charge, color: hex(l.color, PALETTE.gold.hex) };
    if (!isOrdinary(l.charge)) Object.assign(L, { x: r3(num(l.x, 0, 1, 0.5)), y: r3(num(l.y, 0, 1, 0.45)), scale: r3(num(l.scale, 0.08, 1.2, 0.6)), rot: Math.round(num(l.rot, -180, 180, 0)) });
    L.mirror = !!l.mirror;
    out.layers.push(L);
  }
  if (raw.border && typeof raw.border === 'object') out.border = { color: hex(raw.border.color, PALETTE.gold.hex), width: r3(num(raw.border.width, 0.03, 0.16, 0.08)) };
  if (BANNER_SHAPES[raw.shape]) out.shape = raw.shape;
  return out;
}

// compact code: "1_<division>[.<shape>]_<c>-<c>_<layer>~<layer>_<border>[_<name>]"; shape = BANNER_SHAPES code (none in
// older codes: they keep the item's own outline); colour = palette code or 6 hex digits;
// layer = charge.colour[.x.y.scale][.m][.r<deg>] (x/y/scale in percent); border = colour.width-in-percent or "-"
const cc = h => { const id = paletteId(h); return id ? PALETTE[id].code : h.slice(1); };
const dc = s => (BY_CODE.has(s) ? PALETTE[BY_CODE.get(s)].hex : /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toLowerCase() : null);
export function encodeBanner(b0) {
  const b = normalizeBanner(b0); if (!b) return '';
  const layers = b.layers.map(l => {
    const p = [l.charge, cc(l.color)];
    if (!isOrdinary(l.charge)) p.push(Math.round(l.x * 100), Math.round(l.y * 100), Math.round(l.scale * 100));
    if (l.mirror) p.push('m'); if (l.rot) p.push('r' + l.rot);
    return p.join('.');
  }).join('~');
  const parts = [BANNER_VERSION, b.field.division + (b.shape ? '.' + BANNER_SHAPES[b.shape].code : ''), b.field.colors.map(cc).join('-'), layers || '-', b.border ? `${cc(b.border.color)}.${Math.round(b.border.width * 100)}` : '-'];
  if (b.name) parts.push(encodeURIComponent(b.name).replace(/_/g, '%5F'));
  return parts.join('_');
}
export function decodeBanner(code) {
  const p = String(code || '').split('_'); if (p.length < 5 || p[0] !== '1') return null;
  const layers = p[3] === '-' ? [] : p[3].split('~').map(s => {
    const q = s.split('.'), L = { charge: q[0], color: dc(q[1] || '') };
    let i = 2;
    if (!isOrdinary(q[0])) { L.x = +q[2] / 100; L.y = +q[3] / 100; L.scale = +q[4] / 100; i = 5; }
    for (; i < q.length; i++) { if (q[i] === 'm') L.mirror = true; else if (q[i][0] === 'r') L.rot = +q[i].slice(1); }
    return L;
  });
  let border = null; if (p[4] !== '-') { const [c, w] = p[4].split('.'); border = { color: dc(c), width: +w / 100 }; }
  let name; try { name = p[5] ? decodeURIComponent(p[5]) : undefined; } catch { name = undefined; }
  const [division, sc] = p[1].split('.');
  return normalizeBanner({ name, field: { division, colors: p[2].split('-').map(dc) }, layers, border, shape: SHAPE_BY_CODE.get(sc) });
}

// ------------------------------------------------------------------ "Generate for me": seeded, heraldically sensible
function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// words in a name that call for a charge or a colour (plain English, so "Oakridge Watch" gets a tree and a tower)
const WORD_CHARGES = [
  [/stag|deer|hart|elk|antler/, 'stag'], [/lion|pride|mane/, 'lion'], [/wolf|wolves|hound/, 'wolf'], [/boar|hog|tusk/, 'boar'],
  [/horse|steed|mare|rider|riding|stallion/, 'horse'], [/eagle|hawk|falcon|kestrel|gull|wing/, 'eagle'], [/raven|crow|rook|night/, 'raven'],
  [/tower|keep|watch|ward/, 'tower'], [/castle|gate|fort|hold|wall/, 'castle'], [/crown|king|queen|royal|court|throne|prince/, 'crown'],
  [/key|lock|vault/, 'key'], [/sword|blade|steel|war|soldier|guard/, 'sword'], [/hammer|smith|forge|anvil|iron/, 'anvil'],
  [/ship|sail|harbou?r|port|fleet/, 'ship'], [/anchor|dock|tide/, 'anchor'], [/fish|river|brook|salmon|trout/, 'fish'], [/sea|wave|water|bright/, 'waves'],
  [/sun|dawn|day|gold|summer|bright/, 'sun'], [/moon|dusk|silver/, 'moon'], [/star|north|guide/, 'star'], [/oak|tree|wood|forest|grove|leaf/, 'tree'],
  [/pine|fir|frost|winter/, 'pine'], [/wheat|field|farm|harvest|barley|grain|bread/, 'wheat'], [/rose|bloom|garden/, 'rose'],
  [/lily|marsh|pond/, 'lily'], [/heart|love|kind/, 'heart'], [/bell|church|temple|chapel/, 'bell'], [/fire|flame|blaze|burn|ash/, 'flame'],
  [/mountain|stone|peak|high|hill|moor|rock|reach/, 'mountain'], [/cup|feast|inn|wine/, 'chalice'], [/book|scholar|lore|sage|tome/, 'book'],
  [/hammer|mallet/, 'hammer'], [/compass|wind|road|way/, 'compass'],
];
const WORD_COLORS = [[/red|crimson|blood|fire|flame|rose|ash/, 'red'], [/blue|sea|tide|water|river/, 'blue'], [/sky|gull|cloud|air/, 'sky'],
  [/green|wood|oak|forest|grove|leaf|moss|fen/, 'green'], [/black|night|raven|dusk|shadow|iron/, 'black'], [/purple|royal|court|king|queen/, 'purple'],
  [/gold|sun|dawn|wheat|honey|crown/, 'gold'], [/silver|moon|frost|snow|winter|white/, 'silver'], [/wine|plum|bramble/, 'wine'],
  [/orange|amber|autumn|fox/, 'orange'], [/teal|marsh|lake/, 'teal'], [/brown|earth|mud|bear/, 'brown'], [/steel|stone|grey|gray/, 'steel']];
const METALS = ['gold', 'silver', 'cream'], COLOURS = ['red', 'blue', 'green', 'black', 'purple', 'wine', 'orange', 'sky', 'teal', 'brown', 'steel'];
const BEASTLY = ['stag', 'lion', 'wolf', 'boar', 'horse', 'eagle', 'raven'];
const ANY_CHARGE = Object.keys(CHARGES).filter(id => !isOrdinary(id));

/** Same text ⇒ same banner. opts.variant (0, 1, 2…) gives another design for the same name ("Another one").
 *  Rule of tincture: a charge or band is a metal on colours and a colour on metals; a split field pairs a metal and a colour. */
export function generateBanner(text = '', opts = {}) {
  const words = String(text).toLowerCase();
  const R = rng(hash32(`${words}|${opts.variant || 0}`));
  const pick = a => a[Math.floor(R() * a.length)];
  const hits = (table, max) => { const out = []; for (const [re, v] of table) if (re.test(words) && !out.includes(v)) out.push(v); return out.slice(0, max); };
  const wantCharges = hits(WORD_CHARGES, 3), wantColors = hits(WORD_COLORS, 3);
  const wantMetal = wantColors.find(c => PALETTE[c].metal), wantColour = wantColors.find(c => !PALETTE[c].metal);
  const metal = wantMetal || pick(METALS.slice(0, 2).concat(R() < 0.2 ? ['cream'] : []));
  const colour = wantColour || pick(COLOURS.slice(0, R() < 0.7 ? 5 : COLOURS.length));
  const colour2 = pick(COLOURS.filter(c => c !== colour));
  const H = id => PALETTE[id].hex;
  // field: plain colour (most common), plain metal, or a split of metal + colour
  const style = R();
  let division = 'plain', field;
  if (style < 0.42) field = [H(colour)];
  else if (style < 0.55) field = [H(metal)];
  else {
    division = pick(['pale', 'fess', 'bend', 'quarterly', 'quarterly', 'saltire', 'chevron', 'paly', 'barry', 'gyronny', 'chequy', 'bendy', 'pale', 'fess']);
    field = R() < 0.5 ? [H(colour), H(metal)] : [H(metal), H(colour)];
  }
  const plain = division === 'plain', onMetal = plain && PALETTE[paletteId(field[0])].metal;
  // a charge colour that reads on everything under it
  const chargeColor = () => {
    if (plain) return onMetal ? (R() < 0.5 ? H(colour) : H(pick(['black', colour2, colour]))) : H(metal === 'cream' ? 'gold' : metal);
    // over a metal + colour split: a colour that differs from both halves (dark against the metal, apart from the colour)
    const ok = c => !field.includes(H(c)) && Math.abs(luma(H(c)) - luma(H(metal))) > 0.3 && Math.abs(luma(H(c)) - luma(H(colour))) > 0.12;
    const cands = (R() < 0.5 ? ['black', colour2] : [colour2, 'black']).concat(['red', 'blue', 'green', 'purple', 'black']);
    return H(cands.find(ok) || (luma(H(colour)) < 0.3 ? 'red' : 'black'));
  };
  // a dark band colour for a split field: black, unless the field's own colour is dark too
  const dark = H(luma(H(colour)) < 0.3 ? (luma(H(colour2)) < 0.3 ? 'red' : colour2) : 'black');
  const main = wantCharges[0] || pick(R() < 0.55 ? BEASTLY : ANY_CHARGE);
  const layers = [];
  const busy = ['chequy', 'bendy', 'gyronny', 'paly', 'barry'].includes(division);
  const layout = busy ? 'none' : R();
  if (busy) {   // stripes and checks are the design; at most a small charge on a band
    if (R() < 0.5) { layers.push({ charge: 'chief', color: plain ? H(metal) : dark }); layers.push({ charge: main, color: H(metal), x: 0.5, y: 0.14, scale: 0.26 }); }
  } else if (layout < 0.45) {                       // one big charge in the middle
    layers.push({ charge: main, color: chargeColor(), x: 0.5, y: 0.46, scale: plain ? 0.66 : 0.6 });
  } else if (layout < 0.6) {                        // a band across with three small charges, or one charge on it
    const band = pick(['fess', 'bend', 'chevron', 'pale']);
    const bandCol = plain ? (onMetal ? H(colour) : H(metal)) : dark;
    layers.push({ charge: band, color: bandCol });
    const small = wantCharges[1] || wantCharges[0] || pick(['star', 'rose', 'moon', 'compass', 'key', 'heart', 'bell']);
    if (plain && (band === 'chevron' || band === 'fess')) {
      const c = onMetal ? H(colour === 'black' ? colour2 : 'black') : H(metal);
      const spots = band === 'chevron' ? [[0.24, 0.22], [0.76, 0.22], [0.5, 0.74]] : [[0.25, 0.2], [0.75, 0.2], [0.5, 0.75]];
      for (const [x, y] of spots) layers.push({ charge: small, color: c, x, y, scale: 0.24 });
    } else layers.push({ charge: main, color: plain ? (onMetal ? H(colour2) : H(metal === 'gold' ? 'silver' : 'gold')) : H(metal), x: 0.5, y: 0.46, scale: 0.4 });
  } else if (layout < 0.78) {                       // a top band holding small charges, the main charge below
    const chiefCol = plain ? (onMetal ? H(colour) : H(metal)) : dark;
    layers.push({ charge: 'chief', color: chiefCol });
    const small = wantCharges[1] || pick(['star', 'rose', 'moon', 'crown', 'key']);
    const onChief = plain && !onMetal ? H(colour) : H(plain ? metal : 'gold');
    layers.push({ charge: small, color: luma(onChief) > 0.5 === luma(chiefCol) > 0.5 ? (luma(chiefCol) > 0.5 ? H('black') : H(metal)) : onChief, x: 0.5, y: 0.14, scale: 0.22 });
    layers.push({ charge: main, color: chargeColor(), x: 0.5, y: 0.58, scale: 0.5 });
  } else if (layout < 0.9) {                        // three of a kind, two above one
    const c = chargeColor();
    for (const [x, y] of [[0.28, 0.27], [0.72, 0.27], [0.5, 0.66]]) layers.push({ charge: wantCharges[0] || pick(['star', 'rose', 'crown', 'key', 'bell', 'heart', 'moon', 'wheat', 'fish', 'anvil']), color: c, x, y, scale: 0.3 });
    for (let i = 1; i < layers.length; i++) layers[i].charge = layers[0].charge;
  } else {                                          // a corner square with a small charge, the main charge
    layers.push({ charge: 'canton', color: plain ? (onMetal ? H(colour) : H(metal)) : dark });
    layers.push({ charge: wantCharges[1] || 'star', color: plain && !onMetal ? H(colour) : H(plain ? metal : 'gold'), x: 0.19, y: 0.16, scale: 0.2 });
    layers.push({ charge: main, color: chargeColor(), x: 0.56, y: 0.55, scale: 0.52 });
  }
  // a gold or silver border sometimes (never the same colour as the field edge)
  let border = null;
  if (R() < 0.3) { const bc = plain && onMetal ? H(colour) : H(metal === 'cream' ? 'gold' : metal); if (!field.includes(bc)) border = { color: bc, width: 0.07 }; }
  return normalizeBanner({ name: opts.name ?? (String(text).trim() || undefined), field: { division, colors: field }, layers: layers.slice(0, MAX_LAYERS), border });
}

/** A random banner (the editor's Randomise): a generated one from a random seed. */
export const randomBanner = () => generateBanner(Math.random().toString(36).slice(2), { name: '' });

/** HOOK (not wired — costs money): a true AI-picture option. The lead must ask the owner first (fal.ai is characters
 *  only and every paid call is the owner's call). If he says yes, set enabled + paint(prompt) → a data URL, and the
 *  editor can lay that picture into the field as a layer kind 'picture'. Until then the procedural generator is it. */
export const BANNER_AI = { enabled: false, async paint(/* prompt */) { throw new Error('AI banner painting is not set up'); } };

// ------------------------------------------------------------------ painting on a 2D canvas
const P2D = typeof Path2D === 'function' ? Path2D : null;
const pathCache = new Map();
const path = d => { if (!pathCache.has(d)) pathCache.set(d, new P2D(d)); return pathCache.get(d); };
/** Field outlines, in a w × h box. poly: [[x, y]…] in 0..1 of the box (a shield's own outline, js/brand.js). */
export function shapePath(shape, w, h, polyPts) {
  const p = new P2D();
  if (shape === 'poly' && polyPts?.length > 2) { polyPts.forEach(([x, y], i) => (i ? p.lineTo(x * w, y * h) : p.moveTo(x * w, y * h))); p.closePath(); }
  else if (shape === 'heater') { p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, h * 0.42); p.quadraticCurveTo(w, h * 0.84, w / 2, h); p.quadraticCurveTo(0, h * 0.84, 0, h * 0.42); p.closePath(); }
  else if (shape === 'round') p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (shape === 'kite') { p.moveTo(0, h * 0.14); p.quadraticCurveTo(w / 2, -h * 0.05, w, h * 0.14); p.lineTo(w, h * 0.32); p.quadraticCurveTo(w * 0.92, h * 0.72, w / 2, h); p.quadraticCurveTo(w * 0.08, h * 0.72, 0, h * 0.32); p.closePath(); }
  else if (shape === 'pennon') { p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, h); p.lineTo(w / 2, h * 0.8); p.lineTo(0, h); p.closePath(); }
  // banner shapes (BANNER_SHAPES): hanging from the top edge, so the fly end is at the bottom
  else if (shape === 'pennant') { p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w * 0.62, h * 0.7); p.lineTo(w / 2, h); p.lineTo(w * 0.38, h * 0.7); p.closePath(); }
  else if (shape === 'swallowtail') { p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, h); p.lineTo(w / 2, h * 0.66); p.lineTo(0, h); p.closePath(); }
  else if (shape === 'gonfalon') {
    p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, h * 0.74);
    for (const [x, y] of [[5 / 6, 1], [2 / 3, 0.8], [1 / 2, 1], [1 / 3, 0.8], [1 / 6, 1], [0, 0.74]]) p.lineTo(w * x, h * y);
    p.closePath();
  }
  else p.rect(0, 0, w, h);
  return p;
}

function paintField(g, b, w, h) {
  const [c0, c1 = c0, c2 = c1] = b.field.colors, d = b.field.division;
  g.fillStyle = c0; g.fillRect(0, 0, w, h);
  g.fillStyle = c1;
  const P = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.fill(); };
  if (d === 'pale') g.fillRect(w / 2, 0, w / 2, h);
  else if (d === 'fess') g.fillRect(0, h / 2, w, h / 2);
  else if (d === 'bend') P([[0, 0], [1, 1], [0, 1]]);
  else if (d === 'bendSinister') P([[1, 0], [1, 1], [0, 1]]);
  else if (d === 'quarterly') { g.fillRect(w / 2, 0, w / 2, h / 2); g.fillRect(0, h / 2, w / 2, h / 2); }
  else if (d === 'saltire') { P([[0, 0], [0.5, 0.5], [0, 1]]); P([[1, 0], [0.5, 0.5], [1, 1]]); }
  else if (d === 'chevron') P([[0, 1], [0, 0.88], [0.5, 0.38], [1, 0.88], [1, 1]]);
  else if (d === 'tierced') { g.fillRect(w / 3, 0, w / 3, h); g.fillStyle = c2; g.fillRect(w * 2 / 3, 0, w / 3, h); }
  else if (d === 'paly') for (let i = 1; i < 6; i += 2) g.fillRect(w * i / 6, 0, w / 6, h);
  else if (d === 'barry') for (let i = 1; i < 6; i += 2) g.fillRect(0, h * i / 6, w, h / 6);
  else if (d === 'bendy') for (let i = -6; i <= 6; i++) { const a = i / 3, b2 = a + 1 / 6; P([[a, 0], [b2, 0], [b2 + 1, 1], [a + 1, 1]]); }
  else if (d === 'chequy') { const n = 5, m = Math.max(4, Math.round(n * h / w)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i + j) % 2) g.fillRect(w * i / n, h * j / m, w / n + 0.5, h / m + 0.5); }
  else if (d === 'gyronny') { const c = [0.5, 0.5], E = [[0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5], [0, 0]]; for (let i = 0; i < 8; i += 2) P([c, E[i], E[i + 1]]); }
}

function paintOrdinary(g, l, w, h) {
  const s = Math.min(w, h), t = s * 0.26;   // band thickness
  g.fillStyle = l.color; g.strokeStyle = 'rgba(20,16,12,0.55)'; g.lineWidth = Math.max(1, s * 0.012);
  const mir = l.mirror;
  g.save(); if (mir) { g.translate(w, 0); g.scale(-1, 1); }
  g.beginPath();
  switch (l.charge) {
    case 'fess': g.rect(-2, h * 0.46 - t / 2, w + 4, t); break;
    case 'pale': g.rect(w / 2 - t / 2, -2, t, h + 4); break;
    case 'chief': g.rect(-2, -2, w + 4, h * 0.28 + 2); break;
    case 'canton': g.rect(-2, -2, w * 0.38 + 2, h * 0.32 + 2); break;
    case 'cross': g.rect(-2, h * 0.42 - t * 0.4, w + 4, t * 0.8); g.rect(w / 2 - t * 0.4, -2, t * 0.8, h + 4); break;
    case 'bend': case 'saltire': {
      const band = (x0, y0, x1, y1) => { const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a) * t * 0.45, ny = Math.cos(a) * t * 0.45; g.moveTo(x0 + nx, y0 + ny); g.lineTo(x1 + nx, y1 + ny); g.lineTo(x1 - nx, y1 - ny); g.lineTo(x0 - nx, y0 - ny); g.closePath(); };
      band(-w * 0.05, -h * 0.05, w * 1.05, h * 1.05); if (l.charge === 'saltire') band(w * 1.05, -h * 0.05, -w * 0.05, h * 1.05); break;
    }
    case 'chevron': { const y = h * 0.42, k = t * 0.95; g.moveTo(-2, h * 0.86); g.lineTo(w / 2, y); g.lineTo(w + 2, h * 0.86); g.lineTo(w + 2, h * 0.86 + k); g.lineTo(w / 2, y + k); g.lineTo(-2, h * 0.86 + k); g.closePath(); break; }
    case 'pile': g.moveTo(w * 0.18, -2); g.lineTo(w * 0.82, -2); g.lineTo(w / 2, h * 0.86); g.closePath(); break;
  }
  g.fill('nonzero'); g.stroke();
  g.restore();
}

let scratch = null;
function layerCanvas(size) {
  if (!scratch) scratch = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  if (scratch.width < size) { scratch.width = scratch.height = size; }
  return scratch;
}
/** One charge, outlined, in its colour, into a square of `size` px at (cx, cy) on g. */
export function paintCharge(g, id, color, cx, cy, size, { mirror = false, rot = 0, outline = 'rgba(22,16,10,0.85)' } = {}) {
  const C = CHARGES[id]; if (!C?.parts) return;
  const px = Math.max(8, Math.ceil(size * 1.25)), L = layerCanvas(px), x = L.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, px, px);
  const k = size / 100, o = (px - size) / 2;
  x.setTransform(k, 0, 0, k, o, o);
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.strokeStyle = outline; x.lineWidth = 5.5;                      // outline: every part's stroke first, then the fills
  for (const d of C.parts) x.stroke(path(d));
  x.fillStyle = color; for (const d of C.parts) x.fill(path(d));
  x.globalCompositeOperation = 'destination-out'; for (const d of C.holes || []) x.fill(path(d));
  x.globalCompositeOperation = 'source-atop'; x.strokeStyle = outline; x.lineWidth = 3;
  for (const d of C.holes || []) x.stroke(path(d));
  x.lineWidth = 2.2; for (const d of C.lines || []) x.stroke(path(d));
  // a little light from the top-left so the charge reads as painted, not printed
  const gr = x.createLinearGradient(0, 0, 100, 100); gr.addColorStop(0, 'rgba(255,250,235,0.18)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
  x.fillStyle = gr; x.fillRect(-20, -20, 140, 140);
  x.globalCompositeOperation = 'source-over';
  g.save(); g.translate(cx, cy); if (rot) g.rotate(rot * Math.PI / 180); if (mirror) g.scale(-1, 1);
  g.drawImage(L, 0, 0, px, px, -px / 2, -px / 2, px, px);
  g.restore();
}

/**
 * Paint banner b into the box (x, y, w, h) of 2D context g, clipped to `shape` ('heater' | 'round' | 'kite' | 'rect' |
 * 'square' | 'pennon' | 'pennant' | 'swallowtail' | 'gonfalon' | 'poly' with `poly` points in 0..1). Outside the shape stays untouched (transparent on a fresh canvas).
 * `shade` adds a soft painted light (flat previews); the 3D painter (brand.js) takes its light from the item instead.
 */
export function paintBanner(g, b0, { x = 0, y = 0, w = 200, h = 240, shape = 'heater', poly: pts = null, shade = false, edge = true } = {}) {
  const b = normalizeBanner(b0); if (!b) return;
  const clip = shapePath(shape, w, h, pts);
  g.save(); g.translate(x, y); g.clip(clip);
  paintField(g, b, w, h);
  for (const l of b.layers) {
    if (isOrdinary(l.charge)) { paintOrdinary(g, l, w, h); continue; }
    const s = Math.min(w, h) * l.scale;
    paintCharge(g, l.charge, l.color, l.x * w, l.y * h, s, { mirror: l.mirror, rot: l.rot });
  }
  if (b.border) {   // the border: a dark hairline on its inner edge, then the band itself (half the stroke falls outside the clip)
    const bw = Math.min(w, h) * b.border.width * 2;
    g.strokeStyle = 'rgba(20,16,12,0.6)'; g.lineWidth = bw + Math.max(2, Math.min(w, h) * 0.02); g.stroke(clip);
    g.strokeStyle = b.border.color; g.lineWidth = bw; g.stroke(clip);
  }
  if (shade) {
    const gr = g.createRadialGradient(w * 0.35, h * 0.28, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    gr.addColorStop(0, 'rgba(255,248,230,0.16)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  g.restore();
  if (edge) { g.save(); g.translate(x, y); g.strokeStyle = 'rgba(16,12,8,0.75)'; g.lineWidth = Math.max(1, Math.min(w, h) * 0.014); g.stroke(clip); g.restore(); }
}

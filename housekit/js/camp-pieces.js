// House Kit — coast, marsh, camp and siege pieces (2026-12-17, for Wyrmroad R6b; reusable by any game): the harbour's
// lighthouse and a moored ship, a marsh stilt house, an army camp's tents and cook fire, and a siege line's trebuchet,
// mantlet, stake barrier and pile of shot. Pure (no three.js); colliders from the same numbers as the parts
// (tests/trades.test.mjs: colliders = drawn). Merged into TRADE_PROPS by js/trades.js, so `hk.build({ props })`,
// `describeProp`, `tradePropBoxes` and the review page (Trades & farm → Coast, camp & siege) take them.
//
//   coast   lighthouse (look 'banded' | 'plain', h) · ship-moored (look 'furled' | 'sail', len)
//   marsh   stilt-house (deck: floor height above the water, bed: how far the piles go down, w, d)
//   camp    tent (look 'ridge' | 'bell' | 'pavilion', colour) · cookfire
//   siege   trebuchet (look 'cocked' | 'loosed') · mantlet · stake-barrier (len) · shot-pile · battering-ram · ballista
//   travel  wagon (look 'loaded' | 'empty', colour) — a settlers' wagon (2026-12-17, Crownmarch's start wagon)
//   mill    water-wheel (the frame: stone footings, trestles, bearings, a flume over the top) · water-wheel-rotor (the
//           wheel alone, to turn: its axle is the line y = WHEEL.axle, z = 0 along x) — 2026-12-25, Cairnhollow
//
// Every piece: origin on the ground (the ship and the stilt house: on the water line), −z = the side you walk up to
// (the ship's bow is +x, the trebuchet throws toward +x). Sizes against a 1.8 m person.
import { r3, W_TINT, W_DARK, STONE, pen, barrel } from './pen.js';

const TAR = '#3a3028', ROPE = '#c8b48a', IRON = '#3a3a3e';
/** The water wheel's numbers, shared by its frame and its rotor (a game spins the rotor about x at height `axle`). */
export const WHEEL = { r: 1.6, axle: 1.85, width: 0.8, flume: 1.9 };
const CLOTH_TENT = ['#e8dcc0', '#d8cca8', '#c8b890', '#b8c0a0'];

/** A boat's outline seen from above: length L along x (bow +x), beam B, a square stern `stern` × B wide. */
function hullOutline(L, B, stern = 0.55, n = 9) {
  const w = u => (u < 0.42 ? stern + (1 - stern) * Math.sin(u / 0.42 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((u - 0.42) / 0.58 * Math.PI / 2)), 0.8));
  const pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n; pts.push([-L / 2 + u * L, B / 2 * w(u)]); }
  for (let i = n - 1; i >= 0; i--) { const u = i / n; pts.push([-L / 2 + u * L, -B / 2 * w(u)]); }
  return pts;
}

export const CAMP_PIECES = {
  /** A harbour lighthouse: a whitewashed stone tower tapering up from a fieldstone plinth, red bands (look 'plain': all
   *  white), little lit windows up the front, a stone gallery with an iron rail, the glazed lantern room (its glass is
   *  window glass: it lights at night like every kit window) under an iron cap. 6.8 m across the plinth; p.h the tower
   *  (default 15 m) → about 20 m to the top. The door and its steps face −z. */
  lighthouse(r, p = {}) {
    const k = pen(), H = p.h ?? 15, rb = 2.4, rt = 1.7, y0 = 0.8, banded = p.look !== 'plain';
    const rad = y => rb + (rt - rb) * (y - y0) / H;
    k.cyl('fieldstone', STONE, 3.2, 3.4, y0, 0, y0 / 2, 0, 'lighthouse plinth', { n: 16 });
    k.cyl('limestone', '#f2ede4', rt, rb, H, 0, y0 + H / 2, 0, 'lighthouse tower', { n: 16 });
    if (banded) for (const t of [0.22, 0.52, 0.82]) {
      const a = y0 + H * t, b = a + 1.3;
      k.cyl('paint', '#b8403a', rad(b) + 0.03, rad(a) + 0.03, 1.3, 0, (a + b) / 2, 0, 'lighthouse band', { n: 16 });
    }
    k.box('door', '#6a4a30', 1.0, 2.0, 0.32, 0, y0 + 1.0, -rad(y0 + 1) + 0.06, 'lighthouse door');
    k.box('stone', '#b8b0a2', 1.6, 0.4, 0.9, 0, 0.6, -3.3, 'lighthouse step');
    for (const [i, t] of [0.36, 0.66, 0.94].entries()) {
      const y = y0 + H * t - 1.6, x = i % 2 ? 0.45 : -0.45, rr = rad(y);
      k.box('glass', '#ffe0a0', 0.42, 0.7, 0.22, x, y, -Math.sqrt(Math.max(0, rr * rr - x * x)) + 0.06, 'lighthouse window');
    }
    const top = y0 + H;
    k.cyl('stone', '#d8d0c4', 2.45, 2.1, 0.34, 0, top + 0.17, 0, 'lighthouse gallery', { n: 16 });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, a2 = (i + 1) / 16 * Math.PI * 2, R = 2.32;
      k.box('iron', IRON, 0.06, 0.9, 0.06, Math.sin(a) * R, top + 0.79, Math.cos(a) * R, 'lighthouse rail post');
      k.beam([Math.sin(a) * R, top + 1.22, Math.cos(a) * R], [Math.sin(a2) * R, top + 1.22, Math.cos(a2) * R], 0.06, 0.06, 'iron', IRON, 'lighthouse rail');
    }
    k.cyl('glass', '#fff0b8', 1.15, 1.15, 1.9, 0, top + 0.34 + 0.95, 0, 'lighthouse lantern', { n: 12 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box('iron', IRON, 0.09, 1.95, 0.09, Math.sin(a) * 1.17, top + 1.31, Math.cos(a) * 1.17, 'lighthouse frame'); }
    k.cone('iron', '#2e3236', 1.55, 1.3, 0, top + 2.24 + 0.65, 0, 'lighthouse cap', { n: 12 });
    k.blob('iron', '#2e3236', 0.2, 0, top + 3.6, 0, 'lighthouse finial');
    k.solid(0, 0, 6.8, 6.8, top + 3.6);
    k.solid(0, -3.3, 1.7, 1.0, 0.8);
    void r;
    return k;
  },
  /** A small merchant ship moored at a quay or riding at anchor: a clinker hull lofted in strakes (planks in two tones,
   *  a tarred wale), a planked deck behind a bulwark, a stern castle with a lit lantern, one mast with a crow's nest, a
   *  yard with its sail furled (look 'sail': set and hanging), stays and shrouds, a bowsprit, cargo on deck and the
   *  anchor cable. Origin on the WATER LINE (the hull goes 1.2 m under it); bow +x. p.len 13 m (9–18), beam a third. */
  'ship-moored'(r, p = {}) {
    const k = pen(), L = Math.max(9, Math.min(18, p.len ?? 13)), B = L * 0.32, keel = -1.2, deckY = 1.0;
    const tones = ['#8a6a4a', '#76583c'];
    // the hull: five solid strakes from the keel to the deck, each a little longer and wider than the one below
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5, f = 0.42 + 0.58 * Math.pow(Math.sin(u * Math.PI / 2), 0.7), hs = (deckY - keel) / 5;
      k.prism('planks', tones[i % 2], hullOutline(L * (0.86 + 0.14 * f), B * f), hs * 1.06, 0, keel + (i + 0.5) * hs, 0, [0, 0, 0], 'ship hull');
    }
    const top = hullOutline(L, B);
    k.prism('planks', '#a08060', hullOutline(L * 0.97, B * 0.9), 0.1, 0, deckY + 0.02, 0, [0, 0, 0], 'ship deck');
    // the bulwark (a tarred wale on top) round the deck's edge
    for (let i = 0; i < top.length; i++) {
      const a = top[i], b = top[(i + 1) % top.length];
      k.beam([a[0], deckY + 0.32, a[1]], [b[0], deckY + 0.32, b[1]], 0.14, 0.6, 'planks', '#6a5038', 'ship bulwark');
      k.beam([a[0], deckY + 0.66, a[1]], [b[0], deckY + 0.66, b[1]], 0.2, 0.12, 'timber', TAR, 'ship wale');
    }
    // stern castle with a door forward and a lantern aft
    const sx = -L / 2 + 1.7;
    k.box('planks', '#8a6a4a', 2.6, 1.5, B * 0.5, sx, deckY + 0.75, 0, 'ship castle');
    k.box('planks', '#6a5038', 2.9, 0.14, B * 0.56, sx, deckY + 1.55, 0, 'ship castle deck');
    for (const sz of [-1, 1]) k.box('timber', TAR, 2.8, 0.5, 0.1, sx, deckY + 1.85, sz * B * 0.27, 'ship castle rail');
    k.box('door', '#5a3e28', 0.08, 1.2, 0.8, sx + 1.31, deckY + 0.6, 0, 'ship castle door');
    k.box('iron', IRON, 0.08, 0.9, 0.08, sx - 1.0, deckY + 1.62 + 0.45, 0, 'ship lantern post');
    k.box('glass', '#ffd890', 0.32, 0.42, 0.32, sx - 1.0, deckY + 1.62 + 1.1, 0, 'ship lantern');
    // mast, crow's nest, yard, sail
    const mx = L * 0.06, mh = L * 0.85;
    k.cyl('timber', '#7a5a3a', 0.13, 0.2, mh, mx, deckY + mh / 2, 0, 'ship mast', { n: 8 });
    k.cyl('planks', '#6a5038', 0.55, 0.45, 0.6, mx, deckY + mh * 0.86, 0, 'ship crows nest', { n: 10 });
    const yy = deckY + mh * 0.74, yl = B * 1.6;
    k.cyl('timber', '#6a4a30', 0.1, 0.1, yl, mx + 0.25, yy, 0, 'ship yard', { n: 6, r: [Math.PI / 2, 0, 0] });
    if (p.look === 'sail') k.box('cloth', '#e8dcc0', 0.08, mh * 0.52, yl * 0.92, mx + 0.35, yy - mh * 0.27, 0, 'ship sail', { r: [0, 0, -0.08] });
    else k.cyl('cloth', '#e0d4b8', 0.26, 0.26, yl * 0.9, mx + 0.42, yy - 0.12, 0, 'ship sail furled', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.box('cloth', '#b83a3a', 1.2, 0.36, 0.04, mx - 0.6, deckY + mh + 0.05, 0, 'ship pennant');
    // the bowsprit and the rigging
    const bow = [L / 2, deckY + 0.7, 0], tip = [L / 2 + L * 0.2, deckY + 1.9, 0];
    k.rod(bow, tip, 0.11, 'timber', '#6a4a30', 'ship bowsprit');
    const head = [mx, deckY + mh - 0.3, 0];
    k.rod(head, tip, 0.025, 'cloth', ROPE, 'ship stay');
    k.rod(head, [-L / 2 + 0.4, deckY + 1.9, 0], 0.025, 'cloth', ROPE, 'ship stay');
    for (const sz of [-1, 1]) for (const ox of [-0.8, 0.8]) k.rod([mx, deckY + mh * 0.8, 0], [mx + ox, deckY + 0.72, sz * B * 0.46], 0.022, 'cloth', ROPE, 'ship shroud');
    // cargo, a hatch, the anchor cable
    k.box('planks', '#5a4430', 1.6, 0.2, 1.2, mx - 2.2, deckY + 0.16, 0, 'ship hatch');
    barrel(k, mx + 2.0, deckY + 0.52, B * 0.22); barrel(k, mx + 2.0, deckY + 0.52, -B * 0.2);
    k.box('planks', '#9a7a52', 0.8, 0.8, 0.8, mx - 2.0, deckY + 0.5, B * 0.28, 'ship crate');
    k.cyl('cloth', ROPE, 0.4, 0.4, 0.16, L / 2 - 2.0, deckY + 0.15, 0, 'ship rope coil', { n: 10 });
    k.rod([L / 2 - 0.4, deckY + 0.6, B * 0.18], [L / 2 + 2.2, -0.05, B * 0.18], 0.04, 'iron', '#4a4440', 'ship cable');
    k.solid(0, 0, L + 0.2, B + 0.2, deckY + 2.2);
    k.solid(L / 2 + L * 0.1 + 0.1, 0, L * 0.2 + 0.4, B * 0.4 + 0.2, deckY + 1.95);
    void r;
    return k;
  },
  /** A marsh stilt house: a thatched timber hut on a plank deck raised on piles over water or mud, a porch to the −z
   *  side with a ladder down, a lit window, nets drying on the rail, a lantern by the door. p.deck the deck's height
   *  above the origin (1.8), p.bed how far the piles go down into the water (1.6), p.w × p.d the hut (4.4 × 3.6 m);
   *  the deck is 1.6 m wider and 1.4 m deeper — a game can walk it (rope bridges between decks, Wyrmroad's Rookhaven). */
  'stilt-house'(r, p = {}) {
    const k = pen(), dy = p.deck ?? 1.8, bed = p.bed ?? 1.6, W = p.w ?? 4.4, D = p.d ?? 3.6, dw = W + 1.6, dd = D + 1.4, hz = 0.35;
    const walls = r() < 0.5 ? '#8a7454' : '#7e6a4c', thatch = r() < 0.5 ? '#c8b070' : '#b8a060';
    for (const ox of [-dw / 2 + 0.25, 0, dw / 2 - 0.25]) for (const oz of [-dd / 2 + 0.25, dd / 2 - 0.25]) k.cyl('timber', '#6a5438', 0.14, 0.16, dy + bed, ox, (dy - bed) / 2, oz, 'stilt pile', { n: 7 });
    k.box('planks', '#9a7a52', dw, 0.2, dd, 0, dy - 0.1, 0, 'stilt deck');
    k.box('planks', walls, W, 2.3, D, 0, dy + 1.15, hz, 'stilt hut');
    // the roof: gable ends (a solid triangular prism under the thatch) and two thatch slabs, ridge along x
    const rh = 1.6, half = D / 2 + 0.45, slope = Math.atan2(rh, half), sl = Math.hypot(rh, half);
    k.prism('planks', walls, [[0, -D / 2], [0, D / 2], [rh - 0.08, 0]], W - 0.02, 0, dy + 2.3, hz, [0, 0, r3(Math.PI / 2)], 'stilt gable');
    for (const s of [-1, 1]) k.box('thatch', thatch, W + 0.7, 0.22, sl + 0.1, 0, dy + 2.3 + rh / 2 + 0.05, hz + s * half / 2, 'stilt thatch', { r: [r3(s * slope), 0, 0] });
    k.box('thatch', thatch, W + 0.75, 0.2, 0.36, 0, dy + 2.3 + rh + 0.02, hz, 'stilt ridge');
    k.box('door', '#4a3424', 0.9, 1.75, 0.08, -W * 0.18, dy + 0.875, hz - D / 2 - 0.03, 'stilt door');
    k.box('glass', '#ffc070', 0.62, 0.52, 0.06, W * 0.25, dy + 1.25, hz - D / 2 - 0.02, 'stilt window');
    k.box('timber', W_DARK, 0.78, 0.08, 0.12, W * 0.25, dy + 0.96, hz - D / 2 - 0.05, 'stilt sill');
    // porch rail along the front with nets drying, a ladder down to the water, a lantern on a post
    const fz = -dd / 2 + 0.06;
    for (const ox of [-dw / 2 + 0.1, 0.2, 1.0, dw / 2 - 0.1]) k.box('timber', W_DARK, 0.1, 0.95, 0.1, ox, dy + 0.47, fz, 'stilt rail post');
    k.box('timber', W_TINT, dw / 2 + 0.1, 0.08, 0.08, (-dw / 2 + 0.2) / 2, dy + 0.92, fz, 'stilt rail');
    k.box('timber', W_TINT, dw / 2 - 1.1, 0.08, 0.08, (dw / 2 + 1.0) / 2 - 0.05, dy + 0.92, fz, 'stilt rail');
    k.box('cloth', '#4e5246', 1.4, 0.6, 0.03, -dw / 4 - 0.2, dy + 0.6, fz - 0.05, 'stilt net');
    const lean = 0.16, lc = dy / 2;            // the ladder: its foot out in the water, its top at the deck's edge
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.08, dy + 0.6, 0.08, 0.6 + sx * 0.28, lc, -dd / 2 - 0.22, 'stilt ladder', { r: [lean, 0, 0] });
    for (let i = 0; i < Math.floor(dy / 0.35); i++) { const y = 0.2 + i * 0.35; k.box('timber', W_TINT, 0.62, 0.05, 0.06, 0.6, y, -dd / 2 - 0.22 + (y - lc) * Math.tan(lean), 'stilt rung'); }
    k.box('timber', W_DARK, 0.1, 1.7, 0.1, -W / 2 - 0.4, dy + 0.85, hz - D / 2 - 0.2, 'stilt lamp post');
    k.box('glass', '#ffb060', 0.2, 0.26, 0.2, -W / 2 - 0.4, dy + 1.8, hz - D / 2 - 0.2, 'stilt lamp');
    k.solid(0, 0, dw + 0.1, dd + 0.1, dy + 2.3 + rh + 0.12);
    k.solid(0.6, -dd / 2 - 0.3, 0.8, 0.7, dy + 0.3);
    return k;
  },
  /** A canvas tent. look 'ridge' (default): a ridge tent 3 m long, 2.6 m wide, 2.1 m high, its door flap tied back at the
   *  −z end, poles, guy ropes and pegs. 'bell': a round bell tent 4.4 m across round a centre pole with a pennant. 'pavilion':
   *  a striped square command tent 4.6 m on a side under a pyramid roof with a scalloped valance and a banner pole.
   *  p.colour a cloth tint (else one of four canvas shades, seeded); p.stripe the pavilion's second colour. */
  tent(r, p = {}) {
    const k = pen(), cloth = p.colour || CLOTH_TENT[Math.floor(r() * CLOTH_TENT.length) % CLOTH_TENT.length], dark = '#2a2420';
    if (p.look === 'bell') {
      const R = 2.2;
      k.cyl('cloth', cloth, R, R, 0.9, 0, 0.45, 0, 'tent wall', { n: 14 });
      k.cone('cloth', cloth, R + 0.18, 2.3, 0, 0.9 + 1.15, 0, 'tent roof', { n: 14 });
      k.cyl('timber', W_DARK, 0.06, 0.06, 0.7, 0, 3.25 + 0.35, 0, 'tent pole', { n: 6 });
      k.box('cloth', '#b83a3a', 0.7, 0.26, 0.03, 0.36, 3.8, 0, 'tent pennant');
      k.box('cloth', dark, 0.9, 1.5, 0.06, 0, 0.75, -R + 0.03, 'tent door');
      k.box('cloth', cloth, 0.5, 1.3, 0.08, -0.62, 0.65, -R - 0.02, 'tent flap', { r: [0, 0.5, 0] });
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) / 8 * Math.PI * 2, e = [Math.sin(a) * (R + 0.15), 0.95, Math.cos(a) * (R + 0.15)], g = [Math.sin(a) * (R + 1.2), 0.06, Math.cos(a) * (R + 1.2)];
        k.rod(e, g, 0.015, 'cloth', ROPE, 'tent rope', 4);
        k.box('timber', W_DARK, 0.06, 0.2, 0.06, g[0], 0.1, g[2], 'tent peg');
      }
      k.solid(0, 0, (R + 1.3) * 2, (R + 1.3) * 2, 3.9);
      return k;
    }
    if (p.look === 'pavilion') {
      const S = 4.6, H = 2.1, stripe = p.stripe || '#a83a3a';
      k.box('cloth', cloth, S, H, S, 0, H / 2, 0, 'tent wall');
      for (let i = 0; i < 6; i++) { const o = -S / 2 + (i + 0.5) * S / 6; if (i % 2) continue; for (const [x, z, w, d] of [[o, -S / 2 - 0.02, S / 12, 0.04], [o, S / 2 + 0.02, S / 12, 0.04], [-S / 2 - 0.02, o, 0.04, S / 12], [S / 2 + 0.02, o, 0.04, S / 12]]) k.box('cloth', stripe, w, H - 0.02, d, x, H / 2, z, 'tent stripe'); }
      k.cone('cloth', stripe, S * 0.78, 2.2, 0, H + 1.1, 0, 'tent roof', { n: 4, r: [0, Math.PI / 4, 0] });
      for (let i = 0; i < 24; i++) {
        const side = Math.floor(i / 6), o = -S / 2 + ((i % 6) + 0.5) * S / 6, col = i % 2 ? cloth : stripe;
        const [x, z, yaw] = [[o, -S / 2 - 0.08, 0], [S / 2 + 0.08, o, Math.PI / 2], [-o, S / 2 + 0.08, 0], [-S / 2 - 0.08, -o, Math.PI / 2]][side];
        k.box('cloth', col, S / 6 - 0.04, 0.4, 0.03, x, H - 0.1, z, 'tent valance', { r: [0, yaw, 0] });
      }
      k.box('cloth', dark, 1.3, 1.85, 0.06, 0, 0.93, -S / 2 - 0.05, 'tent door');
      for (const sx of [-1, 1]) k.box('cloth', cloth, 0.4, 1.8, 0.08, sx * 0.85, 0.9, -S / 2 - 0.1, 'tent flap', { r: [0, sx * 0.4, 0] });
      k.cyl('timber', W_DARK, 0.06, 0.06, 1.6, 0, H + 2.2 + 0.6, 0, 'tent pole', { n: 6 });
      k.box('cloth', p.banner || '#2f4a8a', 0.05, 0.9, 0.7, 0, H + 2.2 + 1.0, 0.37, 'tent banner');
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = [x * (S / 2 + 1.1), 0.06, z * (S / 2 + 1.1)]; k.rod([x * S / 2, H, z * S / 2], g, 0.015, 'cloth', ROPE, 'tent rope', 4); k.box('timber', W_DARK, 0.06, 0.2, 0.06, g[0], 0.1, g[2], 'tent peg'); }
      k.solid(0, 0, S + 2.4, S + 2.4, H + 3.6);
      return k;
    }
    // ridge tent: a solid triangular body (a canvas prism), ridge along z, the door at −z
    const Wd = 2.6, Ln = 3.0, H = 2.1;
    k.prism('cloth', cloth, [[-Wd / 2, 0], [Wd / 2, 0], [0, H]], Ln, 0, 0, 0, [r3(-Math.PI / 2), 0, 0], 'tent body');
    k.prism('cloth', dark, [[-0.55, 0], [0.55, 0], [0, H * 0.78]], 0.04, 0, 0.02, -Ln / 2 - 0.03, [r3(-Math.PI / 2), 0, 0], 'tent door');
    k.box('cloth', cloth, 0.6, 1.4, 0.06, -0.62, 0.72, -Ln / 2 - 0.12, 'tent flap', { r: [0, 0.6, 0.35] });
    for (const sz of [-1, 1]) {
      k.cyl('timber', W_DARK, 0.05, 0.05, H + 0.35, 0, (H + 0.35) / 2, sz * (Ln / 2 + 0.06), 'tent pole', { n: 6 });
      const g = [0, 0.06, sz * (Ln / 2 + 1.2)];
      k.rod([0, H + 0.3, sz * (Ln / 2 + 0.06)], g, 0.015, 'cloth', ROPE, 'tent rope', 4);
      k.box('timber', W_DARK, 0.06, 0.2, 0.06, g[0], 0.1, g[2], 'tent peg');
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) k.box('timber', W_DARK, 0.06, 0.18, 0.06, sx * (Wd / 2 + 0.25), 0.09, sz * Ln / 2.4, 'tent peg');
    k.solid(0, 0, Wd + 0.7, Ln + 2.5, H + 0.35);
    return k;
  },
  /** A camp cook fire: a ring of stones round crossed logs on glowing coals, an iron tripod with a pot hanging over it.
   *  1.7 m across, the tripod 1.5 m tall. */
  cookfire(r) {
    const k = pen();
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.blob('fieldstone', '#b0a898', 0.17 + (i % 3) * 0.03, Math.sin(a) * 0.72, 0.1, Math.cos(a) * 0.72, 'fire stone'); }
    k.cyl('charcoal', '#ffffff', 0.5, 0.55, 0.08, 0, 0.04, 0, 'fire coals', { n: 10 });
    for (const a of [0.3, 1.35, 2.4]) k.cyl('timber', '#6a4a30', 0.07, 0.07, 1.0, 0, 0.16, 0, 'fire log', { n: 6, r: [r3(Math.PI / 2), a, 0.12] });
    k.blob('glass', '#ffa040', 0.24, 0, 0.26, 0, 'fire glow', { sc: [1.2, 0.8, 1.2] });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; k.rod([Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8], [0, 1.5, 0], 0.025, 'iron', IRON, 'fire tripod'); }
    k.box('iron', IRON, 0.02, 0.4, 0.02, 0, 1.28, 0, 'fire chain');
    k.cyl('iron', '#2e2e32', 0.2, 0.15, 0.3, 0, 0.95, 0, 'fire pot', { n: 10 });
    k.solid(0, 0, 1.75, 1.75, 1.5);
    void r;
    return k;
  },
  /** A counterweight trebuchet on a wheeled base: two A-frames carrying the axle, the throwing arm (long end toward −x,
   *  its sling and a stone shot in a trough along the base when look 'cocked'; look 'loosed': the arm thrown up over the
   *  front), a planked counterweight box bound in iron, a windlass at the back. It throws toward +x. 10.6 × 3.6 m, 7.6 m tall. */
  trebuchet(r, p = {}) {
    const k = pen(), ax = 5.6, zs = 1.4, oak = '#8a6a48', dark = '#6a4e34';
    for (const sz of [-1, 1]) {
      k.box('timber', dark, 7.6, 0.36, 0.36, 0, 0.55, sz * zs, 'trebuchet sill');
      k.beam([-2.4, 0.7, sz * zs], [0, ax, sz * zs], 0.3, 0.3, 'timber', oak, 'trebuchet leg');
      k.beam([2.4, 0.7, sz * zs], [0, ax, sz * zs], 0.3, 0.3, 'timber', oak, 'trebuchet leg');
      k.box('timber', oak, 0.3, ax - 0.7, 0.3, 0, (ax + 0.7) / 2, sz * zs, 'trebuchet post');
      k.beam([-1.3, 2.8, sz * zs], [1.3, 2.8, sz * zs], 0.22, 0.22, 'timber', dark, 'trebuchet brace');
      for (const sx of [-3.2, 3.2]) k.cyl('planks', '#7a5a3a', 0.55, 0.55, 0.2, sx, 0.55, sz * (zs + 0.32), 'trebuchet wheel', { n: 12, r: [r3(Math.PI / 2), 0, 0] });
    }
    for (const sx of [-3.4, 0, 3.4]) k.box('timber', dark, 0.3, 0.3, zs * 2 + 0.36, sx, 0.55, 0, 'trebuchet cross sill');
    k.cyl('iron', IRON, 0.14, 0.14, zs * 2 + 0.6, 0, ax, 0, 'trebuchet axle', { n: 8, r: [r3(Math.PI / 2), 0, 0] });
    const loosed = p.look === 'loosed', th = loosed ? -2.09 : 0.7, longL = 7.4, shortL = 2.3, c = Math.cos(th), s = Math.sin(th);
    const mid = (longL - shortL) / 2, arm = [-c * mid, ax - s * mid];
    k.box('timber', oak, longL + shortL, 0.34, 0.34, arm[0], arm[1], 0, 'trebuchet arm', { r: [0, 0, r3(th)] });
    const ltip = [-c * longL, ax - s * longL], stip = [c * shortL, ax + s * shortL];
    k.box('iron', IRON, 0.18, 0.5, 0.5, stip[0], stip[1], 0, 'trebuchet hinge');
    const cw = [stip[0], stip[1] - 1.35];
    k.box('planks', '#7a5a3a', 1.5, 1.7, 1.5, cw[0], cw[1], 0, 'trebuchet weight');
    for (const o of [-0.5, 0.5]) k.box('iron', IRON, 1.56, 0.1, 1.56, cw[0], cw[1] + o, 0, 'trebuchet weight band');
    if (!loosed) {
      k.box('planks', '#9a7a52', 4.8, 0.14, 0.7, -3.4, 0.79, 0, 'trebuchet trough');
      const pouch = [-3.8, 1.02, 0];
      k.rod([ltip[0], ltip[1], 0], pouch, 0.03, 'cloth', ROPE, 'trebuchet sling');
      k.blob('stone', '#a49c90', 0.28, pouch[0], pouch[1] + 0.12, 0, 'trebuchet shot');
    } else k.rod([ltip[0], ltip[1], 0], [ltip[0] + 0.6, ltip[1] - 1.6, 0], 0.03, 'cloth', ROPE, 'trebuchet sling');
    k.cyl('timber', dark, 0.2, 0.2, zs * 2, -4.6, 1.1, 0, 'trebuchet windlass', { n: 8, r: [r3(Math.PI / 2), 0, 0] });
    for (const sz of [-1, 1]) k.box('timber', dark, 0.2, 0.8, 0.2, -4.6, 0.85, sz * zs, 'trebuchet windlass post');
    k.rod([-4.6, 1.2, 0], [ltip[0], Math.max(0.9, ltip[1]), 0], 0.02, 'cloth', ROPE, 'trebuchet rope');
    const xs = [-5.0, 4.0, ltip[0] - 0.3, ltip[0] + 0.3];
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    k.solid((x0 + x1) / 2, 0, x1 - x0, zs * 2 + 1.0, Math.max(ax + 0.4, stip[1] + 0.3, loosed ? ltip[1] + 0.2 : 0));
    void r;
    return k;
  },
  /** A mantlet: a wheeled wall of planks an archer shelters behind on a siege line, leaning back, with a shooting slit,
   *  battens and two braces behind (+z), a wheel each side. 3 m wide, 2.3 m tall. The front (−z) faces the enemy. */
  mantlet(r) {
    const k = pen(), W = 3.0, H = 2.3, lean = 0.22;
    for (let i = 0; i < 9; i++) k.box('planks', i % 2 ? '#8a6a48' : '#7e6040', W / 9 + 0.01, H, 0.12, -W / 2 + (i + 0.5) * W / 9, H / 2 + 0.25, 0, 'mantlet plank', { r: [lean, 0, 0] });
    const yc = H / 2 + 0.25, zAt = y => (y - yc) * Math.tan(lean);   // the planks' middle line at height y
    k.box('charcoal', '#1e1a16', 0.7, 0.14, 0.16, 0.3, 1.75, zAt(1.75), 'mantlet slit', { r: [lean, 0, 0] });
    for (const y of [0.7, 1.9]) k.box('timber', '#5a4430', W + 0.1, 0.16, 0.1, 0, y, zAt(y) + 0.11, 'mantlet batten');
    for (const sx of [-1, 1]) {
      k.beam([sx * 1.1, 2.0, zAt(2.0) + 0.12], [sx * 1.1, 0.06, 1.35], 0.12, 0.12, 'timber', '#5a4430', 'mantlet brace');
      k.cyl('planks', '#6a4e34', 0.38, 0.38, 0.14, sx * (W / 2 + 0.12), 0.38, 0.2, 'mantlet wheel', { n: 10, r: [0, 0, r3(Math.PI / 2)] });
    }
    k.solid(0, 0.55, W + 0.5, 1.9, H + 0.25);
    void r;
    return k;
  },
  /** A stake barrier (cheval-de-frise): a log on the ground bristling with pairs of sharpened stakes crossed through it,
   *  the points out both ways. p.len the log (4 m, 2–8). 1.6 m tall, 2.2 m deep. */
  'stake-barrier'(r, p = {}) {
    const k = pen(), L = Math.max(2, Math.min(8, p.len ?? 4)), y = 0.72, ang = 0.72, sl = 2.0;
    k.cyl('timber', '#6a4e34', 0.16, 0.16, L, 0, y, 0, 'barrier log', { n: 8, r: [0, 0, r3(Math.PI / 2)] });
    const n = Math.max(3, Math.round(L / 0.65));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.3 + i * (L - 0.6) / (n - 1), a = i % 2 ? ang : -ang, c = Math.cos(a), s = Math.sin(a);
      k.cyl('timber', '#8a6a48', 0.06, 0.07, sl, x, y, 0, 'barrier stake', { n: 6, r: [r3(Math.PI / 2 - a), 0, 0] });
      for (const e of [-1, 1]) k.cone('timber', '#c8a880', 0.07, 0.3, x, y + e * s * (sl / 2 + 0.15), e * c * (sl / 2 + 0.15), 'barrier point', { n: 6, r: [r3(e > 0 ? Math.PI / 2 - a : -(Math.PI / 2 + a)), 0, 0] });
    }
    k.solid(0, 0, L + 0.2, 2.2, 1.6);
    void r;
    return k;
  },
  /** A settlers' wagon (2026-12-17, Crownmarch's start wagon; any game's caravan or camp): a plank bed on four iron-shod
   *  wheels (big ones behind), a canvas tilt over hoops, a tailboard with a lashed barrel and sacks, a draw shaft with
   *  a cross bar at the front (−z, where the team or the people pulling it walk). 1.9 × 4.9 m with the shaft, 3 m tall.
   *  look 'loaded' (default) / 'empty' (no tilt: the bed shows its crates). */
  wagon(r, p = {}) {
    const k = pen(), oak = '#9a7650', dark = '#6a4e34', canvas = p.colour || '#ece2c8', bedY = 0.95, bw = 1.5, bl = 3.2;
    k.box('planks', oak, bw, 0.12, bl, 0, bedY, 0, 'wagon bed');
    for (const sx of [-1, 1]) k.box('planks', oak, 0.08, 0.5, bl, sx * (bw / 2 - 0.04), bedY + 0.31, 0, 'wagon side');
    for (const sz of [-1, 1]) k.box('planks', dark, bw, 0.5, 0.08, 0, bedY + 0.31, sz * (bl / 2 - 0.04), 'wagon board');
    // wheels: iron tyre (dark), a hub, the axle beam
    for (const [z, R] of [[-1.05, 0.48], [1.05, 0.62]]) {
      k.box('timber', dark, bw + 0.5, 0.14, 0.14, 0, R, z, 'wagon axle');
      for (const sx of [-1, 1]) {
        k.cyl('timber', '#7a5a3a', R, R, 0.1, sx * (bw / 2 + 0.16), R, z, 'wagon wheel', { n: 14, r: [0, 0, r3(Math.PI / 2)] });
        k.cyl('iron', IRON, R + 0.03, R + 0.03, 0.07, sx * (bw / 2 + 0.16), R, z, 'wagon tyre', { n: 14, r: [0, 0, r3(Math.PI / 2)] });
        k.cyl('timber', dark, 0.12, 0.12, 0.22, sx * (bw / 2 + 0.18), R, z, 'wagon hub', { n: 8, r: [0, 0, r3(Math.PI / 2)] });
      }
    }
    if (p.look !== 'empty') {
      // the tilt: canvas over three hoops, a little wider than the bed, the ends open
      const arch = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; arch.push([r3(Math.cos(a) * (bw / 2 + 0.06)), r3(bedY + 0.55 + Math.sin(a) * 1.1)]); }
      const prof = [...arch, [-(bw / 2 + 0.06), bedY + 0.5], [bw / 2 + 0.06, bedY + 0.5]];
      k.prism('cloth', canvas, prof, bl - 0.5, 0, 0, 0, [-Math.PI / 2, 0, 0], 'wagon tilt');
      for (const z of [-1.2, 0, 1.2]) for (let i = 0; i < 10; i++) {
        const a0 = Math.PI * i / 10, a1 = Math.PI * (i + 1) / 10, R = bw / 2 + 0.1;
        k.rod([Math.cos(a0) * R, bedY + 0.55 + Math.sin(a0) * 1.14, z], [Math.cos(a1) * R, bedY + 0.55 + Math.sin(a1) * 1.14, z], 0.03, 'timber', dark, 'wagon hoop', 5);
      }
    } else for (const [x, z] of [[-0.35, -0.6], [0.35, 0.3], [-0.3, 0.9]]) k.box('planks', '#b8925e', 0.6, 0.5, 0.6, x, bedY + 0.31, z, 'wagon crate');
    k.cyl('planks', '#8a6a48', 0.28, 0.28, 0.62, 0, bedY + 0.37, bl / 2 + 0.28, 'wagon barrel', { n: 10 });
    k.blob('cloth', '#c8b48a', 0.26, 0.42, bedY + 0.3, bl / 2 + 0.22, 'wagon sack', { sc: [1, 0.8, 1.1] });
    // the draw shaft and its cross bar, at hand height in front
    k.rod([0, 0.62, -bl / 2 + 0.2], [0, 0.85, -bl / 2 - 1.5], 0.06, 'timber', oak, 'wagon shaft', 6);
    k.box('timber', dark, 1.4, 0.1, 0.1, 0, 0.86, -bl / 2 - 1.45, 'wagon bar');
    k.solid(0, 0.3, bw + 0.6, bl + 0.9, p.look === 'empty' ? 1.5 : 2.57);
    k.solid(0, -bl / 2 - 0.85, 1.45, 1.4, 0.91);
    void r;
    return k;
  },
  /** A pile of trebuchet shot: dressed stone balls stacked in a pyramid on a pallet of planks, a crate beside it.
   *  2.6 × 1.6 m. */
  'shot-pile'(r) {
    const k = pen(), R = 0.28;
    k.box('planks', '#9a7a52', 1.9, 0.12, 1.9, 0, 0.06, 0, 'shot pallet');
    for (const [n, y] of [[3, 0.12 + R], [2, 0.12 + R + 0.4], [1, 0.12 + R + 0.8]]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const o = (n - 1) / 2;
      k.blob('stone', ['#a49c90', '#b0a898', '#9a9286'][(i + j) % 3], R, (i - o) * 0.58, y, (j - o) * 0.58, 'shot');
    }
    k.box('planks', '#8a6a48', 0.7, 0.7, 0.7, 1.35, 0.35, 0.3, 'shot crate');
    k.solid(0.35, 0, 2.95, 1.95, 1.4);
    void r;
    return k;
  },
  /** A battering ram under a wheeled shed (2026-12-25, Cairnhollow's sieges): four solid wheels, a timber chassis, four
   *  posts carrying a ridged roof of planks under wet hides, and the ram — a long trunk hung from the ridge on chains, an
   *  iron head toward −z (the gate it is pushed at). 2.2 × 4.4 m, 2.9 m tall. */
  'battering-ram'(r) {
    const k = pen(), oak = '#8a6a48', dark = '#5a4430', hide = '#7a5236';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('planks', '#6a4e34', 0.45, 0.45, 0.18, sx * 1.0, 0.45, sz * 1.2, 'ram wheel', { n: 12, r: [0, 0, r3(Math.PI / 2)] });
    for (const sx of [-1, 1]) k.box('timber', dark, 0.22, 0.24, 3.4, sx * 0.82, 0.62, 0, 'ram chassis');
    for (const sz of [-1.45, 0, 1.45]) k.box('timber', dark, 1.86, 0.2, 0.2, 0, 0.62, sz, 'ram chassis');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', oak, 0.18, 1.85, 0.18, sx * 0.82, 1.6, sz * 1.45, 'ram post');
    const pitch = 0.62;
    for (const sx of [-1, 1]) {
      k.box('planks', '#7e6040', 1.12, 0.07, 3.5, sx * 0.48, 2.72, 0, 'ram roof', { r: [0, 0, r3(-sx * pitch)] });
      k.box('cloth', hide, 1.16, 0.05, 3.56, sx * 0.5, 2.77, 0, 'ram hides', { r: [0, 0, r3(-sx * pitch)] });
    }
    k.box('timber', dark, 0.16, 0.16, 3.6, 0, 3.05, 0, 'ram ridge');
    k.rod([0, 1.25, -2.25], [0, 1.25, 1.95], 0.21, 'timber', oak, 'ram trunk', 10);
    k.cone('iron', IRON, 0.27, 0.5, 0, 1.25, -2.45, 'ram head', { n: 10, r: [r3(-Math.PI / 2), 0, 0] });
    for (const zc of [-1.0, 0.9]) for (const sx of [-1, 1]) k.rod([0, 2.98, zc], [sx * 0.12, 1.42, zc], 0.025, 'iron', IRON, 'ram chain');
    k.solid(0, -0.35, 2.2, 4.8, 3.1);
    void r;
    return k;
  },
  /** A ballista on a turntable (2026-12-25, Cairnhollow's defences): a square timber base, a post and swivel, the stock
   *  pointing −z (where it shoots) with two bow arms bent back, the string, a loaded bolt and a winch at the back. 1.5 m
   *  base, 2.6 m long, 1.7 m tall. */
  ballista(r) {
    const k = pen(), oak = '#a8825a', dark = '#76583c';   // lighter oak: it reads on grass and in a dim hall
    k.box('timber', dark, 1.5, 0.22, 1.5, 0, 0.11, 0, 'ballista base');
    for (const sx of [-1, 1]) k.beam([sx * 0.62, 0.22, sx * 0.62], [0, 0.95, 0], 0.12, 0.12, 'timber', oak, 'ballista brace');
    for (const sx of [-1, 1]) k.beam([sx * 0.62, 0.22, -sx * 0.62], [0, 0.95, 0], 0.12, 0.12, 'timber', oak, 'ballista brace');
    k.cyl('iron', IRON, 0.16, 0.2, 0.2, 0, 1.05, 0, 'ballista swivel', { n: 10 });
    k.box('timber', oak, 0.26, 0.2, 2.5, 0, 1.25, -0.2, 'ballista stock');
    for (const sx of [-1, 1]) { k.beam([sx * 0.12, 1.3, -1.25], [sx * 0.95, 1.36, -0.85], 0.1, 0.12, 'timber', dark, 'ballista arm'); k.rod([sx * 0.95, 1.36, -0.85], [0, 1.37, 0.35], 0.012, 'cloth', ROPE, 'ballista string'); }
    k.box('iron', IRON, 0.2, 0.2, 0.2, 0, 1.3, -1.32, 'ballista head');
    k.rod([0, 1.4, 0.3], [0, 1.4, -1.55], 0.03, 'timber', '#c8b48a', 'ballista bolt', 6);
    k.cone('iron', IRON, 0.06, 0.18, 0, 1.4, -1.62, 'ballista bolt tip', { n: 6, r: [r3(-Math.PI / 2), 0, 0] });
    k.cyl('timber', dark, 0.12, 0.12, 0.6, 0, 1.25, 0.95, 'ballista winch', { n: 8, r: [0, 0, r3(Math.PI / 2)] });
    k.solid(0, -0.3, 1.9, 2.9, 1.46);
    void r;
    return k;
  },
  /** A water wheel's frame (an overshot wheel, the kind a mill race feeds from above): two fieldstone footings either
   *  side of the wheel, an A-frame trestle on each carrying an iron bearing at axle height, and a plank flume on two
   *  posts running in from −z over the wheel's top, its end cut so the water falls on the paddles. Put the rotor on the
   *  same spot; the wheel hangs over +z (the water side). WHEEL.width 0.8 m wheel between footings 1.5 m apart. */
  'water-wheel'(r) {
    const k = pen(), { r: R, axle: A, flume: FL } = WHEEL, fx = 0.72;
    for (const sx of [-1, 1]) {
      k.box('fieldstone', STONE, 0.42, 0.55, 0.86, sx * fx, 0.275, 0, 'wheel footing');
      for (const sz of [-1, 1]) k.beam([sx * fx, 0.5, sz * 0.36], [sx * fx, A, 0], 0.13, 0.13, 'timber', '#6a4e34', 'wheel trestle');
      k.box('timber', '#5a4430', 0.2, 0.12, 0.8, sx * fx, 0.95, 0, 'wheel trestle brace');
      k.box('iron', IRON, 0.24, 0.22, 0.24, sx * fx, A, 0, 'wheel bearing');
    }
    // the flume: a plank trough on two posts, sloping a little down toward the wheel; its lip just over the top paddles
    const y0 = A + R + 0.32, z0 = -FL - 0.4, z1 = -0.25;
    for (const zp of [z0 + 0.15, -0.9]) for (const sx of [-1, 1]) k.rod([sx * 0.32, 0, zp], [sx * 0.32, y0 - 0.06, zp], 0.06, 'timber', '#5a4430', 'flume post');
    const L = z1 - z0, zc = (z0 + z1) / 2;
    k.box('planks', '#7e6040', 0.7, 0.06, L, 0, y0, zc, 'flume floor', { r: [-0.04, 0, 0] });
    for (const sx of [-1, 1]) k.box('planks', '#8a6a48', 0.06, 0.28, L, sx * 0.33, y0 + 0.14, zc, 'flume side', { r: [-0.04, 0, 0] });
    k.box('glass', '#7ab8e0', 0.58, 0.04, L - 0.05, 0, y0 + 0.06, zc, 'flume water', { r: [-0.04, 0, 0] });
    for (const sx of [-1, 1]) k.solid(sx * fx, 0, 0.44, 0.88, A + 0.11);
    for (const zp of [z0 + 0.15, -0.9]) k.solid(0, zp, 0.78, 0.16, 2.0);
    void r;
    return k;
  },
  /** The water wheel itself, to put on the frame's spot and turn about its axle (the line y = WHEEL.axle, z = 0, along
   *  x): a timber hub on an iron axle, eight spokes to each of two rims, sixteen paddles between the rims. */
  'water-wheel-rotor'(r) {
    const k = pen(), { r: R, axle: A, width: Wd } = WHEEL, n = 16;
    k.rod([-0.85, A, 0], [0.85, A, 0], 0.07, 'iron', IRON, 'wheel axle', 10);
    k.rod([-0.34, A, 0], [0.34, A, 0], 0.24, 'timber', '#6a4e34', 'wheel hub', 12);
    const ch = 2 * Math.PI * R / n + 0.04;
    for (const sx of [-1, 1]) {
      const x = sx * (Wd / 2 - 0.04);
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; k.box('planks', '#7e6040', 0.08, 0.16, ch, x, A + Math.cos(a) * R, Math.sin(a) * R, 'wheel rim', { r: [r3(a), 0, 0] }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.beam([x, A, 0], [x, A + Math.cos(a) * (R - 0.06), Math.sin(a) * (R - 0.06)], 0.08, 0.08, 'timber', '#6a4e34', 'wheel spoke'); }
    }
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = R - 0.22; k.box('planks', '#8a6a48', Wd - 0.04, 0.42, 0.05, 0, A + Math.cos(a) * rr, Math.sin(a) * rr, 'wheel paddle', { r: [r3(a), 0, 0] }); }
    k.solid(0, 0, 1.8, 2 * R + 0.2, A + R + 0.1);   // the axle's ends reach into the frame's bearings
    void r;
    return k;
  },
};

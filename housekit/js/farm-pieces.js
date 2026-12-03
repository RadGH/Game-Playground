// House Kit — farm pieces, placeables and animal buildings (2026-12-02, for Larkfield round 3, PLAN §4.8; reusable by any
// farm game). Pure (no three.js): every piece is drawn from the kit's own shapes on the one atlas and knows its colliders
// from the SAME numbers (tests/trades.test.mjs runs every piece: colliders = drawn, lessons rules 22 / 25). Merged into
// TRADE_PROPS by js/trades.js, so build({ props: [{ kind, at, facing, look?, fill?, goods? }] }) draws them and
// tradePropBoxes() gives their colliders.
//
//   watering    sprinkler · sprinkler-ring · sprinkler-big · drip-line (walk-on)
//   field       cloche · trellis · lightning-rod · mushroom-log (look bare | growing | ripe) · maple-tap · scarecrow (trades.js)
//   paths       path-gravel · path-flagstone (1 m tiles, walk-on)
//   gates       gate-rail · gate-picket · gate-wire (look: shut | open) — the fences themselves are S.fences wood / picket / wire
//   yard        chest · chopping-block · woodpile-shed (fill 0..10) · stone-pile (fill 0..10) · packing-shed
//   animals     coop-big · coop-deluxe (chicken-coop is trades.js) · rabbit-hutch · dog-house · bee-hive · feed-hopper ·
//               water-tank · manure-bin · incubator · pet-bed
//   goods       produce-crate (goods: empty | roots | greens | fruit | eggs | fish | flowers; n 1..3 stacked) · milk-churn ·
//               egg-basket · grain-sack · hay-bale · log-bundle (seasoned | green)   — crates a truck carries, things a farmer holds
// Sizes: a person 1.8 m; a crate 0.6 × 0.4 m holds what one hand-harvest row fills; a churn 0.55 m.
import { r3, W_TINT, W_DARK, STONE, pen, log } from './pen.js';

/** pieces you walk over (no collider: a path tile, a hose on the ground) — tests know them */
export const WALK_ON = Object.freeze(['drip-line', 'path-gravel', 'path-flagstone']);
const COPPER = '#c88a5a', BRASS = '#d8b060', HOSE = '#3a3c3a', IRON = '#9aa0a8';
const GOODS = {
  roots: ['#e8883a', '#c8344a', '#e8dcb0', '#c8a06a'], greens: ['#6aa84a', '#8cc85a', '#4e8a36', '#9ccc78'], fruit: ['#d8383a', '#e8c850', '#8a3a6a', '#ec8a2c'],
  eggs: ['#f4ecdc', '#e8d4b4', '#f8f4ec', '#dcc0a0'], fish: ['#a8b8c0', '#c8b890', '#90a0a8', '#b8c0b0'], flowers: ['#e8689a', '#f0d040', '#b878d0', '#f4f0f0'],
};
const fillOf = p => Math.max(0, Math.min(10, Math.round(p?.fill ?? 10)));

/** a run of crop-row produce heaped in a crate (blobs of the goods' colours) */
function heap(k, r, goods, w, d, y) {
  const cols = GOODS[goods]; if (!cols) return;
  if (goods === 'fish') { for (let i = 0; i < 4; i++) k.blob('paint', cols[i], 0.07, -w * 0.3 + i * w * 0.2, y + 0.04, (i % 2 ? 0.06 : -0.06), 'goods', { sc: [2.6, 0.7, 1] }); return; }
  const n = goods === 'eggs' ? 10 : 7, rad = goods === 'eggs' ? 0.045 : goods === 'greens' ? 0.09 : 0.065;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + rad + 0.02 + ((i * 0.618) % 1) * (w - 2 * rad - 0.04), z = -d / 2 + rad + 0.02 + ((i * 0.382 + 0.2) % 1) * (d - 2 * rad - 0.04);
    k.blob(goods === 'flowers' ? 'flowers' : 'paint', cols[i % cols.length], rad, x, y + rad * 0.7, z, 'goods', goods === 'eggs' ? { sc: [1, 1.25, 1] } : {});
  }
}

export const FARM_PIECES = {
  // ------------------------------------------------------------------ watering
  /** A basic sprinkler: a copper riser on a timber stake with a little cross of four nozzles (waters the 4 tiles round it). */
  sprinkler() {
    const k = pen();
    k.box('timber', W_DARK, 0.1, 0.22, 0.1, 0, 0.11, 0, 'sprinkler stake');
    k.cyl('iron', COPPER, 0.025, 0.03, 0.26, 0, 0.3, 0, 'sprinkler riser', { n: 6 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.rod([0, 0.42, 0], [Math.sin(a) * 0.12, 0.42, Math.cos(a) * 0.12], 0.012, 'iron', COPPER, 'sprinkler arm', 5); }
    k.blob('iron', BRASS, 0.035, 0, 0.44, 0, 'sprinkler head');
    k.solid(0, 0, 0.3, 0.3, 0.47);
    return k;
  },
  /** A ring sprinkler (the 3 × 3 one): a brass rotor on a spike, a ring of eight jets and a hose tail. */
  'sprinkler-ring'() {
    const k = pen();
    k.cyl('iron', IRON, 0.03, 0.01, 0.2, 0, 0.1, 0, 'sprinkler spike', { n: 6 });
    k.cyl('iron', BRASS, 0.05, 0.06, 0.3, 0, 0.35, 0, 'sprinkler riser', { n: 8 });
    k.cyl('iron', BRASS, 0.17, 0.17, 0.04, 0, 0.52, 0, 'sprinkler ring', { n: 12 });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.box('iron', COPPER, 0.04, 0.05, 0.04, Math.sin(a) * 0.17, 0.56, Math.cos(a) * 0.17, 'sprinkler jet'); }
    k.beam([0, 0.22, 0.05], [0, 0.02, 0.32], 0.05, 0.05, 'iron', HOSE, 'sprinkler hose');
    k.solid(0, 0.05, 0.42, 0.52, 0.58);
    return k;
  },
  /** The big sprinkler (5 × 5): an impact head on a tall riser held by a three-legged stand, its hose coiled at the foot. */
  'sprinkler-big'() {
    const k = pen(), H = 1.1;
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; k.rod([Math.sin(a) * 0.32, 0.02, Math.cos(a) * 0.32], [0, 0.55, 0], 0.02, 'iron', IRON, 'sprinkler leg'); }
    k.cyl('iron', COPPER, 0.03, 0.03, H, 0, H / 2, 0, 'sprinkler riser', { n: 6 });
    k.box('iron', BRASS, 0.08, 0.1, 0.32, 0, H + 0.05, 0.06, 'impact head');
    k.box('iron', BRASS, 0.03, 0.03, 0.22, 0, H + 0.14, -0.08, 'impact arm', { r: [0.4, 0, 0] });
    k.cyl('iron', HOSE, 0.22, 0.22, 0.08, 0.18, 0.04, 0.12, 'hose coil', { n: 10 });
    k.solid(0, 0, 0.72, 0.72, H + 0.12);
    return k;
  },
  /** A drip line on one 1 m tile: a black hose along the row with drip emitters (walk over it). */
  'drip-line'() {
    const k = pen();
    k.box('iron', HOSE, 0.035, 0.035, 1.0, 0, 0.02, 0, 'drip hose');
    for (let i = 0; i < 4; i++) k.box('iron', '#5a8a3a', 0.05, 0.03, 0.05, 0, 0.04, -0.375 + i * 0.25, 'drip hose');
    k.box('soil', '#6a4a30', 0.22, 0.01, 0.9, 0.08, 0.005, 0, 'drip hose');
    return k;
  },
  // ------------------------------------------------------------------ field
  /** A glass cloche over one tile: a bell of glass panes on a low frame, a ring handle on top (frost and snow stay off). */
  cloche() {
    const k = pen(), R = 0.38, H = 0.5;
    k.cyl('iron', IRON, R + 0.02, R + 0.02, 0.04, 0, 0.02, 0, 'cloche rim', { n: 10 });
    k.cyl('glass', '#e4f0f0', R * 0.55, R, H - 0.1, 0, 0.04 + (H - 0.1) / 2, 0, 'cloche glass', { n: 10 });
    k.cone('glass', '#e8f4f4', R * 0.56, 0.12, 0, H, 0, 'cloche glass', { n: 10 });
    k.cyl('iron', IRON, 0.05, 0.05, 0.02, 0, H + 0.1, 0, 'cloche handle', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.solid(0, 0, 2 * R + 0.04, 2 * R + 0.04, H + 0.08);
    return k;
  },
  /** A wooden trellis for climbing crops (peas, beans, cucumbers, grapes, snow peas): two posts 1 m apart, a top rail and
   *  a diamond lattice of laths up to 1.9 m. Stand it on the row; the crop grows up its −z face. */
  trellis() {
    const k = pen(), W = 1.0, H = 1.9;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.09, H + 0.1, 0.09, sx * W / 2, (H + 0.1) / 2, 0, 'trellis post');
    k.box('timber', '#e4cca8', W + 0.16, 0.07, 0.08, 0, H + 0.08, 0, 'trellis rail');
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
      const x0 = i * 0.32 - s * 0.6, x1 = i * 0.32 + s * 0.6, c0 = Math.max(-W / 2, Math.min(W / 2, x0)), c1 = Math.max(-W / 2, Math.min(W / 2, x1));
      const y0 = 0.15 + (c0 - x0) / (x1 - x0) * (H - 0.2), y1 = 0.15 + (c1 - x0) / (x1 - x0) * (H - 0.2);
      if (Math.abs(c1 - c0) < 0.08) continue;
      k.beam([c0, y0, 0.03 * s], [c1, y1, 0.03 * s], 0.03, 0.012, 'timber', '#ecd8bc', 'trellis lath');
    }
    k.solid(0, 0, W + 0.12, 0.14, H + 0.12);
    return k;
  },
  /** A lightning rod (any tree or building within 10 m is safe from strikes): a stone footing, an iron mast 6 m tall
   *  with a copper point and a ball, the earth strap down its side. */
  'lightning-rod'() {
    const k = pen(), H = 6.0;
    k.box('stone', STONE, 0.6, 0.35, 0.6, 0, 0.175, 0, 'rod footing');
    k.cyl('iron', '#7a8088', 0.05, 0.07, H, 0, 0.35 + H / 2, 0, 'rod mast', { n: 6 });
    k.blob('iron', COPPER, 0.09, 0, 0.35 + H + 0.05, 0, 'rod ball');
    k.cone('iron', COPPER, 0.04, 0.5, 0, 0.35 + H + 0.35, 0, 'rod point', { n: 6 });
    k.box('iron', COPPER, 0.025, H - 0.2, 0.015, 0.075, 0.35 + (H - 0.2) / 2, 0, 'earth strap');
    k.solid(0, 0, 0.62, 0.62, 0.35 + H + 0.1);
    return k;
  },
  /** A mushroom log: an inoculated oak log 1.6 m long on two blocks; p.look 'bare' (just soaked), 'growing' (pins) or
   *  'ripe' (clusters of brown caps along its side). */
  'mushroom-log'(r, p = {}) {
    const k = pen(), L = 1.6, R = 0.17, look = p.look || 'ripe';
    for (const sx of [-1, 1]) k.box('timber', '#c8a884', 0.3, 0.2, 0.32, sx * 0.55, 0.1, 0, 'log block');
    log(k, 0, 0.2 + R, 0, L, R, Math.PI / 2, '#a8906a');
    for (let i = 0; i < 6; i++) k.box('paint', '#e8dcc0', 0.025, 0.025, 0.012, -0.6 + i * 0.24, 0.2 + R + 0.05, -R + 0.004, 'log plug');
    if (look !== 'bare') {
      const n = look === 'ripe' ? 9 : 6, s = look === 'ripe' ? 1 : 0.45;
      for (let i = 0; i < n; i++) {
        const x = -0.65 + i * 1.3 / (n - 1), up = i % 2 ? 0.08 : -0.02, z = -R - 0.02;
        k.cyl('paint', '#efe4cc', 0.015 * s, 0.018 * s, 0.05 * s, x, 0.2 + R + up, z - 0.02, 'mushroom stem', { n: 5, r: [-1.1, 0, 0] });
        k.blob('paint', ['#8a5a32', '#9a6a3c', '#7a4a2a'][i % 3], 0.055 * s, x, 0.2 + R + up + 0.02, z - 0.05 * s, 'mushroom cap', { sc: [1, 0.45, 1] });
      }
    }
    k.solid(0, -0.02, L + 0.02, 2 * R + 0.24, 0.2 + 2 * R + 0.02);
    return k;
  },
  /** A maple tap: a tin pail on an iron spile and its lid, hung on a maple trunk (the piece's +z is the bark). */
  'maple-tap'() {
    const k = pen();
    k.box('iron', IRON, 0.02, 0.02, 0.12, 0, 1.05, 0.06, 'spile');
    k.box('iron', '#c8ccd0', 0.03, 0.18, 0.02, 0, 0.98, 0.1, 'pail hook');
    k.cyl('iron', '#d0d4d8', 0.13, 0.11, 0.3, 0, 0.78, 0.0, 'sap pail', { n: 10 });
    k.cone('iron', '#b8bcc0', 0.16, 0.1, 0, 0.98, 0.0, 'pail lid', { n: 10 });
    k.cyl('paint', '#e8c890', 0.105, 0.105, 0.02, 0, 0.88, 0.0, 'sap', { n: 10 });
    k.solid(0, 0.03, 0.34, 0.38, 1.07);
    return k;
  },
  // ------------------------------------------------------------------ path tiles (walk on them)
  /** A gravel path tile: a raked bed of pale gravel with a timber edge on two sides, 1 × 1 m. */
  'path-gravel'(r) {
    const k = pen();
    k.box('cobbles', '#d8d0c0', 1.0, 0.04, 1.0, 0, 0.02, 0, 'path gravel');
    for (let i = 0; i < 6; i++) k.box('stone', ['#c8c0b0', '#e0d8c8', '#b8b0a0'][i % 3], 0.08, 0.03, 0.06, -0.4 + r() * 0.8, 0.045, -0.4 + r() * 0.8, 'path gravel');
    return k;
  },
  /** A flagstone path tile: four worn flags with grass in the joints, 1 × 1 m. */
  'path-flagstone'(r) {
    const k = pen();
    k.box('soil', '#8a9a5a', 1.0, 0.02, 1.0, 0, 0.01, 0, 'path stone');
    for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) k.box('flagstones', ['#d8d0c4', '#ccc4b8', '#e0d8cc'][Math.floor(r() * 3)], 0.46, 0.05, 0.46, x, 0.035, z, 'path stone', { r: [0, r3((r() - 0.5) * 0.08), 0] });
    return k;
  },
  // ------------------------------------------------------------------ gates (in a fence: wood rail, picket or wire)
  /** A field gate in a post-and-rail fence: two posts 1.8 m apart, a five-bar leaf; p.look 'open' swings it back (+z). */
  'gate-rail'(r, p = {}) { return gate(p.look === 'open', 'rail'); },
  /** A garden gate in a picket fence: capped posts and a picket leaf; p.look 'open'. */
  'gate-picket'(r, p = {}) { return gate(p.look === 'open', 'picket'); },
  /** A wire-fence gate: two posts and a wire-mesh leaf on a steel frame; p.look 'open'. */
  'gate-wire'(r, p = {}) { return gate(p.look === 'open', 'wire'); },
  // ------------------------------------------------------------------ the yard
  /** A storage chest: an iron-banded plank chest with a domed lid and a hasp. 1.0 × 0.6 m. */
  chest() {
    const k = pen(), W = 1.0, D = 0.6, H = 0.55;
    k.box('planks', '#c89a68', W, H, D, 0, H / 2, 0, 'chest');
    k.cyl('planks', '#b8885a', D / 2, D / 2, W, 0, H, 0, 'chest lid', { n: 8, r: [0, 0, Math.PI / 2], arc: Math.PI });
    for (const sx of [-1, 1]) k.box('iron', '#6a6e72', 0.06, H + 0.02, D + 0.02, sx * (W / 2 - 0.14), H / 2, 0, 'chest band');
    k.box('iron', '#d8b060', 0.1, 0.14, 0.03, 0, H - 0.05, -D / 2 - 0.015, 'chest hasp');
    k.solid(0, 0, W + 0.02, D + 0.04, H + D / 2);
    return k;
  },
  /** The chopping block: a broad oak round with an axe sunk in it, split logs and chips round its foot. */
  'chopping-block'() {
    const k = pen();
    k.cyl('timber', '#c8a880', 0.36, 0.4, 0.55, 0, 0.275, 0, 'chopping block', { n: 10 });
    k.cyl('planks', '#e8d0a8', 0.35, 0.35, 0.02, 0, 0.56, 0, 'chopping block top', { n: 10 });
    k.box('timber', W_TINT, 0.05, 0.05, 0.7, 0.05, 0.75, -0.12, 'axe handle', { r: [-0.9, 0.3, 0] });
    k.box('iron', '#b0b4b8', 0.04, 0.16, 0.2, 0, 0.6, 0.04, 'axe head', { r: [0, 0.3, 0] });
    for (let i = 0; i < 3; i++) k.box('timber', ['#e0c8a0', '#d8bc90', '#e8d0a8'][i], 0.12, 0.12, 0.42, 0.55, 0.06 + (i === 2 ? 0.11 : 0), -0.2 + i * 0.16, 'split log', { r: [0, 0.2 + i * 0.3, 0] });
    k.solid(0.12, 0, 1.2, 1.0, 0.6);
    return k;
  },
  /** The woodpile lean-to: a shingle roof on four posts over a plank floor 2.8 × 1.2 m; p.fill 0..10 = how full the
   *  split-log stack is (rows of log ends fill it bottom up, the game's woodpile steps). */
  'woodpile-shed'(r, p = {}) {
    const k = pen(), W = 2.8, D = 1.2, yb = 2.4, yf = 2.15, f = fillOf(p);
    k.box('planks', '#c8a880', W, 0.1, D, 0, 0.05, 0, 'woodpile floor');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz < 0 ? yf : yb; k.box('timber', W_TINT, 0.12, h, 0.12, sx * (W / 2 - 0.06), h / 2, sz * (D / 2 - 0.06), 'woodpile post'); }
    k.box('planks', '#d4b48c', W - 0.12, yb - 0.3, 0.05, 0, (yb - 0.3) / 2 + 0.1, D / 2 - 0.05, 'woodpile back');
    const a = Math.atan2(yb - yf, D);
    k.box('shingles', '#ffffff', W + 0.4, 0.08, D + 0.5, 0, (yb + yf) / 2 + 0.06, 0, 'woodpile roof', { r: [r3(-a), 0, 0], under: 'planks' });
    // the stack: up to 5 rows of log ends, 2 steps a row (half rows), split logs laid lengthways (along z)
    const rows = f / 2, per = 9, lw = (W - 0.3) / per;
    for (let row = 0; row < Math.ceil(rows); row++) {
      const n = row + 1 <= rows ? per : Math.round(per / 2);
      for (let i = 0; i < n; i++) k.cyl('timber', ['#e0c098', '#d4b088', '#e8cca4'][(i + row) % 3], lw * 0.48, lw * 0.48, D - 0.25, -W / 2 + 0.15 + lw * (i + 0.5), 0.1 + lw * 0.48 + row * lw * 0.92, -0.05, 'woodpile log', { n: 5, r: [Math.PI / 2, 0, 0] });
    }
    k.solid(0, 0, W, D, Math.max(0.12, Math.min(yf, 0.1 + Math.ceil(rows) * lw * 0.92 + 0.06)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.solid(sx * (W / 2 - 0.06), sz * (D / 2 - 0.06), 0.14, 0.14, sz < 0 ? yf : yb);
    k.solid(0, D / 2 - 0.05, W - 0.12, 0.08, yb - 0.2);
    return k;
  },
  /** The stone pile (stones hauled off the fields — never mined): a low dry-stone ring that fills with stones, p.fill 0..10. */
  'stone-pile'(r, p = {}) {
    const k = pen(), R = 1.2, f = fillOf(p);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.box('fieldstone', '#cfc6b8', 0.5, 0.35, 0.3, Math.sin(a) * R, 0.175, Math.cos(a) * R, 'stone pile ring', { r: [0, r3(a), 0] }); }
    for (let i = 0; i < f * 3; i++) { const a = i * 2.4, rr = (R - 0.35) * Math.sqrt(((i * 0.37) % 1)), y = 0.12 + Math.floor(i / 10) * 0.16; k.blob('stone', ['#c8c0b4', '#b8b0a4', '#d8d0c4'][i % 3], 0.13 + r() * 0.06, Math.sin(a) * rr, y, Math.cos(a) * rr, 'stone', { sc: [1, 0.7, 1] }); }
    k.solid(0, 0, 2 * R + 0.32, 2 * R + 0.32, 0.35);
    return k;
  },
  /** A packing shed: an open-fronted timber shed 5 × 3.5 m with a packing table, crate stacks, scales and a slate. */
  'packing-shed'(r) {
    const k = pen(), W = 5, D = 3.5, yb = 2.8, yf = 2.5;
    k.box('planks', '#c8b090', W, 0.1, D, 0, 0.05, 0, 'shed floor');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz < 0 ? yf : yb; k.box('timber', W_TINT, 0.16, h, 0.16, sx * (W / 2 - 0.08), h / 2, sz * (D / 2 - 0.08), 'shed post'); k.solid(sx * (W / 2 - 0.08), sz * (D / 2 - 0.08), 0.18, 0.18, h); }
    k.box('planks', '#d4b48c', W - 0.16, yb - 0.1, 0.06, 0, (yb - 0.1) / 2, D / 2 - 0.05, 'shed back'); k.solid(0, D / 2 - 0.05, W - 0.16, 0.1, yb - 0.3);
    for (const sx of [-1, 1]) { k.box('planks', '#d0b088', 0.06, yb - 0.4, D - 1.2, sx * (W / 2 - 0.05), (yb - 0.4) / 2 + 0.1, 0.5, 'shed side'); k.solid(sx * (W / 2 - 0.05), 0.5, 0.1, D - 1.2, yb - 0.4); }
    const a = Math.atan2(yb - yf, D);
    k.box('shingles', '#ffffff', W + 0.5, 0.1, D + 0.6, 0, (yb + yf) / 2 + 0.08, 0, 'shed roof', { r: [r3(-a), 0, 0], under: 'planks' });
    // the packing table along the back, crates on and under it, scales, a slate
    k.box('planks', '#e0c8a0', 3.2, 0.06, 0.9, -0.4, 0.9, 0.95, 'packing table');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.07, 0.87, 0.07, -0.4 + sx * 1.5, 0.435, 0.95 + sz * 0.38, 'table leg');
    k.solid(-0.4, 0.95, 3.2, 0.9, 0.93);
    for (let i = 0; i < 3; i++) crateAt(k, -1.4 + i * 0.75, 0.93, 0.95, ['greens', 'roots', 'fruit'][i], r);
    k.box('iron', '#a8acb0', 0.4, 0.06, 0.4, 0.95, 0.97, 0.9, 'scale pan'); k.box('iron', '#8a8e92', 0.12, 0.3, 0.12, 0.95, 1.08, 1.15, 'scale');
    for (let i = 0; i < 3; i++) crateAt(k, W / 2 - 0.55, 0.1 + i * 0.32, -0.6, 'empty', r);
    k.solid(W / 2 - 0.55, -0.6, 0.64, 0.44, 1.06);
    k.box('slate', '#4a5058', 0.5, 0.36, 0.03, -1.8, 1.45, D / 2 - 0.1, 'slate');
    return k;
  },
  // ------------------------------------------------------------------ animal buildings (the coop line; barns are landmarks)
  /** The big coop (8 birds): a long plank house on legs 4.0 × 2.4 m, two nest-box bays, a skylight, a wide door and ramp. */
  'coop-big'() { return coopHouse(4.0, 2.4, { nests: 2, skylight: true, paint: '#f0dcc4', trim: '#8a6040' }); },
  /** The deluxe coop (12 birds): a painted coop 5.0 × 2.8 m with three nest bays, a skylight, a weathervane hen on the
   *  ridge, an automatic feeder hopper on its side and a window box. */
  'coop-deluxe'() { return coopHouse(5.0, 2.8, { nests: 3, skylight: true, paint: '#e8e0c8', trim: '#a83a2a', vane: true, hopper: true, flowers: true }); },
  /** A rabbit hutch: two raised plank rooms with wire fronts under a felt roof, a ramp to a little wire run. 2.2 × 1.6 m. */
  'rabbit-hutch'() {
    const k = pen(), W = 1.6, D = 0.7, H = 0.7;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.08, 0.5, 0.08, sx * (W / 2 - 0.05), 0.25, sz * (D / 2 - 0.05) + 0.4, 'hutch leg');
    k.box('planks', '#e8d0b0', W, H, D, 0, 0.5 + H / 2, 0.4, 'hutch');
    for (const sx of [-1, 1]) k.box('iron', '#c8ccd0', W / 2 - 0.12, H - 0.16, 0.02, sx * W / 4, 0.5 + H / 2, 0.4 - D / 2 - 0.02, 'hutch wire');
    k.box('planks', '#c8a880', 0.06, H, D, 0, 0.5 + H / 2, 0.4, 'hutch divider');
    k.box('paint', '#4a4e52', W + 0.2, 0.05, D + 0.25, 0, 0.5 + H + 0.05, 0.4, 'hutch roof', { r: [0.12, 0, 0] });
    k.solid(0, 0.4, W + 0.24, D + 0.3, 0.5 + H + 0.06);
    // the run in front
    const rz = -0.45, rw = 1.4, rd = 0.8, rh = 0.5;
    for (const [a, b] of [[[-rw / 2, rz - rd / 2], [rw / 2, rz - rd / 2]], [[-rw / 2, rz - rd / 2], [-rw / 2, rz + rd / 2]], [[rw / 2, rz - rd / 2], [rw / 2, rz + rd / 2]]]) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      k.box('iron', '#c8ccd0', 0.02, rh, L, (a[0] + b[0]) / 2, rh / 2, (a[1] + b[1]) / 2, 'run wire', { r: [0, r3(yaw), 0] });
      for (const t of [0, 1]) k.box('timber', W_TINT, 0.05, rh + 0.02, 0.05, a[0] + (b[0] - a[0]) * t, (rh + 0.02) / 2, a[1] + (b[1] - a[1]) * t, 'run post');
      k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.08, L + 0.08, rh + 0.02, yaw);
    }
    k.beam([0.3, 0.5, 0.05], [0.3, 0.02, -0.4], 0.2, 0.03, 'planks', '#e0c8a8', 'hutch ramp');
    k.solid(0.3, -0.18, 0.24, 0.5, 0.5);
    return k;
  },
  /** A dog house: a little plank house with a pitched shingle roof, a round-topped door and a name board (no letters),
   *  a water bowl by it. 1.1 × 1.3 m. */
  'dog-house'(r) {
    const k = pen(), W = 1.0, D = 1.2, H = 0.75;
    k.box('planks', '#d8b890', W, H, D, 0, H / 2 + 0.04, 0.05, 'dog house');
    k.box('timber', W_DARK, W + 0.04, 0.06, D + 0.04, 0, 0.03, 0.05, 'dog house floor');
    for (const sx of [-1, 1]) k.box('shingles', '#ffffff', 0.68, 0.06, D + 0.2, sx * 0.27, H + 0.27, 0.05, 'dog house roof', { r: [0, 0, r3(-sx * 0.72)], under: 'planks' });
    k.prism('planks', '#d8b890', [[-W / 2, 0], [W / 2, 0], [0, 0.42]], 0.04, 0, H + 0.04, 0.05 - D / 2 + 0.02, [0, 0, 0], 'dog house gable');
    k.box('paint', '#3a2a20', 0.42, 0.5, 0.02, 0, 0.32, 0.05 - D / 2 - 0.005, 'dog house door');
    k.cyl('paint', '#3a2a20', 0.21, 0.21, 0.02, 0, 0.57, 0.05 - D / 2 - 0.005, 'dog house door', { n: 10, r: [Math.PI / 2, 0, 0] });
    k.box('paint', '#c8463a', 0.36, 0.1, 0.02, 0, H + 0.2, 0.05 - D / 2 + 0.005, 'name board');
    k.cyl('iron', '#8aa0b8', 0.12, 0.1, 0.07, 0.62, 0.035, -0.45, 'water bowl', { n: 10 });
    k.solid(0, 0.05, W + 0.3, D + 0.2, H + 0.4); k.solid(0.62, -0.45, 0.26, 0.26, 0.07);
    return k;
  },
  /** One bee hive (the game's hive building): a white stacked box hive on a stand with a sloped lid and an entrance slot. */
  'bee-hive'() {
    const k = pen(), W = 0.55, D = 0.5;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.06, 0.35, 0.06, sx * 0.22, 0.175, sz * 0.2, 'hive stand');
    k.box('planks', '#e0c8a8', W + 0.1, 0.05, D + 0.1, 0, 0.37, 0, 'hive floor');
    for (let i = 0; i < 3; i++) k.box('paint', ['#f4f0e4', '#ece6d6', '#f4f0e4'][i], W, 0.22, D, 0, 0.5 + i * 0.23, 0, 'hive box');
    k.box('iron', '#a8acb0', W + 0.1, 0.06, D + 0.1, 0, 1.22, 0, 'hive lid', { r: [0.08, 0, 0] });
    k.box('paint', '#3a3226', 0.3, 0.03, 0.01, 0, 0.42, -D / 2 - 0.005, 'hive entrance');
    k.solid(0, 0, W + 0.12, D + 0.12, 1.25);
    return k;
  },
  /** An automatic feeder hopper (deluxe coop / barn): a galvanised hopper on legs over a trough. */
  'feed-hopper'() {
    const k = pen();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('iron', IRON, 0.05, 1.0, 0.05, sx * 0.35, 0.5, sz * 0.25, 'hopper leg');
    k.box('iron', '#c0c6cc', 0.8, 0.6, 0.6, 0, 1.25, 0, 'hopper');
    k.prism('iron', '#b0b6bc', [[-0.4, 0], [0.4, 0], [0.12, -0.4], [-0.12, -0.4]], 0.6, 0, 0.95, 0.3, [0, 0, 0], 'hopper');
    k.box('iron', '#a0a6ac', 1.0, 0.18, 0.35, 0, 0.12, -0.15, 'hopper trough');
    k.box('paint', '#d8c890', 0.9, 0.04, 0.28, 0, 0.2, -0.15, 'feed');
    k.solid(0, -0.05, 1.02, 0.72, 1.57);
    return k;
  },
  /** A water tank on a stone plinth (auto-water for a barn): a ribbed galvanised drum with a lid, a pipe and tap. */
  'water-tank'() {
    const k = pen(), R = 0.75, H = 1.4;
    k.box('stone', STONE, 1.7, 0.4, 1.7, 0, 0.2, 0, 'tank plinth');
    k.cyl('iron', '#b8bec4', R, R, H, 0, 0.4 + H / 2, 0, 'water tank', { n: 14 });
    for (let i = 1; i < 4; i++) k.cyl('iron', '#a0a6ac', R + 0.02, R + 0.02, 0.05, 0, 0.4 + i * H / 4, 0, 'tank rib', { n: 14 });
    k.cone('iron', '#a8aeb4', R + 0.06, 0.25, 0, 0.4 + H + 0.12, 0, 'tank lid', { n: 14 });
    k.beam([R * 0.5, 0.5, -R * 0.6], [R * 0.6, 0.3, -R - 0.05], 0.06, 0.06, 'iron', IRON, 'tank pipe');
    k.solid(0, 0, 1.72, 1.72, 0.4 + H + 0.25);
    return k;
  },
  /** A manure bin: three slatted timber bays, a fork leaning on it. 3 × 1.4 m. */
  'manure-bin'() {
    const k = pen(), W = 3, D = 1.4, H = 1.0;
    for (const x of [-W / 2, -W / 6, W / 6, W / 2]) k.box('planks', '#c8a880', 0.08, H, D, x, H / 2, 0, 'bin wall');
    k.box('planks', '#c0a078', W, H, 0.08, 0, H / 2, D / 2, 'bin wall');
    for (let i = 0; i < 3; i++) k.box('soil', ['#6a4a30', '#7a5a3a', '#5a3e28'][i], W / 3 - 0.12, 0.5 + i * 0.1, D - 0.15, -W / 3 + i * W / 3, (0.5 + i * 0.1) / 2, 0.02, 'manure');
    k.beam([W / 2 + 0.1, 0.02, -0.3], [W / 2 + 0.05, 1.3, 0.2], 0.04, 0.04, 'timber', W_TINT, 'fork');
    k.solid(0, 0, W + 0.1, D + 0.1, H); k.solid(W / 2 + 0.08, -0.05, 0.16, 0.7, 1.3);
    return k;
  },
  /** An incubator (big coop and up): a varnished cabinet with a glass top window and a warm lamp glow, on a stand. */
  incubator(r, p) {
    const k = pen(), W = p?.size?.[0] ?? 0.8, D = p?.size?.[1] ?? 0.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.05, 0.55, 0.05, sx * (W / 2 - 0.05), 0.275, sz * (D / 2 - 0.05), 'incubator leg');
    k.box('timber', '#b88a5a', W, 0.4, D, 0, 0.75, 0, 'incubator');
    k.box('glass', '#ffd890', W * 0.6, 0.02, D * 0.55, 0, 0.96, 0, 'incubator window');
    for (let i = 0; i < 6; i++) k.blob('paint', '#f4ecdc', 0.035, -W * 0.22 + (i % 3) * W * 0.22, 0.93, (i < 3 ? -1 : 1) * D * 0.12, 'egg', { sc: [1, 1.25, 1] });
    k.box('iron', '#a8acb0', 0.08, 0.08, 0.02, W * 0.35, 0.75, -D / 2 - 0.01, 'thermometer');
    k.solid(0, 0, W, D, 0.97);
    return k;
  },
  /** A pet bed: a round padded basket with a blanket and a toy ball (indoors, by the stove). */
  'pet-bed'(r, p) {
    const k = pen(), R = (p?.size?.[0] ?? 0.9) / 2;
    k.cyl('thatch', '#d8b880', R, R - 0.04, 0.22, 0, 0.11, 0, 'pet basket', { n: 12 });
    k.cyl('cloth', '#c86a5a', R - 0.08, R - 0.08, 0.06, 0, 0.17, 0, 'pet cushion', { n: 12 });
    k.box('cloth', '#e8d8b8', R * 1.2, 0.03, R * 0.8, R * 0.1, 0.21, 0.05, 'pet blanket', { r: [0, 0.4, 0] });
    k.blob('paint', '#e84a3a', 0.06, R * 0.5, 0.26, -R * 0.4, 'toy ball');
    k.solid(0, 0, 2 * R, 2 * R, 0.3);
    return k;
  },
  // ------------------------------------------------------------------ goods: crates a truck carries, things a farmer holds
  /** A produce crate (0.6 × 0.4 × 0.3 m, slatted pine, rope handles); p.goods = what is in it (empty, roots, greens,
   *  fruit, eggs, fish, flowers); p.n = 1..3 crates stacked. A truck bed holds 12 of them in two rows. */
  'produce-crate'(r, p = {}) {
    const k = pen(), n = Math.max(1, Math.min(3, p.n || 1));
    for (let i = 0; i < n; i++) crateAt(k, 0, i * 0.32, 0, i === n - 1 ? p.goods || 'roots' : 'empty', r);
    k.solid(0, 0, 0.62, 0.42, n * 0.32 - 0.02 + (p.goods && p.goods !== 'empty' ? 0.04 : 0));
    return k;
  },
  /** A milk churn: a tall tinned steel churn with a shoulder, a lid with a mushroom knob and two handles. 0.55 m. */
  'milk-churn'() {
    const k = pen();
    k.cyl('iron', '#c8ccd0', 0.16, 0.17, 0.38, 0, 0.19, 0, 'churn', { n: 12 });
    k.cyl('iron', '#d0d4d8', 0.09, 0.16, 0.1, 0, 0.43, 0, 'churn shoulder', { n: 12 });
    k.cyl('iron', '#b8bcc0', 0.1, 0.1, 0.06, 0, 0.51, 0, 'churn lid', { n: 12 });
    k.blob('iron', '#a8acb0', 0.03, 0, 0.56, 0, 'churn knob');
    for (const sx of [-1, 1]) k.box('iron', '#a8acb0', 0.03, 0.08, 0.1, sx * 0.17, 0.44, 0, 'churn handle');
    k.solid(0, 0, 0.4, 0.36, 0.58);
    return k;
  },
  /** An egg basket: a willow basket with a hoop handle, a cloth and a dozen eggs. 0.4 m across. */
  'egg-basket'(r) {
    const k = pen();
    k.cyl('thatch', '#c8a070', 0.2, 0.15, 0.14, 0, 0.07, 0, 'basket', { n: 10 });
    k.box('cloth', '#e8dcc8', 0.3, 0.01, 0.3, 0, 0.13, 0, 'basket cloth', { r: [0, 0.6, 0] });
    for (let i = 0; i < 8; i++) { const a = i * 2.4, rr = 0.05 + (i % 3) * 0.04; k.blob('paint', GOODS.eggs[i % 4], 0.035, Math.sin(a) * rr, 0.16, Math.cos(a) * rr, 'egg', { sc: [1, 1.25, 1] }); }
    k.rod([-0.18, 0.13, 0], [0, 0.4, 0], 0.012, 'thatch', '#b89060', 'basket handle'); k.rod([0, 0.4, 0], [0.18, 0.13, 0], 0.012, 'thatch', '#b89060', 'basket handle');
    k.solid(0, 0, 0.42, 0.42, 0.4);
    return k;
  },
  /** A grain / feed sack: a hessian sack tied at the neck, a stencilled sheaf (a picture, no words). 0.5 m. */
  'grain-sack'() {
    const k = pen();
    k.blob('cloth', '#d8c4a0', 0.22, 0, 0.24, 0, 'sack', { sc: [1, 1.25, 0.75] });
    k.cyl('cloth', '#cdb896', 0.07, 0.12, 0.12, 0, 0.52, 0, 'sack neck', { n: 8 });
    k.box('cloth', '#a88a5a', 0.03, 0.04, 0.03, 0, 0.6, 0, 'sack tie');
    k.box('paint', '#6a8a3a', 0.12, 0.16, 0.01, 0, 0.25, -0.17, 'sack sheaf');
    k.solid(0, 0, 0.46, 0.36, 0.6);
    return k;
  },
  /** One small hay bale (carried on a shoulder, stacked in a barn): 0.9 × 0.45 × 0.4 m, two twines. */
  'hay-bale'() {
    const k = pen();
    k.box('thatch', '#f0dca0', 0.9, 0.4, 0.45, 0, 0.2, 0, 'hay bale');
    for (const o of [-0.22, 0.22]) k.box('cloth', '#c8a060', 0.02, 0.41, 0.46, o, 0.2, 0, 'bale twine');
    k.solid(0, 0, 0.92, 0.47, 0.41);
    return k;
  },
  /** A bundle of firewood (10 split logs tied with two cords); p.look 'green' (pale, fresh) or 'seasoned' (grey-gold). */
  'log-bundle'(r, p = {}) {
    const k = pen(), green = p.look === 'green', cols = green ? ['#e8dcb0', '#f0e4bc', '#e0d4a8'] : ['#c8a880', '#b89870', '#d0b088'];
    for (let i = 0; i < 10; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3, inRow = [4, 3, 2, 1][row], j = i - [0, 4, 7, 9][row]; k.cyl('timber', cols[i % 3], 0.05, 0.05, 0.5, (j - (inRow - 1) / 2) * 0.1, 0.05 + row * 0.085, 0, 'bundle log', { n: 5, r: [Math.PI / 2, 0, 0] }); }
    for (const o of [-0.15, 0.15]) k.box('cloth', '#8a6a4a', 0.44, 0.02, 0.025, 0, 0.12, o, 'bundle cord');
    k.solid(0, 0, 0.44, 0.52, 0.37);
    return k;
  },
};

/** a slatted pine crate at (x, y, z) with its goods */
function crateAt(k, x, y, z, goods, r) {
  const W = 0.6, D = 0.4, H = 0.3;
  k.box('planks', '#e8d0a8', W, 0.03, D, x, y + 0.015, z, 'crate');
  for (const sz of [-1, 1]) for (let s = 0; s < 3; s++) k.box('planks', s === 1 ? '#e0c49c' : '#ecd4ac', W, 0.07, 0.02, x, y + 0.06 + s * 0.1, z + sz * (D / 2 - 0.01), 'crate');
  for (const sx of [-1, 1]) for (let s = 0; s < 3; s++) k.box('planks', '#e4cca4', 0.02, 0.07, D - 0.04, x + sx * (W / 2 - 0.01), y + 0.06 + s * 0.1, z, 'crate');
  for (const sx of [-1, 1]) k.box('cloth', '#b89a6a', 0.025, 0.03, 0.12, x + sx * (W / 2 + 0.005), y + H - 0.06, z, 'crate handle');
  if (goods && goods !== 'empty') { const sub = pen(); heap(sub, r, goods, W - 0.06, D - 0.06, y + H - 0.1); for (const q of sub.parts) { q.p = [r3(q.p[0] + x), q.p[1], r3(q.p[2] + z)]; k.parts.push(q); } }
}

/** a farm gate in a 1.8 m gap: posts, a leaf of the fence's kind; open = swung back 90° into the field (+z) */
function gate(open, kind) {
  const k = pen(), G = 1.8, h = kind === 'picket' ? 1.0 : 1.15, post = kind === 'picket' ? 0.13 : 0.16;
  const tint = kind === 'picket' ? '#f2ede2' : W_TINT, m = kind === 'picket' ? 'paint' : 'timber';
  for (const sx of [-1, 1]) { k.box(m, tint, post, h + 0.25, post, sx * (G / 2 + post / 2), (h + 0.25) / 2, 0, 'gate post'); k.solid(sx * (G / 2 + post / 2), 0, post + 0.04, post + 0.04, h + 0.25); }
  const L = G - 0.06, hx = -G / 2 + 0.03;
  // the leaf runs along +x when shut, along +z when open (hinged on the −x post)
  const along = (t, y, w, hh, mm, tt, tag) => open ? k.box(mm, tt, w, hh, 0.04, hx + 0.03, y, 0.06 + t * L, tag, { r: [0, r3(Math.PI / 2), 0] }) : k.box(mm, tt, 0.04, hh, w, hx + t * L, y, 0, tag, { r: [0, r3(Math.PI / 2), 0] });
  const bar = (y, hh = 0.08) => open ? k.box(m, kind === 'wire' ? '#8a9098' : tint, 0.05, hh, L, hx + 0.03, y, 0.06 + L / 2, 'gate bar') : k.box(m, kind === 'wire' ? '#8a9098' : tint, L, hh, 0.05, hx + L / 2, y, 0, 'gate bar');
  if (kind === 'rail') { for (let i = 0; i < 5; i++) bar(0.22 + i * 0.2); for (const t of [0.02, 0.5, 0.98]) along(t, 0.6, 0.08, 1.0, 'timber', '#e0c8ac', 'gate stile'); }
  else if (kind === 'picket') { bar(0.25, 0.07); bar(0.7, 0.07); const n = 9; for (let i = 0; i < n; i++) along((i + 0.5) / n, 0.48, 0.08, 0.86, 'paint', '#f2ede2', 'gate paling'); }
  else { const steel = '#8a9098'; bar(0.1, 0.05); bar(h - 0.05, 0.05); for (const t of [0.01, 0.99]) along(t, h / 2, 0.05, h, 'iron', steel, 'gate frame'); for (let i = 1; i < 12; i++) along(i / 12, h / 2, 0.015, h - 0.1, 'iron', '#c8ccd0', 'gate wire'); }
  const top = kind === 'rail' ? 1.1 : kind === 'picket' ? 0.91 : h;
  if (open) k.solid(hx + 0.03, 0.06 + L / 2, 0.1, L + 0.02, top); else k.solid(hx + L / 2, 0, L + 0.02, 0.1, top);
  return k;
}

/** a walk-in coop house on legs (the big and deluxe looks) */
function coopHouse(W, D, o) {
  const k = pen(), H = 1.8, legs = 0.45;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.14, legs, 0.14, sx * (W / 2 - 0.1), legs / 2, sz * (D / 2 - 0.1), 'coop leg');
  k.box('planks', o.paint, W, H, D, 0, legs + H / 2, 0, 'coop');
  for (const sx of [-1, 1]) k.box('timber', o.trim, 0.08, H, 0.06, sx * (W / 2 - 0.02), legs + H / 2, -D / 2 - 0.02, 'coop corner');
  k.box('door', '#8a6040', 0.9, 1.4, 0.05, W * 0.18, legs + 0.72, -D / 2 - 0.03, 'coop door');
  k.box('planks', '#e0c8a8', 0.5, 0.5, 0.05, -W * 0.3, legs + 0.35, -D / 2 - 0.03, 'coop hatch');
  k.box('glass', '#d8e8f0', 0.6, 0.4, 0.04, -W * 0.3, legs + 1.25, -D / 2 - 0.03, 'coop window');
  for (let i = 0; i < o.nests; i++) {
    const z = -D / 2 + (i + 0.5) * D / o.nests;
    k.box('planks', '#e8d0b0', 0.55, 0.55, D / o.nests - 0.1, W / 2 + 0.27, legs + 0.65, z, 'nest box');
  }
  k.box('shingles', '#ffffff', 0.7, 0.06, D - 0.1, W / 2 + 0.3, legs + 0.98, 0, 'nest box roof', { r: [0, 0, -0.3], under: 'planks' });
  for (const sz of [-1, 1]) k.box('shingles', '#ffffff', W + 0.3, 0.08, D / 2 + 0.35, 0, legs + H + 0.32, sz * (D / 4 + 0.07), 'coop roof', { r: [r3(sz * 0.42), 0, 0], under: 'planks' });
  if (o.skylight) k.box('glass', '#e0f0f4', 0.7, 0.04, 0.5, -W * 0.2, legs + H + 0.42, -D / 4 - 0.02, 'coop skylight', { r: [-0.42, 0, 0] });
  if (o.vane) { k.cyl('iron', '#3a3a38', 0.02, 0.02, 0.6, W * 0.3, legs + H + 0.85, 0, 'vane rod', { n: 5 }); k.box('iron', '#3a3a38', 0.3, 0.2, 0.02, W * 0.3, legs + H + 1.1, 0, 'vane hen'); }
  if (o.hopper) { k.box('iron', '#c0c6cc', 0.5, 0.7, 0.5, -W / 2 - 0.3, 0.95, 0.2, 'feed hopper'); k.box('iron', '#a0a6ac', 0.6, 0.15, 0.4, -W / 2 - 0.3, 0.45, 0.2, 'feed hopper'); for (const sz of [-1, 1]) k.box('iron', IRON, 0.05, 0.6, 0.05, -W / 2 - 0.3, 0.3, 0.2 + sz * 0.2, 'hopper leg'); }
  if (o.flowers) { k.box('planks', o.trim, 0.7, 0.16, 0.18, -W * 0.3, legs + 0.98, -D / 2 - 0.12, 'window box'); k.blob('flowers', '#f0b0c8', 0.12, -W * 0.3, legs + 1.1, -D / 2 - 0.12, 'window box', { sc: [2.6, 0.8, 1.2] }); }
  // the ramp down from the hatch
  k.beam([-W * 0.3, legs + 0.12, -D / 2 - 0.05], [-W * 0.3, 0.02, -D / 2 - 0.95], 0.4, 0.04, 'planks', '#e0c8a8', 'coop ramp');
  k.solid(0.33, 0, W + 0.75, D + 0.1, legs + H + 0.3);
  k.solid(-W * 0.3, -D / 2 - 0.5, 0.44, 0.95, legs + 0.12);
  if (o.flowers) k.solid(-W * 0.3, -D / 2 - 0.12, 0.72, 0.2, legs + 1.2);
  if (o.hopper) k.solid(-W / 2 - 0.3, 0.2, 0.62, 0.52, 1.3);
  return k;
}

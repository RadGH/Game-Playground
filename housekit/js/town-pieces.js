// House Kit — town pieces for an era town (2026-12-02, for Larkfield round 3, PLAN §4.8 A9; reusable): the furniture
// every town building's rooms need, the era shop fronts (pictogram signs — pictures, never letters — awnings and
// window displays) and the town's extra buildings' pieces. Pure (no three.js); colliders from the same numbers as the
// parts (tests/trades.test.mjs: colliders = drawn). Merged into TRADE_PROPS by js/trades.js.
//
//   furniture   desk · bookshelf · pew · lectern · school-desk · blackboard · diner-booth · bar-counter · round-table ·
//               piano · fireplace · dart-board · chess-table · work-bench · clinic-cot · medicine-cabinet · mail-sorter ·
//               display-case · baker-oven · dress-form · sewing-table · rod-rack · radio-desk · filing-cabinet ·
//               chair-row · stage · cream-vat · printing-press (look old | new) · plant-bench · sofa · waiting-bench
//               (size [along x, along z] and h from a game's interior rows, like trades.js FURNITURE; −z = the side you use)
//   shop fronts shop-sign (icon: SIGN_ICONS) · awning (colour, w) · window-display (goods: WINDOW_GOODS, w)
//   town        glasshouse (bays 1 | 2) · dye-shed · pier (len) · lookout-tower · timber-pile · cellar-door (look open) ·
//               strongbox · enchanting-table (2026-12-06, Deepmark: the inn's stash, the enchanter) ·
//               waystone (2026-12-06, Deepmark's town) · gibbet · beacon (2026-12-17, Wyrmroad's Gallows Moor)
// Sizes against a 1.8 m person: a desk 0.76 m, a pew 0.9, a shop sign hangs at 2.4–2.9 m (walk under it).
import { r3, W_TINT, W_DARK, STONE, pen, fsize, FW, FD, shelfGoods } from './pen.js';

/** the pictograms a shop sign can show (geometry on a painted board: no text anywhere, lessons + PLAN §4.8) */
export const SIGN_ICONS = Object.freeze(['envelope', 'loaf', 'cup', 'book', 'bell', 'fish', 'churn', 'cross', 'wrench', 'sheaf', 'spool', 'flower', 'note', 'train', 'mug', 'saw', 'key', 'paw', 'paper', 'basket', 'scales', 'pot']);
/** what a shop window shows */
export const WINDOW_GOODS = Object.freeze(['bread', 'produce', 'cloth', 'cakes', 'flowers', 'tackle', 'parcels', 'books', 'tins', 'tools', 'seeds', 'bottles', 'cheese']);
/** pieces that hang overhead or lie flat: no collider (tests know them) */
export const OVERHEAD = Object.freeze(['shop-sign', 'awning']);

const SIGN_INK = '#2e2a26', GOLD = '#d8b050';
export function icon(k, name, x, y, z, s, side, ink = SIGN_INK) {
  // drawn on a hanging board's face: its normal is ±x (side), icon-local px runs along z (mirrored so both faces read the same), py up
  const Z = px => z - side * px * s, X = x + side * 0.012;
  const B = (w, h, px, py, rz = 0, m = 'paint', t = ink) => k.box(m, t, 0.02, h * s, w * s, X, y + py * s, Z(px), 'sign icon', rz ? { r: [r3(side * rz), 0, 0] } : {});
  const C = (rad, px, py, t = ink, d = 0.02) => k.cyl('paint', t, rad * s, rad * s, d, X, y + py * s, Z(px), 'sign icon', { n: 10, r: [0, 0, Math.PI / 2] });
  const O = (m, t, rad, px, py, sc) => k.blob(m, t, rad * s, X, y + py * s, Z(px), 'sign icon', { sc: [sc[2], sc[1], sc[0]] });
  switch (name) {
    case 'envelope': B(0.62, 0.4, 0, 0, 0, 'paint', '#f4ecd8'); B(0.36, 0.04, -0.15, 0.06, -0.55); B(0.36, 0.04, 0.15, 0.06, 0.55); break;
    case 'loaf': O('paint', '#c8883a', 0.3, 0, 0, [1.1, 0.6, 0.15]); for (const o of [-0.12, 0, 0.12]) B(0.04, 0.16, o, 0.08, 0.5, 'paint', '#e8c890'); break;
    case 'cup': B(0.36, 0.3, 0, -0.02); C(0.08, 0.24, 0); B(0.5, 0.04, 0, -0.2); for (const o of [-0.08, 0.06]) B(0.03, 0.14, o, 0.24, 0.3, 'paint', '#d8d0c0'); break;
    case 'book': B(0.26, 0.4, -0.14, 0, 0.12, 'paint', '#8a2a2a'); B(0.26, 0.4, 0.14, 0, -0.12, 'paint', '#8a2a2a'); B(0.03, 0.4, 0, 0); break;
    case 'bell': k.cone('paint', GOLD, 0.24 * s, 0.4 * s, X, y + 0.02 * s, z, 'sign icon', { n: 10, sc: [0.15, 1, 1] }); C(0.05, 0, -0.22, GOLD); B(0.04, 0.08, 0, 0.24); break;
    case 'fish': O('paint', '#6a8aa8', 0.24, -0.04, 0, [1.3, 0.55, 0.15]); B(0.16, 0.16, 0.28, 0, Math.PI / 4, 'paint', '#6a8aa8'); C(0.03, -0.2, 0.04, '#f4f0e8'); break;
    case 'churn': B(0.24, 0.32, 0, -0.06, 0, 'paint', '#c8ccd0'); B(0.16, 0.1, 0, 0.15, 0, 'paint', '#b8bcc0'); B(0.1, 0.05, 0, 0.23); break;
    case 'cross': B(0.14, 0.46, 0, 0, 0, 'paint', '#3a8a4a'); B(0.46, 0.14, 0, 0, 0, 'paint', '#3a8a4a'); break;
    case 'wrench': B(0.08, 0.46, 0, -0.04, 0.6, 'paint', '#7a8088'); C(0.1, 0.14, 0.18, '#7a8088'); C(0.045, 0.16, 0.22, '#f0e8d8', 0.03); break;
    case 'sheaf': for (const a of [-0.35, -0.12, 0.12, 0.35]) B(0.04, 0.44, Math.sin(a) * 0.12, 0, a, 'paint', '#c8a040'); B(0.3, 0.05, 0, -0.04, 0, 'paint', '#8a5a2a'); break;
    case 'spool': B(0.32, 0.06, 0, 0.17); B(0.32, 0.06, 0, -0.17); B(0.2, 0.28, 0, 0, 0, 'paint', '#c84a5a'); break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; C(0.08, Math.sin(a) * 0.12, 0.08 + Math.cos(a) * 0.12, '#e8689a'); } C(0.06, 0, 0.08, '#f0d040'); B(0.04, 0.28, 0, -0.16, 0, 'paint', '#4a8a3a'); break;
    case 'note': C(0.09, -0.08, -0.16); B(0.04, 0.42, 0.0, 0.04); B(0.14, 0.05, 0.07, 0.24, -0.5); break;
    case 'train': B(0.46, 0.22, 0, 0.02, 0, 'paint', '#2a5a3a'); B(0.14, 0.14, -0.12, 0.2, 0, 'paint', '#2a5a3a'); B(0.06, 0.12, 0.14, 0.18); for (const o of [-0.14, 0.02, 0.16]) C(0.06, o, -0.14); break;
    case 'mug': B(0.26, 0.32, 0, 0, 0, 'paint', '#c8883a'); C(0.08, 0.17, 0, '#c8883a'); B(0.28, 0.06, 0, 0.19, 0, 'paint', '#f4ecd8'); break;
    case 'saw': B(0.46, 0.14, 0.04, 0, -0.15, 'paint', '#a8aeb4'); B(0.12, 0.18, -0.24, 0.08, 0, 'paint', '#8a5a2a'); break;
    case 'key': C(0.1, -0.14, 0, GOLD); B(0.34, 0.05, 0.1, 0, 0, 'paint', GOLD); B(0.04, 0.1, 0.22, -0.06, 0, 'paint', GOLD); break;
    case 'paw': C(0.12, 0, -0.08); for (const [px, py] of [[-0.14, 0.1], [-0.05, 0.17], [0.05, 0.17], [0.14, 0.1]]) C(0.045, px, py); break;
    case 'paper': B(0.42, 0.5, 0, 0, 0.06, 'paint', '#f4ecd8'); for (let i = 0; i < 4; i++) B(0.3, 0.03, 0.01, 0.14 - i * 0.09, 0.06); break;
    case 'basket': B(0.42, 0.2, 0, -0.08, 0, 'paint', '#c8a060'); B(0.04, 0.24, -0.16, 0.1, -0.5, 'paint', '#a88040'); B(0.04, 0.24, 0.16, 0.1, 0.5, 'paint', '#a88040'); C(0.06, -0.06, 0.04, '#d8383a'); C(0.06, 0.08, 0.04, '#6aa84a'); break;
    case 'scales': B(0.04, 0.4, 0, 0); B(0.46, 0.04, 0, 0.18); for (const o of [-0.2, 0.2]) B(0.14, 0.05, o, 0.02, 0, 'paint', GOLD); break;
    case 'pot': B(0.3, 0.24, 0, -0.1, 0, 'paint', '#c8683a'); for (const a of [-0.4, 0, 0.4]) B(0.04, 0.22, Math.sin(a) * 0.12, 0.12, a, 'paint', '#4a8a3a'); break;
    default: throw new Error(`housekit: no sign icon "${name}"`);
  }
}

/** a small chair (desk, table) at x, z facing −z (its back toward +z) */
function chair(k, x, z, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const [a, b] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) { const [px, pz] = P(a, b); k.box('timber', FD, 0.05, 0.45, 0.05, px, 0.225, pz, 'chair leg'); }
  k.box('planks', FW, 0.42, 0.04, 0.42, x, 0.46, z, 'chair seat', { r: [0, r3(yaw), 0] });
  const [bx, bz] = P(0, 0.19); k.box('timber', FD, 0.42, 0.5, 0.05, bx, 0.73, bz, 'chair back', { r: [0, r3(yaw), 0] });
}

export const TOWN_PIECES = {
  // ------------------------------------------------------------------ furniture
  /** A writing desk with a chair (the chair on the −z side), a lamp, papers and a blotter. Default 1.3 × 1.2 m. */
  desk(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.3, 1.2, 0.76), dd = Math.min(0.65, d - 0.5), z0 = d / 2 - dd / 2, h = 0.76;
    k.box('timber', FW, w, 0.05, dd, 0, h - 0.025, z0, 'desk top');
    for (const sx of [-1, 1]) k.box('timber', FD, 0.4, h - 0.05, dd - 0.04, sx * (w / 2 - 0.2), (h - 0.05) / 2, z0, 'desk pedestal');
    k.box('cloth', '#3a5a4a', 0.5, 0.01, 0.36, 0, h + 0.005, z0, 'blotter');
    k.box('paint', '#f4ecd8', 0.22, 0.01, 0.3, w * 0.25, h + 0.012, z0, 'papers', { r: [0, 0.2, 0] });
    k.cyl('iron', '#3a5a3a', 0.06, 0.08, 0.04, -w * 0.35, h + 0.02, z0 + 0.12, 'desk lamp'); k.cone('paint', '#3a6a4a', 0.1, 0.12, -w * 0.33, h + 0.34, z0 + 0.08, 'desk lamp'); k.rod([-w * 0.35, h, z0 + 0.12], [-w * 0.33, h + 0.3, z0 + 0.08], 0.012, 'iron', '#3a3a3a', 'desk lamp');
    chair(k, 0, z0 - dd / 2 - 0.2);
    k.solid(0, 0, w, d, h + 0.2);
    return k;
  },
  /** A tall bookshelf of five shelves full of books (spines in many colours). Default 1.6 × 0.4 m, 2.1 m. p.fill 0..1
   *  (default 1 = full): a sparse shelf leaves gaps (Larkfield's library before its shelf project). */
  bookshelf(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.6, 0.4, 2.1), fill = p?.fill ?? 1, cols = ['#8a2a2a', '#2a4a7a', '#3a6a3a', '#c8a040', '#6a3a6a', '#b85a2a', '#e8dcc0'];
    k.box('timber', FD, w, h, 0.04, 0, h / 2, d / 2 - 0.02, 'bookshelf back');
    for (const sx of [-1, 1]) k.box('timber', FW, 0.05, h, d, sx * (w / 2 - 0.025), h / 2, 0, 'bookshelf side');
    for (let i = 0; i < 6; i++) k.box('timber', FW, w - 0.1, 0.03, d - 0.04, 0, 0.05 + i * (h - 0.1) / 5, 0, 'bookshelf board');
    for (let i = 0; i < 5; i++) { let x = -w / 2 + 0.08; const y = 0.065 + i * (h - 0.1) / 5; while (x < w / 2 - 0.12) { const bw = 0.03 + r() * 0.04, bh = 0.2 + r() * 0.12; if (fill < 1 && r() > fill) { x += bw + 0.005; continue; } k.box('paint', cols[Math.floor(r() * cols.length)], bw, bh, d * 0.7, x + bw / 2, y + bh / 2, 0.02, 'book'); x += bw + 0.005; } }
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A chapel pew: a long bench with a high back and a book ledge behind. Default 3 × 0.6 m. */
  pew(r, p) {
    const k = pen(), [w, d] = fsize(p, 3, 0.6, 0.95);
    k.box('timber', FW, w, 0.05, d * 0.7, 0, 0.45, -d * 0.1, 'pew seat');
    k.box('timber', FD, w, 0.5, 0.05, 0, 0.7, d / 2 - 0.05, 'pew back');
    k.box('timber', FW, w, 0.03, 0.14, 0, 0.92, d / 2 + 0.02 - 0.07, 'pew ledge');
    for (const sx of [-1, 1]) k.box('timber', FD, 0.06, 0.95, d, sx * (w / 2 - 0.03), 0.475, 0, 'pew end');
    k.solid(0, 0, w, d, 0.95);
    return k;
  },
  /** A lectern: a sloped book rest on a post and a stepped base, an open book. */
  lectern(r, p) {
    const k = pen(), [w, d] = fsize(p, 0.6, 0.6, 1.2);
    k.box('timber', FD, w * 0.8, 0.08, d * 0.8, 0, 0.04, 0, 'lectern base');
    k.box('timber', FW, 0.12, 1.0, 0.12, 0, 0.55, 0, 'lectern post');
    k.box('timber', FW, w * 0.85, 0.04, 0.4, 0, 1.1, 0, 'lectern rest', { r: [0.4, 0, 0] });
    k.box('paint', '#f4ecd8', 0.4, 0.02, 0.28, 0, 1.13, -0.01, 'book', { r: [0.4, 0, 0] });
    k.solid(0, 0, w * 0.85, d * 0.8, 1.2);
    return k;
  },
  /** A school desk for two: a lift-lid desk with an inkwell and a bench seat behind it (on the +z side). 1.1 × 0.9 m. */
  'school-desk'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.1, 0.9, 0.72);
    for (const sx of [-1, 1]) k.box('iron', '#3a3a3a', 0.05, 0.7, d - 0.1, sx * (w / 2 - 0.05), 0.35, 0, 'desk frame');
    k.box('timber', FW, w, 0.04, 0.42, 0, 0.7, -d / 2 + 0.21, 'desk lid', { r: [-0.1, 0, 0] });
    k.box('timber', FD, w - 0.1, 0.16, 0.4, 0, 0.6, -d / 2 + 0.21, 'desk box');
    k.cyl('glass', '#2a2a3a', 0.025, 0.025, 0.03, w * 0.35, 0.74, -d / 2 + 0.38, 'inkwell', { n: 6 });
    k.box('planks', FW, w, 0.04, 0.26, 0, 0.42, d / 2 - 0.15, 'desk bench');
    k.solid(0, 0, w, d, 0.76);
    return k;
  },
  /** A blackboard on an easel (chalk pictures: a sum and a house — no words). 1.6 m wide. */
  blackboard(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.6, 0.6, 1.9);
    for (const sx of [-1, 1]) k.beam([sx * (w / 2 - 0.1), 0.02, -0.2], [sx * (w / 2 - 0.1), 1.9, 0.05], 0.05, 0.05, 'timber', FW, 'easel leg');
    k.beam([0, 0.02, 0.28], [0, 1.85, 0.06], 0.05, 0.05, 'timber', FW, 'easel leg');
    k.box('timber', FD, w, 1.0, 0.05, 0, 1.25, -0.06, 'blackboard frame', { r: [-0.14, 0, 0] });
    k.box('slate', '#2e3438', w - 0.1, 0.9, 0.02, 0, 1.25, -0.09, 'blackboard', { r: [-0.14, 0, 0] });
    for (let i = 0; i < 3; i++) k.box('paint', '#f0f0e8', 0.3, 0.02, 0.01, -w * 0.25, 1.45 - i * 0.14, -0.12 + i * 0.02, 'chalk', { r: [-0.14, 0, 0] });
    k.box('paint', '#f0f0e8', 0.26, 0.2, 0.01, w * 0.22, 1.25, -0.11, 'chalk', { r: [-0.14, 0, 0] });
    k.solid(0, 0, w, Math.min(d, 0.6), 1.9);
    return k;
  },
  /** A diner booth: a table between two high-backed padded benches (the table end faces −z). Default 1.2 × 1.8 m. */
  'diner-booth'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.2, 1.8, 1.2), RED = '#b8463a';
    for (const sz of [-1, 1]) {
      const z = sz * (d / 2 - 0.25);
      k.box('timber', FD, w, 0.42, 0.5, 0, 0.21, z, 'booth base');
      k.box('cloth', RED, w - 0.04, 0.12, 0.46, 0, 0.48, z, 'booth seat');
      k.box('cloth', RED, w - 0.04, 0.7, 0.14, 0, 0.85, z + sz * 0.2, 'booth back');
      k.box('timber', FW, w, 0.06, 0.16, 0, 1.22, z + sz * 0.2, 'booth top');
    }
    k.box('iron', '#c8ccd0', 0.08, 0.74, 0.08, 0, 0.37, 0, 'table post');
    k.box('stone', '#e8e4dc', w - 0.1, 0.04, d - 1.1, 0, 0.76, 0, 'booth table');
    k.cyl('glass', '#e8f0f0', 0.04, 0.04, 0.12, -0.2, 0.84, 0, 'glass', { n: 6 }); k.cyl('clay', '#f4f0e8', 0.12, 0.12, 0.02, 0.2, 0.79, 0, 'plate', { n: 10 });
    k.solid(0, 0, w, d, 1.25);
    return k;
  },
  /** A bar counter: a panelled counter, a brass foot rail, pump handles, glasses and three stools on the −z side. Default 3 × 1.4 m. */
  'bar-counter'(r, p) {
    const k = pen(), [w, d] = fsize(p, 3, 1.4, 1.1), dd = 0.7, z0 = d / 2 - dd / 2, h = 1.08;
    k.box('timber', FD, w, h - 0.06, dd, 0, (h - 0.06) / 2, z0, 'bar');
    k.box('timber', FW, w + 0.06, 0.06, dd + 0.08, 0, h - 0.03, z0, 'bar top');
    k.cyl('iron', '#d8b060', 0.025, 0.025, w, 0, 0.18, z0 - dd / 2 - 0.12, 'foot rail', { n: 6, r: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 3; i++) { const x = -w * 0.3 + i * 0.22; k.cyl('timber', FD, 0.03, 0.03, 0.3, x, h + 0.15, z0, 'pump', { n: 6 }); k.box('paint', ['#c84a3a', '#d8b050', '#3a6a4a'][i], 0.06, 0.1, 0.03, x, h + 0.33, z0, 'pump clip'); }
    for (let i = 0; i < 4; i++) k.cyl('glass', '#f0e8c8', 0.035, 0.035, 0.13, w * 0.15 + i * 0.12, h + 0.065, z0 + 0.1, 'glass', { n: 6 });
    for (let i = 0; i < 3; i++) { const x = -w / 2 + w * (i + 0.5) / 3; k.cyl('iron', '#3a3a3a', 0.03, 0.03, 0.7, x, 0.35, -d / 2 + 0.25, 'stool'); k.cyl('cloth', '#8a3a2a', 0.18, 0.18, 0.06, x, 0.72, -d / 2 + 0.25, 'stool seat', { n: 10 }); }
    k.solid(0, z0 - 0.07, w + 0.06, dd + 0.22, h); k.solid(0, -d / 2 + 0.25, w, 0.4, 0.75);
    return k;
  },
  /** A round café table with a cloth and two chairs. Default 1.6 × 1.0 m (the chairs are in the footprint). */
  'round-table'(r, p) {
    const k = pen(), [w] = fsize(p, 1.6, 1.0, 0.76);
    k.cyl('iron', '#3a3a3a', 0.04, 0.2, 0.72, 0, 0.36, 0, 'table post', { n: 8 });
    k.cyl('planks', FW, 0.38, 0.38, 0.04, 0, 0.74, 0, 'table top', { n: 12 });
    k.cyl('cloth', '#f0e0d8', 0.4, 0.4, 0.01, 0, 0.765, 0, 'tablecloth', { n: 12 });
    k.cyl('clay', '#e0e8f0', 0.04, 0.05, 0.12, 0, 0.83, 0, 'vase', { n: 6 }); k.blob('flowers', '#e8689a', 0.07, 0, 0.92, 0, 'flowers');
    for (const sx of [-1, 1]) chair(k, sx * (w / 2 - 0.22), 0, sx * Math.PI / 2);
    k.solid(0, 0, w, 0.8, 0.96);
    return k;
  },
  /** An upright piano with its stool (on the −z side), candle holders and music on the stand. 1.5 × 1.0 m. */
  piano(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.5, 1.0, 1.3), z0 = d / 2 - 0.3;
    k.box('timber', '#3a2618', w, 1.3, 0.6, 0, 0.65, z0, 'piano');
    k.box('paint', '#f4f0e6', w - 0.2, 0.03, 0.2, 0, 0.75, z0 - 0.38, 'piano keys');
    for (let i = 0; i < 9; i++) k.box('paint', '#1a1a1a', 0.04, 0.03, 0.1, -w / 2 + 0.2 + i * (w - 0.4) / 8, 0.77, z0 - 0.33, 'piano keys');
    k.box('timber', '#3a2618', w, 0.1, 0.24, 0, 0.7, z0 - 0.4, 'piano keybed');
    k.box('paint', '#f4ecd8', 0.4, 0.28, 0.01, 0, 1.0, z0 - 0.31, 'music', { r: [-0.2, 0, 0] });
    k.box('timber', '#3a2618', 0.6, 0.48, 0.34, 0, 0.24, -d / 2 + 0.17, 'piano stool');
    k.solid(0, 0, w, d, 1.3);
    return k;
  },
  /** A stone fireplace on a wall (+z): hearth, mantel with a clock and candlesticks, a fire and a fender. 1.8 × 0.8 m. */
  fireplace(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.8, 0.8, 1.4);
    k.box('stone', STONE, w, 1.25, 0.5, 0, 0.625, d / 2 - 0.25, 'fireplace');
    k.box('charcoal', '#2a2420', w * 0.5, 0.65, 0.04, 0, 0.42, d / 2 - 0.52, 'fire mouth');
    k.blob('glass', '#ffa040', 0.16, 0, 0.18, d / 2 - 0.42, 'fire', { sc: [1.6, 1, 0.8] });
    for (let i = 0; i < 3; i++) k.cyl('timber', '#8a5a3a', 0.05, 0.05, 0.4, -0.1 + i * 0.1, 0.08, d / 2 - 0.42, 'fire log', { n: 5, r: [0, 0, Math.PI / 2 + (i - 1) * 0.3] });
    k.box('timber', FD, w + 0.1, 0.08, 0.6, 0, 1.29, d / 2 - 0.28, 'mantel');
    k.box('timber', FW, 0.24, 0.26, 0.12, 0, 1.46, d / 2 - 0.2, 'mantel clock'); k.cyl('paint', '#f4ecd8', 0.08, 0.08, 0.01, 0, 1.48, d / 2 - 0.27, 'clock face', { n: 10, r: [Math.PI / 2, 0, 0] });
    for (const sx of [-1, 1]) k.cyl('iron', '#d8b060', 0.03, 0.04, 0.22, sx * 0.6, 1.44, d / 2 - 0.2, 'candlestick', { n: 6 });
    k.box('iron', '#3a3a3a', w * 0.7, 0.12, 0.03, 0, 0.06, -d / 2 + 0.05, 'fender'); k.box('stone', '#b8b0a4', w * 0.8, 0.04, d - 0.5, 0, 0.02, -0.15 + 0.1, 'hearth');
    k.solid(0, d / 2 - 0.25, w + 0.12, 0.62, 1.33); k.solid(0, -d / 2 + 0.15, w * 0.8, 0.32, 0.12);
    return k;
  },
  /** A dart board on the wall (+z) with its cabinet doors open and a throw line on the floor 2.4 m out. */
  'dart-board'(r, p) {
    const k = pen(), [w, d] = fsize(p, 0.8, 0.4, 2.0);
    k.box('timber', FD, w, 0.8, 0.08, 0, 1.6, d / 2 - 0.04, 'dart cabinet');
    k.cyl('paint', '#2a2a2a', 0.23, 0.23, 0.04, 0, 1.6, d / 2 - 0.1, 'dart board', { n: 16, r: [Math.PI / 2, 0, 0] });
    for (const [rad, t] of [[0.17, '#c84a3a'], [0.1, '#3a8a4a'], [0.03, '#c84a3a']]) k.cyl('paint', t, rad, rad, 0.045, 0, 1.6, d / 2 - 0.105, 'dart board', { n: 12, r: [Math.PI / 2, 0, 0] });
    for (const sx of [-1, 1]) k.box('timber', FW, 0.38, 0.78, 0.03, sx * (w / 2 + 0.17), 1.6, d / 2 - 0.25, 'cabinet door', { r: [0, r3(sx * 1.2), 0] });
    k.box('timber', FD, 0.4, 0.15, 0.08, 0, 0.9, d / 2 - 0.06, 'chalk ledge');
    k.solid(0, d / 2 - 0.2, w + 0.8, 0.42, 1.98);
    return k;
  },
  /** A chess table: a small square table with a board and pieces, two chairs. Default 1.5 × 0.8 m. */
  'chess-table'(r, p) {
    const k = pen(), [w] = fsize(p, 1.5, 0.8, 0.72);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.05, 0.68, 0.05, sx * 0.24, 0.34, sz * 0.24, 'table leg');
    k.box('timber', FW, 0.6, 0.04, 0.6, 0, 0.7, 0, 'table top');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.box('paint', (i + j) % 2 ? '#2a2420' : '#f0e4cc', 0.1, 0.01, 0.1, -0.15 + i * 0.1, 0.725, -0.15 + j * 0.1, 'chess board');
    for (let i = 0; i < 6; i++) k.cyl('paint', i < 3 ? '#f4ecdc' : '#2a2420', 0.02, 0.025, 0.06, -0.15 + (i % 3) * 0.1, 0.76, i < 3 ? -0.15 : 0.15, 'chess piece', { n: 5 });
    for (const sx of [-1, 1]) chair(k, sx * (w / 2 - 0.22), 0, sx * Math.PI / 2);
    k.solid(0, 0, w, 0.64, 0.96);
    return k;
  },
  /** A heavy work bench: a thick top with a vice, tools on a back board, a crate underneath. Default 2 × 0.8 m. */
  'work-bench'(r, p) {
    const k = pen(), [w, d] = fsize(p, 2, 0.8, 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.1, 0.86, 0.1, sx * (w / 2 - 0.08), 0.43, sz * (d / 2 - 0.08), 'bench leg');
    k.box('planks', FW, w, 0.08, d, 0, 0.88, 0, 'bench top');
    k.box('iron', '#5a5e62', 0.18, 0.16, 0.2, w / 2 - 0.2, 0.98, -d / 2 + 0.08, 'vice');
    k.box('planks', '#c8a880', w, 0.7, 0.04, 0, 1.3, d / 2 - 0.02, 'tool board');
    for (let i = 0; i < 6; i++) k.box('iron', i % 2 ? '#a8aeb4' : '#8a5a3a', 0.04, 0.34, 0.03, -w / 2 + 0.25 + i * (w - 0.5) / 5, 1.3, d / 2 - 0.05, 'tool');
    k.box('planks', '#e0c8a0', 0.6, 0.3, 0.4, -w * 0.25, 0.15, 0, 'crate');
    k.solid(0, 0, w, d, 1.06); k.solid(0, d / 2 - 0.02, w, 0.06, 1.65);
    return k;
  },
  /** A clinic cot: an iron-framed bed with a white sheet and a privacy screen at its foot. Default 1.0 × 2.0 m. */
  'clinic-cot'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.0, 2.0, 0.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('iron', '#e8ecf0', 0.04, 0.55, 0.04, sx * (w / 2 - 0.05), 0.275, sz * (d / 2 - 0.05), 'cot leg');
    k.box('iron', '#e8ecf0', w, 0.05, d, 0, 0.5, 0, 'cot frame');
    k.box('cloth', '#f8f8f4', w - 0.06, 0.12, d - 0.06, 0, 0.58, 0, 'cot sheet');
    k.box('cloth', '#ffffff', w * 0.6, 0.1, 0.3, 0, 0.68, d / 2 - 0.25, 'pillow');
    k.box('iron', '#e8ecf0', w, 0.5, 0.04, 0, 0.8, d / 2 - 0.02, 'cot head');
    k.solid(0, 0, w, d, 1.05);
    return k;
  },
  /** A glass-fronted medicine cabinet on legs: bottles and boxes on its shelves. Default 1.0 × 0.45 m. */
  'medicine-cabinet'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.0, 0.45, 1.8);
    k.box('paint', '#e8ecf0', w, h, d, 0, h / 2, 0, 'cabinet');
    for (let i = 0; i < 3; i++) shelfGoods(k, -w / 2 + 0.06, w / 2 - 0.06, 0.5 + i * 0.42, -0.02, d - 0.1, r);
    k.box('glass', '#e0f0f4', w - 0.08, h - 0.5, 0.02, 0, (h - 0.5) / 2 + 0.45, -d / 2 - 0.01, 'cabinet glass');
    k.box('paint', '#3a8a4a', 0.16, 0.05, 0.01, 0, h - 0.15, -d / 2 - 0.02, 'cross'); k.box('paint', '#3a8a4a', 0.05, 0.16, 0.01, 0, h - 0.15, -d / 2 - 0.02, 'cross');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** The post office sorting frame: a wall of pigeonholes with letters and parcels, a sorting table in front. 1.8 × 0.9 m. */
  'mail-sorter'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.8, 0.9, 1.9), z0 = d / 2 - 0.2;
    k.box('timber', FD, w, h, 0.4, 0, h / 2, z0, 'pigeonholes');
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = -w / 2 + 0.15 + i * (w - 0.3) / 5, y = 1.0 + j * 0.22; k.box('timber', '#3a2618', 0.22, 0.17, 0.02, x, y, z0 - 0.2, 'pigeonhole'); if ((i + j * 3) % 4) k.box('paint', ['#f4ecd8', '#e8d8b8', '#d8e4f0'][(i + j) % 3], 0.16, 0.08, 0.02, x, y - 0.03, z0 - 0.21, 'letter'); }
    k.box('planks', FW, w, 0.05, 0.45, 0, 0.85, -d / 2 + 0.24, 'sorting table');
    for (const sx of [-1, 1]) k.box('timber', FD, 0.06, 0.83, 0.4, sx * (w / 2 - 0.05), 0.415, -d / 2 + 0.24, 'table leg');
    k.box('paint', '#c8a070', 0.4, 0.2, 0.3, w * 0.25, 0.97, -d / 2 + 0.24, 'parcel'); k.box('cloth', '#8a6a4a', 0.41, 0.02, 0.04, w * 0.25, 1.07, -d / 2 + 0.24, 'parcel string');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A glass display case counter: a timber base, glass sides and top, goods on two glass shelves. Default 2 × 0.7 m. */
  'display-case'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2, 0.7, 1.0);
    k.box('timber', FD, w, 0.4, d, 0, 0.2, 0, 'case base');
    k.box('glass', '#e4f0f0', w, h - 0.4, 0.02, 0, 0.4 + (h - 0.4) / 2, -d / 2, 'case glass');
    k.box('glass', '#e4f0f0', w, 0.02, d, 0, h, 0, 'case glass');
    shelfGoods(k, -w / 2 + 0.05, w / 2 - 0.05, 0.4, 0, d - 0.15, r); shelfGoods(k, -w / 2 + 0.05, w / 2 - 0.05, 0.7, 0, d - 0.15, r);
    k.box('glass', '#e4f0f0', w - 0.04, 0.02, d - 0.06, 0, 0.7, 0, 'case shelf');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A baker's oven: a brick oven with an iron door and a chimney breast, a peel against it, loaves cooling on a rack. 2 × 1.2 m. */
  'baker-oven'(r, p) {
    const k = pen(), [w, d] = fsize(p, 2, 1.2, 1.6);
    k.box('clay', '#c8784a', w * 0.7, 1.5, d - 0.1, -w * 0.15, 0.75, 0.05, 'oven');
    k.box('iron', '#3a3a3a', 0.5, 0.36, 0.03, -w * 0.15, 0.85, -d / 2 + 0.08, 'oven door');
    k.blob('glass', '#ffa040', 0.08, -w * 0.15, 0.8, -d / 2 + 0.06, 'oven glow', { sc: [2, 0.6, 0.3] });
    k.beam([w * 0.25, 0.02, -d / 2 + 0.15], [w * 0.2, 1.5, -d / 2 + 0.35], 0.12, 0.03, 'timber', FW, 'peel');
    for (let i = 0; i < 2; i++) { k.box('timber', FD, 0.5, 0.03, 0.5, w / 2 - 0.3, 0.6 + i * 0.4, 0, 'rack shelf'); for (let j = 0; j < 3; j++) k.blob('paint', '#c8883a', 0.08, w / 2 - 0.45 + j * 0.15, 0.68 + i * 0.4, 0, 'loaf', { sc: [1.3, 0.7, 1] }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.04, 1.0, 0.04, w / 2 - 0.3 + sx * 0.23, 0.5, sz * 0.23, 'rack leg');
    k.solid(-w * 0.15, 0, w * 0.7, d, 1.5); k.solid(w / 2 - 0.3, 0, 0.5, 0.5, 1.0); k.solid(w * 0.23, -d / 2 + 0.25, 0.2, 0.3, 1.5);
    return k;
  },
  /** A tailor's dress form on a tripod stand, a half-made jacket pinned on it. */
  'dress-form'(r, p) {
    const k = pen();
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; k.rod([Math.sin(a) * 0.22, 0.02, Math.cos(a) * 0.22], [0, 0.5, 0], 0.015, 'timber', FD, 'stand leg'); }
    k.cyl('timber', FD, 0.02, 0.02, 0.5, 0, 0.75, 0, 'stand post', { n: 6 });
    k.blob('cloth', '#d8c8b0', 0.2, 0, 1.25, 0, 'dress form', { sc: [1, 1.6, 0.7] });
    k.box('cloth', '#3a5a8a', 0.42, 0.45, 0.3, 0, 1.2, -0.02, 'jacket');
    k.solid(0, 0, 0.5, 0.46, 1.45);
    return k;
  },
  /** A sewing table: a treadle sewing machine, a cloth bolt, scissors and a tape. Default 1.2 × 0.6 m. */
  'sewing-table'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.2, 0.6, 0.78);
    for (const sx of [-1, 1]) k.box('iron', '#3a3a3a', 0.06, 0.72, d - 0.1, sx * (w / 2 - 0.06), 0.36, 0, 'treadle frame');
    k.box('iron', '#3a3a3a', w * 0.5, 0.05, 0.3, 0, 0.12, 0, 'treadle');
    k.box('timber', FW, w, 0.04, d, 0, 0.76, 0, 'table top');
    k.box('iron', '#2a2a2a', 0.36, 0.2, 0.14, -0.1, 0.9, 0, 'sewing machine'); k.box('iron', '#2a2a2a', 0.08, 0.16, 0.12, -0.26, 0.86, 0, 'sewing machine');
    k.cyl('cloth', '#c84a5a', 0.08, 0.08, 0.5, w * 0.3, 0.86, 0, 'cloth bolt', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.solid(0, 0, w, d, 1.0);
    return k;
  },
  /** A rod rack in the tackle shop: rods standing in a slotted rail, nets hanging, a box of floats. 1.6 × 0.5 m. */
  'rod-rack'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.6, 0.5, 2.2);
    k.box('timber', FD, w, 0.3, d, 0, 0.15, 0, 'rack base');
    k.box('timber', FW, w, 0.08, 0.12, 0, 1.4, 0.1, 'rack rail');
    for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.12 + i * (w - 0.24) / 7; k.cyl('timber', i % 2 ? '#a87a4a' : '#5a7a5a', 0.012, 0.02, 2.0, x, 1.25, 0.05, 'rod', { n: 5 }); }
    k.box('cloth', '#c8c0a0', 0.4, 0.5, 0.02, w / 2 - 0.3, 1.0, d / 2 - 0.02, 'net');
    k.solid(0, 0, w, d, 2.2);
    return k;
  },
  /** A radio desk (Beacon Hill): a transmitter with dials and a lit valve window, a microphone, headphones, a chair. 1.4 × 1.2 m. */
  'radio-desk'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.4, 1.2, 0.76), dd = 0.65, z0 = d / 2 - dd / 2;
    k.box('timber', FW, w, 0.05, dd, 0, 0.74, z0, 'desk top');
    for (const sx of [-1, 1]) k.box('timber', FD, 0.06, 0.72, dd - 0.04, sx * (w / 2 - 0.05), 0.36, z0, 'desk leg');
    k.box('iron', '#5a6a5a', w * 0.7, 0.5, 0.34, 0, 1.02, z0 + 0.12, 'transmitter');
    for (let i = 0; i < 4; i++) k.cyl('iron', '#e8e0c8', 0.04, 0.04, 0.02, -w * 0.25 + i * 0.16, 0.95, z0 - 0.06, 'dial', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.box('glass', '#ffb050', 0.3, 0.08, 0.01, 0, 1.16, z0 - 0.055, 'valve window');
    k.cyl('iron', '#3a3a3a', 0.02, 0.06, 0.2, -w * 0.3, 0.87, z0 - 0.15, 'microphone', { n: 6 }); k.blob('iron', '#2a2a2a', 0.04, -w * 0.3, 0.99, z0 - 0.15, 'microphone');
    chair(k, 0, z0 - dd / 2 - 0.2);
    k.solid(0, 0, w, d, 1.27);
    return k;
  },
  /** A steel filing cabinet of four drawers. 0.5 × 0.65 m. */
  'filing-cabinet'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.5, 0.65, 1.3);
    k.box('iron', '#8a9a8a', w, h, d, 0, h / 2, 0, 'filing cabinet');
    for (let i = 0; i < 4; i++) { k.box('iron', '#9aaa9a', w - 0.06, h / 4 - 0.05, 0.02, 0, (i + 0.5) * h / 4, -d / 2 - 0.01, 'drawer'); k.box('iron', '#d0d4d8', 0.12, 0.03, 0.03, 0, (i + 0.6) * h / 4, -d / 2 - 0.03, 'drawer handle'); }
    k.solid(0, 0, w, d + 0.04, h);
    return k;
  },
  /** A row of folding chairs (council meetings, film nights) facing −z. Default 3 × 0.6 m. */
  'chair-row'(r, p) {
    const k = pen(), [w, d] = fsize(p, 3, 0.6, 0.95), n = Math.max(2, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) chair(k, -w / 2 + w * (i + 0.5) / n, 0);
    k.solid(0, 0, w, Math.max(0.5, d), 0.98);
    return k;
  },
  /** A low stage: a plank platform 0.5 m up with two steps at the −z front's right end, a curtain pole at the back. */
  stage(r, p) {
    const k = pen(), [w, d] = fsize(p, 5, 2.5, 0.5), h = 0.5;
    k.box('planks', '#c8a070', w, h, d, 0, h / 2, 0, 'stage');
    k.box('timber', FD, w + 0.04, 0.06, d + 0.04, 0, h - 0.03, 0, 'stage edge');
    k.box('cloth', '#8a2a3a', w, 2.0, 0.06, 0, h + 1.0, d / 2 - 0.05, 'curtain');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A creamery vat: a big tinned steel vat on legs with a paddle, a churn beside it. Default 1.6 × 1.0 m. */
  'cream-vat'(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.6, 1.0, 1.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('iron', '#a8acb0', 0.05, 0.4, 0.05, sx * (w / 2 - 0.4), 0.2, sz * (d / 2 - 0.1), 'vat leg');
    k.box('iron', '#c8ccd0', w - 0.5, 0.6, d - 0.1, -0.25, 0.7, 0, 'vat');
    k.box('paint', '#f4f0e4', w - 0.6, 0.02, d - 0.2, -0.25, 0.98, 0, 'cream');
    k.beam([-0.25, 0.8, 0], [-0.1, 1.5, 0.2], 0.04, 0.04, 'timber', FW, 'paddle');
    k.cyl('iron', '#c8ccd0', 0.16, 0.17, 0.5, w / 2 - 0.18, 0.25, 0, 'churn', { n: 10 });
    k.solid(0, 0, w, d, 1.0);
    return k;
  },
  /** A printing press: p.look 'old' (a hand press under a dust sheet, a stack of yellowed papers) or 'new' (a bright
   *  platen press with its flywheel, ink rollers and a stack of fresh papers). 1.6 × 1.2 m. */
  'printing-press'(r, p = {}) {
    const k = pen(), [w, d] = fsize(p, 1.6, 1.2, 1.6), fresh = p.look === 'new';
    k.box('iron', fresh ? '#3a4a5a' : '#4a4440', w * 0.7, 1.1, d * 0.7, -w * 0.1, 0.55, 0, 'press');
    k.box('iron', fresh ? '#4a5a6a' : '#5a5450', w * 0.5, 0.3, d * 0.5, -w * 0.1, 1.25, 0, 'press platen');
    k.cyl('iron', fresh ? '#c84a3a' : '#6a5a50', 0.35, 0.35, 0.06, w * 0.3, 0.75, 0, 'flywheel', { n: 14, r: [0, 0, Math.PI / 2] });
    if (fresh) for (let i = 0; i < 2; i++) k.cyl('iron', '#1a1a1a', 0.05, 0.05, d * 0.5, -w * 0.1, 1.45 + i * 0.1, 0, 'ink roller', { n: 6, r: [Math.PI / 2, 0, 0] });
    else k.box('cloth', '#d8d0c0', w * 0.78, 0.04, d * 0.78, -w * 0.1, 1.42, 0, 'dust sheet', { r: [0.06, 0, 0.04] });
    k.box('paint', fresh ? '#f8f4ec' : '#d8c898', 0.4, 0.2, 0.3, -w / 2 + 0.25, 0.1, -d / 2 + 0.2, 'papers');
    k.solid(-w * 0.1, 0, w * 0.8, d * 0.8, 1.45); k.solid(w * 0.3, 0, 0.12, 0.72, 1.1); k.solid(-w / 2 + 0.25, -d / 2 + 0.2, 0.42, 0.32, 0.2);
    return k;
  },
  /** A nursery plant bench: slatted staging with pots of seedlings and flowers. Default 2 × 0.8 m. */
  'plant-bench'(r, p) {
    const k = pen(), [w, d] = fsize(p, 2, 0.8, 0.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.06, 0.76, 0.06, sx * (w / 2 - 0.06), 0.38, sz * (d / 2 - 0.06), 'bench leg');
    for (let i = 0; i < 5; i++) k.box('planks', FW, w, 0.03, d / 5 - 0.03, 0, 0.77, -d / 2 + (i + 0.5) * d / 5, 'staging slat');
    for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.15 + (i % 4) * (w - 0.3) / 3, z = (i < 4 ? -1 : 1) * d * 0.22; k.cyl('clay', '#c8683a', 0.08, 0.06, 0.12, x, 0.84, z, 'pot', { n: 8 }); k.blob(i % 3 ? 'ivy' : 'flowers', i % 3 ? '#6aa84a' : ['#e8689a', '#f0d040', '#b878d0'][i % 3], 0.09, x, 0.96, z, 'plant'); }
    k.solid(0, 0, w, d, 1.0);
    return k;
  },
  /** A three-seat sofa with cushions and a knitted throw (homes). Default 2 × 0.9 m. */
  sofa(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2, 0.9, 0.9), C = ['#6a7a5a', '#8a5a4a', '#5a6a8a'][Math.floor(r() * 3)];
    k.box('cloth', C, w - 0.24, 0.32, d - 0.2, 0, 0.26, -0.06, 'sofa seat');
    for (let i = 0; i < 3; i++) k.box('cloth', '#e8dcc0', (w - 0.3) / 3 - 0.04, 0.1, d - 0.34, -w / 2 + 0.15 + (i + 0.5) * (w - 0.3) / 3, 0.47, -0.1, 'cushion');
    k.box('cloth', C, w, h - 0.1, 0.22, 0, (h - 0.1) / 2 + 0.1, d / 2 - 0.11, 'sofa back');
    for (const sx of [-1, 1]) k.box('cloth', C, 0.14, 0.6, d, sx * (w / 2 - 0.07), 0.4, 0, 'sofa arm');
    k.box('cloth', '#c84a3a', 0.5, 0.5, 0.03, w * 0.3, 0.6, d / 2 - 0.24, 'throw');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A waiting-room bench: slatted seat and back on iron legs (the halt, the clinic). Default 2 × 0.6 m. */
  'waiting-bench'(r, p) {
    const k = pen(), [w, d] = fsize(p, 2, 0.6, 0.85);
    for (const sx of [-1, 0, 1]) k.box('iron', '#3a4a44', 0.06, 0.45, d - 0.1, sx * (w / 2 - 0.1), 0.225, 0, 'bench leg');
    for (let i = 0; i < 3; i++) k.box('planks', FW, w, 0.03, 0.12, 0, 0.46, -d / 2 + 0.1 + i * 0.14, 'bench slat');
    for (let i = 0; i < 2; i++) k.box('planks', FW, w, 0.12, 0.03, 0, 0.62 + i * 0.16, d / 2 - 0.08, 'bench slat', { r: [-0.15, 0, 0] });
    k.solid(0, 0, w, d, 0.86);
    return k;
  },
  // ------------------------------------------------------------------ era shop fronts
  /** A hanging shop sign: a wrought-iron bracket out from the wall (+z) and a painted board with a pictogram on both
   *  faces, hanging 2.4–2.9 m up (walk under it). p.icon = SIGN_ICONS; p.colour = the board. */
  'shop-sign'(r, p = {}) {
    const k = pen(), ic = SIGN_ICONS.includes(p.icon) ? p.icon : 'basket', col = p.colour || '#2a5a4a', y = 2.65;
    k.box('iron', '#2e2a26', 0.06, 0.06, 1.1, 0, 3.2, -0.1, 'sign bracket');
    k.beam([0, 2.95, 0.4], [0, 3.2, -0.3], 0.04, 0.04, 'iron', '#2e2a26', 'sign bracket');
    for (const sz of [0.1, -0.5]) k.box('iron', '#2e2a26', 0.02, 0.25, 0.02, 0, 3.06, sz, 'sign chain');
    k.box('paint', col, 0.06, 0.62, 0.78, 0, y, -0.2, 'sign board');
    k.box('timber', GOLD, 0.07, 0.66, 0.82, 0, y, -0.2, 'sign frame');
    for (const sx of [-1, 1]) icon(k, ic, sx * 0.035, y, -0.2, 0.9, sx);
    return k;
  },
  /** A striped canvas awning over a shop window (its back on the wall, +z): a sloped canvas on iron arms 2.3–2.8 m up,
   *  a scalloped valance. p.colour = the stripe; p.w = how wide (default 3 m). */
  awning(r, p = {}) {
    const k = pen(), W = p.w || 3, col = p.colour || '#c84a3a', D = 1.2, n = Math.max(4, Math.round(W / 0.36));
    for (let i = 0; i < n; i++) k.box('cloth', i % 2 ? '#f4ecdc' : col, W / n, 0.03, D, -W / 2 + W * (i + 0.5) / n, 2.55, -D / 2, 'awning', { r: [-0.4, 0, 0] });
    for (let i = 0; i < n; i++) k.box('cloth', i % 2 ? '#f4ecdc' : col, W / n, 0.2, 0.02, -W / 2 + W * (i + 0.5) / n, 2.25, -D * 0.92, 'awning');
    for (const sx of [-1, 1]) k.beam([sx * (W / 2 - 0.05), 2.4, 0], [sx * (W / 2 - 0.05), 2.32, -D * 0.92], 0.03, 0.03, 'iron', '#2e2a26', 'awning arm');
    return k;
  },
  /** A window display in front of a shop window (against the wall, +z): a painted stand with goods laid out (p.goods =
   *  WINDOW_GOODS) under a little sill. 1.6 × 0.45 m, 0.95 m tall; stands outside, beside the door. */
  'window-display'(r, p = {}) {
    const k = pen(), W = p.w || 1.6, D = 0.45, g = WINDOW_GOODS.includes(p.goods) ? p.goods : 'produce', col = p.colour || '#5a7a5a';
    k.box('paint', col, W, 0.55, D, 0, 0.275, 0, 'display stand');
    k.box('timber', FW, W + 0.06, 0.04, D + 0.04, 0, 0.57, 0, 'display top');
    const put = (fn, n) => { for (let i = 0; i < n; i++) fn(-W / 2 + (i + 0.5) * W / n, i); };
    if (g === 'bread' || g === 'cakes') put((x, i) => k.blob('paint', g === 'bread' ? '#c8883a' : ['#f0d8e0', '#e8c890', '#8a4a2a'][i % 3], 0.09, x, 0.66, 0, g === 'bread' ? 'loaf' : 'cake', { sc: [1.4, 0.7, 1] }), 6);
    else if (g === 'flowers') put((x, i) => { k.cyl('clay', '#c8683a', 0.08, 0.06, 0.14, x, 0.66, 0, 'pot', { n: 8 }); k.blob('flowers', ['#e8689a', '#f0d040', '#b878d0', '#f4f0f0'][i % 4], 0.11, x, 0.82, 0, 'flowers'); }, 5);
    else if (g === 'cloth') put((x, i) => k.box('cloth', ['#3a5a8a', '#c84a5a', '#e8d8b8', '#5a7a4a'][i % 4], 0.28, 0.08 + (i % 2) * 0.04, 0.3, x, 0.63 + (i % 2) * 0.02, 0, 'cloth'), 5);
    else if (g === 'tackle') { put((x, i) => k.box('paint', ['#c84a3a', '#e8c850', '#4a7ab0'][i % 3], 0.1, 0.06, 0.18, x, 0.62, 0, 'float box'), 6); k.box('cloth', '#c8c0a0', W * 0.8, 0.02, 0.3, 0, 0.6, 0.02, 'net'); }
    else if (g === 'parcels') put((x, i) => k.box('paint', ['#c8a070', '#b89060', '#d8b080'][i % 3], 0.24, 0.12 + (i % 2) * 0.08, 0.2, x, 0.65 + (i % 2) * 0.04, 0, 'parcel'), 5);
    else if (g === 'books') put((x, i) => k.box('paint', ['#8a2a2a', '#2a4a7a', '#3a6a3a', '#c8a040'][i % 4], 0.2, 0.26, 0.04, x, 0.72, 0, 'book', { r: [0.2, 0, 0] }), 6);
    else if (g === 'seeds') put((x, i) => k.box('paint', ['#e8689a', '#6aa84a', '#e8883a', '#f0d040'][i % 4], 0.12, 0.18, 0.02, x, 0.7, 0, 'seed packet', { r: [0.3, 0, 0] }), 8);
    else if (g === 'bottles') put((x, i) => k.cyl('glass', ['#8ab0a0', '#c8a070', '#a0b8d0'][i % 3], 0.04, 0.05, 0.24, x, 0.71, 0, 'bottle', { n: 6 }), 7);
    else if (g === 'cheese') put((x, i) => k.cyl('paint', ['#f0d060', '#e8c050', '#f4ecd8'][i % 3], 0.12, 0.12, 0.08, x, 0.63, 0, 'cheese', { n: 10 }), 5);
    else if (g === 'tools') put((x, i) => k.box('iron', i % 2 ? '#a8aeb4' : '#8a5a3a', 0.05, 0.04, 0.36, x, 0.61, 0, 'tool', { r: [0, 0.5, 0] }), 7);
    else if (g === 'tins') put((x, i) => k.cyl('paint', ['#c84a3a', '#e8c860', '#4a7ab0', '#6a9a4a'][i % 4], 0.06, 0.06, 0.12, x, 0.65, 0, 'tin', { n: 8 }), 8);
    else put((x, i) => { k.box('planks', '#e8d0a8', 0.26, 0.12, 0.3, x, 0.65, 0, 'crate'); k.blob('paint', ['#d8383a', '#6aa84a', '#e8883a', '#f0d040'][i % 4], 0.08, x, 0.74, 0, 'produce'); }, 5);
    k.solid(0, 0, W + 0.06, D + 0.04, 0.8);
    return k;
  },
  // ------------------------------------------------------------------ town extras
  /** A glasshouse (the nursery's, or a farm's restored one): a stone sill wall, white-painted glazing bars and glass,
   *  a ridge with vents, a door in the −z end; p.bays 1 (12 × 6 m) or 2 (two bays side by side). Walk in through the door. */
  glasshouse(r, p = {}) {
    const k = pen(), bays = p.bays === 2 ? 2 : 1, W = 12, D = 6, h = 0.7, WHITE = '#f0f0ea';
    for (let b = 0; b < bays; b++) {
      const ox = (b - (bays - 1) / 2) * (W + 0.3);
      for (const sx of [-1, 1]) { k.box('stone', '#d0b8a8', W / 2 - 0.7, h, 0.3, ox + sx * (W / 4 + 0.35), h / 2, -D / 2, 'glasshouse sill'); k.solid(ox + sx * (W / 4 + 0.35), -D / 2, W / 2 - 0.7, 0.3, h); }
      k.box('stone', '#d0b8a8', W, h, 0.3, ox, h / 2, D / 2, 'glasshouse sill'); k.solid(ox, D / 2, W, 0.3, h);
      for (const sx of [-1, 1]) { k.box('stone', '#d0b8a8', 0.3, h, D, ox + sx * W / 2, h / 2, 0, 'glasshouse sill'); k.solid(ox + sx * W / 2, 0, 0.3, D, h); }
      for (let i = 0; i <= 6; i++) {
        const x = ox - W / 2 + W * i / 6;
        for (const sz of [-1, 1]) { if (sz < 0 && Math.abs(x - ox) < 0.8) continue; k.rod([x, h, sz * D / 2], [x, 2.2, sz * D / 2], 0.04, 'paint', WHITE, 'glasshouse rib'); k.solid(x, sz * D / 2, 0.3, 0.3, 2.24); }
        k.rod([x, 2.2, -D / 2], [x, 3.4, 0], 0.04, 'paint', WHITE, 'glasshouse rafter'); k.rod([x, 3.4, 0], [x, 2.2, D / 2], 0.04, 'paint', WHITE, 'glasshouse rafter');
      }
      k.rod([ox - W / 2, 3.4, 0], [ox + W / 2, 3.4, 0], 0.05, 'paint', WHITE, 'glasshouse ridge');
      for (let i = 0; i < 6; i++) for (const sz of [-1, 1]) {
        const x = ox - W / 2 + W * (i + 0.5) / 6;
        if (!(sz < 0 && Math.abs(x - ox) < 1.2)) k.box('glass', '#d8ece8', W / 6 - 0.08, 1.45, 0.03, x, h + 0.75, sz * (D / 2 - 0.02), 'glasshouse pane');
        k.box('glass', '#d8ece8', W / 6 - 0.08, 0.03, D / 2 + 0.2, x, 2.82, sz * D / 4, 'glasshouse roof pane', { r: [r3(sz * 0.79), 0, 0] });
      }
      for (const sx of [-1, 1]) k.box('glass', '#d8ece8', 0.03, 1.45, D - 0.1, ox + sx * (W / 2 - 0.02), h + 0.75, 0, 'glasshouse pane');
      k.box('door', '#e8e8e0', 1.2, 2.0, 0.05, ox + 1.4, 1.0, -D / 2 + 0.08, 'glasshouse door');
    }
    return k;
  },
  /** The dye shed beside the tailor's: a three-sided plank lean-to over two dye vats, coloured cloth drying on a rail. 4 × 2.6 m. */
  'dye-shed'(r) {
    const k = pen(), W = 4, D = 2.6, yb = 2.5, yf = 2.2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz < 0 ? yf : yb; k.box('timber', W_TINT, 0.14, h, 0.14, sx * (W / 2 - 0.07), h / 2, sz * (D / 2 - 0.07), 'shed post'); k.solid(sx * (W / 2 - 0.07), sz * (D / 2 - 0.07), 0.16, 0.16, h); }
    k.box('planks', '#c8a880', W - 0.14, yb - 0.1, 0.06, 0, (yb - 0.1) / 2, D / 2 - 0.05, 'shed back'); k.solid(0, D / 2 - 0.05, W - 0.14, 0.1, yb - 0.1);
    const a = Math.atan2(yb - yf, D);
    k.box('shingles', '#ffffff', W + 0.4, 0.08, D + 0.5, 0, (yb + yf) / 2 + 0.08, 0, 'shed roof', { r: [r3(-a), 0, 0], under: 'planks' });
    for (const [x, c] of [[-0.9, '#3a5a9a'], [0.6, '#b83a4a']]) { k.cyl('planks', '#b08a60', 0.55, 0.5, 0.75, x, 0.375, 0.2, 'dye vat', { n: 10 }); k.cyl('water', c, 0.5, 0.5, 0.03, x, 0.73, 0.2, 'dye', { n: 10 }); k.solid(x, 0.2, 1.1, 1.1, 0.75); }
    k.box('timber', W_DARK, W - 0.3, 0.05, 0.05, 0, 1.9, D / 2 - 0.4, 'drying rail'); k.solid(0, D / 2 - 0.4, W - 0.28, 0.1, 1.92);
    for (let i = 0; i < 4; i++) k.box('cloth', ['#3a5a9a', '#b83a4a', '#d8b040', '#4a7a4a'][i], 0.6, 0.8, 0.02, -1.35 + i * 0.9, 1.5, D / 2 - 0.4, 'dyed cloth');
    return k;
  },
  /** A timber pier out over the water along −z: a plank deck 2.6 m wide on pairs of piles, a rail on one side, a bench
   *  and mooring posts at the end. p.len = length (default 24 m); p.deck = the deck top above the piece's y (default 0.9;
   *  a game that walks the deck sets it level with the shore where the pier starts, e.g. 0.05). */
  pier(r, p = {}) {
    const k = pen(), L = p.len || 24, Wd = 2.6, y = p.deck ?? 0.9;
    k.box('planks', '#c8a880', Wd, 0.12, L, 0, y - 0.06, -L / 2, 'pier deck');
    for (let i = 0; i < Math.round(L / 3); i++) { const z = -1.5 - i * 3; for (const sx of [-1, 1]) k.cyl('timber', '#8a6a4a', 0.14, 0.14, y + 2.0, sx * (Wd / 2 - 0.1), y - (y + 2.0) / 2, z, 'pier pile', { n: 6 }); }
    for (let i = 0; i <= Math.round(L / 2.4); i++) k.box('timber', W_TINT, 0.08, 0.95, 0.08, Wd / 2 - 0.06, y + 0.475, -i * L / Math.round(L / 2.4), 'pier rail post');
    k.box('timber', '#e4cca8', 0.06, 0.08, L, Wd / 2 - 0.06, y + 0.92, -L / 2, 'pier rail');
    for (const sx of [-1, 1]) k.cyl('timber', '#7a5a3a', 0.12, 0.12, 0.6, sx * (Wd / 2 - 0.2), y + 0.3, -L + 0.3, 'mooring post', { n: 6 });
    k.box('planks', FW, 1.6, 0.05, 0.4, -0.2, y + 0.45, -L + 1.4, 'pier bench'); for (const sx of [-1, 1]) k.box('timber', FD, 0.06, 0.45, 0.36, -0.2 + sx * 0.7, y + 0.225, -L + 1.4, 'bench leg');
    k.solid(Wd / 2 - 0.06, -L / 2, 0.12, L, y + 0.95);
    k.solid(-0.2, -L + 1.4, 1.6, 0.4, y + 0.48);
    for (const sx of [-1, 1]) k.solid(sx * (Wd / 2 - 0.2), -L + 0.3, 0.26, 0.26, y + 0.6);
    return k;
  },
  /** The fire lookout on the ridge: a timber tower 9 m up on four splayed legs with cross braces, a ladder, a glazed cab
   *  with a hipped roof and a walk-round rail. 4 × 4 m at its feet. */
  'lookout-tower'(r) {
    const k = pen(), H = 9, B = 2, T = 1.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.beam([sx * B, 0, sz * B], [sx * T, H, sz * T], 0.22, 0.22, 'timber', W_DARK, 'tower leg'); k.solid(sx * B * 0.97, sz * B * 0.97, 0.4, 0.4, 2.2); }
    for (let lv = 1; lv <= 3; lv++) { const y = lv * H / 4, s = B - (B - T) * y / H; for (const [a, b] of [[[-s, y, -s], [s, y, -s]], [[s, y, -s], [s, y, s]], [[s, y, s], [-s, y, s]], [[-s, y, s], [-s, y, -s]]]) k.beam(a, b, 0.12, 0.12, 'timber', W_TINT, 'tower brace'); }
    for (const sx of [-1, 1]) k.beam([sx * 0.25, 0, -B - 0.4], [sx * 0.25, H, -T - 0.05], 0.06, 0.06, 'timber', W_TINT, 'tower ladder');
    for (let i = 1; i < 22; i++) { const t = i / 22; k.box('timber', W_TINT, 0.5, 0.04, 0.05, 0, H * t, -B - 0.4 + (B + 0.4 - T - 0.05) * t, 'ladder rung'); }
    k.box('planks', '#c8a880', 3.4, 0.15, 3.4, 0, H, 0, 'tower floor');
    k.box('planks', '#d8bc98', 2.4, 1.0, 2.4, 0, H + 0.6, 0, 'tower cab');
    for (const [x, z, ry] of [[0, -1.21, 0], [0, 1.21, 0], [-1.21, 0, Math.PI / 2], [1.21, 0, Math.PI / 2]]) k.box('glass', '#d8e8f0', 2.0, 0.9, 0.03, x, H + 1.55, z, 'tower window', { r: [0, ry, 0] });
    k.cone('shingles', '#ffffff', 2.2, 1.0, 0, H + 2.5, 0, 'tower roof', { n: 4, r: [0, Math.PI / 4, 0], under: 'planks' });
    for (const [x, z, ry] of [[0, -1.65, 0], [0, 1.65, 0], [-1.65, 0, Math.PI / 2], [1.65, 0, Math.PI / 2]]) k.box('timber', W_TINT, 3.3, 0.06, 0.06, x, H + 0.95, z, 'tower rail', { r: [0, ry, 0] });
    for (let i = 0; i < 5; i++) k.box('timber', W_DARK, 0.6, 0.15, 0.15, -0.2 + i * 0.1, 0.08 + (i % 2) * 0.15, -B - 1.2, 'timber offcut', { r: [0, i * 0.4, 0] });
    k.solid(0, -B - 1.15, 1.3, 0.9, 0.3); k.solid(0, -B - 0.2, 0.62, 0.5, 2.0);
    return k;
  },
  /** A cellar's way down (2026-12-06, for Deepmark's town): a fieldstone kerb round a sloping pair of iron-banded plank
   *  doors that rise toward a stone hump at the back (+z), ring handles, a lantern on a post beside it. −z = the side
   *  you walk up to. p.look 'open': the right leaf lies flung back on the ground and the dark stair shows. 2.8 × 3 m. */
  'cellar-door'(r, p = {}) {
    const k = pen(), W = 2.8, D = 3.0, kh = 0.45, bh = 1.1, open = p.look === 'open';
    for (const sx of [-1, 1]) k.box('fieldstone', STONE, 0.4, kh, D - 0.6, sx * (W / 2 - 0.2), kh / 2, -0.3, 'cellar kerb');
    k.box('fieldstone', STONE, W, kh, 0.4, 0, kh / 2, -D / 2 + 0.2, 'cellar kerb');
    k.box('fieldstone', '#c4baa8', W, bh, 0.6, 0, bh / 2, D / 2 - 0.3, 'cellar hump');
    k.box('stone', '#bdb3a2', W, 0.12, 0.6, 0, bh + 0.06, D / 2 - 0.3, 'cellar hump cap');
    // the leaves: from the front kerb (kh, z = −D/2 + 0.4) up to the hump (bh − 0.05, z = D/2 − 0.6)
    const z0 = -D / 2 + 0.4, z1 = D / 2 - 0.6, y0 = kh, y1 = bh - 0.05, L = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z1 - z0), lw = (W - 0.8) / 2 - 0.02;
    k.box('charcoal', '#1a1612', W - 0.8, 0.05, z1 - z0, 0, 0.08, (z0 + z1) / 2, 'cellar dark');
    for (let i = 0; i < 4; i++) k.box('stone', '#a89e8e', W - 0.9, 0.18, 0.4, 0, 0.12 + i * 0.12, z0 + 0.25 + i * 0.42, 'cellar step');
    for (const sx of [-1, 1]) {
      const cx = sx * (lw / 2 + 0.01);
      if (open && sx > 0) {
        // flung back over the right kerb onto the ground: lying flat, outside the opening
        k.box('planks', '#9a7a5a', lw, 0.07, L, W / 2 + lw / 2 + 0.05, 0.04, (z0 + z1) / 2, 'cellar leaf');
        for (const t of [0.2, 0.8]) k.box('iron', '#4a4a4e', lw + 0.02, 0.03, 0.08, W / 2 + lw / 2 + 0.05, 0.09, z0 + (z1 - z0) * t, 'cellar band');
        continue;
      }
      k.box('planks', '#a8845e', lw, 0.07, L, cx, (y0 + y1) / 2, (z0 + z1) / 2, 'cellar leaf', { r: [r3(-a), 0, 0] });
      for (const t of [0.18, 0.82]) k.box('iron', '#4a4a4e', lw + 0.02, 0.03, 0.08, cx, y0 + (y1 - y0) * t + 0.05, z0 + (z1 - z0) * t, 'cellar band', { r: [r3(-a), 0, 0] });
      k.cyl('iron', '#3a3a3e', 0.07, 0.07, 0.02, cx - sx * lw * 0.3, y0 + (y1 - y0) * 0.5 + 0.06, (z0 + z1) / 2, 'cellar ring', { n: 8, r: [r3(-a), 0, 0] });
    }
    // the lantern post at the front left corner
    const lx = -W / 2 - 0.35, lz = -D / 2 + 0.3;
    k.box('timber', W_DARK, 0.14, 1.9, 0.14, lx, 0.95, lz, 'lantern post');
    k.box('timber', W_DARK, 0.4, 0.08, 0.08, lx + 0.17, 1.85, lz, 'lantern arm');
    k.box('glass', '#ffd890', 0.2, 0.26, 0.2, lx + 0.32, 1.66, lz, 'cellar lantern');
    k.box('iron', '#3a3a3e', 0.24, 0.05, 0.24, lx + 0.32, 1.82, lz, 'cellar lantern');
    k.solid(0, 0, W, D, bh + 0.12);
    k.solid(lx + 0.18, lz, 0.6, 0.3, 1.9);
    if (open) k.solid(W / 2 + lw / 2 + 0.05, (z0 + z1) / 2, lw, L, 0.11);
    return k;
  },
  /** A waystone (2026-12-06, for Deepmark's town): a tall dressed standing stone on a round stone step, rune grooves
   *  painted pale blue down both faces, a ring of small stones. Travellers come back to it. 2.4 m across, 2.6 m tall. */
  waystone(r) {
    const k = pen(), R = 1.2, H = 2.35;
    k.cyl('stone', '#b8b0a2', R, R + 0.05, 0.25, 0, 0.125, 0, 'waystone step', { n: 14 });
    k.box('stone', '#a49c90', 0.72, H, 0.5, 0, 0.25 + H / 2, 0, 'waystone', { r: [0, 0.12, 0.03] });
    k.box('stone', '#9a9286', 0.6, 0.18, 0.42, 0, 0.25 + H + 0.06, 0, 'waystone cap', { r: [0, 0.12, 0.08] });
    for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) k.box('paint', '#9fd8ff', i % 2 ? 0.34 : 0.06, i % 2 ? 0.05 : 0.38, 0.02, (i % 2 ? 0 : (i === 0 ? -0.12 : 0.12)), 0.7 + i * 0.42, sz * 0.26, 'waystone rune', { r: [0, 0.12, 0] });
    for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2 + 0.3; k.blob('stone', '#b0a898', 0.14 + (i % 3) * 0.03, Math.sin(t) * (R - 0.2), 0.3, Math.cos(t) * (R - 0.2), 'waystone pebble'); }
    k.solid(0, 0, R * 2 + 0.1, R * 2 + 0.1, 0.25 + H + 0.15);
    return k;
  },
  /** A crossroads gibbet (2026-12-17, for Wyrmroad's Gallows Moor; any moor or march road): a tall tarred post on a
   *  stone footing, an arm braced out over the road (+x) and an EMPTY iron cage hanging from it on a short chain — a
   *  warning, never a body. 1.4 m footing, 4.2 m tall; the cage swings clear at 2.4–3.3 m (walk under the arm). */
  gibbet(r) {
    const k = pen(), H = 4.2, arm = 1.7, tar = '#3a3028';
    k.cyl('stone', STONE, 0.7, 0.75, 0.35, 0, 0.175, 0, 'gibbet footing', { n: 10 });
    k.box('timber', tar, 0.26, H, 0.26, 0, 0.35 + H / 2, 0, 'gibbet post');
    k.box('timber', tar, arm + 0.2, 0.2, 0.2, arm / 2, 0.35 + H - 0.2, 0, 'gibbet arm');
    k.box('timber', tar, 0.14, 1.1, 0.14, 0.42, 0.35 + H - 0.62, 0, 'gibbet brace', { r: [0, 0, r3(-Math.PI / 4)] });
    const cx = arm - 0.1, top = 0.35 + H - 0.3;
    k.box('iron', '#2e2e32', 0.04, 0.42, 0.04, cx, top - 0.21, 0, 'gibbet chain');
    const c0 = top - 0.42, ch = 0.95, cr = 0.34;                     // the cage: hoops + bars, open between them
    for (const y of [c0, c0 - ch / 2, c0 - ch]) k.cyl('iron', '#3a3a3e', cr, cr, 0.04, cx, y, 0, 'gibbet cage hoop', { n: 12 });
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; k.box('iron', '#3a3a3e', 0.035, ch, 0.035, cx + Math.cos(t) * cr, c0 - ch / 2, Math.sin(t) * cr, 'gibbet cage bar'); }
    k.cone('iron', '#3a3a3e', cr + 0.02, 0.18, cx, c0 + 0.02, 0, 'gibbet cage cap', { n: 12 });
    k.solid(0, 0, 1.5, 1.5, 0.35 + H);
    void r;
    return k;
  },
  /** A moor beacon (2026-12-17, for Wyrmroad's Gallows Moor; hilltops, borders, watch roads): three tarred poles leaning
   *  together over a round stone step, an iron fire basket where they meet, its coals glowing. 1.8 m across, 3.4 m tall. */
  beacon(r) {
    const k = pen(), H = 3.1, R = 0.75, tar = '#3e3228';
    k.cyl('stone', STONE, 0.9, 0.95, 0.22, 0, 0.11, 0, 'beacon step', { n: 12 });
    for (let i = 0; i < 3; i++) {
      const t = i / 3 * Math.PI * 2 + 0.4, lean = Math.atan2(R, H);
      k.box('timber', tar, 0.14, H + 0.2, 0.14, Math.cos(t) * R / 2, 0.22 + H / 2, Math.sin(t) * R / 2, 'beacon pole', { r: [r3(Math.sin(t) * lean), 0, r3(-Math.cos(t) * lean)] });
    }
    k.cyl('iron', '#2e2e32', 0.36, 0.22, 0.4, 0, 0.22 + H + 0.05, 0, 'beacon basket', { n: 10 });
    k.cyl('charcoal', '#ffffff', 0.32, 0.32, 0.06, 0, 0.22 + H + 0.24, 0, 'beacon coals', { n: 10 });
    k.blob('glass', '#ffb050', 0.24, 0, 0.22 + H + 0.3, 0, 'beacon glow', { sc: [1.2, 0.5, 1.2] });
    k.solid(0, 0, 1.9, 1.9, 0.22 + H + 0.4);
    void r;
    return k;
  },
  /** A strongbox (2026-12-06, for Deepmark's inn: the hero's stash): a heavy plank chest with a rounded lid, iron bands
   *  and corner caps, a big hasp and padlock on the front (−z), standing on two low skids. 1.2 × 0.75 m, 0.9 m tall. */
  strongbox(r) {
    const k = pen(), W = 1.2, D = 0.75, H = 0.58;
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.12, 0.08, D, sx * (W / 2 - 0.15), 0.04, 0, 'strongbox skid');
    k.box('planks', '#8a6040', W, H, D, 0, 0.08 + H / 2, 0, 'strongbox');
    k.cyl('planks', '#94683f', D / 2, D / 2, W, 0, 0.08 + H, 0, 'strongbox lid', { n: 12, r: [0, 0, Math.PI / 2], sc: [0.55, 1, 1] });
    for (const t of [-0.38, 0, 0.38]) {
      k.box('iron', '#3e3e44', 0.06, H + 0.02, D + 0.03, t * W, 0.08 + H / 2, 0, 'strongbox band');
      k.cyl('iron', '#3e3e44', D / 2 + 0.015, D / 2 + 0.015, 0.06, t * W, 0.08 + H, 0, 'strongbox band', { n: 12, r: [0, 0, Math.PI / 2], sc: [0.55, 1, 1] });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('iron', '#4a4a50', 0.1, 0.1, 0.1, sx * (W / 2 - 0.03), 0.13, sz * (D / 2 - 0.03), 'strongbox cap');
    k.box('iron', '#2e2e32', 0.16, 0.24, 0.04, 0, 0.08 + H - 0.1, -D / 2 - 0.02, 'strongbox hasp');
    k.box('paint', '#c8a048', 0.14, 0.14, 0.06, 0, 0.08 + H - 0.28, -D / 2 - 0.05, 'strongbox padlock');
    k.solid(0, 0, W + 0.04, D + 0.06, 0.08 + H + 0.22);
    return k;
  },
  /** An enchanter's table (2026-12-06, for Deepmark's enchanter): a dark cloth-draped table, a stone bowl with a pale
   *  glowing core, an open book, three candles and a stand of small jars at the back (+z). The one who works it stands
   *  behind (+z); you come up to the front (−z). 1.6 × 0.9 m. */
  'enchanting-table'(r) {
    const k = pen(), W = 1.6, D = 0.9, T = 0.82;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.08, T, 0.08, sx * (W / 2 - 0.08), T / 2, sz * (D / 2 - 0.08), 'table leg');
    k.box('planks', '#6a4a36', W, 0.06, D, 0, T, 0, 'table top');
    k.box('cloth', '#3a2a5a', W + 0.04, 0.02, D * 0.6, 0, T + 0.04, 0, 'table cloth');
    k.box('cloth', '#3a2a5a', W * 0.7, 0.5, 0.02, 0, T - 0.24, -D / 2 - 0.01, 'table cloth');
    k.cyl('stone', '#8a8478', 0.2, 0.14, 0.14, -0.1, T + 0.12, -0.05, 'enchant bowl', { n: 12 });
    k.blob('glass', '#bfe4ff', 0.12, -0.1, T + 0.2, -0.05, 'enchant glow');
    k.box('paint', '#efe4c8', 0.42, 0.03, 0.3, 0.45, T + 0.06, 0.02, 'open book', { r: [0, -0.2, 0] });
    k.box('paint', '#5a2a2a', 0.44, 0.02, 0.32, 0.45, T + 0.045, 0.02, 'book cover', { r: [0, -0.2, 0] });
    for (const [x, z, h] of [[-0.6, 0.25, 0.22], [-0.5, 0.3, 0.16], [0.68, 0.28, 0.19]]) { k.cyl('paint', '#efe8d6', 0.03, 0.03, h, x, T + 0.05 + h / 2, z, 'candle', { n: 6 }); k.blob('glass', '#ffd27a', 0.035, x, T + 0.08 + h, z, 'candle flame'); }
    for (let i = 0; i < 4; i++) k.cyl('glass', ['#9ad87a', '#d88ab8', '#8ab8e8', '#e8c86a'][i], 0.045, 0.05, 0.14, -0.15 + i * 0.12, T + 0.12, 0.33, 'jar', { n: 8 });
    k.solid(0, 0, W + 0.04, D + 0.04, T + 0.3);
    return k;
  },
  /** A stacked pile of sawn timber under a tarpaulin (a project's "before": the materials waiting). 4 × 1.6 m. */
  'timber-pile'(r) {
    const k = pen(), W = 4, D = 1.6;
    for (const sz of [-1, 1]) k.box('timber', W_DARK, W, 0.12, 0.14, 0, 0.06, sz * 0.6, 'pile bearer');
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) k.box('timber', ['#e0c8a0', '#d8bc90', '#e8d0a8'][(i + row) % 3], W - 0.1, 0.12, 0.22, 0, 0.18 + row * 0.13, -D / 2 + 0.15 + i * 0.26, 'plank');
    k.box('cloth', '#4a6a5a', W + 0.2, 0.04, D + 0.2, 0, 0.74, 0, 'tarpaulin', { r: [0.03, 0, 0.02] });
    k.solid(0, 0, W + 0.26, D + 0.26, 0.62);
    return k;
  },
};

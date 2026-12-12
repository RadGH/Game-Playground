// House Kit — town-project looks (2026-12-02, for Larkfield round 3, PLAN §2.16 / §4.8 A10; reusable by any game that
// mends a town over time): the scaffolding raised for a project's build days and the "after" pieces a project leaves
// (the "before" barriers and ruins are in js/trades.js). Pure (no three.js); colliders from the same numbers as the parts
// (tests/trades.test.mjs: colliders = drawn). Merged into TRADE_PROPS by js/trades.js.
//
//   scaffold        p.w × p.d (the footprint it wraps), p.h (how high): poles, ledger boards, a ladder, a tarpaulin, a
//                   materials pile at its foot — walk round it (its footprint is solid while it stands)
//   log-pile        the Mill Road's cleared trees, sawn and stacked tidy on the verge (after the fallen trees)
//   road-mended     the upper road mended: a new culvert's two stone headwalls and white marker posts at the verges,
//                   the road between them clear (p.w = the road's width, default 3.5 m)
//   ferry-moored    the mended ferry tied up at its new jetty (after the beached ferry): a jetty along −z with the boat beside it
//   halt-platform   the reopened halt: a raised stone platform 18 m, a lamp, a bench, a run of rails beyond it, a water tower
//   square-lamps    the street lamps round a square (p.w × p.d, default 30 × 22 m), p.look 'bare' (posts without lanterns)
//                   or 'lit' (the street_lamps project)
//   market-tables   the Saturday market: p.look 'stacked' (folded trestles under a tarp) or 'set' (six trestle stalls set out)
//   kitchen-annex   the Kettle's new kitchen: a lean-to on the back with a tall chimney and an extractor hood
//   animal-annex    Ruben's animal clinic: a small pen yard with a shelter, a gate and a pictogram sign (paw)
//   valley-sign     the Valley Fair's sign at the road into the valley: two posts, a painted board with a valley picture
//   bunting         strings of pennants between two poles (a reopened hall's front, festival days) — only the poles block
import { r3, W_TINT, W_DARK, STONE, pen, log } from './pen.js';

/** overhead pieces (no collider) */
export const PROJECT_OVERHEAD = Object.freeze([]);
const IRON = '#2e3a36', PENNANTS = ['#c84a3a', '#e8c850', '#3f6f9a', '#f4ecdc', '#4f8a5a'];

/** a lamp post (as trades.js lamp-post) at x, z — lit or bare */
function lampPost(k, x, z, lit) {
  const H = 3.8;
  k.cyl('iron', IRON, 0.16, 0.2, 0.5, x, 0.25, z, 'lamp base', { n: 8 });
  k.cyl('iron', IRON, 0.07, 0.09, H, x, 0.5 + H / 2, z, 'lamp post', { n: 8 });
  if (lit) { k.cyl('glass', '#ffe6b0', 0.16, 0.12, 0.42, x, 0.5 + H + 0.18, z, 'lamp glass', { n: 6 }); k.cone('iron', IRON, 0.24, 0.22, x, 0.5 + H + 0.5, z, 'lamp cap', { n: 6 }); }
  else k.cone('iron', IRON, 0.1, 0.12, x, 0.5 + H + 0.06, z, 'lamp cap', { n: 6 });
  k.solid(x, z, 0.42, 0.42, 0.5 + H);
}

export const PROJECT_PIECES = {
  /** Scaffolding round a footprint (the 3 build days): poles at the corners and every ~2.4 m, ledger boards at each lift,
   *  a ladder, a green tarpaulin on the front lift, planks and a cement mixer-less pile of materials at its foot. */
  scaffold(r, p = {}) {
    const k = pen(), W = p.w || 9, D = p.d || 6, H = p.h || 6, lifts = Math.max(1, Math.round(H / 2)), g = 0.9;   // g: out from the wall
    const X = W / 2 + g, Z = D / 2 + g, nx = Math.max(2, Math.round(2 * X / 2.4)), nz = Math.max(2, Math.round(2 * Z / 2.4));
    const poles = [];
    for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) poles.push([-X + 2 * X * i / nx, sz * Z]);
    for (let i = 1; i < nz; i++) for (const sx of [-1, 1]) poles.push([sx * X, -Z + 2 * Z * i / nz]);
    for (const [x, z] of poles) { k.cyl('iron', '#9aa0a8', 0.035, 0.035, H + 0.8, x, (H + 0.8) / 2, z, 'scaffold pole', { n: 5 }); k.box('timber', W_DARK, 0.22, 0.04, 0.22, x, 0.02, z, 'scaffold foot'); }
    for (let l = 1; l <= lifts; l++) {
      const y = l * H / lifts;
      for (const sz of [-1, 1]) { k.box('iron', '#9aa0a8', 2 * X, 0.05, 0.05, 0, y, sz * Z, 'scaffold ledger'); k.box('planks', '#d8bc94', 2 * X, 0.05, 0.6, 0, y + 0.04, sz * (Z - 0.35), 'scaffold boards'); }
      for (const sx of [-1, 1]) { k.box('iron', '#9aa0a8', 0.05, 0.05, 2 * Z, sx * X, y, 0, 'scaffold ledger'); k.box('planks', '#d8bc94', 0.6, 0.05, 2 * Z, sx * (X - 0.35), y + 0.04, 0, 'scaffold boards'); }
    }
    for (const sx of [-1, 1]) k.beam([-X + 0.6 + (sx + 1) * 0.2, 0, -Z - 0.5], [-X + 0.6 + (sx + 1) * 0.2, H / lifts + 0.9, -Z], 0.05, 0.05, 'timber', W_TINT, 'scaffold ladder');
    for (let i = 1; i < 8; i++) k.box('timber', W_TINT, 0.42, 0.03, 0.04, -X + 0.8, i * (H / lifts + 0.9) / 8, -Z - 0.5 + 0.5 * i / 8, 'ladder rung');
    k.box('cloth', p.tarp || '#4a7a5a', 2 * X * 0.6, Math.min(2, H / lifts), 0.03, X * 0.3, H / lifts + 0.9, -Z - 0.04, 'scaffold tarpaulin');
    // materials at its foot
    for (let i = 0; i < 4; i++) k.box('timber', ['#e0c8a0', '#d8bc90'][i % 2], 3, 0.1, 0.22, -X + 2.2, 0.06 + Math.floor(i / 2) * 0.11, -Z - 1.6 + (i % 2) * 0.24, 'planks');
    for (let i = 0; i < 3; i++) k.blob('cloth', '#d8d0c0', 0.25, X - 1.4 + i * 0.5, 0.2, -Z - 1.5, 'sacks', { sc: [1, 0.7, 0.8] });
    k.solid(0, 0, 2 * X + 0.3, 2 * Z + 0.3, H + 0.1);
    k.solid(-X + 0.8, -Z - 0.27, 0.62, 0.52, H / lifts + 0.8);
    k.solid(-X + 2.2, -Z - 1.48, 3.02, 0.5, 0.22); k.solid(X - 0.9, -Z - 1.5, 1.6, 0.42, 0.32);
    return k;
  },
  /** The Mill Road cleared: the fallen trunks sawn into lengths and stacked on the verge, a few rounds and sawdust. 7 × 2.4 m. */
  'log-pile'(r) {
    const k = pen(), BARK = '#b89a78';
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) log(k, -2.2 + i * 1.3 + row * 0.65, 0.32 + row * 0.55, 0, 2.2, 0.32, 0, BARK);
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.16, 1.5, 0.16, sx * 3.2, 0.75, 0.6, 'pile stake');
    for (let i = 0; i < 3; i++) k.cyl('timber', '#c8a880', 0.36, 0.36, 0.35, 3.0 - i * 0.2, 0.175, -1.0 - i * 0.05, 'log round', { n: 9 });
    k.solid(-0.25, 0, 5.6, 2.3, 1.6); k.solid(2.8, -1.05, 1.3, 0.85, 0.36);
    for (const sx of [-1, 1]) k.solid(sx * 3.2, 0.6, 0.2, 0.2, 1.5);
    return k;
  },
  /** The upper road mended: a culvert under it (two stone headwalls at the verges, a pipe mouth in each), fresh gravel
   *  edges and white marker posts; the road between them is clear. p.w = the road's width (default 3.5 m). */
  'road-mended'(r, p = {}) {
    const k = pen(), w = p.w || 3.5, x = w / 2 + 0.9;
    for (const sx of [-1, 1]) {
      k.box('stone', STONE, 0.6, 0.9, 2.4, sx * x, 0.45, 0, 'culvert headwall');
      k.cyl('iron', '#5a5a58', 0.35, 0.35, 0.62, sx * x, 0.4, 0, 'culvert pipe', { n: 10, r: [0, 0, Math.PI / 2] });
      for (const sz of [-1, 1]) { k.box('paint', '#f4f2ec', 0.12, 1.0, 0.12, sx * (x + 0.5), 0.5, sz * 1.6, 'marker post'); k.box('paint', '#c84a3a', 0.13, 0.12, 0.13, sx * (x + 0.5), 0.92, sz * 1.6, 'marker band'); k.solid(sx * (x + 0.5), sz * 1.6, 0.16, 0.16, 1.0); }
      k.solid(sx * x, 0, 0.66, 2.4, 0.9);
    }
    k.box('cobbles', '#d8d0c0', w, 0.03, 2.6, 0, 0.015, 0, 'road patch');
    return k;
  },
  /** The mended ferry at its new jetty: a timber jetty 14 m along −z on piles, the ferry (a flat-decked launch with a
   *  wheelhouse) moored along its east side, a bell post at the jetty's end. */
  'ferry-moored'(r) {
    const k = pen(), L = 14, Wd = 2.4, y = 0.6;
    k.box('planks', '#c8a880', Wd, 0.12, L, 0, y - 0.06, -L / 2, 'jetty deck');
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) k.cyl('timber', '#8a6a4a', 0.13, 0.13, 2.2, sx * (Wd / 2 - 0.1), y - 1.1, -1.4 - i * 3, 'jetty pile', { n: 6 });
    k.cyl('timber', '#7a5a3a', 0.1, 0.1, 2.0, -Wd / 2 + 0.2, y + 1.0, -L + 0.4, 'bell post', { n: 6 }); k.cone('iron', '#d8b050', 0.14, 0.2, -Wd / 2 + 0.2, y + 1.85, -L + 0.4, 'ferry bell', { n: 8 });
    // the ferry beside it (+x side)
    const fx = Wd / 2 + 1.9, fz = -L / 2 - 1;
    k.box('paint', '#e8e4d8', 3.2, 0.9, 9, fx, 0.05, fz, 'ferry hull');
    k.box('paint', '#3a5a7a', 3.3, 0.18, 9.1, fx, 0.4, fz, 'ferry band');
    k.box('planks', '#c8a880', 3.0, 0.06, 8.6, fx, 0.52, fz, 'ferry deck');
    k.box('paint', '#f0ece0', 2.0, 1.7, 2.2, fx, 1.4, fz - 2.4, 'wheelhouse');
    k.box('glass', '#d8e8f0', 1.8, 0.6, 0.03, fx, 1.7, fz - 3.52, 'wheelhouse window');
    k.box('paint', '#3a5a7a', 2.3, 0.1, 2.5, fx, 2.3, fz - 2.4, 'wheelhouse roof');
    for (let i = 0; i < 3; i++) k.box('cloth', '#c8a070', 0.06, 0.06, 0.6, Wd / 2 + 0.3, y + 0.05, -4 - i * 3, 'mooring rope', { r: [0, 0, 0.4] });
    k.solid(fx, fz, 3.3, 9.1, 0.52); k.solid(fx, fz - 2.4, 2.0, 2.2, 2.25);
    k.solid(-Wd / 2 + 0.2, -L + 0.4, 0.3, 0.3, y + 1.9);
    return k;
  },
  /** The reopened halt: a stone-faced platform 18 × 3 m, 0.9 m high, ramped at its −x end, a lamp, a bench and a
   *  pictogram sign on it; a run of rails on sleepers along its +z side and a water tower at its +x end. */
  'halt-platform'(r) {
    const k = pen(), L = 18, D = 3, H = 0.9;
    k.box('stone', STONE, L, H, D, 0, H / 2, 0, 'platform');
    k.box('flagstones', '#e0d8cc', L + 0.1, 0.06, D + 0.1, 0, H + 0.03, 0, 'platform top');
    k.box('paint', '#f4f0e4', L, 0.04, 0.12, 0, H + 0.07, D / 2 - 0.1, 'platform edge');
    k.beam([-L / 2 - 4, 0, 0], [-L / 2, H, 0], 2.4, 0.12, 'stone', '#d8d0c4', 'platform ramp');
    lampPost(k, -4, -0.6, true);
    k.box('planks', '#d8bc98', 2, 0.05, 0.4, 3, H + 0.46, -0.9, 'platform bench'); for (const sx of [-1, 1]) k.box('iron', IRON, 0.06, 0.45, 0.36, 3 + sx * 0.85, H + 0.225, -0.9, 'bench leg');
    k.box('timber', W_TINT, 0.12, 2.4, 0.12, -7, H + 1.2, -1.1, 'sign post'); k.box('paint', '#2a4a3a', 1.2, 0.5, 0.06, -7, H + 2.2, -1.1, 'halt sign');
    for (let i = 0; i < 2; i++) for (const sx of [-1, 1]) k.box('paint', '#f4f0e4', 0.3, 0.12, 0.02, -7 + sx * 0.25 + (i - 0.5) * 0.1, H + 2.2, -1.14, 'halt sign train');
    // the rails
    const rz = D / 2 + 1.6;
    for (let i = 0; i < 16; i++) k.box('timber', '#8a7a64', 0.25, 0.12, 2.4, -L / 2 - 2 + i * 1.6, 0.06, rz, 'sleeper');
    for (const sz of [-0.72, 0.72]) k.box('iron', '#6a6460', 25, 0.12, 0.08, 1, 0.18, rz + sz, 'rail');
    // the water tower
    const tx = L / 2 + 3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.22, 4.2, 0.22, tx + sx * 1.1, 2.1, sz * 1.1, 'tower leg');
    k.cyl('planks', '#b88a5a', 1.6, 1.6, 2.2, tx, 5.3, 0, 'water tank', { n: 12 }); k.cone('shingles', '#ffffff', 1.8, 0.8, tx, 6.8, 0, 'tank roof', { n: 12, under: 'planks' });
    k.beam([tx - 1.4, 4.8, 0], [tx - 2.4, 3.2, 0.4], 0.16, 0.16, 'iron', '#5a5e62', 'water spout');
    k.solid(0, 0, L, D, H); k.solid(-L / 2 - 2, 0, 4, 2.4, H * 0.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.solid(tx + sx * 1.1, sz * 1.1, 0.26, 0.26, 4.2);
    return k;
  },
  /** Street lamps round a square: one lamp at each corner and along the long sides (p.w × p.d, default 30 × 22 m);
   *  p.look 'bare' (posts with caps, no lanterns: before the project) or 'lit'. */
  'square-lamps'(r, p = {}) {   // 6 lamps: the corners and the middles of the short sides
    const k = pen(), W = p.w || 30, D = p.d || 22, lit = p.look === 'lit';
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [-W / 2, 0], [W / 2, 0]]) lampPost(k, x, z, lit);   // corners + the short sides' middles (streets come in at the long sides' middles)
    return k;
  },
  /** The Saturday market's trestle stalls: p.look 'stacked' (folded trestles and boards under a tarp by the hall) or
   *  'set' (six trestle tables in two rows with striped cloths and produce crates). 14 × 7 m set out. */
  'market-tables'(r, p = {}) {
    const k = pen();
    if (p.look !== 'set') {
      for (let i = 0; i < 6; i++) k.box('planks', ['#d8bc94', '#c8a880'][i % 2], 2.4, 0.08, 0.8, 0, 0.06 + i * 0.09, 0, 'trestle board');
      k.box('cloth', '#4a6a5a', 2.6, 0.04, 1.0, 0, 0.6, 0, 'tarpaulin', { r: [0.04, 0, 0] });
      for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.1, 0.9, 0.7, sx * 1.6, 0.45, 0.2, 'folded trestle', { r: [0, 0, sx * 0.1] });
      k.solid(0, 0, 2.62, 1.02, 0.62); for (const sx of [-1, 1]) k.solid(sx * 1.6, 0.2, 0.26, 0.74, 0.9);
      return k;
    }
    for (let i = 0; i < 6; i++) {
      const x = -5 + (i % 3) * 5, z = i < 3 ? -2.2 : 2.2, cloth = ['#c84a3a', '#3f6f9a', '#4f8a5a'][i % 3];
      for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.08, 0.76, 0.7, x + sx * 1.0, 0.38, z, 'trestle leg');
      k.box('planks', '#d8bc94', 2.4, 0.05, 0.8, x, 0.78, z, 'trestle board');
      k.box('cloth', cloth, 2.44, 0.3, 0.02, x, 0.66, z - 0.41, 'stall cloth');
      for (let j = 0; j < 2; j++) { k.box('planks', '#e8d0a8', 0.55, 0.22, 0.38, x - 0.5 + j, 0.92, z, 'crate'); k.blob('paint', ['#d8383a', '#6aa84a', '#e8883a', '#f0d040'][(i + j) % 4], 0.12, x - 0.5 + j, 1.06, z, 'produce', { sc: [1.6, 0.6, 1.1] }); }
      k.solid(x, z, 2.42, 0.82, 1.12);
    }
    return k;
  },
  /** The Kettle's new kitchen: a plastered lean-to 6 × 3 m on its back wall (+z is the building), a tall chimney, an
   *  extractor hood with a vent, a back door and two bins. */
  'kitchen-annex'(r) {
    const k = pen(), W = 6, D = 3, H = 2.8;
    k.box('plaster', '#ece4d4', W, H, D, 0, H / 2, -D / 2, 'annex');
    k.box('shingles', '#ffffff', W + 0.3, 0.1, D + 0.4, 0, H + 0.25, -D / 2 - 0.1, 'annex roof', { r: [0.18, 0, 0], under: 'planks' });
    k.box('stone', '#c8b8a8', 0.8, 4.4, 0.8, W / 2 - 0.6, 2.2 + 1.0, -D + 0.6, 'annex chimney');
    k.box('iron', '#a8aeb4', 0.6, 0.4, 0.6, -W / 4, H + 0.55, -D / 2, 'extractor vent');
    k.box('door', '#6a4a30', 0.9, 2.0, 0.05, -W / 4, 1.0, -D - 0.03, 'annex door');
    k.box('glass', '#d8e8f0', 1.2, 0.8, 0.03, W / 6, 1.5, -D - 0.03, 'annex window');
    for (let i = 0; i < 2; i++) k.cyl('iron', '#6a7a6a', 0.3, 0.28, 0.8, W / 2 - 0.5 - i * 0.7, 0.4, -D - 0.5, 'bin', { n: 8 });
    k.solid(0, -D / 2 - 0.05, W, D + 0.1, H + 0.2); k.solid(W / 2 - 0.85, -D - 0.5, 1.3, 0.62, 0.8);
    return k;
  },
  /** Ruben's animal clinic yard: a rail-fenced pen 7 × 5 m with a shelter roof over its back half, a gate, a water
   *  trough and a pictogram sign (a paw) on a post. Opens on its −z side. */
  'animal-annex'(r) {
    const k = pen(), W = 7, D = 5, h = 1.1;
    const run = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) k.box('timber', W_TINT, 0.12, h + 0.1, 0.12, a[0] + dx * i / n, (h + 0.1) / 2, a[1] + dz * i / n, 'pen post'); for (let j = 0; j < 3; j++) k.box('timber', '#ecd8bc', 0.06, 0.12, L, (a[0] + b[0]) / 2, h * (0.3 + 0.32 * j), (a[1] + b[1]) / 2, 'pen rail', { r: [0, r3(yaw), 0] }); k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.18, L + 0.12, h + 0.1, yaw); };
    run([-W / 2, -D / 2], [-0.9, -D / 2]); run([0.9, -D / 2], [W / 2, -D / 2]); run([-W / 2, -D / 2], [-W / 2, D / 2]); run([W / 2, -D / 2], [W / 2, D / 2]); run([-W / 2, D / 2], [W / 2, D / 2]);
    for (const sx of [-1, 1]) { k.box('timber', W_DARK, 0.16, 2.3, 0.16, sx * (W / 2 - 0.2), 1.15, 0.2, 'shelter post'); k.solid(sx * (W / 2 - 0.2), 0.2, 0.2, 0.2, 2.3); }
    k.box('shingles', '#ffffff', W + 0.3, 0.08, D / 2 + 0.5, 0, 2.4, D / 4, 'shelter roof', { r: [-0.12, 0, 0], under: 'planks' });
    k.box('stone', STONE, 1.6, 0.5, 0.5, 1.8, 0.25, 1.6, 'trough'); k.box('water', '#6a8aa0', 1.4, 0.03, 0.3, 1.8, 0.48, 1.6, 'water'); k.solid(1.8, 1.6, 1.6, 0.5, 0.5);
    k.box('timber', W_TINT, 0.12, 2.0, 0.12, -1.6, 1.0, -D / 2 - 0.6, 'sign post'); k.box('paint', '#f0ece0', 0.7, 0.6, 0.05, -1.6, 2.0, -D / 2 - 0.6, 'clinic sign');
    for (const [px, py, rad] of [[0, -0.08, 0.12], [-0.14, 0.1, 0.05], [-0.05, 0.16, 0.05], [0.05, 0.16, 0.05], [0.14, 0.1, 0.05]]) k.cyl('paint', '#6a4a3a', rad, rad, 0.02, -1.6 + px, 2.0 + py, -D / 2 - 0.63, 'clinic paw', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.solid(-1.6, -D / 2 - 0.6, 0.72, 0.2, 2.25);
    return k;
  },
  /** The Valley Fair's sign by the road into the valley: two stout posts, a painted board with a pictured valley (hills,
   *  a river, a sun — no words), a planter of flowers at its foot. 3.6 m wide. */
  'valley-sign'(r) {
    const k = pen(), W = 3.6;
    for (const sx of [-1, 1]) { k.box('timber', W_DARK, 0.22, 2.8, 0.22, sx * (W / 2 + 0.1), 1.4, 0, 'sign post'); k.solid(sx * (W / 2 + 0.1), 0, 0.26, 0.26, 2.8); }
    k.box('paint', '#8ac0e0', W, 1.4, 0.08, 0, 1.9, 0, 'valley board');
    k.box('paint', '#5a9a4a', W - 0.1, 0.5, 0.09, 0, 1.45, 0, 'valley hills'); k.blob('paint', '#6aa84a', 0.6, -0.9, 1.6, 0, 'valley hill', { sc: [1.6, 0.6, 0.15] }); k.blob('paint', '#4e8a3a', 0.7, 0.8, 1.6, 0, 'valley hill', { sc: [1.6, 0.6, 0.15] });
    k.box('paint', '#3f7fb0', 0.3, 0.5, 0.1, 0.1, 1.45, 0, 'valley river', { r: [0, 0, 0.3] }); k.cyl('paint', '#f0d040', 0.22, 0.22, 0.1, 1.2, 2.3, 0, 'valley sun', { n: 10, r: [Math.PI / 2, 0, 0] });
    k.box('timber', '#c8a880', W + 0.4, 0.4, 0.6, 0, 0.2, -0.6, 'sign planter'); for (let i = 0; i < 7; i++) k.blob('flowers', PENNANTS[i % 5], 0.16, -W / 2 + 0.2 + i * (W / 6), 0.45, -0.6, 'flowers');
    k.solid(0, -0.6, W + 0.62, 0.62, 0.55); k.solid(0, 0, W, 0.22, 2.55);
    return k;
  },
  /** Bunting: two poles 8 m apart (p.w), two strings of triangular pennants between them sagging in the middle. Overhead. */
  bunting(r, p = {}) {
    const k = pen(), W = p.w || 8, H = 3.4;
    for (const sx of [-1, 1]) { k.cyl('timber', W_TINT, 0.05, 0.05, H, sx * W / 2, H / 2, 0, 'bunting pole', { n: 6 }); k.solid(sx * W / 2, 0, 0.12, 0.12, H); }
    for (let s = 0; s < 2; s++) for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14, x = -W / 2 + W * t, y = H - 0.15 - s * 0.35 - Math.sin(Math.PI * t) * 0.6;
      k.prism('cloth', PENNANTS[(i + s) % 5], [[-0.14, 0], [0.14, 0], [0, -0.3]], 0.01, x, y, 0, [0, 0, 0], 'pennant');
    }
    return k;
  },
};

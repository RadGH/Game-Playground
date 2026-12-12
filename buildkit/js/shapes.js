// Build Kit — every piece × tier as code shapes (js/geom.js) and the colliders that match them. Pure (no three.js):
// the page draws these, the tests check them (Tabard's mesh rules, colliders = drawn), the walker and Drive Kit stand on
// the colliders.
//
//   shapeOf(kind, tier) → { mesh: { pos, nrm, uv, cell, col, idx, parts }, colliders: [...], box: [x0, y0, z0, x1, y1, z1] }
//   KINDS                every drawn kind: the pieces' own (pieces.json) + 'found-cap' / 'found-body' (a foundation is
//                        drawn as a cap and a body stretched down to the ground) + 'joint-wall' / 'joint-fence' (the
//                        posts drawn where walls or fences meet at a corner — so no two pieces' faces ever overlap there)
//   CELLS                the atlas cells by name (tools/atlas.py paints them; art/atlas.json says where each one is)
//
// Local frames (metres): a square's piece stands on its floor (y 0 = the storey's floor), centred on the square, its
// facing (when it has one) toward −z; an edge piece is centred on its edge, running along x; a corner piece centred on
// its corner. Collider forms: { box: [cx, cy, cz], half: [hx, hy, hz], yaw? } (yaw about y, local),
// { slope: { x: [x0, x1], z: [zLow, zHigh], y: [yLow, yHigh], t | yb: [bottom at zLow, at zHigh] } } (top line from zLow to
// zHigh, t thick or down to a bottom line: ramps, stair sides, sloped roofs) and { hip: { x: [x0, x1], z: [z0, z1], rise, t } } (the roof corner: top = rise × min of the two
// falls toward +x and +z).
import { createMeshBuilder } from './geom.js';

export const CELLS = Object.freeze({ plank: 0, beam: 1, crib: 2, shingle: 3, block: 4, rough: 5, slate: 6, flag: 7, panel: 8, trim: 9, ribbed: 10, concrete: 11, glass: 12, strip: 13, lamp: 14, iron: 15 });
export const GLOW_CELLS = Object.freeze([CELLS.strip, CELLS.lamp]);
export const TIERS = Object.freeze(['timber', 'stone', 'alloy']);
const PIECE_KINDS = ['floor', 'wall', 'wall-half', 'wall-window', 'wall-door', 'wall-wide', 'roof-flat', 'roof-slope', 'roof-corner', 'ramp', 'stairs', 'pillar', 'fence', 'gate', 'light'];
export const KINDS = Object.freeze(['found-cap', 'found-body', ...PIECE_KINDS, 'joint-wall', 'joint-fence']);

// the looks of each tier: which atlas cell each role wears, and small tints so parts read apart
const L = (cell, tint = null, extra = {}) => ({ cell: CELLS[cell], tint, ...extra });
const LOOK = {
  timber: { main: L('plank'), frame: L('beam'), base: L('crib'), body: L('crib', null, { stretch: true }), deck: L('plank', [1.04, 1.02, 0.98]), roof: L('shingle'), under: L('plank', [0.9, 0.88, 0.86]), metal: L('iron'), glass: L('glass'), glow: L('lamp'), trim: L('beam', [0.92, 0.9, 0.88]) },
  stone: { main: L('block'), frame: L('rough', [1.04, 1.03, 1.0]), base: L('rough'), body: L('rough', null, { stretch: true }), deck: L('flag'), roof: L('slate'), under: L('block', [0.92, 0.92, 0.94]), metal: L('iron'), glass: L('glass'), glow: L('lamp'), trim: L('flag', [0.96, 0.95, 0.93]) },
  alloy: { main: L('panel'), frame: L('trim'), base: L('concrete'), body: L('concrete', null, { stretch: true }), deck: L('panel', [0.96, 0.98, 1.0]), roof: L('ribbed'), under: L('trim', [1.05, 1.05, 1.08]), metal: L('trim'), glass: L('glass', [0.95, 1.0, 1.05]), glow: L('strip'), trim: L('trim') },
};

// ------------------------------------------------------------------ helpers
const B = (cx, cy, cz, hx, hy, hz) => [cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz];
const colBox = b => ({ box: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], half: [(b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2] });

// ------------------------------------------------------------------ the pieces
// Every overlapping pair of parts differs in every face plane by ≥ 1 cm (the mesh rules count two faces on one plane as
// a fault, and in the game they would flicker).
const BUILD = {
  'found-cap'(M, T, C, tier) {
    const slab = [-2, -0.25, -2, 2, 0, 2], band = [-2.03, -0.22, -2.03, 2.03, -0.06, 2.03];
    M.box(slab, T.deck); M.box(band, T.frame);
    C.push(colBox(slab));
    if (tier === 'alloy') { const strip = [-2.045, -0.17, -2.045, 2.045, -0.11, 2.045]; M.box(strip, T.glow); }
  },
  'found-body'(M, T, C) {
    // a unit-high block under the cap (y −1 … 0); the instance stretches it down to the ground
    const b = [-1.98, -1, -1.98, 1.98, 0, 1.98]; M.box(b, T.body); C.push(colBox(b));
  },
  floor(M, T, C, tier) {
    const slab = [-2, -0.2, -2, 2, 0, 2]; M.box(slab, T.deck); C.push(colBox(slab));
    if (tier === 'timber') for (const x of [-1.3, 0, 1.3]) { const j = [x - 0.08, -0.38, -1.96, x + 0.08, -0.12, 1.96]; M.box(j, T.frame); C.push(colBox(j)); }
    else M.box([-2.02, -0.18, -2.02, 2.02, -0.05, 2.02], T.trim);
  },
  wall(M, T, C, tier) {
    const panel = [-1.9, 0, -0.1, 1.9, 2.8, 0.1]; M.box(panel, T.main); C.push(colBox(panel));
    wallTrims(M, T, tier, 2.8);
  },
  'wall-half'(M, T, C, tier) {
    const panel = [-1.9, 0, -0.1, 1.9, 1.4, 0.1]; M.box(panel, T.main); C.push(colBox(panel));
    const cap = [-1.95, 1.32, -0.13, 1.95, 1.52, 0.13]; M.box(cap, T.frame); C.push(colBox(cap));
    if (tier === 'alloy') M.box([-1.7, 1.2, -0.115, 1.7, 1.26, 0.115], T.glow);
    baseTrim(M, T, tier);
  },
  'wall-window'(M, T, C, tier) {
    const hole = [[-0.9, 0.95], [0.9, 0.95], [0.9, 2.15], [-0.9, 2.15]];
    M.extrude('z', [[-1.9, 0], [1.9, 0], [1.9, 2.8], [-1.9, 2.8]], [hole], -0.1, 0.1, T.main);
    // the frame round the opening (3 cm into it, 12 cm onto the wall) and the pane
    M.extrude('z', [[-1.02, 0.83], [1.02, 0.83], [1.02, 2.27], [-1.02, 2.27]], [[[-0.87, 0.98], [0.87, 0.98], [0.87, 2.12], [-0.87, 2.12]]], -0.13, 0.13, T.frame);
    M.box([-0.89, 0.96, -0.02, 0.89, 2.14, 0.02], T.glass);
    C.push(colBox([-1.9, 0, -0.1, 1.9, 0.95, 0.1]), colBox([-1.9, 2.15, -0.1, 1.9, 2.8, 0.1]), colBox([-1.9, 0.95, -0.1, -0.9, 2.15, 0.1]), colBox([0.9, 0.95, -0.1, 1.9, 2.15, 0.1]));
    C.push(colBox([-0.9, 0.95, -0.02, 0.9, 2.15, 0.02]));          // the pane is solid too
    wallTrims(M, T, tier, 2.8, 0, false);
  },
  'wall-door'(M, T, C, tier) {
    M.extrude('z', [[-1.9, 0], [-0.6, 0], [-0.6, 2.2], [0.6, 2.2], [0.6, 0], [1.9, 0], [1.9, 2.8], [-1.9, 2.8]], [], -0.1, 0.1, T.main);
    M.extrude('z', [[-0.72, -0.02], [-0.57, -0.02], [-0.57, 2.17], [0.57, 2.17], [0.57, -0.02], [0.72, -0.02], [0.72, 2.32], [-0.72, 2.32]], [], -0.13, 0.13, T.frame);
    C.push(colBox([-1.9, 0, -0.1, -0.6, 2.8, 0.1]), colBox([0.6, 0, -0.1, 1.9, 2.8, 0.1]), colBox([-0.6, 2.2, -0.1, 0.6, 2.8, 0.1]));
    wallTrims(M, T, tier, 2.8, 0.72);
  },
  'wall-wide'(M, T, C, tier) {
    M.extrude('z', [[-1.9, 0], [-1.6, 0], [-1.6, 2.5], [1.6, 2.5], [1.6, 0], [1.9, 0], [1.9, 2.8], [-1.9, 2.8]], [], -0.1, 0.1, T.main);
    M.extrude('z', [[-1.72, -0.02], [-1.57, -0.02], [-1.57, 2.47], [1.57, 2.47], [1.57, -0.02], [1.72, -0.02], [1.72, 2.6], [-1.72, 2.6]], [], -0.13, 0.13, T.frame);
    C.push(colBox([-1.9, 0, -0.1, -1.6, 2.8, 0.1]), colBox([1.6, 0, -0.1, 1.9, 2.8, 0.1]), colBox([-1.6, 2.5, -0.1, 1.6, 2.8, 0.1]));
    if (tier === 'alloy') M.box([-1.5, 2.68, -0.115, 1.5, 2.74, 0.115], T.glow);
  },
  'roof-flat'(M, T, C, tier) {
    const slab = [-2, -0.2, -2, 2, 0, 2]; M.box(slab, T.roof); C.push(colBox(slab));
    M.box([-2.03, -0.17, -2.03, 2.03, -0.04, 2.03], T.trim);
    if (tier === 'alloy') M.box([-2.045, -0.13, -2.045, 2.045, -0.08, 2.045], T.glow);
  },
  'roof-slope'(M, T, C) {
    // the top rises 2 m from the low edge (z +2, with a 20 cm eave) to the high edge (z −2)
    M.extrude('x', [[2.2, -0.1], [-2, 2.0], [-2, 1.78], [2.2, -0.32]], [], -2, 2, T.roof);
    C.push({ slope: { x: [-2, 2], z: [2.2, -2], y: [-0.1, 2.0], t: 0.22 } });
  },
  'roof-corner'(M, T, C) {
    // a hip: two falls meeting on the diagonal, low along +x and +z, 2 m high at the inner corner (−x, −z)
    const t = 0.22, h = (x, z) => Math.min((2 - x) / 2, (2 - z) / 2);
    const top = (x, z) => [x, h(x, z), z], bot = (x, z) => [x, h(x, z) - t, z];
    const T_ = p => top(p[0], p[1]), D_ = p => bot(p[0], p[1]);
    // a 4 × 4 grid of 1 m squares, each cut along the ridge's direction (so every triangle lies in one fall) and the
    // edges cut at the same points (no needles, no T-joints)
    const N = 4, X = a => -2 + 4 * a / N, F = [];
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const p00 = [X(a), X(b)], p10 = [X(a + 1), X(b)], p01 = [X(a), X(b + 1)], p11 = [X(a + 1), X(b + 1)];
      F.push([T_(p00), T_(p01), T_(p11)], [T_(p00), T_(p11), T_(p10)]);       // top (outward up: ccw seen from above)
      F.push([D_(p00), D_(p11), D_(p01)], [D_(p00), D_(p10), D_(p11)]);       // underneath
    }
    for (let a = 0; a < N; a++) {
      const s0 = X(a), s1 = X(a + 1);
      F.push([D_([s1, 2]), D_([s0, 2]), T_([s0, 2]), T_([s1, 2])].reverse());   // +z edge
      F.push([D_([2, s0]), D_([2, s1]), T_([2, s1]), T_([2, s0])].reverse());   // +x edge
      F.push([D_([s0, -2]), D_([s1, -2]), T_([s1, -2]), T_([s0, -2])].reverse()); // −z edge
      F.push([D_([-2, s1]), D_([-2, s0]), T_([-2, s0]), T_([-2, s1])].reverse()); // −x edge
    }
    M.solid(F, T.roof);
    C.push({ hip: { x: [-2, 2], z: [-2, 2], rise: 2, t } });
  },
  ramp(M, T, C, tier) {
    // three squares long (z +2 … −10), up one storey: slope 3 / 12 = 0.25
    M.extrude('x', [[2, 0], [-10, 3], [-10, 2.7], [2, -0.3]], [], -1.9, 1.9, T.deck);
    for (const s of [-1, 1]) {
      M.extrude('x', [[2.02, 0.145], [-10.02, 3.155], [-10.02, 2.755], [2.02, -0.255]], [], s > 0 ? 1.8 : -2, s > 0 ? 2 : -1.8, T.frame);
      C.push({ slope: { x: s > 0 ? [1.8, 2] : [-2, -1.8], z: [2.02, -10.02], y: [0.145, 3.155], t: 0.4 } });
    }
    for (const z of [-5.5, -9.2]) { const top = (2 - z) / 4 - 0.3 + 0.05; for (const x of [-1.5, 1.5]) { const b = [x - 0.12, 0, z - 0.12, x + 0.12, top, z + 0.12]; M.box(b, T.frame); C.push(colBox(b)); } }
    C.push({ slope: { x: [-2, 2], z: [2, -10], y: [0, 3], t: 0.3 } });
    if (tier === 'alloy') for (const s of [-1, 1]) M.extrude('x', [[1.9, 0.195], [-9.9, 3.145], [-9.9, 3.095], [1.9, 0.145]], [], s > 0 ? 1.79 : -2.01, s > 0 ? 2.01 : -1.79, T.glow);
  },
  stairs(M, T, C) {
    // twelve solid steps of 25 cm over the square (z +2 … −2), up one storey, between two side walls
    const r = 4 / 12, P = [[2, 0]];
    for (let n = 0; n < 12; n++) { P.push([2 - n * r, (n + 1) * 0.25]); P.push([2 - (n + 1) * r, (n + 1) * 0.25]); }
    P.pop(); P.push([-2, 3]); P.push([-2, 0]);
    M.extrude('x', P, [], -1.7, 1.7, T.deck, { seg: 0.34 });
    for (let n = 0; n < 12; n++) C.push(colBox([-1.7, 0, n === 11 ? -2 : 2 - (n + 1) * r, 1.7, (n + 1) * 0.25, 2 - n * r]));
    for (const s of [-1, 1]) {
      const x = s > 0 ? [1.65, 1.95] : [-1.95, -1.65];
      M.extrude('x', [[2.03, 0.3775], [-2.03, 3.4225], [-2.03, -0.02], [2.03, -0.02]], [], x[0], x[1], T.frame);
      C.push({ slope: { x, z: [2.03, -2.03], y: [0.3775, 3.4225], yb: [-0.02, -0.02] } });
    }
  },
  pillar(M, T, C, tier) {
    const col = tier === 'alloy' ? 0.2 : 0.23, b = [-col, 0, -col, col, 2.8, col];
    M.box(b, T.frame); C.push(colBox(b));
    const foot = [-0.28, -0.04, -0.28, 0.28, 0.16, 0.28], cap = [-0.27, 2.64, -0.27, 0.27, 2.82, 0.27];
    M.box(foot, T.base); M.box(cap, T.base); C.push(colBox(foot), colBox(cap));
    if (tier === 'alloy') for (const s of [-1, 1]) M.box([s * 0.205 - 0.015, 0.4, -0.06, s * 0.205 + 0.015, 2.4, 0.06], T.glow);
  },
  fence(M, T, C, tier) {
    if (tier === 'stone') {
      const wall = [-1.95, -0.1, -0.2, 1.95, 0.8, 0.2], cope = [-1.96, 0.74, -0.24, 1.96, 0.9, 0.24];
      M.box(wall, T.base); M.box(cope, T.trim); C.push(colBox(wall), colBox(cope));
      return;
    }
    const post = [-0.08, -0.1, -0.08, 0.08, 1.15, 0.08]; M.box(post, T.frame); C.push(colBox(post));
    for (const y of [0.48, 0.91]) { const rail = [-1.95, y - 0.06, -0.04, 1.95, y + 0.06, 0.04]; M.box(rail, tier === 'alloy' ? T.frame : T.main); C.push(colBox(rail)); }
    if (tier === 'alloy') M.box([-1.95, 1.0, -0.025, 1.95, 1.04, 0.025], T.glow);
  },
  gate(M, T, C, tier) {
    for (const s of [-1, 1]) { const p = [s > 0 ? 1.8 : -2.02, -0.15, -0.11, s > 0 ? 2.02 : -1.8, 2.4, 0.11]; M.box(p, T.frame); C.push(colBox(p)); }
    const head = [-2.0, 2.2, -0.12, 2.0, 2.38, 0.12]; M.box(head, tier === 'stone' ? T.trim : T.frame); C.push(colBox(head));
    // two leaves standing open (80° out toward +z): a walker and a vehicle pass between them
    const leafLook = tier === 'stone' ? T.metal : T.main;
    for (const s of [-1, 1]) {
      const a = 80 * Math.PI / 180, L2 = 0.85, hx = s * 1.72;
      const c = [hx - s * Math.cos(a) * L2, 0.65, Math.sin(a) * L2 + 0.02], yaw = s * a;
      M.box([c[0] - L2, c[1] - 0.5, c[2] - 0.03, c[0] + L2, c[1] + 0.5, c[2] + 0.03], leafLook, { yaw });
      C.push({ box: c, half: [L2, 0.5, 0.03], yaw });
    }
  },
  light(M, T, C, tier) {
    const w = tier === 'alloy' ? 0.08 : tier === 'stone' ? 0.14 : 0.12;
    const post = [-w, -0.1, -w, w, 2.6, w]; M.box(post, tier === 'stone' ? T.base : T.frame); C.push(colBox(post));
    if (tier === 'alloy') {
      M.box([-0.095, 1.7, -0.095, 0.095, 2.7, 0.095], T.glow);
      M.box([-0.13, 2.68, -0.13, 0.13, 2.78, 0.13], T.frame);
      return;
    }
    M.box([-0.2, 2.44, -0.2, 0.2, 2.52, 0.2], T.metal);
    M.box([-0.17, 2.5, -0.17, 0.17, 2.82, 0.17], T.glow);
    M.box([-0.26, 2.8, -0.26, 0.26, 2.9, 0.26], T.metal);
    C.push(colBox([-0.2, 2.44, -0.2, 0.2, 2.82, 0.2]), colBox([-0.26, 2.8, -0.26, 0.26, 2.9, 0.26]));
  },
  'joint-wall'(M, T, C, tier) {
    const w = tier === 'alloy' ? 0.15 : tier === 'stone' ? 0.17 : 0.16, b = [-w, -0.02, -w, w, 2.86, w];
    M.box(b, tier === 'stone' ? T.base : T.frame); C.push(colBox(b));
    if (tier === 'alloy') M.box([-0.165, 2.34, -0.165, 0.165, 2.44, 0.165], T.glow);
  },
  'joint-fence'(M, T, C, tier) {
    if (tier === 'stone') { const b = [-0.27, -0.1, -0.27, 0.27, 1.0, 0.27]; M.box(b, T.base); C.push(colBox(b)); return; }
    const w = tier === 'alloy' ? 0.08 : 0.09, b = [-w, -0.1, -w, w, 1.2, w]; M.box(b, T.frame); C.push(colBox(b));
    if (tier === 'alloy') M.box([-0.1, 1.18, -0.1, 0.1, 1.26, 0.1], T.frame);
  },
};
function baseTrim(M, T, tier) {
  if (tier === 'timber') M.box([-1.95, 0.02, -0.12, 1.95, 0.22, 0.12], T.frame);
  else if (tier === 'stone') M.box([-1.95, -0.02, -0.13, 1.95, 0.4, 0.13], T.base);
  else M.box([-1.95, -0.02, -0.12, 1.95, 0.25, 0.12], T.frame);
}
/** The trims every full-height wall wears: a foot, a top plate, and per tier a middle rail (timber) or a light strip
 *  (alloy). `gap` leaves the doorway open (|x| < gap). */
function wallTrims(M, T, tier, top, gap = 0, mid = true) {
  const run = (y0, y1, hz, look, skipGap = true) => {
    if (gap && skipGap) { M.box([-1.95, y0, -hz, -gap - 0.03, y1, hz], look); M.box([gap + 0.03, y0, -hz, 1.95, y1, hz], look); }
    else M.box([-1.95, y0, -hz, 1.95, y1, hz], look);
  };
  if (tier === 'timber') { run(0.02, 0.22, 0.12, T.frame); run(top - 0.18, top + 0.02, 0.12, T.frame, false); if (!gap && mid) run(1.3, 1.46, 0.12, T.frame); }
  else if (tier === 'stone') { run(-0.02, 0.4, 0.13, T.base); run(top - 0.14, top + 0.04, 0.13, T.trim, false); }
  else { run(-0.02, 0.25, 0.12, T.frame); run(top - 0.18, top + 0.04, 0.12, T.frame, false); if (!gap) run(2.35, 2.43, 0.115, T.glow); }
}

const cache = new Map();
/** The drawn shape and its colliders of one kind in one tier (cached). */
export function shapeOf(kind, tier) {
  const key = kind + '|' + tier;
  if (cache.has(key)) return cache.get(key);
  const build = BUILD[kind]; if (!build) throw new Error('buildkit: no shape for ' + kind);
  if (!LOOK[tier]) throw new Error('buildkit: no tier ' + tier);
  const M = createMeshBuilder(), C = [];
  build(M, LOOK[tier], C, tier);
  const mesh = M.data();
  // every drawn box is solid: the ones a piece did not list itself (trims, strips, panes, lamp parts) are added as
  // colliders too, marked auto (the walker meets them; Drive Kit takes only the listed ones)
  for (const pt of mesh.parts) {
    if (!pt.box) continue;
    const c = colBox(pt.box); if (pt.yaw) c.yaw = pt.yaw;
    const same = C.some(o => o.box && Math.abs((o.yaw || 0) - (c.yaw || 0)) < 1e-9 && o.box.every((v, i) => Math.abs(v - c.box[i]) < 1e-9) && o.half.every((v, i) => Math.abs(v - c.half[i]) < 1e-9));
    if (!same) C.push({ ...c, auto: true });
  }
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.pos.length; i += 3) for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], mesh.pos[i + a]); box[a + 3] = Math.max(box[a + 3], mesh.pos[i + a]); }
  const out = { kind, tier, mesh, colliders: C, box };
  cache.set(key, out);
  return out;
}

/** Is local point p inside a collider (forms above)? */
export function insideCollider(c, p, eps = 0) {
  if (c.box) {
    const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0), dx = p[0] - c.box[0], dz = p[2] - c.box[2];
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    return Math.abs(lx) <= c.half[0] + eps && Math.abs(p[1] - c.box[1]) <= c.half[1] + eps && Math.abs(lz) <= c.half[2] + eps;
  }
  if (c.slope) {
    const S = c.slope, [x0, x1] = S.x, zlo = Math.min(S.z[0], S.z[1]), zhi = Math.max(S.z[0], S.z[1]);
    if (p[0] < x0 - eps || p[0] > x1 + eps || p[2] < zlo - eps || p[2] > zhi + eps) return false;
    const top = slopeTop(S, p[2]);
    return p[1] <= top + eps && p[1] >= slopeBottom(S, p[2]) - eps;
  }
  if (c.hip) {
    const H = c.hip;
    if (p[0] < H.x[0] - eps || p[0] > H.x[1] + eps || p[2] < H.z[0] - eps || p[2] > H.z[1] + eps) return false;
    const top = hipTop(H, p[0], p[2]);
    return p[1] <= top + eps && p[1] >= top - H.t - eps;
  }
  return false;
}
export const slopeTop = (S, z) => { const f = (z - S.z[0]) / (S.z[1] - S.z[0]); return S.y[0] + (S.y[1] - S.y[0]) * Math.max(0, Math.min(1, f)); };
export const slopeBottom = (S, z) => (S.yb ? slopeTop({ z: S.z, y: S.yb }, z) : slopeTop(S, z) - S.t);
export const hipTop = (H, x, z) => H.rise / 2 * Math.min((H.x[1] - x) / ((H.x[1] - H.x[0]) / 2), (H.z[1] - z) / ((H.z[1] - H.z[0]) / 2));

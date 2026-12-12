// Build Kit — placed things (fixtures): pieces that stand freely, not on the 4 m grid (Farhaul H3: the workbench, crate,
// bed, sawmill, charcoal kiln, smelter, and a town board). Same look as the pieces: code shapes (js/geom.js: closed
// shells, sunk into each other, no two faces on one plane) wearing the one atlas (js/shapes.js CELLS), near-future
// frontier: brushed panels, gunmetal trim, timber tops, concrete plinths, cyan light strips, a warm glow where a fire
// burns. Pure (no three.js): js/draw.js draws them (createFixtureView, ghost.showFixture), the tests check them.
//
//   fixtureShape(kind) → { mesh, colliders, box }   like shapeOf (colliders: every drawn box; box: the bounds)
//   FIXTURES             every kind, with its footprint: { label, w, d, h } (metres; w along x, d along z)
//
// Local frame: standing on y = 0, centred, its front (the side you work at) toward −z.
import { createMeshBuilder } from './geom.js';
import { CELLS } from './shapes.js';

export const FIXTURES = Object.freeze({
  workbench: { label: 'Workbench', w: 2.0, d: 0.9, h: 1.6 },
  crate: { label: 'Crate', w: 1.04, d: 0.74, h: 0.74 },
  bed: { label: 'Bed', w: 1.04, d: 2.13, h: 1.0 },
  sawmill: { label: 'Sawmill', w: 2.9, d: 1.3, h: 1.42 },
  kiln: { label: 'Charcoal kiln', w: 2.0, d: 2.0, h: 3.0 },
  smelter: { label: 'Smelter', w: 2.2, d: 2.5, h: 3.6 },
  // H10 (Farhaul): the stone works — a block saw on a concrete plinth: a gantry with a big blade over a sled of stone,
  // the cut blocks stacked beside it
  stone_works: { label: 'Stone works', w: 2.8, d: 1.8, h: 2.3 },
  board: { label: 'Town board', w: 2.8, d: 0.5, h: 2.42 },
  // H8 (Farhaul): a vehicle pad — a low concrete slab a truck fits on (7.4 m), edge bands, a lane line, corner lights;
  // flat enough to walk and drive over (the game levels the ground under it)
  vehicle_pad: { label: 'Vehicle pad', w: 5.2, d: 9.2, h: 0.1 },
});

const L = (cell, tint = null) => ({ cell: CELLS[cell], tint });
const T = {
  wood: L('plank'), woodDark: L('plank', [0.82, 0.78, 0.74]), beam: L('beam'),
  panel: L('panel'), panelDark: L('panel', [0.78, 0.8, 0.84]), trim: L('trim'), iron: L('iron'), concrete: L('concrete'),
  stone: L('block'), stoneDark: L('block', [0.84, 0.82, 0.8]),
  cloth: L('panel', [0.72, 0.84, 0.98]), pillow: L('panel', [1.12, 1.12, 1.1]),
  strip: L('strip'), fire: L('lamp'), glass: L('glass'), paper: L('plank', [1.25, 1.22, 1.12]), roof: L('ribbed'),
};

/** A disc in the plane across z (points [x, y]) — a saw blade. */
const disc = (cx, cy, r, n = 16) => Array.from({ length: n }, (_, k) => [cx + Math.cos(k / n * Math.PI * 2) * r, cy + Math.sin(k / n * Math.PI * 2) * r]);

const BUILD = {
  workbench(M) {
    M.box([-1.0, 0.82, -0.45, 1.0, 0.92, 0.45], T.wood);                                     // the top
    for (const x of [-0.88, 0.88]) for (const z of [-0.36, 0.36]) M.box([x - 0.06, 0, z - 0.06, x + 0.06, 0.84, z + 0.06], T.trim);
    M.box([-0.92, 0.18, -0.385, 0.92, 0.25, 0.385], T.woodDark);                            // the shelf
    M.box([-0.95, 0.9, 0.31, 0.95, 1.6, 0.37], T.panel);                                    // the back board
    M.box([-0.85, 1.5, 0.295, 0.85, 1.54, 0.325], T.strip);                                  // its light strip
    M.box([0.55, 0.9, -0.36, 0.84, 1.06, -0.14], T.iron);                                    // a vice
    M.box([-0.8, 1.1, 0.27, -0.2, 1.36, 0.33], T.trim);                                      // a tool rack
    M.box([-0.7, 0.9, -0.3, -0.2, 0.98, 0.1], T.woodDark);                                   // planks on the top
  },
  crate(M) {
    M.box([-0.5, 0.02, -0.35, 0.5, 0.7, 0.35], T.panel);
    M.box([-0.52, 0, -0.37, 0.52, 0.12, 0.37], T.trim);                                     // foot band
    M.box([-0.515, 0.6, -0.365, 0.515, 0.72, 0.365], T.trim);                                // lid band
    for (const x of [-0.25, 0.25]) M.box([x - 0.04, 0.11, -0.36, x + 0.04, 0.61, 0.36], T.trim);   // ribs
    M.box([-0.3, 0.71, -0.2, 0.3, 0.74, 0.2], T.strip);                                     // the lid light
  },
  bed(M) {
    M.box([-0.46, 0, -1.0, 0.46, 0.14, 1.0], T.concrete);                                   // plinth
    M.box([-0.5, 0.12, -1.05, 0.5, 0.4, 1.03], T.trim);                                     // frame
    M.box([-0.47, 0.38, -0.99, 0.47, 0.58, 0.97], T.cloth);                                  // mattress
    M.box([-0.37, 0.56, 0.6, 0.37, 0.68, 0.92], T.pillow);                                   // pillow
    M.box([-0.52, 0.1, 1.01, 0.52, 1.0, 1.08], T.panel);                                     // headboard
    M.box([-0.4, 0.88, 0.99, 0.4, 0.92, 1.02], T.strip);                                    // reading light
    M.box([-0.48, 0.5, -0.6, 0.48, 0.6, 0.1], L('panel', [0.56, 0.66, 0.8]));   // folded blanket
  },
  sawmill(M) {
    M.box([-1.4, 0, -0.6, 1.4, 0.85, 0.6], T.panelDark);                                    // the body
    M.box([-1.45, 0.83, -0.65, 1.45, 0.93, 0.65], T.trim);                                   // the table
    M.extrude('z', disc(0.1, 0.95, 0.42), [], -0.012, 0.012, T.iron);                         // the blade
    M.box([-0.45, 1.25, -0.09, 0.65, 1.42, 0.09], T.trim);                                   // its guard
    M.box([-0.03, 0.92, -0.085, 0.23, 1.27, 0.085], T.trim);                                 // the guard's arm
    M.box([-1.25, 0.91, 0.3, -0.65, 1.4, 0.6], T.panel);                                     // the motor
    M.box([-1.2, 1.3, 0.285, -0.7, 1.34, 0.31], T.strip);                                     // its light
    M.extrude('x', disc(-0.32, 1.1, 0.19, 12).map(([z, y]) => [z, y]), [], -1.35, -0.2, T.beam);   // a log being fed in
    for (let k = 0; k < 4; k++) M.box([0.75, 0.92 + k * 0.06, -0.4 + k * 0.01, 1.35, 0.97 + k * 0.06, 0.1 - k * 0.01], k % 2 ? T.woodDark : T.wood);   // cut planks
    for (const x of [-1.2, 1.2]) M.box([x - 0.08, 0.84, -0.61, x + 0.08, 0.96, -0.53], T.strip);   // corner lights
  },
  kiln(M) {
    M.box([-1.0, 0, -1.0, 1.0, 0.3, 1.0], T.concrete);
    M.box([-0.9, 0.28, -0.9, 0.9, 1.6, 0.9], T.stone);
    M.box([-0.93, 0.9, -0.93, 0.93, 1.0, 0.93], T.trim);                                     // an iron band
    M.box([-0.7, 1.58, -0.7, 0.7, 1.9, 0.7], T.stoneDark);
    M.box([-0.18, 1.88, -0.18, 0.18, 3.0, 0.18], T.iron);                                    // chimney
    M.box([-0.22, 2.84, -0.22, 0.22, 2.92, 0.22], T.trim);
    M.box([-0.42, 0.38, -0.95, 0.42, 1.04, -0.87], T.iron);                                  // the door
    M.box([-0.3, 0.5, -0.97, 0.3, 0.86, -0.93], T.fire);                                     // the fire showing
  },
  smelter(M) {
    M.box([-1.1, 0, -1.1, 1.1, 0.3, 1.1], T.concrete);
    M.box([-0.85, 0.28, -0.85, 0.85, 2.0, 0.85], T.panelDark);                               // the furnace
    M.box([-0.88, 1.0, -0.88, 0.88, 1.1, 0.88], T.trim);
    M.box([-0.6, 1.98, -0.6, 0.6, 2.5, 0.6], T.iron);                                        // the hopper
    M.box([0.33, 2.45, 0.33, 0.61, 3.6, 0.61], T.iron);                                      // the stack
    M.box([0.3, 3.4, 0.3, 0.64, 3.48, 0.64], T.trim);
    M.box([-0.36, 0.44, -0.9, 0.36, 0.76, -0.84], T.fire);                                   // the mouth
    M.box([-0.15, 0.7, -1.22, 0.15, 0.84, -0.83], T.iron);                                   // the spout
    M.box([-0.5, 0.29, -1.4, 0.5, 0.4, -0.95], T.trim);                                      // the bar tray
    M.box([-0.875, 1.5, -0.6, -0.835, 1.56, 0.6], T.strip);                                  // side light
  },
  stone_works(M) {
    M.box([-1.4, 0, -0.9, 1.4, 0.3, 0.9], T.concrete);                                      // the plinth
    M.box([-0.95, 0.28, -0.6, 0.55, 0.62, 0.6], T.panelDark);                                // the sled bed
    M.box([-0.8, 0.6, -0.42, 0.3, 1.02, 0.42], T.stoneDark);                                 // a stone on the sled
    for (const x of [-1.05, 0.65]) M.box([x - 0.08, 0.29, -0.73, x + 0.08, 2.3, -0.57], T.trim);   // gantry legs, front
    for (const x of [-1.05, 0.65]) M.box([x - 0.08, 0.29, 0.57, x + 0.08, 2.3, 0.73], T.trim);     // and back
    for (const x of [-1.05, 0.65]) M.box([x - 0.1, 2.1, -0.76, x + 0.1, 2.26, 0.76], T.iron);      // the cross beams
    M.box([-0.35, 1.78, -0.25, 0.15, 2.12, 0.25], T.panel);                                  // the saw head
    M.box([-0.3, 2.0, -0.262, 0.1, 2.04, -0.24], T.strip);                                   // its light
    M.extrude('z', disc(-0.1, 1.45, 0.4), [], -0.015, 0.015, T.iron);                         // the blade
    for (let k = 0; k < 3; k++) M.box([0.78 + (k % 2) * 0.02, 0.29 + k * 0.3, -0.55 + k * 0.01, 1.32 - (k % 2) * 0.02, 0.6 + k * 0.3, 0.55 - k * 0.01], k % 2 ? T.stoneDark : T.stone);   // cut blocks
    for (const x of [-1.25, 1.25]) M.box([x - 0.08, 0.29, -0.86, x + 0.08, 0.35, -0.8], T.strip);   // corner lights
  },
  vehicle_pad(M) {
    M.box([-2.6, 0, -4.6, 2.6, 0.07, 4.6], T.concrete);                                     // the slab
    for (const x of [-2.42, 2.42]) M.box([x - 0.14, 0.05, -4.45, x + 0.14, 0.085, 4.45], T.trim);   // edge bands (sunk into it)
    for (const z of [-4.42, 4.42]) M.box([-2.2, 0.05, z - 0.1, 2.2, 0.08, z + 0.1], T.panelDark);    // end bands
    for (let k = 0; k < 6; k++) M.box([-0.07, 0.05, -3.6 + k * 1.44, 0.07, 0.078, -3.0 + k * 1.44], T.panel);   // the lane line, dashed
    for (const x of [-2.42, 2.42]) for (const z of [-4.25, 4.25]) M.box([x - 0.1, 0.06, z - 0.3, x + 0.1, 0.1, z + 0.3], T.strip);   // corner lights
    for (const z of [-1.2, 1.2]) M.box([-1.6, 0.05, z - 0.04, -1.0, 0.076, z + 0.04], T.iron);    // tie-down rails
    for (const z of [-1.2, 1.2]) M.box([1.0, 0.05, z - 0.04, 1.6, 0.076, z + 0.04], T.iron);
  },
  board(M) {
    for (const x of [-1.2, 1.2]) M.box([x - 0.08, 0, -0.08, x + 0.08, 2.36, 0.08], T.trim);   // posts
    M.box([-1.3, 0.95, -0.05, 1.3, 2.25, 0.05], T.panel);                                    // the board
    M.box([-1.4, 2.3, -0.25, 1.4, 2.42, 0.25], T.roof);                                      // its cap
    M.box([-1.2, 2.18, -0.075, 1.2, 2.22, -0.045], T.strip);                                 // light strip
    // notices pinned on the front
    for (const [x0, y0, x1, y1] of [[-1.1, 1.3, -0.5, 2.05], [-0.4, 1.15, 0.35, 1.9], [0.45, 1.45, 1.1, 2.05], [0.5, 1.05, 1.05, 1.35]]) M.box([x0, y0, -0.075, x1, y1, -0.04], T.paper);
  },
};

const cache = new Map();
/** The drawn shape and colliders of a placed thing (cached). */
export function fixtureShape(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const build = BUILD[kind]; if (!build) throw new Error('buildkit: no placed thing ' + kind);
  const M = createMeshBuilder();
  build(M);
  const mesh = M.data();
  const colliders = mesh.parts.filter(p => p.box).map(p => ({ box: [(p.box[0] + p.box[3]) / 2, (p.box[1] + p.box[4]) / 2, (p.box[2] + p.box[5]) / 2], half: [(p.box[3] - p.box[0]) / 2, (p.box[4] - p.box[1]) / 2, (p.box[5] - p.box[2]) / 2] }));
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.pos.length; i += 3) for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], mesh.pos[i + a]); box[a + 3] = Math.max(box[a + 3], mesh.pos[i + a]); }
  const out = { kind, mesh, colliders, box };
  cache.set(kind, out);
  return out;
}

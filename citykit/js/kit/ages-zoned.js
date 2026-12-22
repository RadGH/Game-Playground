// Ages (Railbloom) — zoned growth: homes (res), shops/offices (com), industry (ind) at densities 1–3, in all four ages.
// Each program draws into a Kit (ages-shapes.js) in lot coordinates: origin = lot centre, front (doors, shopfronts,
// drives) toward +z, everything inside ±(w/2 − 0.06) × ±(d/2 − 0.06). Density 1 splits the lot into 1 × 1 plots, one
// home / shop / workshop each (so a 3 × 2 lot is six houses); density 2 and 3 fill the lot with one development.
import { G0, FLOOR } from './ages-shapes.js';
import { surf, glow, glazing, facadeMat } from './ages-paint.js';
import {
  lot, block, round, acUnits, solarRows, greenRoof, tree, treeR, helipad, chimney, beacon, tank, neonEdges, signBoard,
  fence, pool, strip, planter, smallTurbine, roofTank, antenna, MARGIN,
} from './ages-looks.js';

const P = 0.44;   // a 1 × 1 plot's usable half-size

/** Split the lot into 1 × 1 plots and run fn on each (own seed), in plot coordinates. */
function plots(k, ctx, R, fn) {
  for (let i = 0; i < ctx.w; i++) for (let j = 0; j < ctx.d; j++) {
    k.push(i - (ctx.w - 1) / 2, j - (ctx.d - 1) / 2);
    fn(R.fork(i * 7 + j * 13 + 1), i, j);
    k.pop();
  }
}
/** Trees in free spots of a plot (kept fully inside ±lim). */
function yardTrees(k, L, R, spots, y, lim = P, limZ = lim) {
  for (const [x, z, s0] of spots) { const s = s0 ?? R.range(0.5, 0.8); const r = treeR(s); tree(k, L, R, clamp(x, -lim + r, lim - r), clamp(z, -limZ + r, limZ - r), y, s); }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ===============================================================================================================
// HOMES
// ===============================================================================================================
function house(k, L, R, v = R.int(0, 3)) {
  const a = L.age, y = G0;
  const wall = L.houseWall(R), roof = L.roofTile(R);
  const endM = L.houseWall(R.fork(1), 'none');
  const yardFence = a === 0 ? L.wood : a === 1 ? surf('steel', '#4a4f55') : L.leaf(R);
  if (a === 0) {
    if (v === 0) {        // two-storey gable, chimney, porch
      const top = block(k, L, { w: 0.5, d: 0.34, z: -0.08, floors: 2, wall, cap: false });
      k.gable(0.5, 0.34, 0.16, 0, top, -0.08, { roof, end: endM });
      k.box(0.05, 0.2, 0.05, 0.15, top - 0.02, -0.14, { side: surf('tiles', '#8a4a3a'), top: surf('flat', '#2a2a2a') });
      k.box(0.18, 0.012, 0.08, -0.06, y + FLOOR * 0.9, 0.13, { side: L.trim, top: roof });
      strip(k, L.paving, 0.12, 0.34, 0.25, 0.27, y);
    } else if (v === 1) { // L-shaped bungalow
      const top = block(k, L, { w: 0.56, d: 0.28, z: -0.12, floors: 1, wall, cap: false });
      k.gable(0.56, 0.28, 0.13, 0, top, -0.12, { roof, end: endM });
      const t2 = block(k, L, { w: 0.22, d: 0.22, x: 0.16, z: 0.12, floors: 1, wall, cap: false, skip: '-z' });
      k.gable(0.22, 0.24, 0.12, 0.16, t2, 0.13, { roof, end: endM, ridgeX: false, endSkip: '-' });
      strip(k, L.paving, 0.14, 0.24, -0.2, 0.3, y);
    } else if (v === 2) { // hip-roof two-storey + garage
      const top = block(k, L, { w: 0.4, d: 0.36, x: -0.08, z: -0.06, floors: 2, wall, cap: false });
      k.hip(0.4, 0.36, 0.14, -0.08, top, -0.06, { roof });
      block(k, L, { w: 0.2, d: 0.26, x: 0.25, z: -0.01, floors: 1, wall, roof: L.flat(R) });
      strip(k, surf('paving', '#9a968c'), 0.18, 0.24, 0.25, 0.29, y);
    } else {              // front-gable + carport
      const top = block(k, L, { w: 0.34, d: 0.46, x: -0.1, z: -0.04, floors: 2, wall, cap: false });
      k.gable(0.34, 0.46, 0.17, -0.1, top, -0.04, { roof, end: endM, ridgeX: false });
      for (const [px, pz] of [[0.16, -0.1], [0.34, -0.1], [0.16, 0.2], [0.34, 0.2]]) k.box(0.014, FLOOR * 0.9, 0.014, px, y, pz, { side: L.trim });
      k.box(0.22, 0.016, 0.34, 0.25, y + FLOOR * 0.9, 0.05, { side: L.trim, top: L.flat(R) });
      strip(k, L.paving, 0.2, 0.32, 0.25, 0.27, y);
    }
    fence(k, yardFence, 0.86, 0.86, 0, 0, y, '-z+x-x', 0.05);
    if (v !== 3 && R.chance(0.45)) pool(k, L, 0.2, 0.1, -0.18, -0.34, y);
    else if (R.chance(0.5)) k.box(0.1, 0.08, 0.08, -0.3, y, -0.33, { side: L.wood, top: surf('seam', '#5a5d63') });   // garden shed
    yardTrees(k, L, R, [[0.33, -0.33], [-0.34, 0.33, R.range(0.45, 0.6)]], y);
  } else if (a === 1) {
    if (v === 0) {        // mono-pitch timber house, the whole roof solar
      k.wedge(0.52, 0.36, 2 * FLOOR, 2 * FLOOR + 0.12, 0, y, -0.08, { side: wall, roof: L.solar });
      k.box(0.3, 0.012, 0.12, -0.08, y, 0.16, { side: L.wood, top: L.wood });
    } else if (v === 1) { // two offset boxes: timber + white, solar + sedum roofs
      const t1 = block(k, L, { w: 0.3, d: 0.32, x: -0.11, z: -0.1, floors: 2, wall, roof: L.flat(R) });
      solarRows(k, L, 0.26, 0.28, -0.11, -0.1, t1, 0.14);
      const t2 = block(k, L, { w: 0.26, d: 0.28, x: 0.17, z: 0.02, floors: 1, wall: L.houseWall(R.fork(3)), roof: L.sedum });
      tree(k, L, R, 0.2, 0.04, t2, 0.28);
    } else if (v === 2) { // gable with dark metal roof + a solar slope
      const top = block(k, L, { w: 0.48, d: 0.34, z: -0.08, floors: 2, wall, cap: false });
      k.gable(0.48, 0.34, 0.15, 0, top, -0.08, { roof, end: endM });
      k.push(0, -0.08 + 0.09, 0); k.wedge(0.4, 0.14, 0.13 - 0.001, 0.05, 0, top + 0.012, 0, { side: L.dark, roof: L.solar }); k.pop();
    } else {              // A-frame with a glass gable front
      const glassEnd = facadeMat({ pattern: 'glass', win: 'curtain', frame: '#8a6a48', glass: '#3f6f8a', bay: 0.08, lit: 0.6 });
      k.box(0.36, 0.05, 0.5, 0, y, -0.06, { side: L.blank(R), top: false });
      k.gable(0.36, 0.5, 0.42, 0, y + 0.05, -0.06, { roof, end: glassEnd, ridgeX: false, oh: 0.02 });
    }
    // solar carport + EV bay, garden beds
    const cx = v === 1 ? -0.28 : 0.3;
    for (const [px, pz] of [[-0.07, -0.08], [0.07, -0.08], [-0.07, 0.3], [0.07, 0.3]]) k.box(0.012, 0.16, 0.012, cx + px, y, pz, { side: L.dark });
    k.box(0.18, 0.014, 0.42, cx, y + 0.16, 0.11, { side: L.dark, top: L.solar });
    strip(k, L.paving, 0.16, 0.4, cx, 0.11, y);
    for (let i = 0; i < 2; i++) k.box(0.16, 0.025, 0.05, -0.18 + i * 0.22, y, -0.37, { side: L.wood, top: surf('crops', '#6faa4a') });
    fence(k, yardFence, 0.86, 0.86, 0, 0, y, '-x+x', 0.045);
    yardTrees(k, L, R, [[v === 1 ? 0.34 : -0.34, 0.34, 0.5]], y);
  } else if (a === 2) {
    if (v === 0) {        // barrel-roof home under sedum
      const top = block(k, L, { w: 0.5, d: 0.32, z: -0.08, floors: 1, wall, cap: false });
      k.barrel(0.54, 0.18, 0, top, -0.08, { roof: L.sedum, end: endM, squash: 0.7 });
    } else if (v === 1) { // twin domes
      k.frustum(0.2, 0.2, 0.06, 10, -0.08, y, -0.08, { side: wall, top: false });
      k.dome(0.2, -0.08, y + 0.06, -0.08, { mat: L.glassRoof, seg: 10, rings: 3, squash: 0.85 });
      k.frustum(0.12, 0.12, 0.05, 8, 0.24, y, 0.06, { side: wall, top: false });
      k.dome(0.12, 0.24, y + 0.05, 0.06, { mat: L.sedum, seg: 8, rings: 2, squash: 0.8 });
    } else if (v === 2) { // stepped terraces under grass
      const t1 = block(k, L, { w: 0.5, d: 0.2, z: -0.2, floors: 2, wall, roof: L.sedum });
      const t2 = block(k, L, { w: 0.5, d: 0.18, z: -0.01, floors: 1, wall, roof: L.sedum });
      tree(k, L, R, 0.14, -0.02, t2, 0.3); planter(k, L, R, -0.15, -0.01, t2);
      smallTurbine(k, L, -0.15, -0.2, t1);
    } else {              // curved house + rooftop turbine
      const top = round(k, L, { r: 0.2, sx: 1.35, sz: 0.9, z: -0.06, floors: 2, seg: 10, wall, roof: L.sedum });
      smallTurbine(k, L, 0.12, -0.06, top); tree(k, L, R, -0.1, -0.06, top, 0.28);
    }
    for (let i = 0; i < 3; i++) k.box(0.1, 0.025, 0.05, -0.3 + i * 0.13, y, 0.36, { side: L.wood, top: surf('crops', '#7ab84f') });
    pool(k, L, 0.18, 0.12, 0.27, -0.33, y, L.water);
    yardTrees(k, L, R, [[-0.34, -0.34], [0.34, 0.2, 0.55], [-0.36, 0.12, 0.4]], y);
  } else {
    const n = L.neon(R);
    if (v === 0) {        // pod homes with domed caps
      const pods = R.int(2, 3);
      for (let i = 0; i < pods; i++) {
        const x = (i - (pods - 1) / 2) * 0.26, z = R.range(-0.16, 0.02), f = R.int(1, 2);
        const t = k.frustum(0.11, 0.11, f * FLOOR, 8, x, y, z, { side: wall, top: false });
        k.dome(0.115, x, t, z, { mat: surf('steel', '#dfe5ec'), seg: 8, rings: 2, squash: 0.6 });
        k.frustum(0.118, 0.118, 0.012, 8, x, y + FLOOR * 0.55, z, { side: glow(n, 0.4), top: false });
      }
    } else if (v === 1) { // cantilevered stack
      const t1 = block(k, L, { w: 0.44, d: 0.3, z: -0.1, floors: 1, wall, roof: L.flat(R) });
      const t2 = block(k, L, { w: 0.34, d: 0.3, x: 0.06, z: -0.02, y: t1, floors: 1, wall, roof: L.flat(R) });
      neonEdges(k, 0.36, 0.32, 0.06, -0.02, t2, n);
      acUnits(k, L, R, 0.2, 0.2, 0.06, -0.02, t2, 2, 0.05);
    } else if (v === 2) { // capsule + hover pad
      const t = block(k, L, { w: 0.34, d: 0.3, x: -0.12, z: -0.1, floors: 1, wall, roof: L.flat(R) });
      neonEdges(k, 0.36, 0.32, -0.12, -0.1, t, n);
      helipad(k, L, 0.12, 0.24, 0.2, y);
    } else {              // glass dome with a glowing garden
      k.frustum(0.22, 0.22, 0.05, 10, 0, y, -0.08, { side: wall, top: false });
      k.dome(0.22, 0, y + 0.05, -0.08, { mat: L.glassRoof, seg: 10, rings: 3, squash: 0.8 });
      k.frustum(0.226, 0.226, 0.012, 10, 0, y + 0.04, -0.08, { side: glow(n, 0.4), top: false });
    }
    for (let i = 0; i < 3; i++) planter(k, L, R, -0.3 + i * 0.3, 0.34, y);
    yardTrees(k, L, R, [[0.34, -0.34, 0.45]], y);
  }
}

function apartments(k, L, R, ctx) {
  const a = L.age, v = ctx.v, y = G0, { W, D } = ctx;
  const f = ctx.floors, wall = L.aptWall(R), roof = L.flat(R);
  if (a === 0) {
    if (v === 0) {        // row houses: a terrace of narrow units with a shared gable roof, each unit its own colour
      const rows = Math.max(1, Math.round(D / 0.9)), rd = Math.min(0.42, D / rows - 0.3), ff = Math.min(f, 3);
      for (let r = 0; r < rows; r++) {
        const z = -D / 2 + (r + 0.5) * (D / rows) - 0.06, n = Math.max(2, Math.round(W / 0.26)), uw = W / n;
        for (let i = 0; i < n; i++) {
          const x = -W / 2 + (i + 0.5) * uw;
          block(k, L, { w: uw, d: rd, x, z, floors: ff, wall: L.houseWall(R.fork(i + r * 9)), cap: false, skip: (i > 0 ? '-x' : '') + (i < n - 1 ? '+x' : '') });
          if (i % 2 === 0) k.box(0.05, 0.14, 0.05, x + uw * 0.3, y + ff * FLOOR + 0.02, z - rd * 0.25, { side: surf('tiles', '#7d4637'), top: surf('flat', '#2a2a2a') });
          k.box(0.06, 0.02, 0.05, x - uw * 0.2, y, z + rd / 2 + 0.025, { side: L.curb, top: L.paving });   // front step
        }
        k.gable(W - 0.06, rd, 0.13, 0, y + ff * FLOOR, z, { roof: L.roofTile(R), end: L.houseWall(R.fork(5), 'none') });
        strip(k, L.paving, W, 0.06, 0, z + rd / 2 + 0.1, y);
      }
    } else if (v === 1) { // brick walk-up with water tank + fire escape
      const bw = W * 0.86, bd = Math.min(D * 0.7, 0.62), z = -D * 0.08;
      const top = block(k, L, { w: bw, d: bd, z, floors: f, wall, roof });
      roofTank(k, L, -bw * 0.25, z - bd * 0.15, top); acUnits(k, L, R, bw * 0.4, bd * 0.6, bw * 0.2, z, top, 3);
      k.box(0.12, f * FLOOR * 0.85, 0.03, bw * 0.2, y + FLOOR * 0.6, z + bd / 2 + 0.015, { side: L.dark, top: L.dark });   // fire escape
      k.box(0.16, 0.012, 0.06, -bw * 0.2, y + FLOOR * 0.85, z + bd / 2 + 0.03, { side: L.trim, top: L.trim });
      yardTrees(k, L, R, [[W * 0.38, D * 0.38, 0.5], [-W * 0.38, D * 0.38, 0.5]], y, W / 2, D / 2);
    } else if (v === 2) { // L / U mid-rise round a courtyard
      const t = 0.3, wings = [[0, -D / 2 + t / 2 + 0.012, W - 0.024, t], [-W / 2 + t / 2 + 0.012, t / 2 + 0.002, t, D - t - 0.024]];
      if (W > 1.4) wings.push([W / 2 - t / 2 - 0.012, t / 2 + 0.002, t, D - t - 0.024]);
      wings.forEach(([x, z, w, d], i) => {
        const top = block(k, L, { w: i ? w : w, d: i ? d - 0.004 : d, x, z: i ? z + 0.002 : z, floors: f - (i ? 1 : 0), wall, roof });
        acUnits(k, L, R, w * 0.6, d * 0.6, x, z, top, 2);
      });
      yardTrees(k, L, R, [[0.05, D * 0.15, 0.6]], y, W / 2, D / 2);
    } else {              // garden apartments: two parallel slabs with a lawn and parking between
      const sd = Math.min(0.28, D * 0.32);
      for (const s of [-1, 1]) { const z = s * (D / 2 - sd / 2 - 0.012); const top = block(k, L, { w: W * 0.9, d: sd, z, floors: Math.min(f, 4), wall, roof }); acUnits(k, L, R, W * 0.6, sd * 0.6, 0, z, top, 2); }
      if (D - 2 * sd > 0.25) strip(k, L.asphalt, W * 0.6, D - 2 * sd - 0.12, W * 0.15, 0, y);
      yardTrees(k, L, R, [[-W * 0.35, 0, 0.5]], y, W / 2, D / 2);
    }
  } else if (a === 1) {
    if (v === 0 || v === 3) {   // stepped terraces with planters (v3: a point block wrapped in terrace plates)
      let w = W * 0.85, d = D * 0.7, z = -D * 0.1, yy = y, left = f;
      while (left > 0) {
        const ff = Math.min(left, v === 3 ? 2 : Math.max(2, Math.ceil(f / 3))); left -= ff;
        yy = block(k, L, { w, d, z, y: yy, floors: ff, wall, roof: left > 0 ? L.sedum : roof });
        if (left > 0) { const nd = d * (v === 3 ? 0.94 : 0.78); planter(k, L, R, -w * 0.35, z + d / 2 - 0.05, yy); planter(k, L, R, w * 0.35, z + d / 2 - 0.05, yy); z -= (d - nd) / 2; d = nd; if (v === 3) w *= 0.94; }
      }
      solarRows(k, L, w * 0.8, d * 0.7, 0, z, yy);
    } else if (v === 1) {       // courtyard: three timber wings, solar roofs, garden inside
      const t = Math.min(0.28, W * 0.3);
      for (const [x, z, w, d] of [[0, -D / 2 + t / 2 + 0.012, W - 0.024, t], [-W / 2 + t / 2 + 0.012, t / 2 + 0.002, t, D - t - 0.028], [W / 2 - t / 2 - 0.012, t / 2 + 0.002, t, D - t - 0.028]]) {
        const top = block(k, L, { w, d, x, z, floors: x ? f - 1 : f, wall, roof }); solarRows(k, L, w - 0.06, d - 0.06, x, z, top, 0.14);
      }
      greenRoof(k, L, R, W - 2 * t - 0.02, D - t - 0.04, 0, t / 2, y, { trees: 2 });
    } else {                    // twin slabs with balconies + a sky-garden bridge
      const sw = W * 0.36;
      let tops = [];
      for (const s of [-1, 1]) { const x = s * (W / 2 - sw / 2 - 0.012); tops.push(block(k, L, { w: sw, d: D * 0.8, x, floors: f - (s > 0 ? 1 : 0), wall, roof })); solarRows(k, L, sw - 0.06, D * 0.6, x, 0, tops.at(-1), 0.14); }
      const by = y + Math.floor(f * 0.6) * FLOOR;
      k.box(W - 2 * sw, 0.05, 0.2, 0, by, 0, { side: L.trim, top: L.sedum });
      planter(k, L, R, 0, 0, by + 0.05);
    }
  } else if (a === 2) {
    if (v === 0) {        // terraced hill: steps back on every side, gardens on each step
      let w = W * 0.92, d = D * 0.88, yy = y, left = f, i = 0;
      while (left > 0 && w > 0.2 && d > 0.2) {
        const ff = Math.min(left, 2); left -= ff;
        yy = block(k, L, { w, d, y: yy, floors: ff, wall, roof: L.sedum });
        if (left > 0 && i % 2 === 0) { tree(k, L, R, w / 2 - 0.08, d / 2 - 0.08, yy, 0.22); tree(k, L, R, -w / 2 + 0.08, -d / 2 + 0.08, yy, 0.22); }
        w -= 0.14; d -= 0.14; i++;
      }
      greenRoof(k, L, R, w + 0.14, d + 0.14, 0, 0, yy, { trees: 1 });
    } else if (v === 1) { // curved block with planting rings
      const r = Math.min(W, D) * 0.42, sx = W / Math.min(W, D) * 0.95, sz = D / Math.min(W, D) * 0.95;
      const top = round(k, L, { r, sx, sz, floors: f, seg: 12, wall, roof: L.sedum });
      for (let i = 2; i < f; i += 3) k.frustum(r + 0.014, r + 0.014, 0.03, 12, 0, y + i * FLOOR, 0, { side: L.leaf(R), top: false, sx, sz });
      greenRoof(k, L, R, r * sx, r * sz, 0, 0, top, { trees: 1 }); smallTurbine(k, L, r * sx * 0.5, 0, top);
    } else if (v === 2) { // vertical garden slab: green strips proud of the front
      const bw = W * 0.86, bd = Math.min(D * 0.6, 0.6), z = -D * 0.1;
      const top = block(k, L, { w: bw, d: bd, z, floors: f, wall, roof: L.sedum });
      for (let i = 0; i < 3; i++) k.box(0.05, f * FLOOR * 0.9, 0.025, -bw * 0.35 + i * bw * 0.35, y + FLOOR * 0.5, z + bd / 2 + 0.0125, { side: L.leaf(R), top: L.sedum });
      for (let i = 0; i < 2; i++) smallTurbine(k, L, -bw * 0.25 + i * bw * 0.5, z, top);
      yardTrees(k, L, R, [[W * 0.35, D * 0.38, 0.5], [-W * 0.35, D * 0.38, 0.6]], y, W / 2, D / 2);
    } else {              // two white blocks + garden bridge
      const sw = W * 0.38;
      for (const s of [-1, 1]) { const x = s * (W / 2 - sw / 2 - 0.014); const t = round(k, L, { r: sw / 2, sz: D * 0.8 / sw, x, floors: f - (s > 0 ? 1 : 0), seg: 10, wall, roof: L.sedum }); tree(k, L, R, x, 0, t, 0.3); }
      const by = y + Math.floor(f * 0.5) * FLOOR;
      k.box(W - 2 * sw + 0.04, 0.04, 0.16, 0, by, 0, { side: L.trim, top: L.sedum });
    }
  } else {
    const n = L.neon(R);
    if (v === 0 || v === 2) {   // cyber block(s) + neon + holo sign (v2: twin + glowing sky bridge)
      const parts = v === 2 ? [[-W * 0.27, W * 0.4], [W * 0.27, W * 0.4]] : [[0, W * 0.8]];
      parts.forEach(([x, w], i) => {
        const top = block(k, L, { w, d: D * 0.7, x, floors: f - i, wall, roof });
        neonEdges(k, w + 0.02, D * 0.7 + 0.02, x, 0, top, n);
        acUnits(k, L, R, w * 0.6, D * 0.4, x, 0, top, 2);
      });
      if (v === 2) k.box(W * 0.14, 0.08, 0.14, 0, y + Math.floor(f * 0.6) * FLOOR, 0, { side: L.glassRoof });
      signBoard(k, L, R, 0.12, Math.min(0.5, f * FLOOR * 0.6), W * 0.3, D * 0.35 + 0.012, y + FLOOR, 'holo');
    } else if (v === 1) {       // stacked offset boxes
      let yy = y, left = f, i = 0;
      while (left > 0) { const ff = Math.min(left, 2); left -= ff; const x = (i % 2 ? 1 : -1) * W * 0.06; yy = block(k, L, { w: W * 0.68, d: D * 0.62, x, y: yy, floors: ff, wall, roof }); if (left <= 0) neonEdges(k, W * 0.7, D * 0.64, x, 0, yy, n); i++; }
      antenna(k, L, 0, 0, yy, 0.3);
    } else {                    // pod cluster
      const pods = [[-W * 0.22, -D * 0.18], [W * 0.22, -D * 0.12], [0, D * 0.2]];
      pods.forEach(([x, z], i) => {
        const r = Math.min(W, D) * 0.2, t = round(k, L, { r, x, z, floors: f - i, seg: 8, wall, roof });
        k.dome(r, x, t, z, { mat: L.glassRoof, seg: 8, rings: 2, squash: 0.5 });
        k.frustum(r + 0.016, r + 0.016, 0.014, 8, x, y + FLOOR, z, { side: glow(n, 0.4), top: false });
      });
    }
    for (const s of [-1, 1]) planter(k, L, R, s * W * 0.42, D * 0.42, y);
  }
}

/** Towers (res + com density 3). use: 'res' | 'com'. */
function tower(k, L, R, ctx, use) {
  const a = L.age, { W, D } = ctx, y = G0, f = ctx.floors;
  const big = W >= 2.6 && D >= 2.6;
  const wall = use === 'res' ? (a === 0 && R.chance(0.6) ? L.aptWall(R) : L.towerWall(R)) : L.towerWall(R);
  const podWall = use === 'com' ? L.shopFront(R) : L.officeWall(R);
  const roof = L.flat(R), n = a === 3 ? L.neon(R) : null;
  const pw = Math.min(W * 0.92, 1.8), pd = Math.min(D * 0.92, 1.8);
  // podium (2 storeys) on lots of 2 × 2 and up
  let base = y;
  if (W >= 1.8 && D >= 1.8) {
    base = block(k, L, { w: pw, d: pd, floors: 2, wall: podWall, roof: a >= 1 ? L.sedum : roof });
    if (a === 3) neonEdges(k, pw + 0.02, pd + 0.02, 0, 0, base, n);
    if (a >= 1) { planter(k, L, R, pw / 2 - 0.1, pd / 2 - 0.1, base); planter(k, L, R, -pw / 2 + 0.1, pd / 2 - 0.1, base); }
  }
  const tf = f - (base > y ? 2 : 0);
  const tw = Math.min(W * 0.7, 1.25), td = Math.min(D * 0.7, 1.25);
  const v = ctx.v;
  if (a === 3 && big && v === 3) return arcology(k, L, R, ctx, wall, roof, n);
  let top, cx = 0, cz = 0, cw = tw, cd = td;
  if (a === 0) {
    if (v === 0) { top = block(k, L, { w: tw, d: td * 0.7, y: base, floors: tf, wall, roof }); cd = td * 0.7; }
    else if (v === 1) {   // setbacks
      top = block(k, L, { w: tw, d: td, y: base, floors: Math.ceil(tf * 0.6), wall, roof });
      top = block(k, L, { w: tw * 0.74, d: td * 0.74, y: top, floors: Math.floor(tf * 0.4), wall, roof }); cw = tw * 0.74; cd = td * 0.74;
    } else if (v === 2) { // twins
      const s = tw * 0.42;
      for (const sg of [-1, 1]) { const tp = block(k, L, { w: s, d: td * 0.8, x: sg * tw * 0.3, y: base, floors: tf - (sg > 0 ? Math.round(tf * 0.2) : 0), wall, roof }); acUnits(k, L, R, s * 0.6, td * 0.5, sg * tw * 0.3, 0, tp, 2); if (sg < 0) { top = tp; cx = -tw * 0.3; cw = s; cd = td * 0.8; } }
    } else {              // round glass tower
      top = round(k, L, { r: Math.min(tw, td) / 2, y: base, floors: tf, seg: 12, wall, roof }); cw = cd = Math.min(tw, td) * 0.7;
    }
    if (use === 'com' && f >= 20 && v !== 2) helipad(k, L, Math.min(cw, cd) * 0.32, cx, cz, top);
    else if (v !== 2) { acUnits(k, L, R, cw * 0.7, cd * 0.7, cx, cz, top, 4); if (use === 'res') roofTank(k, L, cx + cw * 0.3, cz - cd * 0.25, top); }
    antenna(k, L, cx - cw * 0.3, cz + cd * 0.25, top, R.range(0.2, 0.5));
  } else if (a === 1) {
    // slim tower: timber fins on the corners, terraces every few storeys, a green / solar crown
    const sw = tw * 0.82, sd = td * 0.82;
    if (v === 3) {        // twin slim towers + sky bridge
      for (const sg of [-1, 1]) { const tp = block(k, L, { w: sw * 0.46, d: sd, x: sg * sw * 0.32, y: base, floors: tf - (sg > 0 ? 3 : 0), wall, roof: L.sedum }); greenRoof(k, L, R, sw * 0.46, sd, sg * sw * 0.32, 0, tp, { trees: 1 }); top = top ?? tp; }
      k.box(sw * 0.2, 0.06, 0.16, 0, base + Math.floor(tf * 0.55) * FLOOR, 0, { side: L.glassRoof, top: L.sedum });
      return;
    }
    let yy = base, left = tf, w = sw, d = sd;
    const seg = v === 1 ? Math.max(4, Math.ceil(tf / 3)) : tf;
    while (left > 0) {
      const ff = Math.min(left, seg); left -= ff;
      yy = block(k, L, { w, d, y: yy, floors: ff, wall, roof: left > 0 ? L.sedum : roof });
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.box(0.025, ff * FLOOR, 0.025, sx * (w / 2 + 0.0125), yy - 0.028 - ff * FLOOR, sz * (d / 2 - 0.05), { side: L.wood, top: L.wood });
      if (left > 0) { planter(k, L, R, w / 2 - 0.08, d / 2 - 0.08, yy); tree(k, L, R, -w / 2 + 0.1, d / 2 - 0.1, yy, 0.25); w *= 0.86; d *= 0.86; }
    }
    if (v === 2) solarRows(k, L, w * 0.85, d * 0.8, 0, 0, yy, 0.12);
    else if (use === 'com' && f >= 20) helipad(k, L, Math.min(w, d) * 0.32, 0, 0, yy);
    else greenRoof(k, L, R, w, d, 0, 0, yy, { trees: 2 });
  } else if (a === 2) {
    const r = Math.min(tw, td) / 2;
    if (v === 0) {        // tapered curved tower with garden bands
      let yy = base; const parts = 3; let rr = r;
      for (let i = 0; i < parts; i++) {
        const ff = Math.max(2, Math.round(tf / parts)), rt = rr * 0.88;
        k.frustum(rr, rt, ff * FLOOR, 12, 0, yy, 0, { side: wall, top: false, sx: 1.15 });
        yy += ff * FLOOR;
        k.frustum(rt + 0.016, rt + 0.016, 0.035, 12, 0, yy - 0.035, 0, { side: L.leaf(R), top: false, sx: 1.15 });
        rr = rt;
      }
      k.frustum(rr + 0.01, rr + 0.01, 0.025, 12, 0, yy, 0, { side: L.trim, top: L.sedum, sx: 1.15 });
      tree(k, L, R, 0, 0, yy + 0.025, Math.min(0.5, rr)); smallTurbine(k, L, rr * 0.7, 0, yy + 0.025);
    } else if (v === 1) { // twisted: sections turned a little each
      let yy = base; const parts = 4;
      for (let i = 0; i < parts; i++) {
        const ff = Math.max(2, Math.round(tf / parts)); const s = 1 - i * 0.06;
        k.push(0, 0, i * 0.22); yy = block(k, L, { w: tw * 0.8 * s, d: td * 0.8 * s, y: yy, floors: ff, wall, roof: L.sedum }); k.pop();
      }
      k.push(0, 0, 0.66); greenRoof(k, L, R, tw * 0.6, td * 0.6, 0, 0, yy, { trees: 1 }); k.pop();
    } else if (v === 2) { // wind slot: an open storey through the middle
      const lo = Math.round(tf * 0.55);
      let yy = round(k, L, { r, y: base, floors: lo, seg: 12, sx: 1.2, wall, roof: L.sedum });
      k.frustum(r * 0.32, r * 0.32, FLOOR * 1.5, 8, 0, yy, 0, { side: L.trim, top: false });
      for (let i = 0; i < 3; i++) smallTurbine(k, L, Math.cos(i * 2.1) * r * 0.75, Math.sin(i * 2.1) * r * 0.6, yy, FLOOR * 1.3);
      yy = round(k, L, { r: r * 0.9, y: yy + FLOOR * 1.5, floors: tf - lo - 1, seg: 12, sx: 1.2, wall, roof: L.sedum });
      greenRoof(k, L, R, r * 1.2, r * 1.1, 0, 0, yy, { trees: 1 });
    } else {              // elliptic pair with a garden bridge
      for (const sg of [-1, 1]) { const t = round(k, L, { r: r * 0.5, sz: 1.4, x: sg * tw * 0.3, y: base, floors: tf - (sg > 0 ? 4 : 0), seg: 10, wall, roof: L.sedum }); tree(k, L, R, sg * tw * 0.3, 0, t, 0.3); }
      k.box(tw * 0.2, 0.05, 0.14, 0, base + Math.floor(tf * 0.45) * FLOOR, 0, { side: L.trim, top: L.sedum });
    }
  } else {
    if (v === 0) {        // City Kit res-tower: setbacks, neon edges, a crown and spire
      let yy = base, left = tf, w = tw;
      for (let i = 0; i < 3 && left > 0; i++) {
        const ff = i === 2 ? left : Math.round(left * 0.5); left -= ff;
        yy = block(k, L, { w, d: Math.min(w, td), y: yy, floors: ff, wall, roof });
        neonEdges(k, w + 0.02, Math.min(w, td) + 0.02, 0, 0, yy, n); w *= 0.8;
      }
      k.frustum(w * 0.45, w * 0.3, 0.25, 8, 0, yy, 0, { side: L.glassRoof, top: L.dark });
      antenna(k, L, 0, 0, yy + 0.25, 0.6);
    } else if (v === 1) { // round cyber tower with neon rings
      const r = Math.min(tw, td) / 2, t = round(k, L, { r, y: base, floors: tf, seg: 10, wall, roof }); antenna(k, L, -r * 0.5, 0, t, 0.35);
      for (let i = 4; i < tf; i += 6) k.frustum(r + 0.014, r + 0.014, 0.016, 10, 0, base + i * FLOOR, 0, { side: glow(n, 0.4), top: false });
      if (use === 'com') helipad(k, L, r * 0.6, 0, 0, t); else acUnits(k, L, R, r, r, 0, 0, t, 3);
    } else if (v === 2) { // twin cyber towers + glowing sky bridges
      const s = tw * 0.42;
      for (const sg of [-1, 1]) { const t = block(k, L, { w: s, d: td * 0.8, x: sg * tw * 0.29, y: base, floors: tf - (sg > 0 ? 4 : 0), wall, roof }); neonEdges(k, s + 0.02, td * 0.8 + 0.02, sg * tw * 0.29, 0, t, n); }
      for (const t of [0.35, 0.65]) k.box(tw * 0.16 + 0.02, 0.07, 0.12, 0, base + Math.floor(tf * t) * FLOOR, 0, { side: L.glassRoof });
    } else {              // needle with a holo sign down one corner
      const t = block(k, L, { w: tw * 0.7, d: td * 0.7, y: base, floors: tf, wall, roof });
      neonEdges(k, tw * 0.7 + 0.02, td * 0.7 + 0.02, 0, 0, t, n);
      signBoard(k, L, R, 0.14, Math.min(2.4, tf * FLOOR * 0.5), tw * 0.2, td * 0.35 + 0.012, base + FLOOR, 'holo');
      if (use === 'com') helipad(k, L, tw * 0.22, 0, 0, t); else antenna(k, L, 0, 0, t, 0.5);
    }
  }
}

/** Neon Age arcology on a big lot: a terraced megablock with towers rising from its terraces. */
function arcology(k, L, R, ctx, wall, roof, n) {
  const { W, D } = ctx; let w = W * 0.9, d = D * 0.9, yy = G0;
  for (let i = 0; i < 4; i++) {
    yy = block(k, L, { w, d, y: yy, floors: 3, wall, roof: i < 3 ? L.sedum : roof });
    neonEdges(k, w + 0.02, d + 0.02, 0, 0, yy, n);
    if (i < 3) for (const [sx, sz] of [[1, 1], [-1, -1]]) tree(k, L, R, sx * (w / 2 - 0.12), sz * (d / 2 - 0.12), yy, 0.3);
    w -= 0.36; d -= 0.36;
  }
  const f = Math.max(8, ctx.floors - 12);
  for (const [x, z, ff] of [[-w * 0.25, -d * 0.2, f], [w * 0.28, d * 0.18, Math.round(f * 0.7)]]) {
    const t = block(k, L, { w: w * 0.36, d: d * 0.36, x, z, y: yy, floors: ff, wall, roof });
    neonEdges(k, w * 0.36 + 0.02, d * 0.36 + 0.02, x, z, t, n);
    k.frustum(0.05, 0.02, 0.5, 4, x, t, z, { side: L.dark, top: false }); beacon(k, x, t + 0.5, z);
  }
  k.dome(Math.min(w, d) * 0.2, w * 0.25, yy, -d * 0.25, { mat: L.glassRoof, seg: 10, rings: 3, squash: 0.7 });
}

// ===============================================================================================================
// SHOPS + OFFICES
// ===============================================================================================================
function shop(k, L, R, ctx) {
  const a = L.age, y = G0;
  // a strip mall spans a wide lot; otherwise one shop per 1 × 1 plot
  if (ctx.w >= 2 && R.chance(0.4)) return stripMall(k, L, R, ctx);
  lot(k, L, ctx.w, ctx.d, a === 2 ? L.lawn : L.paving);
  plots(k, ctx, R, (R, i, j) => {
    const v = (ctx.v + i * ctx.d + j) % 4, front = L.shopFront(R), upper = a === 0 ? L.aptWall(R) : L.officeWall(R), roof = L.flat(R);
    if (a === 0) {
      if (v === 0) {      // corner shop with a flat over it
        const t1 = block(k, L, { w: 0.6, d: 0.5, z: -0.08, floors: 1, wall: front, cap: false });
        const t2 = block(k, L, { w: 0.6, d: 0.5, z: -0.08, y: t1, floors: 1, wall: upper, roof });
        signBoard(k, L, R, 0.3, 0.07, 0, 0.17 + 0.011, y + FLOOR * 0.72);
        acUnits(k, L, R, 0.4, 0.3, 0, -0.1, t2, 2);
        strip(k, L.asphalt, 0.7, 0.18, 0, 0.32, y);
      } else if (v === 1) { // diner with a pole sign and parking
        const t = block(k, L, { w: 0.5, d: 0.32, x: -0.12, z: -0.18, floors: 1, wall: front, roof });
        acUnits(k, L, R, 0.3, 0.2, -0.12, -0.18, t, 2);
        k.frustum(0.012, 0.012, 0.3, 4, 0.3, y, 0.1, { side: L.dark, top: false });
        signBoard(k, L, R, 0.2, 0.1, 0.3, 0.1, y + 0.3);
        strip(k, L.asphalt, 0.84, 0.3, 0, 0.25, y);
      } else if (v === 2) { // market hall under a gable
        const top = block(k, L, { w: 0.7, d: 0.5, z: -0.06, floors: 1, wall: front, cap: false });
        k.gable(0.7, 0.5, 0.14, 0, top, -0.06, { roof: L.roofTile(R), end: L.blank(R, '#b88a60') });
        k.box(0.3, 0.03, 0.4, 0.08, top + 0.07, -0.06, { side: L.trim, top: L.glassRoof });   // roof lantern
      } else {            // mini-mart with a canopy over the forecourt
        block(k, L, { w: 0.42, d: 0.3, x: -0.18, z: -0.22, floors: 1, wall: front, roof });
        for (const [px, pz] of [[0.04, 0.0], [0.34, 0.0], [0.04, 0.3], [0.34, 0.3]]) k.box(0.02, FLOOR * 1.1, 0.02, px, y, pz, { side: L.trim });
        k.box(0.42, 0.04, 0.42, 0.19, y + FLOOR * 1.1, 0.15, { side: surf('steel', '#c0392b'), top: L.flat(R) });
        strip(k, L.asphalt, 0.5, 0.5, 0.19, 0.15, y);
      }
    } else if (a === 1) {
      const t = block(k, L, { w: v === 1 ? 0.7 : 0.6, d: 0.42, z: -0.12, floors: v === 3 ? 2 : 1, wall: front, roof: v === 0 ? L.sedum : roof });
      if (v === 0) greenRoof(k, L, R, 0.5, 0.36, 0, -0.12, t);
      else if (v === 1) { for (let i = 0; i < 4; i++) k.wedge(0.68, 0.09, 0.002, 0.07, 0, t, -0.27 + i * 0.1, { side: L.glassRoof, roof: L.solar }); }
      else solarRows(k, L, 0.5, 0.34, 0, -0.12, t);
      // solar canopy over the EV bays
      for (const px of [-0.3, 0.3]) k.box(0.016, 0.15, 0.016, px, y, 0.3, { side: L.dark });
      k.box(0.7, 0.014, 0.2, 0, y + 0.15, 0.3, { side: L.dark, top: L.solar });
      strip(k, L.paving, 0.76, 0.24, 0, 0.3, y);
    } else if (a === 2) {
      if (v === 0 || v === 1) {   // pavilion under a green barrel (v1: a glazed one)
        const t = block(k, L, { w: 0.64, d: 0.36, z: -0.1, floors: 1, wall: front, cap: false });
        k.barrel(0.66, 0.2, 0, t, -0.1, { roof: v ? L.glassRoof : L.sedum, end: L.blank(R), squash: 0.6 });
      } else if (v === 2) {       // round kiosks on a garden plaza
        for (const [x, z] of [[-0.2, -0.16], [0.18, -0.1], [0, 0.2]]) { const t = k.frustum(0.12, 0.12, FLOOR, 8, x, y, z, { side: front, top: false }); k.dome(0.14, x, t, z, { mat: L.sedum, seg: 8, rings: 2, squash: 0.5 }); }
      } else {                    // terraced shop under grass steps
        const t1 = block(k, L, { w: 0.66, d: 0.24, z: -0.2, floors: 2, wall: front, roof: L.sedum });
        block(k, L, { w: 0.66, d: 0.2, z: 0.02, floors: 1, wall: front, roof: L.sedum });
        tree(k, L, R, 0.2, -0.2, t1, 0.3);
      }
      planter(k, L, R, -0.34, 0.36, y); planter(k, L, R, 0.34, 0.36, y);
    } else {
      const n = L.neon(R);
      if (v === 0) {      // neon kiosk market
        for (let i = 0; i < 4; i++) { const x = -0.27 + (i % 2) * 0.54 * 0.5 + (i > 1 ? 0.27 : 0), z = i % 2 ? 0.12 : -0.2; const t = k.box(0.22, 0.17, 0.2, x, y, z, { side: front, top: L.flat(R) }); k.box(0.26, 0.016, 0.07, x, t - 0.03, z + 0.12, { side: glow(L.neon(R), 0.6) }); }
      } else {            // cyber shop with big holo signs (v2 glowing capsule roof, v3 a hover pad)
        const t = block(k, L, { w: 0.62, d: 0.42, z: -0.12, floors: v === 1 ? 2 : 1, wall: front, roof });
        neonEdges(k, 0.64, 0.44, 0, -0.12, t, n);
        if (v === 2) k.barrel(0.5, 0.14, 0, t, -0.12, { roof: L.glassRoof, end: L.dark, squash: 0.6 });
        else if (v === 3) helipad(k, L, 0.12, 0, -0.12, t);
        signBoard(k, L, R, 0.36, 0.14, 0, 0.09 + 0.011, y + FLOOR * 0.7, 'holo');
      }
    }
  });
}
function stripMall(k, L, R, ctx) {
  const a = L.age, { W, D } = ctx, y = G0;
  lot(k, L, ctx.w, ctx.d, a === 2 ? L.lawn : L.paving);
  const sd = Math.min(0.42, D * 0.45), z = -D / 2 + sd / 2 + 0.012;
  const t = block(k, L, { w: W - 0.024, d: sd, z, floors: 1, wall: L.shopFront(R), roof: a === 2 ? L.sedum : L.flat(R) });
  if (a === 1) solarRows(k, L, W - 0.08, sd - 0.08, 0, z, t);
  else if (a === 3) neonEdges(k, W - 0.004, sd + 0.02, 0, z, t, L.neon(R));
  else acUnits(k, L, R, W * 0.8, sd * 0.6, 0, z, t, Math.round(W * 4));
  const n = Math.max(2, Math.round(W / 0.5));
  for (let i = 0; i < n; i++) signBoard(k, L, R, W / n * 0.6, 0.06, -W / 2 + (i + 0.5) * W / n, z + sd / 2 + 0.011, y + FLOOR * 0.74, a === 3 ? 'holo' : 'board');
  strip(k, L.asphalt, W, D - sd - 0.04, 0, (D - sd) / 2 - D / 2 + sd + 0.02 - 0.0, y);
  if (a !== 3) yardTrees(k, L, R, [[W / 2 - 0.12, D / 2 - 0.12, 0.45]], y + 0.003, W / 2, D / 2);
}

function offices(k, L, R, ctx) {
  const a = L.age, v = ctx.v, y = G0, { W, D } = ctx, f = ctx.floors;
  const wall = L.officeWall(R), roof = L.flat(R), n = a === 3 ? L.neon(R) : null;
  const bw = W * 0.84, bd = D * 0.72, z = -D * 0.06;
  let top, rw = bw, rd = bd, rx = 0, rz = z;
  if (a === 2 && v < 2) {   // curved (v0) or round (v1) white offices with garden bands
    const r = Math.min(bw, bd) / 2, sx = v ? 1 : bw / bd * 0.95;
    top = round(k, L, { r, sx: v ? 1 : sx, z, floors: f, seg: 12, wall, roof: L.sedum });
    for (let i = 3; i < f; i += 3) k.frustum(r + 0.014, r + 0.014, 0.03, 12, 0, y + i * FLOOR, z, { side: L.leaf(R), top: false, sx: v ? 1 : sx });
    greenRoof(k, L, R, r * 1.1, r * 1.1, 0, z, top, { trees: 2 });
  } else if (v === 0) {    // a plain block on a glass base
    const t1 = block(k, L, { w: bw, d: bd, z, floors: 1, wall: L.shopFront(R), cap: false });
    top = block(k, L, { w: bw, d: bd, z, y: t1, floors: f - 1, wall, roof });
  } else if (v === 1) {    // L-shape
    block(k, L, { w: bw * 0.45, d: bd, x: -bw * 0.275, z, floors: f, wall, roof });
    top = block(k, L, { w: bw * 0.55 - 0.004, d: bd * 0.5, x: bw * 0.225, z: z - bd * 0.25, floors: f - 1, wall, roof });
    rw = bw * 0.5; rd = bd * 0.45; rx = bw * 0.225; rz = z - bd * 0.25;
    if (a <= 1) greenRoof(k, L, R, bw * 0.5, bd * 0.46, bw * 0.225, z + bd * 0.25, y, { trees: 2 });
  } else if (v === 2) {    // stepped back with terraces
    const t1 = block(k, L, { w: bw, d: bd, z, floors: Math.ceil(f * 0.6), wall, roof: a >= 1 ? L.sedum : roof });
    if (a >= 1) { planter(k, L, R, -bw * 0.4, z + bd * 0.4, t1); planter(k, L, R, bw * 0.4, z + bd * 0.4, t1); }
    rw = bw * 0.7; rd = bd * 0.7; rz = z - bd * 0.15;
    top = block(k, L, { w: rw, d: rd, z: rz, y: t1, floors: Math.floor(f * 0.4), wall, roof });
  } else {                 // two blocks joined by a glazed atrium
    for (const s of [-1, 1]) block(k, L, { w: bw * 0.38, d: bd, x: s * bw * 0.31, z, floors: f - (s > 0 ? 1 : 0), wall, roof });
    top = k.box(bw * 0.24 + 0.004, (f - 1) * FLOOR, bd * 0.7, 0, y, z, { side: L.towerWall(R), top: L.glassRoof });
    rw = bw * 0.36; rx = -bw * 0.31; rd = bd; top = y + f * FLOOR + 0.028;
  }
  if (!(a === 2 && v < 2)) {
    if (a === 0) acUnits(k, L, R, rw * 0.7, rd * 0.7, rx, rz, top, 4);
    else if (a === 1) solarRows(k, L, rw * 0.85, rd * 0.8, rx, rz, top);
    else if (a === 2) { greenRoof(k, L, R, rw, rd, rx, rz, top, { trees: 1 }); smallTurbine(k, L, rx + rw * 0.3, rz - rd * 0.3, top + 0.016); }
    else { neonEdges(k, rw + 0.02, rd + 0.02, rx, rz, top, n); acUnits(k, L, R, rw * 0.5, rd * 0.5, rx, rz, top, 2); }
  }
  if (a === 3) signBoard(k, L, R, 0.12, Math.min(0.6, f * FLOOR * 0.5), bw * 0.32, z + bd / 2 + 0.012, y + FLOOR, 'holo');
  if (a <= 1) strip(k, L.asphalt, W * 0.6, D * 0.14, -W * 0.15, D / 2 - D * 0.07 - 0.0, y);
}

// ===============================================================================================================
// INDUSTRY
// ===============================================================================================================
function workshop(k, L, R, v = R.int(0, 3)) {
  const a = L.age, y = G0, wall = L.indWall(R);
  const door = surf('steel', a === 3 ? '#3a4150' : R.pick(['#6d7a86', '#a8432f', '#2f6f8a', '#d6a12c']));
  const doorOn = (x, z, w = 0.16) => k.box(w, FLOOR * 0.75, 0.012, x, y, z + 0.006, { side: door, top: door });   // roller door, proud of the wall
  if (a === 0) {
    if (v === 0 || v === 3) {   // metal shed with a gable (v3: + lean-to and a stack)
      const top = block(k, L, { w: 0.6, d: 0.44, z: -0.1, floors: 1.5, wall, cap: false });
      k.gable(0.6, 0.44, 0.1, 0, top, -0.1, { roof: surf('seam', R.pick(['#8e959b', '#6d7f8c', '#9a5b3c'])), end: L.blank(R, '#8e959b'), oh: 0.02 });
      doorOn(-0.12, 0.12); doorOn(0.12, 0.12);
      if (v === 3) { block(k, L, { w: 0.2, d: 0.3, x: 0.36 - 0.06, z: -0.12, floors: 1, wall, roof: L.flat(R) }); chimney(k, L, 0.03, 0.42, -0.36, -0.3, y, { bands: false }); }
    } else if (v === 1) {       // brick workshop + pallets
      const t = block(k, L, { w: 0.56, d: 0.4, x: -0.08, z: -0.14, floors: 1.5, wall, roof: L.flat(R) });
      acUnits(k, L, R, 0.3, 0.2, -0.08, -0.14, t, 2); doorOn(0.0, 0.06, 0.2);
    } else {                    // two small sheds
      for (const [x, z] of [[-0.2, -0.16], [0.2, -0.12]]) { const t = block(k, L, { w: 0.34, d: 0.36, x, z, floors: 1, wall, cap: false }); k.gable(0.34, 0.36, 0.08, x, t, z, { roof: surf('seam', '#7b858c'), end: L.blank(R, '#8e959b'), ridgeX: false, oh: 0.02 }); doorOn(x, z + 0.18, 0.12); }
    }
    for (let i = 0; i < 3; i++) k.box(0.06, 0.04 + 0.02 * i, 0.06, 0.3 - i * 0.08, y, 0.34, { side: L.wood, top: L.wood });   // pallets / crates
    fence(k, surf('steel', '#7c8288'), 0.86, 0.86, 0, 0, y, '-z+x-x', 0.05);
  } else if (a === 1) {
    const t = block(k, L, { w: 0.64, d: 0.46, z: -0.1, floors: 1.5, wall, roof: L.flat(R) });
    if (v === 1) solarRows(k, L, 0.58, 0.4, 0, -0.1, t, 0.12);
    else if (v === 2) { k.box(0.3, 0.1, 0.2, -0.14, t, -0.12, { side: L.indWall(R), top: L.sedum }); solarRows(k, L, 0.24, 0.36, 0.17, -0.1, t, 0.12); }
    else if (v === 3) { greenRoof(k, L, R, 0.6, 0.42, 0, -0.1, t, { trees: 1 }); }
    else for (let i = 0; i < 3; i++) k.wedge(0.6, 0.13, 0.002, 0.08, 0, t, -0.27 + i * 0.14, { side: L.glassRoof, roof: L.solar });
    doorOn(-0.15, 0.13); doorOn(0.15, 0.13);
    k.box(0.04, 0.08, 0.03, 0.36, y, 0.32, { side: L.dark, top: glow('#7dff6a', 0.4) });   // charger post
  } else if (a === 2) {
    if (v < 2) { const t = block(k, L, { w: 0.6, d: 0.42, z: -0.1, floors: 1, wall, cap: false }); k.barrel(0.62, 0.22, 0, t, -0.1, { roof: v ? L.glassRoof : L.sedum, end: L.blank(R), squash: 0.6 }); }
    else { const t = block(k, L, { w: 0.6, d: 0.42, z: -0.1, floors: 1.5, wall, roof: L.sedum }); greenRoof(k, L, R, 0.56, 0.38, 0, -0.1, t); smallTurbine(k, L, 0.2, -0.2, t + 0.016); }
    doorOn(0.1, 0.11);
    yardTrees(k, L, R, [[-0.34, 0.34, 0.45]], y);
  } else {
    const n = L.neon(R);
    const t = block(k, L, { w: 0.64, d: 0.46, z: -0.1, floors: 1.5, wall, roof: L.flat(R) });
    neonEdges(k, 0.66, 0.48, 0, -0.1, t, n);
    if (v === 1) k.barrel(0.5, 0.12, 0, t, -0.1, { roof: L.glassRoof, end: L.dark, squash: 0.7 });
    else if (v === 2) helipad(k, L, 0.14, 0.1, -0.1, t);
    else if (v === 3) { k.dome(0.14, -0.12, t, -0.1, { mat: L.glassRoof, seg: 8, rings: 2, squash: 0.7 }); acUnits(k, L, R, 0.16, 0.3, 0.18, -0.1, t, 2, 0.06); }
    else acUnits(k, L, R, 0.4, 0.3, 0, -0.1, t, 3, 0.06);
    doorOn(-0.15, 0.13); doorOn(0.15, 0.13);
    k.box(0.3, 0.012, 0.02, 0, y + FLOOR * 0.85, 0.14, { side: glow(n, 0.5) });
  }
}

function factory(k, L, R, ctx) {
  const a = L.age, v = ctx.v, y = G0, { W, D } = ctx, wall = L.indWall(R);
  const hw = W * [0.72, 0.6, 0.78, 0.66][v], hd = D * [0.62, 0.62, 0.5, 0.66][v], hz = -D * 0.12, hx = Math.max(-W * 0.1, -(W / 2 - hw / 2 - 0.012));
  if (v === 1) { const aw = W * 0.2, ax = W / 2 - aw / 2 - 0.012; const t = block(k, L, { w: aw, d: D * 0.22, x: ax, z: D * 0.12, floors: 3, wall: L.officeWall(R), roof: a === 2 ? L.sedum : L.flat(R) }); acUnits(k, L, R, aw * 0.6, D * 0.14, ax, D * 0.12, t, 1, 0.05); }
  const f = Math.max(1.5, Math.min(ctx.floors, 3));
  const top = block(k, L, { w: hw, d: hd, x: hx, z: hz, floors: f, wall, roof: a === 2 ? L.sedum : L.flat(R) });
  // sawtooth roof (glazed faces toward +z): Today's classic, solar faced in Smart, glowing in Green / Neon
  const teeth = Math.max(2, Math.floor(hd / 0.16));
  if (v !== 3) for (let i = 0; i < teeth; i++) {
    const zz = hz - hd / 2 + (i + 0.5) * (hd / teeth);
    const roofM = a === 1 ? L.solar : a === 0 ? surf('seam', '#7d868d') : a === 2 ? L.sedum : surf('seam', '#4b5262');
    k.wedge(hw - 0.04, hd / teeth - 0.004, 0.09, 0.003, hx, top, zz, { side: a >= 2 ? L.glassRoof : glazing('#8fb0c4', '#ffe2a6', 0.5), roof: roofM });
  } else if (a === 1) solarRows(k, L, hw - 0.08, hd - 0.08, hx, hz, top);
  else acUnits(k, L, R, hw * 0.8, hd * 0.8, hx, hz, top, 5);
  // loading docks
  const docks = Math.max(2, Math.round(hw / 0.3)), door = surf('steel', '#5f6a74');
  for (let i = 0; i < docks; i++) k.box(0.13, FLOOR * 0.7, 0.012, hx - hw / 2 + (i + 0.5) * hw / docks, y, hz + hd / 2 + 0.006, { side: door, top: door });
  strip(k, a === 2 ? L.paving : L.asphalt, W * 0.86, D / 2 - (hz + hd / 2) - 0.1, 0, (hz + hd / 2 + D / 2 - 0.06) / 2 + 0.0, y);
  // the side yard: stacks + tanks (Today, Smart), turbines + trees (Green), glowing vents (Neon)
  const sx = W / 2 - 0.06 - Math.max(0.12, W * 0.08);
  if (a === 0) { chimney(k, L, 0.05, Math.max(0.9, f * FLOOR * 2.6), sx, -D / 2 + 0.2, y, { mat: R.chance(0.5) ? surf('tiles', '#8a4a3a') : surf('conc', '#c9c6be') }); tank(k, L, 0.09, 0.22, sx, -D / 2 + 0.5, y); }
  else if (a === 1) { tank(k, L, 0.08, 0.2, sx, -D / 2 + 0.2, y, surf('steel', '#e4e6e2')); tank(k, L, 0.08, 0.2, sx, -D / 2 + 0.42, y, surf('steel', '#e4e6e2')); }
  else if (a === 2) { for (let i = 0; i < 2; i++) smallTurbine(k, L, hx + (i - 0.5) * hw * 0.5, hz - hd * 0.3, top + (v !== 3 ? 0.09 : 0), 0.22); yardTrees(k, L, R, [[sx, -D / 2 + 0.2, 0.5]], y, W / 2, D / 2); }
  else { const n = L.neon(R); neonEdges(k, hw + 0.02, hd + 0.02, hx, hz, top, n); for (let i = 0; i < 2; i++) { k.frustum(0.05, 0.05, 0.5, 8, sx, y, -D / 2 + 0.16 + i * 0.22, { side: L.dark, top: glow(n, 0.6) }); } }
}

function heavy(k, L, R, ctx) {
  const a = L.age, v = ctx.v, y = G0, { W, D } = ctx;
  if (a === 0) {          // heavy industry: a big hall, tall stacks, silos, a conveyor
    const wall = L.indWall(R), hw = W * 0.56, hd = D * 0.55, hx = -W * 0.14, hz = -D * 0.12;
    const t = block(k, L, { w: hw, d: hd, x: hx, z: hz, floors: R.int(3, 4), wall, cap: false });
    k.gable(hw, hd, 0.16, hx, t, hz, { roof: surf('seam', '#7a6a5e'), end: L.blank(R, '#8a8f94'), oh: 0.02 });
    const nStacks = 1 + (v % 3);
    for (let i = 0; i < nStacks; i++) chimney(k, L, 0.07, R.range(1.6, 2.4), hx - hw / 2 + 0.12 + i * 0.2, -D / 2 + 0.16, y);
    const sx = W / 2 - 0.2;
    for (let i = 0; i < 3; i++) tank(k, L, 0.1, R.range(0.35, 0.6), sx, -D / 2 + 0.2 + i * 0.24, y, surf('steel', R.pick(['#a8a49a', '#8e959b'])));
    k.rod([hx + hw / 2, t - 0.1, hz], [sx, y + 0.5, -D / 2 + 0.44], 0.03, L.dark);   // conveyor
    if (v % 2) { for (let i = 0; i < 3; i++) k.blob(0.14, -W * 0.25 + i * 0.22, y + 0.06, D / 2 - 0.22, { mat: surf('flat', '#3a3530'), squash: 0.6 }); }   // ore heaps
    else strip(k, L.asphalt, W * 0.8, D * 0.25, 0, D / 2 - D * 0.125 - 0.06, y);
  } else if (a === 1) {   // data center: low white halls, chiller rows, a solar field
    const wall = L.indWall(R), rows = v === 1 ? 1 : Math.max(1, Math.round(D / (v === 3 ? 0.9 : 1.2)));
    for (let r = 0; r < rows; r++) {
      const hz = -D / 2 + (r + 0.5) * (D / rows), hd = D / rows * (v === 1 ? 0.75 : 0.6);
      const t = block(k, L, { w: W * 0.6, d: hd, x: -W * 0.15, z: hz, floors: v === 1 ? 4 : 2, wall, roof: L.flat(R) });
      if (v === 3) solarRows(k, L, W * 0.55, hd * 0.8, -W * 0.15, hz, t, 0.12); else acUnits(k, L, R, W * 0.55, hd * 0.8, -W * 0.15, hz, t, Math.round(W * 6), 0.09);
    }
    if (v === 0 || v === 3) solarRows(k, L, W * 0.22, D * 0.86, W * 0.33, 0, y);
    else if (v === 1) { const cr = Math.min(0.16, W * 0.1); for (let i = 0; i < 2; i++) k.frustum(cr, cr * 0.75, 0.42, 10, W / 2 - cr - 0.02, y, -D / 4 + i * D / 2, { side: surf('conc', '#d0d2cc'), top: surf('flat', '#3a3c3e') }); }
    else for (let i = 0; i < 4; i++) k.box(W * 0.18, 0.1, D * 0.16, W * 0.29, y, -D / 2 + D * 0.12 + i * D * 0.22, { side: surf('steel', '#e4e6e2'), top: surf('hvac', '#c4c9cd') });   // battery yard
    fence(k, surf('steel', '#7c8288'), W - 0.14, D - 0.14, 0, 0, y, '-z+z+x-x', 0.05);
  } else if (a === 2) {   // vertical farm: a glazed tower of planted floors, glowing pink at night
    const farm = glazing('#79b48a', '#ff7fd8', 0.85), r = Math.min(W, D) * 0.3;
    const f = Math.max(6, ctx.floors);
    const t = v % 2 ? round(k, L, { r, floors: f, seg: 10, wall: farm, roof: L.sedum, sz: 1.2 }) : block(k, L, { w: r * 2, d: r * 2.2, floors: f, wall: farm, roof: L.sedum });
    for (let i = 3; i < f; i += 3) k.frustum(r * 1.1 + 0.02, r * 1.1 + 0.02, 0.03, 10, 0, y + i * FLOOR, 0, { side: L.leaf(R), top: false, sz: 1.15 });
    greenRoof(k, L, R, r * 1.4, r * 1.4, 0, 0, t, { trees: 1 });
    for (let i = 0; i < 2; i++) k.box(W * 0.8, 0.02, D * 0.12, 0, y, -D / 2 + D * 0.06 + 0.01 + i * D * 0.16, { side: L.curb, top: surf('crops', '#7ab84f') });
    for (const sx of [-1, 1]) k.box(W * 0.2, 0.18, D * 0.3, sx * W * 0.32, y, D * 0.22, { side: L.glassRoof, top: L.glassRoof });   // greenhouses
  } else {                // Neon: data fab with glowing cooling towers
    const n = L.neon(R), wall = L.indWall(R);
    const t = block(k, L, { w: W * 0.6, d: D * 0.62, x: -W * 0.14, z: -D * 0.1, floors: 3 + v, wall, roof: L.flat(R) });
    neonEdges(k, W * 0.6 + 0.02, D * 0.62 + 0.02, -W * 0.14, -D * 0.1, t, n);
    acUnits(k, L, R, W * 0.5, D * 0.5, -W * 0.14, -D * 0.1, t, 6, 0.08);
    const cr = Math.min(0.2, D * 0.22 / (1 + (v % 3)) * 2, W * 0.16);
    const nt = 1 + (v % 3); for (let i = 0; i < nt; i++) { const cz = -D / 2 + D * (0.5 / nt) + i * D / nt, cx = W / 2 - cr - 0.01; k.frustum(cr, cr * 0.7, 0.5, 10, cx, y, cz, { side: surf('conc', '#7d8590'), top: false }); k.frustum(cr * 0.7, cr * 0.85, 0.2, 10, cx, y + 0.5, cz, { side: surf('conc', '#7d8590'), top: glow(n, 0.5) }); }
    signBoard(k, L, R, 0.4, 0.14, -W * 0.14, -D * 0.1 + D * 0.31 + 0.012, y + FLOOR * 1.5, 'holo');
  }
}

// ===============================================================================================================
/** The zoned dispatcher: kind res | com | ind, density 1..3. */
export function zoned(k, L, R, ctx) {
  const { kind, density } = ctx;
  if (kind === 'res') {
    if (density === 1) { lot(k, L, ctx.w, ctx.d, L.lawn); return plots(k, ctx, R, (r, i, j) => house(k, L, r, (ctx.v + i * ctx.d + j) % 4)); }
    lot(k, L, ctx.w, ctx.d, L.age === 3 ? L.paving : L.lawn);
    return density === 2 ? apartments(k, L, R, ctx) : tower(k, L, R, ctx, 'res');
  }
  if (kind === 'com') {
    if (density === 1) return shop(k, L, R, ctx);
    lot(k, L, ctx.w, ctx.d, L.paving);
    return density === 2 ? offices(k, L, R, ctx) : tower(k, L, R, ctx, 'com');
  }
  lot(k, L, ctx.w, ctx.d, L.age === 2 ? L.lawn : surf('paving', '#8f8f8a'));
  if (density === 1) return plots(k, ctx, R, (r, i, j) => workshop(k, L, r, (ctx.v + i * ctx.d + j) % 4));
  return density === 2 ? factory(k, L, R, ctx) : heavy(k, L, R, ctx);
}

export { MARGIN };

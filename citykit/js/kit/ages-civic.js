// Ages (Railbloom) — placed civic buildings, each with a look per age (walls, roofs and dressing from ages-looks.js,
// plus an age's own touches: Today's chimneys and pitched roofs, Smart solar and timber, Green sedum and curves, Neon
// edges, holo signs and glowing glazing). Lot coordinates as in ages-zoned.js: centre origin, front toward +z, all
// inside the 0.06 margin. A water-side building (water_pump, power_hydro) has its water side toward −z.
import { Kit, G0, FLOOR } from './ages-shapes.js';
import { surf, glow, glazing, facadeMat, STYLES } from './ages-paint.js';
import {
  lot, block, round, acUnits, solarRows, greenRoof, tree, treeR, helipad, chimney, beacon, tank, neonEdges, signBoard,
  fence, pool, strip, planter, smallTurbine, roofTank, antenna, lampPost,
} from './ages-looks.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function trees(k, L, R, ctx, spots, y = G0) {
  for (const [x, z, s0] of spots) { const s = s0 ?? R.range(0.45, 0.7), r = treeR(s); tree(k, L, R, clamp(x, -ctx.W / 2 + r, ctx.W / 2 - r), clamp(z, -ctx.D / 2 + r, ctx.D / 2 - r), y, s); }
}
/** The age's roof treatment over a w × d roof at y (AC / solar / garden / neon). */
function roofOf(k, L, R, w, d, x, z, y, { n = 3 } = {}) {
  if (L.age === 0) acUnits(k, L, R, w * 0.7, d * 0.7, x, z, y, n);
  else if (L.age === 1) solarRows(k, L, w * 0.85, d * 0.8, x, z, y);
  else if (L.age === 2) { greenRoof(k, L, R, w, d, x, z, y, { trees: 1 }); smallTurbine(k, L, x + w * 0.3, z - d * 0.3, y + 0.016); }
  else { neonEdges(k, w + 0.02, d + 0.02, x, z, y, L.neon(R)); acUnits(k, L, R, w * 0.5, d * 0.5, x, z, y, 2); }
}
/** A roof that suits the age for a hall (flat in Today / Neon, sedum in Green, flat + solar in Smart). */
const hallRoof = (L, R) => L.age === 2 ? L.sedum : L.flat(R);
/** A medical plus (a generic sign, not any organisation's emblem): two glowing bars on a panel facing +z. */
function plusSign(k, L, x, y, z, s = 0.12, color = '#2fd3b0') {
  k.box(s, s, 0.012, x, y, z + 0.006, { side: surf('steel', '#f4f6f4'), skip: '-z' });
  const g = glow(color, 0.5);
  k.box(s * 0.7, s * 0.2, 0.01, x, y + s * 0.4, z + 0.017, { side: g, skip: '-z' });
  k.box(s * 0.2, s * 0.25, 0.01, x, y + s * 0.15, z + 0.017, { side: g, skip: '-z' });
  k.box(s * 0.2, s * 0.25, 0.01, x, y + s * 0.6, z + 0.017, { side: g, skip: '-z' });
}

// ---------------------------------------------------------------------------------------------------------------
const CIVIC = {
  townhall(k, L, R, ctx) {
    const a = L.age, v = ctx.v, { W, D } = ctx, y = G0, f = ctx.floors;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const bw = W * (v >= 2 ? 0.52 : 0.78), bd = D * 0.46, bz = -D * 0.16, wall = L.civicWall(R);
    if (v >= 2) for (const s of [-1, 1]) { const ww = W * 0.2, x = s * (W / 2 - ww / 2 - 0.012), z = bz - bd * 0.1; const t = block(k, L, { w: ww, d: bd * 0.8, x, z, floors: Math.max(1, f - 1), wall, cap: a !== 0, roof: hallRoof(L, R) }); if (a === 0) k.hip(ww, bd * 0.8, 0.1, x, t, z, { roof: surf('slate', '#59606a'), oh: 0.01 }); else roofOf(k, L, R, ww, bd * 0.8, x, z, t, { n: 1 }); }
    if (a === 0) {
      const t = block(k, L, { w: bw, d: bd, z: bz, floors: f, wall, roof: L.flat(R) });
      // portico: columns + a pediment
      const pw = bw * 0.44, fz = bz + bd / 2;
      for (let i = 0; i < 6; i++) k.frustum(0.022, 0.02, f * FLOOR - 0.01, 6, -pw / 2 + 0.03 + i * (pw - 0.06) / 5, y, fz + 0.1, { side: surf('conc', '#e9e2d2'), top: false });
      k.box(pw, 0.03, 0.15, 0, y + f * FLOOR - 0.01, fz + 0.07, { side: surf('conc', '#e9e2d2'), top: false });
      k.gable(pw, 0.15, 0.1, 0, y + f * FLOOR + 0.02, fz + 0.07, { roof: surf('slate', '#6b7078'), end: surf('conc', '#e9e2d2'), ridgeX: false, oh: 0.01 });
      k.box(pw + 0.04, 0.03, 0.2, 0, y, fz + 0.09, { side: L.curb, top: surf('paving', '#cfc8b8') });   // steps
      if (v % 2 === 0) {   // drum + dome (v odd: a clock tower)
        const dt = k.frustum(0.2, 0.2, 0.2, 10, 0, t, bz, { side: wall, top: false });
        k.dome(0.21, 0, dt, bz, { mat: surf('seam', '#5f9e8a'), seg: 10, rings: 3 });
        k.frustum(0.015, 0.004, 0.12, 4, 0, dt + 0.2, bz, { side: surf('seam', '#c9a64a'), top: false });
      } else {             // clock tower
        const tt = block(k, L, { w: 0.24, d: 0.24, z: bz - 0.04, y: t, floors: 3, wall, cap: false });
        for (const s of ['+z', '+x']) { const cm = surf('clock'); if (s === '+z') k.face(cm, [[-0.08, tt - 0.25, bz + 0.081], [0.08, tt - 0.25, bz + 0.081], [0.08, tt - 0.09, bz + 0.081], [-0.08, tt - 0.09, bz + 0.081]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1]); else k.face(cm, [[0.121, tt - 0.25, bz - 0.12], [0.121, tt - 0.25, bz + 0.04], [0.121, tt - 0.09, bz + 0.04], [0.121, tt - 0.09, bz - 0.12]].map(p => [p[0], p[1], p[2]]), [[1, 0], [0, 0], [0, 1], [1, 1]], [1, 0, 0]); }
        k.hip(0.24, 0.24, 0.2, 0, tt, bz - 0.04, { roof: surf('slate', '#4f555d'), oh: 0.015 });
      }
      acUnits(k, L, R, bw * 0.3, bd * 0.5, bw * 0.32, bz, t, 2);
      k.frustum(0.008, 0.008, 0.5, 4, bw * 0.45, y, D * 0.38, { side: L.trim, top: false });   // flagpole
      k.box(0.004, 0.06, 0.09, bw * 0.45, y + 0.42, D * 0.38 + 0.05, { side: surf('steel', R.pick(['#2f6fb0', '#2a8c6a', '#c0392b'])) });
    } else if (a === 1) {
      const t = block(k, L, { w: bw, d: bd, z: bz, floors: f, wall, roof: L.flat(R) });
      const ax = v % 2 ? bw * 0.3 : 0;
      k.box(bw * 0.3, (f + 1) * FLOOR, bd * 0.5, ax, y, bz + bd * 0.3, { side: L.towerWall(R), top: L.glassRoof });   // glass atrium proud of the front
      if (v % 2) { const tt = block(k, L, { w: 0.16, d: 0.14, x: -bw * 0.3, z: bz - bd / 2 + 0.09, y: t, floors: 3, wall, roof: L.solar }); beacon(k, -bw * 0.3, tt, bz - bd / 2 + 0.09, '#ffd18a'); }
      solarRows(k, L, bw * 0.3, bd * (v % 2 ? 0.45 : 0.8), -bw * 0.3, bz + (v % 2 ? bd * 0.17 : 0), t); greenRoof(k, L, R, bw * 0.28, bd * 0.8, bw * 0.31, bz, t);
    } else if (a === 2) {
      const r = bw / 2, t = round(k, L, { r, sz: bd / bw * 1.3, z: bz, floors: f, seg: 14, wall, roof: L.sedum });
      if (v % 2 === 0) k.dome(r * 0.45, 0, t, bz, { mat: L.glassRoof, seg: 10, rings: 3, squash: 0.7 }); else greenRoof(k, L, R, r * 0.8, r * 0.5, 0, bz, t, { trees: 2 });
      for (let i = 0; i < 4; i++) tree(k, L, R, Math.cos(i * 1.57 + 0.78) * r * 0.75, bz + Math.sin(i * 1.57 + 0.78) * r * 0.4, t, 0.3);
    } else {
      const n = L.neon(R), t = block(k, L, { w: bw, d: bd, z: bz, floors: f, wall, roof: L.flat(R) });
      neonEdges(k, bw + 0.02, bd + 0.02, 0, bz, t, n);
      if (v % 2 === 0) { k.dome(0.3, 0, t, bz, { mat: L.glassRoof, seg: 12, rings: 3, squash: 0.8 }); k.frustum(0.025, 0.006, 1.0, 6, 0, t + 0.24, bz, { side: glow(n, 0.5), top: false }); beacon(k, 0, t + 1.24, bz); }
      else for (const s of [-1, 1]) { k.frustum(0.05, 0.02, 1.3, 6, s * bw * 0.3, t, bz, { side: L.dark, top: false }); k.frustum(0.03, 0.03, 0.02, 6, s * bw * 0.3, t + 0.9, bz, { side: glow(n, 0.5), top: false }); beacon(k, s * bw * 0.3, t + 1.3, bz); }
      signBoard(k, L, R, 0.5, 0.12, 0, bz + bd / 2 + 0.012, y + FLOOR * 1.2, 'holo');
    }
    // the civic square in front: lawns + trees + a fountain
    for (const s of [-1, 1]) k.box(W * 0.28, 0.008, D * 0.2, s * W * 0.3, y, D * 0.3, { side: L.curb, top: L.lawn });
    trees(k, L, R, ctx, [[-W * 0.3, D * 0.3, 0.6], [W * 0.3, D * 0.3, 0.55]], y + 0.008);
    pool(k, L, 0.24, 0.24, 0, D * 0.33, y, L.water);
  },

  power_coal(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, surf('paving', '#7d7b76'));
    const t = block(k, L, { w: W * 0.42, d: D * 0.34, x: -W * 0.22, z: -D * 0.2, floors: 6, wall: L.indWall(R), roof: L.flat(R) });
    block(k, L, { w: W * 0.24, d: D * 0.22, x: W * 0.12, z: -D * 0.26, floors: 3, wall: L.indWall(R), roof: L.flat(R) });
    const v = ctx.v; for (let i = 0; i < 1 + (v >> 1); i++) chimney(k, L, 0.1, 3.0 - i * 0.4, -W * 0.36 + i * 0.32, -D * 0.43, y);
    // cooling tower: a waisted shell, open (dark) top
    const cx = W * 0.3, cz = D * 0.14, cm = surf('conc', '#c2c0ba');
    const t1 = k.frustum(0.5, 0.32, 0.8, 14, cx, y, cz, { side: cm, top: false });
    k.frustum(0.32, 0.37, 0.3, 14, cx, t1, cz, { side: cm, top: surf('flat', '#3a3c3e') });
    if (v % 2) { const t2 = k.frustum(0.36, 0.23, 0.6, 12, cx, y, D * 0.42 - 0.38, { side: cm, top: false }); k.frustum(0.23, 0.27, 0.22, 12, cx, t2, D * 0.42 - 0.38, { side: cm, top: surf('flat', '#3a3c3e') }); }
    for (let i = 0; i < 4; i++) k.blob(0.16, -W * 0.36 + i * 0.22, y + 0.06, D * 0.34, { mat: surf('flat', '#26262a'), squash: 0.55 });   // coal heaps
    k.rod([-W * 0.36, y + 0.15, D * 0.3], [-W * 0.22, t - 0.1, -D * 0.04], 0.03, L.dark);
    if (a === 1) { for (let i = 0; i < 3; i++) tank(k, L, 0.09, 0.4, W * 0.05 + i * 0.22, D * 0.02 - 0.05, y, surf('steel', '#e4e6e2')); solarRows(k, L, W * 0.36, D * 0.28, -W * 0.22, -D * 0.2, t); }
    else acUnits(k, L, R, W * 0.3, D * 0.2, -W * 0.22, -D * 0.2, t, 4);
    for (let i = 0; i < 3; i++) k.box(0.12, 0.14, 0.1, -W * 0.08 + i * 0.18 - (v % 2) * 0.3, y, D * 0.42, { side: L.steel, top: L.dark });   // transformers
  },

  power_gas(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, a === 2 ? L.lawn : surf('paving', '#8a8984'));
    const hw = W * 0.6, hd = D * 0.36, hz = -D * 0.2;
    const t = block(k, L, { w: hw, d: hd, x: -W * 0.12, z: hz, floors: 3, wall: L.indWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, hw, hd, -W * 0.12, hz, t);
    const v = ctx.v; for (let i = 0; i < 1 + (v % 3); i++) k.frustum(0.05, 0.045, a === 2 ? 1.0 : 1.4, 8, -W * 0.36 + i * 0.22, y, -D * 0.43, { side: surf('steel', a === 2 ? '#eef0ea' : '#a9adb0'), top: surf('flat', '#2a2a2a') });
    const nt = v >= 2 ? 3 : 2, tr = v >= 2 ? 0.11 : 0.16;
    for (let i = 0; i < nt; i++) tank(k, L, tr, v >= 2 ? 0.3 : 0.12, W * 0.32, -D * 0.28 + i * (nt === 3 ? 0.26 : 0.4), y, surf('steel', a === 2 ? '#dfe8e0' : '#e8e6de'), 10);
    for (let i = 0; i < 4; i++) k.box(0.1, 0.12, 0.09, -W * 0.36 + i * 0.16, y, D * 0.3, { side: L.steel, top: L.dark });
    fence(k, surf('steel', '#7c8288'), W, D, 0, 0, y, '+z+x-x', 0.05);
  },

  power_wind(k, L, R, ctx, extras) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const v = ctx.v, Rb = Math.min(W, D) / 2 - 0.02, H = Math.max(0.95, Rb * 2.3) * [1, 1.12, 0.92, 1.05][v] * [1, 1.08, 1.04, 1.12][a], zHub = 0.06;
    const white = surf('steel', a === 3 ? '#d8dee8' : '#eef0ee');
    k.frustum(0.05, 0.026, H, 8, 0, y, 0, { side: white, top: false });
    if ((v + a) % 2) k.box(0.06, 0.06, 0.14, 0, y + H - 0.03, -0.01, { side: white, top: white });   // nacelle (box or round)
    else { k.push(0, -0.01, 0); k.frustum(0.034, 0.034, 0.07, 8, 0, y + H - 0.035, 0, { side: white, top: white }); k.pop(); }
    if (v >= 2 && a !== 3) for (const t of [0.1, 0.16]) k.frustum(0.05 - 0.024 * t + 0.003, 0.05 - 0.024 * (t + 0.04) + 0.003, H * 0.04, 8, 0, y + H * t, 0, { side: surf('steel', '#c0392b'), top: false });
    beacon(k, 0, y + H + 0.03, -0.05, '#ff3030', 0.02);   // aviation light on the nacelle
    if (a === 2) k.frustum(0.054, 0.05, 0.08, 8, 0, y + 0.06, 0, { side: L.leaf(R), top: false });
    if (a === 3) k.frustum(0.045, 0.043, 0.016, 8, 0, y + H * 0.5, 0, { side: glow(L.neon(R), 0.4), top: false });
    k.box(0.1, 0.07, 0.08, [0.16, -0.16, 0.16, -0.16][v], y, [0.16, 0.16, -0.18, -0.18][v], { side: L.steel, top: L.dark });
    // the rotor: its own kit, pivot at the hub, spinning about its local z
    const rk = new Kit();
    rk.box(0.05, 0.05, 0.06, 0, -0.025, 0.012, { side: white, top: white });   // the hub
    const blades = a === 1 ? 3 : 3, tipGlow = a === 3 ? glow('#ff3030', 0.6) : null;
    for (let i = 0; i < blades; i++) {
      const th = i * Math.PI * 2 / blades + 0.3, c = Math.cos(th), s = Math.sin(th), px = -s, py = c;
      const at = (r, wd, zz) => [c * r + px * wd, s * r + py * wd, zz];
      const root = 0.03, tip = 0.008, L0 = 0.025, L1 = Rb;
      const pts = [at(L0, -root / 2, 0.004), at(L1, -tip / 2, 0.004), at(L1, tip / 2, 0.004), at(L0, root / 2, 0.004)];
      const back = pts.map(p => [p[0], p[1], -0.004]);
      rk.face(white, pts, [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 0, 1]);
      rk.face(white, back, [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 0, -1]);
      rk.face(white, [pts[0], pts[1], back[1], back[0]], [[0, 0], [1, 0], [1, 0.02], [0, 0.02]], [-px, -py, 0]);
      rk.face(white, [pts[3], pts[2], back[2], back[3]], [[0, 0], [1, 0], [1, 0.02], [0, 0.02]], [px, py, 0]);
      if (tipGlow) { const tp = at(L1 - 0.02, 0, 0); rk.box(0.014, 0.014, 0.012, tp[0], tp[1] - 0.007, 0, { side: tipGlow }); }
    }
    const rotor = rk.toGroup('rotor');
    rotor.position.set(0, y + H, zHub);
    rotor.userData.pivot = [0, y + H, zHub]; rotor.userData.axis = [0, 0, 1];
    extras.push(rotor);
  },

  power_solar(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, a === 0 ? surf('flat', '#8d8a80') : a === 3 ? L.paving : L.lawn);
    const v = ctx.v, rows = Math.max(2, Math.floor((D - 0.3) / [0.24, 0.2, 0.3, 0.26][v]));
    if (v % 2) strip(k, L.paving, 0.08, D - 0.02, -W * 0.2, 0, y + 0.0);
    for (let i = 0; i < rows; i++) {
      const z = -D / 2 + 0.12 + i * ((D - 0.32) / rows) + 0.1;
      if (a === 2) { k.box(W * 0.9, 0.012, 0.18, 0, y, z, { side: L.curb, top: surf('crops', '#7ab84f') }); for (const px of [-W * 0.4, 0, W * 0.4]) k.box(0.012, 0.12, 0.012, px, y, z, { side: L.dark }); k.wedge(W * 0.86, 0.16, 0.14, 0.12, 0, y, z, { side: L.dark, roof: L.solar }); }
      else if (a === 1) { for (const px of [-W * 0.3, W * 0.3]) k.box(0.014, 0.07, 0.014, px, y, z, { side: L.dark }); k.wedge(W * 0.88, 0.17, 0.09, 0.06, 0, y, z, { side: L.dark, roof: L.solar }); }
      else k.wedge(W * 0.88, 0.17, 0.06, 0.015, 0, y, z, { side: L.dark, roof: L.solar });
      if (a === 3) k.box(W * 0.88, 0.006, 0.008, 0, y + 0.06, z - 0.085, { side: glow(L.neon(R), 0.4) });
    }
    k.box(0.16, 0.12, 0.1, W / 2 - 0.12, y, D / 2 - 0.08, { side: L.steel, top: L.dark });
    lampPost(k, L, R, W / 2 - 0.26, D / 2 - 0.06, y, 0.2);
    fence(k, surf('steel', '#7c8288'), W, D, 0, 0, y, '+z-z+x-x', 0.04);
  },

  power_hydro(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, cm = surf('conc', a === 2 ? '#d8dcd4' : '#b9b7af');
    const dz = -D * 0.12, dd = 0.22, dh = 0.75;
    lot(k, L, ctx.w, ctx.d, surf('paving', '#8d8d88'));
    k.box(W, 0.6, D / 2 + dz - dd / 2, 0, y, (-D / 2 + dz - dd / 2) / 2, { side: cm, top: L.water, skip: '+z' });   // the reservoir behind (−z)
    k.box(W, dh, dd, 0, y, dz, { side: cm, top: L.paving });   // the dam wall + its road
    k.box(W, 0.02, 0.02, 0, y + dh, dz + dd / 2 - 0.01, { side: L.trim, top: L.trim });
    // spillway steps + tailwater
    const v = ctx.v, sp = v % 2 ? 1 : -1;
    for (let i = 0; i < 4; i++) k.box(W * 0.3, dh * (1 - (i + 1) / 5), 0.06, sp * W * 0.28, y, dz + dd / 2 + 0.03 + i * 0.06, { side: cm, top: surf('water', '#8fc8df') });
    k.box(W * 0.3, 0.01, D / 2 - (dz + dd / 2 + 0.24), sp * W * 0.28, y, (dz + dd / 2 + 0.24 + D / 2) / 2, { side: cm, top: L.water });
    const pw = W * (v >= 2 ? 0.48 : 0.36), t = block(k, L, { w: pw, d: 0.3, x: -sp * W * 0.22, z: dz + dd / 2 + 0.16, floors: v >= 2 ? 3 : 2, wall: L.indWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, pw, 0.3, -sp * W * 0.22, dz + dd / 2 + 0.16, t, { n: 2 });
    if (a === 2) for (let i = 0; i < 4; i++) k.box(0.05, dh * 0.8, 0.012, sp * W * 0.05 - sp * i * 0.12, y + 0.05, dz + dd / 2 + 0.006, { side: L.leaf(R), skip: '-z' });
    if (a === 3) { k.box(W - 0.02, 0.012, 0.012, 0, y + dh + 0.02, dz + dd / 2 - 0.006, { side: glow(L.neon(R), 0.4) }); }
    for (let i = 0; i < 3; i++) k.box(0.06, 0.12, 0.06, W * 0.02 + i * 0.13, y + dh, dz - 0.04, { side: L.steel, top: L.dark });   // intake gates
  },

  power_fusion(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, n = a === 3 ? L.neon(R) : '#7fe8ff';
    lot(k, L, ctx.w, ctx.d, a === 2 ? L.lawn : L.paving);
    const r = Math.min(W, D) * 0.28, cz = -D * 0.08;
    const t = k.frustum(r, r, 0.35, 16, 0, y, cz, { side: L.civicWall(R), top: false });
    k.frustum(r + 0.03, r + 0.03, 0.04, 16, 0, y + 0.2, cz, { side: glow(n, 0.5), top: false });   // the reactor ring
    k.dome(r, 0, t, cz, { mat: a === 3 ? L.glassRoof : surf('steel', '#eef2f2'), seg: 16, rings: 4, squash: 0.75 });
    k.frustum(0.05, 0.05, 0.04, 8, 0, t + r * 0.75 - 0.005, cz, { side: glow(n, 0.6), top: glow(n, 0.6) });
    const v = ctx.v; for (const s of v % 2 ? [-1] : [-1, 1]) { const tt = block(k, L, { w: W * 0.2, d: D * 0.36, x: s * (W / 2 - W * 0.11), z: cz, floors: 3, wall: L.indWall(R), roof: hallRoof(L, R) }); roofOf(k, L, R, W * 0.2, D * 0.36, s * (W / 2 - W * 0.11), cz, tt, { n: 2 }); }
    for (let i = 0; i < (v >= 2 ? 2 : 3); i++) { const cx = (v >= 2 ? -W * 0.15 : -W * 0.3) + i * W * 0.3; k.frustum(0.17, 0.12, 0.4, 10, cx, y, D * 0.36, { side: surf('conc', '#d0d2cc'), top: a === 3 ? glow(n, 0.5) : surf('flat', '#3a3c3e') }); }
    if (a === 2) trees(k, L, R, ctx, [[-W / 2, D / 2, 0.5], [W / 2, -D / 2, 0.55]]);
  },

  water_pump(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const wall = a === 0 ? facadeMat({ pattern: 'brick', wall: '#9c4a35', win: 'arch', bay: 0.14 }) : L.indWall(R);
    const t = block(k, L, { w: W * 0.55, d: D * 0.42, x: W * 0.12, z: D * 0.12, floors: 1.5, wall, cap: a !== 0, roof: hallRoof(L, R) });
    if (a === 0) k.gable(W * 0.55, D * 0.42, 0.1, W * 0.12, t, D * 0.12, { roof: surf('slate', '#59606a'), end: L.blank(R, '#9c4a35') });
    else roofOf(k, L, R, W * 0.55, D * 0.42, W * 0.12, D * 0.12, t, { n: 1 });
    // intake pipes out over the water (−z)
    for (const px of [[0.01], [-0.06, 0.08], [-0.1, 0.01, 0.12], [-0.06, 0.08]][ctx.v]) k.rod([W * 0.1 + px, y + 0.06, D * 0.12 - D * 0.21], [W * 0.1 + px, y + 0.03, -D / 2 + 0.01], 0.025, L.steel, 6);
    if (ctx.v < 3) tank(k, L, 0.08, 0.14, -W * 0.3, D * (ctx.v % 2 ? -0.28 : 0.28), y, surf('steel', '#cfd6d8')); else k.box(0.14, 0.12, 0.2, -W * 0.3, y, 0, { side: L.indWall(R), top: hallRoof(L, R) });
    if (a === 3) k.box(W * 0.55, 0.012, 0.012, W * 0.12, y + FLOOR, D * 0.12 + D * 0.21 + 0.006, { side: glow('#3fd0ff', 0.4) });
  },

  water_tower(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, v = ctx.v % 2;
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const H = [1.0, 1.0, 1.25, 0.85][ctx.v], r = Math.min(W, D) * (ctx.v >= 2 ? 0.26 : 0.3);
    if (a === 0 && v === 0) {   // steel legs + a round tank with a cone roof
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.rod([sx * r * 0.9, y, sz * r * 0.9], [sx * r * 0.55, y + H, sz * r * 0.55], 0.014, surf('steel', '#8d9aa4'));
      const t = k.frustum(r, r, 0.3, 10, 0, y + H, 0, { side: surf('steel', '#a8c0cc'), top: false });
      k.frustum(r + 0.01, 0.01, 0.14, 10, 0, t, 0, { side: surf('steel', '#8d9aa4'), top: false });
      beacon(k, 0, t + 0.14, 0);
    } else {                    // a stem and a tank (concrete in Today / Smart, white + green in Green, glowing in Neon)
      const stem = a === 2 ? surf('steel', '#eef0ea') : surf('conc', '#c9c6be');
      k.frustum(r * 0.45, r * 0.3, H, 10, 0, y, 0, { side: stem, top: false });
      if (v) { const tm = a === 3 ? L.glassRoof : stem; k.dome(r * 0.95, 0, y + H + r * 0.6, 0, { mat: tm, seg: 10, rings: 3, squash: -0.65 }); const t3 = k.dome(r * 0.95, 0, y + H + r * 0.6, 0, { mat: a === 1 ? L.solar : tm, seg: 10, rings: 3, squash: 0.8 }); if (a === 3) k.frustum(r * 0.97, r * 0.97, 0.014, 10, 0, y + H + r * 0.6, 0, { side: glow(L.neon(R), 0.4), top: false }); beacon(k, 0, t3, 0); k.box(0.1, 0.08, 0.08, W * 0.3, y, D * 0.3, { side: L.steel, top: L.dark }); return; }
      const t = k.frustum(r * 0.3, r * 1.05, 0.22, 10, 0, y + H, 0, { side: a === 3 ? L.glassRoof : stem, top: false });
      const t2 = k.frustum(r * 1.05, r * 1.05, 0.08, 10, 0, t, 0, { side: a === 2 ? L.leaf(R) : stem, top: a === 1 ? L.solar : a === 2 ? L.sedum : L.flat(R) });
      if (a === 3) k.frustum(r * 1.07, r * 1.07, 0.014, 10, 0, t + 0.03, 0, { side: glow(L.neon(R), 0.4), top: false });
      beacon(k, 0, t2, 0);
    }
    k.box(0.1, 0.08, 0.08, W * 0.3, y, D * 0.3, { side: L.steel, top: L.dark });
  },

  // A water works on a shore (water side −z): round settling tanks open to the sky, a filter hall, a pump house on
  // the intake, pipes out over the water, a clean-water tank. Seeds: two or three tanks, the hall left or right.
  // It always stands on a shore, where the ground falls to the water: the whole works sits on a quay 0.1 high and the
  // tanks have walls, so a game that seats a model on its lot's lowest corner does not bury them in the bank.
  water_works(k, L, R, ctx) {
    const { W, D } = ctx, a = L.age, v = ctx.v, s = v % 2 ? -1 : 1;
    const cm = surf('conc', a === 2 ? '#dfe3dc' : '#c2c0b8'), wet = a === 3 ? surf('water', '#59d8f0') : L.water;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const y = k.box(W, 0.1, D, 0, G0, 0, { side: cm, top: a === 2 ? L.lawn : L.paving });
    // settling tanks along the water side
    const n = v >= 2 ? 3 : 2, r = Math.min(D * 0.19, (W * 0.62) / (n * 2) - 0.02), tz = -D * 0.2;
    for (let i = 0; i < n; i++) {
      const tx = -s * W * 0.16 + (i - (n - 1) / 2) * (r * 2 + 0.05);
      const t = k.frustum(r, r, 0.14, 12, tx, y, tz, { side: cm, top: wet });
      k.box(r * 2, 0.012, 0.02, tx, t, tz, { side: L.steel, top: L.steel });                    // the scraper bridge
      k.frustum(0.02, 0.02, 0.03, 6, tx, t, tz, { side: L.dark, top: L.dark });
      if (a === 3) k.frustum(r + 0.008, r + 0.008, 0.012, 12, tx, y + 0.11, tz, { side: glow('#3fd0ff', 0.4), top: false });
    }
    // the filter hall (front, toward the street) and the pump house on the intake
    const hw = W * 0.56, hd = D * 0.3, hx = -s * W * 0.18, hz = D * 0.3;
    const wall = a === 0 ? facadeMat({ pattern: 'brick', wall: '#9c4a35', win: 'arch', bay: 0.16 }) : L.indWall(R);
    const t = block(k, L, { w: hw, d: hd, x: hx, z: hz, y, floors: 2, wall, cap: a !== 0, roof: hallRoof(L, R) });
    if (a === 0) k.gable(hw, hd, 0.12, hx, t, hz, { roof: surf('slate', '#59606a'), end: L.blank(R, '#9c4a35') });
    else roofOf(k, L, R, hw, hd, hx, hz, t, { n: 2 });
    const px = s * W * 0.33, pz = -D * 0.26, pw = W * 0.2, pd = D * 0.24;
    const pt = block(k, L, { w: pw, d: pd, x: px, z: pz, y, floors: 1.5, wall: L.indWall(R), roof: hallRoof(L, R) });
    if (a === 3) neonEdges(k, pw + 0.02, pd + 0.02, px, pz, pt, '#3fd0ff');
    for (const o of v >= 2 ? [-0.07, 0, 0.07] : [-0.05, 0.05]) k.rod([px + o, y + 0.07, pz - pd / 2], [px + o, G0 + 0.03, -D / 2 + 0.02], 0.03, L.steel, 6);
    // the main from the tanks to the hall, and the clean-water tank beside it
    k.rod([-s * W * 0.16, y + 0.03, tz + r], [hx, y + 0.03, hz - hd / 2], 0.035, surf('steel', '#5f8fb4'), 6);
    tank(k, L, Math.min(0.2, W * 0.11), 0.3, s * W * 0.3, D * 0.26, y, surf('steel', a === 2 ? '#eef0ea' : '#cfd6d8'), 10);
    if (a === 2) trees(k, L, R, ctx, [[s * W / 2, D / 2, 0.45], [-s * W / 2, -D / 2, 0.4]], y);
    lampPost(k, L, R, hx + s * (hw / 2 + 0.06), D / 2 - 0.05, y, 0.22);
  },

  // A fire headquarters: a long engine hall with a row of red doors, an office wing over it, a tall drill tower and a
  // helipad on the yard. Seeds: the tower and the pad change sides, the wing is two or three storeys over the hall.
  fire_hq(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, v = ctx.v, s = v % 2 ? -1 : 1;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const brick = facadeMat({ pattern: 'brick', wall: '#9c4a35', win: 'punched', bay: 0.16 });
    const hw = W * 0.62, hd = D * 0.5, hx = -s * W * 0.15, hz = -D * 0.16;
    const t = block(k, L, { w: hw, d: hd, x: hx, z: hz, floors: 2, wall: a === 0 ? brick : L.civicWall(R), roof: hallRoof(L, R) });
    // the office wing set back on the hall
    const ow = hw * (v >= 2 ? 0.55 : 0.7), od = hd * 0.5, oz = hz - hd / 2 + od / 2 + 0.01, ox = hx - s * (hw - ow) / 2;
    const t2 = block(k, L, { w: ow, d: od, x: ox, z: oz, y: t, floors: v >= 2 ? 2 : 1, wall: a === 0 ? brick : L.officeWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, ow, od, ox, oz, t2, { n: 2 });
    const doors = Math.max(4, Math.round(hw / 0.3)), red = surf('steel', '#c0392b');
    for (let i = 0; i < doors; i++) k.box(hw / doors - 0.05, FLOOR * 1.25, 0.012, hx - hw / 2 + (i + 0.5) * hw / doors, y, hz + hd / 2 + 0.006, { side: red, top: red });
    k.box(hw - 0.02, 0.018, 0.016, hx, y + FLOOR * 1.4, hz + hd / 2 + 0.008, { side: glow('#ff4a3a', 0.35) });
    strip(k, L.asphalt, hw, D / 2 - (hz + hd / 2) - 0.02, hx, (hz + hd / 2 + D / 2) / 2, y);      // the apron the engines leave by
    // the drill tower
    const tx = s * (W / 2 - 0.16), tz = hz - hd / 2 + 0.14;
    const tt = block(k, L, { w: 0.22, d: 0.22, x: tx, z: tz, floors: 6, wall: L.blank(R, a === 0 ? '#9c4a35' : undefined), cap: a !== 0, roof: hallRoof(L, R) });
    if (a === 0) k.hip(0.22, 0.22, 0.1, tx, tt, tz, { roof: surf('slate', '#4f555d'), oh: 0.01 });
    if (a === 3) neonEdges(k, 0.24, 0.24, tx, tz, tt, '#ff4a3a');
    beacon(k, tx, tt + (a === 0 ? 0.1 : 0.014), tz, '#ff3030', 0.034);
    // the helipad on the yard, and the fuel tank behind it
    helipad(k, L, Math.min(0.26, D * 0.16), s * (W / 2 - 0.34), D * 0.22, y);
    tank(k, L, 0.07, 0.12, s * (W / 2 - 0.12), hz + 0.12, y, surf('steel', '#cfd6d8'));
    lampPost(k, L, R, hx - s * (hw / 2 + 0.06), D / 2 - 0.06, y, 0.26);
    if (a === 2) trees(k, L, R, ctx, [[s * W / 2, D / 2, 0.4]]);
  },

  fire(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const v = ctx.v, hw = W * [0.66, 0.56, 0.72, 0.6][v], hd = D * 0.6, hx = -W * 0.12, hz = -D * 0.1;
    const t = block(k, L, { w: hw, d: hd, x: hx, z: hz, floors: 2, wall: a === 0 ? facadeMat({ pattern: 'brick', wall: '#9c4a35', win: 'punched', bay: 0.16 }) : L.civicWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, hw, hd, hx, hz, t, { n: 2 });
    const doors = Math.max(2, Math.round(hw / 0.22)), red = surf('steel', '#c0392b');
    for (let i = 0; i < doors; i++) k.box(hw / doors - 0.05, FLOOR * 0.85, 0.012, hx - hw / 2 + (i + 0.5) * hw / doors, y, hz + hd / 2 + 0.006, { side: red, top: red });
    k.box(hw - 0.02, 0.016, 0.016, hx, y + FLOOR * 0.92, hz + hd / 2 + 0.008, { side: glow('#ff4a3a', 0.35) });
    // hose tower
    const tx = W / 2 - 0.12, tz = v % 2 ? hz + hd / 2 - 0.1 : hz - hd / 2 + 0.1;
    const tt = block(k, L, { w: 0.16, d: 0.16, x: tx, z: tz, floors: 4, wall: L.blank(R, a === 0 ? '#9c4a35' : undefined), cap: a !== 0, roof: hallRoof(L, R) });
    if (a === 0) k.hip(0.16, 0.16, 0.08, tx, tt, tz, { roof: surf('slate', '#4f555d'), oh: 0.01 });
    beacon(k, tx, tt + (a === 0 ? 0.08 : 0), tz, '#ff3030');
  },

  clinic(k, L, R, ctx) {
    const { W, D } = ctx, y = G0;
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const bw = W * 0.72, bd = D * 0.5, bz = -D * 0.14;
    const t = block(k, L, { w: bw, d: bd, z: bz, floors: ctx.floors, wall: L.civicWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, bw, bd, 0, bz, t, { n: 2 });
    if (ctx.v % 2) { const t2 = block(k, L, { w: bw * 0.36, d: D * 0.24, x: -bw * 0.31, z: bz + bd / 2 + 0.025 + D * 0.12, floors: 1, wall: L.civicWall(R), roof: hallRoof(L, R) }); }
    plusSign(k, L, bw * 0.3, y + FLOOR * 1.1, bz + bd / 2);
    if (!(ctx.v % 2)) k.box(0.22, 0.014, 0.1, -bw * 0.2, y + FLOOR * 0.8, bz + bd / 2 + 0.05, { side: L.trim, top: L.flat(R) });   // entrance canopy
    strip(k, L.asphalt, W * 0.5, D * 0.2, W * 0.2, D * 0.36, y);
    trees(k, L, R, ctx, ctx.v >= 2 ? [[-W * 0.4, D * 0.4, 0.45], [W * 0.4, -D * 0.4, 0.4]] : [[-W * 0.4, D * 0.4, 0.45]]);
  },

  hospital(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, f = ctx.floors, wall = L.civicWall(R);
    lot(k, L, ctx.w, ctx.d, L.paving);
    const tw = W * (ctx.v >= 2 ? 0.5 : 0.42), td = D * (ctx.v >= 2 ? 0.3 : 0.36);
    const t = block(k, L, { w: tw, d: td, z: -D * 0.18, floors: f, wall, roof: L.flat(R) });
    helipad(k, L, Math.min(tw, td) * 0.36, 0, -D * 0.18, t);
    for (const s of ctx.v % 2 ? [1] : [-1, 1]) { const x = s * (W / 2 - W * 0.14); const tt = block(k, L, { w: W * 0.26, d: D * 0.6, x, z: -D * 0.05, floors: 3, wall, roof: hallRoof(L, R) }); roofOf(k, L, R, W * 0.26, D * 0.6, x, -D * 0.05, tt, { n: 3 }); }
    plusSign(k, L, 0, y + (f - 1) * FLOOR, -D * 0.18 + td / 2, 0.16);
    for (const px of [-0.12, 0.12]) k.box(0.014, FLOOR * 0.9, 0.014, px, y, D * 0.12, { side: L.trim });
    k.box(0.32, 0.018, 0.16, 0, y + FLOOR * 0.9, D * 0.06, { side: L.trim, top: L.flat(R) });   // emergency canopy
    strip(k, L.asphalt, W * 0.8, D * 0.16, 0, D * 0.38, y);
  },

  school(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, wall = L.civicWall(R);
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const t1 = block(k, L, { w: W * 0.9, d: D * 0.26, z: -D / 2 + D * 0.13 + 0.012, floors: ctx.floors, wall, roof: hallRoof(L, R) });
    roofOf(k, L, R, W * 0.9, D * 0.26, 0, -D / 2 + D * 0.13 + 0.012, t1);
    const t2 = ctx.v % 2 ? null : block(k, L, { w: W * 0.26, d: D * 0.36, x: -W / 2 + W * 0.13 + 0.035, z: -D * 0.05, floors: Math.max(1, ctx.floors - 1), wall, roof: hallRoof(L, R) });
    if (ctx.v % 2) { const tg = block(k, L, { w: W * 0.3, d: D * 0.2, x: -W * 0.3, z: -D * 0.12, floors: 1, wall: L.blank(R), cap: false }); k.barrel(W * 0.3, D * 0.1, -W * 0.3, tg, -D * 0.12, { roof: L.age === 2 ? L.sedum : surf('seam', '#7d868d'), end: L.blank(R), squash: 0.6 }); }   // gym
    if (t2 && L.age === 0) k.gable(W * 0.26, D * 0.36, 0.1, -W / 2 + W * 0.13 + 0.035, t2, -D * 0.05, { roof: L.roofTile(R), end: L.blank(R), ridgeX: false });
    k.box(W * (ctx.v >= 2 ? 0.46 : 0.56), 0.006, D * 0.42, W * (ctx.v >= 2 ? 0.24 : 0.18), y, D * 0.24, { side: L.curb, top: surf('field') });
    k.box(W * 0.2, 0.006, D * 0.14, -W * 0.3, y, D * 0.38, { side: L.curb, top: surf('paving', '#c45a3c') });   // playground
    fence(k, surf('steel', '#6d8a6a'), W, D, 0, 0, y, '+z+x-x', 0.045);
    trees(k, L, R, ctx, [[-W * 0.42, D * 0.15, 0.5]]);
  },

  university(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, f = ctx.floors, wall = L.civicWall(R);
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const t = 0.42;
    const wings = [[0, -D / 2 + t / 2 + 0.035, W * 0.8, t], [-W / 2 + t / 2 + 0.035, D * 0.05, t, D * 0.5], [W / 2 - t / 2 - 0.035, D * 0.05, t, D * 0.5]];
    wings.forEach(([x, z, w, d], i) => {
      const tt = block(k, L, { w, d, x, z, floors: f - (i ? 1 : 0), wall: i ? L.officeWall(R) : wall, cap: !(a === 0 && i), roof: hallRoof(L, R) });
      if (a === 0 && i) k.gable(w, d, 0.12, x, tt, z, { roof: L.roofTile(R), end: L.blank(R), ridgeX: false });
      else roofOf(k, L, R, w, d, x, z, tt);
    });
    // the library on the quad: dome (Today), timber drum (Smart), glass dome on gardens (Green), holo dome (Neon)
    const lz = -D * 0.12;
    if (ctx.v >= 2) { const tt = block(k, L, { w: 0.22, d: 0.22, z: lz, floors: 5, wall, cap: false }); k.hip(0.22, 0.22, 0.22, 0, tt, lz, { roof: a === 0 ? surf('slate', '#4f555d') : a === 2 ? L.sedum : surf('seam', '#4b5262'), oh: 0.015 }); }
    else { const lt = round(k, L, { r: 0.24, z: lz, floors: 2, seg: 10, wall, roof: hallRoof(L, R) }); k.dome(0.22, 0, lt, lz, { mat: a === 0 ? surf('seam', '#5f9e8a') : a === 1 ? L.wood : L.glassRoof, seg: 10, rings: 3, squash: 0.8 }); }
    for (const s of [-1, 1]) strip(k, L.paving, 0.06, D * 0.5, s * 0.14, D * 0.24, y);
    strip(k, L.paving, W * 0.5, 0.06, 0, D * 0.18, y + 0.003);
    trees(k, L, R, ctx, [[-W * 0.18, D * 0.38, 0.55], [W * 0.18, D * 0.38, 0.6], [-W * 0.18, D * 0.05, 0.5], [W * 0.2, D * 0.05, 0.45]]);
  },

  lab(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const bw = W * 0.6, bd = D * 0.6, bx = -W * 0.14;
    const t = block(k, L, { w: bw, d: bd, x: bx, floors: ctx.floors, wall: L.officeWall(R), roof: L.flat(R) });
    acUnits(k, L, R, bw * 0.5, bd * 0.6, bx - bw * 0.2, 0, t, 3);
    if (ctx.v % 2 === 0) k.dome(0.1, bx + bw * 0.25, t, -bd * 0.15, { mat: surf('steel', '#e8ecee'), seg: 8, rings: 3 });   // observatory dome
    else k.box(bw * 0.3, 0.08, bd * 0.4, bx + bw * 0.22, t, -bd * 0.1, { side: L.glassRoof, top: L.glassRoof });
    const ox = W / 2 - W * 0.14;
    block(k, L, { w: W * 0.2, d: bd * 0.7, x: ox, z: -bd * 0.1, floors: 1, wall: L.blank(R), roof: L.glassRoof, cap: false });
    if (ctx.v >= 2) antenna(k, L, ox, -bd * 0.3, y + FLOOR, 0.5); else k.rod([ox, y + FLOOR, -bd * 0.3], [ox, y + FLOOR + 0.35, -bd * 0.3], 0.01, L.dark);
    if (ctx.v < 2) k.dome(0.07, ox, y + FLOOR + 0.35, -bd * 0.3, { mat: surf('steel', '#dfe4e8'), seg: 8, rings: 2, squash: 0.3 });   // dish
    if (a === 3) neonEdges(k, bw + 0.02, bd + 0.02, bx, 0, t, L.neon(R));
    if (a === 2) trees(k, L, R, ctx, [[W * 0.4, D * 0.38, 0.4]]);
  },

  park(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const py = strip(k, a === 3 ? surf('paving', '#5d6470') : surf('paving', '#c9bfa8'), W, 0.06, 0, R.range(-0.1, 0.1) * D, y);
    strip(k, a === 3 ? surf('paving', '#5d6470') : surf('paving', '#c9bfa8'), 0.06, D * 0.42, R.range(-0.2, 0.2) * W, -D * 0.27, y, 0.006);
    if (a === 3) k.box(W, 0.004, 0.008, 0, py, R.range(-0.1, 0.1) * D - 0.026, { side: glow(L.neon(R), 0.3) });
    const n = Math.max(3, Math.round(ctx.w * ctx.d * (a === 2 ? 5 : 3)));
    const spots = []; for (let i = 0; i < n; i++) spots.push([R.range(-0.5, 0.5) * W, R.range(-0.5, 0.5) * D, R.range(0.45, a === 2 ? 0.9 : 0.75)]);
    pool(k, L, W * 0.3, D * 0.22, W * 0.2, D * 0.26, y, L.water);
    trees(k, L, R, ctx, spots.filter(([x, z]) => !(x > 0 && z > D * 0.05) && Math.abs(z - 0) > 0.08));
    if (a === 1) { for (const px of [-0.08, 0.08]) k.box(0.012, 0.14, 0.012, -W * 0.25 + px, y, D * 0.3, { side: L.dark }); k.box(0.24, 0.014, 0.14, -W * 0.25, y + 0.14, D * 0.3, { side: L.dark, top: L.solar }); }
    for (let i = 0; i < 2; i++) k.box(0.06, 0.02, 0.02, -W * 0.3 + i * 0.2, y + 0.003, 0.06, { side: L.wood, top: L.wood });   // benches
    for (const s of [-1, 1]) lampPost(k, L, R, s * W * 0.36, -0.07, y);
  },

  plaza(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, a === 3 ? surf('paving', '#5d6470') : surf('paving', R.pick(['#c9bfa8', '#b8b2a6', '#d6cfc0'])));
    // fountain: basin, water, a spout
    const v = ctx.v;
    if (v === 1) { k.frustum(0.08, 0.06, 0.04, 4, 0, y, 0, { side: surf('conc', '#d8d2c4'), a0: Math.PI / 4 }); k.frustum(0.035, 0.008, 0.5, 4, 0, y + 0.04, 0, { side: surf('conc', '#e2dccc'), top: false, a0: Math.PI / 4 }); }
    else if (v === 3) { const t = k.box(0.2, FLOOR * 0.8, 0.14, 0, y, 0, { side: L.shopFront(R), top: false }); k.box(0.26, 0.02, 0.2, 0, t, 0, { side: L.trim, top: hallRoof(L, R) }); }
    else { const sq = v === 2 ? 4 : 10; k.frustum(0.17, 0.17, 0.025, sq, 0, y, 0, { side: L.curb, top: false, a0: Math.PI / 4 }); k.frustum(0.15, 0.15, 0.02, sq, 0, y, 0, { side: L.curb, top: L.water, a0: Math.PI / 4 }); }
    if (v === 0 || v === 2) k.frustum(0.02, 0.012, 0.1, 6, 0, y + 0.02, 0, { side: a === 3 ? glow(L.neon(R), 0.5) : surf('conc', '#d8d2c4'), top: false });
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = sx * (W / 2 - 0.1), z = sz * (D / 2 - 0.1);
      planter(k, L, R, x, z, y, 0.1);
      if (a !== 3 || R.chance(0.5)) tree(k, L, R, x, z, y + 0.03, 0.36);
    }
    if (a === 3) { k.frustum(0.02, 0.02, 0.3, 6, W * 0.25, y, -D * 0.25, { side: L.dark, top: false }); signBoard(k, L, R, 0.16, 0.1, W * 0.25, -D * 0.25 + 0.022, y + 0.3, 'holo'); }
    else for (let i = 0; i < 2; i++) k.box(0.08, 0.02, 0.025, -W * 0.25 + i * W * 0.5, y, D * 0.25, { side: L.wood, top: L.wood });
    for (const s of [-1, 1]) lampPost(k, L, R, s * W * 0.26, -D * 0.05 * s, y, 0.3);
  },

  stadium(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, seg = 16;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const v = ctx.v, ro = Math.min(W, D) * 0.47, ri = ro * [0.62, 0.66, 0.6, 0.7][v], sx = W / Math.min(W, D) * (v % 2 ? 0.86 : 1), h = [0.42, 0.36, 0.5, 0.42][v];
    k.frustum(ro, ro, h, seg, 0, y, 0, { side: L.civicWall(R), top: false, sx });
    // the stands: one sloped ring from the field edge up to the rim
    const seat = surf('slate', R.pick(['#3a6ea8', '#a83a3a', '#3a8a5a', '#7a7a80']));
    for (let i = 0; i < seg; i++) {
      const a0 = i * Math.PI * 2 / seg, a1 = (i + 1) * Math.PI * 2 / seg, am = (a0 + a1) / 2;
      const P = (r, aa, yy) => [Math.cos(aa) * r * sx, yy, Math.sin(aa) * r];
      k.face(seat, [P(ri, a0, y + 0.05), P(ri, a1, y + 0.05), P(ro, a1, y + h), P(ro, a0, y + h)], [[i * 0.6, 0], [(i + 1) * 0.6, 0], [(i + 1) * 0.6, 3], [i * 0.6, 3]], [-Math.cos(am), 1.2, -Math.sin(am)]);
      k.face(L.trim, [P(ri, a1, y), P(ri, a0, y), P(ri, a0, y + 0.05), P(ri, a1, y + 0.05)], [[0, 0], [1, 0], [1, 1], [0, 1]], [-Math.cos(am), 0, -Math.sin(am)]);
    }
    const fw = ri * sx * 1.25, fd = ri * 1.25;
    k.box(fw, 0.008, fd, 0, y, 0, { side: L.curb, top: surf('field') });
    // a roof over part of the rim (Smart: solar, Green: sedum, Neon: glowing edge)
    const roofM = a === 1 ? L.solar : a === 2 ? L.sedum : surf('steel', '#d8dcdf');
    k.frustum(ro + 0.02, ro * 0.82, 0.03, seg, 0, y + h + 0.06, 0, { side: L.trim, top: false, sx, arc: [Math.PI * 0.15, Math.PI * 0.85] });
    for (let i = 0; i < (a === 1 ? 5 : v >= 2 ? 5 : 3); i++) { const aa = Math.PI * (0.15 + 0.7 * i / 5); k.face(roofM, [[Math.cos(aa) * (ro + 0.02) * sx, y + h + 0.09, Math.sin(aa) * (ro + 0.02)], [Math.cos(aa + 0.7 * Math.PI / 5) * (ro + 0.02) * sx, y + h + 0.09, Math.sin(aa + 0.7 * Math.PI / 5) * (ro + 0.02)], [Math.cos(aa + 0.7 * Math.PI / 5) * ro * 0.82 * sx, y + h + 0.09, Math.sin(aa + 0.7 * Math.PI / 5) * ro * 0.82], [Math.cos(aa) * ro * 0.82 * sx, y + h + 0.09, Math.sin(aa) * ro * 0.82]].map(p => p), [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0]); }
    if (a === 3) k.frustum(ro + 0.014, ro + 0.014, 0.016, seg, 0, y + h - 0.04, 0, { side: glow(L.neon(R), 0.4), top: false, sx });
    if (a === 1) for (let i = 0; i < 4; i++) { const sxx = i % 2 ? 1 : -1, szz = i < 2 ? 1 : -1; k.box(0.24, 0.014, 0.16, sxx * (W / 2 - 0.14), y + 0.14, szz * (D / 2 - 0.1), { side: L.dark, top: L.solar }); k.box(0.016, 0.14, 0.016, sxx * (W / 2 - 0.14), y, szz * (D / 2 - 0.1), { side: L.dark }); }
    if (a === 2) trees(k, L, R, ctx, [[-W / 2, -D / 2, 0.55], [W / 2, D / 2, 0.5], [W / 2, -D / 2, 0.6], [-W / 2, D / 2, 0.5]]);
    if (a === 0 || a === 3) for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = cx * (W / 2 - 0.08), z = cz * (D / 2 - 0.08); k.frustum(0.014, 0.01, 0.9, 4, x, y, z, { side: L.dark, top: false }); k.box(0.1, 0.05, 0.02, x, y + 0.9, z, { side: glow('#fff6d8', 0.1) }); }
  },

  bus_depot(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.asphalt);
    const hw = W * (ctx.v % 2 ? 0.6 : 0.9), hd = D * (ctx.v >= 2 ? 0.28 : 0.34), hz = -D / 2 + hd / 2 + 0.012;
    const t = block(k, L, { w: hw, d: hd, z: hz, floors: 2, wall: L.indWall(R), cap: a !== 0 && a !== 2, roof: L.flat(R) });
    if (a === 0) for (let i = 0; i < 4; i++) k.wedge(hw - 0.02, hd / 4 - 0.004, 0.08, 0.003, 0, t, hz - hd / 2 + (i + 0.5) * hd / 4, { side: glazing('#8fb0c4', '#ffe2a6', 0.5), roof: surf('seam', '#7d868d') });
    else if (a === 2) k.barrel(hw, hd / 2, 0, t, hz, { roof: L.sedum, end: L.blank(R), squash: 0.5 });
    else roofOf(k, L, R, hw, hd, 0, hz, t);
    const doors = 4; for (let i = 0; i < doors; i++) k.box(hw / doors - 0.06, FLOOR * 1.2, 0.012, -hw / 2 + (i + 0.5) * hw / doors, y, hz + hd / 2 + 0.006, { side: L.dark, top: L.dark });
    // buses parked in bays (a bus ≈ 12 m long: 0.75 units)
    const busWall = facadeMat({ pattern: 'render', wall: a === 3 ? '#d8dee8' : R.pick(['#2f6fb0', '#c0392b', '#2a8c6a', '#e0a020']), win: 'ribbon', bay: 0.09, glass: '#2b3e4f', lit: 0.7 });
    const nb = Math.max(2, Math.floor(W / 0.26)) - (ctx.v % 3);
    for (let i = 0; i < nb; i++) {
      const x = -W / 2 + 0.14 + i * (W - 0.28) / Math.max(1, nb - 1);
      k.box(0.16, 0.18, 0.72, x, y + (a === 3 ? 0.04 : 0.01), D * 0.08, { side: busWall, top: a === 1 ? L.solar : surf('steel', '#dfe3e6') });
      if (a === 3) k.box(0.12, 0.012, 0.6, x, y + 0.016, D * 0.08, { side: glow('#3ff0ff', 0.4) });
    }
    if (a >= 1) for (let i = 0; i < nb; i++) k.box(0.03, 0.08, 0.03, -W / 2 + 0.14 + i * (W - 0.28) / Math.max(1, nb - 1), y, Math.min(D / 2 - 0.03, D * 0.08 + 0.42), { side: L.dark, top: glow('#7dff6a', 0.4) });
  },

  airport(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.lawn);
    const rz = -D / 2 + 0.36;
    k.box(W, 0.004, 0.42, 0, y, rz, { side: L.curb, top: surf('runway') });
    k.box(W * 0.9, 0.003, 0.14, 0, y, rz + 0.36, { side: L.curb, top: surf('road', '#4a4d52') });   // taxiway
    k.box(W * 0.8, 0.004, D * 0.3, 0, y, rz + 0.36 + 0.07 + D * 0.15 + 0.02, { side: L.curb, top: surf('flat', '#6a6d70') });   // apron
    const tz = D / 2 - 0.42, tw = W * (ctx.v >= 2 ? 0.48 : 0.58);
    const t = block(k, L, { w: tw, d: 0.42, x: -W * 0.12, z: tz, floors: 2, wall: L.towerWall(R), cap: a === 0 || a === 3, roof: L.flat(R) });
    if (a === 1) k.barrel(tw + 0.04, 0.24, -W * 0.12, t, tz, { roof: L.wood, end: L.glassRoof, squash: 0.35, seg: 6 });
    else if (a === 2) k.barrel(tw + 0.04, 0.24, -W * 0.12, t, tz, { roof: L.sedum, end: L.glassRoof, squash: 0.4, seg: 6 });
    else roofOf(k, L, R, tw, 0.42, -W * 0.12, tz, t, { n: 6 });
    // control tower
    const cx = W * 0.3, cz = tz - 0.05;
    const st = k.frustum(0.07, 0.05, 1.1, 8, cx, y, cz, { side: a === 2 ? surf('steel', '#eef0ea') : surf('conc', '#c9c6be'), top: false });
    const ct = k.frustum(0.1, 0.13, 0.12, 8, cx, st, cz, { side: L.glassRoof, top: false });
    k.frustum(0.14, 0.14, 0.03, 8, cx, ct, cz, { side: L.trim, top: L.flat(R) }); beacon(k, cx, ct + 0.03, cz);
    // hangar
    if (ctx.v % 2) { k.box(0.5, 0.14, 0.32, W * 0.36 - 0.16, y, rz + 0.36 + 0.07 + D * 0.15 + 0.02 - 0.5, { side: L.indWall(R), top: false }); k.barrel(0.5, 0.16, W * 0.36 - 0.16, y + 0.14, rz + 0.36 + 0.07 + D * 0.15 + 0.02 - 0.5, { roof: surf('seam', '#8e959b'), end: L.blank(R), squash: 0.5 }); }
    k.box(0.7, 0.18, 0.42, W * 0.36 - 0.06, y, rz + 0.36 + 0.07 + D * 0.15 + 0.02, { side: L.indWall(R), top: false });
    k.barrel(0.7, 0.21, W * 0.36 - 0.06, y + 0.18, rz + 0.36 + 0.07 + D * 0.15 + 0.02, { roof: a === 1 ? L.solar : surf('seam', '#8e959b'), end: L.blank(R), squash: 0.5 });
    // runway edge lights
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.014, 0.008, 0.014, -W / 2 + 0.1 + i * (W - 0.2) / 8, y + 0.004, rz + s * 0.2, { side: glow(a === 3 ? L.neon(R) : '#fff2c0', 0.2) });
    strip(k, L.asphalt, W * 0.28, 0.3, -W * 0.3, D / 2 - 0.16 + 0.0, y + 0.0, 0.002);
  },

  vertiport(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age, n = a === 3 ? L.neon(R) : '#7dff6a';
    lot(k, L, ctx.w, ctx.d, a === 2 ? L.lawn : L.paving);
    const dh = 3 * FLOOR, dw = W * 0.9, dd = D * 0.62, dz = -D * 0.14;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]]) k.frustum(0.04, 0.04, dh, 8, sx * dw * 0.4, y, dz + sz * dd * 0.35, { side: L.trim, top: false });
    const t = k.box(dw, 0.05, dd, 0, y + dh, dz, { side: L.trim, top: a === 2 ? L.sedum : surf('flat', '#4b5262') });
    const pads = ctx.v % 2 ? [-dw * 0.32, 0, dw * 0.32] : [-dw * 0.25, dw * 0.25];
    for (const px of pads) helipad(k, L, Math.min(dw / (pads.length * 2.4), dd * 0.38), px, dz, t);
    k.box(dw, 0.016, 0.016, 0, t, dz + dd / 2 - 0.008, { side: glow(n, 0.4) });
    const tt = block(k, L, { w: W * 0.5, d: D * 0.26, z: D / 2 - D * 0.13 - 0.012, floors: 2, wall: L.towerWall(R), roof: hallRoof(L, R) });
    roofOf(k, L, R, W * 0.5, D * 0.26, 0, D / 2 - D * 0.13 - 0.012, tt, { n: 2 });
    if (a === 2) trees(k, L, R, ctx, [[-W * 0.4, D * 0.4, 0.4], [W * 0.4, D * 0.4, 0.45]]);
  },

  landmark_expo(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, a = L.age;
    lot(k, L, ctx.w, ctx.d, L.paving);
    const r = Math.min(W, D) * [0.28, 0.24, 0.31, 0.26][ctx.v];
    if (a === 2) {   // three white petal domes on a garden
      for (let i = 0; i < 3; i++) { const aa = i * 2.09 + 0.5 + ctx.v * 0.4, x = Math.cos(aa) * r * 0.7, z = Math.sin(aa) * r * 0.75 - D * 0.08; const t = k.frustum(r * 0.62, r * 0.62, 0.05, 12, x, y, z, { side: L.civicWall(R), top: false }); k.dome(r * 0.62, x, t, z, { mat: i ? surf('steel', '#f1f2ec') : L.glassRoof, seg: 12, rings: 4, squash: 1.1 }); }
      trees(k, L, R, ctx, [[-W * 0.4, D * 0.4, 0.6], [W * 0.4, D * 0.38, 0.55], [W * 0.42, -D * 0.4, 0.6]]);
    } else {         // a great sphere on a ring of legs (Today: steel, Smart: timber gridshell, Neon: glowing glass)
      const cz = -D * 0.08, mat = a === 0 ? surf('steel', '#c9d0d6') : a === 1 ? L.wood : L.glassRoof;
      for (let i = 0; i < 6; i++) { const aa = i * Math.PI / 3; k.rod([Math.cos(aa) * r * 0.75, y, cz + Math.sin(aa) * r * 0.75], [Math.cos(aa) * r * 0.35, y + r * 0.6, cz + Math.sin(aa) * r * 0.35], 0.025, L.trim); }
      // a sphere: two domes back to back (the lower one turned over by building it as a dome of negative squash)
      if (a === 1) { const t = k.frustum(r * 1.15, r * 1.15, 0.08, 14, 0, y, cz, { side: L.civicWall(R), top: false }); k.dome(r * 1.15, 0, t, cz, { mat, seg: 14, rings: 4, squash: 0.55 }); }
      else { k.dome(r, 0, y + r * 1.0, cz, { mat, seg: 14, rings: 5 }); k.dome(r, 0, y + r * 1.0, cz, { mat, seg: 14, rings: 4, squash: -1 }); }
      if (a === 3) k.frustum(r + 0.03, r + 0.03, 0.03, 14, 0, y + r * 1.0 - 0.015, cz, { side: glow(L.neon(R), 0.5), top: false });
    }
    // observation tower with a saucer
    const tx = W * 0.32, tz = D * 0.3, st = k.frustum(0.06, 0.04, [1.6, 2.2, 1.3, 1.9][ctx.v], 8, tx, y, tz, { side: a === 2 ? surf('steel', '#eef0ea') : surf('conc', '#c9c6be'), top: false });
    const sv = k.frustum(0.08, 0.2, 0.06, 10, tx, st, tz, { side: L.trim, top: false });
    k.frustum(0.2, 0.12, 0.08, 10, tx, sv, tz, { side: a === 3 ? L.glassRoof : L.towerWall(R), top: L.flat(R) });
    beacon(k, tx, sv + 0.08, tz);
    pool(k, L, W * 0.3, D * 0.16, -W * 0.25, D * 0.36, y, L.water);
  },

  landmark_elevator(k, L, R, ctx) {
    const { W, D } = ctx, y = G0, n = L.neon(R);
    lot(k, L, ctx.w, ctx.d, L.paving);
    const r = Math.min(W, D) * 0.4, wall = L.civicWall(R);
    let t = round(k, L, { r, floors: 2 + ctx.v, seg: [14, 6, 10, 8][ctx.v], wall, roof: L.sedum });
    for (let i = 0; i < 4; i++) tree(k, L, R, Math.cos(i * 1.57 + 0.4) * r * 0.75, Math.sin(i * 1.57 + 0.4) * r * 0.75, t, 0.3);
    t = round(k, L, { r: r * 0.45, y: t, floors: 3, seg: 10, wall, roof: L.flat(R) });
    k.frustum(r * 0.47, r * 0.47, 0.02, 10, 0, t - 0.2, 0, { side: glow(n, 0.5), top: false });
    // the tether: a ribbon of cables rising out of sight (~1 km), lit rings every 4 units, a climber on its way up
    const top = t + 64;
    for (const [dx, dz] of [[0.03, 0], [-0.03, 0]]) k.rod([dx, t, dz], [dx, top, dz], 0.012, L.steel, 4);
    k.rod([0, t, 0.025], [0, top, 0.025], 0.005, glow(n, 0.6), 4);
    for (let h = t + 4; h < top; h += 4) k.frustum(0.06, 0.06, 0.02, 6, 0, h, 0, { side: glow(n, 0.6), top: false });
    const cy = t + 18;
    k.frustum(0.14, 0.14, 0.24, 8, 0, cy, 0, { side: L.glassRoof, top: L.dark });
    k.frustum(0.15, 0.15, 0.02, 8, 0, cy + 0.11, 0, { side: glow(n, 0.6), top: false });
    for (let i = 0; i < 4; i++) beacon(k, Math.cos(i * 1.57) * (r * 0.5), t, Math.sin(i * 1.57) * (r * 0.5));
    for (const [sx, sz] of [[1, 1], [-1, -1]]) planter(k, L, R, sx * (W / 2 - 0.08), sz * (D / 2 - 0.08), y, 0.1);
  },
};

export function civic(k, L, R, ctx, extras) {
  const fn = CIVIC[ctx.kind]; if (!fn) throw new Error(`ages: unknown kind ${ctx.kind}`);
  return fn(k, L, R, ctx, extras);
}
export const CIVIC_KINDS = Object.keys(CIVIC);

// Ages (Railbloom) — what each age looks like, and the dressing every building shares (roofs seen from above matter
// most: AC units, solar rows, green roofs with trees, helipads, skylights, chimneys, water tanks, neon edges).
//
//   0 Today       brick, render, siding, concrete, blue-green glass; pitched tile roofs, gravel flat roofs
//   1 Smart Age   timber + glass, white render, dark metal roofs carrying solar, green terraces, balconies
//   2 Green Age   white + green: round windows over planting bands, curved / tapered forms, sedum and trees on roofs
//   3 Neon Age    City Kit's own cyber facades (materials.js), neon edges, word-free holo signs, beacons
import { facadeMat, cyberMat, surf, glazing, glow, signMat, STYLES } from './ages-paint.js';
import { G0, FLOOR } from './ages-shapes.js';

export const AGE_NAMES = ['Today', 'Smart Age', 'Green Age', 'Neon Age'];
export const CYBER_STYLES = ['chrome', 'pearl', 'copper', 'concrete'];

const BRICK = ['#9c4a35', '#7d4637', '#b88a60'];
const RENDER0 = ['#e5d9be', '#d2d8cf', '#e2c9a8'];
const SIDING = ['#ece9e1', '#9db3c6', '#e2d091'];
const TILE = ['#a24d33', '#585d64', '#6d4936', '#4d5a51'];
const GLASS0 = [['#3f6f8a', '#a9c8e0', '#b8c0c8'], ['#3c7570', '#b4d8d0', '#6f777f'], ['#5e5140', '#d3c6a8', '#c9b48a']];
const AWNING = ['#c0392b', '#2a8c6a', '#2f6fb0', '#e08a1e'];
const TIMBER = ['#b98a5a', '#9a7048', '#c9a171'];
const WHITE = ['#f1f2ec', '#e9efe8'];
const GREEN = ['#4f9a52', '#6aae58'];

/** The material picks for one model of an age. Every pick takes the model's seeded random R. */
export function look(age) {
  const L = { age };
  L.lawn = surf('lawn', ['#5f9447', '#679a4c', '#5a8f4a', '#4f8a52'][age]);
  L.curb = surf('conc', '#a9aaa4');
  L.paving = surf('paving', ['#b3aea4', '#c4bcae', '#d6d8d0', '#5d6470'][age]);
  L.asphalt = surf('asphalt', '#4a4d52');
  L.flat = R => surf('flat', age === 3 ? R.pick(['#4b5262', '#3f4654']) : age === 0 ? R.pick(['#6e7276', '#8b8e8f', '#5a5f63']) : R.pick(['#8d9092', '#a3a5a3']));
  L.trim = surf('steel', ['#8c9196', '#6d6f70', '#e4e6e2', '#566070'][age]);
  L.steel = surf('steel', '#9aa1a8');
  L.dark = surf('steel', '#3b4048');
  L.leaf = R => surf('leaf', R.pick(age === 3 ? ['#2f9e8a', '#3f74c8', '#7a5fd0', '#2fae6a'] : age === 2 ? ['#3f8f3f', '#4f9e45', '#2f7f4a'] : ['#4f8a3a', '#5d9440', '#3f7a3f', '#6a9a3a']));
  L.bark = surf('bark', '#5a4634');
  L.sedum = surf('sedum', '#6f9e45');
  L.solar = surf('solar', '#1f3f78');
  L.wood = surf('wood', '#a77b50');
  L.water = surf('water', '#3d8fb8');
  L.pool = surf('water', '#4fc3d9');
  L.glassRoof = glazing(age === 3 ? '#3b5a80' : '#6f9ab4', age === 3 ? '#9fd4ff' : '#ffe2a6');
  L.neon = R => R.pick(STYLES[L.cyber?.style || 'chrome'].neon);
  // walls
  L.houseWall = (R, win = 'house') => {
    if (age === 0) { const p = R.pick(['brick', 'render', 'siding', 'siding']); return facadeMat({ pattern: p, wall: R.pick(p === 'brick' ? BRICK : p === 'render' ? RENDER0 : SIDING), win, bay: 0.09, glass: '#3b5a72', sky: '#a9c3d6', lit: 0.45 }); }
    if (age === 1) { const p = R.pick(['timber', 'render', 'timber']); return facadeMat({ pattern: p, wall: p === 'timber' ? R.pick(TIMBER) : R.pick(['#ecebe6', '#9ea3a6']), win: win === 'none' ? 'none' : 'tall', bay: 0.1, frame: '#3a3f44', glass: '#3f6f8a', lit: 0.5 }); }
    if (age === 2) { const i = R.int(0, 1); return facadeMat({ pattern: 'white', wall: WHITE[i], win: win === 'none' ? 'none' : 'round', band: GREEN[i], bay: 0.1, frame: '#ffffff', glass: '#4f8fa8', lit: 0.5, lights: 'cool' }); }
    return L.cyberWall(R, win === 'none' ? 'louvre' : R.pick(['grid', 'bands']));
  };
  L.aptWall = R => {
    if (age === 0) { const p = R.pick(['brick', 'render', 'concrete', 'brick']); return facadeMat({ pattern: p, wall: R.pick(p === 'brick' ? BRICK : p === 'render' ? RENDER0 : ['#b9b5ab', '#a8a49a', '#c4beb0']), win: p === 'brick' ? 'punched' : 'balcony', bay: 0.16, lit: 0.42 }); }
    if (age === 1) { const i = R.int(0, 2); return facadeMat({ pattern: 'timber', wall: TIMBER[i], win: i ? 'balcony' : 'tall', bay: 0.15, frame: '#33383d', glass: '#3f6f8a', lit: 0.5 }); }
    if (age === 2) { const i = R.int(0, 1); return facadeMat({ pattern: 'white', wall: WHITE[i], win: 'round', band: GREEN[i], bay: 0.15, frame: '#ffffff', glass: '#4f8fa8', lit: 0.5, lights: 'cool' }); }
    return L.cyberWall(R, R.pick(['grid', 'bands', 'louvre']));
  };
  L.officeWall = R => {
    if (age === 0) { if (R.chance(0.5)) { const i = R.int(0, 2); return facadeMat({ pattern: 'concrete', wall: ['#bcb8ae', '#a9a69e', '#cfc9bb'][i], win: 'ribbon', bay: 0.18, glass: GLASS0[i][0], frame: '#8a8f94', lit: 0.4, lights: 'cool' }); } return L.towerWall(R); }
    if (age === 1) return facadeMat({ pattern: 'glass', win: 'curtain', frame: R.pick(TIMBER), glass: '#4f8fb0', sky: '#c4dceb', bay: 0.16, lit: 0.4, lights: 'cool' });
    if (age === 2) { const i = R.int(0, 1); return facadeMat({ pattern: 'white', wall: WHITE[i], win: i ? 'round' : 'ribbon', band: GREEN[i], bay: 0.16, frame: '#ffffff', glass: '#5f9ab0', lit: 0.42, lights: 'cool' }); }
    return L.cyberWall(R, R.pick(['curtain', 'bands', 'grid']));
  };
  L.towerWall = R => {
    if (age === 0) { const [gl, sky, frame] = R.pick(GLASS0); return facadeMat({ pattern: 'glass', win: 'curtain', glass: gl, sky, frame, bay: 0.18, lit: 0.35, lights: 'cool' }); }
    if (age === 1) return facadeMat({ pattern: 'glass', win: 'curtain', glass: '#4f8fb0', sky: '#d2e6f0', frame: R.pick(TIMBER), bay: 0.15, lit: 0.4, lights: 'cool' });
    if (age === 2) return facadeMat({ pattern: 'glass', win: 'curtain', glass: '#5f9ab0', sky: '#dff0ee', frame: '#f6f8f2', bay: 0.16, lit: 0.4, lights: 'cool' });
    return L.cyberWall(R, 'curtain');
  };
  L.shopFront = R => {
    const band = R.pick(age === 3 ? ['#ff4fd8', '#3ff0ff', '#ffb02e'] : AWNING);
    if (age === 3) return L.cyberWall(R, 'curtain');
    const i = R.int(0, 1); return facadeMat({ pattern: age === 0 ? ['brick', 'render'][i] : age === 1 ? 'timber' : 'white', wall: age === 0 ? [BRICK[0], RENDER0[0]][i] : age === 1 ? TIMBER[i] : WHITE[i], win: 'shop', band, bay: 0.14, glass: '#3f6a80' });
  };
  L.indWall = R => {
    if (age === 0) return R.chance(0.3) ? facadeMat({ pattern: 'brick', wall: R.pick(BRICK), win: 'arch', bay: 0.2, lit: 0.2 }) : facadeMat({ pattern: 'metal', wall: R.pick(['#8e959b', '#5f7488', '#9a5b3c']), win: 'high', bay: 0.2, glass: '#5a7080', lit: 0.25 });
    if (age === 1) { const i = R.int(0, 1); return facadeMat({ pattern: ['metal', 'concrete'][i], wall: ['#d9dcd8', '#8d989e'][i], win: 'high', bay: 0.2, lit: 0.3, lights: 'cool' }); }
    if (age === 2) return facadeMat({ pattern: 'white', wall: WHITE[0], win: 'ribbon', band: GREEN[0], bay: 0.2, frame: '#ffffff', glass: '#5f9ab0', lit: 0.3, lights: 'cool' });
    return L.cyberWall(R, R.pick(['louvre', 'bands']));
  };
  L.civicWall = R => {
    if (age === 0) return facadeMat({ pattern: 'stone', wall: R.pick(['#d8cfbd', '#c9bfa9', '#b9b3a6']), win: 'arch', bay: 0.16, frame: '#e9e2d2', lit: 0.4 });
    if (age === 1) return facadeMat({ pattern: 'timber', wall: R.pick(TIMBER), win: 'tall', bay: 0.15, frame: '#30353a', lit: 0.45 });
    if (age === 2) { const i = R.int(0, 1); return facadeMat({ pattern: 'white', wall: WHITE[i], win: 'round', band: GREEN[i], bay: 0.15, frame: '#ffffff', glass: '#5f9ab0', lit: 0.45, lights: 'cool' }); }
    return L.cyberWall(R, R.pick(['grid', 'curtain']));
  };
  L.blank = (R, wall) => facadeMat({ pattern: age === 0 ? 'concrete' : age === 1 ? 'timber' : 'white', wall: wall || (age === 0 ? '#bdb8ac' : age === 1 ? '#b98a5a' : '#eef0ea'), win: 'none' });
  L.cyberWall = (R, kind) => { L.cyber ||= { style: R.pick(CYBER_STYLES) }; return cyberMat(L.cyber.style, kind, R.int(1, 2), 0.45); };
  L.roofTile = R => age === 0 ? surf(R.chance(0.3) ? 'slate' : 'tiles', R.pick(TILE)) : age === 1 ? surf('seam', R.pick(['#6a7178', '#7d766b', '#5f6e78'])) : age === 2 ? L.sedum : surf('seam', '#4b5262');
  L.accent = R => age === 3 ? glow(R.pick(STYLES[L.cyber?.style || 'chrome'].neon), 0.4) : age === 2 ? glow('#b8ffcf', 0.08, 0.7) : glow('#ffd18a', 0, 0.7);
  return L;
}

// ---------------------------------------------------------------------------------------------------------------
// Shared dressing
// ---------------------------------------------------------------------------------------------------------------
export const MARGIN = 0.06;

/** The lot: a thin slab inside the margin, `top` its surface (lawn, paving…). Returns its top height. */
export function lot(k, L, w, d, top) { k.box(w - 2 * MARGIN, G0, d - 2 * MARGIN, 0, 0, 0, { side: L.curb, top }); return G0; }

/** Storeys of wall with a roof cap (a slab proud of the walls by 1 cm). o: { w, d, x, z, y, floors | h, wall, roof, trim,
 *  cap (default true), skip }. Returns the top of the cap. */
export function block(k, L, o) {
  const { w, d, x = 0, z = 0, y = G0, wall, roof, cap = true } = o;
  const h = o.h ?? o.floors * FLOOR;
  k.box(w, h, d, x, y, z, { side: wall, top: cap ? false : (roof ?? false), skip: o.skip });
  if (!cap) return y + h;
  return k.box(w + 0.02, 0.028, d + 0.02, x, y + h, z, { side: o.trim || L.trim, top: roof });
}
/** A round / elliptic block with a cap. */
export function round(k, L, o) {
  const { r, rt = r, x = 0, z = 0, y = G0, seg = 10, wall, roof, sx = 1, sz = 1, a0 = 0 } = o;
  const h = o.h ?? o.floors * FLOOR;
  k.frustum(r, rt, h, seg, x, y, z, { side: wall, top: false, sx, sz, a0 });
  return k.frustum(rt + 0.012, rt + 0.012, 0.028, seg, x, y + h, z, { side: o.trim || L.trim, top: roof, sx, sz, a0 });
}

/** AC units / chillers spread over a roof region on a grid (never overlapping). */
export function acUnits(k, L, R, w, d, x, z, y, n = 3, s = 0.07) {
  const cols = Math.max(1, Math.floor(w / (s * 1.8))), rows = Math.max(1, Math.floor(d / (s * 2.2)));
  const slots = []; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) slots.push([i, j]);
  const hv = surf('hvac', '#c4c9cd');
  for (let t = 0; t < Math.min(n, slots.length); t++) {
    const [i, j] = slots.splice(R.int(0, slots.length - 1), 1)[0];
    const cx = x - w / 2 + (i + 0.5) * (w / cols), cz = z - d / 2 + (j + 0.5) * (d / rows);
    k.box(s, 0.045, s * 1.25, cx, y, cz, { side: L.steel, top: hv });
  }
}
/** Rows of tilted solar panels over a w × d region (tilted toward +z). */
export function solarRows(k, L, w, d, x, z, y, pitch = 0.16) {
  const n = Math.max(1, Math.floor(d / pitch)), pd = Math.min(pitch * 0.72, d);
  for (let i = 0; i < n; i++) k.wedge(w, pd, 0.045, 0.012, x, y, z - d / 2 + pitch * (i + 0.5), { side: L.dark, roof: L.solar });
}
/** A green roof patch with a deck strip, planters and a tree or two. */
export function greenRoof(k, L, R, w, d, x, z, y, { trees = 2 } = {}) {
  const top = k.box(w - 0.04, 0.016, d - 0.04, x, y, z, { side: L.trim, top: L.sedum });
  if (w > 0.3 && d > 0.24) k.box(w * 0.35, 0.006, d * 0.3, x + w * 0.18, top, z + d * 0.18, { side: L.wood, top: L.wood });
  // spread over the patch and each a different size, so two canopies never share a face plane (rule 83)
  const s0 = R.range(0.42, 0.55) * Math.min(1, Math.max(w, d) * 1.6);
  for (let i = 0; i < trees; i++) {
    const s = s0 * (1 - 0.2 * i), r = treeR(s), cl = (v, h) => Math.max(-Math.max(0, h - r), Math.min(Math.max(0, h - r), v));   // the canopy stays over the patch
    tree(k, L, R, x + cl(((i % 2 ? 0.22 : -0.24) + R.range(-0.04, 0.04)) * w, w / 2), z + cl(((i % 2 ? 0.12 : -0.22) + R.range(-0.04, 0.04)) * d, d / 2), top, s);
  }
  return top;
}
/** A tree: tapered trunk + one or two leafy canopies. s ≈ its height in units (0.6 ≈ 10 m). */
export function tree(k, L, R, x, z, y, s = 0.6, leaf = L.leaf(R)) {
  k.frustum(0.03 * s, 0.018 * s, 0.55 * s, 4, x, y, z, { side: L.bark, top: false, a0: 0.4 });
  const r = 0.26 * s;
  k.blob(r, x, y + 0.62 * s, z, { mat: leaf, squash: 0.85 });
  if (s > 0.45 && R.chance(0.5)) k.blob(r * 0.62, x + r * 0.35, y + 0.88 * s, z - r * 0.2, { mat: leaf, squash: 0.9, seg: 5 });
  if (L.age === 3) k.box(0.025, 0.025, 0.025, x, y + 0.62 * s + r * 0.85, z, { side: glow(R.pick(['#5ff8ff', '#e08bff', '#b6ff5f']), 0.3) });
}
/** The radius a tree of size s spreads to (to keep it inside its lot). */
export const treeR = s => 0.26 * s + 0.01;
/** A helipad (ring + cross marking) on a low octagon deck, with four lights. */
export function helipad(k, L, r, x, z, y) {
  const top = k.frustum(r, r, 0.022, 8, x, y, z, { side: L.dark, top: surf('pad'), a0: Math.PI / 8 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.box(0.018, 0.012, 0.018, x + Math.cos(a) * r * 0.82, top, z + Math.sin(a) * r * 0.82, { side: glow('#7dff6a', 0.5) }); }
  return top;
}
/** A chimney stack: tapered, soot top, two bands (red + white in Today), a red beacon. */
export function chimney(k, L, r, h, x, z, y, { mat = surf('conc', '#c9c6be'), bands = true } = {}) {
  k.frustum(r, r * 0.8, h, 8, x, y, z, { side: mat, top: surf('flat', '#26282b') });
  if (bands) for (const t of [0.72, 0.86]) { const rr = r * (1 - 0.2 * (t + 0.05)) + 0.005; k.frustum(rr, rr, h * 0.06, 8, x, y + h * t, z, { side: surf('conc', t < 0.8 ? '#b8322b' : '#eeeeea'), top: false }); }
  beacon(k, x + r * 0.6, y + h, z);
}
export function beacon(k, x, y, z, color = '#ff3030', s = 0.026) { k.box(s, s, s, x, y, z, { side: glow(color, 0.85) }); }
/** A tank: a cylinder with a domed top (water, gas, silos). */
export function tank(k, L, r, h, x, z, y, mat = L.steel, seg = 8) { const t = k.frustum(r, r, h, seg, x, y, z, { side: mat, top: false }); return k.dome(r, x, t, z, { mat, seg, rings: 2, squash: 0.45 }); }
/** Neon strips standing on a cap's top along its edges (w × d at height y). */
export function neonEdges(k, w, d, x, z, y, color, t = 0.014) {
  const m = glow(color, 0.35);
  k.box(w - t, t, t, x, y, z + d / 2 - t / 2, { side: m }); k.box(w - t, t, t, x, y, z - d / 2 + t / 2, { side: m });
  k.box(t, t, d - 3 * t, x + w / 2 - t / 2, y, z, { side: m }); k.box(t, t, d - 3 * t, x - w / 2 + t / 2, y, z, { side: m });
}
/** A sign board: a flat slab whose +z face carries a word-free sign (board = Today's shop sign, holo = Neon Age). */
export function signBoard(k, L, R, w, h, x, z, y, kind = 'board', ry = 0) {
  const c = kind === 'holo' ? R.pick(['#3ff0ff', '#ff4fd8', '#7dff6a', '#ffb02e']) : R.pick(['#c0392b', '#2a6fb0', '#2a8c6a', '#e08a1e', '#6c3483']);
  k.push(x, z, ry);
  k.box(w, h, 0.02, 0, y, 0, { side: L.dark, skip: '+z' });
  k.face(signMat(kind, c, R.int(1, 6)), [[-w / 2, y, 0.0101], [w / 2, y, 0.0101], [w / 2, y + h, 0.0101], [-w / 2, y + h, 0.0101]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1]);
  k.pop();
}
/** A thin fence / rail along chosen sides of a w × d rectangle. */
export function fence(k, mat, w, d, x, z, y, sides = '-z+x-x', h = 0.06, t = 0.008) {
  if (sides.includes('-z')) k.box(w, h, t, x, y, z - d / 2 + t / 2, { side: mat });
  if (sides.includes('+z')) k.box(w, h, t, x, y, z + d / 2 - t / 2, { side: mat });
  if (sides.includes('+x')) k.box(t, h, d - 2 * t, x + w / 2 - t / 2, y, z, { side: mat });
  if (sides.includes('-x')) k.box(t, h, d - 2 * t, x - w / 2 + t / 2, y, z, { side: mat });
}
/** A swimming pool / pond: coping, then water a few mm higher inside it. */
export function pool(k, L, w, d, x, z, y, water = L.pool) {
  const t = k.box(w, 0.004, d, x, y, z, { side: L.curb, top: surf('paving', '#d8d4ca') });
  k.box(w - 0.03, 0.003, d - 0.03, x, t, z, { side: L.curb, top: water });
}
/** A flat strip on the ground (paths, driveways, parking). */
export function strip(k, mat, w, d, x, z, y, h = 0.003) { return k.box(w, h, d, x, y, z, { side: mat, top: mat }); }
/** A low planter box with a shrub (Neon Age: glowing bulbs). */
export function planter(k, L, R, x, z, y, s = 0.06) {
  const t = k.box(s, 0.03, s, x, y, z, { side: L.curb, top: L.sedum });
  k.blob(s * 0.45, x, t + s * 0.2, z, { mat: L.leaf(R), squash: 0.8, seg: 5 });
  if (L.age === 3) k.box(0.014, 0.014, 0.014, x, t + s * 0.5, z, { side: glow(R.pick(['#5ff8ff', '#e08bff', '#b6ff5f']), 0.3) });
}
/** A small vertical-axis wind turbine (Green Age roofs). */
export function smallTurbine(k, L, x, z, y, h = 0.18) {
  k.frustum(0.008, 0.008, h * 0.55, 4, x, y, z, { side: L.trim, top: false });
  k.frustum(0.03, 0.03, h * 0.45, 5, x, y + h * 0.55, z, { side: surf('steel', '#eef2ee'), top: surf('steel', '#eef2ee') });
}
/** A water tank on a roof (Today's walk-ups and towers): staves + conical cap on short legs. */
export function roofTank(k, L, x, z, y, r = 0.06) {
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.01, 0.04, 0.01, x + a * r * 0.6, y, z + b * r * 0.6, { side: L.dark });
  const t = k.frustum(r, r, 0.1, 8, x, y + 0.04, z, { side: L.wood, top: false });
  k.frustum(r + 0.006, 0.004, 0.04, 8, x, t, z, { side: L.dark, top: false });
}
/** A lamp post: a slim pole and a lit head (warm in Today, white in Smart / Green, neon in Neon). */
export function lampPost(k, L, R, x, z, y, h = 0.26) {
  k.frustum(0.008, 0.006, h, 4, x, y, z, { side: L.dark, top: false });
  k.box(0.04, 0.014, 0.04, x, y + h, z, { side: glow(L.age === 3 ? L.neon(R) : L.age === 0 ? '#ffd18a' : '#f2f6ff', 0.15) });
}
/** An antenna mast with a red beacon. */
export function antenna(k, L, x, z, y, h) { k.frustum(0.01, 0.006, h, 4, x, y, z, { side: L.dark, top: false }); beacon(k, x, y + h, z); }

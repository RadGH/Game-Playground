// Biome Kit — farm crops (2026-12-01, for Larkfield; PLAN G17: crops are code-built textured plants in a Biome Kit module,
// not a new kit). Every crop × growth stage is one small mesh (≤ 300 triangles a plant when ripe) on ONE code-painted crop
// atlas (leaf, frilly leaf, blade, frond, trefoil, round leaf, petal, skins, curd, stem, soil, bark, pod — painted in code,
// so nothing is ever untextured: lessons rule 77; a Codex paint-over can replace the picture later, same cells). A field
// is drawn instanced: ONE draw per crop × stage, however many tiles hold it.
//
//   import { cropList, cropGeometry, cropMaterial, createCropField, paintCropAtlas, debrisList, debrisSpec, makeStick } from '<path>/biomekit/js/crops.js';
//   cropList()                          → ['radish', 'spinach', …]  (data/crops-look.json)
//   cropGeometry(id, stage)             stage 0..4 or 'spent' → BufferGeometry (position, normal, uv, color), y up from the soil
//   cropMaterial()                      the one shared material (atlas, vertex tints, alpha-tested leaves); userData.kind = 'leaf'
//   createCropField({ max })            → { group, set(list), stats }   list = [{ crop, stage, x, y, z, rot?, scale? }]
//                                       group holds one InstancedMesh per crop × stage in the list (draw calls = that count)
//   paintCropAtlas(size = 256)          → { size, data: Uint8Array RGBA, cells }  (pure; the picture the material wears)
//   debrisList() / debrisSpec(kind)     farm debris: weeds, tall weeds, stones, sticks, stumps → who draws it (Biome Kit prop,
//                                       Tree Kit deadwood, or makeStick() here)
// The look rows are data (data/crops-look.json): habit, height (sized against a 1.8 m person), spread, leaves, colours, fruit.
import * as THREE from 'three';

const LOOK = await fetchJson(new URL('../data/crops-look.json', import.meta.url));
async function fetchJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  return (await fetch(url)).json();
}

export const CROP_LOOKS = LOOK;
export const STAGES = [0, 1, 2, 3, 4];
export const cropList = () => Object.keys(LOOK.crops).filter(k => !k.startsWith('_'));

// ------------------------------------------------------------------ the atlas (4 × 4 cells, painted in code)
export const CELLS = { broad: 0, frilly: 1, blade: 2, frond: 3, trefoil: 4, round: 5, petal: 6, skin: 7, bumpy: 8, stem: 9, soil: 10, bark: 11, pod: 12, flowerhead: 13 };
const GRID = 4;
function hash(x, y, s = 1) { let h = (x * 374761393 + y * 668265263 + s * 974634917) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Paint the crop atlas: size × size RGBA, rows bottom-up (row 0 = v 0). Leaf cells are white-green with veins + alpha;
 *  skins and stems are near-white (vertex colours tint them); soil and bark carry their own colour. Same bytes every time. */
export function paintCropAtlas(size = 256) {
  const data = new Uint8Array(size * size * 4), C = size / GRID;
  const put = (x, y, r, g, b, a = 255) => { const o = (y * size + x) * 4; data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a; };
  const leafShape = (u, v, kind) => {        // u across 0..1 (0.5 = the midrib), v base 0 → tip 1: { inside, vein }
    const x = u - 0.5;
    if (kind === 'blade') { const w = 0.2 * (1 - v * v * 0.85); return { inside: Math.abs(x) < w, vein: Math.abs(x) < 0.025 }; }
    if (kind === 'frond') { const stem = Math.abs(x) < 0.03; const lobe = (v * 9) % 1, w = 0.42 * (1 - v) * (0.35 + 0.65 * Math.sin(Math.PI * lobe)); return { inside: stem || (Math.abs(x) < w && v > 0.08), vein: stem }; }
    if (kind === 'trefoil') { const lobes = [[0.5, 0.78], [0.25, 0.42], [0.75, 0.42]]; const ins = lobes.some(([cx, cy]) => Math.hypot(u - cx, (v - cy) * 1.1) < 0.24); return { inside: ins || (Math.abs(x) < 0.03 && v < 0.5), vein: Math.abs(x) < 0.02 || lobes.some(([cx, cy]) => Math.abs(Math.atan2(v - cy, u - cx) % 0.8) < 0.06) }; }
    if (kind === 'round') { const r = Math.hypot(x, v - 0.55); const ins = r < 0.42 * (1 + 0.04 * Math.sin(Math.atan2(v - 0.55, x) * 9)) || (Math.abs(x) < 0.03 && v < 0.2); const a = Math.atan2(v - 0.55, x); return { inside: ins, vein: Math.abs(x) < 0.025 && v < 0.55 || (r < 0.4 && Math.abs(((a + Math.PI) * 7 / (2 * Math.PI)) % 1 - 0.5) < 0.05) }; }
    if (kind === 'petal') { const w = 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)), 0.6); return { inside: Math.abs(x) < w, vein: Math.abs(x) < 0.015 }; }
    if (kind === 'pod') { const w = 0.3 * Math.pow(Math.sin(Math.PI * v), 0.5); return { inside: Math.abs(x) < w, vein: false }; }
    // broad / frilly: a leaf shape, frilly with a wavy edge
    let w = 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.75);
    if (kind === 'frilly') w *= 0.88 + 0.12 * Math.sin(v * 46 + u * 3);
    const side = Math.abs(((v * 7 + Math.abs(x) * 5) % 1) - 0.5) < 0.05 && Math.abs(x) < w * 0.85;
    return { inside: Math.abs(x) < w && v > 0.02, vein: Math.abs(x) < 0.02 + 0.015 * (1 - v) || side };
  };
  const paintCell = (cell, fn) => { const cx = cell % GRID, cy = Math.floor(cell / GRID); for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) { const c = fn((px + 0.5) / C, (py + 0.5) / C, px, py); put(cx * C + px, cy * C + py, ...c); } };
  for (const [name, cell] of Object.entries(CELLS)) {
    if (['broad', 'frilly', 'blade', 'frond', 'trefoil', 'round', 'petal', 'pod'].includes(name)) paintCell(cell, (u, v, px, py) => {
      const s = leafShape(u, v, name); if (!s.inside) return [200, 220, 180, 0];
      const n = hash(px, py, cell), edge = (name === 'petal' ? 0.86 + 0.14 * v : 1) * (0.92 + 0.08 * n);
      let r = 236 * edge, g = 244 * edge, b = 226 * edge;
      if (s.vein) { r *= 1.06; g *= 1.04; b *= 0.96; }
      if (name === 'pod') { const bump = Math.sin(v * Math.PI * 10); r *= 0.92 + 0.08 * bump; g *= 0.92 + 0.08 * bump; }
      return [Math.min(255, r), Math.min(255, g), Math.min(255, b), 255];
    });
    else if (name === 'skin') paintCell(cell, (u, v, px, py) => { const n = hash(px, py, 7), sp = hash(px >> 1, py >> 1, 9) < 0.06 ? 0.86 : 1; const k = (0.93 + 0.07 * n) * sp; return [245 * k, 245 * k, 240 * k, 255]; });
    else if (name === 'bumpy') paintCell(cell, (u, v, px, py) => { const b = Math.hypot(((u * 8) % 1) - 0.5, ((v * 8 + Math.floor(u * 8) * 0.5) % 1) - 0.5); const k = (b < 0.38 ? 1 - b * 0.35 : 0.8) * (0.94 + 0.06 * hash(px, py, 8)); return [248 * k, 246 * k, 236 * k, 255]; });
    else if (name === 'flowerhead') paintCell(cell, (u, v, px, py) => { const r = Math.hypot(u - 0.5, v - 0.5), a = Math.atan2(v - 0.5, u - 0.5); const petal = r < 0.46 * (0.8 + 0.2 * Math.cos(a * 12)), k = 0.9 + 0.1 * hash(px, py, 14); if (!petal) return [240, 240, 230, 0]; return r < 0.12 ? [250 * k, 228 * k, 150 * k, 255] : [252 * k, 250 * k, 246 * k, 255]; });
    else if (name === 'stem') paintCell(cell, (u, v, px, py) => { const k = 0.88 + 0.12 * Math.sin(u * Math.PI * 6) * 0.5 + 0.04 * hash(px, py, 3); return [232 * k, 240 * k, 220 * k, 255]; });
    else if (name === 'soil') paintCell(cell, (u, v, px, py) => { const n = hash(px, py, 11), crumb = hash(px >> 2, py >> 2, 12); const k = 0.75 + 0.35 * n * crumb; return [96 * k, 70 * k, 48 * k, 255]; });
    else if (name === 'bark') paintCell(cell, (u, v, px, py) => { const groove = Math.abs(Math.sin(u * Math.PI * 7 + Math.sin(v * 9) * 0.6)); const k = 0.7 + 0.3 * groove + 0.08 * hash(px, py, 13); return [128 * k, 98 * k, 70 * k, 255]; });
  }
  // the unused cells: a soft grey (never sampled; keeps mip-maps calm)
  for (let cell = Object.keys(CELLS).length; cell < GRID * GRID; cell++) paintCell(cell, () => [200, 200, 200, 255]);
  return { size, data, cells: CELLS };
}
const cellUV = (cell, u, v) => { const cx = cell % GRID, cy = Math.floor(cell / GRID), pad = 0.02; return [(cx + pad + u * (1 - 2 * pad)) / GRID, (cy + pad + v * (1 - 2 * pad)) / GRID]; };

// ------------------------------------------------------------------ a tiny triangle builder (position, uv, colour)
function builder() {
  const pos = [], uv = [], col = [];
  const c3 = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  return {
    pos, uv, col,
    /** a triangle: points [x, y, z], uvs [u, v] (cell-local 0..1), colours [r, g, b] */
    tri(cell, p, t, k) { for (let i = 0; i < 3; i++) { pos.push(...p[i]); uv.push(...cellUV(cell, ...t[i])); col.push(...k[i]); } },
    c3,
  };
}
// point helpers: a local frame (yaw about y, then pitch the part up from lying along +z)
const rot = (p, yaw) => [p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw), p[1], -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A leaf card along a bending curve: 3 rows (base, middle, tip) × 3 across (left, midrib, right), folded on the midrib
 *  → 8 triangles. base [x, y, z]; yaw = which way it points; rise = how steeply it leaves the base (radians up from flat);
 *  droop = how much the tip bends down. Tinted from `dark` at the base to `colour` at the tip. */
function leaf(B, cell, base, yaw, len, wid, rise, droop, dark, colour, fold = 0.18) {
  const rows = [0, 0.5, 1].map(t => {
    const a = rise - droop * t * t, along = len * t;
    // the curve: integrate the angle (two steps are enough for 3 rows)
    return { t, a };
  });
  let p = [0, 0, 0]; const ctr = [p];
  for (let i = 1; i < 3; i++) { const a = rows[i].a, seg = len / 2; p = [0, p[1] + Math.sin(a) * seg, p[2] + Math.cos(a) * seg]; ctr.push(p); }
  const w = [wid * 0.2, wid * 0.5, wid * 0.05];
  const pts = ctr.map((c, i) => [-1, 0, 1].map(s => add(base, rot([s * w[i], c[1] + (s ? -fold * w[i] : 0), c[2]], yaw))));
  const cols = [0, 0.5, 1].map(t => mix(dark, colour, Math.min(1, t * 1.3)));
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const u0 = j * 0.5, u1 = u0 + 0.5, v0 = i * 0.5, v1 = v0 + 0.5;
    const a = pts[i][j], b = pts[i][j + 1], c = pts[i + 1][j + 1], d = pts[i + 1][j];
    B.tri(cell, [a, b, c], [[u0, v0], [u1, v0], [u1, v1]], [cols[i], cols[i], cols[i + 1]]);
    B.tri(cell, [a, c, d], [[u0, v0], [u1, v1], [u0, v1]], [cols[i], cols[i + 1], cols[i + 1]]);
  }
}
/** a thin 4-sided stem from a to b (8 triangles) */
function stem(B, a, b, r, colour, cell = CELLS.stem) {
  const ring = (c, rr) => [0, 1, 2, 3].map(i => { const t = i / 4 * Math.PI * 2; return add(c, [Math.cos(t) * rr, 0, Math.sin(t) * rr]); });
  const A = ring(a, r), Bv = ring(b, r * 0.7), k = colour;
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, u0 = i / 4, u1 = (i + 1) / 4; B.tri(cell, [A[i], A[j], Bv[j]], [[u0, 0], [u1, 0], [u1, 1]], [k, k, k]); B.tri(cell, [A[i], Bv[j], Bv[i]], [[u0, 0], [u1, 1], [u0, 1]], [k, k, k]); }
}
/** a lathe ball (n around × m rings): roots, heads, berries, bulbs. sy squashes it; top = how much of it shows above the soil */
function ball(B, c, r, colour, { n = 6, m = 4, sy = 1, cell = CELLS.skin, tip = null } = {}) {
  const P = []; for (let k = 0; k <= m; k++) { const ph = Math.PI * k / m, row = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; row.push(add(c, [Math.sin(ph) * Math.cos(t) * r, -Math.cos(ph) * r * sy, Math.sin(ph) * Math.sin(t) * r])); } P.push(row); }
  const kc = k => tip && k === m ? tip : colour;
  for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, u0 = i / n, u1 = (i + 1) / n, v0 = k / m, v1 = (k + 1) / m;
    if (k > 0) B.tri(cell, [P[k][i], P[k][j], P[k + 1][j]], [[u0, v0], [u1, v0], [u1, v1]], [kc(k), kc(k), kc(k + 1)]);
    if (k < m - 1) B.tri(cell, [P[k][i], P[k + 1][j], P[k + 1][i]], [[u0, v0], [u1, v1], [u0, v1]], [kc(k), kc(k + 1), kc(k + 1)]);
  }
}
/** the seed mound: a low hexagon of soil (6 triangles) */
function mound(B, r, h) {
  const k = [1, 1, 1];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2; B.tri(CELLS.soil, [[0, h, 0], [Math.cos(a) * r, 0.005, Math.sin(a) * r], [Math.cos(b) * r, 0.005, Math.sin(b) * r]], [[0.5, 0.5], [0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2], [0.5 + Math.cos(b) / 2, 0.5 + Math.sin(b) / 2]], [k, k, k]); }
}
/** a flat card facing up-ish (a flower head, a petal) */
function card(B, cell, c, size, yaw, tilt, colour) {
  const h = size / 2, P = [[-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h]].map(p => { const y = p[2] * Math.sin(tilt), z = p[2] * Math.cos(tilt); return add(c, rot([p[0], y, z], yaw)); });
  const k = colour;
  B.tri(cell, [P[0], P[1], P[2]], [[0, 0], [1, 0], [1, 1]], [k, k, k]); B.tri(cell, [P[0], P[2], P[3]], [[0, 0], [1, 1], [0, 1]], [k, k, k]);
}
const GOLD = 2.39996;           // the golden angle: leaves spread evenly round a centre

// ------------------------------------------------------------------ one crop at one stage
function buildPlant(id, stage) {
  const L = LOOK.crops[id]; if (!L) throw new Error(`biomekit crops: no crop "${id}" (data/crops-look.json)`);
  const spent = stage === 'spent', st = spent ? 3 : stage;
  const B = builder(), sc = LOOK.stageScale[st], H = L.height * sc, R = L.spread / 2 * sc;
  const colour = B.c3(spent ? LOOK.spent.leaf : L.colour), dark = B.c3(spent ? LOOK.spent.dark : L.dark), droopX = spent ? LOOK.spent.droop : 0;
  const cell = CELLS[L.leaf] ?? CELLS.broad, nLeaves = Math.max(1, Math.round(L.leaves * LOOK.stageLeaves[st])), ripe = st === 4 && !spent, flowering = st >= 3 && !spent;
  if (st <= 1) mound(B, 0.16 + 0.04 * st, 0.03);
  if (st === 0) { const sp = Math.min(0.06, L.height * LOOK.stageScale[0]); leaf(B, CELLS.blade, [0, 0.02, 0], 0.4, sp, 0.03, 1.3, 0.2, dark, colour); leaf(B, CELLS.blade, [0, 0.02, 0], 3.5, sp * 0.85, 0.03, 1.2, 0.2, dark, colour); return B; }
  const fruitC = L.fruit ? B.c3(spent ? LOOK.spent.dark : L.fruit.colour) : null;
  switch (L.habit) {
    case 'rosette': case 'root': case 'head': case 'berry': case 'clover': {
      const cup = L.cup ?? 0, upright = L.upright ?? 0.35, low = L.habit === 'clover' || L.habit === 'berry';
      for (let i = 0; i < nLeaves; i++) {
        const yaw = i * GOLD, inner = 1 - i / Math.max(1, nLeaves), len = (L.habit === 'clover' ? R * 0.5 : L.habit === 'berry' || L.stalk ? R : Math.max(R, Math.hypot(H, R * 0.8))) * (0.75 + 0.25 * (1 - inner)) * (L.habit === 'head' ? 1.1 : 1);
        const droop = (low ? 0.4 : 0.5 + 0.4 * (1 - inner)) + droopX;
        // tall rosettes (rhubarb, carrot tops, radish leaves) climb to their height: the leaf is long enough and steep enough
        const tall = !low && !L.stalk ? Math.atan2(H, R * 0.8) + droop * 0.35 : 0;
        const rise = low ? 0.75 + 0.3 * inner : Math.max(tall * (0.8 + 0.2 * inner), upright + cup * inner + 0.3 * inner);
        const at = L.habit === 'clover' ? [Math.cos(yaw) * R * 0.45 * (i % 3) / 2, 0, Math.sin(yaw) * R * 0.45 * (i % 3) / 2] : [0, 0.01, 0];
        if (L.stalk) stem(B, at, add(at, rot([0, H * 0.75, R * 0.55], yaw)), 0.012, B.c3(spent ? LOOK.spent.dark : L.stalk));
        const base = L.stalk ? add(at, rot([0, H * 0.75, R * 0.55], yaw)) : at;
        leaf(B, cell, base, yaw, L.stalk ? R * 0.65 : len, (L.stalk ? R * 0.7 : len * 0.62), L.stalk ? 0.15 : rise, droop, dark, colour);
      }
      if (ripe && L.habit === 'root') ball(B, [0, L.fruit.size * (L.fruit.show * 2 - 1), 0], L.fruit.size, fruitC, { n: 6, m: 4, sy: 1.1 });
      if (st >= 3 && L.habit === 'head') ball(B, [0, L.fruit.size * 0.8, 0], L.fruit.size * (ripe ? 1 : 0.65), fruitC, { n: ripe ? 8 : 6, m: ripe ? 5 : 4, sy: 0.85, cell: L.fruit.shape === 'curd' ? CELLS.bumpy : CELLS.skin });
      if (L.habit === 'berry') {
        if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.flowerhead, [Math.cos(i * 2.6) * R * 0.5, H * 0.8, Math.sin(i * 2.6) * R * 0.5], 0.04, i, 0.3, B.c3(L.flower.colour));
        if (ripe) for (let i = 0; i < L.fruit.n; i++) ball(B, [Math.cos(i * GOLD + 1) * R * 0.75, L.fruit.size, Math.sin(i * GOLD + 1) * R * 0.75], L.fruit.size, fruitC, { n: 4, m: 3, sy: 1.3, cell: CELLS.bumpy });
      }
      if (L.habit === 'clover' && flowering) for (let i = 0; i < L.flower.n; i++) { const a = i * GOLD; stem(B, [Math.cos(a) * R * 0.3, 0, Math.sin(a) * R * 0.3], [Math.cos(a) * R * 0.3, H, Math.sin(a) * R * 0.3], 0.005, colour); card(B, CELLS.flowerhead, [Math.cos(a) * R * 0.3, H, Math.sin(a) * R * 0.3], 0.05, a, 0.2, B.c3(L.flower.colour)); }
      break;
    }
    case 'bulb': case 'flower': case 'spears': {
      for (let i = 0; i < nLeaves; i++) { const yaw = i * GOLD; leaf(B, CELLS.blade, [0, 0.01, 0], yaw, H * (L.habit === 'flower' ? 0.6 : 0.95), L.spread * 0.35 * sc, 1.25 - 0.1 * (i % 3), 0.35 + droopX * 2, dark, colour, 0.05); }
      if (L.habit === 'bulb' && ripe) ball(B, [0, L.fruit.size * (L.fruit.show * 2 - 1), 0], L.fruit.size, fruitC, { n: 6, m: 4, sy: 0.9 });
      if (L.habit === 'flower') {
        stem(B, [0, 0, 0], [0, H, 0], 0.008, colour);
        if (flowering) { const fc = B.c3(spent ? LOOK.spent.dark : L.fruit.colour), s = L.fruit.size * (ripe ? 1 : 0.6); for (let p = 0; p < 6; p++) card(B, CELLS.petal, add([0, H, 0], rot([0, s * 0.45, s * 0.25], p * Math.PI / 3)), s, p * Math.PI / 3, 1.2 - (ripe ? 0.25 : 0), fc); }
      }
      if (L.habit === 'spears' && st >= 2) for (let i = 0; i < L.fruit.n; i++) { const a = i * GOLD, at = [Math.cos(a) * R * 0.45, 0, Math.sin(a) * R * 0.45], h = H * (0.6 + 0.4 * ((i * 0.37) % 1)); stem(B, at, add(at, [0, h, 0]), L.fruit.size, fruitC, CELLS.skin); ball(B, add(at, [0, h, 0]), L.fruit.size * 1.1, B.c3(spent ? LOOK.spent.dark : L.fruit.tip), { n: 4, m: 2, sy: 1.6 }); }
      break;
    }
    case 'bush': {
      const n = Math.max(2, Math.round(5 * LOOK.stageLeaves[st]));
      for (let s = 0; s < n; s++) {
        const a = s * GOLD, top = [Math.cos(a) * R * 0.5, H * (0.7 + 0.3 * ((s * 0.43) % 1)), Math.sin(a) * R * 0.5];
        stem(B, [0, 0, 0], top, 0.012, dark);
        for (let k = 0; k < Math.ceil(nLeaves / n); k++) leaf(B, cell, mix([0, 0, 0], top, 0.55 + 0.45 * k / 3), a + (k - 1) * 0.9, R * 0.45, R * 0.3, 0.3, 0.6 + droopX, dark, colour);
      }
      if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.flowerhead, [Math.cos(i * 1.7) * R * 0.35, H * 1.02, Math.sin(i * 1.7) * R * 0.35], 0.06, i, 0.2, B.c3(L.flower.colour));
      if (ripe && L.fruit) for (let i = 0; i < L.fruit.n; i++) ball(B, [Math.cos(i * 3) * R * 0.3, 0.02, Math.sin(i * 3) * R * 0.3], L.fruit.size, fruitC, { n: 5, m: 3, sy: 0.75 });
      break;
    }
    case 'vine': {
      // two canes and a tie (sweet peas / peas climb them); stems wind up, leaves along, flowers or pods near the top
      const cane = B.c3('#c8a878');
      if (L.canes) for (const s of [-1, 1]) stem(B, [s * 0.12, 0, 0], [s * 0.1, L.height * 1.05, 0], 0.012, cane, CELLS.bark);
      const n = 2, per = Math.ceil(nLeaves / n);
      for (let v = 0; v < n; v++) {
        const s = v ? 1 : -1, pts = [0, 0.33, 0.66, 1].map(t => [s * 0.1 + Math.sin(t * 6 + v) * 0.05, H * t, Math.cos(t * 6 + v) * 0.05]);
        for (let i = 0; i < 3; i++) stem(B, pts[i], pts[i + 1], 0.008, dark);
        for (let k = 0; k < per; k++) { const t = (k + 1) / (per + 1), p = [s * 0.1, H * t, 0]; leaf(B, cell, p, k * 2.1 + v, R * 0.45, R * 0.4, 0.2, 0.5 + droopX, dark, colour); }
      }
      if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.petal, [(i % 2 ? 1 : -1) * 0.16, H * (0.6 + 0.4 * i / L.flower.n), 0.05], 0.06, i * 1.3, 1.1, B.c3(L.flower.colour));
      if (ripe && L.fruit?.shape === 'pod') for (let i = 0; i < L.fruit.n; i++) { const p = [(i % 2 ? 1 : -1) * 0.15, H * (0.35 + 0.5 * i / L.fruit.n), 0.06]; card(B, CELLS.pod, p, L.fruit.size, i * 1.1, 1.45, fruitC); card(B, CELLS.pod, p, L.fruit.size, i * 1.1 + Math.PI / 2, 1.45, fruitC); }
      break;
    }
    default: throw new Error(`biomekit crops: unknown habit "${L.habit}" for ${id}`);
  }
  return B;
}

const geoCache = new Map();
/** One crop at one stage (0..4 or 'spent') as a BufferGeometry — cached; the same for every tile that grows it. */
export function cropGeometry(id, stage) {
  const key = id + ':' + stage;
  if (!geoCache.has(key)) {
    const B = buildPlant(id, stage), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.computeVertexNormals();
    // leaves are double-sided cards: point their normals up a little so the sun lights both faces alike
    const N = g.getAttribute('normal'); for (let i = 0; i < N.count; i++) { const ny = N.getY(i); if (ny < 0.2) N.setY(i, 0.2 + Math.abs(ny) * 0.5); }
    g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData = { crop: id, stage, triangles: B.pos.length / 9 };
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}

let MAT = null;
/** The one crop material: the painted atlas, vertex tints, alpha-tested leaves (no sorting), both sides. */
export function cropMaterial() {
  if (MAT) return MAT;
  const A = paintCropAtlas(256), tex = new THREE.DataTexture(A.data, A.size, A.size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  MAT = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  MAT.name = 'biomekit crops'; MAT.userData.kind = 'leaf';
  return MAT;
}

/**
 * A field of crops, instanced: one InstancedMesh per crop × stage present. set(list) re-fills them (a day's growth, a
 * harvest) without new shaders; meshes for a crop × stage no longer present are hidden, not destroyed.
 */
export function createCropField({ max = 4096 } = {}) {
  const group = new THREE.Group(); group.name = 'crops';
  const meshes = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function meshFor(key, crop, stage) {
    if (!meshes.has(key)) { const m = new THREE.InstancedMesh(cropGeometry(crop, stage), cropMaterial(), max); m.name = 'crop ' + key; m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; meshes.set(key, m); group.add(m); }
    return meshes.get(key);
  }
  function set(list) {
    const groups = new Map();
    for (const it of list) { const key = it.crop + ':' + it.stage; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(it); }
    for (const [key, m] of meshes) if (!groups.has(key)) { m.count = 0; m.visible = false; }
    for (const [key, items] of groups) {
      const m = meshFor(key, items[0].crop, items[0].stage);
      items.slice(0, max).forEach((it, i) => { q.setFromAxisAngle(UP, it.rot ?? 0); s.setScalar(it.scale ?? 1); p.set(it.x, it.y ?? 0, it.z); m4.compose(p, q, s); m.setMatrixAt(i, m4); });
      m.count = Math.min(items.length, max); m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true;
    }
    return stats();
  }
  const stats = () => { let draws = 0, instances = 0, triangles = 0; for (const m of meshes.values()) if (m.visible && m.count) { draws++; instances += m.count; triangles += m.count * m.geometry.userData.triangles; } return { draws, instances, triangles }; };
  return { group, set, stats, meshes, dispose() { for (const m of meshes.values()) m.dispose(); group.clear(); meshes.clear(); } };
}

// ------------------------------------------------------------------ farm debris
export const debrisList = () => Object.keys(LOOK.debris).filter(k => !k.startsWith('_'));
/** Who draws a debris kind: { from: 'biomekit', kind } (makeProp), { from: 'treekit', id, state } (a Tree Kit deadwood
 *  tree), { from: 'crops', builder: 'stick' } (makeStick here); size in metres. */
export function debrisSpec(kind) { const d = LOOK.debris[kind]; if (!d) throw new Error(`biomekit crops: no debris "${kind}"`); return { ...d }; }
/** A fallen stick (a debris piece): a bent branch with a twig, on the bark cell — 0.9 m, about 40 triangles. */
export function makeStick({ length = 0.9 } = {}) {
  const B = builder(), k = B.c3('#b89a74');
  stem(B, [-length / 2, 0.035, 0], [0, 0.05, 0.03], 0.035, k, CELLS.bark);
  stem(B, [0, 0.05, 0.03], [length / 2, 0.03, -0.02], 0.03, k, CELLS.bark);
  stem(B, [0.05, 0.05, 0.03], [0.25, 0.07, 0.2], 0.014, k, CELLS.bark);
  leaf(B, CELLS.broad, [0.25, 0.07, 0.2], 0.8, 0.12, 0.07, 0.1, 0.2, B.c3('#8a7a48'), B.c3('#a89058'));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.computeVertexNormals(); g.computeBoundingBox(); g.userData = { triangles: B.pos.length / 9 };
  return new THREE.Mesh(g, cropMaterial());
}

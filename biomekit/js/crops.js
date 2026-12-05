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
//   heirloomList()                      → ['radish_heirloom', …]: cropGeometry('<crop>_heirloom', stage) = the crop with its
//                                       heirloom look (data `heirlooms`: fruit colour / stripe / speckle / long, flower, stalk, leaves)
//   produceGeometry(id)                 the picked crop alone (root + tops, fruit, head, bunch, sheaf, pods…) at its real size,
//                                       base or heirloom id, ≤ 150 triangles — the held item, the harvest pop, the journal
//   giantList() / giantGeometry(id, { split })   a giant crop filling its 3 × 3 m block (centred on the block centre, y up),
//                                       ≤ 600 triangles; split = cracked open in two halves showing the flesh (after the harvest swing)
// Habits added for summer / autumn / winter (A6, 2026-12-02): gourd (runners, big leaves on stalks, fruit on the soil),
// stalk (sunflower, sweetcorn, sprouts, artichoke: a stalk with leaves and a head / tassel + cobs / buttons / bud), grain
// (wheat: straws with ears), log (log mushrooms: a log with caps); bush fruit can hang; vines carry balls, long fruit or bunches.
// The look rows are data (data/crops-look.json): habit, height (sized against a 1.8 m person), spread, leaves, colours, fruit.
import * as THREE from 'three';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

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
export const heirloomList = () => Object.keys(LOOK.heirlooms ?? {}).filter(k => !k.startsWith('_'));
export const giantList = () => Object.keys(LOOK.giants ?? {}).filter(k => !k.startsWith('_'));

// ------------------------------------------------------------------ the atlas (4 across × 8 up cells of 64 px, painted in code)
export const CELLS = { broad: 0, frilly: 1, blade: 2, frond: 3, trefoil: 4, round: 5, petal: 6, skin: 7, bumpy: 8, stem: 9, soil: 10, bark: 11, pod: 12, flowerhead: 13, grain: 14, stripe: 15, speckle: 16, flesh: 17 };
const GX = 4, GY = 8;           // the atlas is size × 2·size: the first 16 cells sit where the round-1 4 × 4 atlas had them
function hash(x, y, s = 1) { let h = (x * 374761393 + y * 668265263 + s * 974634917) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Paint the crop atlas: size wide × 2·size high RGBA, rows bottom-up (row 0 = v 0). Leaf cells are white-green with veins + alpha;
 *  skins and stems are near-white (vertex colours tint them); soil and bark carry their own colour. Same bytes every time. */
export function paintCropAtlas(size = 256) {
  const width = size, height = size * GY / GX, data = new Uint8Array(width * height * 4), C = size / GX;
  const put = (x, y, r, g, b, a = 255) => { const o = (y * width + x) * 4; data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a; };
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
  const paintCell = (cell, fn) => { const cx = cell % GX, cy = Math.floor(cell / GX); for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) { const c = fn((px + 0.5) / C, (py + 0.5) / C, px, py); put(cx * C + px, cy * C + py, ...c); } };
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
    else if (name === 'grain') paintCell(cell, (u, v, px, py) => {      // a wheat ear: two rows of kernels, a fine awn tip
      const x = u - 0.5, w = 0.17 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.05)), 0.5), awn = v > 0.8 && Math.abs(x - (v - 0.8) * 0.4 * Math.sign(x || 1)) < 0.012;
      if (!(Math.abs(x) < w && v > 0.04) && !awn) return [230, 220, 180, 0];
      const k = (0.8 + 0.2 * Math.abs(Math.sin(v * Math.PI * 13 + (x > 0 ? Math.PI / 2 : 0)))) * (0.94 + 0.06 * hash(px, py, 14)) * (Math.abs(x) < 0.015 ? 0.85 : 1);
      return [252 * k, 246 * k, 228 * k, 255];
    });
    else if (name === 'stripe') paintCell(cell, (u, v, px, py) => { const band = Math.sin(u * Math.PI * 2 * 5 + Math.sin(v * Math.PI) * 0.6) > 0.25 ? 0.64 : 1, k = band * (0.93 + 0.07 * hash(px, py, 15)); return [246 * k, 246 * k, 238 * k, 255]; });
    else if (name === 'speckle') paintCell(cell, (u, v, px, py) => { const dot = hash(px >> 1, py >> 1, 16) < 0.16 ? 0.56 : 1, k = dot * (0.93 + 0.07 * hash(px, py, 6)); return [246 * k, 244 * k, 236 * k, 255]; });
    else if (name === 'flesh') paintCell(cell, (u, v, px, py) => {     // a cut face: rind ring, flesh, a ring of seeds
      const r = Math.hypot(u - 0.5, v - 0.5), n = 0.94 + 0.06 * hash(px, py, 17);
      if (r > 0.45) return [200 * n, 210 * n, 170 * n, 255];
      if (r > 0.16 && r < 0.3 && hash(px >> 1, py >> 1, 18) < 0.28) return [150 * n, 120 * n, 90 * n, 255];
      const k = (1 - 0.18 * r) * n; return [252 * k, 248 * k, 236 * k, 255];
    });
    else if (name === 'bark') paintCell(cell, (u, v, px, py) => { const groove = Math.abs(Math.sin(u * Math.PI * 7 + Math.sin(v * 9) * 0.6)); const k = 0.7 + 0.3 * groove + 0.08 * hash(px, py, 13); return [128 * k, 98 * k, 70 * k, 255]; });
  }
  // the unused cells: a soft grey (never sampled; keeps mip-maps calm)
  for (let cell = Object.keys(CELLS).length; cell < GX * GY; cell++) paintCell(cell, () => [200, 200, 200, 255]);
  return { size, width, height, data, cells: CELLS };
}
const cellUV = (cell, u, v) => { const cx = cell % GX, cy = Math.floor(cell / GX), pad = 0.02; return [(cx + pad + u * (1 - 2 * pad)) / GX, (cy + pad + v * (1 - 2 * pad)) / GY]; };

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
function ball(B, c, r, colour, { n = 6, m = 4, sy = 1, sx = 1, rib = 0, yaw = 0, cell = CELLS.skin, tip = null } = {}) {
  // sx stretches it along its own x (a courgette, a cob lying down); rib pulls every other meridian in (pumpkin ribs)
  const P = []; for (let k = 0; k <= m; k++) { const ph = Math.PI * k / m, row = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, rr = r * (rib && i % 2 ? 1 - rib : 1); row.push(add(c, rot([Math.sin(ph) * Math.cos(t) * rr * sx, -Math.cos(ph) * r * sy, Math.sin(ph) * Math.sin(t) * rr], yaw))); } P.push(row); }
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

// ------------------------------------------------------------------ looks: a crop row, or an heirloom on top of its crop
const lookCache = new Map();
function lookFor(id) {
  if (LOOK.crops[id] && !id.startsWith('_')) return LOOK.crops[id];
  if (lookCache.has(id)) return lookCache.get(id);
  const h = LOOK.heirlooms?.[id];
  if (!h || id.startsWith('_') || !LOOK.crops[h.base]) throw new Error(`biomekit crops: no crop "${id}" (data/crops-look.json)`);
  const L = JSON.parse(JSON.stringify(LOOK.crops[h.base]));
  if (h.fruit) L.fruit = { ...L.fruit, ...h.fruit };
  if (h.flower) L.flower = { ...L.flower, ...h.flower };
  for (const k of ['colour', 'dark', 'stalk', 'height']) if (h[k] != null) L[k] = h[k];
  lookCache.set(id, L);
  return L;
}
/** a log lying along x on the soil: 6 bark sides + two end-grain faces (24 triangles) */
function logPrism(B, len, r, side, end) {
  const ring = x => [0, 1, 2, 3, 4, 5].map(i => { const t = i / 6 * Math.PI * 2; return [x, r + Math.cos(t) * r, Math.sin(t) * r]; });
  const A = ring(-len / 2), Z = ring(len / 2);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6, u0 = i / 6, u1 = (i + 1) / 6;
    B.tri(CELLS.bark, [A[i], A[j], Z[j]], [[u0, 0], [u1, 0], [u1, 1]], [side, side, side]);
    B.tri(CELLS.bark, [A[i], Z[j], Z[i]], [[u0, 0], [u1, 1], [u0, 1]], [side, side, side]);
    for (const [E, x] of [[A, -len / 2], [Z, len / 2]]) {
      const t0 = i / 6 * Math.PI * 2, t1 = (i + 1) / 6 * Math.PI * 2;
      B.tri(CELLS.stem, [[x, r, 0], E[i], E[j]], [[0.5, 0.5], [0.5 + Math.cos(t0) / 2, 0.5 + Math.sin(t0) / 2], [0.5 + Math.cos(t1) / 2, 0.5 + Math.sin(t1) / 2]], [end, end, end]);
    }
  }
}

// ------------------------------------------------------------------ one crop at one stage
function buildPlant(id, stage) {
  const L = lookFor(id);
  const spent = stage === 'spent', st = spent ? 3 : stage;
  const B = builder(), sc = LOOK.stageScale[st], H = L.height * sc, R = L.spread / 2 * sc;
  const colour = B.c3(spent ? LOOK.spent.leaf : st < 4 && L.young ? L.young : L.colour), dark = B.c3(spent ? LOOK.spent.dark : L.dark), droopX = spent ? LOOK.spent.droop : 0;
  const cell = CELLS[L.leaf] ?? CELLS.broad, nLeaves = Math.max(1, Math.round(L.leaves * LOOK.stageLeaves[st])), ripe = st === 4 && !spent, flowering = st >= 3 && !spent;
  const F = L.fruit, fsy = F?.sy ?? 1, fcell = def => (F?.cell ? CELLS[F.cell] : def);
  const fruitC = F ? B.c3(spent ? LOOK.spent.dark : F.colour) : null;
  if (L.habit === 'log') {                      // log mushrooms: the log is there from the day it's set; caps come stage by stage
    logPrism(B, L.spread * 0.95, 0.12, B.c3(L.colour), B.c3('#dcc49a'));
    const n = [0, 2, 4, 6, F.n][st], sz = F.size * [0.3, 0.45, 0.65, 0.85, 1][st] * (spent ? 0.8 : 1), stemC = B.c3(spent ? LOOK.spent.leaf : F.stem), len = L.spread * 0.95;
    for (let i = 0; i < n; i++) {
      const x = -len * 0.4 + len * 0.8 * ((i * 0.618 + 0.1) % 1), ang = [0, 0.9, -0.9][i % 3];
      const base = [x, 0.12 + Math.cos(ang) * 0.12, Math.sin(ang) * 0.12], tip = add(base, [0, sz * 0.7, Math.sin(ang) * sz * 0.4]);
      stem(B, base, tip, sz * 0.22, stemC);
      ball(B, tip, sz, fruitC, { n: 5, m: 3, sy: 0.45, cell: fcell(CELLS.skin) });
    }
    return B;
  }
  if (st <= 1) mound(B, 0.16 + 0.04 * st, 0.03);
  if (st === 0) { const sp = Math.min(0.06, L.height * LOOK.stageScale[0]); leaf(B, CELLS.blade, [0, 0.02, 0], 0.4, sp, 0.03, 1.3, 0.2, dark, colour); leaf(B, CELLS.blade, [0, 0.02, 0], 3.5, sp * 0.85, 0.03, 1.2, 0.2, dark, colour); return B; }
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
      if (ripe && L.habit === 'root') ball(B, [0, F.size * fsy * (F.show * 2 - 1), 0], F.size, fruitC, { n: 6, m: 4, sy: 1.1 * fsy, cell: fcell(CELLS.skin) });
      if (st >= 3 && L.habit === 'head') ball(B, [0, F.size * 0.8, 0], F.size * (ripe ? 1 : 0.65), fruitC, { n: ripe ? 8 : 6, m: ripe ? 5 : 4, sy: 0.85, cell: fcell(F.shape === 'curd' ? CELLS.bumpy : CELLS.skin) });
      if (L.habit === 'berry') {
        if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.flowerhead, [Math.cos(i * 2.6) * R * 0.5, H * 0.8, Math.sin(i * 2.6) * R * 0.5], 0.04, i, 0.3, B.c3(L.flower.colour));
        if (ripe) for (let i = 0; i < F.n; i++) ball(B, [Math.cos(i * GOLD + 1) * R * 0.75, F.size, Math.sin(i * GOLD + 1) * R * 0.75], F.size, fruitC, { n: 4, m: 3, sy: 1.3, cell: fcell(CELLS.bumpy) });
      }
      if (L.habit === 'clover' && flowering) for (let i = 0; i < L.flower.n; i++) { const a = i * GOLD; stem(B, [Math.cos(a) * R * 0.3, 0, Math.sin(a) * R * 0.3], [Math.cos(a) * R * 0.3, H, Math.sin(a) * R * 0.3], 0.005, colour); card(B, CELLS.flowerhead, [Math.cos(a) * R * 0.3, H, Math.sin(a) * R * 0.3], 0.05, a, 0.2, B.c3(L.flower.colour)); }
      break;
    }
    case 'bulb': case 'flower': case 'spears': {
      const stemLeaves = L.habit === 'flower' && L.leaf && L.leaf !== 'blade';      // dahlias, snow roses: leaves up the stem
      const shaft = F?.shape === 'shaft' ? F.shaft * sc : 0;                         // a leek's white shaft
      if (shaft) stem(B, [0, 0, 0], [0, shaft, 0], F.size * Math.max(0.5, sc), B.c3(spent ? LOOK.spent.leaf : F.colour), fcell(CELLS.skin));
      if (!stemLeaves) for (let i = 0; i < nLeaves; i++) { const yaw = i * GOLD; leaf(B, CELLS[L.leaf] ?? CELLS.blade, [0, 0.01 + shaft * 0.9, 0], yaw, (H - shaft * 0.5) * (L.habit === 'flower' ? 0.6 : 0.95), L.spread * 0.35 * sc, 1.25 - 0.1 * (i % 3), 0.35 + droopX * 2, dark, colour, 0.05); }
      if (L.habit === 'bulb' && ripe && F.shape === 'ball') ball(B, [0, F.size * (F.show * 2 - 1), 0], F.size, fruitC, { n: 6, m: 4, sy: 0.9 * fsy, cell: fcell(CELLS.skin) });
      if (L.habit === 'flower') {
        stem(B, [0, 0, 0], [0, H, 0], 0.008 + (stemLeaves ? H * 0.01 : 0), colour);
        if (stemLeaves) for (let i = 0; i < nLeaves; i++) leaf(B, cell, [0, H * (0.12 + 0.6 * i / nLeaves), 0], i * GOLD, R * 0.65, R * 0.5, 0.35, 0.6 + droopX, dark, colour);
        if (flowering) { const s = F.size * (ripe ? 1 : 0.6), np = F.petals ?? 6; for (let p = 0; p < np; p++) { const a = p * Math.PI * 2 / np; card(B, CELLS.petal, add([0, H, 0], rot([0, s * 0.45, s * 0.25], a)), s, a, 1.2 - (ripe ? 0.25 : 0), fruitC); } }
      }
      if (L.habit === 'spears' && st >= 2) {
        const stemC = B.c3(spent ? LOOK.spent.dark : F.stem ?? F.colour), tipC = B.c3(spent ? LOOK.spent.dark : F.tip);
        for (let i = 0; i < F.n; i++) { const a = i * GOLD, at = [Math.cos(a) * R * 0.45, 0, Math.sin(a) * R * 0.45], h = H * (0.6 + 0.4 * ((i * 0.37) % 1)) * fsy; stem(B, at, add(at, [0, h, 0]), F.size, stemC, CELLS.skin); ball(B, add(at, [0, h, 0]), F.tipSize ?? F.size * 1.1, tipC, { n: 4, m: 2, sy: F.tipSize ? 2.6 : 1.6, cell: fcell(CELLS.skin) }); }
      }
      break;
    }
    case 'bush': {
      const n = Math.max(2, Math.round(5 * LOOK.stageLeaves[st])), tops = [];
      for (let s = 0; s < n; s++) {
        const a = s * GOLD, top = [Math.cos(a) * R * 0.5, H * (0.7 + 0.3 * ((s * 0.43) % 1)), Math.sin(a) * R * 0.5];
        stem(B, [0, 0, 0], top, 0.012, dark); tops.push(top);
        for (let k = 0; k < Math.ceil(nLeaves / n); k++) leaf(B, cell, mix([0, 0, 0], top, 0.55 + 0.45 * k / 3), a + (k - 1) * 0.9, R * 0.45, R * 0.3, 0.3, 0.6 + droopX, dark, colour);
      }
      if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.flowerhead, [Math.cos(i * 1.7) * R * 0.35, H * 1.02, Math.sin(i * 1.7) * R * 0.35], 0.06, i, 0.2, B.c3(L.flower.colour));
      if (ripe && F) {
        if (F.hang) for (let i = 0; i < F.n; i++) {          // peppers, chillies, aubergines, blueberries hang under the leaves
          const top = tops[i % tops.length], a = i * GOLD, small = F.size < 0.02;
          const p = add(mix([0, 0, 0], top, 0.8), [Math.cos(a) * R * 0.12, -F.size * fsy * 1.1, Math.sin(a) * R * 0.12]);
          ball(B, p, F.size, fruitC, { n: small ? 4 : 5, m: small ? 2 : 3, sy: fsy, cell: fcell(F.shape === 'berry' ? CELLS.bumpy : CELLS.skin) });
        } else for (let i = 0; i < F.n; i++) ball(B, [Math.cos(i * 3) * R * 0.3, 0.02, Math.sin(i * 3) * R * 0.3], F.size, fruitC, { n: 5, m: 3, sy: 0.75 * fsy, cell: fcell(CELLS.skin) });
      }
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
      if (ripe && F?.shape === 'pod') for (let i = 0; i < F.n; i++) { const p = [(i % 2 ? 1 : -1) * 0.15, H * (0.35 + 0.5 * i / F.n), 0.06]; card(B, fcell(CELLS.pod), p, F.size, i * 1.1, 1.45, fruitC); card(B, fcell(CELLS.pod), p, F.size, i * 1.1 + Math.PI / 2, 1.45, fruitC); }
      if (ripe && (F?.shape === 'ball' || F?.shape === 'long')) for (let i = 0; i < F.n; i++) {   // tomatoes, cucumbers hang off the stems
        const p = [(i % 2 ? 1 : -1) * 0.14, H * (0.3 + 0.5 * i / F.n) - F.size * fsy, 0.07];
        ball(B, p, F.size, fruitC, { n: F.shape === 'long' ? 4 : 5, m: 3, sy: fsy, cell: fcell(CELLS.skin) });
      }
      if (ripe && F?.shape === 'bunch') for (let b = 0; b < F.n; b++) {                        // grapes: bunches of rows 3, 2, 1
        const c = [(b % 2 ? 1 : -1) * 0.13, H * (0.35 + 0.22 * b), 0.08], s = F.size;
        [3, 2, 1].forEach((nr, row) => { for (let k = 0; k < nr; k++) ball(B, add(c, [(k - (nr - 1) / 2) * s * 1.8, -row * s * 1.7, (row % 2) * s * 0.6]), s, fruitC, { n: 4, m: 2, sy: 1.1, cell: fcell(CELLS.skin) }); });
      }
      break;
    }
    case 'gourd': {
      // pumpkins, squash, melons, courgettes: runners along the soil, big leaves on stalks, flowers, the fruit on the ground
      for (let r = 0; r < 2; r++) { const a = r * Math.PI + 0.4; stem(B, [0, 0.02, 0], [Math.sin(a) * R * 0.85, 0.03, Math.cos(a) * R * 0.85], 0.012, dark); }
      for (let i = 0; i < nLeaves; i++) {
        const a = i * GOLD, d = R * (0.1 + 0.35 * ((i * 0.618) % 1)), at = [Math.sin(a) * d, 0.02, Math.cos(a) * d], top = add(at, [0, H * (0.55 + 0.45 * ((i * 0.37) % 1)), 0]);
        stem(B, at, top, 0.01, colour);
        leaf(B, cell, top, a, R * 0.5, R * 0.55, 0.15, 0.5 + droopX, dark, colour);
      }
      if (flowering && L.flower) for (let i = 0; i < L.flower.n; i++) card(B, CELLS.flowerhead, [Math.sin(i * 2.2) * R * 0.3, H * 0.45, Math.cos(i * 2.2) * R * 0.3], 0.07, i, 0.3, B.c3(L.flower.colour));
      if (st >= 3 && F) for (let i = 0; i < F.n; i++) {
        const a = i * GOLD + 0.8, d = R * 0.35, s = F.size * (ripe ? 1 : 0.55), c = ripe || spent ? fruitC : mix(fruitC, colour, 0.6);
        ball(B, [Math.sin(a) * d, s * fsy * 0.9, Math.cos(a) * d], s, c, { n: F.rib ? 10 : 8, m: 5, sy: fsy, sx: F.sx ?? 1, rib: F.rib ?? 0, yaw: a, cell: fcell(CELLS.skin) });
      }
      break;
    }
    case 'stalk': {
      // sunflowers and sweetcorn (tall), sprouts (buttons up the stalk), artichokes (a basal rosette + a bud)
      const ns = L.stalks || 1, per = Math.ceil(nLeaves / ns), tops = [];
      for (let s = 0; s < ns; s++) {
        const at = ns > 1 ? [(s ? 1 : -1) * 0.1, 0, 0.03 * s] : [0, 0, 0], top = add(at, [0.02 * s, H, 0]);
        stem(B, at, top, L.stalkR * Math.max(0.5, sc), L.basal ? colour : dark); tops.push([at, top]);
        for (let k = 0; k < per; k++) {
          if (L.basal) leaf(B, cell, [0, 0.01, 0], (s * per + k) * GOLD, R, R * 0.7, 0.7, 0.6 + droopX, dark, colour);
          else { const blade = L.leaf === 'blade'; leaf(B, cell, mix(at, top, 0.12 + 0.7 * (k + 0.5) / per), k * 2.5 + s * 1.3, R * (blade ? 1.3 : 0.85), R * (blade ? 0.35 : 0.7), 0.45, 0.9 + droopX, dark, colour); }
        }
      }
      for (const [at, top] of tops) {
        if (L.top === 'tassel' && st >= 3) { const tc = B.c3(spent ? LOOK.spent.dark : '#d8c890'); for (let j = 0; j < 3; j++) leaf(B, CELLS.blade, top, j * 2.1, 0.22 * sc, 0.04, 1.1, 0.7, tc, tc); }
        if (L.top === 'head' && st >= 2) {
          const s = F.size * (ripe ? 1 : st === 3 ? 0.6 : 0.3), hc = st >= 3 ? fruitC : colour;
          card(B, CELLS.flowerhead, add(top, [0, 0.02, s * 0.1]), s, 0, 0.6, hc);
          ball(B, add(top, [0, 0.04, s * 0.08]), s * 0.32, B.c3(spent ? LOOK.spent.dark : F.disc), { n: 6, m: 2, sy: 0.35, cell: CELLS.bumpy });
        }
        if (L.top === 'bud' && st >= 3) ball(B, add(top, [0, F.size * fsy * 0.6, 0]), F.size * (ripe ? 1 : 0.7), fruitC, { n: 6, m: 4, sy: fsy, cell: fcell(CELLS.bumpy) });
        if (L.top === 'tuft') for (let j = 0; j < 4; j++) leaf(B, cell, top, j * GOLD, R * 0.6, R * 0.5, 0.9, 0.5 + droopX, dark, colour);
        if (F?.shape === 'cob' && st >= 3) {
          const p = add(mix(at, top, 0.5), [0.05 * (at[0] < 0 ? -1 : 1), 0, 0.03]), hc = B.c3(spent ? LOOK.spent.dark : F.husk);
          leaf(B, CELLS.blade, add(p, [0, -F.size * 2, 0]), at[0] < 0 ? -0.5 : 0.5, F.size * 4.5, F.size * 2.2, 1.35, 0.1, hc, hc);
          ball(B, p, F.size, ripe ? fruitC : hc, { n: 5, m: 4, sy: 2.6 * fsy, cell: fcell(CELLS.bumpy) });
        }
      }
      if (F?.shape === 'button' && st >= 3) for (let i = 0; i < F.n; i++) {
        const a = i * GOLD, d = L.stalkR + F.size * 0.8;
        ball(B, [Math.cos(a) * d, H * (0.15 + 0.65 * i / F.n), Math.sin(a) * d], F.size * (ripe ? 1 : 0.7), fruitC, { n: 4, m: 3, cell: fcell(CELLS.skin) });
      }
      break;
    }
    case 'grain': {
      // wheat: straws with an ear each (two crossed cards on the grain cell); green while it grows, gold when ripe
      const n = Math.max(3, Math.round((L.stems || 10) * LOOK.stageLeaves[st])), earC = spent ? B.c3(LOOK.spent.leaf) : ripe ? fruitC : colour;
      for (let i = 0; i < n; i++) {
        const a = i * GOLD, rr = R * 0.8 * Math.sqrt((i + 0.5) / n), base = [Math.cos(a) * rr * 0.4, 0, Math.sin(a) * rr * 0.4], top = [Math.cos(a) * rr, H * (0.85 + 0.15 * ((i * 0.61) % 1)), Math.sin(a) * rr];
        stem(B, base, top, 0.006, colour);
        if (i % 2 === 0) leaf(B, CELLS.blade, mix(base, top, 0.3), a + 1, H * 0.4, 0.05, 0.5, 0.6 + droopX, dark, colour);
        if (st >= 3) { const c = add(top, [0, F.size * 0.45, 0]); card(B, CELLS.grain, c, F.size, a, Math.PI / 2, earC); card(B, CELLS.grain, c, F.size, a + Math.PI / 2, Math.PI / 2, earC); }
      }
      break;
    }
    default: throw new Error(`biomekit crops: unknown habit "${L.habit}" for ${id}`);
  }
  return B;
}

/** builder → BufferGeometry; cards = leaves are double-sided cards, so point their normals up a little (the sun lights both faces alike) */
function toGeometry(B, { cards = true, ...extra } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.computeVertexNormals();
  if (cards) { const N = g.getAttribute('normal'); for (let i = 0; i < N.count; i++) { const ny = N.getY(i); if (ny < 0.2) N.setY(i, 0.2 + Math.abs(ny) * 0.5); } }
  g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData = { ...extra, triangles: B.pos.length / 9 };
  return g;
}

const geoCache = new Map();
/** One crop at one stage (0..4 or 'spent') as a BufferGeometry — cached; the same for every tile that grows it.
 *  id = a crop, or '<crop>_heirloom' (the crop wearing its heirloom look). */
export function cropGeometry(id, stage) {
  const key = id + ':' + stage;
  if (!geoCache.has(key)) geoCache.set(key, toGeometry(buildPlant(id, stage), { crop: id, stage }));
  return geoCache.get(key);
}

// ------------------------------------------------------------------ the picked crop (held, popped, in the journal)
function buildProduce(L) {
  const B = builder(), F = L.fruit, col = B.c3(L.colour), dark = B.c3(L.dark), fsy = F?.sy ?? 1;
  const fc = F ? B.c3(F.colour) : null, fcell = def => (F?.cell ? CELLS[F.cell] : def), lc = CELLS[L.leaf] ?? CELLS.broad;
  const tops = (y, n, len) => { for (let i = 0; i < n; i++) leaf(B, L.leaf === 'frond' ? CELLS.frond : CELLS.blade, [0, y, 0], i * 2.1, len, len * 0.5, 1.25, 0.3, dark, col, 0.05); };
  const flowers = (n, size, colour, petals, cellP = CELLS.petal) => { for (let i = 0; i < n; i++) { const top = rot([0, 0.28 + 0.04 * i, 0.05], i * 2.1); stem(B, [0, 0, 0], top, 0.005, col); for (let p = 0; p < petals; p++) { const a = p * Math.PI * 2 / petals; card(B, cellP, add(top, rot([0, size * 0.45, size * 0.25], a)), size, a, 0.95, colour); } } };
  if (!F) {
    if (L.flower) return flowers(3, 0.06, B.c3(L.flower.colour), 4), B;                  // sweet peas, clover: a little bunch
    const len = Math.min(0.45, L.height * 0.8);                                              // leaf crops: a tied bunch
    for (let i = 0; i < 5; i++) {
      const yaw = i * GOLD;
      if (L.stalk) { const top = rot([0, len * 0.6, len * 0.12], yaw); stem(B, [0, 0, 0], top, 0.012, B.c3(L.stalk)); leaf(B, lc, top, yaw, len * 0.5, len * 0.45, 1.0, 0.4, dark, col); }
      else leaf(B, lc, [0, 0, 0], yaw, len, len * 0.6, 1.1 - 0.05 * i, 0.4, dark, col);
    }
    return B;
  }
  const s = F.size;
  switch (F.shape) {
    case 'ball': case 'curd':
      if (L.habit === 'root' || L.habit === 'bulb') { ball(B, [0, s * fsy * 1.1, 0], s, fc, { n: 6, m: 4, sy: 1.1 * fsy, cell: fcell(CELLS.skin) }); tops(s * 2.1 * fsy, 3, Math.min(0.15, L.height * 0.4)); }
      else if (L.habit === 'head') { ball(B, [0, s * 0.9, 0], s, fc, { n: 8, m: 5, sy: 0.9, cell: fcell(F.shape === 'curd' ? CELLS.bumpy : CELLS.skin) }); for (let i = 0; i < 3; i++) leaf(B, lc, [0, 0.01, 0], i * 2.1, s * 1.7, s * 1.5, 0.9, 0.5, dark, col); }
      else if (L.habit === 'gourd') { ball(B, [0, s * fsy, 0], s, fc, { n: F.rib ? 10 : 8, m: 6, sy: fsy, rib: F.rib ?? 0, cell: fcell(CELLS.skin) }); stem(B, [0, s * fsy * 1.9, 0], [0.02, s * fsy * 2 + 0.04, 0], 0.012, dark); }
      else { ball(B, [0, s * fsy, 0], s, fc, { n: 6, m: 4, sy: fsy, cell: fcell(F.shape === 'curd' ? CELLS.bumpy : CELLS.skin) }); stem(B, [0, s * fsy * 1.9, 0], [0, s * fsy * 2 + 0.02, 0], Math.max(0.003, s * 0.15), dark); card(B, CELLS.trefoil, [0, s * fsy * 1.95, 0], s * 1.1, 0, 0, dark); }
      break;
    case 'long': ball(B, [0, s, 0], s, fc, { n: 6, m: 4, sx: F.sx ?? F.sy ?? 3, cell: fcell(CELLS.skin) }); stem(B, [s * (F.sx ?? F.sy ?? 3) * 0.95, s, 0], [s * (F.sx ?? F.sy ?? 3) + 0.02, s * 1.2, 0], 0.008, dark); break;
    case 'berry': for (let i = 0; i < 5; i++) { const a = i * GOLD; ball(B, [Math.cos(a) * s * 1.6 * (i ? 1 : 0), s, Math.sin(a) * s * 1.6 * (i ? 1 : 0)], s, fc, { n: 4, m: 3, sy: F.hang ? 1 : 1.3, cell: fcell(CELLS.bumpy) }); } leaf(B, lc, [0, 0, 0], 0.5, s * 4, s * 3, 0.3, 0.3, dark, col); break;
    case 'bunch': stem(B, [0, s * 9, 0], [0, s * 11, 0], 0.004, dark); [3, 2, 2, 1].forEach((nr, row) => { for (let k = 0; k < nr; k++) ball(B, [(k - (nr - 1) / 2) * s * 1.8, s * (8 - row * 1.8), (row % 2) * s * 0.6], s, fc, { n: 4, m: 3, sy: 1.1, cell: fcell(CELLS.skin) }); }); break;
    case 'pod': for (let i = 0; i < 3; i++) { const p = [(i - 1) * s * 0.3, 0.01 + i * 0.01, 0]; card(B, fcell(CELLS.pod), p, s, i * 0.4 - 0.4, 0.05, fc); card(B, fcell(CELLS.pod), add(p, [0, 0.004, 0]), s, i * 0.4 - 0.4 + Math.PI / 2, Math.PI / 2, fc); } break;
    case 'spear': { const stemC = B.c3(F.stem ?? F.colour), tipC = B.c3(F.tip); for (let i = 0; i < 5; i++) { const at = [Math.cos(i * GOLD) * 0.015, 0, Math.sin(i * GOLD) * 0.015], h = L.height * (0.7 + 0.06 * i) * fsy; stem(B, at, add(at, [0, h, 0]), F.size, stemC, CELLS.skin); ball(B, add(at, [0, h, 0]), F.tipSize ?? s * 1.1, tipC, { n: 4, m: 2, sy: F.tipSize ? 2.6 : 1.6, cell: fcell(CELLS.skin) }); } break; }
    case 'cup': flowers(3, s * 0.8, fc, F.petals ?? 6); break;
    case 'grain': for (let i = 0; i < 6; i++) { const a = i * GOLD, top = [Math.cos(a) * 0.04, L.height * 0.55, Math.sin(a) * 0.04]; stem(B, [Math.cos(a) * 0.01, 0, Math.sin(a) * 0.01], top, 0.005, col); const c = add(top, [0, s * 0.45, 0]); card(B, CELLS.grain, c, s, a, Math.PI / 2, fc); card(B, CELLS.grain, c, s, a + Math.PI / 2, Math.PI / 2, fc); } break;
    case 'cob': { const hc = B.c3(F.husk); ball(B, [0, s, 0], s, fc, { n: 6, m: 4, sx: 2.6 * fsy, cell: fcell(CELLS.bumpy) }); for (const side of [-1, 1]) leaf(B, CELLS.blade, [-s * 2.4, s * 0.6, side * s * 0.4], Math.PI / 2 + side * 0.25, s * 5, s * 2, 0.15, 0.1, hc, hc); break; }
    case 'head': stem(B, [0, 0, 0], [0, 0.12, 0], 0.02, col); card(B, CELLS.flowerhead, [0, 0.12, 0], s, 0, 0.6, fc); ball(B, [0, 0.14, s * 0.08], s * 0.32, B.c3(F.disc), { n: 6, m: 2, sy: 0.35, cell: CELLS.bumpy }); break;
    case 'button': for (let i = 0; i < 6; i++) { const a = i * GOLD, d = i ? s * 1.9 : 0; ball(B, [Math.cos(a) * d, s, Math.sin(a) * d], s, fc, { n: 5, m: 3, cell: fcell(CELLS.skin) }); } break;
    case 'cap': { const stemC = B.c3(F.stem); for (let i = 0; i < 3; i++) { const at = [Math.cos(i * 2.1) * s * 0.9, 0, Math.sin(i * 2.1) * s * 0.9], tip = add(at, [0, s * 0.8, 0]); stem(B, at, tip, s * 0.22, stemC); ball(B, tip, s, fc, { n: 5, m: 3, sy: 0.45, cell: fcell(CELLS.skin) }); } break; }
    case 'shaft': stem(B, [0, 0, 0], [0, F.shaft, 0], s, fc, fcell(CELLS.skin)); tops(F.shaft, 4, 0.2); break;
    case 'bud': stem(B, [0, 0, 0], [0, s * 0.8, 0], s * 0.25, col); ball(B, [0, s * fsy + s * 0.6, 0], s, fc, { n: 6, m: 4, sy: fsy, cell: fcell(CELLS.bumpy) }); break;
    default: throw new Error(`biomekit crops: no produce for fruit shape "${F.shape}"`);
  }
  return B;
}
const produceCache = new Map();
/** The picked crop alone (base or heirloom id), real size, on the soil at y 0 — ≤ 150 triangles. */
export function produceGeometry(id) {
  if (!produceCache.has(id)) produceCache.set(id, toGeometry(buildProduce(lookFor(id)), { crop: id, produce: true }));
  return produceCache.get(id);
}

// ------------------------------------------------------------------ giants (a 3 × 3 m block of one crop that merged)
/** half a fruit: the shell on local x ≥ 0 and the cut face (flesh cell) at x = 0; place(p) moves each point */
function halfBall(B, r, colour, flesh, { n = 8, m = 8, sy = 1, rib = 0, cell = CELLS.skin }, place) {
  const P = [];
  for (let k = 0; k <= m; k++) { const ph = Math.PI * k / m, row = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n, rr = r * (rib && i % 2 ? 1 - rib : 1); row.push([Math.sin(ph) * Math.cos(t) * rr, -Math.cos(ph) * r * sy, Math.sin(ph) * Math.sin(t) * rr]); } P.push(row); }
  const W = P.map(row => row.map(place));
  for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, v0 = k / m, v1 = (k + 1) / m;
    if (k > 0) B.tri(cell, [W[k][i], W[k][i + 1], W[k + 1][i + 1]], [[u0, v0], [u1, v0], [u1, v1]], [colour, colour, colour]);
    if (k < m - 1) B.tri(cell, [W[k][i], W[k + 1][i + 1], W[k + 1][i]], [[u0, v0], [u1, v1], [u0, v1]], [colour, colour, colour]);
  }
  // the cut face: a fan round the circle where the shell meets x = 0
  const rim = []; for (let k = 0; k <= m; k++) rim.push(P[k][n]); for (let k = m - 1; k > 0; k--) rim.push(P[k][0]);
  const uvOf = p => [0.5 + p[2] / (2 * r), 0.5 + p[1] / (2 * r * sy)], c = place([0, 0, 0]);
  for (let i = 0; i < rim.length; i++) { const a = rim[i], b = rim[(i + 1) % rim.length]; B.tri(CELLS.flesh, [c, place(a), place(b)], [[0.5, 0.5], uvOf(a), uvOf(b)], [flesh, flesh, flesh]); }
}
function buildGiant(id, split) {
  const G = LOOK.giants?.[id], L = LOOK.crops[id];
  if (!G || !L) throw new Error(`biomekit crops: no giant "${id}" (data/crops-look.json giants)`);
  const B = builder(), F = L.fruit, fc = B.c3(F.colour), col = B.c3(L.colour), dark = B.c3(L.dark), flesh = B.c3(G.flesh);
  const cell = F.cell ? CELLS[F.cell] : F.shape === 'curd' ? CELLS.bumpy : CELLS.skin, r = G.r, sy = G.sy ?? 1;
  for (let i = 0; i < (G.leaves ?? 6); i++) { const a = i / (G.leaves ?? 6) * Math.PI * 2 + 0.3; leaf(B, CELLS[L.leaf] ?? CELLS.broad, [Math.sin(a) * 0.55, 0.02, Math.cos(a) * 0.55], a, 0.85, 0.75, 0.3, 0.6, dark, col); }
  if (!split) {
    ball(B, [0, r * sy * 0.95, 0], r, fc, { n: 12, m: 8, sy, rib: G.rib ?? 0, cell });
    if (G.wrap) for (let i = 0; i < G.wrap; i++) { const a = i / G.wrap * Math.PI * 2; leaf(B, CELLS[L.leaf] ?? CELLS.frilly, [Math.sin(a) * r * 0.6, 0.08, Math.cos(a) * r * 0.6], a, r * 0.8, r * 0.9, 1.3, 1.2, dark, mix(col, fc, 0.5)); }
    else stem(B, [0, r * sy * 1.85, 0], [0.1, r * sy * 1.95 + 0.25, 0.06], 0.07, B.c3('#7a6a3a'));
  } else {
    // cracked open: two halves lying cut face up, leaning apart
    const rs = Math.min(r, 0.66 / sy);
    for (const side of [-1, 1]) {
      const lean = side * 0.35, off = side * rs * sy * 1.08;
      halfBall(B, rs, fc, flesh, { n: 8, m: 8, sy, rib: G.rib ?? 0, cell }, p => {
        const q = [p[1], -p[0] + rs * 0.85, p[2]];                       // shell down, cut face up at y = 0.85 r
        return [q[0] * Math.cos(lean) - (q[1] - rs * 0.4) * Math.sin(lean) + off, q[0] * Math.sin(lean) + (q[1] - rs * 0.4) * Math.cos(lean) + rs * 0.4, q[2]];
      });
    }
  }
  return B;
}
const giantCache = new Map();
/** A giant crop (melon, cabbage, pumpkin, savoy) filling its 3 × 3 m block, centred on the block centre, y up from the soil.
 *  split = the look after the harvest swing (two halves showing the flesh). ≤ 600 triangles. */
export function giantGeometry(id, { split = false } = {}) {
  const key = id + (split ? ':split' : '');
  if (!giantCache.has(key)) giantCache.set(key, toGeometry(buildGiant(id, split), { crop: id, giant: true, split, cards: false }));
  return giantCache.get(key);
}

let MAT = null;
/** The one crop material: the painted atlas, vertex tints, alpha-tested leaves (no sorting), both sides. */
export function cropMaterial() {
  if (MAT) return MAT;
  const A = paintCropAtlas(256), tex = new THREE.DataTexture(A.data, A.width, A.height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true; markPainted(tex);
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
  return new THREE.Mesh(toGeometry(B, { cards: false }), cropMaterial());
}

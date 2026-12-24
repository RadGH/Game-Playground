// Ages (Railbloom) — buildings for four ages, the skyline evolving from today to City Kit's neon future:
//   0 Today (2026) · 1 Smart Age (~2045) · 2 Green Age (~2070) · 3 Neon Age (~2100)
// for zoned growth (res / com / ind at density 1–3) and placed civic buildings (town hall, power, water, services,
// transit, landmarks). Drawn live in 3D by the game (instanced), and also listed in the City Kit catalog (baked).
//
//   ageModel(spec) → THREE.Group      origin = footprint centre on the ground, +y up, front (+z) toward the street
//   spec = { kind, age: 0..3, w: 1..4, d: 1..4, storeys?, seed, density?: 1..3 }
//   flattenForInstancing(group) → [{ geometry, material }]  (+ { …, name: 'rotor', pivot, axis } for moving parts)
//   ageParts(spec)               the same, cached by spec (what the game wants per model variant)
//   AGE_KINDS                    every kind: default footprint, storey range, which ages exist, triangle budget
//   setAgeNight(k)               day (0) → night (1) for every age material (lit windows, neon, signs)
//
// Same spec → same model (seeded; no Math.random). Storeys never change the variant: a building that grows taller
// keeps its look. Footprints honour w × d exactly with a 0.06 unit margin to the lot edge. 1 unit = 16 m, a storey
// = FLOOR = 0.22 units. Materials are shared and cached (ages-paint.js): building a city reuses ~100 of them.
import * as THREE from 'three';
import { rng } from './rng.js';
import { Kit, G0, FLOOR } from './ages-shapes.js';
import { look, AGE_NAMES } from './ages-looks.js';
import { zoned } from './ages-zoned.js';
import { civic } from './ages-civic.js';
import { setAgeNight, AGE_MATS } from './ages-paint.js';
import { addRecipes, GROUPS, CATEGORIES } from './buildings.js';

export { setAgeNight, AGE_MATS, AGE_NAMES, FLOOR };
export const AGES = [
  { id: 0, name: 'Today', year: 2026 },
  { id: 1, name: 'Smart Age', year: 2045 },
  { id: 2, name: 'Green Age', year: 2070 },
  { id: 3, name: 'Neon Age', year: 2100 },
];
const ALL = [0, 1, 2, 3];

/**
 * Every kind. size: default footprint [w, d] (any 1..4 works); ages: the ages it exists in; storeys: [min, max]
 * (or one range per age); tris: the triangle budget at the default footprint, perTile: what each extra tile may add
 * (zoned density 1 is per 1 × 1 plot: tris × tiles). zone + densities for zoned kinds.
 */
export const AGE_KINDS = {
  res: { label: 'Homes', zone: 'R', size: [1, 1], ages: ALL, densities: {
    1: { label: 'Houses', storeys: [1, 2], tris: 300 },
    2: { label: 'Apartments', storeys: [3, 7], tris: 600, perTile: 80 },
    3: { label: 'Tower', storeys: [[10, 26], [12, 30], [14, 36], [16, 44]], tris: 600, perTile: 40 } } },
  com: { label: 'Shops & offices', zone: 'C', size: [1, 1], ages: ALL, densities: {
    1: { label: 'Shops', storeys: [1, 2], tris: 300 },
    2: { label: 'Offices', storeys: [4, 10], tris: 600, perTile: 40 },
    3: { label: 'Office tower', storeys: [[15, 36], [16, 40], [18, 46], [20, 56]], tris: 600, perTile: 40 } } },
  ind: { label: 'Industry', zone: 'I', size: [1, 1], ages: ALL, densities: {
    1: { label: 'Workshops', storeys: [1, 1], tris: 260 },
    2: { label: 'Factory', storeys: [1, 3], tris: 600, perTile: 40 },
    3: { label: 'Heavy industry · data center · vertical farm', storeys: [6, 14], tris: 600, perTile: 60 } } },
  townhall: { label: 'Town hall', size: [2, 2], ages: ALL, storeys: [2, 3], tris: 900 },
  power_coal: { label: 'Coal power plant', size: [3, 3], ages: [0, 1], storeys: [6, 6], tris: 1100 },
  power_gas: { label: 'Gas power plant', size: [2, 2], ages: [0, 1, 2], storeys: [3, 3], tris: 800 },
  power_wind: { label: 'Wind turbine', size: [1, 1], ages: ALL, storeys: [1, 1], tris: 200, moving: ['rotor'] },
  power_solar: { label: 'Solar farm', size: [2, 2], ages: ALL, storeys: [1, 1], tris: 700 },
  power_hydro: { label: 'Hydro dam', size: [2, 2], ages: ALL, storeys: [2, 2], tris: 700, waterSide: '-z' },
  power_fusion: { label: 'Fusion plant', size: [3, 3], ages: [2, 3], storeys: [3, 3], tris: 1100 },
  water_pump: { label: 'Water pump', size: [1, 1], ages: ALL, storeys: [1, 1], tris: 300, waterSide: '-z' },
  water_tower: { label: 'Water tower', size: [1, 1], ages: ALL, storeys: [1, 1], tris: 300 },
  water_works: { label: 'Water works', size: [2, 2], ages: ALL, storeys: [2, 2], tris: 900, waterSide: '-z' },
  fire: { label: 'Fire station', size: [2, 1], ages: ALL, storeys: [2, 2], tris: 600 },
  fire_hq: { label: 'Fire headquarters', size: [3, 2], ages: ALL, storeys: [3, 3], tris: 1000 },
  clinic: { label: 'Clinic', size: [1, 1], ages: ALL, storeys: [1, 3], tris: 500 },
  hospital: { label: 'Hospital', size: [2, 2], ages: ALL, storeys: [5, 9], tris: 900 },
  school: { label: 'School', size: [2, 2], ages: ALL, storeys: [2, 3], tris: 700 },
  university: { label: 'University', size: [3, 3], ages: ALL, storeys: [3, 5], tris: 1100 },
  lab: { label: 'Research lab', size: [2, 1], ages: ALL, storeys: [2, 4], tris: 600 },
  park: { label: 'Park', size: [1, 1], ages: ALL, storeys: [1, 1], tris: 260, perTile: 160 },
  plaza: { label: 'Plaza', size: [1, 1], ages: ALL, storeys: [1, 1], tris: 400, perTile: 20 },
  stadium: { label: 'Stadium', size: [3, 3], ages: ALL, storeys: [1, 1], tris: 900 },
  bus_depot: { label: 'Bus depot', size: [2, 2], ages: ALL, storeys: [2, 2], tris: 800 },
  airport: { label: 'Airport', size: [4, 4], ages: ALL, storeys: [2, 2], tris: 1200 },
  vertiport: { label: 'Vertiport', size: [2, 2], ages: [2, 3], storeys: [2, 2], tris: 700 },
  landmark_expo: { label: 'Expo center', size: [3, 3], ages: ALL, storeys: [1, 1], tris: 1300 },
  landmark_elevator: { label: 'Space elevator', size: [2, 2], ages: [3], storeys: [6, 6], tris: 1000 },
};
export const ZONED = ['res', 'com', 'ind'];

const hashOf = (...v) => { let h = 2166136261; for (const s of v.join('|')) { h ^= s.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };
const clampI = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));

/** The storey range of a kind (× density) in an age. */
export function storeyRange(kind, age = 0, density = 1) {
  const K = AGE_KINDS[kind]; const r = K.densities ? K.densities[density].storeys : K.storeys;
  return Array.isArray(r[0]) ? r[age] : r;
}
/** The triangle budget of a spec (zoned density 1 budgets per 1 × 1 plot). */
export function triBudget(spec) {
  const s = normalizeSpec(spec), K = AGE_KINDS[s.kind];
  const B = K.densities ? K.densities[s.density] : K;
  if (K.densities && s.density === 1) return B.tris * s.w * s.d;
  return B.tris + (B.perTile || 0) * Math.max(0, s.w * s.d - K.size[0] * K.size[1]);
}
/** Fill in defaults and clamp a spec. An age a kind doesn't have snaps to its nearest age that exists. */
export function normalizeSpec(spec) {
  const K = AGE_KINDS[spec.kind]; if (!K) throw new Error(`ages: unknown kind "${spec.kind}"`);
  let age = clampI(spec.age ?? 0, 0, 3);
  if (!K.ages.includes(age)) age = K.ages.reduce((b, a) => Math.abs(a - age) < Math.abs(b - age) ? a : b, K.ages[0]);
  const w = clampI(spec.w ?? K.size[0], 1, 4), d = clampI(spec.d ?? K.size[1], 1, 4);
  const density = K.densities ? clampI(spec.density ?? 1, 1, 3) : 1;
  const seed = Math.max(1, Math.round(spec.seed ?? 1));
  const [lo, hi] = storeyRange(spec.kind, age, density);
  const storeys = spec.storeys != null ? clampI(spec.storeys, lo, hi) : lo + Math.floor(rng(hashOf('st', spec.kind, age, density, w, d, seed))() * (hi - lo + 1));
  return { kind: spec.kind, age, w, d, density, storeys, seed };
}
const keyOf = s => `${s.kind}:${s.age}:${s.w}x${s.d}:${s.density}:${s.storeys}:${s.seed}`;

/** Build one model. Pure: same spec → same geometry (tests check it). */
export function ageModel(spec) {
  const s = normalizeSpec(spec);
  const R = rng(hashOf(s.kind, s.age, s.density, s.w, s.d, s.seed));
  const k = new Kit({ flip: R.chance(0.5) });
  const L = look(s.age);
  // seeds 1, 2, 3, 4 walk through the four variants of a kind (then 5–8 again, mirrored or recoloured by R)
  const ctx = { ...s, W: s.w - 0.12, D: s.d - 0.12, floors: s.storeys, v: (s.seed - 1) % 4 };
  const extras = [];
  if (AGE_KINDS[s.kind].densities) zoned(k, L, R, ctx); else civic(k, L, R, ctx, extras);
  const g = k.toGroup(`age:${keyOf(s)}`);
  let tris = g.userData.tris;
  for (const e of extras) { g.add(e); tris += e.userData.tris || 0; }
  const box = new THREE.Box3().setFromObject(g);
  g.userData = { spec: s, key: keyOf(s), tris, height: +box.max.y.toFixed(3), age: AGES[s.age].name };
  return g;
}

/**
 * Flatten a model for instancing: every mesh's transform baked in, geometries merged per material. Named moving parts
 * (the wind turbine's `rotor`) stay apart, in their own frame: { geometry, material, name, pivot: [x, y, z] (where
 * the part's origin sits in the model), axis: [x, y, z] (its local spin axis) } — the game spins them about axis.
 */
export function flattenForInstancing(group) {
  group.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const fixed = new Map(), parts = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    let part = null; for (let p = o.parent; p && p !== group; p = p.parent) if (p.name) { part = p; break; }
    const frame = part ? new THREE.Matrix4().copy(part.matrixWorld).invert() : rootInv;
    const m = new THREE.Matrix4().multiplyMatrices(frame, o.matrixWorld);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = Array.isArray(o.material) && o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = mats[gr.materialIndex]; if (!mat) continue;
      const bucket = part ? (parts.get(part) || parts.set(part, new Map()).get(part)) : fixed;
      if (!bucket.has(mat)) bucket.set(mat, []);
      bucket.get(mat).push({ geo: o.geometry, m, start: gr.start, count: gr.count });
    }
  });
  const out = [];
  for (const [mat, list] of fixed) out.push({ geometry: merge(list), material: mat });
  for (const [part, bucket] of parts) for (const [mat, list] of bucket) {
    const pos = part.userData.pivot || part.position.toArray();
    out.push({ geometry: merge(list), material: mat, name: part.name, pivot: [...pos], axis: part.userData.axis || [0, 0, 1] });
  }
  return out;
}
function merge(list) {
  const P = [], N = [], U = [], I = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, m, start, count } of list) {
    const pa = geo.attributes.position, na = geo.attributes.normal, ua = geo.attributes.uv;
    nm.getNormalMatrix(m);
    const idx = geo.index ? geo.index.array : Array.from({ length: pa.count }, (_, i) => i);
    const s = start, e = Math.min(idx.length, start + count);
    const remap = new Map();
    for (let i = s; i < e; i++) {
      const src = idx[i];
      if (!remap.has(src)) {
        remap.set(src, P.length / 3);
        v.fromBufferAttribute(pa, src).applyMatrix4(m); P.push(v.x, v.y, v.z);
        if (na) { v.fromBufferAttribute(na, src).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); } else N.push(0, 1, 0);
        if (ua) U.push(ua.getX(src), ua.getY(src)); else U.push(0, 0);
      }
      I.push(remap.get(src));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

const partsCache = new Map();
/** flattenForInstancing(ageModel(spec)), cached by the normalized spec (geometries are shared: don't dispose them
 *  while the cache holds them; clearAgeParts() empties it). */
export function ageParts(spec) {
  const s = normalizeSpec(spec), key = keyOf(s);
  if (!partsCache.has(key)) { const g = ageModel(s); const parts = flattenForInstancing(g); parts.spec = s; parts.tris = g.userData.tris; parts.height = g.userData.height; partsCache.set(key, parts); }
  return partsCache.get(key);
}
export function clearAgeParts() { for (const p of partsCache.values()) for (const e of p) e.geometry.dispose(); partsCache.clear(); }

/** Every (kind, density) the game can ask for, in review order: zoned kinds by density, then civic. */
export function ageRows() {
  const rows = [];
  for (const kind of ZONED) for (const density of [1, 2, 3]) rows.push({ kind, density, label: `${AGE_KINDS[kind].label} · ${AGE_KINDS[kind].densities[density].label}` });
  for (const [kind, K] of Object.entries(AGE_KINDS)) if (!K.densities) rows.push({ kind, density: 1, label: K.label });
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------
// The City Kit catalog: one recipe per kind (group "Ages (Railbloom)"), so the baked review works on them too.
// ---------------------------------------------------------------------------------------------------------------
if (!GROUPS.some(g => g.id === 'ages')) GROUPS.push({ id: 'ages', label: 'Ages (Railbloom)' });
if (!CATEGORIES.some(c => c.id === 'railbloom')) CATEGORIES.push({ id: 'railbloom', label: 'Railbloom ages' });
const recipes = {};
for (const [kind, K] of Object.entries(AGE_KINDS)) {
  const a0 = K.ages[0], a1 = K.ages[K.ages.length - 1];
  const ranges = K.densities ? Object.values(K.densities).flatMap(d => Array.isArray(d.storeys[0]) ? d.storeys : [d.storeys]) : Array.isArray(K.storeys[0]) ? K.storeys : [K.storeys];
  const smin = Math.min(...ranges.map(r => r[0])), smax = Math.max(...ranges.map(r => r[1]));
  const params = [{ key: 'age', label: 'Age', min: a0, max: a1, step: 1, def: a0, names: AGE_NAMES.map((n, i) => i >= a0 ? n : '') }];
  if (K.densities) params.push({ key: 'density', label: 'Density', min: 1, max: 3, step: 1, def: 1, names: ['', ...Object.values(K.densities).map(d => d.label)] });
  if (smax > smin) params.push({ key: 'storeys', label: 'Storeys', min: smin, max: smax, step: 1, def: smin });
  recipes[`age-${kind}`] = {
    name: K.label + (K.densities ? '' : ''), group: 'ages', genre: ['railbloom'], zone: K.zone, size: K.size, noStyle: true, noWreck: true,
    blurb: `Railbloom: ${K.label.toLowerCase()} in ${K.ages.map(a => AGE_NAMES[a]).join(', ')}. Any footprint 1–4 × 1–4 in the game (here ${K.size[0]}×${K.size[1]}); the Ages tab shows every age side by side.`,
    params,
    build(p) { return ageModel({ kind, age: p.age, density: p.density, storeys: p.storeys, seed: p.seed }); },
  };
}
addRecipes(recipes);

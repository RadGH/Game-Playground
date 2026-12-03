// Biome Kit — food and goods as small props (2026-12-02, Larkfield A7): dishes on plates, in bowls, pots, pie dishes,
// mugs and on boards; staples in sacks, tins, jars, bottles and paper; farm goods (eggs, milk, honey, wool, hay…).
// A row of data/food-look.json = a vessel (v) + fills (soup, stack, pie, cake, loaf, slices, egg, omelette, salad,
// heap, fish, block…) + any raw parts — ≤ 250 triangles, a dish fits in two hands (≤ 0.4 m), on the shared small-props
// atlas (never untextured, rule 77).
//
//   import { foodList, foodGeometry, foodMaterial, FOOD_LOOKS } from '<path>/biomekit/js/food.js';
//   foodGeometry(id)  → BufferGeometry standing on y = 0 (a table top, a counter, a held tray)
import * as THREE from 'three';
import { makeBuilder, buildParts, toGeometry, smallMaterial, fetchJson, shade } from './smallprops.js';

const LOOK = await fetchJson(new URL('../data/food-look.json', import.meta.url));
export const FOOD_LOOKS = LOOK;
export const foodList = () => Object.keys(LOOK.items);
export const foodMaterial = smallMaterial;
const PI = Math.PI;

/** Vessels: → { parts, top (y of the fill surface), r (fill radius) } */
const VESSEL = {
  none: () => ({ parts: [], top: 0, r: 0.08 }),
  plate: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.07, 0], [0.105, 0.012], [0.11, 0.018], [0.1, 0.016], [0.075, 0.006], [0, 0.006]], col: c ?? '#f0ece0', cell: 'ceramic' }], top: 0.006, r: 0.075 }),
  bowl: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.035, 0], [0.06, 0.02], [0.07, 0.05], [0.064, 0.053]], col: c ?? '#e8e4d8', cell: 'ceramic' }], top: 0.044, r: 0.066 }),
  mug: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.034, 0], [0.036, 0.09], [0.032, 0.09]], col: c ?? '#c8d8e8', cell: 'ceramic' }, { k: 'arc', r: 0.022, a0: -1.3, a1: 1.3, seg: 4, thick: 0.008, high: 0.008, col: c ?? '#c8d8e8', cell: 'ceramic', at: [0.034, 0.045, 0], rot: [PI / 2, 0, 0] }], top: 0.078, r: 0.033 }),
  glass: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.03, 0], [0.034, 0.11], [0.031, 0.11]], col: c ?? '#d8e8ec', cell: 'glass' }], top: 0.095, r: 0.031 }),
  pot: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.06, 0], [0.075, 0.03], [0.075, 0.08], [0.07, 0.083]], col: c ?? '#3a3a3e', cell: 'metal' }, { k: 'box', size: [0.03, 0.008, 0.02], at: [0.085, 0.07, 0], col: c ?? '#3a3a3e', cell: 'metal' }, { k: 'box', size: [0.03, 0.008, 0.02], at: [-0.085, 0.07, 0], col: c ?? '#3a3a3e', cell: 'metal' }], top: 0.072, r: 0.072 }),
  board: c => ({ parts: [{ k: 'box', size: [0.26, 0.02, 0.16], col: c ?? '#a87a4a', cell: 'wood' }], top: 0.02, r: 0.08 }),
  piedish: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.08, 0], [0.1, 0.035], [0.11, 0.037], [0.104, 0.037]], col: c ?? '#e8dcc8', cell: 'ceramic' }], top: 0.03, r: 0.1 }),
  jar: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.035, 0], [0.038, 0.075], [0.03, 0.09], [0.03, 0.095]], col: c ?? '#c8a040', cell: 'glass' }], top: 0.095, r: 0.03 }),
  bottle: c => ({ parts: [{ k: 'lathe', n: 7, prof: [[0, 0], [0.03, 0], [0.032, 0.14], [0.012, 0.18], [0.011, 0.22], [0.009, 0.22]], col: c ?? '#5a3a1a', cell: 'glass' }], top: 0.22, r: 0.009 }),
  milkbottle: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.035, 0], [0.036, 0.1], [0.022, 0.15], [0.02, 0.17], [0.022, 0.175]], col: c ?? '#f8f8f4', cell: 'glass' }], top: 0.175, r: 0.022 }),
  churn: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.085, 0], [0.09, 0.2], [0.05, 0.26], [0.045, 0.3], [0.055, 0.305]], col: c ?? '#b8bcc0', cell: 'metal' }, { k: 'box', size: [0.05, 0.01, 0.012], at: [0.08, 0.22, 0], col: '#8a8e92', cell: 'metal' }, { k: 'box', size: [0.05, 0.01, 0.012], at: [-0.08, 0.22, 0], col: '#8a8e92', cell: 'metal' }], top: 0.305, r: 0.05 }),
  jug: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.04, 0], [0.045, 0.06], [0.035, 0.11], [0.038, 0.12]], col: c ?? '#e8dcc8', cell: 'ceramic' }, { k: 'arc', r: 0.025, a0: -1.3, a1: 1.3, seg: 4, thick: 0.008, high: 0.008, col: c ?? '#e8dcc8', cell: 'ceramic', at: [0.04, 0.065, 0], rot: [PI / 2, 0, 0] }], top: 0.11, r: 0.034 }),
  sack: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.06, 0], [0.085, 0.06], [0.08, 0.16], [0.04, 0.2], [0.032, 0.215], [0.05, 0.24], [0, 0.235]], col: c ?? '#e0d4b8', cell: 'cloth' }], top: 0.24, r: 0.05 }),
  bag: c => ({ parts: [{ k: 'box', size: [0.1, 0.16, 0.07], col: c ?? '#5a7ab0', top: shade(c ?? '#5a7ab0', 0.85), cell: 'cloth' }, { k: 'box', size: [0.1, 0.03, 0.05], at: [0, 0.16, 0], col: shade(c ?? '#5a7ab0', 0.9), cell: 'cloth' }], top: 0.19, r: 0.04 }),
  tin: c => ({ parts: [{ k: 'lathe', n: 8, prof: [[0, 0], [0.04, 0], [0.04, 0.1], [0.042, 0.1], [0.042, 0.115], [0, 0.118]], cols: [c, c, c, '#c8ccd0', '#c8ccd0', '#c8ccd0'], col: c, cell: 'metal' }], top: 0.118, r: 0.04 }),
  cone: c => ({ parts: [{ k: 'lathe', n: 7, prof: [[0, 0], [0.05, 0.12], [0.048, 0.122]], col: c ?? '#e0d4b0', cell: 'cloth' }], top: 0.11, r: 0.045 }),
  parcel: c => ({ parts: [{ k: 'box', size: [0.12, 0.05, 0.08], col: c ?? '#e8e0c8', top: shade(c ?? '#e8e0c8', 1.04), cell: 'cloth' }, { k: 'box', size: [0.124, 0.052, 0.006], col: '#b89a6a', cell: 'cloth' }], top: 0.05, r: 0.04 }),
};

/** Fills: (fill row, vessel) → parts on the vessel's top */
const FILL = {
  soup: (f, V) => {
    const out = [{ k: 'disc', r: V.r, n: 8, col: f.col, cell: 'skin', at: [0, V.top, 0] }];
    (f.bits ?? []).forEach((c, i) => out.push({ k: 'ball', r: f.bitR ?? 0.008, sy: 0.6, n: 4, m: 2, col: c, cell: 'bumpy', at: [0, V.top + 0.002, 0], count: f.n ?? 2, ring: V.r * 0.55, a0: i * 2.1, fill: true }));
    if (f.swirl) out.push({ k: 'disc', r: V.r * 0.35, n: 6, col: f.swirl, at: [V.r * 0.15, V.top + 0.0015, 0] });
    return out;
  },
  stack: (f, V) => {
    const n = f.n ?? 3, r = f.r ?? 0.06, h = f.h ?? 0.012, out = [];
    for (let i = 0; i < n; i++) out.push({ k: 'lathe', n: 8, prof: [[r * 0.96, 0], [r, h * 0.5], [r * 0.95, h], [0, h]], col: f.col, top: f.top ?? shade(f.col, 1.08), cell: f.cell ?? 'crust', at: [0.003 * (i % 2), V.top + i * h, 0] });
    const ty = V.top + n * h;
    if (f.syrup) out.push({ k: 'disc', r: r * 0.7, n: 6, col: f.syrup, at: [0, ty + 0.001, 0] });
    if (f.butter) out.push({ k: 'box', size: [0.02, 0.012, 0.02], col: '#f4e08a', cell: 'skin', at: [0, ty + 0.001, 0] });
    if (f.berries) out.push({ k: 'ball', r: 0.007, n: 4, m: 2, col: f.berries, cell: 'bumpy', at: [0, ty + 0.006, 0], count: 5, ring: r * 0.5, fill: true });
    return out;
  },
  pie: (f, V) => {
    const r = V.r * 0.95, h = f.h ?? 0.02, out = [];
    if (f.lattice) {
      out.push({ k: 'disc', r, n: 8, col: f.filling, cell: 'bumpy', at: [0, V.top + h * 0.6, 0] });
      for (let i = -1; i <= 1; i++) { out.push({ k: 'box', size: [r * 1.9, 0.006, 0.012], col: f.crust, cell: 'crust', at: [0, V.top + h * 0.6, i * r * 0.5] }); out.push({ k: 'box', size: [0.012, 0.008, r * 1.9], col: f.crust, cell: 'crust', at: [i * r * 0.5, V.top + h * 0.6, 0] }); }
    } else out.push({ k: 'lathe', n: 8, prof: [[r, 0], [r * 0.92, h], [r * 0.5, h * 1.5], [0, h * 1.6]], col: f.crust, top: f.top ?? shade(f.crust, 1.1), cell: f.cell ?? 'crust', at: [0, V.top, 0] });
    if (f.bits) f.bits.forEach((c, i) => out.push({ k: 'ball', r: 0.008, sy: 0.7, n: 4, m: 2, col: c, cell: 'bumpy', at: [0, V.top + h * 1.4, 0], count: 3, ring: r * 0.5, a0: i * 2, fill: true }));
    if (f.tail) out.push({ k: 'tri', p: [[r * 0.3, V.top + h * 1.4, 0], [r * 0.55, V.top + h * 3.2, -0.02], [r * 0.55, V.top + h * 3.2, 0.02]], cell: 'fin', col: f.tail });
    return out;
  },
  cake: (f, V) => {
    const r = f.r ?? 0.075, h = f.h ?? 0.06, out = [{ k: 'lathe', n: 8, prof: [[r, 0], [r, h * 0.92], [r * 0.96, h], [0, h]], cols: [f.col, f.col, f.icing ?? f.col, f.icing ?? f.col], cell: 'crust', at: [0, V.top, 0] }];
    if (f.layer) out.push({ k: 'lathe', n: 8, prof: [[r * 1.005, h * 0.45], [r * 1.005, h * 0.55]], col: f.layer, cell: 'skin', at: [0, V.top, 0] });
    if (f.top) out.push({ k: 'ball', r: f.topR ?? 0.01, n: 4, m: 3, col: f.top, cell: 'bumpy', at: [0, V.top + h + 0.006, 0], count: f.topN ?? 5, ring: r * 0.6, step: 2 * PI / (f.topN ?? 5) });
    return out;
  },
  loaf: (f, V) => [{ k: 'ball', r: f.r ?? 0.06, sx: f.sx ?? 1.6, sy: f.sy ?? 0.75, n: 8, m: 4, col: f.col, top: f.top ?? shade(f.col, 0.9), cell: 'crust', at: [0, V.top + (f.r ?? 0.06) * (f.sy ?? 0.75) * 0.95, 0] }, ...(f.drip ? [{ k: 'disc', r: (f.r ?? 0.06) * 0.6, n: 6, sx: 1.6, col: f.drip, at: [0, V.top + (f.r ?? 0.06) * (f.sy ?? 0.75) * 1.9, 0] }] : [])],
  slices: (f, V) => {
    const n = f.n ?? 2, out = [];
    for (let i = 0; i < n; i++) {
      const at = [(i - (n - 1) / 2) * 0.06, V.top + (f.stacked ? i * 0.018 : 0), (i % 2) * 0.01], rot = [0, 0.3 * i, 0];
      out.push({ k: 'box', size: [0.08, 0.014, 0.08], col: f.crust ?? '#b8844a', top: f.col, cell: 'crust', at, rot });
      if (f.topping) out.push({ k: 'box', size: [0.066, 0.004, 0.066], col: f.topping, cell: f.toppingCell ?? 'bumpy', at: [at[0], at[1] + 0.014, at[2]], rot });
    }
    if (f.filling) out.push({ k: 'box', size: [0.084, 0.008, 0.084], col: f.filling, cell: 'bumpy', at: [0, V.top + 0.014, 0], rot: [0, 0.15, 0] }, { k: 'box', size: [0.08, 0.014, 0.08], col: f.crust ?? '#b8844a', top: f.col, cell: 'crust', at: [0, V.top + 0.022, 0], rot: [0, 0.1, 0] });
    return out;
  },
  egg: (f, V) => [{ k: 'disc', r: 0.05, n: 7, sx: 1.15, col: '#fbf8f0', cell: 'skin', at: [0, V.top + 0.003, 0] }, { k: 'ball', r: 0.018, sy: 0.55, n: 6, m: 3, col: f.yolk ?? '#f4b020', cell: 'skin', at: [0.008, V.top + 0.004, 0] }],
  omelette: (f, V) => {
    const out = [{ k: 'ball', r: 0.07, sx: 1, sy: 0.22, sz: 0.55, n: 8, m: 3, col: f.col ?? '#f0c850', top: shade(f.col ?? '#f0c850', 1.05), cell: 'skin', at: [0, V.top + 0.01, 0] }];
    if (f.bits) f.bits.forEach((c, i) => out.push({ k: 'ball', r: 0.007, sy: 0.6, n: 4, m: 2, col: c, cell: 'bumpy', at: [0, V.top + 0.022, 0], count: 3, ring: 0.03, a0: i * 2.3, fill: true }));
    return out;
  },
  salad: (f, V) => {
    const out = [];
    (f.leaves ?? ['#7ab84a']).forEach((c, i) => out.push({ k: 'leaf', len: V.r * 0.9, wid: V.r * 0.7, rise: 0.35, droop: 0.5, col: c, at: [0, V.top, 0], count: 3, ring: 0.004, a0: i * 1.1, step: 2.1 }));
    (f.bits ?? []).forEach((c, i) => out.push({ k: 'ball', r: f.bitR ?? 0.01, n: 4, m: 3, col: c, cell: 'skin', at: [0, V.top + 0.015, 0], count: 2, ring: V.r * 0.45, a0: i * 1.7 + 0.5, fill: true }));
    return out;
  },
  heap: (f, V) => [{ k: 'ball', r: f.r ?? 0.02, sy: f.sy ?? 1, sx: f.sx ?? 1, n: f.around ?? 5, m: 3, col: f.col, cell: f.cell ?? 'skin', top: f.topCol ?? null, at: [0, V.top + (f.r ?? 0.02) * (f.sy ?? 1), 0], count: f.n ?? 4, ring: V.r * (f.spread ?? 0.6), fill: true },
    ...(f.col2 ? [{ k: 'ball', r: f.r ?? 0.02, sy: f.sy ?? 1, n: f.around ?? 5, m: 3, col: f.col2, cell: f.cell ?? 'skin', at: [0, V.top + (f.r ?? 0.02) * (f.sy ?? 1), 0], count: f.n2 ?? 2, ring: V.r * (f.spread ?? 0.6), a0: 1.3, fill: true }] : []),
    ...(f.col3 ? [{ k: 'ball', r: f.r ?? 0.02, sy: f.sy ?? 1, n: f.around ?? 5, m: 3, col: f.col3, cell: f.cell ?? 'skin', at: [0, V.top + (f.r ?? 0.02) * (f.sy ?? 1), 0], count: f.n3 ?? 2, ring: V.r * (f.spread ?? 0.6), a0: 2.6, fill: true }] : [])],
  fish: (f, V) => {
    const L = f.len ?? 0.16, y = V.top + L * 0.08, at = f.at ?? [0, 0, 0];
    return [
      { k: 'ball', r: L * 0.4, sx: 1, sy: 0.22, sz: 0.3, n: 7, m: 3, col: f.col, top: f.back ?? shade(f.col, 0.75), cell: 'scales', at: [at[0], y + at[1], at[2]], rot: [0, f.yaw ?? 0.3, 0] },
      { k: 'tri', p: [[-L * 0.38, y, 0], [-L * 0.58, y + L * 0.02, -L * 0.12], [-L * 0.58, y + L * 0.02, L * 0.12]], cell: 'fin', col: f.back ?? shade(f.col, 0.75), at, rot: [0, f.yaw ?? 0.3, 0] },
    ];
  },
  block: (f, V) => [{ k: 'box', size: f.size ?? [0.08, 0.04, 0.05], col: f.col, top: f.top ?? null, cell: f.cell ?? 'skin', at: [0, V.top, 0], rot: [0, f.yaw ?? 0, 0] }],
  ovoid: (f, V) => [{ k: 'ball', r: f.r ?? 0.025, sy: 1.3, n: 6, m: 4, col: f.col, cell: 'skin', at: [0, V.top + (f.r ?? 0.025) * 1.3, 0], count: f.n ?? 1, ring: f.ring ?? 0, fill: true }],
  stick: (f, V) => [{ k: 'stem', a: [-0.16, V.top + 0.02, 0], b: [0.18, V.top + 0.06, 0], r: 0.004, col: '#8a6a44', cell: 'wood', sides: 3 }],
  cork: (f, V) => [{ k: 'lathe', n: 6, prof: [[V.r * 1.1, 0], [V.r * 1.1, f.h ?? 0.015], [0, f.h ?? 0.015]], col: f.col ?? '#b8946a', cell: f.cell ?? 'wood', at: [0, V.top, 0] }],
  lid: (f, V) => [{ k: 'lathe', n: 8, prof: [[V.r * 1.1, -0.004], [V.r * 1.15, 0.008], [V.r * 0.6, 0.014], [0, 0.015]], col: f.col, cell: f.cell ?? 'cloth', at: [0, V.top, 0] }, ...(f.tie ? [{ k: 'lathe', n: 8, prof: [[V.r * 1.12, -0.012], [V.r * 1.12, -0.004]], col: f.tie, cell: 'cloth', at: [0, V.top, 0] }] : [])],
  wheel: (f, V) => [{ k: 'lathe', n: 8, arc: 0.85, prof: [[0.07, 0], [0.072, 0.025], [0.07, 0.05], [0, 0.05]], cols: [f.rind, f.rind, f.rind, f.col], cell: 'skin', at: [0, V.top, 0] }, { k: 'box', size: [0.07, 0.05, 0.001], col: f.col, cell: 'bumpy', at: [0.035, V.top, 0], rot: [0, 0, 0] }, { k: 'box', size: [0.07, 0.05, 0.001], col: f.col, cell: 'bumpy', at: [0.035 * Math.cos(0.85 * 2 * PI), V.top, 0.035 * Math.sin(0.85 * 2 * PI)], rot: [0, -0.85 * 2 * PI, 0] }],
  fluff: (f, V) => [{ k: 'ball', r: f.r ?? 0.035, n: 6, m: 3, col: f.col, cell: 'bumpy', at: [0, V.top + (f.r ?? 0.035) * 0.8, 0], count: f.n ?? 5, ring: (f.r ?? 0.035) * 1.1, fill: true, s: [1, 0.8, 1] }],
  bale: (f, V) => [{ k: 'box', size: [0.36, 0.2, 0.22], col: f.col, top: shade(f.col, 1.08), cell: 'wood', at: [0, V.top, 0] }, { k: 'box', size: [0.008, 0.204, 0.224], col: '#8a6a3a', cell: 'cloth', at: [-0.08, V.top, 0] }, { k: 'box', size: [0.008, 0.204, 0.224], col: '#8a6a3a', cell: 'cloth', at: [0.08, V.top, 0] }],
  feather: f => [{ k: 'card', w: 0.04, h: 0.16, base: true, cell: 'feather', col: f.col, col2: f.tip ?? f.col, at: [0, 0.006, -0.08], rot: [0.08, 0.3, 0] }, { k: 'stem', a: [0, 0.004, -0.1], b: [0, 0.006, -0.07], r: 0.0016, col: '#e8e0d0', sides: 3, rot: [0, 0.3, 0] }],
};

const cache = new Map();
/** One dish / staple / good as a BufferGeometry (cached), standing on y = 0. */
export function foodGeometry(id) {
  if (!cache.has(id)) {
    const o = LOOK.items[id]; if (!o) throw new Error(`biomekit food: no look for "${id}" (data/food-look.json)`);
    const vf = VESSEL[o.v ?? 'none']; if (!vf) throw new Error(`biomekit food: no vessel "${o.v}" (${id})`);
    const V = vf(o.vc), B = makeBuilder();
    buildParts(B, V.parts);
    for (const f of o.fill ?? []) { const fn = FILL[f.f]; if (!fn) throw new Error(`biomekit food: no fill "${f.f}" (${id})`); buildParts(B, fn(f, V)); }
    if (o.parts) buildParts(B, o.parts);
    cache.set(id, toGeometry(B, { food: id }));
  }
  return cache.get(id);
}
export const makeFood = id => new THREE.Mesh(foodGeometry(id), foodMaterial());

// Biome Kit — forage and finds as small props (2026-12-02, Larkfield A7): mushrooms, berry sprigs, nuts, wild fruit,
// flowers, herbs, feathers, reeds, roots, cones, branches, a river pearl … and the dug finds / lost things / junk.
// Each row of data/forage-look.json names a maker with a few numbers (or lists raw parts); ≤ 150 triangles each, on the
// shared small-props atlas (never untextured, rule 77). Sized as found: a mushroom cluster a hand across, a snow-split
// branch under a metre.
//
//   import { forageList, forageGeometry, forageMaterial, FORAGE_LOOKS } from '<path>/biomekit/js/forage.js';
//   forageGeometry(id)  → BufferGeometry standing on y = 0 (a glint spot, a basket, a hand)
import * as THREE from 'three';
import { makeBuilder, buildParts, toGeometry, smallMaterial, fetchJson, shade, GOLD } from './smallprops.js';

const LOOK = await fetchJson(new URL('../data/forage-look.json', import.meta.url));
export const FORAGE_LOOKS = LOOK;
export const forageList = () => Object.keys(LOOK.items);
export const forageMaterial = smallMaterial;
const PI = Math.PI;

/** Makers: look row → parts (js/smallprops.js buildParts). */
const MAKE = {
  mushroom(o) {
    const n = o.n ?? 1, r = o.r ?? 0.03, h = o.h ?? 0.05, out = [];
    for (let i = 0; i < n; i++) {
      const k = 1 - 0.25 * (i % 3) / 2, a = i * GOLD, d = i ? (o.spread ?? r * 1.6) * Math.sqrt(i / n) : 0;
      const at = [Math.cos(a) * d, 0, Math.sin(a) * d], rr = r * k, hh = h * k, tilt = [i ? 0.15 : 0, a, 0];
      const cap = o.cap ?? 'dome', col = o.capCol, cellC = cap === 'morel' ? 'bumpy' : 'skin';
      if (cap === 'funnel') { out.push({ k: 'lathe', n: 6, prof: [[rr * 0.25, 0], [rr * 0.3, hh * 0.55], [rr, hh], [rr * 0.7, hh * 1.03], [0, hh * 0.92]], cols: [o.stemCol, col, col, col, shade(col, 0.85)], cell: 'skin', at, rot: tilt }); continue; }
      out.push({ k: 'lathe', n: 5, prof: [[rr * 0.28, 0], [rr * 0.24, hh * 0.7], [rr * 0.22, hh]], col: o.stemCol, cell: 'skin', at, rot: tilt });
      const prof = cap === 'flat' ? [[rr, 0], [rr * 0.8, rr * 0.2], [0, rr * 0.28]]
        : cap === 'morel' ? [[rr * 0.5, 0], [rr * 0.58, rr * 0.6], [rr * 0.42, rr * 1.2], [0, rr * 1.6]]
        : cap === 'round' ? [[rr * 0.5, -rr * 0.2], [rr, rr * 0.3], [rr * 0.7, rr * 0.8], [0, rr * 0.95]]
        : [[rr, 0], [rr * 0.9, rr * 0.38], [rr * 0.5, rr * 0.66], [0, rr * 0.75]];
      out.push({ k: 'lathe', n: 6, prof, col, cols: o.spots ? null : null, cell: cellC, at: [at[0], hh * 0.92, at[2]], rot: tilt });
      if (cap !== 'morel' && cap !== 'round') out.push({ k: 'disc', r: rr * 0.95, n: 6, col: o.gillCol ?? shade(o.stemCol, 0.85), cell: 'skin', at: [at[0], hh * 0.92 + 0.001, at[2]], rot: tilt });
    }
    return out;
  },
  sprig(o) {
    const L = o.len ?? 0.18, sc = o.stemCol ?? '#6a5a3a', out = [{ k: 'stem', a: [0, 0.005, 0], b: [0, 0.01, L * 0.55], r: L * 0.025, col: sc }, { k: 'stem', a: [0, 0.01, L * 0.55], b: [L * 0.1, 0.02, L], r: L * 0.018, col: sc }];
    const nl = o.leaves ?? 4;
    for (let i = 0; i < nl; i++) out.push({ k: 'leaf', len: o.leafLen ?? L * 0.35, wid: (o.leafWid ?? 0.55) * (o.leafLen ?? L * 0.35), rise: 0.35, droop: 0.4, col: o.leafCol ?? '#4a7a32', at: [L * 0.03 * (i % 2), 0.012, L * (0.25 + 0.6 * i / nl)], rot: [0, (i % 2 ? 1 : -1) * 1.1 + 0.2 * i, 0] });
    const nb = o.berries ?? 0;
    for (let i = 0; i < nb; i++) { const a = i * GOLD, at = [Math.cos(a) * L * 0.12 + L * 0.06, (o.br ?? 0.008) + 0.01, L * (0.7 + 0.25 * Math.sin(a))]; out.push({ k: 'ball', r: o.br ?? 0.008, n: 4, m: 3, col: o.berryCol, cell: o.berryCell ?? 'skin', at }); }
    return out;
  },
  cluster(o) {   // a little pile of nuts / fruit / berries, with optional husk cups, stalks and a leaf
    const n = o.n ?? 3, r = o.r ?? 0.02, out = [];
    for (let i = 0; i < n; i++) {
      const a = i * GOLD, d = i ? r * 1.5 * Math.sqrt(i / n) * 1.3 : 0, y = i >= 4 ? r * 1.4 : 0, at = [Math.cos(a) * d, r * (o.sy ?? 1) + y, Math.sin(a) * d];
      out.push({ k: 'ball', r, sy: o.sy ?? 1, sx: o.sx ?? 1, n: o.around ?? 6, m: 3, col: i % 2 && o.col2 ? o.col2 : o.col, cell: o.cell ?? 'skin', top: o.topCol ?? null, at, rot: [0, a, 0] });
      if (o.cup) out.push({ k: 'lathe', n: 5, prof: [[0, r * (o.sy ?? 1) * -0.4], [r * 0.9, r * 0.1], [r * 1.02, r * 0.55]], col: o.cup, cell: 'bumpy', at: [at[0], at[1] - r * 0.6, at[2]] });
      if (o.stalk) out.push({ k: 'stem', a: [at[0], at[1] + r * (o.sy ?? 1) * 0.9, at[2]], b: [at[0] + r * 0.2, at[1] + r * (o.sy ?? 1) * 1.5, at[2]], r: r * 0.08, col: o.stalk, sides: 3 });
    }
    if (o.leaf) out.push({ k: 'leaf', len: r * 3, wid: r * 1.6, rise: 0.2, droop: 0.3, col: o.leaf, at: [0, r * 1.8, 0], rot: [0, 0.6, 0] });
    return out;
  },
  flower(o) {
    const heads = o.heads ?? 1, h = o.h ?? 0.2, out = [];
    for (let j = 0; j < heads; j++) {
      const a = j * GOLD, d = j ? 0.03 : 0, hh = h * (1 - 0.15 * j), top = [Math.cos(a) * d, hh, Math.sin(a) * d];
      out.push({ k: 'stem', a: [Math.cos(a) * d * 0.3, 0, Math.sin(a) * d * 0.3], b: top, r: 0.003, col: o.stemCol ?? '#5a8a3a', sides: 3 });
      out.push({ k: 'card', w: o.petalW ?? 0.018, h: o.petalLen ?? 0.025, base: true, cell: 'petal', col: o.petalCol, col2: o.tipCol ?? o.petalCol, count: o.petals ?? 6, step: 2 * PI / (o.petals ?? 6), ring: 0.002, at: top, rot: [-(o.cupped ?? 0.35), 0, 0] });
      if (o.centreCol) out.push({ k: 'ball', r: o.centreR ?? 0.006, n: 4, m: 2, col: o.centreCol, at: [top[0], top[1] + 0.003, top[2]] });
    }
    for (let i = 0; i < (o.leaves ?? 2); i++) out.push({ k: 'leaf', len: o.leafLen ?? h * 0.45, wid: o.leafWid ?? h * 0.15, rise: 0.9, droop: 0.6, col: o.leafCol ?? '#4a7a32', at: [0, 0.005, 0], rot: [0, i * 2.4, 0] });
    return out;
  },
  herb(o) {   // a tied bunch of stems lying down, small leaves, optional flower tufts
    const n = o.n ?? 4, L = o.len ?? 0.18, out = [];
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 0.012, tip = [s * 2.2, 0.012 + 0.004 * (i % 2), L];
      out.push({ k: 'stem', a: [s, 0.008, 0], b: tip, r: 0.0025, col: o.stemCol ?? '#5a7a3a', sides: 3 });
      for (let k = 0; k < (o.leaves ?? 2); k++) out.push({ k: 'leaf', len: o.leafLen ?? 0.04, wid: (o.leafWid ?? 0.5) * (o.leafLen ?? 0.04), rise: 0.1, droop: 0.1, col: o.leafCol, cell: o.leafCell ?? 'leaf', at: [s * (1 + k), 0.012, L * (0.45 + 0.25 * k)], rot: [0, (k % 2 ? 1 : -1) * 0.9 + i * 0.3, 0] });
      if (o.flowerCol) out.push({ k: 'ball', r: o.flowerR ?? 0.008, sy: 1.4, n: 4, m: 2, col: o.flowerCol, cell: 'bumpy', at: tip });
    }
    if (o.tieCol) out.push({ k: 'lathe', n: 5, prof: [[0.018, 0], [0.018, 0.012]], col: o.tieCol, cell: 'cloth', at: [0, 0.018, L * 0.15], rot: [PI / 2, 0, 0] });
    return out;
  },
  feather(o) {
    const L = o.len ?? 0.2;
    return [
      { k: 'card', w: L * (o.wid ?? 0.28), h: L, base: true, cell: 'feather', col: o.col, col2: o.tipCol ?? o.col, at: [0, 0.006, 0], rot: [0.08, 0.3, 0.05] },
      { k: 'stem', a: [0, 0.004, -L * 0.12], b: [0, 0.006, L * 0.05], r: 0.0018, col: o.shaftCol ?? '#e8e0d0', sides: 3, rot: [0, 0.3, 0] },
    ];
  },
  cone(o) {
    const h = o.h ?? 0.08, r = o.r ?? 0.03, n = o.n ?? 2, out = [];
    for (let i = 0; i < n; i++) {
      const prof = [[0, 0], [r * 0.7, h * 0.12], [r, h * 0.35], [r * 0.85, h * 0.6], [r * 0.45, h * 0.86], [0, h]];
      out.push({ k: 'lathe', n: 6, prof, cols: [o.col, o.col, shade(o.col, 1.15), o.col, shade(o.col, 1.1), shade(o.col, 0.8)], cell: 'bumpy', at: [i * r * 2.1 - (n - 1) * r, r * 0.95, i * r * 0.6], rot: [0, i * 0.7, PI / 2 - 0.1 * i] });
    }
    return out;
  },
  roots(o) {
    const n = o.n ?? 3, L = o.len ?? 0.16, r = o.r ?? 0.018, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.45, col = i % 2 && o.col2 ? o.col2 : o.col;
      out.push({ k: 'lathe', n: 5, prof: [[r * 0.9, 0], [r, L * 0.2], [r * 0.6, L * 0.65], [0, L]], col, top: shade(col, 0.8), cell: 'skin', at: [i * r * 0.8, r, 0], rot: [PI / 2, a, 0] });
      out.push({ k: 'leaf', len: L * 0.4, wid: L * 0.12, rise: 0.6, droop: 0.3, col: o.leafCol ?? '#5a8a3a', at: [i * r * 0.8, r, 0], rot: [0, a + PI, 0] });
    }
    return out;
  },
  reeds(o) {
    const n = o.n ?? 5, h = o.h ?? 0.5, out = [];
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 0.02;
      out.push({ k: 'leaf', len: h, wid: 0.025, rise: 0.05, droop: 0.02, col: o.col, dark: o.dark ?? shade(o.col, 0.75), cell: 'leaf', at: [s, 0.005 + 0.004 * (i % 2), 0], rot: [0, 0.08 * (i - n / 2), 0] });
      if (o.headCol && i % 2 === 0) out.push({ k: 'lathe', n: 4, prof: [[0.008, 0], [0.01, h * 0.12], [0.004, h * 0.16]], col: o.headCol, cell: 'bumpy', at: [s + 0.02 * (i - n / 2) * 0.08, 0.012, h * 0.82], rot: [PI / 2, 0, 0] });
    }
    if (o.frost) out.push({ k: 'disc', r: 0.04, n: 5, col: o.frost, at: [0, 0.02, h * 0.4], sx: 1.2 });
    return out;
  },
  branch(o) {
    const L = o.len ?? 0.6, col = o.col ?? '#7a5e40', r = o.r ?? 0.02, out = [
      { k: 'stem', a: [-L / 2, r, 0], b: [0, r * 1.1, L * 0.05], r, col, cell: 'wood' },
      { k: 'stem', a: [0, r * 1.1, L * 0.05], b: [L / 2, r * 0.8, -L * 0.03], r: r * 0.85, col, cell: 'wood' },
      { k: 'stem', a: [L * 0.05, r, L * 0.04], b: [L * 0.25, r * 1.2, L * 0.25], r: r * 0.45, col, cell: 'wood' },
      { k: 'stem', a: [-L * 0.2, r, 0], b: [-L * 0.32, r * 1.3, -L * 0.2], r: r * 0.4, col, cell: 'wood' },
    ];
    if (o.snow) out.push({ k: 'ball', r: r * 1.3, sy: 0.35, sx: 3, n: 5, m: 2, col: o.snow, at: [-L * 0.2, r * 2, 0] }, { k: 'ball', r: r * 1.1, sy: 0.35, sx: 3, n: 5, m: 2, col: o.snow, at: [L * 0.22, r * 1.9, 0] });
    if (o.bark) out.push({ k: 'ball', r: r * 0.6, n: 4, m: 2, col: o.bark, cell: 'bumpy', at: [L * 0.3, r * 1.4, 0], count: 3, ring: r });
    return out;
  },
  lily(o) {
    return [
      { k: 'disc', r: 0.11, n: 9, col: o.padCol ?? '#3a7a3a', cell: 'skin', at: [0, 0.004, 0] },
      { k: 'card', w: 0.03, h: 0.05, base: true, cell: 'petal', col: o.petalCol, col2: o.tipCol ?? o.petalCol, count: 8, step: PI / 4, ring: 0.004, at: [0.02, 0.008, 0], rot: [-0.55, 0, 0] },
      { k: 'card', w: 0.024, h: 0.035, base: true, cell: 'petal', col: o.petalCol, count: 6, step: PI / 3, ring: 0.002, at: [0.02, 0.012, 0], rot: [-1.0, 0, 0] },
      { k: 'ball', r: 0.008, n: 4, m: 2, col: o.centreCol ?? '#e8c040', at: [0.02, 0.016, 0] },
    ];
  },
  fiddlehead(o) {
    const n = o.n ?? 4, out = [];
    for (let i = 0; i < n; i++) {
      const a = i * GOLD, b = [Math.cos(a) * 0.02, 0.012, Math.sin(a) * 0.02], t = [b[0] * 3, 0.1 + 0.015 * (i % 2), b[2] * 3];
      out.push({ k: 'stem', a: b, b: t, r: 0.004, col: o.col, sides: 3 }, { k: 'ball', r: 0.012, sy: 0.8, n: 5, m: 3, col: o.col, cell: 'bumpy', at: t }, { k: 'ball', r: 0.006, n: 4, m: 2, col: shade(o.col, 0.85), at: [t[0] * 1.15, t[1] - 0.01, t[2] * 1.15] });
    }
    return out;
  },
  pearl(o) {
    return [
      { k: 'ball', r: 0.04, sx: 1, sy: 0.2, sz: 0.55, n: 7, m: 3, cell: 'shell', col: o.shellCol, top: o.innerCol, at: [0, 0.008, 0] },
      { k: 'ball', r: 0.04, sx: 1, sy: 0.2, sz: 0.55, n: 7, m: 3, cell: 'shell', col: o.shellCol, top: o.innerCol, at: [-0.004, 0.02, 0], rot: [PI - 0.6, 0, 0] },
      { k: 'ball', r: 0.008, n: 6, m: 4, cell: 'glass', col: o.pearlCol, at: [0.005, 0.016, 0] },
    ];
  },
};

const cache = new Map();
/** One forage item / find as a BufferGeometry (cached), standing on y = 0. */
export function forageGeometry(id) {
  if (!cache.has(id)) {
    const o = LOOK.items[id]; if (!o) throw new Error(`biomekit forage: no look for "${id}" (data/forage-look.json)`);
    const B = makeBuilder();
    if (o.make) { const fn = MAKE[o.make]; if (!fn) throw new Error(`biomekit forage: no maker "${o.make}" (${id})`); buildParts(B, fn(o)); }
    if (o.parts) buildParts(B, o.parts);
    cache.set(id, toGeometry(B, { forage: id }));
  }
  return cache.get(id);
}
export const makeForage = id => new THREE.Mesh(forageGeometry(id), forageMaterial());

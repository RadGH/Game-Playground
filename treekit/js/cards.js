// Tree Kit — the CARD picture (round 3, 2026-11-30): flat leaf cards that do not face the camera — palm and tree-fern
// fronds, fan-palm leaves, willow curtains, single leaves (falling leaves, leaf piles) and glow spots. Painted by
// js/leafpaint.js from data/leaves.json "cards", one row per kind, up to 8 looks; a row is painted the first time a
// tree asks for it. (Before round 3 these cards sampled highdef-3d's foliage atlas, whose frond was a coconut leaf for
// every palm and fern.)
//
//   cardAtlas() → { texture, cell(kind, look) → { u0, v0, u1, v1 }, canvas }
//   CARD_KINDS  the kinds (frond, strand, single, spot)
import * as THREE from 'three';
import { LEAVES } from './species.js';
import { paintCard } from './leafpaint.js';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

export const CARD_KINDS = Object.freeze(Object.keys(LEAVES.cards));
const COLS = 8, CELL = 256;
let cache = null;
export function cardAtlas() {
  if (cache) return cache;
  const rows = CARD_KINDS.length;
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = rows * CELL;
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; markPainted(texture);
  const painted = new Set(), pad = 3 / CELL;
  const cell = (kind, look = 0) => {
    const row = Math.max(0, CARD_KINDS.indexOf(kind)), spec = LEAVES.cards[CARD_KINDS[row]];
    const n = Math.min(COLS, spec.looks?.length || 1), col = ((look % n) + n) % n;
    if (!painted.has(row)) {
      painted.add(row);
      const g = cv.getContext('2d');
      for (let k = 0; k < n; k++) paintCard(g, k * CELL, row * CELL, CELL, spec, k);
      texture.needsUpdate = true;
    }
    return { u0: (col + pad) / COLS, u1: (col + 1 - pad) / COLS, v0: 1 - (row + 1 - pad) / rows, v1: 1 - (row + pad) / rows };
  };
  cache = { texture, cell, canvas: cv };
  return cache;
}

/** A stand-in for node (tests, tools/perf.mjs): the same cells as numbers, nothing painted. */
export const CARD_CELLS_ONLY = Object.freeze({
  cell(kind, look = 0) {
    const row = Math.max(0, CARD_KINDS.indexOf(kind)), rows = CARD_KINDS.length, col = look % COLS;
    return { u0: col / COLS, u1: (col + 1) / COLS, v0: 1 - (row + 1) / rows, v1: 1 - row / rows };
  },
});

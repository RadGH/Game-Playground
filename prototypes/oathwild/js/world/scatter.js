// Oathwild — trees and small decor scattered over the map (not stored: rebuilt the same way everywhere).
// Pure. Same terrain + same placements = the same trees, so the client, the server (colliders) and the tests agree.
//
//   scatter(T, placements, { seed, box: { minX, maxX, minZ, maxZ } })
//     → { trees: [{ art, x, z, y, rot, scale, r }], decor: [{ art, x, z, y, rot, scale, r, solid }] }
//   r = collision radius (trees have a round trunk collider; decor with solid: false is walk-through grass/ferns).
//
// Rules (lessons rule 25): nothing on a road, bridge, ford, water, field, town square, camp ring, shrine, NPC spot,
// quest object or building footprint. Tree kinds follow the biome and region (oak/birch/willow in the vale,
// pine/oak/marsh trees/dead trees in the wilds). Jittered grid: one try per `step` metres.

import { makeRng, hashStr } from '../../../../worldgen/js/noise.js';
import { gameKinds } from '../../../../treekit/js/species.js';

// Tree Kit round 3 (owner 2026-11-30: "Add the new tree system to oathwild and redecorate. Add more trees than before"):
// every region its own mix of the kit's species (each with its own leaf), Ashfield's trees (it had none outside marsh and
// shore), and woods a little denser (TREE_STEP 11 → 9.5 m). Keep a region to about eight kinds: each kind is its own draw
// per block of the world.
const TREE_KINDS = {
  brightwater_vale: [['oak-a', 4], ['oak-b', 3], ['birch', 2], ['silver-birch', 1.5], ['maple', 2], ['beech', 1.5], ['aspen', 1], ['gnarled-oak', 0.8], ['pine-a', 0.8]],
  thornmere_wilds: [['pine-a', 3], ['pine-b', 3], ['fir', 2], ['larch', 1.5], ['cedar', 0.8], ['oak-b', 1.5], ['gnarled-oak', 1], ['dead-tree', 0.4], ['dead-snag', 0.3]],
  arena_grounds: [['oak-a', 3], ['oak-b', 2], ['maple', 2], ['beech', 1.5], ['birch', 2], ['poplar', 1], ['blossom', 0.6], ['pine-a', 1]],      // the arena's own valley (data/arena/map.json)
  ashfield: [['gnarled-oak', 3], ['autumn-maple', 1.5], ['birch', 2], ['aspen', 1], ['oak-b', 1], ['yew', 1.2], ['dead-snag', 1.2], ['dead-tree', 0.8]],   // grey, old, autumnal round the graveyard
  marsh: [['marsh-tree', 3], ['willow', 2], ['cypress', 2], ['dead-tree', 1], ['dead-snag', 0.5]],
  shore: [['willow', 2], ['poplar', 0.6]],
};
export const TREE_STEP = 9.5;
// TREES ARE BIG (owner 2026-11-24: "Think big fantasy RPGs, trees 10-15 times taller than you. That's a tree. Trees aren't
// just 3x taller than a person. Big trees better" — lessons rule on tree scale). A person is 1.8 m, so a grown tree is
// 18-27 m and an old giant in the deep woods 35-45 m. The kinds and their sizes are DATA in the Tree Kit
// (treekit/data/species.json, "oathwild" block — one file for the drawing and the colliders, lessons rule 22):
// `story` = the tree drawn (treekit/js/build.js: a few big leaf clumps, never hundreds of tiny leaves); `h` = its height
// in metres at scale 1; `trunk` = the DRAWN trunk's radius 1 m above the ground and `crown` = the drawn canopy's radius
// at that height, both measured from the built tree by treekit/tools/measure.mjs (collision + spacing).
// The understory (environment round 2026-11-24, "the missing mid layer"): walk-through plants drawn with the same leaf
// tufts as the trees — shrubs at the feet of trees, and a forest EDGE that steps down (wood → saplings → shrubs → meadow)
// instead of a hard line. No colliders: the server never reads these (understory() is called by the client only).
const KINDS = gameKinds('oathwild');
export const TREE_SPECIES = KINDS.trees;
export const UNDERSTORY_SPECIES = KINDS.understory;
const GIANT_OF = { brightwater_vale: 'ancient-oak', thornmere_wilds: 'giant-spruce', arena_grounds: 'ancient-oak', ashfield: 'ancient-oak' };
const GIANT_WOOD = { brightwater_vale: 0.3, thornmere_wilds: 0.5, arena_grounds: 0.4, ashfield: 0.3 };   // how thick a wood must be for a giant (the vale's woods are thinner)
// the rare landmark: an elder oak (58 m, the kit's fantasy giant) at the very heart of a wood, standing over the hills
const ELDER_OF = { brightwater_vale: 0.42, arena_grounds: 0.45 };   // how thick a wood must be for a giant (the vale's woods are thinner)
const DECOR = {
  meadow: [['rock-small', 3], ['rock-medium', 1.2], ['bush-a', 3], ['bush-b', 2], ['boulder', 0.4]],
  wildgrass: [['rock-small', 2], ['rock-medium', 1.5], ['bush-a', 2], ['bush-c', 2], ['boulder-mossy', 0.7], ['stump-a', 1]],
  forest: [['fern', 3], ['mushrooms', 2], ['stump-a', 1.5], ['log', 1], ['bush-c', 2], ['rock-cluster', 1]],
  marsh: [['reeds', 4], ['bog-plant', 3], ['log-hollow', 0.5]],
  shore: [['reeds', 3], ['rock-small', 1]],
  rock: [['rock-large', 2], ['rock-slab', 1.5], ['cliff-chunk', 0.6]],
};
const WALK_THROUGH = new Set(['fern', 'mushrooms', 'reeds', 'bog-plant', 'bush-a', 'bush-b', 'bush-c', 'rock-small']);
export const DECOR_KINDS = Object.freeze([...new Set(Object.values(DECOR).flat().map(([k]) => k))]);   // every scattered decor id (the map editor's list)
const RADIUS = { 'rock-small': 0.3, 'rock-medium': 0.6, 'boulder': 1.3, 'boulder-mossy': 1.1, 'rock-large': 1.1, 'rock-slab': 1.2, 'cliff-chunk': 2.5, 'rock-cluster': 0.8, 'stump-a': 0.4, 'log': 0.5, 'log-hollow': 0.6 };

/** Collision radius and solidity of a decor piece (the map editor's added pieces use the scatter's own numbers). */
export const decorInfo = art => ({ r: RADIUS[art] || 0.5, solid: !WALK_THROUGH.has(art) });

function pick(list, rng) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
  return list[list.length - 1][0];
}

/** Keep-out circles from the hand placements (buildings, props, shrines, chests, objects, NPCs, camps). */
export function keepOuts(T, placements, extra = []) {
  const out = [];
  for (const b of placements.buildings || []) out.push([b.at[0], b.at[1], (b.footprint || 6) / 2 + 2]);
  for (const p of placements.props || []) out.push([p.at[0], p.at[1], (p.r || 0.8) + 1]);
  for (const g of ['shrines', 'chests', 'objects']) for (const p of placements[g] || []) out.push([p.at[0], p.at[1], 3]);
  for (const c of placements.camps || []) out.push([c.at[0], c.at[1], c.clear || 14]);
  for (const p of Object.values(T.places)) if (p.flat) out.push([p.at[0], p.at[1], p.flat]);
  for (const b of T.bridges) out.push([b.at[0], b.at[1], b.reach + 4]);
  for (const e of extra) out.push(e);
  return out;
}

export function scatter(T, placements, { seed = T.seed, box = null, treeStep = TREE_STEP, decorStep = 9, extra = [] } = {}) {
  const B = box || T.bounds;
  const kos = keepOuts(T, placements, extra);
  const cellKO = new Map();          // bucket keep-outs by 32 m cells for speed
  const key = (i, k) => `${i},${k}`;
  for (const ko of kos) {
    const r = ko[2];
    for (let i = Math.floor((ko[0] - r) / 32); i <= Math.floor((ko[0] + r) / 32); i++) for (let k = Math.floor((ko[1] - r) / 32); k <= Math.floor((ko[1] + r) / 32); k++) {
      const kk = key(i, k);
      if (!cellKO.has(kk)) cellKO.set(kk, []);
      cellKO.get(kk).push(ko);
    }
  }
  const blocked = (x, z, r) => (cellKO.get(key(Math.floor(x / 32), Math.floor(z / 32))) || []).some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r);
  const clearOfRoad = (x, z, r) => { const rd = T.roadAt(x, z, 12); return !rd || rd.d > rd.half + r + 1.5; };
  const trees = [], decor = [];
  // landmark trees named by the map (a place with "tree": an elder oak at the heart of the Hartwood): planted first, and
  // nothing else grows within half its crown
  const marks = [];
  for (const p of Object.values(T.places)) {
    const sp = p.tree && TREE_SPECIES[p.tree];
    if (!sp || p.at[0] < B.minX || p.at[0] >= B.maxX || p.at[1] < B.minZ || p.at[1] >= B.maxZ) continue;
    const t = { art: p.tree, x: r2(p.at[0]), z: r2(p.at[1]), y: r2(T.heightAt(p.at[0], p.at[1])), rot: 0.7, scale: 1, r: r2(sp.trunk), h: r2(sp.h), crown: r2(sp.crown), landmark: true };
    trees.push(t); marks.push(t);
  }
  for (let gx = Math.ceil(B.minX / treeStep) * treeStep; gx < B.maxX; gx += treeStep) for (let gz = Math.ceil(B.minZ / treeStep) * treeStep; gz < B.maxZ; gz += treeStep) {
    const rng = makeRng(hashStr(`t${seed}:${gx}:${gz}`));
    const x = gx + (rng() - 0.5) * treeStep * 0.9, z = gz + (rng() - 0.5) * treeStep * 0.9;
    if (!T.inPlay(x, z)) continue;
    const f = T.forestAt(x, z);
    if (rng() > f * 0.95) continue;
    const biome = T.biomeAt(x, z);
    const list = biome === 'marsh' ? TREE_KINDS.marsh : biome === 'shore' ? TREE_KINDS.shore : TREE_KINDS[T.regionAt(x, z)];
    if (!list || T.slopeAt(x, z) > 28) continue;
    const w = T.waterAt(x, z);
    if (w && w.depth > -0.2) continue;
    let art = pick(list, rng);
    // the heart of a wood (forest density high): now and then an old giant that stands over everything round it
    const reg = T.regionAt(x, z);
    if (GIANT_OF[reg] && biome !== 'marsh' && f > (GIANT_WOOD[reg] ?? 0.5) && rng() < 0.1) art = GIANT_OF[reg];
    if (ELDER_OF[reg] && biome !== 'marsh' && f > ELDER_OF[reg] && rng() < 0.02) art = 'elder-oak';
    const sp = TREE_SPECIES[art] || TREE_SPECIES['oak-a'];
    const scale = 0.85 + rng() * 0.3;
    // the trunk keeps off roads and buildings; the canopy keeps clear of buildings and camps (a crown through a roof
    // is the "world pieces clip" bug, rule 25), but may hang over a road
    if (blocked(x, z, Math.max(1, sp.crown * scale * 0.55)) || !clearOfRoad(x, z, Math.max(1, sp.trunk * scale + 0.5))) continue;
    if (sp.giant && trees.some(t => Math.hypot(t.x - x, t.z - z) < sp.crown * 0.7)) continue;
    if (marks.some(m => Math.hypot(m.x - x, m.z - z) < m.crown * 0.5 + sp.trunk * scale)) continue;
    trees.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(rng() * 6.283), scale: r2(scale), r: r2(sp.trunk * scale), h: r2(sp.h * scale), crown: r2(sp.crown * scale) });
  }
  for (let gx = Math.ceil(B.minX / decorStep) * decorStep; gx < B.maxX; gx += decorStep) for (let gz = Math.ceil(B.minZ / decorStep) * decorStep; gz < B.maxZ; gz += decorStep) {
    const rng = makeRng(hashStr(`d${seed}:${gx}:${gz}`));
    if (rng() > 0.42) continue;
    const x = gx + (rng() - 0.5) * decorStep * 0.9, z = gz + (rng() - 0.5) * decorStep * 0.9;
    if (!T.inPlay(x, z)) continue;
    const biome = T.biomeAt(x, z);
    const list = DECOR[biome];
    if (!list) continue;
    const art = pick(list, rng);
    const r = RADIUS[art] || 0.5;
    const w = T.waterAt(x, z);
    if (w && w.depth > (biome === 'marsh' || biome === 'shore' ? 0.3 : -0.1)) continue;
    if (blocked(x, z, r) || !clearOfRoad(x, z, r)) continue;
    if (trees.some(t => Math.abs(t.x - x) < 2 && Math.abs(t.z - z) < 2)) continue;
    decor.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(rng() * 6.283), scale: r2(0.8 + rng() * 0.5), r, solid: !WALK_THROUGH.has(art) });
  }
  return { trees, decor };
}
const r2 = v => Math.round(v * 100) / 100;

/**
 * Shrubs and saplings round the trees and along the woods' edges (client drawing only; walk-through, same seed = same
 * plants). `trees` = scatter()'s trees. → [{ art, x, z, y, rot, h }]
 */
export function understory(T, placements, trees, { seed = T.seed, box = null, step = 7 } = {}) {
  const B = box || T.bounds;
  const cells = new Map();          // keep-outs bucketed by 32 m cells (as scatter() does)
  for (const ko of keepOuts(T, placements)) {
    const r = ko[2] + 2;
    for (let i = Math.floor((ko[0] - r) / 32); i <= Math.floor((ko[0] + r) / 32); i++) for (let k = Math.floor((ko[1] - r) / 32); k <= Math.floor((ko[1] + r) / 32); k++) {
      const kk = i * 100003 + k; if (!cells.has(kk)) cells.set(kk, []); cells.get(kk).push(ko);
    }
  }
  const blocked = (x, z, r) => (cells.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)) || []).some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r);
  // forestAt is 0 within 5 m of a road and in towns, fields, marsh and water, so "any forest here" stands in for the
  // (75 µs) road check: a plant only grows where a tree could
  const ok = (x, z, r, f = T.forestAt(x, z)) => f > 0 && T.inPlay(x, z) && !blocked(x, z, r) && T.slopeAt(x, z) < 30;
  const out = [];
  const add = (art, x, z, rng, k = 1) => { const sp = UNDERSTORY_SPECIES[art]; out.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(rng() * 6.283), h: r2(sp.h * k * (0.8 + rng() * 0.45)) }); };
  // the shrubs of each region (Tree Kit round 3: flowering and berry bushes, ferns, holly; heather and gorse on the wild ground)
  const SHRUBS = {
    brightwater_vale: [['shrub', 3], ['shrub-tall', 1.5], ['berry-bush', 1], ['rose-bush', 0.8], ['elderflower', 0.8], ['holly', 0.6], ['fern-clump', 1.5]],
    thornmere_wilds: [['shrub', 2], ['fern-clump', 2.5], ['juniper-bush', 1.2], ['heather', 1], ['holly', 0.8], ['rhododendron', 0.6], ['shrub-dry', 0.8]],
    arena_grounds: [['shrub', 3], ['shrub-tall', 1.5], ['rose-bush', 1], ['hydrangea', 0.6], ['lilac', 0.6], ['fern-clump', 1]],
    ashfield: [['shrub-dry', 2], ['heather', 2], ['gorse', 1.5], ['berry-bush', 1], ['holly', 1], ['fern-clump', 0.8]],
  };
  const pickS = (list, rng) => { let t = list.reduce((a, [, w]) => a + w, 0) * rng(); for (const [k, w] of list) if ((t -= w) <= 0) return k; return list[0][0]; };
  const shrubFor = (rng, x = 0, z = 0) => pickS(SHRUBS[T.regionAt(x, z)] || [['shrub', 3], ['shrub-tall', 1], ['shrub-berry', 0.4]], rng);
  // 1) at the feet of trees: a shrub or two just inside the crown's edge (bushes hug trunks in every real wood)
  for (const t of trees) {
    if (/dead|giant|ancient/.test(t.art)) continue;
    const rng = makeRng(hashStr(`u${seed}:${t.x}:${t.z}`));
    const n = rng() < 0.45 ? 0 : rng() < 0.7 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283, d = (t.crown || 4) * (0.45 + rng() * 0.5);
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (ok(x, z, 1)) add(shrubFor(rng, x, z), x, z, rng);
    }
  }
  // 2) the edge of a wood: where the forest thins (forestAt ≈ 0.1-0.5) saplings stand nearer the wood, shrubs further out
  for (let gx = Math.ceil(B.minX / step) * step; gx < B.maxX; gx += step) for (let gz = Math.ceil(B.minZ / step) * step; gz < B.maxZ; gz += step) {
    const rng = makeRng(hashStr(`e${seed}:${gx}:${gz}`));
    const x = gx + (rng() - 0.5) * step * 0.9, z = gz + (rng() - 0.5) * step * 0.9;
    const f = T.forestAt(x, z);
    if (f < 0.06 || f > 0.55) continue;
    const edge = 1 - Math.abs(f - 0.26) / 0.26;               // 1 at the middle of the edge band
    const roll = rng();                                         // (forestAt is already 0 in towns, fields, roads and marsh)
    if (f > 0.22 && roll < edge * 0.3) { if (ok(x, z, 1.2, f)) add(T.regionAt(x, z) === 'thornmere_wilds' && rng() < 0.6 ? 'sapling-spruce' : rng() < 0.3 ? 'sapling-birch' : 'sapling', x, z, rng); }
    else if (roll < edge * 0.75) { if (ok(x, z, 1, f)) add(shrubFor(rng, x, z), x, z, rng); }
  }
  return out;
}

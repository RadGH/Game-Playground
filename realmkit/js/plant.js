// Realm Kit — where the trees stand. Pure (the workers run it): one square tile at a time, the same trees every
// time, from the biome at each spot (its tree list and density), the forest stands and clearings (js/surface.js),
// never on water, rock, snow, a river bed or a steep face.
//
//   plantTile(realm, tx, tz, size = 128) → { trees: Float32Array [x, y, z, height, turn, kind] per tree, kinds: [key],
//                                            drawn: Float32Array [4 per tree: the drawn ground at DRAWN_SPACINGS − y],
//                                            cleared: [[x, z, kind key, edit id]] the trees a player edit took (H4) }
//   kind key: 'species|state|season'
// Heights follow the owner's rule (lessons 74): a grown tree is 18–27 m (10–15× a person), conifers to ~32 m, and the
// thick of a wood has giants of 35–50 m.
import { loadJSON } from './provinces.js';
import { getBiome } from './surface.js';
import { hash2 } from './noise.js';
import { latticeHeights } from './nodebuild.js';

/** The spacings whose drawn ground the trees learn their height on (js/trees3d.js picks by distance, the way the
 *  ground pieces morph): every tree knows how far the ground drawn at 4, 8, 16 and 32 m sits from its own foot. */
export const DRAWN_SPACINGS = [4, 8, 16, 32];

const TK = await loadJSON(new URL('../../treekit/data/species.json', import.meta.url));
export const TREE_SPECIES = TK.species;
const SPACING = 5.5, SHRUB_STEP = 3;
/** R6 (owner 2026-12-11: "foliage and trees are on point, but there is still a lack of bushes"): the understory was
 *  capped at ~75 a hectare whatever the biome asked for (moor 320, rainforest 300), and open ground had 25–40. Now a
 *  biome's shrubs × SHRUB_MORE (+ SHRUB_BASE where it has any to speak of), up to SHRUB_MAX a hectare, in thickets and
 *  gaps (slow noise), thicker where a wood thins out (forest edges and glades). Drawn near only, thinning with distance
 *  (js/trees3d.js SHRUB_FADE). */
/** Added to a shrub's 32 m drawn offset (aDrawn.w): js/trees3d.js tells shrubs from trees by it. */
export const SHRUB_FLAG = 4096;
export const SHRUB_MORE = 1.6, SHRUB_BASE = 40, SHRUB_MAX = 420;
const CAND_HA = 10000 / (SHRUB_STEP * SHRUB_STEP);
/** Slow value noise 0..1 over a ~26 m lattice (thickets and gaps of bushes). */
function clumpAt(x, z, seed) {
  const L = 26, fx = x / L, fz = z / L, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
/** Shrubs a hectare the understory aims for in a biome (before thickets and edges). */
export const shrubsPerHa = count => Math.min(SHRUB_MAX, count * SHRUB_MORE + (count >= 20 ? SHRUB_BASE : 0));
/** Is this Tree Kit species a shrub (understory: drawn near only, no collider)? */
export const isShrub = id => ['bush', 'fern', 'bamboo'].includes(TK.species[id]?.form) || /bush|fern|heather|shrub/.test(id);

function pick(weights, u) {
  let sum = 0; for (const k in weights) sum += weights[k];
  let t = u * sum; for (const k in weights) { if (t < weights[k]) return k; t -= weights[k]; }
  return Object.keys(weights)[0];
}

/** How wide a species' crown is for its height (Tree Kit crown.radius ÷ size.height; ~0.3 when not given). */
const CROWN_SHARE = Object.fromEntries(Object.entries(TK.species).map(([id, sp]) => [id, sp.crown?.radius && sp.size?.height ? Math.min(0.6, sp.crown.radius / sp.size.height) : 0.3]));
/** T1 (owner 2026-12-10: "big trees spawn too close to each other"): two trees stand at least this share of the sum of
 *  their crown radii apart (crowns may touch and overlap a little, as in a real wood, but a giant never grows through
 *  its neighbour). Bigger trees go in first; a smaller one stands only where no standing crown is too close. */
export const CROWN_GAP = 0.55;
export const crownRadius = (id, height) => (CROWN_SHARE[id] ?? 0.3) * height;
const MAX_REACH = 2 * 0.6 * 50 * CROWN_GAP;               // the farthest two crowns can push each other apart (two 50 m giants)

/** H4: is a tree at (x, z) on a player edit (its trunk, or within r of it)? → the edit's id or null. */
const geAt = { on: false, id: null, kind: null, core: 1e9 };
export function editUnder(realm, x, z, r) {
  const ge = realm.edits;
  // the trunk's foot, then two rings (half and all of r, 8 directions)
  for (let k = -1; k < 16; k++) {
    const rr = k < 8 ? r * 0.5 : r, a = k * 0.7854;
    const px = k < 0 ? x : x + rr * Math.cos(a), pz = k < 0 ? z : z + rr * Math.sin(a);
    ge.at(px, pz, realm.heightAt(px, pz), geAt);
    if (geAt.on) return geAt.id;
  }
  return null;
}
/** How near a player edit a trunk (or a shrub) may stand (m) — Realm Kit's own roads keep trees 4 m and shrubs 2 m off
 *  (surface.js / plant.js W3), and the edit's dirt is drawn from 2 m vertices, so it reaches ~2 m past the edit: a tree
 *  nearer than this stood in the drawn dirt (lead's look at H4's first shots). */
export const EDIT_CLEAR = { tree: 4, shrub: 2 };

export function plantTile(realm, tx, tz, size = 128) {
  // H4 (the player edits layer, js/groundedits.js): a tile an edit reaches into is planted as the ground was made (the
  // same trees, none moved, none added), then what stands on an edit is dropped (cleared: [x, z, kind key, edit id] —
  // the page puts them in the felled list) and the rest are stood on the edited ground
  const ge = realm.edits;
  if (ge && ge.size && ge.touches(tx - 1, tz - 1, tx + size + 1, tz + size + 1)) {
    const r = ge.suspend(() => plantRaw(realm, tx, tz, size)), keep = [], cleared = [];
    for (let o = 0; o < r.out.length; o += 6) {
      const key = r.kinds[r.out[o + 5]], x = r.out[o], z = r.out[o + 2];
      const id = editUnder(realm, x, z, isShrub(key.split('|')[0]) ? EDIT_CLEAR.shrub : EDIT_CLEAR.tree);
      if (id !== null) { cleared.push([Math.fround(x), Math.fround(z), key, id]); continue; }
      keep.push(x, realm.heightAt(x, z, 4), z, r.out[o + 3], r.out[o + 4], r.out[o + 5]);
    }
    return { trees: Float32Array.from(keep), kinds: r.kinds, drawn: drawnOf(realm, keep, r.kinds, tx, tz, size), cleared };
  }
  const r = plantRaw(realm, tx, tz, size);
  return { trees: Float32Array.from(r.out), kinds: r.kinds, drawn: drawnOf(realm, r.out, r.kinds, tx, tz, size), cleared: [] };
}

function plantRaw(realm, tx, tz, size) {
  const so = realm.newSurfaceOut();
  const out = [], kinds = [], kindIx = new Map();
  const seed = realm.seed | 0;
  // one candidate per 5.5 m cell, the same answer from any tile (so neighbours agree across a tile's edge)
  function candidate(gi, gj) {
    const u1 = hash2(gi, gj, seed), u2 = hash2(gi, gj, seed + 1), u3 = hash2(gi, gj, seed + 2), u4 = hash2(gi, gj, seed + 3);
    if (u1 > 0.6) return null;                                // most cells hold nothing (max ~200 trees a hectare)
    const x = (gi + 0.15 + 0.7 * u2) * SPACING, z = (gj + 0.15 + 0.7 * u3) * SPACING;
    if (x < 0 || z < 0 || x > realm.size || z > realm.size) return null;
    const h = realm.heightAt(x, z, 4);
    const e = 1.5, hx = realm.heightAt(x + e, z, 4) - h, hz = realm.heightAt(x, z + e, 4) - h;
    const steep = 1 - 1 / Math.hypot(hx / e, 1, hz / e);
    realm.surfaceAt(x, z, h, steep, so);
    if (so.trees <= 0 || so.water > h - 0.3 || steep > 0.3) return null;
    // chance by density: trees a hectare ÷ ~200 candidates a hectare
    if (u1 / 0.6 > so.trees / 200) return null;
    const B = getBiome(so.biome), T = B.trees;
    if (!T?.species || !Object.keys(T.species).length) return null;
    const id = pick(T.species, u4);
    const sp = TREE_SPECIES[id]; if (!sp) return null;
    const u5 = hash2(gi, gj, seed + 4), u6 = hash2(gi, gj, seed + 5);
    let state = 'mature', mul = 1;
    if (T.sizes) { state = pick(T.sizes, u5); if (state === 'sapling' || state === 'young') mul = state === 'young' ? 0.6 : 0.3; else if (state === 'ancient') mul = 1.35; }
    else if (u5 < 0.18) { state = 'young'; mul = 0.6; }
    const giant = so.trees > 60 && u6 < 0.015 && state !== 'sapling' && !/dead|bush|fern/.test(id);
    const base = Math.max(5, Math.min(32, (sp.size?.height || 10) * 1.6));
    const height = (giant ? Math.min(50, base * 1.75) : base * mul) * (0.85 + 0.3 * u6);
    if (giant) state = 'ancient';
    const season = T.season || 'summer';
    const key = `${id}|${state === 'ancient' || state === 'young' ? 'mature' : state}|${season}`;
    return { x, h, z, height, turn: u2 * Math.PI * 2, key, r: crownRadius(id, height), prio: height + 0.01 * u4, shrub: isShrub(id) };
  }
  // candidates over the tile and a margin as wide as the farthest two crowns can reach, then the spacing by crown size
  const m = Math.ceil(MAX_REACH / SPACING), gi0 = Math.round(tx / SPACING), gj0 = Math.round(tz / SPACING), n = Math.round(size / SPACING);
  const W = n + 2 * m, C = new Array(W * W).fill(null);
  for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) C[b * W + a] = candidate(gi0 - m + a, gj0 - m + b);
  // biggest first: a tree stands if no tree already standing is too close (a greedy Poisson-disk by crown size, run
  // over the margin too, so two neighbouring tiles agree about the trees along their edge)
  const order = [];
  for (let k = 0; k < C.length; k++) if (C[k] && !C[k].shrub) order.push(k);
  order.sort((p, q) => C[q].prio - C[p].prio);
  const stand = new Uint8Array(C.length);
  for (const k of order) {
    const c = C[k], a = k % W, b = (k - a) / W, reach = Math.ceil((c.r + 0.6 * 50) * CROWN_GAP / SPACING) + 1;
    let ok = true;
    for (let db = -reach; db <= reach && ok; db++) for (let da = -reach; da <= reach; da++) {
      const aa = a + da, bb = b + db; if (aa < 0 || bb < 0 || aa >= W || bb >= W) continue;
      const kk = bb * W + aa; if (!stand[kk]) continue;
      const o = C[kk]; if (Math.hypot(o.x - c.x, o.z - c.z) < (o.r + c.r) * CROWN_GAP) { ok = false; break; }
    }
    if (ok) stand[k] = 1;
  }
  for (let b = m; b < m + n; b++) for (let a = m; a < m + n; a++) {
    const k = b * W + a, c = C[k]; if (!c || (!c.shrub && !stand[k])) continue;
    let kk = kindIx.get(c.key); if (kk === undefined) { kk = kinds.length; kindIx.set(c.key, kk); kinds.push(c.key); }
    out.push(c.x, c.h, c.z, c.height, c.turn, kk);
  }
  // the understory (S2b, owner: "no grass, bushes, or rocks"): each biome's shrubs per hectare, on a 4 m lattice of
  // candidates, never on water, rock, snow or steep ground; drawn near only (js/trees3d.js keeps them off the far cards)
  const SN = Math.round(size / SHRUB_STEP);
  for (let b = 0; b < SN; b++) for (let a = 0; a < SN; a++) {
    const gi = Math.round(tx / SHRUB_STEP) + a, gj = Math.round(tz / SHRUB_STEP) + b;
    const u1 = hash2(gi, gj, seed + 11);
    if (u1 > 0.42) continue;                                  // at most ~470 a hectare (a thicket)
    const x = (gi + 0.1 + 0.8 * hash2(gi, gj, seed + 12)) * SHRUB_STEP, z = (gj + 0.1 + 0.8 * hash2(gi, gj, seed + 13)) * SHRUB_STEP;
    if (x < 0 || z < 0 || x > realm.size || z > realm.size) continue;
    const h = realm.heightAt(x, z, 4), e = 1.5, hx = realm.heightAt(x + e, z, 4) - h, hz = realm.heightAt(x, z + e, 4) - h;
    const steep = 1 - 1 / Math.hypot(hx / e, 1, hz / e);
    if (steep > 0.33) continue;
    realm.surfaceAt(x, z, h, steep, so);
    if (so.water > h - 0.2 || so.w[5] + so.w[6] + so.w[7] > 0.4) continue;
    if (so.road < 2 || so.trail < 1 || so.town > 0.2) continue;                         // W3: no shrubs on roads, trails or in towns
    const T = getBiome(so.biome).trees;
    if (!T?.shrubs || !T.shrubCount) continue;
    // thickets and gaps (×0.25 … ×1.75), thicker where the wood thins out (an edge or a glade: 5–60 trees a hectare)
    const clump = 0.25 + 1.5 * Math.min(1, Math.max(0, (clumpAt(x, z, seed + 21) - 0.25) / 0.5));
    const edge = so.trees > 5 && so.trees < 60 ? 1.35 : 1;
    if (u1 > shrubsPerHa(T.shrubCount) * clump * edge / CAND_HA) continue;
    const id = pick(T.shrubs, hash2(gi, gj, seed + 14)), sp = TREE_SPECIES[id]; if (!sp) continue;
    const height = (sp.size?.height || 1.5) * 1.1 * (0.8 + 0.4 * hash2(gi, gj, seed + 15));
    const key = `${id}|mature|${T.season || 'summer'}`;
    let k = kindIx.get(key); if (k === undefined) { k = kinds.length; kindIx.set(key, k); kinds.push(key); }
    out.push(x, h, z, height, hash2(gi, gj, seed + 16) * Math.PI * 2, k);
  }
  return { out, kinds };
}

function drawnOf(realm, out, kinds, tx, tz, size) {
  // S2c (owner 2026-12-10: trees float until ~100 m away): the ground far off is drawn on coarser lattices, so each tree
  // learns the drawn height under it at each spacing, and the drawing slides it the way the ground slides
  // (4 and 8 m: the three corners of the tree's own triangle; trees never stand on the steep ground the lattice
  // prefilter changes. 16 and 32 m: one lattice for the tile. Shrubs are drawn near only: 4 m is all they need.)
  const nT = out.length / 6, drawn = new Float32Array(nT * 4);
  const tri = (x, z, sp) => {
    const i = Math.floor(x / sp), j = Math.floor(z / sp), u = x / sp - i, v = z / sp - j, w = sp * 2;
    const h00 = realm.heightAt(i * sp, j * sp, w), h11 = realm.heightAt((i + 1) * sp, (j + 1) * sp, w);
    if (u >= v) { const h10 = realm.heightAt((i + 1) * sp, j * sp, w); return h00 + (h10 - h00) * u + (h11 - h10) * v; }
    const h01 = realm.heightAt(i * sp, (j + 1) * sp, w); return h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
  const shrub = new Uint8Array(nT); for (let t = 0; t < nT; t++) shrub[t] = isShrub(kinds[out[t * 6 + 5]].split('|')[0]) ? 1 : 0;
  for (let t = 0; t < nT; t++) {
    const x = out[t * 6], y = out[t * 6 + 1], z = out[t * 6 + 2];
    drawn[t * 4] = tri(x, z, 4) - y;
    drawn[t * 4 + 1] = shrub[t] ? drawn[t * 4] : tri(x, z, 8) - y;
  }
  [16, 32].forEach((sp, q2) => {
    const q = q2 + 2, X0 = tx - sp, Z0 = tz - sp, W = Math.round(size / sp) + 3, H = latticeHeights(realm, X0, Z0, sp, W, W);
    for (let t = 0; t < nT; t++) {
      // (R6: a shrub's last number carries SHRUB_FLAG, so the near-tree shader thins shrubs with distance)
      if (shrub[t]) { drawn[t * 4 + q] = drawn[t * 4 + 1] + (q === 3 ? SHRUB_FLAG : 0); continue; }
      const x = out[t * 6], z = out[t * 6 + 2], gx = (x - X0) / sp, gz = (z - Z0) / sp;
      const i = Math.max(0, Math.min(W - 2, Math.floor(gx))), j = Math.max(0, Math.min(W - 2, Math.floor(gz))), u = gx - i, v = gz - j;
      const h00 = H[j * W + i], h10 = H[j * W + i + 1], h01 = H[(j + 1) * W + i], h11 = H[(j + 1) * W + i + 1];
      const d = u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
      drawn[t * 4 + q] = d - out[t * 6 + 1];
    }
  });
  return drawn;
}

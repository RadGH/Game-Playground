// Larkfield — helper A's baked valley (data/world/**, A3) as a renderer world source: the same shape test-area.js has
// (heightAt, surfaceAt, farm, spawn, lamps) plus what a 2.56 km valley needs — tiles fetched as the camera comes near
// (js/world/terrain.js reads them: the same ground the sim walks on, rule 22), each 64 m chunk's trees / shrubs / rocks
// from the bake's scatter and its water surfaces from the tiles' water layer, and the settlements built with the House
// Kit from data/world/town.json at their baked origins and pad heights (towns.json).
//
//   const src = await bakedWorld({ base })          base = URL of data/world/
//   await src.prepare(x, z, r)                       fetch the tiles within r metres (loading; the chunk ring does the rest)
//   await src.chunk(cx, cz, { quality, wind, water }) → THREE.Group | null   (trees, shrubs, rocks, water for that chunk)
//   await src.settlements({ quality }) → [{ id, group, houses, kit }]
import * as THREE from 'three';
import { createTerrain } from '../../world/terrain.js';
import { makeForest } from '../../../../../treekit/js/kit.js';
import { buildProps } from '../../../../../biomekit/js/kit.js';
import { houseKit } from './world-build.js';
import { treeKey } from '../../sim/forest.js';
import { createForestView } from './forest-view.js';

const SURF = { tarmac: [0, 0, 1, 0], asphalt: [0, 0, 1, 0], gravel: [0, 1, 0, 0], dirt: [1, 0, 0, 0], track: [1, 0, 0, 0], dirt_track: [1, 0, 0, 0], footpath: [0.8, 0.3, 0, 0], path: [0.8, 0.3, 0, 0], cobbles: [0, 0.9, 0, 0], flagstone: [0, 0.9, 0, 0] };
const FOREST = new Set(['temperate_mixed', 'temperate_deciduous', 'boreal_taiga']);

export async function bakedWorld({ base = new URL('../../../data/world/', import.meta.url) } = {}) {
  const get = p => fetch(new URL(p, base)).then(r => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; });
  const [map, towns, town, dressing] = await Promise.all([...['map.json', 'towns.json', 'town.json'].map(p => get(p).then(r => r.json())), get('../farm-dressing.json').then(r => r.json()).catch(() => null)]);
  const D = farmDressing(dressing, map);
  const TILE = map.baked.tile, bytes = new Map(), pending = new Map(), scatter = new Map(), tileHooks = [];
  let T = createTerrain(map, (tx, tz) => bytes.get(tx + ',' + tz) || null);
  const tileKey = (x, z) => [Math.floor(x / TILE), Math.floor(z / TILE)];
  async function loadTile(tx, tz) {
    const k = tx + ',' + tz;
    if (bytes.has(k) || tx * TILE < map.bounds.minX || tz * TILE < map.bounds.minZ || tx * TILE >= map.bounds.maxX || tz * TILE >= map.bounds.maxZ) return;
    if (!pending.has(k)) pending.set(k, Promise.all([
      get(`${map.baked.path}${tx}_${tz}${map.baked.ext}`).then(r => r.arrayBuffer()),
      get(`scatter/${tx}_${tz}.json`).then(r => r.json()).catch(() => null),
    ]).then(([b, s]) => { bytes.set(k, b); if (s) scatter.set(k, s); T = createTerrain(map, (x, z) => bytes.get(x + ',' + z) || null); for (const fn of tileHooks) fn(tx, tz, b, s || null); }));
    return pending.get(k);
  }
  async function ensure(x0, z0, x1, z1) {
    const [a, b] = tileKey(x0, z0), [c, d] = tileKey(x1, z1), jobs = [];
    for (let tx = a; tx <= c; tx++) for (let tz = b; tz <= d; tz++) jobs.push(loadTile(tx, tz));
    await Promise.all(jobs);
  }
  // the farm grid the sim uses (260 × 220 tiles centred on Lark Hollow's origin; the sim's own tiles message wins)
  const F = map.farm, farm = { x0: F.origin[0] - 130, z0: F.origin[1] - 110, w: 260, h: 220 };
  const fi = F.field[0] + 130, fj = F.field[1] + 110;          // the home field's corner, in farm tiles
  const patch = [{ i: fi + 8, j: fj + 7, n: 3, g: [1, 1, 1], w: [0, 0, 0], c: [null, null, null], s: [0, 0, 0], r: [0, 0, 0], d: [null, null, null], p: ['fair', 'fair', 'fair'] },
    { i: fi + 8, j: fj + 8, n: 3, g: [1, 1, 1], w: [0, 0, 0], c: [null, null, null], s: [0, 0, 0], r: [0, 0, 0], d: [null, null, null], p: ['fair', 'fair', 'fair'] },
    { i: fi + 8, j: fj + 9, n: 3, g: [1, 1, 1], w: [0, 0, 0], c: [null, null, null], s: [0, 0, 0], r: [0, 0, 0], d: [null, null, null], p: ['fair', 'fair', 'fair'] }];

  const src = {
    id: 'larkfield-valley', map, towns, kind: 'baked',
    /** felled trees, stumps and saplings as the sim last said (render/forest-view.js; R.forest merges each snapshot) */
    forest: createForestView(),
    bounds: [map.bounds.minX, map.bounds.minZ, map.bounds.maxX, map.bounds.maxZ],
    heightAt: (x, z) => T.heightAt(x, z),
    surfaceAt(x, z) {
      const g = D.groundAt(x, z);
      if (g) return g;
      const r = T.roadAt(x, z);
      if (r && r.d < r.width / 2 + 0.3) return SURF[r.surface] || SURF.gravel;
      const w = T.waterAt(x, z);
      if (w || (T.waterAt(x + 1.5, z) || T.waterAt(x - 1.5, z) || T.waterAt(x, z + 1.5) || T.waterAt(x, z - 1.5))) return [0, 0, 0, 0.9];
      return FOREST.has(T.biomeAt(x, z)) ? [0.35, 0, 0, 0] : null;
    },
    terrain: () => T,
    farm, patch,
    spawn: map.spawn.farm,
    /** Where a day starts on the farm (farm-dressing.json start: in front of the farmhouse porch), world [x, z]. */
    start: D.start || map.spawn.farm,
    dressing: D,
    lamps: [...map.lamps.map(l => ({ x: l.at[0], y: l.y, z: l.at[1] })), ...D.lamps.map(l => ({ x: l[0], y: T.heightAt(l[0], l[1]) + l[2], z: l[1] }))],
    water: [],
    prepare: (x, z, r = 200) => ensure(x - r, z - r, x + r, z + r),
    /** fn(tx, tz, bytes, scatter) for every ground tile loaded so far and each one that arrives (the client's walk
     *  prediction fills a js/sim/ground.js tileStore from the SAME bytes the renderer draws). */
    onTile(fn) { tileHooks.push(fn); for (const k of bytes.keys()) { const [tx, tz] = k.split(',').map(Number); fn(tx, tz, bytes.get(k), scatter.get(k) || null); } },
    /** One 64 m chunk's trees, shrubs, rocks and water. */
    async chunk(cx, cz, { quality = 'medium', wind = null, water = null, size = 64 } = {}) {
      const x0 = cx * size, z0 = cz * size, x1 = x0 + size, z1 = z0 + size;
      await ensure(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
      const g = new THREE.Group(); g.name = `chunk ${cx},${cz}`;
      const [tx, tz] = tileKey(x0 + 1, z0 + 1), S = scatter.get(tx + ',' + tz);
      const inside = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
      const trees = [], rocks = [];
      if (S) {
        // the sim's forest (felled → gone, a stump, a sapling growing back): forest-view.js remembers what it said
        for (const t of S.trees || []) if (inside(t[1], t[2])) { const r = src.forest.tree(treeKey(t[1], t[2]), { id: t[0], x: t[1], z: t[2], y: t[3], rot: t[4], state: t[5], h: t[6] }); if (r) trees.push(r); }
        for (const t of S.shrubs || []) if (inside(t[1], t[2])) trees.push({ id: t[0], x: t[1], z: t[2], y: t[3], rot: t[4], state: t[5], h: t[6] });
        for (const r of S.rocks || []) if (inside(r[1], r[2])) rocks.push({ kind: r[0], x: r[1], z: r[2], y: r[3], rot: r[4], scale: r[5], look: r[6], tone: r[7] });
      }
      // the farmstead's own trees and plants (farm-dressing.json)
      for (const t of D.trees) if (inside(t.x, t.z)) { const r = src.forest.tree(treeKey(t.x, t.z), { ...t, y: T.heightAt(t.x, t.z) }); if (r) trees.push(r); }
      for (const p of D.plants) if (inside(p.x, p.z)) rocks.push({ ...p, y: T.heightAt(p.x, p.z) });
      if (trees.length) {
        try { const f = await makeForest(trees, { quality: quality === 'high' ? 'medium' : 'low', wind, shadows: quality !== 'low', cell: 0 }); g.add(f.group); g.userData.trees = f; }
        catch (e) { console.warn('[larkfield] trees', cx, cz, e?.message); }
      }
      if (rocks.length) { try { const p = buildProps(rocks, { quality, wind }); g.add(p.group || p); } catch (e) { console.warn('[larkfield] rocks', e?.message); } }
      if (water) { const m = waterChunk(x0, z0, size, T, water); if (m) g.add(m); }
      return g.children.length ? g : null;
    },
    /** The furnished interiors (data/interiors via places.json): [{ place, interior, house: towns.json house + y }]. A
     *  building that borrows a plan of another size stays empty (the sim keeps it solid the same way). */
    async furnishings() {
      const places = await get('places.json').then(r => r.json()).catch(() => ({})), out = [], seen = new Set();
      for (const [pid, p] of Object.entries(places)) {
        if (pid.startsWith('_') || !p?.interior || seen.has(p.settlement + ':' + p.lot)) continue;
        const I = await get(`../interiors/${p.interior}.json`).then(r => r.json()).catch(() => null);
        const t = towns[p.settlement], h = t?.houses?.find(q => q.id === p.lot);
        if (!I || !h || Math.abs(I.size[0] - h.w) > 0.01 || Math.abs(I.size[1] - h.d) > 0.01) continue;
        seen.add(p.settlement + ':' + p.lot);
        out.push({ place: pid, interior: I, house: { ...h, y: t.y } });
      }
      return out;
    },
    /** Every settlement, built by the House Kit at its baked origin and pad height (town.json presets). */
    async settlements({ quality = 'medium' } = {}) {
      const hk = await houseKit(quality), out = [];
      let tagBase = 0;
      for (const [id, s] of Object.entries(town.settlements)) {
        const at = towns[id] || { origin: s.origin, y: 0 };
        try {
          // the farm: its dressing's fences and props join the preset; its pads are painted into the ground instead
          const pre = id === D.farm ? { ...s.preset, pads: [], ...(D.houseKitRoads ? {} : { roads: [] }), fences: [...(s.preset.fences || []), ...D.fences], props: [...(s.preset.props || []), ...D.props] } : s.preset;
          const res = await hk.settlement({ ...pre, tagBase }, { seed: map.seed ?? 1, chunk: 64 });
          res.group.position.set(at.origin[0], at.y ?? 0, at.origin[1]);
          res.group.name = 'settlement ' + id;
          tagBase += res.houses.length;
          out.push({ id, group: res.group, houses: res.houses.map(h => ({ ...h, at: [h.at[0] + at.origin[0], h.at[1] + at.origin[1]], ...(h.floorY != null ? { floorY: h.floorY + (at.y ?? 0) } : {}) })), kit: hk });   // houses in world metres (floorY too)
        } catch (e) { console.warn('[larkfield] settlement', id, e?.message); }
      }
      return out;
    },
  };
  return src;
}

/** A 64 m chunk's water as one mesh: 2 m cells where the tiles mark water, at the water's own surface. */
function waterChunk(x0, z0, size, T, water) {
  const step = 2, n = size / step, pos = [], depth = [], idx = [];
  const vid = new Map();
  const v = (i, k) => {
    const key = i + ',' + k; if (vid.has(key)) return vid.get(key);
    const x = x0 + i * step, z = z0 + k * step, w = T.waterAt(x, z) || T.waterAt(x + 0.9, z + 0.9) || T.waterAt(x - 0.9, z - 0.9);
    const s = w ? w.surface : null;
    pos.push(x, s ?? T.heightAt(x, z) - 0.05, z); depth.push(w ? Math.max(0, w.depth) : 0);
    vid.set(key, pos.length / 3 - 1); return vid.get(key);
  };
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const cxm = x0 + (i + 0.5) * step, czm = z0 + (k + 0.5) * step;
    if (!T.waterAt(cxm, czm)) continue;
    const a = v(i, k), b = v(i + 1, k), c = v(i, k + 1), d = v(i + 1, k + 1);
    idx.push(a, c, b, b, c, d);
  }
  if (!idx.length) return null;
  // a cell's corners at the shore have no water: lift them to the neighbour's surface so the sheet stays flat
  const P = new Float32Array(pos);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(depth), 1));
  g.setIndex(idx);
  // flatten: each triangle's dry corners take the highest wet surface among its corners
  for (let t = 0; t < idx.length; t += 3) {
    let s = -Infinity; for (let q = 0; q < 3; q++) { const j = idx[t + q]; if (depth[j] > 0) s = Math.max(s, P[j * 3 + 1]); }
    if (s > -Infinity) for (let q = 0; q < 3; q++) { const j = idx[t + q]; if (depth[j] <= 0) P[j * 3 + 1] = s; }
  }
  g.computeBoundingSphere();
  return water.mesh(g);
}

/**
 * The farm's dressing (data/farm-dressing.json, R2) in world metres: trees (Tree Kit list rows), plants (Biome Kit prop
 * rows, clumps spread round each spot), fences and props (farm-local, for the House Kit preset), lamps, the start spot,
 * and groundAt(x, z) → the ground surface weights for its yard and worn paths (null elsewhere).
 */
export function farmDressing(d, map) {
  const none = { farm: null, trees: [], plants: [], fences: [], props: [], lamps: [], start: null, groundAt: () => null };
  if (!d) return none;
  const o = map.farm?.id === d.farm ? map.farm.origin : null;
  if (!o) return none;
  const W = p => [o[0] + p[0], o[1] + p[1]];
  const rnd = k => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const trees = d.trees.map((t, i) => { const [x, z] = W(t.at); return { id: t.id, x, z, rot: rnd(i) * 6.283, ...(t.h ? { h: t.h } : {}) }; });
  const plants = [];
  d.plants.forEach((p, i) => { for (let k = 0; k < (p.n || 1); k++) { const a = rnd(i * 31 + k) * 6.283, r = (p.r || 0) * Math.sqrt(rnd(i * 17 + k * 3)); const [x, z] = W([p.at[0] + Math.cos(a) * r, p.at[1] + Math.sin(a) * r]); plants.push({ kind: p.kind, x, z, rot: rnd(k + i) * 6.283, scale: (p.scale || 1) * (0.8 + 0.4 * rnd(i + k * 7)), look: (i + k) % 3 }); } });
  // ground: [dirt, gravel, tarmac, sand] weights; edges fade over ~1.2 m (the ground shader roughens them with noise)
  const SURF = { dirt: [1, 0, 0, 0], yard: [0.85, 0.42, 0, 0], gravel: [0.2, 1, 0, 0], track: [1, 0.2, 0, 0], fallow: [0.46, 0, 0, 0] };
  const shapes = (d.ground || []).map(g => ({ ...g, w: SURF[g.surface] || SURF.dirt, pad: g.pad && [o[0] + g.pad[0], o[1] + g.pad[1], o[0] + g.pad[2], o[1] + g.pad[3]], disc: g.disc && [o[0] + g.disc[0], o[1] + g.disc[1], g.disc[2]], pts: g.pts?.map(W) }));
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  function groundAt(x, z) {
    let best = null, bw = 0;
    for (const s of shapes) {
      let dist;
      if (s.pad) dist = Math.hypot(Math.max(s.pad[0] - x, 0, x - s.pad[2]), Math.max(s.pad[1] - z, 0, z - s.pad[3]));
      else if (s.disc) dist = Math.max(0, Math.hypot(x - s.disc[0], z - s.disc[1]) - s.disc[2]);
      else { dist = Infinity; for (let k = 0; k < s.pts.length - 1; k++) dist = Math.min(dist, segD(x, z, s.pts[k], s.pts[k + 1])); dist -= (s.width || 1.5) / 2; dist = Math.max(0, dist); }
      const w = Math.max(0, 1 - dist / 1.2);
      if (w > bw) { bw = w; best = s.w; }
    }
    return best ? best.map(v => v * bw) : null;
  }
  return { farm: d.farm, houseKitRoads: d.houseKitRoads !== false, trees, plants, fences: d.fences || [], props: d.props || [], lamps: (d.lamps || []).map(l => [o[0] + l[0], o[1] + l[1], l[2] ?? 1.4]), start: d.start ? W(d.start.at) : null, groundAt };
}

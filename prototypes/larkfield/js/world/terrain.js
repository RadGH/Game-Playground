// Larkfield — the valley's ground, read from the baked tiles (PLAN §5.2 step 6: the World Build report's missing
// `worldFromTiles`). PURE: no DOM, no three, no fs — the caller hands in the tile bytes (the Worker / server read the
// files; tests read them with fs). Same answers the bake wrote, so the sim, the client's prediction and the renderer
// stand on one ground (lessons rule 22).
//
//   const T = createTerrain(map, tileBytes)       map = data/world/map.json; tileBytes(tx, tz) → ArrayBuffer | null
//   T.heightAt(x, z)      ground (2 m grid, bilinear: the triangles the renderer draws)
//   T.waterAt(x, z)       { surface, depth, kind: 'river'|'lake'|'pond' } | null
//   T.biomeAt(x, z)       Biome Kit id ('none' in settlements and water)
//   T.regionAt(x, z)      'lark_hollow' | 'larkfield' | 'haskett_wood' | … (map.baked.regions)
//   T.roadAt(x, z)        { id, tier, surface, width, y, d } for the road under the point (d = metres off its centre) | null
//   T.walkable(x, z)      dry or wadeable (< 0.5 m) ground; walls, colliders and locked areas are js/world/walk.js
//   T.tileOf(x, z) / T.tile(tx, tz)   the parsed tile (cached)
// World metres: x east, z SOUTH, y up.

/** Parse one WBT1 tile (worldbuild/js/export.js writeTile) → { tx, tz, x0, z0, n, height, water|null, kind, biome, region, level, forest }. */
export function readTile(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 87 || u8[1] !== 66 || u8[2] !== 84 || u8[3] !== 49) throw new Error('larkfield: not a WBT1 tile');
  const hlen = new DataView(buf).getUint32(4, true);
  let s = ''; for (let i = 8; i < 8 + hlen; i++) if (u8[i]) s += String.fromCharCode(u8[i]);
  const head = JSON.parse(s.trim()), out = { ...head, water: null }, T = { Float32Array, Uint8Array };
  for (const m of head.layers) out[m.name] = new T[m.type](buf.slice(8 + hlen + m.offset, 8 + hlen + m.offset + m.bytes));
  delete out.layers;
  return out;
}

export const WATER_KINDS = ['dry', 'river', 'lake', 'pond'];
export const WADE_DEPTH = 0.5;                       // shallower water is waded at half speed; deeper is a wall (no swimming)

export function createTerrain(map, tileBytes) {
  const B = map.bounds, TILE = map.baked.tile, CELL = map.baked.cell, NV = map.baked.verts, cache = new Map();
  const tile = (tx, tz) => {
    const k = tx + ',' + tz;
    if (!cache.has(k)) { const b = tileBytes(tx, tz); cache.set(k, b ? readTile(b) : null); }
    return cache.get(k);
  };
  const clampX = x => Math.min(B.maxX - 1e-3, Math.max(B.minX, x)), clampZ = z => Math.min(B.maxZ - 1e-3, Math.max(B.minZ, z));
  const tileOf = (x, z) => tile(Math.floor(clampX(x) / TILE), Math.floor(clampZ(z) / TILE));
  /** the 2 m vertex grid of a tile at (x, z): t, local cell i / k and fractions */
  function cellAt(x, z) {
    x = clampX(x); z = clampZ(z);
    const t = tileOf(x, z); if (!t) return null;
    const fx = (x - t.x0) / CELL, fz = (z - t.z0) / CELL, i = Math.min(NV - 2, Math.floor(fx)), k = Math.min(NV - 2, Math.floor(fz));
    return { t, i, k, u: fx - i, v: fz - k };
  }
  function heightAt(x, z) {
    const c = cellAt(x, z); if (!c) return 0;
    const H = c.t.height, j = c.k * NV + c.i;
    return (H[j] * (1 - c.u) + H[j + 1] * c.u) * (1 - c.v) + (H[j + NV] * (1 - c.u) + H[j + NV + 1] * c.u) * c.v;
  }
  /** water at the nearest vertex (the bake marks water per vertex; the shore is the bilinear ground meeting the surface) */
  function waterAt(x, z) {
    const c = cellAt(x, z); if (!c || !c.t.water) return null;
    const j = (c.k + (c.v > 0.5 ? 1 : 0)) * NV + c.i + (c.u > 0.5 ? 1 : 0), s = c.t.water[j];
    if (Number.isNaN(s)) return null;
    const depth = s - heightAt(x, z);
    return depth > 0 ? { surface: s, depth, kind: WATER_KINDS[c.t.kind[j]] || 'lake' } : null;
  }
  const layer = (name, cellM, list) => (x, z) => {
    x = clampX(x); z = clampZ(z);
    const t = tileOf(x, z); if (!t) return list ? list[0] : 0;
    const n = TILE / cellM, i = Math.min(n - 1, Math.floor((x - t.x0) / cellM)), k = Math.min(n - 1, Math.floor((z - t.z0) / cellM)), v = t[name][k * n + i];
    return list ? list[v] ?? list[0] : v;
  };
  const biomeAt = layer('biome', 4, map.baked.biomes);
  const regionAt = (x, z) => { x = clampX(x); z = clampZ(z); const t = tileOf(x, z); if (!t) return map.baked.regions[0]; const n = TILE / 8, i = Math.min(n - 1, Math.round((x - t.x0) / 8)), k = Math.min(n - 1, Math.round((z - t.z0) / 8)); return map.baked.regions[t.region[k * n + i]] ?? map.baked.regions[0]; };
  // roads: a 32 m spatial hash of their segments
  const RH = 32, roadHash = new Map();
  for (const r of map.roads) for (let s = 0; s < r.pts.length - 1; s++) {
    const a = r.pts[s], b = r.pts[s + 1], pad = r.width / 2 + 1;
    for (let gx = Math.floor((Math.min(a[0], b[0]) - pad) / RH); gx <= Math.floor((Math.max(a[0], b[0]) + pad) / RH); gx++)
      for (let gz = Math.floor((Math.min(a[1], b[1]) - pad) / RH); gz <= Math.floor((Math.max(a[1], b[1]) + pad) / RH); gz++) {
        const k = gx + ',' + gz; if (!roadHash.has(k)) roadHash.set(k, []); roadHash.get(k).push([r, s]);
      }
  }
  function roadAt(x, z) {
    let best = null;
    for (const [r, s] of roadHash.get(Math.floor(x / RH) + ',' + Math.floor(z / RH)) || []) {
      const a = r.pts[s], b = r.pts[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d <= r.width / 2 && (!best || d < best.d)) best = { id: r.id, tier: r.tier, surface: r.surface, width: r.width, y: r.y[s] + (r.y[s + 1] - r.y[s]) * t, d };
    }
    return best;
  }
  const walkable = (x, z) => { const w = waterAt(x, z); return !w || w.depth < WADE_DEPTH; };
  return { map, bounds: B, heightAt, waterAt, biomeAt, regionAt, roadAt, walkable, tile, tileOf, tileSize: TILE, cell: CELL };
}

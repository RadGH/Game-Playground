// Larkfield — the farm's tiles as a picture the ground reads (PLAN §5.3, Lead L2). One texel per 1 m farm tile
// (RGBA8, nearest): R = ground code (0 grass, 1 tilled, 2 path, 3 building, 4 water, 5 debris), G = watered (255 / 0),
// B = soil health 0..255, A = ripe (255) — so till / water / harvest change ONE texel, never a mesh. The ground shader
// (ground.js) turns it into furrowed soil, dark watered soil (the same dark as rain-soaked ground, so rain visibly waters
// the field), a faint tile grid near you, and paths. Crops are drawn by crops.js from the same patch.
//
//   const ft = createFarmTiles({ x0, z0, w, h })     tiles.farm from the protocol
//   ft.apply(patch)                                  tiles.patch runs (js/net/protocol.js) → texels + the crop list
//   ft.texture · ft.uniforms (uLfFarm: [x0, z0, w, h], tLfFarm) · ft.at(x, z) → { g, w, c, s, r, d } | null
//   ft.crops → Map("i,j" → { crop, stage, ripe }) · ft.version (bumps on every change)
import * as THREE from 'three';

export function createFarmTiles({ x0 = 0, z0 = 0, w = 1, h = 1 } = {}) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data[i * 4 + 2] = 160;
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false; texture.needsUpdate = true;
  const uniforms = { tLfFarm: { value: texture }, uLfFarm: { value: new THREE.Vector4(x0, z0, w, h) } };
  const tiles = new Map(), crops = new Map();
  let version = 0;
  const SOIL = { poor: 70, fair: 130, good: 180, rich: 230 };
  return {
    texture, uniforms, crops, farm: { x0, z0, w, h },
    get version() { return version; },
    apply(patch = []) {
      for (const run of patch) {
        for (let k = 0; k < run.n; k++) {
          const i = run.i + k, j = run.j;
          if (i < 0 || j < 0 || i >= w || j >= h) continue;
          const o = (j * w + i) * 4, t = { g: run.g?.[k] ?? 0, w: run.w?.[k] ?? 0, c: run.c?.[k] ?? null, s: run.s?.[k] ?? 0, r: run.r?.[k] ?? 0, d: run.d?.[k] ?? null, p: run.p?.[k] ?? null };
          data[o] = t.g; data[o + 1] = t.w ? 255 : 0; data[o + 2] = SOIL[t.p] ?? data[o + 2]; data[o + 3] = t.r ? 255 : 0;
          tiles.set(i + ',' + j, t);
          if (t.c) crops.set(i + ',' + j, { i, j, crop: t.c, stage: t.s, ripe: !!t.r }); else crops.delete(i + ',' + j);
        }
      }
      texture.needsUpdate = true; version++;
    },
    /** The tile under a world point (or null off the farm). */
    at(x, z) {
      const i = Math.floor(x - x0), j = Math.floor(z - z0);
      if (i < 0 || j < 0 || i >= w || j >= h) return null;
      return { i, j, ...(tiles.get(i + ',' + j) || { g: data[(j * w + i) * 4], w: 0, c: null, s: 0, r: 0, d: null }) };
    },
    /** The centre of tile (i, j) in the world. */
    centre(i, j) { return [x0 + i + 0.5, z0 + j + 0.5]; },
  };
}

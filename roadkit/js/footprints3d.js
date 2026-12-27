// Road Kit — the three.js side of footprint buildings (footprints.js): one shared material that repeats one bay × one
// storey of the facade atlas across each wall (paint.js paintFacadeAtlas), and the mesh from the plain parts.
// Night: windows light from the atlas's lit twin, some bays dark (a hash of the bay and storey), warmer low down.
//
//   const mat = footprintMaterial(THREE, { size: 2048 })      shared (one program for every building)
//   const mesh = footprintMesh(THREE, parts)                   parts from buildFootprints (plain arrays)
//   setFootprintNight(THREE, f)                                0 day … 1 night (the lit windows)
import { makeCanvas, paintFacadeAtlas } from './paint.js';
import { CELLS } from './footprints.js';

const cache = new WeakMap();
function store(THREE) { if (!cache.has(THREE)) cache.set(THREE, {}); return cache.get(THREE); }

export function footprintMaterial(THREE, { size = 2048 } = {}) {
  const S = store(THREE);
  if (S.mat) return S.mat;
  const tex = night => {
    const cv = makeCanvas(size, size), ctx = cv.getContext('2d');
    paintFacadeAtlas(ctx, size, size, { night });
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  const map = tex(false), lit = tex(true);
  const U = { uNight: { value: 0 }, uLit: { value: lit }, uCell: { value: 1 / CELLS } };
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82, metalness: 0.02 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cellA;\nvarying vec2 vCellA;\nvarying vec2 vTile;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCellA = cellA;\nvTile = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight, uCell;\nuniform sampler2D uLit;\nvarying vec2 vCellA;\nvarying vec2 vTile;\nfloat fpHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace('#include <map_fragment>', `
        // one bay × one storey, repeated: the cell's own picture, a small inset so the mip levels never borrow the neighbour
        vec2 fpF = fract(vTile);
        vec2 fpUV = vCellA + (vec2(0.012) + fpF * 0.976) * uCell;
        fpUV.y = 1.0 - (vCellA.y + (1.0 - (0.012 + fpF.y * 0.976)) * uCell);
        vec2 fpDx = dFdx(vTile) * uCell, fpDy = dFdy(vTile) * uCell;
        vec4 sampledDiffuseColor = textureGrad(map, fpUV, fpDx, fpDy);
        diffuseColor *= sampledDiffuseColor;
        vec3 fpLit = textureGrad(uLit, fpUV, fpDx, fpDy).rgb;
        // which bays are lit: a hash of the bay, the storey and the cell, all whole numbers (a varying that is constant still
        // wobbles in its last bits between pixels; through sin() that became a pixel-by-pixel noise)
        vec2 fpBay = floor(vTile + 0.0001) + floor(vCellA * 4.0 + 0.5) * vec2(7.0, 13.0) + floor(vColor.rg * 31.0 + 0.5) * vec2(3.0, 5.0);
        float fpOn = step(0.42, fract(sin(mod(fpBay.x * 12.9898 + fpBay.y * 78.233, 6.2831853)) * 43758.5453));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fpLit * fpOn * uNight * 1.6;');
  };
  m.customProgramCacheKey = () => 'roadkit-footprints-1';
  m.userData.uniforms = U;
  S.mat = m;
  return m;
}
export function setFootprintNight(THREE, f) { const m = store(THREE).mat; if (m) m.userData.uniforms.uNight.value = f; }

export function footprintMesh(THREE, parts, { material = null } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(parts.p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(parts.n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(parts.u, 2));
  g.setAttribute('cellA', new THREE.BufferAttribute(parts.a, 2));
  g.setAttribute('color', new THREE.BufferAttribute(parts.c, 3));
  g.setIndex(new THREE.BufferAttribute(parts.i, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material || footprintMaterial(THREE));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'buildings';
  return mesh;
}

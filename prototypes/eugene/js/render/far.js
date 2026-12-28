// Eugene Drive — the far view: the whole map's ground at 64 m coloured by what covers it (the land raster), the big
// roads and the rail lines as flat ribbons, out to the horizon. Where a square near the player is built, the far
// ground and ribbons step aside (a mask over the square grid: the shader discards there), so they never fight.
//
//   const far = createFar({ THREE, scene, world, heights, land })
//   far.setLoaded(keys)        squares drawn up close (cI_J keys) — hidden from the far view
import { CHUNK, LAND, decodeLine, chunkOf, sqX0 } from '../world/format.js';

const WIDTH = { motorway1: 13, freeway: 30, ramp: 8, carriage: 12, avenue: 22, highway4: 20, rural: 12, collector: 15, oneway: 14, expressway: 30 };

export function createFar({ THREE, scene, world, heights, land }) {
  const H = world.height, L = world.land;
  // ---------------------------------------------------------------- the mask: one texel per square
  const [ci0, cj0] = chunkOf(world.bounds.x0 - CHUNK, world.bounds.z0 - CHUNK);
  const mw = Math.ceil((world.bounds.x1 - world.bounds.x0) / CHUNK) + 3, mh = Math.ceil((world.bounds.z1 - world.bounds.z0) / CHUNK) + 3;
  const maskData = new Uint8Array(mw * mh);
  const mask = new THREE.DataTexture(maskData, mw, mh, THREE.RedFormat, THREE.UnsignedByteType);
  mask.magFilter = mask.minFilter = THREE.NearestFilter; mask.needsUpdate = true;
  const U = { uMask: { value: mask }, uMaskO: { value: new THREE.Vector4(sqX0(ci0), sqX0(cj0), mw * CHUNK, mh * CHUNK) } };
  const masked = (m, key) => {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFarW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarW;\nuniform sampler2D uMask;\nuniform vec4 uMaskO;')
        .replace('void main() {', 'void main() {\n  vec2 mUV = (vFarW.xz - uMaskO.xy) / uMaskO.zw;\n  if (texture2D(uMask, mUV).r > 0.5) discard;');
    };
    m.customProgramCacheKey = () => 'eugene-far-' + key;
    return m;
  };
  // ---------------------------------------------------------------- the ground at 64 m
  const S = 4, nx = Math.floor((H.w - 1) / S) + 1, nz = Math.floor((H.h - 1) / S) + 1;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, gi = i * S, gj = j * S;
    const x = H.x0 + gi * H.step, z = H.z0 + gj * H.step;
    pos[k * 3] = x; pos[k * 3 + 1] = heights[gj * H.w + gi] / 10 - 0.6; pos[k * 3 + 2] = z;
    uv[k * 2] = (x - L.x0) / (L.w * L.step); uv[k * 2 + 1] = 1 - (z - L.z0) / (L.h * L.step);
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let q = 0;
  for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  // the land picture: one pixel per 16 m cell, with a little speckle so fields and woods read from afar
  const cv = document.createElement('canvas'); cv.width = L.w; cv.height = L.h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(L.w, L.h);
  const rgb = LAND.map(l => { const n = parseInt(l.color.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
    const c = rgb[land[j * L.w + i]] || rgb[0], k = (j * L.w + i) * 4, v = 0.92 + ((i * 7919 + j * 104729) % 97) / 97 * 0.16;
    img.data[k] = Math.min(255, c[0] * v); img.data[k + 1] = Math.min(255, c[1] * v); img.data[k + 2] = Math.min(255, c[2] * v); img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const ground = new THREE.Mesh(geo, masked(new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }), 'ground'));
  ground.name = 'far ground'; ground.receiveShadow = false; ground.renderOrder = -2;
  scene.add(ground);
  // ---------------------------------------------------------------- ribbons: the big roads and the rail lines
  const rp = [], rc = [], ri = [];
  const ribbon = (P, w, col, lift) => {
    if (P.length < 2) return;
    const base = rp.length / 3;
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx2 = -dz / l * w / 2, nz2 = dx / l * w / 2;
      rp.push(P[k][0] + nx2, P[k][2] + lift, P[k][1] + nz2, P[k][0] - nx2, P[k][2] + lift, P[k][1] - nz2);
      rc.push(...col, ...col);
      if (k) { const o = base + (k - 1) * 2; ri.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
  };
  for (const [ki, , bridge, p] of world.overview) {
    const kind = world.kinds[ki], P = decodeLine(p, 3);
    ribbon(P, WIDTH[kind] || 10, bridge ? [0.42, 0.42, 0.4] : kind === 'motorway1' || kind === 'freeway' ? [0.36, 0.36, 0.35] : [0.3, 0.3, 0.31], 0.35);
  }
  for (const [, p] of world.rail) ribbon(decodeLine(p, 3), 4, [0.33, 0.29, 0.25], 0.25);
  const rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rgeo.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rgeo.setIndex(ri);
  rgeo.computeVertexNormals(); rgeo.computeBoundingSphere();
  const roads = new THREE.Mesh(rgeo, masked(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'roads'));
  roads.name = 'far roads'; roads.renderOrder = -1;
  scene.add(roads);

  let sig = '';
  function setLoaded(keys) {
    const s = keys.join('|'); if (s === sig) return; sig = s;
    maskData.fill(0);
    for (const k of keys) { const [i, j] = k.split('_').map(Number), a = i - ci0, b = j - cj0; if (a >= 0 && b >= 0 && a < mw && b < mh) maskData[b * mw + a] = 255; }
    mask.needsUpdate = true;
  }
  return { ground, roads, setLoaded, landTexture: tex };
}

// Splat Town — the same town as ordinary 3D models, for the "Draw with" switch (owner 2026-11-30: "Can we have a
// toggle that switches to real 3d models instead of splats, to swap between splat mode and regular?").
//
// Built the first time it is asked for, from exactly what the splats were sampled from:
//   houses  → the House Kit's own meshes (same description + seed: the same town, its one painted atlas, Lambert)
//   trees   → treekit makeTree() with the same species, seed, height, place and turn as the splat trees (leaf tufts,
//             bark pictures and the kit's ONE wind included — the full Tree Kit look)
//   people  → the Tabard groups themselves (they are animated meshes underneath; the splats only follow them)
//   ground  → a painted picture of the same grass, dry patches and square cobbles the splat ground shader draws
// Light: a sun with a shadow map, a sky/ground fill and the hero's light, matched to the splat lighting (three.js
// Lambert divides by π, so the intensities are × π). Drawn in linear light; the screen pass applies the same filmic
// curve + gamma the splats use, so both modes come out alike.
import * as THREE from 'three';
import { createHouseKit } from '../../housekit/js/housekit.js';
import { makeTree, createWind } from '../../treekit/js/kit.js';
import { TOWN, BOUNDS, SQUARE } from './world.js';

export async function buildModels({ trees, quality = 'medium', onProgress = () => {} }) {
  const group = new THREE.Group(); group.name = 'models';
  onProgress(0.1, 'Building the houses');
  const hk = await createHouseKit({ quality });
  const town = hk.build(TOWN, { chunk: 20, shadows: true });
  group.add(town.group);

  const wind = createWind({ strength: 0.3, gust: 0.45 });
  for (let i = 0; i < trees.length; i++) {
    const T = trees[i];
    const t = await makeTree(T.id, { seed: T.seed, height: T.h, quality, wind, shadows: true });
    t.position.set(T.x, 0, T.z); t.rotation.y = T.seed * 1.7;            // the splat trees' turn (world.js treeSplats)
    group.add(t);
    if (i % 6 === 5) { onProgress(0.2 + 0.7 * i / trees.length, 'Growing the trees'); await new Promise(r => setTimeout(r, 0)); }
  }

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0 + 80, BOUNDS.z1 - BOUNDS.z0 + 80).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: groundPicture() }));
  ground.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  // light
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 160 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, Math.PI * 0.55);
  const torch = new THREE.PointLight(0xffffff, 0, 10, 1.2);
  group.add(sun, sun.target, hemi, torch);
  onProgress(1, 'Ready');

  const lights = {
    /** copy the splat lighting (shade.js uniforms) and follow the hero */
    sync(u, focus, shadows = true) {
      sun.color.copy(u.uSunCol.value); sun.intensity = Math.PI; sun.castShadow = shadows;
      sun.position.copy(focus).addScaledVector(u.uSunDir.value, 80); sun.target.position.copy(focus); sun.target.updateMatrixWorld();
      hemi.color.copy(u.uSky.value); hemi.groundColor.copy(u.uGround.value);
      const t = u.uTorch.value; torch.position.set(t.x, t.y, t.z); torch.distance = t.w;
      torch.color.copy(u.uTorchCol.value); torch.intensity = Math.PI * 1.6;
    },
  };
  return { group, wind, lights, stats: town.stats };
}

/** The ground as a picture, 10 cm a pixel: the same grass, dry patches and cobbled square as the splat ground shader. */
function groundPicture() {
  const PX = 0.1, x0 = BOUNDS.x0 - 40, z0 = BOUNDS.z0 - 40, W = Math.round((BOUNDS.x1 - BOUNDS.x0 + 80) / PX), H = Math.round((BOUNDS.z1 - BOUNDS.z0 + 80) / PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), cc = hash(ix, iy + 1), dd = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + dd) * fx * fy;
  };
  const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * PX, z = z0 + (j + 0.5) * PX;
    const big = noise(x * 0.07, z * 0.07) * 0.6 + noise(x * 0.21, z * 0.21) * 0.4, fine = hash(i, j);
    let r = 0.20 + 0.14 * big, gg = 0.30 + 0.12 * big, b = 0.10 + 0.05 * big;
    const dry = sm(0.62, 0.8, noise(x * 0.045 + 7, z * 0.045 + 7)) * 0.7;
    r += (0.38 - r) * dry; gg += (0.33 - gg) * dry; b += (0.18 - b) * dry;
    const k = 0.86 + fine * 0.22; r *= k; gg *= k; b *= k;
    if (x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1) {
      const sx = x / 0.55, sz = z / 0.55, fz = sz - Math.floor(sz), fx = (sx + 0.5 * (Math.floor(sz) % 2 ? 1 : 0)) % 1;
      const edge = fx > 0.12 && fz > 0.12, v = 0.82 + hash(Math.floor(sx), Math.floor(sz)) * 0.3;
      [r, gg, b] = edge ? [0.55 * v, 0.51 * v, 0.45 * v] : [0.30, 0.27, 0.23];
    }
    const out = Math.max(BOUNDS.x0 - x, x - BOUNDS.x1, BOUNDS.z0 - z, z - BOUNDS.z1), dim = 1 - sm(-6, 10, out) * 0.75;
    const o = (j * W + i) * 4;
    d[o] = Math.min(255, r * dim * 255); d[o + 1] = Math.min(255, gg * dim * 255); d[o + 2] = Math.min(255, b * dim * 255); d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // after the plane's turn, v = 1 is its far (−z) edge; with the default flipY that is the picture's top row (z0)
  return tex;
}

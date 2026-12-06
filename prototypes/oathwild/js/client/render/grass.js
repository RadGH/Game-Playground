// Ground cover round the camera (K11, 2026-12-05 — owner: "in our games it's much too short; it looks like you are
// running in a circle of grass only"). The Biome Kit's ground cover (biomekit/js/groundcover.js): hand-painted plant
// cards — short, tall, wispy and seed-head grass, white / yellow / purple / red wildflowers, clover, broad leaves, ferns
// in the woods, reeds and sedge in the marsh — in three layers round the camera (Low 18 / 46 / 85 m, Medium 22 / 58 /
// 115 m, High 26 / 75 / 150 m): dense near, then fewer but bigger tall clumps far out; each layer shrinks its plants
// into the ground at its edge, and the ground under them is painted in the same plants' colours and clumps, so there
// is no edge to see. Colour changes in broad world-space patches (straw-yellow, fresh green, deep green) on the plants
// and the ground alike. Plants lean in the ONE wind (./wind.js), snow buries them and drought yellows them (the wind's
// uTreeSnow, which the weather writes).
//
// Where plants grow and which mix: this game's splat maps (ground-plan.js) — grass → the meadow mix, wild grass → the
// tall wild-grass mix, forest floor → ferns and woodland plants (thinner), marsh → reeds and sedge; none on roads,
// cobbles, yards, soil or sand. They stand on the terrain's own height grid (texelFetch on the GRID SPLIT triangles,
// so a plant stands on the drawn ground). data/ground.json `grass.cover` names the four mixes.
//
//   const grass = createGrass(view, ground, cfg.grass[quality] (× the Foliage setting), { quality })
//   grass.update(camera position)        every frame (the view's camera skips wedges out of sight)
//   grass.mesh                           the group (8 wedges, ~3-4 drawn); grass.stats = { slots, draws, triangles, layers }
//   ?oldgrass=1                          the old tuft circle (before / after pictures and frame-time checks)
import * as THREE from 'three';
import { sheafGeometry } from '../../../../../proctown/js/propkit-three.js';
import { createGroundCover, coverRows, GC_GROUND_GLSL, coverTiers, coverColor, GC } from '../../../../../biomekit/js/kit.js';
import { wind, WIND_GLSL } from './wind.js';
import { GROUND_CFG } from './ground.js';

const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search || '').get('oldgrass') === '1';

export function createGrass(view, ground, G, { quality = 'medium' } = {}) {
  if (OLD) return createOldGrass(view, ground, G, { quality });
  // the Foliage setting reaches here as a closer spacing (render/world.js): Sparse 0.5 … Lush 1.6
  const G0 = GROUND_CFG.grass[quality] || GROUND_CFG.grass.medium;
  const foliage = Math.max(0.3, Math.min(2, (G0.spacing / G.spacing) ** 2));
  const C = GROUND_CFG.grass.cover;
  const rows = coverRows(C.mixes.map((m, i) => ({ mix: GC.mixes[m], tone: C.tone?.[i] || [1, 1, 1], dens: C.dens?.[i] ?? 1 })));
  const U = ground.U;
  const site = {
    key: 'oathwild',
    uniforms: { tOwA: U.tOwA, tOwB: U.tOwB, uOwSplat: U.uOwSplat, tOwHeight: U.tOwHeight, uOwGrid: U.uOwGrid },
    glsl: /* glsl */`
      uniform sampler2D tOwA, tOwB, tOwHeight; uniform vec4 uOwSplat, uOwGrid;
      float gcHeight(vec2 xz) {
        vec2 g = (xz - uOwGrid.xy) / uOwGrid.z; ivec2 c = ivec2(floor(g)); vec2 f = g - vec2(c);
        float h00 = texelFetch(tOwHeight, c, 0).r, h10 = texelFetch(tOwHeight, c + ivec2(1, 0), 0).r;
        float h01 = texelFetch(tOwHeight, c + ivec2(0, 1), 0).r, h11 = texelFetch(tOwHeight, c + ivec2(1, 1), 0).r;
        if (f.x + f.y <= 1.0) return h00 + (h10 - h00) * f.x + (h01 - h00) * f.y;
        return h11 + (h01 - h11) * (1.0 - f.x) + (h10 - h11) * (1.0 - f.y);
      }
      float gcSite(vec2 xz, float rnd, out float dens, out float dry) {
        vec2 suv = (xz - uOwSplat.xy) * uOwSplat.zw;
        float inside = step(0.0, suv.x) * step(0.0, suv.y) * step(suv.x, 1.0) * step(suv.y, 1.0);
        vec4 sa = textureLod(tOwA, suv, 0.0), sb = textureLod(tOwB, suv, 0.0);
        float a = sa.r, b = sa.g, c = sa.b, d = sb.a;
        dens = clamp(a + b + c + d, 0.0, 1.0) * inside; dry = 0.0;
        float r = rnd * max(1e-4, a + b + c + d);
        if (r < a) return 0.0; r -= a;
        if (r < b) return 1.0; r -= b;
        if (r < c) return 2.0;
        return 3.0;
      }`,
  };
  // plants a little shorter than the kit's (× C.scale, 0.8): loot bags, chests and small foes stay visible in the meadow
  const cover = createGroundCover({ quality, foliage, wind, rows, site, name: 'grass tufts', scale: C.scale ?? 1 });
  view.scene.add(cover.group);

  // the ground under the plants: painted toward their colours and clumps (biomekit GC_GROUND_GLSL), so where the last
  // far plant has shrunk away the ground already reads as grass — no ring. Chained onto ground.js's own shader edit.
  const lin = m => coverColor(GC.mixes[m]).map(v => Math.pow(v, 2.2));
  const uGc = { uGcCol: { value: C.mixes.map(m => new THREE.Vector3(...lin(m))) }, uGcDens: { value: new THREE.Vector4(...C.mixes.map((_, i) => C.dens?.[i] ?? 1)) }, uGcNear: { value: coverTiers(quality, foliage)[0].radius } };
  const gm = ground.groundMat, prev = gm.onBeforeCompile, prevKey = gm.customProgramCacheKey;
  gm.onBeforeCompile = (sh, r) => {
    prev.call(gm, sh, r);
    Object.assign(sh.uniforms, uGc);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uGcCol[4]; uniform vec4 uGcDens; uniform float uGcNear;
        ${GC_GROUND_GLSL}`)
      .replace('#include <color_fragment>', `{
          vec2 gsuv = (vOwW.xz - uOwSplat.xy) * uOwSplat.zw;
          vec4 ga = texture2D(tOwA, gsuv), gb = texture2D(tOwB, gsuv);
          vec4 gw = vec4(ga.r, ga.g, ga.b, gb.a);
          float gsum = gw.x + gw.y + gw.z + gw.w;
          vec3 gcol = (uGcCol[0] * gw.x + uGcCol[1] * gw.y + uGcCol[2] * gw.z + uGcCol[3] * gw.w) / max(1e-4, gsum);
          float gflat = smoothstep(0.77, 0.9, normalize(vOwN).y);
          diffuseColor.rgb = gcGroundPaint(diffuseColor.rgb, vOwW.xz, gcol, clamp(dot(gw, uGcDens), 0.0, 1.0) * gflat * 0.85, uGcNear);
        }
        #include <color_fragment>`);
  };
  gm.customProgramCacheKey = () => (prevKey ? prevKey.call(gm) : '') + '|gc';
  gm.needsUpdate = true;

  return {
    mesh: cover.group, cover,
    stats: cover.stats,
    update(cam) { cover.update(cam, view.camera); },
    dispose() { cover.dispose(); },
  };
}

// ---------------------------------------------------------------- the old tuft circle (?oldgrass=1, before / after)
function createOldGrass(view, ground, G, { quality = 'medium' } = {}) {
  const n = Math.ceil(G.radius / G.spacing), side = 2 * n + 1, slots = side * side;
  const base = sheafGeometry(THREE, G.blades);
  const geo = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, base.getAttribute(k));
  geo.setIndex(base.getIndex());
  const cells = new Float32Array(slots * 2);
  for (let k = 0, o = 0; k < side; k++) for (let i = 0; i < side; i++) { cells[o++] = i - n; cells[o++] = k - n; }
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  geo.instanceCount = slots;
  const U = ground.U;
  const uGr = { value: new THREE.Vector4(0, 0, G.spacing, G.radius) }, uGrCam = { value: new THREE.Vector3() };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'ow-grass|' + quality;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tOwA: U.tOwA, tOwB: U.tOwB, uOwSplat: U.uOwSplat, tOwHeight: U.tOwHeight, uOwGrid: U.uOwGrid, uOwTime: U.uOwTime, uOwGrassCol: U.uOwGrassCol, uGr, uGrCam }, wind.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tOwA, tOwB, tOwHeight; uniform vec4 uOwSplat, uOwGrid, uGr; uniform vec3 uGrCam; uniform float uOwTime; uniform vec3 uOwGrassCol[3];
        attribute vec2 aCell; varying vec3 vGrTint;
        ${ground.NOISE}
        ${WIND_GLSL}
        float owH(vec2 xz) {
          vec2 g = (xz - uOwGrid.xy) / uOwGrid.z; ivec2 c = ivec2(floor(g)); vec2 f = g - vec2(c);
          float h00 = texelFetch(tOwHeight, c, 0).r, h10 = texelFetch(tOwHeight, c + ivec2(1, 0), 0).r;
          float h01 = texelFetch(tOwHeight, c + ivec2(0, 1), 0).r, h11 = texelFetch(tOwHeight, c + ivec2(1, 1), 0).r;
          if (f.x + f.y <= 1.0) return h00 + (h10 - h00) * f.x + (h01 - h00) * f.y;
          return h11 + (h01 - h11) * (1.0 - f.x) + (h10 - h11) * (1.0 - f.y);
        }`)
      .replace('#include <begin_vertex>', `
        vec2 cell = uGr.xy + aCell;
        float h1 = owHash(cell), h2 = owHash(cell + 19.7), h3 = owHash(cell + 41.3), h4 = owHash(cell + 7.1);
        vec2 xz = (cell + vec2(h1, h2)) * uGr.z;
        vec2 suv = (xz - uOwSplat.xy) * uOwSplat.zw;
        vec4 sa = textureLod(tOwA, suv, 0.0), sb = textureLod(tOwB, suv, 0.0);
        float dens = sa.r + sa.g + sa.b * 0.4 + sb.a * 0.55;
        float patchN = owNoise(xz * 0.08);
        float show = step(h3, dens * (0.45 + 0.75 * patchN) - 0.04);
        float dist = length(xz - uGrCam.xz);
        float sc = show * (1.0 - smoothstep(uGr.w * 0.55, uGr.w, dist)) * (0.65 + 0.5 * h4) * (0.7 + 0.5 * patchN) * min(1.0, dens * 1.4);
        vec3 transformed = position;
        float yaw = h1 * 6.2832, cy = cos(yaw), sy = sin(yaw);
        transformed.xz = vec2(transformed.x * cy + transformed.z * sy, -transformed.x * sy + transformed.z * cy);
        transformed *= vec3(0.55, 0.34 + 0.26 * h2 + 0.2 * sa.g, 0.55) * sc;
        float k = position.y * position.y * sc;
        transformed.xz += owGrassLean(xz, k);
        transformed.xz += xz; transformed.y += owH(xz) - 0.03;
        float wsum = max(1e-3, sa.r + sa.g + sa.b + sb.a);
        vec3 g = (uOwGrassCol[0] * sa.r + uOwGrassCol[1] * sa.g + uOwGrassCol[2] * (sa.b + sb.a)) / wsum;
        vGrTint = g * mix(0.8, 1.35, position.y) * (0.9 + 0.2 * h4);
        float fl = owHash(cell + 3.3);
        if (sa.r > 0.5 && fl < 0.05 && position.y > 0.72) vGrTint = fl < 0.017 ? vec3(0.95, 0.85, 0.3) : fl < 0.034 ? vec3(0.92, 0.9, 0.86) : vec3(0.62, 0.45, 0.85);`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGrTint;');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.name = 'grass tufts';
  mesh.receiveShadow = quality !== 'low'; mesh.castShadow = false;
  view.scene.add(mesh);
  return {
    mesh,
    stats: { slots, triangles: slots * base.getIndex().count / 3 },
    update(cam) {
      uGr.value.x = Math.floor(cam.x / G.spacing); uGr.value.y = Math.floor(cam.z / G.spacing);
      uGrCam.value.set(cam.x, cam.y, cam.z);
    },
  };
}

// Biome Kit ground cover (K11, 2026-12-05; owner: "The grass is so detailed, not just plain grass but various plants.
// And the render distance on the grass is wonderful. In ours it looks like you are running in a circle of grass only").
//
// Hand-painted plant cards (textures/groundcover.webp, 20 species: short / tall / wispy / seed-head / dry grass,
// white, yellow, purple, red, blue and pink wildflowers, ferns, reeds, heather, scrub, frosted grass, clover, cotton
// grass, sedge, broad-leaved weeds) grown round the camera in THREE LAYERS, all placed on the graphics card:
//
//   near  dense, every plant (short grass included)          High 24 m · Medium 20 m · Low 14 m
//   mid   fewer, mid-height and tall plants, a little bigger    70 m · 55 m · 38 m
//   far   sparse, only the tall stalks and big clumps, bigger   150 m · 115 m · 80 m
//
// Each layer fades by SHRINKING its plants into the ground over its outer ~40 % (no see-through pop), and the layers
// overlap, so cover thins gradually all the way out; tall stalks are seen furthest. Underneath, the ground is painted in
// the same plants' colours with a clump pattern (GC_GROUND_GLSL — a game's ground shader calls gcGroundPaint), so where
// the last plant has gone the ground still reads as grass: no ring. Colour changes in broad world-space patches
// (gcPatch: straw-yellow, fresh and deep green), the same function on the plants and on the ground.
//
// An instance is a SLOT, not a plant (the idea of highdef-3d's and Oathwild's grass): each layer is a fixed lattice
// round the camera, snapped a whole square at a time; everything about the plant on a square (where in it, which
// species, how tall, which way it faces) is hashed from the square's own coordinates, so walking moves you past the
// plants instead of dragging them along. The lattice is cut into 8 wedges (one draw each) and wedges outside the view
// are skipped — about 3-4 draws in view. Plants lean in the Tree Kit's ONE wind (owGrassLean), bend away from the
// player, are buried by snow and straw-yellowed by drought (the wind's uTreeSnow: snow, wet, dry).
//
//   import { createGroundCover, siteFromGround, coverRows } from '<playground>/biomekit/js/groundcover.js';
//   const site = siteFromGround({ size, center, groundAt, biomeAt | biome, avoid });     // or a game's own (see below)
//   const cover = createGroundCover({ quality, wind, rows: site.rows, site, foliage });
//   scene.add(cover.group);  every frame: cover.update(cameraPosition, camera, playerPosition?)
//   cover.stats = { slots, draws, triangles, layers }   cover.warm(renderer, camera, scene)   cover.dispose()
//
// scale: every plant's height × this (a game where loot lies in the grass may want 0.8).
// A game's own site: { glsl, uniforms, rows } where glsl defines
//   float gcHeight(vec2 xz)                                  the drawn ground's height
//   float gcSite(vec2 xz, float rnd, out float dens, out float dry)   → row index (which plant mix) at xz; dens 0..1
//                                                            how much grows (0 on roads), dry 0..1 straw tint
// and rows is coverRows([...biome ids or { mix, tone, dens }]). Oathwild's render/grass.js is the worked example.
import * as THREE from 'three';
import { markPainted } from '../../shared/texfilter.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { WIND_GLSL } from '../../treekit/js/kit.js';
import { GC, GC_ATLAS, SPECIES, coverOf, coverTiers, speciesTable, layerShare, coverColor, TABLE_BINS } from './groundcover-plan.js';

export { coverOf, coverTiers, coverColor, SPECIES };
const NS = SPECIES.length, MAX_ROWS = 16, SECTORS = 8;
/** How many extra bodies (besides the player) may part the grass at once (cover.setPushes). */
export const GC_PUSHES = 8;

// ---------------------------------------------------------------- shared GLSL (plants and ground use the SAME patches)
export const GC_NOISE_GLSL = /* glsl */`
  float gcHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec4 gcHash4(vec2 p) {
    vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    q += dot(q, q.wzxy + 33.33);
    return fract((q.xxyz + q.yzzw) * q.zywx);
  }
  float gcNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gcHash(i), gcHash(i + vec2(1, 0)), f.x), mix(gcHash(i + vec2(0, 1)), gcHash(i + vec2(1, 1)), f.x), f.y); }
  // broad colour patches in world space: straw-yellow, fresh green, deep green (and a little light / dark)
  vec3 gcPatch(vec2 xz) {
    float a = gcNoise(xz * 0.011 + 3.1) * 0.65 + gcNoise(xz * 0.037 + 9.7) * 0.35;
    float b = gcNoise(xz * 0.071 + 21.3);
    vec3 straw = vec3(1.07, 1.03, 0.8), deep = vec3(0.84, 1.0, 0.86);
    return mix(deep, straw, smoothstep(0.3, 0.74, a)) * (0.9 + 0.2 * b);
  }`;
/**
 * The ground under the plants: paint it toward the cover's colour with a clump pattern (detail fades where a pixel
 * covers more than a metre or so, so it never shimmers), more so with distance — where the last far plant has shrunk
 * away the ground already looks like grass. coverCol linear rgb, cover 0..1 (how much grows here), nearR = the near layer.
 */
export const GC_GROUND_GLSL = GC_NOISE_GLSL + /* glsl */`
  vec3 gcGroundPaint(vec3 c, vec2 xz, vec3 coverCol, float cover, float nearR) {
    float dist = length(xz - cameraPosition.xz);
    float fw = length(fwidth(xz));
    float detail = 1.0 - smoothstep(0.12, 0.8, fw);
    float cl = gcNoise(xz * 1.9) * 0.55 + gcNoise(xz * 0.61 + 7.0) * 0.45;
    float strokes = mix(0.5, cl, detail);
    // lifted to the plants as drawn (their sunlit tips are lighter and yellower than the painting's average: measured on
    // the Biome Styles wide view, K11 — far plants vs painted hill = 1.24 / 1.12 / 1.12, then 1.14 / 1.07 / 1.04 after one step)
    vec3 g = coverCol * gcPatch(xz) * (1.32 + 0.75 * strokes) * vec3(1.0, 0.92, 0.9);
    float w = cover * mix(0.3, 0.9, smoothstep(nearR * 0.3, nearR * 1.5, dist));
    return mix(c, g, clamp(w, 0.0, 1.0));
  }`;

// ---------------------------------------------------------------- the atlas (one per page)
let ATLAS = null;
/** The painted atlas (half size on Low). markPainted: the Crisp / Smooth setting applies. */
export function coverAtlas(quality = 'medium') {
  const half = quality === 'low';
  if (ATLAS && ATLAS.half === half) return ATLAS.tex;
  const tex = new THREE.TextureLoader().load(new URL(`../textures/groundcover${half ? '-half' : ''}.webp`, import.meta.url).href);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  markPainted(tex);
  ATLAS = { half, tex };
  return tex;
}

/** Rows (plant mixes) from biome ids or { mix, tone, dens } objects — at most 16. */
export function coverRows(list) {
  return list.slice(0, MAX_ROWS).map(r => (typeof r === 'string' || r == null ? { id: r, ...coverOf(r) } : { tone: [1, 1, 1], dens: 1, ...r }));
}

/** One crossed card: three quads at 60°, 1 m tall, 1 m wide, standing on y = 0 (6 triangles). */
function cardGeometry() {
  const pos = [], uv = [], idx = [];
  for (let q = 0; q < 3; q++) {
    const a = q * Math.PI / 3, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = pos.length / 3;
    pos.push(-cx, 0, -cz, cx, 0, cz, -cx, 1, -cz, cx, 1, cz);
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * The plants round the camera. rows: coverRows(...); site: { glsl, uniforms } (siteFromGround or a game's own);
 * wind: the Tree Kit's ONE wind (null = still). → { group, update(cam, camera?, player?), stats, warm(), dispose() }
 */
export function createGroundCover({ quality = 'medium', foliage = 1, wind = null, rows, site, name = 'ground cover', shadows = quality !== 'low', fogless = false, scale = 1 } = {}) {
  const L = coverTiers(quality, foliage);
  const R = coverRows(rows && rows.length ? rows : [null]);
  // species tables: 64 bins per row × layer, bin 64 = how full that layer's slots are (its share of the mix)
  const W = TABLE_BINS + 1, H = R.length * 3, table = new Uint8Array(W * H);
  R.forEach((r, ri) => { for (let k = 0; k < 3; k++) { table.set(speciesTable(r.mix, k), (ri * 3 + k) * W); table[(ri * 3 + k) * W + TABLE_BINS] = Math.round(layerShare(r.mix, k) * 255); } });
  const tTable = new THREE.DataTexture(table, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tTable.minFilter = tTable.magFilter = THREE.NearestFilter; tTable.needsUpdate = true;
  const rowU = Array.from({ length: MAX_ROWS }, (_, i) => { const r = R[i] || R[0]; return new THREE.Vector4(r.tone[0], r.tone[1], r.tone[2], r.dens); });
  const rect = SPECIES.map(id => new THREE.Vector4(...(GC_ATLAS.species?.[id]?.rect || [0, 0, 0.01, 0.01])));
  const size = SPECIES.map(id => { const S = GC.species[id]; return new THREE.Vector4(S.height[0], S.height[1], GC_ATLAS.species?.[id]?.aspect || 1, S.flex); });
  const stint = SPECIES.map(id => new THREE.Vector3(...(GC.species[id].tint || [1, 1, 1])));

  // the slots: every lattice square of each layer inside its radius, cut into wedges by angle
  const wedges = Array.from({ length: SECTORS }, () => []);
  L.forEach((Lk, k) => {
    const n = Math.ceil(Lk.radius / Lk.spacing) + 1;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const d = Math.hypot(i + 0.5, j + 0.5) * Lk.spacing;
      if (d > Lk.radius + Lk.spacing) continue;
      const a = Math.atan2(j + 0.5, i + 0.5), s = Math.floor(((a + Math.PI) / (2 * Math.PI)) * SECTORS) % SECTORS;
      wedges[s].push(i, j, k);
    }
  });
  const uLayer = L.map(() => new THREE.Vector4()), uFade = L.map(Lk => new THREE.Vector4(Lk.radius * (1 - Lk.fade), Lk.radius, Lk.grow, 0));
  L.forEach((Lk, k) => uLayer[k].set(0, 0, Lk.spacing, Lk.radius));
  const uniforms = {
    tGcAtlas: { value: coverAtlas(quality) }, tGcTable: { value: tTable },
    uGcLayer: { value: uLayer }, uGcFade: { value: uFade }, uGcRow: { value: rowU }, uGcRect: { value: rect }, uGcSize: { value: size }, uGcTintS: { value: stint },
    uGcCam: { value: new THREE.Vector3() }, uGcScale: { value: scale }, uGcPush: { value: new THREE.Vector4(0, 0, 1.1, 0) },
    // (2026-12-28, Far Wilds F1) more bodies that part the grass: up to GC_PUSHES of { x, z, radius, strength } (strength 0 = none)
    uGcPushes: { value: Array.from({ length: GC_PUSHES }, () => new THREE.Vector4(0, 0, 1, 0)) },
    // (2026-12-28, Far Wilds C3: "the hero is half buried in grass, the shadows hidden") a third-person camera's own
    // ground: uGcNearCam = (from m, to m, height ×, share kept) — plants between the camera and `to` m from it are shorter
    // and fewer (none of it at `from`, all of it at `to`); uGcNearHero = (x, z, radius, height ×) — the plants round a
    // body stay low out to radius, growing back over a second radius. w / height × 1 = off (the default look).
    uGcNearCam: { value: new THREE.Vector4(0, 1, 1, 1) }, uGcNearHero: { value: new THREE.Vector4(0, 0, 1, 1) },
    ...(site.uniforms || {}),
  };
  const windU = wind?.uniforms || { uWind: { value: new THREE.Vector4(1, 0, 0, 0) }, uWindWave: { value: new THREE.Vector4(70, 11, 0, 1) }, uTreeSnow: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  mat.name = name;
  mat.customProgramCacheKey = () => 'bk-groundcover|' + (site.key || 'site') + '|' + quality;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms, windU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aSlot;
        uniform vec4 uGcLayer[3]; uniform vec4 uGcFade[3]; uniform vec4 uGcRow[${MAX_ROWS}];
        uniform vec4 uGcRect[${NS}]; uniform vec4 uGcSize[${NS}]; uniform vec3 uGcTintS[${NS}];
        uniform sampler2D tGcTable; uniform vec3 uGcCam; uniform vec4 uGcPush; uniform vec4 uGcPushes[${GC_PUSHES}]; uniform float uGcScale; uniform vec4 uGcNearCam; uniform vec4 uGcNearHero;
        varying vec2 vGcUv; varying vec3 vGcTint; varying float vGcH;
        ${WIND_GLSL}
        ${GC_NOISE_GLSL}
        ${site.glsl}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        int gcL = int(aSlot.z + 0.5);
        vec4 LL = uGcLayer[gcL], FF = uGcFade[gcL];
        vec2 cell = LL.xy + aSlot.xy;
        vec4 r1 = gcHash4(cell + float(gcL) * 71.37), r2 = gcHash4(cell + float(gcL) * 71.37 + 19.19);
        vec2 xz = (cell + r1.xy) * LL.z;
        float dist = length(xz - uGcCam.xz);
        float dens = 0.0, dry = 0.0;
        int ri = int(gcSite(xz, r2.x, dens, dry) + 0.5);
        int trow = ri * 3 + gcL;
        float share = texelFetch(tGcTable, ivec2(${TABLE_BINS}, trow), 0).r;
        float clumps = gcNoise(xz * 0.09 + 5.0) * 0.6 + gcNoise(xz * 0.31) * 0.4;     // plants gather in drifts
        float fill = dens * uGcRow[ri].w * share * (0.45 + 1.1 * clumps);
        int sp = int(texelFetch(tGcTable, ivec2(int(r1.w * 63.99), trow), 0).r * 255.0 + 0.5);
        float show = step(r1.z, fill) * step(float(sp), ${NS - 1}.5);
        sp = min(sp, ${NS - 1});
        vec4 S = uGcSize[sp], RC = uGcRect[sp];
        float ft = clamp((dist - FF.x) / max(0.01, FF.y - FF.x), 0.0, 1.0);
        float shrink = 1.0 - ft * ft * (3.0 - 2.0 * ft);                // fade = shrink into the ground, no pop
        float grow = 1.0 + FF.z * clamp(dist / FF.y, 0.0, 1.0);
        float h = uGcScale * mix(S.x, S.y, r2.y) * shrink * grow * show * (0.7 + 0.3 * sqrt(dens)) * (1.0 - 0.85 * uTreeSnow.x) * (1.0 - 0.1 * uTreeSnow.y);
        // (C3) the camera's own ground: shorter and fewer plants under a third-person camera; low round the hero
        float nc = smoothstep(uGcNearCam.x, uGcNearCam.y, length(xz - cameraPosition.xz));   // (the real camera, not the cover's middle)
        h *= mix(uGcNearCam.z, 1.0, nc) * step(r2.w, mix(uGcNearCam.w, 1.0, nc));
        float nh = smoothstep(uGcNearHero.z, uGcNearHero.z * 2.2, length(xz - uGcNearHero.xy));
        h *= mix(uGcNearHero.w, 1.0, nh);
        vec3 transformed = vec3(0.0, -1e5, 0.0);                      // an empty slot: one point far below, no work
        vGcUv = vec2(0.0); vGcH = 0.0; vGcTint = vec3(0.0);
        if (h > 0.004) {
        float wd = h * S.z * (0.85 + 0.3 * r2.w);
        float yaw = r2.z * 6.2832, cy = cos(yaw), sy = sin(yaw);
        transformed = vec3(position.x * cy + position.z * sy, position.y, -position.x * sy + position.z * cy);
        transformed.xz *= wd; transformed.y *= h;
        float k = position.y * position.y * h * (0.4 + S.w);
        transformed.xz += owGrassLean(xz, k);                          // the ONE wind
        vec2 aw = xz - uGcPush.xy; float pd = length(aw);
        float pu = (1.0 - smoothstep(0.0, uGcPush.z, pd)) * uGcPush.w;
        transformed.xz += (aw / max(pd, 1e-3)) * pu * position.y * h * 0.7;
        transformed.y -= pu * position.y * h * 0.3;
        for (int q = 0; q < ${GC_PUSHES}; q++) {                       // other bodies (monsters): pressed down more, so they show
          vec4 P = uGcPushes[q]; if (P.w <= 0.0) continue;
          vec2 bw = xz - P.xy; float bd = length(bw);
          float bu = (1.0 - smoothstep(P.z * 0.55, P.z, bd)) * min(P.w, 1.0);
          transformed.xz += (bw / max(bd, 1e-3)) * bu * position.y * h * 0.6;
          transformed.y -= bu * position.y * h * min(0.85, 0.3 * P.w);
        }
        transformed += vec3(xz.x, gcHeight(xz) - 0.03 - 0.05 * h, xz.y);
        vGcUv = mix(RC.xy, RC.zw, uv);
        vGcH = position.y;
        vec3 tint = gcPatch(xz) * uGcRow[ri].rgb * uGcTintS[sp] * (0.8 + 0.24 * r2.w);
        float lum = dot(tint, vec3(0.33));
        tint = mix(tint, vec3(lum) * vec3(1.25, 1.05, 0.62), clamp(dry * 0.6 + uTreeSnow.z * 0.7, 0.0, 0.9));   // drought: straw
        // wet (S7): deeper and richer (more colour, not grey), the blades weighed down a little by the water on them
        tint = mix(vec3(dot(tint, vec3(0.33))), tint, 1.0 + 0.35 * uTreeSnow.y) * (1.0 - 0.22 * uTreeSnow.y);
        vGcTint = tint;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tGcAtlas; uniform vec4 uTreeSnow;
        varying vec2 vGcUv; varying vec3 vGcTint; varying float vGcH;`)
      // both faces of a card are lit as ground cover (three flips a double-sided normal on the back face: black cards)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal); nonPerturbedNormal = normal;`)
      .replace('#include <map_fragment>', `
        {
          vec4 gcT = texture2D(tGcAtlas, vGcUv);
          // thin stalks would vanish in the small mip levels (alpha averages away): lift alpha with the mip level
          vec2 ts = vec2(textureSize(tGcAtlas, 0));
          vec2 ddx = dFdx(vGcUv * ts), ddy = dFdy(vGcUv * ts);
          float mip = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
          gcT.a *= 1.0 + mip * 0.3;
          diffuseColor *= gcT;
          diffuseColor.rgb *= vGcTint * mix(0.6, 1.05, smoothstep(0.0, 0.5, vGcH));     // darker at the roots
          // wet (S7): drops of water catching the light on the upper blades — near only (a far pixel cannot hold one)
          {
            vec2 dc = floor(vGcUv * ts / 3.0);
            float drop = step(0.975, fract(sin(dot(dc, vec2(12.9898, 78.233))) * 43758.5453)) * uTreeSnow.y * smoothstep(0.35, 0.9, vGcH) * (1.0 - smoothstep(0.4, 1.4, mip));
            diffuseColor.rgb += vec3(0.42, 0.46, 0.5) * drop * gcT.a;
          }
          float frost = uTreeSnow.x * smoothstep(0.4, 1.0, vGcH);
          frost = max(frost, uTreeSnow.w * smoothstep(0.04, 0.5, uTreeSnow.x) * (0.75 + 0.6 * smoothstep(0.0, 0.5, vGcH)));   // w (Far Wilds 367): as white as the snowy ground
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.96) * (0.6 + dot(diffuseColor.rgb, vec3(0.5))), frost * 0.7);
        }`);
  };
  if (fogless) mat.fog = false;

  const base = cardGeometry(), group = new THREE.Group(); group.name = name;
  const meshes = [];
  let slots = 0;
  wedges.forEach((list, s) => {
    if (!list.length) return;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.getAttribute(k));
    geo.setIndex(base.getIndex());
    geo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(list), 3));
    geo.instanceCount = list.length / 3; slots += geo.instanceCount;
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.name = `${name} ${s}`; m.receiveShadow = shadows; m.castShadow = false;
    m.userData.wedge = [(s / SECTORS) * 2 * Math.PI - Math.PI, ((s + 1) / SECTORS) * 2 * Math.PI - Math.PI];
    group.add(m); meshes.push(m);
  });
  const reach = Math.max(...L.map(Lk => Lk.radius));
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), pt = new THREE.Vector3(), inv = new THREE.Matrix4();
  let drawn = meshes.length;
  /** Is a wedge (camera spot → arc at `reach`, from below the ground to above the camera) inside the view? */
  function wedgeIn(m, c) {
    const [a0, a1] = m.userData.wedge, pts = [];
    for (const y of [c.y - 60, c.y + 25]) {
      for (const a of [a0, (a0 + a1) / 2, a1]) pts.push([c.x + Math.cos(a) * 2, y, c.z + Math.sin(a) * 2]);   // (not the camera spot: it lies on every side plane)
      for (let t = 0; t <= 4; t++) { const a = a0 + (a1 - a0) * t / 4; pts.push([c.x + Math.cos(a) * reach, y, c.z + Math.sin(a) * reach]); }
    }
    for (const pl of frustum.planes) {
      let out = true;
      for (const p of pts) { pt.set(p[0], p[1], p[2]).applyMatrix4(inv); if (pl.distanceToPoint(pt) >= 0) { out = false; break; } }
      if (out) return false;
    }
    return true;
  }
  return {
    group, material: mat, uniforms, layers: L,
    stats: { slots, draws: meshes.length, triangles: slots * 6, layers: L.map(Lk => ({ radius: Math.round(Lk.radius), spacing: +Lk.spacing.toFixed(2) })) },
    get drawn() { return drawn; },
    /** cam: the camera's position in the group's parent space; camera (optional): wedges out of view are skipped. */
    update(cam, camera = null, player = null) {
      L.forEach((Lk, k) => { uLayer[k].x = Math.floor(cam.x / Lk.spacing); uLayer[k].y = Math.floor(cam.z / Lk.spacing); });
      uniforms.uGcCam.value.set(cam.x, cam.y, cam.z);
      if (player) uniforms.uGcPush.value.set(player.x, player.z, 1.1, 1); else uniforms.uGcPush.value.w = 0;
      drawn = meshes.length;
      if (camera && camera.isCamera) {
        camera.updateMatrixWorld();
        pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(pm);
        group.parent ? inv.copy(group.parent.matrixWorld) : inv.identity();   // points are in the parent's space → world
        drawn = 0;
        for (const m of meshes) { m.visible = wedgeIn(m, cam); if (m.visible) drawn++; }
      }
    },
    /** Bodies that part the grass besides the player: [[x, z, radius, strength], …] (up to GC_PUSHES; strength 1 parts it,
     *  up to ~2.8 presses it nearly flat). An empty list = none (the default look). */
    /** (C3) A third-person camera's ground (see uGcNearCam / uGcNearHero above): cam { from, to, scale, keep } — plants
     *  near the camera shorter (× scale) and fewer (keep share) out to `to` m; hero { x, z, r, scale } — low round a body.
     *  null = off. Uniforms only: nothing recompiles. */
    setNear(cam = null, hero = null) {
      if (cam) uniforms.uGcNearCam.value.set(cam.from ?? 0, cam.to ?? 10, cam.scale ?? 0.5, cam.keep ?? 1); else uniforms.uGcNearCam.value.set(0, 1, 1, 1);
      if (hero) uniforms.uGcNearHero.value.set(hero.x, hero.z, hero.r ?? 1.5, hero.scale ?? 0.5); else uniforms.uGcNearHero.value.w = 1;
    },
    setPushes(list = []) {
      const U = uniforms.uGcPushes.value;
      for (let q = 0; q < GC_PUSHES; q++) { const p = list[q]; if (p) U[q].set(p[0], p[1], p[2] || 1, p[3] ?? 1); else U[q].w = 0; }
    },
    warm(renderer, camera, scene) { return warmShaders(renderer, group, { camera, scene, into: ['screen'], shadows: false, timeout: 4000 }); },
    dispose() { for (const m of meshes) m.geometry.dispose(); base.dispose(); mat.dispose(); tTable.dispose(); site.dispose?.(); group.removeFromParent(); },
  };
}

// ---------------------------------------------------------------- the Biome Kit's own site: a square of ground
/**
 * The ground the plants stand on, for a kit page: heights (bilinear from a float grid, read with texelFetch so any
 * device can filter it) and a mask (how much grows, how dry, which biome) over `size` metres round `center`.
 * → { glsl, uniforms, rows, key, coverCol(x, z), dispose() }
 */
export function siteFromGround({ size = 200, center = [0, 0], groundAt = () => 0, biome = null, biomeAt = null, avoid = null, res = 1, grassOf = null } = {}) {
  const at = biomeAt || (() => biome);
  const dim = Math.max(32, Math.min(512, Math.round(size / res) + 1)), half = size / 2, [cx, cz] = center, step = size / (dim - 1);
  const hts = new Float32Array(dim * dim), mask = new Uint8Array(dim * dim * 4), ids = [], idx = new Map();
  for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) {
    const x = cx - half + i * step, z = cz - half + j * step, y = groundAt(x, z), o = j * dim + i;
    hts[o] = y;
    const b = at(x, z);
    if (!idx.has(b)) { if (ids.length < MAX_ROWS) { idx.set(b, ids.length); ids.push(b); } else idx.set(b, 0); }
    const g = grassOf ? grassOf(b) : { density: 1, dry: 0 };
    const e = step, sl = Math.min(1, Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e));
    const C = coverOf(b);
    const dens = avoid && avoid(x, z) ? 0 : Math.min(1, g.density * C.dens) * Math.max(0, 1 - Math.max(0, sl - 0.5) * 2.4);
    mask[o * 4] = Math.round(dens * 255); mask[o * 4 + 1] = Math.round(g.dry * 255); mask[o * 4 + 2] = idx.get(b); mask[o * 4 + 3] = 255;
  }
  const tH = new THREE.DataTexture(hts, dim, dim, THREE.RedFormat, THREE.FloatType); tH.minFilter = tH.magFilter = THREE.NearestFilter; tH.needsUpdate = true;
  const tM = new THREE.DataTexture(mask, dim, dim, THREE.RGBAFormat, THREE.UnsignedByteType); tM.minFilter = tM.magFilter = THREE.LinearFilter; tM.needsUpdate = true;
  const uniforms = { tGcH: { value: tH }, tGcM: { value: tM }, uGcGrid: { value: new THREE.Vector4(cx - half, cz - half, step, dim) } };
  const glsl = /* glsl */`
    uniform sampler2D tGcH, tGcM; uniform vec4 uGcGrid;
    float gcHeight(vec2 xz) {
      vec2 g = clamp((xz - uGcGrid.xy) / uGcGrid.z, vec2(0.0), vec2(uGcGrid.w - 1.001));
      ivec2 c = ivec2(floor(g)); vec2 f = g - vec2(c);
      float a = texelFetch(tGcH, c, 0).r, b = texelFetch(tGcH, c + ivec2(1, 0), 0).r;
      float d = texelFetch(tGcH, c + ivec2(0, 1), 0).r, e = texelFetch(tGcH, c + ivec2(1, 1), 0).r;
      return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
    }
    float gcSite(vec2 xz, float rnd, out float dens, out float dry) {
      vec2 g = (xz - uGcGrid.xy) / uGcGrid.z;
      vec2 uv = (g + 0.5) / uGcGrid.w;
      vec4 m = textureLod(tGcM, uv, 0.0);
      float inside = step(0.0, g.x) * step(0.0, g.y) * step(g.x, uGcGrid.w - 1.0) * step(g.y, uGcGrid.w - 1.0);
      dens = m.r * inside; dry = m.g;
      // the biome (row): the nearest grid point, jittered by rnd so biome borders interleave instead of a straight line
      ivec2 c = ivec2(floor(g + 0.5 + (vec2(rnd, fract(rnd * 7.13)) - 0.5) * 3.0));
      c = clamp(c, ivec2(0), ivec2(int(uGcGrid.w) - 1));
      return floor(texelFetch(tGcM, c, 0).b * 255.0 + 0.5);
    }`;
  const rows = coverRows(ids);
  return {
    glsl, uniforms, rows, key: 'ground', ids,
    /** The cover colour (linear rgb) and amount at a spot — for painting a ground under it. */
    coverCol: id => { const C = coverOf(id); return coverColor(C.mix, C.tone).map(v => Math.pow(v, 2.2)); },
    dispose() { tH.dispose(); tM.dispose(); },
  };
}

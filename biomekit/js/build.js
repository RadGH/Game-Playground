// Biome Kit — the DRAWING half (three.js): plans from plan.js become instanced meshes. Every model is textured
// (lessons rule 77): rocks wear highdef-3d's painted rock picture from three sides at once (no stretching on any face),
// props and plants carry their colours in the model with the same picture laid over them as grain, the ground blends
// eight painted surfaces. Trees, bushes, deadwood and leaf piles are drawn by the Tree Kit (makeForest, makeLeafPiles).
//
//   kitMaterials({ wind })                  the seven shared materials (rock, glowrock, ice, prop, glow, plant, soft),
//                                           + stoneMaterial(stone, { glow }) per painted stone (data/rocks.json; same shader)
//   loadKitTextures() → Promise             the painted stone, moss and bank pictures (textures/*.webp); until they
//                                           arrive the stones wear the canvas rock picture (never black). Await it
//                                           before a shader warm-up so the first frame already has them.
//   makeProp(kind, { look, size, quality, wind }) → THREE.Mesh of one prop, standing on its origin
//   buildProps(items, { quality, wind, biomeOf }) → { group, stats, dispose() }   instanced: one draw per kind × look
//   makeGround({ size, center, groundAt, biomeAt | biome, res, blend }) → THREE.Mesh, the painted, blended ground
//   buildBiome(plan, { quality, wind, groundAt, ground, biomeAt }) → THREE.Group  (userData: { stats, dispose() })
//   makeCover({ size, center, groundAt, biome | biomeAt, avoid, quality, wind }) (K11) the ground cover: painted plant
//                                           cards in near / mid / far layers out to 80–150 m (js/groundcover.js); buildBiome
//                                           grows it by default (cover: false = the old blade field, for before / after)
import * as THREE from 'three';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting
import { makeSurface } from '../../highdef-3d/js/kit/textures.js';
import { createGrass } from '../../highdef-3d/js/grass.js';
import { SHARED as HD_SHARED } from '../../highdef-3d/js/materials.js';
import { makeForest, makeLeafPiles, WIND_GLSL } from '../../treekit/js/kit.js';
import { propGeometry } from './props/index.js';
import { PROPS, BIOMES, ROCKS } from './data.js';
import { BIOMES as TK_BIOMES } from '../../treekit/js/species.js';
import { PUDDLE_GLSL } from '../../treekit/js/weather.js';
import { SURFACES, groundBlend, grassAt, grassOf } from './plan.js';
import { createGroundCover, siteFromGround, coverOf, coverColor, coverTiers, GC_GROUND_GLSL } from './groundcover.js';

export const QUALITY_LOD = { high: 0, medium: 1, low: 2 };
const lodOf = q => QUALITY_LOD[q] ?? (typeof q === 'number' ? q : 1);

// ------------------------------------------------------------------ textures (painted on canvases at load: nothing downloaded)
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const rock = makeSurface('rock', { size: 512, seed: 11 }).map, snow = makeSurface('snow', { size: 256, seed: 4 }).map;
  for (const t of [rock, snow]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  TEX = { rock, snow, rockMean: meanOf(rock), snowMean: meanOf(snow) };
  return TEX;
}
/** The picture's average brightness, so laying it over a colour as grain keeps that colour's brightness. */
function meanOf(tex) {
  try {
    const c = tex.image, x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
    let s = 0; for (let i = 0; i < d.length; i += 16) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return Math.max(0.05, s / (d.length / 16) / 255);
  } catch { return 0.45; }
}

// ------------------------------------------------------------------ painted pictures (textures/*.webp, tools/paint-textures.py)
// The stones (data/rocks.json), the moss laid on rock tops and the river banks. Loaded once; every material that uses
// one holds a shared uniform, so when a picture arrives it changes a value — no shader is rebuilt (lessons rule 29).
const PAINT = { index: null, tex: {}, uni: {}, ready: null };
/** The shared uniform of a painted picture: { tex: { value }, mean: { value }, scale: { value } } (placeholder until loaded). */
function paintUni(id, fallback) {
  if (PAINT.uni[id]) return PAINT.uni[id];
  const u = { tex: { value: fallback.tex }, mean: { value: fallback.mean }, scale: { value: fallback.scale } };
  PAINT.uni[id] = u;
  if (PAINT.tex[id]) setPaint(id);
  return u;
}
function setPaint(id) {
  const u = PAINT.uni[id], t = PAINT.tex[id], ix = PAINT.index?.[id]; if (!u || !t || !ix) return;
  u.tex.value = t; u.mean.value = Math.max(0.02, ix.mean); u.scale.value = 1 / (ix.metres || 2);
}
/** Load every painted picture (browser only; node has no pictures and keeps the placeholders). Safe to call often. */
export function loadKitTextures() {
  if (PAINT.ready) return PAINT.ready;
  if (typeof document === 'undefined') return (PAINT.ready = Promise.resolve(false));
  const base = new URL('../textures/', import.meta.url);
  PAINT.ready = (async () => {
    try {
      const r = await fetch(new URL('index.json', base)); if (!r.ok) return false;
      PAINT.index = await r.json();
      const loader = new THREE.TextureLoader();
      await Promise.all(Object.keys(PAINT.index).map(async id => {
        const t = await loader.loadAsync(new URL(id + '.webp', base).href);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; markPainted(t);
        PAINT.tex[id] = t; setPaint(id);
      }));
      return true;
    } catch (e) { console.warn('biomekit: painted textures not loaded', e); return false; }
  })();
  return PAINT.ready;
}
/** A loaded painted picture (or null): bank textures for a river drawer, the moss for a game's own shader. */
export const paintedTexture = id => PAINT.tex[id] || null;
export const paintedInfo = id => PAINT.index?.[id] || null;

// ------------------------------------------------------------------ the shared materials
const VERT_PARS = /* glsl */`
  varying vec3 vBkW; varying vec3 vBkN; varying vec3 vBkGlow; varying vec2 vBkSM;
  attribute vec2 aSM; attribute vec2 aWind;
  uniform float uSway;
`;
const VERT_MAIN = /* glsl */`
  {
    mat4 bkM = modelMatrix;
    #ifdef USE_INSTANCING
      bkM = modelMatrix * instanceMatrix;
    #endif
    vBkW = (bkM * vec4(transformed, 1.0)).xyz;
    vBkN = normalize(mat3(bkM) * objectNormal);
    vBkGlow = vec3(0.0);
    #ifdef USE_COLOR
      vBkGlow = max(color.rgb - vec3(1.0), vec3(0.0));
      #ifdef USE_INSTANCING_COLOR
        vBkGlow *= instanceColor.rgb;
      #endif
    #endif
    vBkSM = vec2(0.0);
    #ifdef USE_INSTANCING
      vBkSM = aSM;
    #endif
  }
`;
const SWAY = /* glsl */`
  #if defined(BK_WIND) && defined(USE_INSTANCING)
  {
    vec2 lean = owGrassLean(instanceMatrix[3].xz, aWind.x * uSway);
    float s2 = max(1e-4, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz));
    transformed += (transpose(mat3(instanceMatrix)) * vec3(lean.x, 0.0, lean.y)) / s2;
  }
  #endif
`;
const FRAG_PARS = /* glsl */`
  varying vec3 vBkW; varying vec3 vBkN; varying vec3 vBkGlow; varying vec2 vBkSM; uniform vec4 uBkWx;
  uniform sampler2D tBk; uniform float uBkScale; uniform float uBkMean; uniform float uBkGrain; uniform float uBkGlow; uniform float uBkTint;
  uniform sampler2D tBkMoss; uniform float uBkMossScale; uniform float uBkMossMean;
  vec3 bkTri(sampler2D t, vec3 p, vec3 n, float k) {
    vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
    return texture2D(t, p.zy * k).rgb * b.x + texture2D(t, p.xz * k).rgb * b.y + texture2D(t, p.xy * k).rgb * b.z;
  }
`;
const FRAG_MAP = /* glsl */`
  {
    vec3 n = normalize(vBkN);
    vec3 t = bkTri(tBk, vBkW, n, uBkScale);
    if (uBkTint > 1.5) diffuseColor.rgb *= mix(vec3(uBkMean), t, uBkGrain) * 1.4;   // a painted stone: the picture's own colour and brightness (the model's shading ~0.7 x 1.4)
    else if (uBkTint > 0.5) { float l = dot(t, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(l), t, 0.3) / uBkMean, 0.6) * 1.12; }   // rock: the picture's light and dark; the tone gives the hue
    else diffuseColor.rgb *= mix(1.0, dot(t, vec3(0.3333)) / uBkMean, uBkGrain);             // props: the picture as grain
    #ifdef BK_SNOW
      float up = n.y + (dot(t, vec3(0.333)) / max(0.02, uBkMean) - 1.0) * 0.12;
      // moss: the painted moss picture laid from above on the faces that look up; more moss reaches further down the
      // sides, and its own clumps break the edge (K8: mossy rocks for the damp biomes)
      vec3 mt = texture2D(tBkMoss, vBkW.xz * uBkMossScale).rgb;
      float ml = dot(mt, vec3(0.2126, 0.7152, 0.0722)) / uBkMossMean;
      // a little moss (0.2) only on the flattest tops; full moss (1) reaches well down the sides
      float mLo = 1.0 - 0.72 * vBkSM.y;
      float moss = smoothstep(mLo, mLo + 0.14, up + (ml - 1.0) * 0.3) * smoothstep(0.0, 0.15, vBkSM.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, mt * (0.8 + 0.35 * clamp(n.y, 0.0, 1.0)), moss);
      float snow = smoothstep(0.82 - vBkSM.x * 0.3, 0.95 - vBkSM.x * 0.25, up) * step(0.01, vBkSM.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98) * (0.85 + 0.15 * t.r / uBkMean), snow);
    #endif
    // the weather (js/weather-scene.js → BK_WEATHER): wet darkens, snow settles on what faces up, drought yellows green
    {
      diffuseColor.rgb *= 1.0 - 0.3 * uBkWx.x;
      float wxUp = smoothstep(0.3, 0.75, n.y + (t.r - uBkMean) * 0.4);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98) * (0.88 + 0.12 * t.r / uBkMean), uBkWx.y * wxUp * 0.92);
      float wxG = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 5.0, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))) * vec3(1.3, 1.02, 0.5), uBkWx.z * wxG * 0.75);
    }
  }
`;
/** Wet things shine (only Standard materials have a roughness). */
const FRAG_ROUGH = /* glsl */`
  #include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.3, uBkWx.x * 0.75 * (1.0 - uBkWx.y));
`;
/**
 * The weather on the Biome Kit's own surfaces, one uniform shared by the ground and every kit material (rocks, props,
 * plants): x wet 0..1, y snow cover 0..1, z dry (drought) 0..1. Numbers only — changing it never rebuilds a shader
 * (lessons rule 29). js/weather-scene.js writes it through setBiomeWeather; a game may call that itself.
 */
export const BK_WEATHER = { value: new THREE.Vector4(0, 0, 0, 0) };
const FRAG_EMIT = /* glsl */`
  #include <emissivemap_fragment>
  totalEmissiveRadiance += vBkGlow * uBkGlow;
`;

let MATS = null, MATS_WIND = null, MAKE = null;
const STONE_MATS = new Map();
// the moss picture every material shares (a flat moss green until the painted one arrives)
let MOSS_FLAT = null;
const MOSS = { tex: { value: null }, scale: { value: 0.6 }, mean: { value: 0.12 } };
function mossInit() {
  if (MOSS_FLAT) return;
  MOSS_FLAT = new THREE.DataTexture(new Uint8Array([84, 122, 40, 255]), 1, 1); MOSS_FLAT.colorSpace = THREE.SRGBColorSpace; MOSS_FLAT.needsUpdate = true;
  MOSS.tex.value = MOSS_FLAT;
  PAINT.uni[ROCKS.moss.texture] = { tex: MOSS.tex, mean: MOSS.mean, scale: MOSS.scale };
  if (PAINT.tex[ROCKS.moss.texture]) setPaint(ROCKS.moss.texture);
}
/**
 * The material of one painted stone (data/rocks.json `stones`): the rock shader with that stone's picture. Every stone
 * shares ONE shader program with the plain rock (only its uniforms differ), so a new stone costs no compile.
 * glow: for the glowing rocks (lava rock's cracks, ore seams) worn in a stone.
 */
export function stoneMaterial(stone, { glow = false, wind = null } = {}) {
  const mats = kitMaterials({ wind }), S = ROCKS.stones[stone];
  if (!S) return glow ? mats.glowrock : mats.rock;
  const key = stone + (glow ? '+glow' : '');
  if (STONE_MATS.has(key)) return STONE_MATS.get(key);
  const T = textures();
  const paint = paintUni(S.texture, { tex: T.rock, mean: T.rockMean, scale: 0.45 });
  const m = MAKE('rock', { tint: 2, snow: true, grain: S.grain ?? 0.85, glow: glow ? 1.6 : 0, paint });
  m.name = 'biomekit stone ' + key;
  STONE_MATS.set(key, m);
  return m;
}
/** The six materials every prop uses (one shader program each; a game reuses them for every biome). */
export function kitMaterials({ wind = null } = {}) {
  if (MATS && MATS_WIND === wind) return MATS;
  const T = textures();
  const make = (name, { tex = T.rock, mean = T.rockMean, scale = 0.45, tint = false, grain = 0.4, glow = 0, snow = false, sway = false, rough = 0.9, color = 0xffffff, paint = null } = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, color });
    const P = paint || {};
    const uniforms = { tBk: P.tex || { value: tex }, uBkScale: P.scale || { value: scale }, uBkMean: P.mean || { value: mean }, uBkGrain: { value: grain }, uBkGlow: { value: glow }, uBkTint: { value: tint === 2 ? 2 : tint ? 1 : 0 }, uSway: { value: 1 }, uBkWx: BK_WEATHER,
      tBkMoss: MOSS.tex, uBkMossScale: MOSS.scale, uBkMossMean: MOSS.mean };
    m.userData.bk = uniforms;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      if (sway && wind) { Object.assign(sh.uniforms, wind.uniforms); sh.defines = { ...(sh.defines || {}), BK_WIND: 1 }; }
      if (snow) sh.defines = { ...(sh.defines || {}), BK_SNOW: 1 };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_PARS + (sway && wind ? WIND_GLSL : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY)
        .replace('#include <project_vertex>', VERT_MAIN + '\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
        .replace('#include <emissivemap_fragment>', FRAG_EMIT);
    };
    m.customProgramCacheKey = () => `biomekit-${name}-${sway && wind ? 'w' : ''}`;
    m.name = 'biomekit ' + name;
    return m;
  };
  mossInit();
  MAKE = make; STONE_MATS.clear();
  MATS = {
    rock: make('rock', { tint: true, snow: true }),
    glowrock: make('glowrock', { tint: true, snow: true, glow: 1.6 }),
    ice: make('ice', { tex: T.snow, mean: T.snowMean, scale: 0.35, tint: true, rough: 0.35 }),
    prop: make('prop', { grain: 0.35 }),
    glow: make('glow', { grain: 0.3, glow: 1.5 }),
    plant: make('plant', { grain: 0.15, glow: 1.4, sway: true, rough: 0.85 }),
    soft: make('soft', { tex: T.snow, mean: T.snowMean, scale: 0.6, grain: 0.35, glow: 1.6, rough: 0.7 }),
  };
  MATS_WIND = wind;
  return MATS;
}

// ------------------------------------------------------------------ props
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _c = new THREE.Color();

/** One prop as a plain mesh (a gallery, a hand-placed landmark). Origin at its foot. */
export function makeProp(kind, { look = 0, seed = null, size = null, quality = 'high', wind = null, tone = null, snow = 0, moss = 0, stone = null } = {}) {
  const P = PROPS.kinds[kind]; if (!P) throw new Error(`biomekit: no prop "${kind}"`);
  const g = propGeometry(kind, { look: seed ?? look, lod: lodOf(quality) });
  const mesh = new THREE.InstancedMesh(g.geometry, stone ? stoneMaterial(stone, { glow: P.material === 'glowrock', wind }) : kitMaterials({ wind })[P.material], 1);
  const s = size ? (P.sizeIs === 'scale' ? size : size / P.ref) : 1;
  mesh.setMatrixAt(0, _m.compose(_p.set(0, 0, 0), _q.identity(), _s.setScalar(s)));
  mesh.setColorAt(0, _c.set(tone || P.tone || '#ffffff'));
  g.geometry.setAttribute('aSM', new THREE.InstancedBufferAttribute(new Float32Array([snow, moss]), 2));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = kind;
  mesh.userData = { kind, look: seed ?? look, height: (P.looks?.[(seed ?? look) % 3]?.h ?? 1) * P.ref * s };
  return mesh;
}

/**
 * Many placed props, instanced: one draw per (kind, look). Quality picks the detail level; Low also halves the small
 * things nothing collides with (grass, flowers, pebbles, ground patches) — never a solid one (lessons rule 22b).
 * biomeOf(item) → the biome row (for its snow and moss); default: the item's own snow / moss (a planned rock carries its
 * set's), else its biome `b`'s. A rock with `stone` wears that painted stone (data/rocks.json; one draw per kind × look × stone).
 */
export function buildProps(items, { quality = 'medium', wind = null, biomeOf = null } = {}) {
  const lod = lodOf(quality), mats = kitMaterials({ wind }), group = new THREE.Group(); group.name = 'biome props';
  const by = new Map();
  items.forEach((it, i) => {
    const P = PROPS.kinds[it.kind]; if (!P) return;
    if (lod === 2 && !P.solid && (P.group === 'ground' || P.group === 'plants' || it.kind === 'pebble') && (i % 2)) return;
    const k = `${it.kind}|${it.look}|${it.stone || ''}`; (by.get(k) || by.set(k, []).get(k)).push(it);
  });
  let triangles = 0, count = 0;
  const geos = [];
  for (const [k, list] of by) {
    const [kind, look, stone] = k.split('|'), P = PROPS.kinds[kind];
    const g = propGeometry(kind, { look: +look, lod });
    // instanced snow/moss ride on a per-mesh copy of the attribute set (the geometry itself is shared and cached)
    const geo = g.geometry.clone(); geos.push(geo);
    const sm = new Float32Array(list.length * 2);
    const mesh = new THREE.InstancedMesh(geo, stone ? stoneMaterial(stone, { glow: P.material === 'glowrock', wind }) : mats[P.material], list.length);
    list.forEach((it, i) => {
      _qy.setFromAxisAngle(_up, it.rot || 0);
      if (it.normal && P.align !== 'upright') { _n.set(...it.normal); _q.setFromUnitVectors(_up, _n).multiply(_qy); } else _q.copy(_qy);
      mesh.setMatrixAt(i, _m.compose(_p.set(it.x, it.y, it.z), _q, _s.setScalar(it.scale)));
      mesh.setColorAt(i, _c.set(it.tone || P.tone || '#ffffff'));
      // snow and moss: biomeOf (a caller's override) wins; else the rock's own (its set's, data/rocks.json); else its biome's
      const B = biomeOf ? biomeOf(it) || {} : null, G = (B || BIOMES.biomes[it.b] || {}).ground || {};
      sm[i * 2] = B ? G.snow || 0 : it.snow ?? G.snow ?? 0; sm[i * 2 + 1] = B ? G.moss || 0 : it.moss ?? G.moss ?? 0;
    });
    geo.setAttribute('aSM', new THREE.InstancedBufferAttribute(sm, 2));
    const big = P.solid || (P.looks?.[0]?.h ?? 0) * P.ref > 1.2;
    mesh.castShadow = big; mesh.receiveShadow = true; mesh.name = k;
    mesh.computeBoundingSphere();
    group.add(mesh);
    triangles += geo.getAttribute('position').count / 3 * list.length; count += list.length;
  }
  return { group, stats: { props: count, meshes: group.children.length, triangles }, dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); } };
}

// ------------------------------------------------------------------ the ground
let GROUND_MAT = null;
/** K11: x = paint the ground under the cover (1 while a cover is drawn), y = its near layer's radius (metres). */
const GC_GROUND = { value: new THREE.Vector2(0, 20) };
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** Average luminance of a painted surface, in the same (linear) space the shader samples it in. */
function meanLum(tex) { const m = meanOf(tex); return Math.max(0.03, Math.pow(m, 2.2)); }
function groundMaterial() {
  if (GROUND_MAT) return GROUND_MAT;
  const maps = SURFACES.map((s, i) => { const t = makeSurface(s, { size: 512, seed: 5 + i }).map; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
  const cliff = makeSurface('cliff', { size: 512, seed: 9 }).map; cliff.wrapS = cliff.wrapT = THREE.RepeatWrapping;
  const uniforms = { uGcGround: GC_GROUND, uScale: { value: 0.22 }, tCliff: { value: cliff }, uMean0: { value: new THREE.Vector4(...maps.slice(0, 4).map(meanLum)) }, uMean1: { value: new THREE.Vector4(...maps.slice(4, 8).map(meanLum)) }, uBkWx: BK_WEATHER };
  maps.forEach((t, i) => { uniforms['tS' + i] = { value: t }; });
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aW0; attribute vec4 aW1; attribute vec3 aTint; attribute vec4 aGc; varying vec4 vW0; varying vec4 vW1; varying vec3 vTint; varying vec3 vGW; varying vec3 vGN; varying vec4 vGc;')
      .replace('#include <project_vertex>', 'vW0 = aW0; vW1 = aW1; vTint = aTint; vGc = aGc; vGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vW0; varying vec4 vW1; varying vec3 vTint; varying vec3 vGW; varying vec3 vGN; varying vec4 vGc; uniform vec2 uGcGround; uniform float uScale; uniform sampler2D tCliff; uniform vec4 uMean0; uniform vec4 uMean1; uniform vec4 uBkWx;\n' + PUDDLE_GLSL + GC_GROUND_GLSL + SURFACES.map((_, i) => `uniform sampler2D tS${i};`).join('\n'))
      .replace('#include <map_fragment>', `
        {
          vec2 uv = vGW.xz * uScale;
          vec3 t = texture2D(tS0, uv).rgb * vW0.x + texture2D(tS1, uv).rgb * vW0.y + texture2D(tS2, uv).rgb * vW0.z + texture2D(tS3, uv).rgb * vW0.w
                 + texture2D(tS4, uv).rgb * vW1.x + texture2D(tS5, uv).rgb * vW1.y + texture2D(tS6, uv).rgb * vW1.z + texture2D(tS7, uv).rgb * vW1.w;
          float wsum = dot(vW0, vec4(1.0)) + dot(vW1, vec4(1.0)); t /= max(0.001, wsum);
          // a far, slow second scale breaks the tiling up
          vec3 t2 = texture2D(tS2, vGW.xz * uScale * 0.13).rgb;
          float lum = dot(t, vec3(0.299, 0.587, 0.114));
          // the biome's colour, with the painted surface's light and dark (normalised by the surface's own average)
          float mean = (dot(vW0, uMean0) + dot(vW1, uMean1)) / max(0.001, wsum);
          vec3 c = vTint * mix(vec3(lum / mean), t / mean, 0.25) * (0.72 + 0.16 * dot(t2, vec3(0.333)) / uMean0.z);
          // steep ground shows rock
          vec3 n = normalize(vGN);
          vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
          vec3 rk = texture2D(tCliff, vGW.zy * uScale).rgb * b.x + texture2D(tCliff, vGW.xz * uScale).rgb * b.y + texture2D(tCliff, vGW.xy * uScale).rgb * b.z;
          // K11: under the ground cover the ground is painted in the plants' own colours and clumps (no ring where they end)
          c = mix(c, gcGroundPaint(c, vGW.xz, vGc.rgb, vGc.a * smoothstep(0.62, 0.8, n.y), uGcGround.y), uGcGround.x);
          c = mix(c, rk * 1.1, 1.0 - smoothstep(0.62, 0.8, n.y));
          // the weather (BK_WEATHER): drought browns green ground, wet darkens it, snow lies on the level parts first
          float wxG = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
          c = mix(c, vec3(dot(c, vec3(0.4, 0.5, 0.1))) * vec3(1.32, 1.05, 0.55), uBkWx.z * wxG * 0.8);
          c *= 1.0 - 0.36 * uBkWx.x * (1.0 - uBkWx.y);
          // puddles in the level spots (the Tree Kit's puddle field — the same one its wet sheet uses): dark still water
          float wxPd = tkPuddleMask(vGW.xz, uBkWx.x, smoothstep(0.9, 0.985, n.y), 0.0) * (1.0 - uBkWx.y);
          c = mix(c, c * 0.3 + vec3(0.025, 0.03, 0.04), wxPd * 0.85);
          float wxN = dot(texture2D(tS2, vGW.xz * uScale * 0.5).rgb, vec3(0.333)) / uMean0.z;
          float wxSnow = uBkWx.y * smoothstep(0.55, 0.85, n.y) * smoothstep(0.0, 0.25, uBkWx.y * 1.25 - (1.0 - wxN) * 0.35);
          c = mix(c, vec3(0.86, 0.9, 0.96) * (0.9 + 0.1 * wxN), clamp(wxSnow, 0.0, 1.0));
          diffuseColor.rgb = c;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.28, uBkWx.x * 0.8 * (1.0 - uBkWx.y));\n  roughnessFactor = mix(roughnessFactor, 0.08, tkPuddleMask(vGW.xz, uBkWx.x, 1.0, 0.0) * (1.0 - uBkWx.y));');
  };
  m.customProgramCacheKey = () => 'biomekit-ground';
  m.name = 'biomekit ground';
  GROUND_MAT = m;
  return m;
}

/**
 * The ground under a plan: a grid `size` metres across at `res` metres a square, lifted by groundAt, painted with the
 * biome's surfaces (or, with biomeAt, every biome's blended at its borders).
 */
export function makeGround({ size = 140, center = [0, 0], groundAt = () => 0, biome = null, biomeAt = null, res = 1.5, blend = 10 } = {}) {
  const n = Math.max(8, Math.round(size / res)), g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position'), cnt = pos.count;
  const w0 = new Float32Array(cnt * 4), w1 = new Float32Array(cnt * 4), tint = new Float32Array(cnt * 3), gc = new Float32Array(cnt * 4);
  const at = biomeAt || (() => biome), gcOf = new Map();
  for (let i = 0; i < cnt; i++) {
    const x = pos.getX(i) + center[0], z = pos.getZ(i) + center[1];
    pos.setXYZ(i, x, groundAt(x, z), z);
    const gb = groundBlend(at, x, z, biomeAt ? blend : 0.001);
    for (let k = 0; k < 4; k++) { w0[i * 4 + k] = gb.weights[k] || 0; w1[i * 4 + k] = gb.weights[k + 4] || 0; }
    for (let k = 0; k < 3; k++) tint[i * 3 + k] = srgbToLinear(gb.color[k]);
    // K11: the ground cover's colour (linear) and how much of it grows here — the ground is painted toward it
    const b = at(x, z);
    if (!gcOf.has(b)) { const C = coverOf(b); gcOf.set(b, [...coverColor(C.mix, C.tone).map(srgbToLinear), Math.min(1, grassOf(b).density * C.dens)]); }
    gc.set(gcOf.get(b), i * 4);
  }
  g.setAttribute('aGc', new THREE.BufferAttribute(gc, 4));
  g.setAttribute('aW0', new THREE.BufferAttribute(w0, 4)); g.setAttribute('aW1', new THREE.BufferAttribute(w1, 4)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, groundMaterial()); mesh.receiveShadow = true; mesh.name = 'biome ground';
  return mesh;
}

// ------------------------------------------------------------------ the grass field (round 2: "make ground cover dense")
/** Grass by quality: how far round the camera it grows and how thick (highdef-3d's numbers; Low = phones). */
export const GRASS_QUALITY = { high: { grass: true, grassDistance: 70, grassDensity: 1 }, medium: { grass: true, grassDistance: 50, grassDensity: 0.7 }, low: { grass: true, grassDistance: 30, grassDensity: 0.35 } };
/**
 * A dense field of grass blades — highdef-3d's grass (one instanced mesh, blades nailed to the ground, thick near the
 * camera and thinning with distance, all placed on the graphics card), grown over this kit's ground: a mask says how
 * much grows where (each biome's `grass`, blended across borders; nothing where `avoid` says — a road, a square).
 * → { mesh, count, update(centre), dispose() }; call grass.update(cameraTarget) as the view moves and tickGrass(wind, t)
 * every frame.
 */
export function makeGrass({ size = 180, center = [0, 0], groundAt = () => 0, biome = null, biomeAt = null, avoid = null, quality = 'medium', res = 1 } = {}) {
  const at = biomeAt || (() => biome);
  const dim = Math.max(32, Math.min(512, Math.round(size / res))), heights = new Float32Array(dim * dim), mask = new Uint8Array(256 * 256 * 4);
  const [cx, cz] = center, half = size / 2;
  // highdef-3d's grass reads a world centred on 0, so the field is laid out round `center` and its group moved there
  for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) heights[j * dim + i] = groundAt(cx - half + i * size / (dim - 1), cz - half + j * size / (dim - 1));
  let tall = 0, n = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const x = cx - half + i * size / 255, z = cz - half + j * size / 255, g = grassAt(at, x, z, 6), k = (j * 256 + i) * 4;
    const e = 0.6, slope = Math.min(1, Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e));
    const dens = avoid && avoid(x, z) ? 0 : g.density * Math.max(0, 1 - Math.max(0, slope - 0.45) * 2.5);
    mask[k] = Math.round(dens * 255); mask[k + 1] = Math.round((1 - g.dry * 0.5) * 255); mask[k + 2] = Math.round((1 - g.dry) * 255); mask[k + 3] = Math.round(slope * 255);
    if (dens > 0.05) { tall += g.height; n++; }
  }
  if (!n) return { mesh: null, count: 0, update() {}, dispose() {} };   // nothing grows here (ice, ash, sand): no field at all
  const tex = new THREE.DataTexture(mask, 256, 256, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const world = { size, dim, heights, heightAt: (x, z) => groundAt(x + cx, z + cz) };
  const q = GRASS_QUALITY[quality] || GRASS_QUALITY.medium;
  const g = createGrass(world, q, { mask: tex, fog: false, dryMax: 0.95 });
  if (!g.mesh) return { mesh: null, count: 0, update() {}, dispose() {} };
  g.uniforms.uBlade.value.set(0.03, n ? tall / n : 0.45);
  g.uniforms.uTipColor.value.set('#a6c865'); g.uniforms.uBaseColor.value.set('#66843f'); g.uniforms.uDryColor.value.set('#d4bb76');
  const group = new THREE.Group(); group.name = 'grass field'; group.position.set(cx, 0, cz); group.add(g.mesh);
  const base = { tip: g.uniforms.uTipColor.value.clone(), root: g.uniforms.uBaseColor.value.clone(), blade: g.uniforms.uBlade.value.y };
  return { mesh: group, count: g.count, uniforms: g.uniforms, base, update(c) { g.update({ x: c.x - cx, z: c.z - cz }); }, dispose() { g.dispose(); group.removeFromParent(); } };
}
/**
 * K11: the ground cover (js/groundcover.js) over this kit's ground — the same arguments as makeGrass, the same answer
 * shape: { mesh, count, update(cameraPosition, camera?), cover, dispose() }. Paints the kit's ground under it.
 */
export function makeCover({ size = 220, center = [0, 0], groundAt = () => 0, biome = null, biomeAt = null, avoid = null, quality = 'medium', wind = null, foliage = 1, flowers = 1, seedHeads = 1, scale = 1 } = {}) {
  const site = siteFromGround({ size, center, groundAt, biome, biomeAt, avoid, res: quality === 'low' ? 1.5 : 1, grassOf });
  if (!site.ids.some(b => grassOf(b).density > 0.01)) { site.dispose(); return { mesh: null, count: 0, update() {}, dispose() {}, clear() {} }; }
  // flowers / seedHeads (2026-12-17, Crownmarch: "the flower ground cover is noisy" from a strategy camera): the share of
  // each biome's wildflowers / pale seed heads (seed grass, cotton grass) kept (0..1); the other grasses close the gap
  const keep = k => (k.startsWith('flower_') ? flowers : k === 'grass_seed' || k === 'cotton_grass' ? seedHeads : 1);
  const rows = flowers === 1 && seedHeads === 1 ? site.rows : site.rows.map(r => ({ ...r, mix: Object.fromEntries(Object.entries(r.mix).map(([k, w]) => [k, w * keep(k)])) }));
  // scale (2026-12-22, Crownmarch R12: "grass tall around units in close-ups"): every plant's height × this
  const cover = createGroundCover({ quality, foliage, wind, rows, site, name: 'ground cover', scale });
  GC_GROUND.value.set(1, coverTiers(quality, foliage)[0].radius);
  const tM = site.uniforms.tGcM.value, G = site.uniforms.uGcGrid.value;
  return {
    mesh: cover.group, count: cover.stats.slots, cover, update(c, camera = null, player = null) { cover.update(c, camera, player); }, dispose() { cover.dispose(); GC_GROUND.value.x = 0; },
    /** Nothing grows in this rectangle any more (a road or a building laid down after the cover was made). */
    clear(x0, z0, x1, z1) {
      const d = tM.image.data, dim = G.w, i0 = Math.max(0, Math.floor((x0 - G.x) / G.z)), i1 = Math.min(dim - 1, Math.ceil((x1 - G.x) / G.z)), j0 = Math.max(0, Math.floor((z0 - G.y) / G.z)), j1 = Math.min(dim - 1, Math.ceil((z1 - G.y) / G.z));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) d[(j * dim + i) * 4] = 0;
      tM.needsUpdate = true;
    },
  };
}
const DRY_TIP = new THREE.Color('#d8c27c'), DRY_ROOT = new THREE.Color('#9a8448'), SNOW_TIP = new THREE.Color('#e9eff7'), SNOW_ROOT = new THREE.Color('#aab6c4');
/**
 * The weather on a built biome (buildBiome's group; null = only the shared uniform): { wet, snow, dry } 0..1 on the
 * ground, rocks and props (BK_WEATHER), and the grass field's colours and height (snow buries it: height 0..1).
 * Numbers only — nothing is rebuilt.
 */
export function setBiomeWeather(group, { wet = 0, snow = 0, dry = 0, height = 1 - 0.75 * snow } = {}) {
  BK_WEATHER.value.set(wet, snow, dry, 0);
  const f = group?.userData?.grass;
  if (f?.uniforms && f.base) {
    const U = f.uniforms;
    U.uTipColor.value.copy(f.base.tip).lerp(DRY_TIP, dry * 0.85).lerp(SNOW_TIP, snow * 0.8).multiplyScalar(1 - 0.22 * wet);
    U.uBaseColor.value.copy(f.base.root).lerp(DRY_ROOT, dry * 0.8).lerp(SNOW_ROOT, snow * 0.6).multiplyScalar(1 - 0.25 * wet);
    U.uBlade.value.y = f.base.blade * Math.max(0.05, height);
    f.mesh.visible = height > 0.08;
  }
}
/** Drive the grass with the Tree Kit's ONE wind (direction and strength) and the frame clock. */
export function tickGrass(wind, t) {
  HD_SHARED.uTime.value = t;
  if (wind?.state) { HD_SHARED.uWindDir.value.set(wind.state.dirX, 0, wind.state.dirZ); HD_SHARED.uWindStrength.value = 0.35 + wind.state.strength * 1.6; }
}

// ------------------------------------------------------------------ a whole biome (or region)
/** The season a biome is drawn in: its own planting's (our mix) or its Tree Kit biome's. */
function seasonOfBiome(id) { const B = BIOMES.biomes[id]; if (!B) return null; return typeof B.trees === 'object' ? B.trees.season : TK_BIOMES.biomes[B.trees]?.season; }
/**
 * Draw a plan (planBiome or planRegion): trees and deadwood through the Tree Kit, leaf piles, rocks, props and,
 * unless ground: false, the painted ground. → THREE.Group, userData = { stats, dispose() }.
 */
export async function buildBiome(plan, { quality = 'medium', wind = null, groundAt = () => 0, ground = true, grass = ground, cover = true, coverQuality = null, biomeAt = null, avoid = null, groundSize = null, res = null, foliage = 1 } = {}) {
  await loadKitTextures();   // the painted stones and moss, so the first frame already wears them
  const group = new THREE.Group(); group.name = 'biome ' + (plan.id || 'region');
  const lod = lodOf(quality), parts = [];
  // one forest draw per season: a region keeps each biome's own season (a fey glade in spring beside an autumn wood)
  const bySeason = new Map(), seasonOf = it => (plan.bounds ? seasonOfBiome(it.b) : null) || plan.season || 'summer';
  for (const it of [...plan.trees, ...plan.shrubs, ...plan.deadwood]) { const k = seasonOf(it); (bySeason.get(k) || bySeason.set(k, []).get(k)).push(it); }
  for (const [season, list] of bySeason) { const f = await makeForest(list, { quality: ['high', 'medium', 'low'][lod], wind, season }); group.add(f.group); parts.push(f); }
  const piles = new Map(); for (const p of plan.piles || []) { const k = seasonOf(p); (piles.get(k) || piles.set(k, []).get(k)).push(p); }
  for (const [season, list] of piles) { const p = await makeLeafPiles(list, { season, quality: ['high', 'medium', 'low'][lod], wind }); group.add(p.group); parts.push(p); }
  const props = buildProps([...plan.rocks, ...plan.props], { quality, wind });
  group.add(props.group); parts.push(props);
  let gmesh = null;
  if (ground) {
    const size = groundSize || (plan.bounds ? Math.max(plan.bounds[2] - plan.bounds[0], plan.bounds[3] - plan.bounds[1]) : plan.size) + 40;
    const center = plan.bounds ? [(plan.bounds[0] + plan.bounds[2]) / 2, (plan.bounds[1] + plan.bounds[3]) / 2] : plan.center || [0, 0];
    gmesh = makeGround({ size, center, groundAt, biome: plan.id, biomeAt, res: res || [1.2, 1.6, 2.4][lod] });
    group.add(gmesh);
  }
  let field = null;
  if (grass) {
    const size = Math.min(420, groundSize || (plan.bounds ? Math.max(plan.bounds[2] - plan.bounds[0], plan.bounds[3] - plan.bounds[1]) : plan.size) + 40);
    const center = plan.bounds ? [(plan.bounds[0] + plan.bounds[2]) / 2, (plan.bounds[1] + plan.bounds[3]) / 2] : plan.center || [0, 0];
    const q = ['high', 'medium', 'low'][lod];
    GC_GROUND.value.x = 0;
    field = cover ? makeCover({ size, center, groundAt, biome: plan.id, biomeAt, avoid, quality: coverQuality || q, wind, foliage }) : makeGrass({ size, center, groundAt, biome: plan.id, biomeAt, avoid, quality: q });
    if (field.mesh) group.add(field.mesh);
  }
  const stats = { trees: plan.trees.length, shrubs: plan.shrubs.length, deadwood: plan.deadwood.length, rocks: plan.rocks.length, props: plan.props.length,
    meshes: parts.reduce((s, p) => s + (p.stats?.meshes || 0), 0) + (gmesh ? 1 : 0), triangles: Math.round(parts.reduce((s, p) => s + (p.stats?.triangles || 0), 0)) };
  if (field) { stats.grassBlades = field.count || 0; if (field.cover) stats.cover = field.cover.stats; }
  group.userData = { stats, grass: field, dispose() { for (const p of parts) p.dispose(); field?.dispose(); if (gmesh) { gmesh.geometry.dispose(); gmesh.removeFromParent(); } group.removeFromParent(); } };
  return group;
}

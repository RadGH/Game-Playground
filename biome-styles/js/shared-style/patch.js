// Biome Styles — changing how every material in a built biome lights itself, without touching the kits.
//
// The Biome Kit, the Tree Kit and highdef-3d's grass all draw with three.js's own Standard / Lambert materials and
// rewrite their shaders in `onBeforeCompile`. A style that needs to change the LIGHTING (cel bands, flat faces, PS1
// wobble, rim light) wraps that: the kit's own rewrite runs first, then the style's. The kits never know.
//
//   applyStyle(root, patch)   every mesh material under root gets `patch` (or none: the kit's own look)
//   patch = { key, compile(shader, rec), setup(material, rec), undo(material, rec), uniforms }
//   rec   = { cls: 'ground' | 'grass' | 'leaf' | 'prop' | 'bark' | 'actor' | 'animal' | 'other', u: per-material uniforms }
//
// Every patched material also writes an "ink weight" into the picture's alpha: how strongly the outline passes may
// draw a line where this thing is in front (grass 0 — no noise in the lawn — leaves a little, rocks and trunks fully).
// A style switch recompiles the shaders once (a deliberate action, not mid-play: lessons rule 29).
import * as THREE from 'three';

export const INK = Object.freeze({ ground: 0.55, grass: 0, leaf: 0.4, prop: 1, bark: 1, other: 1, actor: 1, animal: 0.9 });
const REC = new WeakMap();

/** What kind of thing a material draws — read from names the kits already give. */
export function classify(mesh, mat) {
  // the ranger and the animals are tagged by the page (userData.bsKind on their root): drawn as characters
  for (let o = mesh; o; o = o.parent) if (o.userData?.bsKind) return o.userData.bsKind;
  if (mat.name === 'biomekit ground') return 'ground';
  for (let o = mesh; o; o = o.parent) if (o.name === 'grass field') return 'grass';
  if (mat.alphaTest > 0 && mat.side === THREE.DoubleSide) return 'leaf';
  if (mat.name?.startsWith('biomekit')) return 'prop';
  if (mat.map && mat.vertexColors) return 'bark';
  return 'other';
}

const isKitMaterial = m => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) && !m.userData?.bsSkip;

function record(mesh, m) {
  let r = REC.get(m);
  if (r) return r;
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  const ownObc = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null;
  const cls = classify(mesh, m);
  r = {
    cls, obc: ownObc, flat: m.flatShading, cur: null,
    baseKey: ownKey ? () => ownKey.call(m) : () => (ownObc ? ownObc.toString().length + ':' + ownObc.toString().slice(0, 200) : 'plain'),
    u: { uInk: { value: INK[cls] ?? 1 } },
    saved: {},
  };
  REC.set(m, r);
  return r;
}

/** Every material under root (each once), with its record. */
export function materialsOf(root) {
  const out = new Map();
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (isKitMaterial(m) && !out.has(m)) out.set(m, record(o, m));
  });
  return out;
}

/** The base every style shares: the ink weight in alpha. */
function base(sh, rec) {
  Object.assign(sh.uniforms, rec.u);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uInk;')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = uInk;');
}

let current = null;
/** Put `patch` (or the kit's own look with null) on every material under root. Safe to call again after a rebuild. */
export function applyStyle(root, patch) {
  for (const [m, rec] of materialsOf(root)) {
    const key = patch ? patch.key : 'none';
    if (rec.cur === key) continue;
    if (rec.patch && rec.patch !== patch) rec.patch.undo?.(m, rec);
    rec.cur = key; rec.patch = patch;
    m.onBeforeCompile = function (sh, r) {
      if (rec.obc) rec.obc.call(this, sh, r);
      base(sh, rec);
      if (patch) { if (patch.uniforms) Object.assign(sh.uniforms, patch.uniforms); patch.compile?.(sh, rec, m); }
    };
    m.customProgramCacheKey = () => rec.baseKey() + '|bs:' + key + ':' + rec.cls;
    m.flatShading = rec.flat;
    if (patch) patch.setup?.(m, rec);
    m.needsUpdate = true;
  }
  current = patch;
}
export const currentPatch = () => current;

// ------------------------------------------------------------------ helpers styles use inside compile()
export const inject = {
  fragPars: (sh, code) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + code); },
  vertPars: (sh, code) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + code); },
  /** after lighting, before the colour is written: `outgoingLight`, `diffuseColor`, `totalEmissiveRadiance` exist */
  beforeOpaque: (sh, code) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', code + '\n#include <opaque_fragment>'); },
  afterProject: (sh, code) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + code); },
  /** at the very end of the vertex main(): after every kit's own changes to gl_Position and the varyings */
  vertEnd: (sh, code) => { const i = sh.vertexShader.lastIndexOf('}'); sh.vertexShader = sh.vertexShader.slice(0, i) + code + '\n' + sh.vertexShader.slice(i); },
  /** resolve a chunk in place so its text can be edited */
  chunk: (sh, stage, name, edit) => {
    const k = stage === 'v' ? 'vertexShader' : 'fragmentShader';
    sh[k] = sh[k].replace(`#include <${name}>`, edit(THREE.ShaderChunk[name]));
  },
};

/** Shared GLSL: luminance, and the light a fragment received relative to its own colour (0 = black … 1 = full sun). */
export const GLSL_LIGHT = /* glsl */`
  float bsLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  float bsLightOf(vec3 lit, vec3 albedo, float ref) { return bsLum(lit) / max(bsLum(max(albedo, vec3(0.002))), 1e-4) / ref; }`;

/** Texture filters a style swaps (PS1 nearest) — saved per texture and put back. */
const TEX = new WeakMap();
export function setNearest(m, on) {
  for (const k of ['map', 'emissiveMap']) {
    const t = m[k]; if (!t) continue;
    if (on) { if (!TEX.has(t)) TEX.set(t, [t.magFilter, t.minFilter]); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter; }
    else if (TEX.has(t)) { [t.magFilter, t.minFilter] = TEX.get(t); }
    t.needsUpdate = true;
  }
}

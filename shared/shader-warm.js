// Build a three.js object's shaders BEFORE it is drawn (Oathwild lag reports #245 / #261, 2026-12-02/03: 3-9 s frozen
// each time a new material showed up mid-play — a Windows graphics driver builds a shader in one long stop).
// For any game or kit on the vendored three.js (r186). It covers the three things a plain renderer.compile() misses:
//   * the render target: a scene drawn through post effects (EffectComposer) is drawn into a render target, and three.js
//     builds a DIFFERENT shader there (no tone mapping, linear colour) than for the screen. compile() with no target set
//     builds only the screen one, so the real frame built the other one anyway. `into` says which one(s) to build.
//   * the shadow pass: every shadow-casting mesh gets a depth shader (its customDepthMaterial, or three's own depth
//     material in its skinned / instanced / morphed form) the first time the sun's shadow map is drawn with it.
//   * waiting: KHR_parallel_shader_compile builds them off to the side; the promise resolves when they are all ready
//     (or after `timeout` ms — a driver that never says "ready" still lets the caller go on).
//
//   import { warmShaders } from '<…>/shared/shader-warm.js';
//   await warmShaders(renderer, group, { camera, scene, into: ['target'] });     // before scene.add(group) / visible = true
//   into: 'screen' (drawn straight to the canvas), 'target' (drawn into a render target: post effects, a mirror), or both
//   hidden: true also builds what is hidden inside `object` right now (pooled spell pieces, a hidden body): three.js
//   compiles only visible objects, so a pool shown only when used was built at its first use (Oathwild report #293:
//   Cleave's Spell Kit pieces, 4.9-5.5 s frozen on a Windows driver). They are shown for the compile and hidden again.
//   → { materials, depth, ms }   (counts: what was prepared; ms the time it took)
import * as THREE from 'three';

let rt1 = null;                    // a 1×1 stand-in render target: what matters to the shader is only that there is one
// three's own shadow depth material as the shadow map sets it up for a material (WebGLShadowMap getDepthMaterial, PCF):
// the side flipped, the colour / alpha map and alpha test carried over. Programs are shared by their key, so a stand-in
// with the same settings builds the very program the shadow pass will ask for.
const FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const depthMats = new Map();
function depthFor(m) {
  const cut = m.alphaTest > 0 || m.alphaToCoverage === true;
  const side = m.shadowSide != null ? m.shadowSide : FLIP[m.side];
  const k = `${cut && m.map ? 1 : 0}|${cut && m.alphaMap ? 1 : 0}|${cut ? 1 : 0}|${side}|${m.displacementMap && m.displacementScale !== 0 ? 1 : 0}`;
  let d = depthMats.get(k);
  // (plain depth packing, as the vendored three.js r186 shadow map makes its own: the RGBA-packed one of older three
  // versions was another program, so no shadow program was ever warmed — Oathwild report #292, 2026-12-10)
  if (!d) { d = new THREE.MeshDepthMaterial(); depthMats.set(k, d); }
  d.side = side; d.alphaTest = m.alphaToCoverage === true ? 0.5 : m.alphaTest; d.map = cut ? m.map : null; d.alphaMap = cut ? m.alphaMap : null;
  d.displacementMap = m.displacementScale !== 0 ? m.displacementMap : null; d.displacementScale = m.displacementScale; d.displacementBias = m.displacementBias;
  return d;
}

/**
 * An object's own depth material as the shadow map sets it up before every use (WebGLShadowMap getDepthMaterial): it
 * takes the drawn material's side (flipped), cut-out and pictures. Warmed without them it was another program — Tree
 * Kit's swaying leaves built 10 shadow programs at the first frame on High (Oathwild report #292, 2026-12-10). The
 * shadow pass sets the very same fields each frame, so setting them here changes nothing that is drawn.
 */
function asShadow(d, m) {
  d.side = m.shadowSide != null ? m.shadowSide : FLIP[m.side];
  d.alphaMap = m.alphaMap; d.alphaTest = m.alphaToCoverage === true ? 0.5 : m.alphaTest; d.map = m.map;
  d.displacementMap = m.displacementMap; d.displacementScale = m.displacementScale; d.displacementBias = m.displacementBias;
  return d;
}

/** The sun's (any shadow-casting directional / spot light's) shadow camera, or null when nothing casts shadows. */
function shadowCamera(scene) {
  let cam = null;
  scene?.traverse(o => { if (!cam && o.isLight && o.castShadow && o.shadow?.camera && !o.isPointLight) cam = o.shadow.camera; });
  return cam;
}

export async function warmShaders(renderer, object, { camera, scene = null, into = ['target'], shadows = true, timeout = 5000, hidden = false } = {}) {
  const t0 = performance.now();
  if (!renderer?.compile || !object || !camera) return { materials: 0, depth: 0, ms: 0 };
  const shown = [];
  if (hidden) object.traverse(o => { if (!o.visible) { o.visible = true; shown.push(o); } });
  try { return await warmNow(renderer, object, { camera, scene, into, shadows, timeout, t0, shown }); }
  finally { for (const o of shown) o.visible = false; }
}
async function warmNow(renderer, object, { camera, scene, into, shadows, timeout, t0, shown }) {
  const target = scene || object;
  const prev = renderer.getRenderTarget();
  const all = new Set();
  const wants = Array.isArray(into) ? into : [into];
  try {
    for (const w of wants) {
      if (w === 'target') { rt1 = rt1 || new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.setRenderTarget(rt1); }
      else renderer.setRenderTarget(null);
      for (const m of renderer.compile(object, camera, target)) all.add(m);
    }
    // the shadow pass: swap each caster's material for the one the shadow map will use, compile, put it back
    let depth = 0;
    const cam = shadows && renderer.shadowMap?.enabled ? shadowCamera(scene) : null;
    if (cam) {
      const swapped = [];
      object.traverse(o => {
        if (!(o.isMesh || o.isPoints || o.isLine) || !o.material) return;
        if (!o.castShadow) { swapped.push([o, o.material]); o.material = null; return; }
        const own = Array.isArray(o.material) ? o.material[0] : o.material;
        swapped.push([o, o.material]);
        o.material = o.customDepthMaterial ? asShadow(o.customDepthMaterial, own) : depthFor(own);
      });
      // the shadow map draws each caster with NO scene (WebGLShadowMap: renderBufferDirect(…, null, …)), so no fog —
      // and fog is part of a program's key even for a depth material. Warmed with the world's fog, not one of these
      // programs was the one the shadow pass asked for: every caster built its own at first sight (Oathwild #292).
      const fog = target.fog; if (target.isScene) target.fog = null;
      try {
        rt1 = rt1 || new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
        renderer.setRenderTarget(rt1);
        // (with the real scene as the target: a program's key counts the scene's lights even for a depth material;
        // depth materials take no fog or environment, so the scene adds nothing else)
        for (const m of renderer.compile(object, cam, target)) { all.add(m); depth++; }
      } finally { for (const [o, m] of swapped) o.material = m; if (target.isScene) target.fog = fog; }
    }
    renderer.setRenderTarget(prev);
    for (const o of shown) o.visible = false; shown.length = 0;   // hidden again before any frame draws
    await ready(renderer, all, timeout);
    return { materials: all.size, depth, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    renderer.setRenderTarget(prev);
    console.warn('shader warm-up', e?.message || e);       // a warm-up only: never stops the caller
    return { materials: all.size, depth: 0, ms: Math.round(performance.now() - t0) };
  }
}

/** Wait until every material's program says it is built (KHR_parallel_shader_compile), at most `timeout` ms. */
function ready(renderer, materials, timeout) {
  if (!renderer.extensions?.get?.('KHR_parallel_shader_compile')) return Promise.resolve();   // (no way to ask: built at first use)
  const left = new Set(materials);
  const end = performance.now() + timeout;
  return new Promise(res => {
    const check = () => {
      for (const m of left) {
        const p = renderer.properties.get(m)?.currentProgram;
        if (!p || p.isReady()) left.delete(m);
      }
      if (!left.size || performance.now() > end) return res();
      setTimeout(check, 16);
    };
    check();
  });
}

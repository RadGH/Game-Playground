// Shared style module — drawing the scene into a target and the cel-band material patch (pixel art and Biome Styles'
// cel / toon both use it). Moved here from biome-styles/js/styles/common.js on 2026-12-01 (Larkfield round 0, step 0.4)
// so a game can import the pixel-art pass without the rest of the Biome Styles page. Biome Styles re-exports these from
// js/styles/common.js, so there is still exactly one BAND_UNIFORMS object.
import * as THREE from 'three';
import { inject, GLSL_LIGHT } from './patch.js';
import { GLSL_BAND } from './maths.js';

/**
 * Sky then world into `target` (null = the screen). The sky is drawn with the perspective camera even when the style
 * looks through an orthographic one, so a flat view still has a painted sky. Records draw calls and triangles.
 * ctx = { renderer, W: { skyScene, scene }, cam, pcam, P: Post, cost: { calls, triangles } }
 */
export function drawScene(ctx, target) {
  const { renderer: r, W, cam, pcam, P } = ctx;
  r.setRenderTarget(target);
  r.setClearColor(0x000000, 0); r.clear();
  r.info.reset();
  r.render(W.skyScene, pcam);
  r.render(W.scene, cam);
  ctx.cost.calls += r.info.render.calls; ctx.cost.triangles += r.info.render.triangles;
  P.U.uNear.value = cam.near; P.U.uFar.value = cam.far; P.U.uOrtho.value = cam.isOrthographicCamera ? 1 : 0;
}

/** The scene target most styles draw into: linear light, a readable depth picture, edge smoothing where it helps. */
export const sceneTarget = (ctx, { samples = 4, scale = ctx.scale, nearest = false, w = 0, h = 0 } = {}) =>
  ctx.P.target('scene', { scale, samples, depth: true, nearest, w, h });

/** Light in flat bands (cel / toon): the light a fragment got, relative to its own colour, rounded to steps. */
export const BAND_UNIFORMS = {
  uBands: { value: 3 }, uSoft: { value: 0.05 }, uLitRef: { value: 1 }, uMinL: { value: 0.42 },
  uShadeTint: { value: new THREE.Color(0.78, 0.82, 1.0) }, uLitTint: { value: new THREE.Color(1.03, 1.0, 0.95) },
};
export function bandPatch(key) {
  return {
    key: 'band-' + key, uniforms: BAND_UNIFORMS,
    compile(sh, rec) {
      inject.fragPars(sh, GLSL_LIGHT + GLSL_BAND + 'uniform float uBands; uniform float uSoft; uniform float uLitRef; uniform float uMinL; uniform vec3 uShadeTint; uniform vec3 uLitTint;');
      // grass blades are many thin lit cards: two steps only, so the lawn reads as one soft shape
      inject.beforeOpaque(sh, /* glsl */`
        {
          vec3 bsAlb = max(diffuseColor.rgb, vec3(0.002));
          float bsL = bsLightOf(outgoingLight - totalEmissiveRadiance, bsAlb, uLitRef);
          float bsB = bsBand(bsL * 1.08, ${rec.cls === 'grass' ? 'min(uBands, 2.0)' : 'uBands'}, ${rec.cls === 'grass' ? 'max(uSoft, 0.18)' : 'uSoft'});
          outgoingLight = bsAlb * uLitRef * mix(uMinL, 1.0, bsB) * mix(uShadeTint, uLitTint, bsB) + totalEmissiveRadiance;
        }`);
    },
  };
}

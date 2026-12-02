// Biome Styles — what every style shares: drawing the sky + biome into a target (and counting what that cost), the
// cel-band material patch (cel and pixel art both use it), and a plain grade-to-screen pass.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { inject } from '../shared-style/patch.js';
// drawScene, sceneTarget, BAND_UNIFORMS and bandPatch live in the shared style module (moved 2026-12-01 for Larkfield)
export { drawScene, sceneTarget, BAND_UNIFORMS, bandPatch } from '../shared-style/band.js';

/** Linear light → filmic curve → sRGB, straight to the screen (the kit's own look, for "Plain"). */
export const GRADE_FRAG = /* glsl */`
  uniform float uSat;
  void main() {
    vec3 c = grade(safe(texture2D(tColor, vUv).rgb));
    float l = lumOf(c); c = clamp(mix(vec3(l), c, uSat), 0.0, 1.0);
    gl_FragColor = vec4(c, 1.0);
  }`;

// ------------------------------------------------------------------ light extras: rim light, shade lift, glow (storybook, moonlit)
/** Rim light (strongest when the sun is behind the thing), a warm lift in the shade, and a glow multiplier per kind. */
export function rimPatch(key, U) {
  return {
    key: 'rim-' + key, uniforms: U,
    compile(sh, rec) {
      inject.fragPars(sh, 'uniform float uRim; uniform vec3 uRimCol; uniform vec3 uLift; uniform float uGlowK; uniform float uLeafGlow;');
      const k = rec.cls === 'grass' ? '0.3' : rec.cls === 'leaf' ? '0.7' : rec.cls === 'ground' ? '0.25' : '1.0';
      const glow = rec.cls === 'leaf' || rec.cls === 'bark' ? 'uLeafGlow' : rec.cls === 'prop' ? 'uGlowK' : '1.0';
      inject.beforeOpaque(sh, /* glsl */`
        {
          outgoingLight += totalEmissiveRadiance * (${glow} - 1.0);
          // abs(): some kit models (the mushrooms) face their normals inward; a rim is about the edge, not the side
          float bsNdv = clamp(abs(dot(normalize(geometryNormal), normalize(geometryViewDir))), 0.0, 1.0);
          float bsRim = pow(1.0 - bsNdv, 3.0);
          float bsBack = 1.0;
          #if NUM_DIR_LIGHTS > 0
            bsBack = 0.35 + 0.65 * clamp(dot(-normalize(geometryViewDir), directionalLights[0].direction), 0.0, 1.0);
          #endif
          outgoingLight += max(diffuseColor.rgb, vec3(0.04)) * uRimCol * bsRim * bsBack * uRim * ${k} + diffuseColor.rgb * uLift;
        }`);
    },
  };
}

// ------------------------------------------------------------------ bloom (three.js's UnrealBloomPass), behind a clean-up pass
// Lessons rule 87: one bad pixel never reaches a blur — NaN / infinite pixels go black and HDR is capped first.
const SAFE_FRAG = /* glsl */`void main() { vec4 s = texture2D(tColor, vUv); gl_FragColor = vec4(safe(s.rgb), s.a); }`;
let safeMat = null, bloomPass = null, bloomSize = '';
/** scene target → a clean HDR copy with bloom added; returns that copy (its depth is still the scene target's). */
export function bloomed(ctx, src, { strength, radius, threshold }) {
  const { P } = ctx;
  const clean = P.target('clean', { scale: ctx.scale });
  safeMat ||= P.pass(SAFE_FRAG);
  P.from(src); P.draw(safeMat, clean);
  if (strength > 0) {
    bloomPass ||= new UnrealBloomPass(new THREE.Vector2(clean.width, clean.height), strength, radius, threshold);
    if (bloomSize !== clean.width + 'x' + clean.height) { bloomSize = clean.width + 'x' + clean.height; bloomPass.setSize(clean.width, clean.height); }
    bloomPass.strength = strength; bloomPass.radius = radius; bloomPass.threshold = threshold;
    bloomPass.render(ctx.renderer, null, clean, 0, false);
    P.passes += 12;
  }
  return clean;
}

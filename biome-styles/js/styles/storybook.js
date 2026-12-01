// Storybook — a soft, warm, hand-painted picture-book day: a golden low sun, a painted sky with drifting clouds, soft
// (not black) shadows, a warm lift in the shade, a rim of light round everything the sun is behind, a gentle bloom
// only on what is brighter than the sky (lessons rule 75: never a veil), warm grading with a soft S-curve, a slight
// vignette and a faint canvas tooth. Saturation is raised, never lowered.
import * as THREE from 'three';
import { drawScene, sceneTarget, rimPatch, bloomed } from './common.js';

const U = { uRim: { value: 0.6 }, uRimCol: { value: new THREE.Color(1.6, 1.25, 0.8) }, uLift: { value: new THREE.Color(0.05, 0.035, 0.02) }, uGlowK: { value: 0.55 }, uLeafGlow: { value: 1 } };
const WARM = { cool: [0.98, 1.0, 1.04], warm: [1.05, 1.0, 0.92], golden: [1.1, 1.0, 0.84] };
const FRAG = /* glsl */`
  uniform sampler2D tDepthS; uniform vec3 uWarm; uniform float uVig; uniform float uPx;
  void main() {
    vec3 c = grade(texture2D(tColor, vUv).rgb);
    c *= uWarm;
    // a soft S-curve (a little more contrast in the middle) and a saturation lift
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
    float l = lumOf(c); c = mix(vec3(l), c, 1.14);
    // faint canvas tooth
    vec2 fc = gl_FragCoord.xy / uPx;
    c *= 1.0 + (vnoise(fc * 0.7) - 0.5) * 0.035;
    // vignette: darker and a touch warmer at the corners
    vec2 q = vUv - 0.5; float v = smoothstep(0.38, 0.85, length(q * vec2(1.0, 0.85)));
    c *= mix(vec3(1.0), vec3(0.78, 0.7, 0.66), v * uVig);
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

let mat = null;
export default {
  id: 'storybook', label: 'Storybook', cost: 'medium', quality: 'medium', phoneScale: 0.8,
  about: 'A warm picture-book day: golden low sun, painted sky and clouds, soft shadows, a rim of light round leaves and stones, a gentle glow, a slight vignette.',
  suits: 'Cosy adventures and life sims, family games, fairy-tale RPGs, title and menu scenes.',
  knobs: [
    { id: 'bloom', label: 'Glow', options: [[0, 'Off'], [0.12, 'Soft'], [0.3, 'Glowing']], def: 0.12 },
    { id: 'warm', label: 'Warmth', options: [['cool', 'Cool'], ['warm', 'Warm'], ['golden', 'Golden']], def: 'warm' },
    { id: 'rim', label: 'Rim light', options: [[0, 'Off'], [0.6, 'Soft'], [1.3, 'Strong']], def: 0.6 },
    { id: 'vig', label: 'Vignette', options: [[0, 'Off'], [0.6, 'Soft'], [1.2, 'Strong']], def: 0.6 },
  ],
  mood: () => ({ top: '#5d93d4', sky: '#d9e2dc', fog: '#d6d6bf', cloudC: '#fff6e6', hemi: 1.45, hemiSky: '#ffeccc', ground: '#5d4a2c', sun: 2.9, sunC: '#ffd7a0', sunDir: [0.55, 0.42, 0.2], clouds: 0.9, shadow: 0.72, near: 160, far: 640, sunGlow: 1.3 }),
  patch: () => rimPatch('story', U),
  frame(ctx) {
    const k = ctx.knobs;
    U.uRim.value = +k.rim;
    const s = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, s);
    // bloom only above the sky's brightness (the horizon is ~0.85 in linear light)
    const b = bloomed(ctx, s, { strength: +k.bloom, radius: 0.3, threshold: 1.1 });
    mat ||= ctx.P.pass(FRAG, { tDepthS: { value: null }, uWarm: { value: new THREE.Vector3() }, uVig: { value: 0.6 }, uPx: { value: 1 } });
    mat.uniforms.uWarm.value.set(...WARM[k.warm]); mat.uniforms.uVig.value = +k.vig; mat.uniforms.uPx.value = ctx.dpr;
    ctx.P.from(b); ctx.P.draw(mat, null);
  },
};

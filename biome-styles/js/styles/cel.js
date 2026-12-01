// Cel / toon — every material's light rounded into 2-4 flat bands (cool in the shade, warm in the sun), then ink lines
// found from the depth picture: silhouettes always, creases if asked. Grass never gets lines (its ink weight is 0), so
// the lawn stays a calm shape instead of a scribble.
import { drawScene, sceneTarget, bandPatch, BAND_UNIFORMS } from './common.js';

const FRAG = /* glsl */`
  uniform float uLineW; uniform float uDetail; uniform float uSat;
  void main() {
    vec3 c = grade(safe(texture2D(tColor, vUv).rgb));
    float l = lumOf(c); c = clamp(mix(vec3(l), c, uSat), 0.0, 1.0);
    float e = uLineW > 0.0 ? inkEdge(vUv, uLineW, uDetail, vec2(70.0, 190.0)) : 0.0;
    vec3 ink = c * vec3(0.16, 0.15, 0.2);            // ink takes a little of the colour under it: softer than black
    gl_FragColor = vec4(mix(c, ink, e), 1.0);
  }`;
const SHADES = { cool: [[0.74, 0.8, 1.0], [1.03, 1.0, 0.94]], warm: [[0.95, 0.78, 0.74], [1.04, 1.0, 0.9]], neutral: [[0.86, 0.86, 0.86], [1, 1, 1]] };

let mat = null;
export default {
  id: 'cel', label: 'Cel / toon', cost: 'light', quality: 'medium',
  about: 'Light in flat bands, cool shade and warm sun, with ink outlines round every rock, trunk and hill. Grass stays line-free so the ground reads calm.',
  suits: 'Cartoon action adventures, co-op dungeon crawlers, bright open worlds, anything for younger players.',
  knobs: [
    { id: 'bands', label: 'Light steps', options: [[2, 'Two'], [3, 'Three'], [4, 'Four']], def: 3 },
    { id: 'line', label: 'Outline', options: [[0, 'None'], [1, 'Thin'], [2, 'Medium'], [3, 'Bold']], def: 2 },
    { id: 'detail', label: 'Inner lines', options: [[0, 'None'], [0.6, 'Some'], [1.2, 'Many']], def: 0.6 },
    { id: 'shade', label: 'Shade colour', options: [['cool', 'Cool'], ['warm', 'Warm'], ['neutral', 'Grey']], def: 'cool' },
  ],
  patch: () => bandPatch('cel'),
  frame(ctx) {
    const k = ctx.knobs, B = BAND_UNIFORMS;
    B.uBands.value = +k.bands; B.uSoft.value = 0.04; B.uMinL.value = +k.bands === 2 ? 0.5 : 0.4; B.uLitRef.value = ctx.W.litRef();
    B.uShadeTint.value.setRGB(...SHADES[k.shade][0]); B.uLitTint.value.setRGB(...SHADES[k.shade][1]);
    const t = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, t);
    mat ||= ctx.P.pass(FRAG, { uLineW: { value: 1 }, uDetail: { value: 0.6 }, uSat: { value: 1.12 } });
    mat.uniforms.uLineW.value = +k.line * ctx.px; mat.uniforms.uDetail.value = +k.detail;
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
};

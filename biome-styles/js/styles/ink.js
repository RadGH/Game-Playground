// Ink & wash — a pen-and-ink sketchbook page: cream paper with its grain and fibres, a thin wash of the scene's colour
// (desaturated, pooling in blotches), pen hatching that thickens as the light falls (one direction in half light,
// crossed in shade, a third set in deep shadow), and ink lines round every shape — steady, or sketchy (drawn twice,
// a little off). The hatching is laid on the page, not the land: it slides a little when the view turns, like a
// drawing would if you redrew it.
import { drawScene, sceneTarget } from './common.js';

const FRAG = /* glsl */`
  uniform float uSpace; uniform float uWash; uniform float uPaper; uniform float uWobble; uniform float uLineW; uniform float uPx;
  float hatch(vec2 p, float ang, float sp, float w) {
    vec2 d = vec2(cos(ang), sin(ang));
    float v = dot(p, d) / sp;
    float f = abs(fract(v) - 0.5);
    float aa = 0.6 / sp;
    return 1.0 - smoothstep(w, w + aa, 0.5 - f);   // 1 on a line, 0 between lines
  }
  void main() {
    vec2 fc = gl_FragCoord.xy / uPx;               // page coordinates in CSS pixels (same look on every screen)
    vec3 lin = safe(texture2D(tColor, vUv).rgb);
    vec3 c = grade(lin);
    float t = lumOf(c);
    bool sky = isSky(vUv);
    // the paper: warm cream, a slow mottle, fine grain and a few long fibres
    float grain = fbm(fc * 0.35) - 0.5, mott = fbm(fc * 0.006 + 3.0) - 0.5;
    float fibre = smoothstep(0.78, 0.95, vnoise(vec2(fc.x * 0.012 + fc.y * 0.004, fc.y * 0.6)));
    vec3 paper = vec3(0.965, 0.945, 0.9) * (1.0 + uPaper * (grain * 0.09 + mott * 0.07 - fibre * 0.025));
    // the wash: the scene's colour, half its saturation, lifted, laid on in blotches that pool darker at their edges
    float blot = fbm(fc * 0.0045 + vec2(7.0, 2.0));
    vec3 wc = mix(vec3(t), c, 0.55);
    float pool = smoothstep(0.42, 0.5, blot) - smoothstep(0.5, 0.62, blot);
    vec3 washed = paper * mix(vec3(1.0), min(wc * 1.32 + 0.06, vec3(1.0)), uWash * (0.72 + 0.28 * smoothstep(0.3, 0.7, blot)));
    washed *= 1.0 - pool * 0.08 * uWash;
    // pencil hatching by light level; wobbly lines when sketchy
    vec2 hp = fc + (vec2(vnoise(fc * 0.05), vnoise(fc * 0.05 + 9.0)) - 0.5) * uWobble * 5.0;
    // tone on a lifted curve: a shady wood is mostly mid-dark, and hatching it all would bury the drawing
    float tone = sky ? 1.0 : pow(t, 0.6) + (vnoise(fc * 0.02) - 0.5) * 0.06;
    float h1 = hatch(hp, 0.785, uSpace, 0.11) * (1.0 - smoothstep(0.48, 0.58, tone));
    float h2 = hatch(hp, -0.785, uSpace, 0.1) * (1.0 - smoothstep(0.33, 0.42, tone));
    float h3 = hatch(hp, 0.12, uSpace * 0.75, 0.09) * (1.0 - smoothstep(0.17, 0.25, tone));
    float h = max(h1 * 0.42, max(h2 * 0.58, h3 * 0.75)) * (0.8 + 0.2 * vnoise(fc * 0.3));
    vec3 col = washed * (1.0 - h * 0.7);
    // ink lines
    vec2 j = (vec2(vnoise(fc * 0.04 + 1.7), vnoise(fc * 0.04 + 5.3)) - 0.5) * uWobble * 2.5 / uRes;
    float e = inkEdge(vUv + j, uLineW, 0.7, vec2(90.0, 260.0));
    if (uWobble > 0.0) e = max(e, inkEdge(vUv - j * 1.6 + vec2(1.0, -0.5) / uRes, uLineW * 0.7, 0.0, vec2(60.0, 160.0)) * 0.55);
    col = mix(col, vec3(0.13, 0.11, 0.12), clamp(e, 0.0, 1.0) * 0.92);
    gl_FragColor = vec4(col, 1.0);
  }`;

let mat = null;
export default {
  id: 'ink', label: 'Ink & wash', cost: 'medium', quality: 'medium', phoneScale: 0.85,
  about: 'A sketchbook page: cream paper, a pale wash of colour, pen hatching that thickens into shadow, ink round every shape.',
  suits: 'Story-led adventures, journals and maps, mystery and exploration games, quiet walking games.',
  knobs: [
    { id: 'space', label: 'Hatching', options: [[4, 'Fine'], [6, 'Medium'], [9, 'Coarse']], def: 6 },
    { id: 'wash', label: 'Colour wash', options: [[0, 'None'], [0.7, 'Light'], [1, 'Strong']], def: 0.7 },
    { id: 'paper', label: 'Paper', options: [[0.4, 'Smooth'], [1, 'Grain'], [1.8, 'Rough']], def: 1 },
    { id: 'wobble', label: 'Lines', options: [[0, 'Steady'], [1, 'Sketchy']], def: 1 },
  ],
  patch: () => null,
  frame(ctx) {
    const k = ctx.knobs;
    const t = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, t);
    mat ||= ctx.P.pass(FRAG, { uSpace: { value: 6 }, uWash: { value: 0.55 }, uPaper: { value: 1 }, uWobble: { value: 1 }, uLineW: { value: 1.5 }, uPx: { value: 1 } });
    const u = mat.uniforms;
    u.uSpace.value = +k.space; u.uWash.value = +k.wash; u.uPaper.value = +k.paper; u.uWobble.value = +k.wobble; u.uPx.value = ctx.dpr; u.uLineW.value = 1.4 * ctx.px;
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
};

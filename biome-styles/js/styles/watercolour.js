// Watercolour — a painterly filter in three passes:
//   1. grade the scene into a small 8-bit picture (the brush works in screen colours, like paint);
//   2. a Kuwahara filter: every pixel takes the average of whichever of eight pie slices round it is calmest, so flat
//      areas become strokes with sharp edges between them (the classic painterly filter);
//   3. the paint: colours bleed a little along a slow noise, pigment pools darker at the edge of each stroke, the paper
//      shows through as grain and granulation, a faint pencil line keeps the shapes, and the page lightens toward its
//      margins. Saturation is kept (lessons rule 75: soft, never washed out).
import * as THREE from 'three';
import { drawScene, sceneTarget } from './common.js';

const PREP = /* glsl */`void main() { gl_FragColor = vec4(grade(safe(texture2D(tColor, vUv).rgb)), texture2D(tColor, vUv).a); }`;
// The generalised Kuwahara filter with polynomial sector weights (Kyprianidis et al.): eight soft overlapping pie
// slices round a disc instead of four hard squares, so strokes come out rounded rather than blocky.
const KUWAHARA = /* glsl */`
  uniform float uRad;
  void main() {
    vec2 px = 1.0 / uRes;
    float R = uRad;
    float zeta = 2.0 / R, zc = 0.58, sz = sin(zc);
    float eta = (zeta + cos(zc)) / (sz * sz);
    vec4 m[8]; vec3 s[8];
    for (int k = 0; k < 8; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }
    for (int j = -6; j <= 6; j++) {
      if (float(j) < -R || float(j) > R) continue;
      for (int i = -6; i <= 6; i++) {
        if (float(i) < -R || float(i) > R) continue;
        vec2 v = vec2(float(i), float(j)) * 0.5 / R;
        if (dot(v, v) > 0.25) continue;
        vec3 c = clamp(texture2D(tColor, vUv + vec2(float(i), float(j)) * px).rgb, 0.0, 1.0);
        float w[8]; float sum = 0.0, z, vxx, vyy;
        vxx = zeta - eta * v.x * v.x; vyy = zeta - eta * v.y * v.y;
        z = max(0.0, v.y + vxx); w[0] = z * z; sum += w[0];
        z = max(0.0, -v.x + vyy); w[2] = z * z; sum += w[2];
        z = max(0.0, -v.y + vxx); w[4] = z * z; sum += w[4];
        z = max(0.0, v.x + vyy); w[6] = z * z; sum += w[6];
        vec2 r = 0.70710678 * vec2(v.x - v.y, v.x + v.y);
        vxx = zeta - eta * r.x * r.x; vyy = zeta - eta * r.y * r.y;
        z = max(0.0, r.y + vxx); w[1] = z * z; sum += w[1];
        z = max(0.0, -r.x + vyy); w[3] = z * z; sum += w[3];
        z = max(0.0, -r.y + vxx); w[5] = z * z; sum += w[5];
        z = max(0.0, r.x + vyy); w[7] = z * z; sum += w[7];
        float g = exp(-3.125 * dot(v, v)) / max(sum, 1e-6);
        for (int k = 0; k < 8; k++) { float wk = w[k] * g; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; }
      }
    }
    vec4 o = vec4(0.0);
    for (int k = 0; k < 8; k++) {
      vec3 mk = m[k].rgb / max(m[k].w, 1e-6);
      vec3 sk = abs(s[k] / max(m[k].w, 1e-6) - mk * mk);
      // calm slices weigh most; never all ~0 (a busy patch like grass would otherwise divide down to black)
      float w = 1.0 / (1e-4 + pow(1000.0 * (sk.r + sk.g + sk.b), 4.0));
      o += vec4(mk * w, w);
    }
    gl_FragColor = vec4(o.rgb / max(o.w, 1e-30), texture2D(tColor, vUv).a);
  }`;
const PAINT = /* glsl */`
  uniform sampler2D tPaint; uniform vec2 uPaintRes; uniform float uPaper; uniform float uEdge; uniform float uBleed; uniform float uPx; uniform float uLineW;
  void main() {
    vec2 fc = gl_FragCoord.xy / uPx;
    // colour bleed: the brush wanders along a slow noise
    vec2 wob = (vec2(fbm(fc * 0.012), fbm(fc * 0.012 + 11.0)) - 0.5) * uBleed * 9.0 / uPaintRes;
    vec2 uv = vUv + wob;
    vec3 c = texture2D(tPaint, uv).rgb;
    // pigment pools at the edge of a stroke: how different this spot is from its neighbourhood
    // (measured a few brush-widths out, only where the colour gets darker — a wet edge is a dark rim, not a speck —
    // and hardly at all in the grass, whose thousand blades would otherwise each get a rim)
    vec2 o = 4.0 / uPaintRes;
    vec3 a = (texture2D(tPaint, uv + vec2(o.x, 0.0)).rgb + texture2D(tPaint, uv - vec2(o.x, 0.0)).rgb + texture2D(tPaint, uv + vec2(0.0, o.y)).rgb + texture2D(tPaint, uv - vec2(0.0, o.y)).rgb
           + texture2D(tPaint, uv + o).rgb + texture2D(tPaint, uv - o).rgb + texture2D(tPaint, uv + vec2(o.x, -o.y)).rgb + texture2D(tPaint, uv - vec2(o.x, -o.y)).rgb) * 0.125;
    float ink = texture2D(tPaint, uv).a;
    float edge = smoothstep(0.03, 0.16, lumOf(a) - lumOf(c)) * mix(0.25, 1.0, ink);
    c = mix(c, c * vec3(0.72, 0.7, 0.76), edge * uEdge);
    // watercolour is transparent: the paper lifts the darkest darks a little, the colour stays rich
    c = 1.0 - (1.0 - c) * 0.9;
    float l0 = lumOf(c); c = mix(vec3(l0), c, 1.15);
    // paper: tooth (fine grain), granulation (pigment settling in the dips), and white showing through thin washes
    float tooth = fbm(fc * 0.55), gran = fbm(fc * 0.09 + 4.0);
    vec3 paper = vec3(0.985, 0.97, 0.94);
    float thin = smoothstep(0.55, 0.95, lumOf(c)) * 0.35 + (tooth - 0.5) * 0.25 * uPaper;
    c = mix(c, paper, clamp(thin * uPaper * 0.6, 0.0, 0.4));
    c *= 1.0 - (gran - 0.5) * 0.16 * uPaper - (tooth - 0.5) * 0.08 * uPaper;
    // a faint pencil line keeps the shapes
    float e = inkEdge(vUv, uLineW, 0.0, vec2(50.0, 150.0));
    c = mix(c, c * 0.55, e * 0.45);
    // the page lightens toward its margins (never toward the middle: the land keeps its colour)
    vec2 q = vUv - 0.5; float m = smoothstep(0.32, 0.75, length(q * vec2(1.0, 0.8)));
    c = mix(c, paper, m * 0.35 * uPaper);
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

let prep = null, kuw = null, paint = null;
export default {
  id: 'watercolour', label: 'Watercolour', cost: 'heavy', quality: 'medium', phoneScale: 0.55, scale: 0.75,
  about: 'Soft painted strokes with sharp edges between them, colour bleeding along the brush, darker pigment at stroke edges, paper grain showing through.',
  suits: 'Cosy and story games, gentle exploration, card and board-game worlds, menus and loading scenes.',
  knobs: [
    { id: 'brush', label: 'Brush', options: [[3, 'Small'], [4, 'Medium'], [6, 'Large']], def: 4 },
    { id: 'paper', label: 'Paper', options: [[0.5, 'Light'], [1, 'Medium'], [1.6, 'Strong']], def: 1 },
    { id: 'edge', label: 'Edge darkening', options: [[0, 'Off'], [0.6, 'Soft'], [1.2, 'Strong']], def: 0.6 },
    { id: 'bleed', label: 'Bleed', options: [[0, 'Off'], [0.6, 'Some'], [1.3, 'Lots']], def: 0.6 },
  ],
  patch: () => null,
  frame(ctx) {
    const { P, knobs: k } = ctx;
    const s = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, s);
    // the brush works on the scene-sized 8-bit picture (the style already draws at 3/4 size: it is soft anyway)
    const half = ctx.scale;
    const a = P.target('wc-a', { scale: half, float: false }), b = P.target('wc-b', { scale: half, float: false });
    prep ||= P.pass(PREP); kuw ||= P.pass(KUWAHARA, { uRad: { value: 4 } });
    paint ||= P.pass(PAINT, { tPaint: { value: null }, uPaintRes: { value: new THREE.Vector2() }, uPaper: { value: 1 }, uEdge: { value: 0.6 }, uBleed: { value: 0.6 }, uPx: { value: 1 }, uLineW: { value: 1 } });
    P.from(s); P.draw(prep, a);
    P.from(a); kuw.uniforms.uRad.value = Math.min(6, Math.max(2, Math.round(+k.brush * half * ctx.dpr))); P.draw(kuw, b);
    const u = paint.uniforms;
    u.tPaint.value = b.texture; u.uPaintRes.value.set(b.width, b.height); u.uLineW.value = 1.2 * ctx.px;
    u.uPaper.value = +k.paper; u.uEdge.value = +k.edge; u.uBleed.value = +k.bleed; u.uPx.value = ctx.dpr;
    P.from(s); P.draw(paint, null);
  },
};

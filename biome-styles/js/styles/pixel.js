// Pixel art — the biome drawn into a small picture (screen ÷ pixel size) and blown up with hard edges, like splat-town:
// light in four crisp bands, every colour matched to a fantasy palette by how it LOOKS (OKLab distance, js/maths.js),
// optional ordered dither (a fixed 4×4 pattern on the pixel grid, so it never swims), a one-pixel dark outline round
// shapes, and — in the flat (orthographic) view — the camera moved only by whole pixel cells, so a still scene keeps
// exactly its pixels while you pan (splat-town's rule). Turning the view still re-draws every pixel: that is what
// pixel art does when the camera turns.
import * as THREE from 'three';
import { drawScene, sceneTarget, bandPatch, BAND_UNIFORMS } from './common.js';
import { GLSL_OKLAB, GLSL_BAYER, PALETTES, paletteLab, paletteRgb, lowRes } from '../maths.js';

const FRAG = GLSL_OKLAB + GLSL_BAYER + /* glsl */`
  uniform vec2 uLow; uniform float uPix; uniform vec3 uPal[32]; uniform vec3 uPalRgb[32]; uniform float uPalN;
  uniform float uDither; uniform float uSpread; uniform float uOutline; uniform float uFull;
  void main() {
    vec2 cell = floor(gl_FragCoord.xy / uPix);
    vec2 uv = (min(cell, uLow - 1.0) + 0.5) / uLow;
    vec3 c = grade(safe(texture2D(tColor, uv).rgb));
    float e = uOutline > 0.0 ? inkEdge(uv, 1.0, 0.0, vec2(400.0, 900.0)) : 0.0;
    c = mix(c, c * vec3(0.22, 0.2, 0.3), step(0.45, e));
    float t = bsBayer4(cell) * uDither;
    if (uFull > 0.5) {
      c = vec3(bsDitherQ(c.r, 32.0, t), bsDitherQ(c.g, 32.0, t), bsDitherQ(c.b, 32.0, t));
    } else {
      vec3 lab = bsOklab(clamp(c + t * uSpread, 0.0, 1.0));
      float bd = 1e9; vec3 o = uPalRgb[0];
      for (int i = 0; i < 32; i++) {
        if (float(i) >= uPalN) break;
        vec3 d = lab - uPal[i]; float dd = dot(d, d);
        if (dd < bd) { bd = dd; o = uPalRgb[i]; }
      }
      c = o;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;
const SPREAD = { vale32: 0.06, dusk16: 0.1, moss4: 0.26 };   // how far the dither nudges a colour: about half a palette step

let mat = null, palNow = null;
export default {
  id: 'pixel', label: 'Pixel art', cost: 'light', quality: 'medium',
  about: 'A small picture blown up with hard pixels, every colour from a fantasy palette, an ordered dither that stays put, a dark outline. In the flat view the camera moves by whole pixels, so nothing crawls.',
  suits: 'Top-down and side-on adventures, roguelikes, farming and town sims, retro action RPGs.',
  knobs: [
    { id: 'pix', label: 'Pixel size', options: [[2, '2'], [3, '3'], [4, '4'], [6, '6']], def: 3 },
    { id: 'pal', label: 'Palette', options: [...Object.entries(PALETTES).map(([id, p]) => [id, p.label]), ['full', 'Full colour']], def: 'vale32' },
    { id: 'dither', label: 'Dither', options: [[0, 'Off'], [0.6, 'Soft'], [1, 'Strong']], def: 0.6 },
    { id: 'outline', label: 'Outline', options: [[0, 'Off'], [1, 'On']], def: 1 },
    { id: 'camera', label: 'Camera', options: [['flat', 'Flat (steady pixels)'], ['persp', 'Perspective']], def: 'flat' },
  ],
  patch: () => bandPatch('pixel'),
  frame(ctx) {
    const k = ctx.knobs, B = BAND_UNIFORMS;
    B.uBands.value = 4; B.uSoft.value = 0; B.uMinL.value = 0.38; B.uLitRef.value = ctx.W.litRef();
    B.uShadeTint.value.setRGB(0.78, 0.8, 1.0); B.uLitTint.value.setRGB(1.04, 1.0, 0.94);
    const size = ctx.P.size(), pix = Math.max(1, Math.round(+k.pix * ctx.dpr));
    const [lw, lh] = lowRes(size.x, size.y, pix);
    if (k.camera === 'flat') ctx.useOrtho(lh, lw);          // the flat view: snapped to this picture's cells
    const t = sceneTarget(ctx, { samples: 0, nearest: true, w: lw, h: lh });
    drawScene(ctx, t);
    if (!mat) {
      mat = ctx.P.pass(FRAG, { uLow: { value: new THREE.Vector2() }, uPix: { value: 3 }, uPal: { value: [] }, uPalRgb: { value: [] }, uPalN: { value: 32 }, uDither: { value: 0.6 }, uSpread: { value: 0.1 }, uOutline: { value: 1 }, uFull: { value: 0 } });
    }
    const u = mat.uniforms;
    if (palNow !== k.pal) {
      palNow = k.pal;
      const id = k.pal === 'full' ? 'vale32' : k.pal;
      u.uPal.value = paletteLab(id).map(v => new THREE.Vector3(...v));
      u.uPalRgb.value = paletteRgb(id).map(v => new THREE.Vector3(...v));
      u.uPalN.value = PALETTES[id].colours.length; u.uSpread.value = SPREAD[id] ?? 0.1; u.uFull.value = k.pal === 'full' ? 1 : 0;
    }
    u.uLow.value.set(lw, lh); u.uPix.value = pix; u.uDither.value = +k.dither; u.uOutline.value = +k.outline;
    ctx.lowSize = [lw, lh];
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
};

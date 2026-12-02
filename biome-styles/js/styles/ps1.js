// Retro PS1 — how a 1995 console drew 3D, rebuilt on purpose:
//   • a low picture (224-360 lines) blown up with hard pixels;
//   • every corner snapped to that picture's pixel grid after projection, so models jitter as the camera moves (the
//     console had no sub-pixel precision) — snapNdc in js/maths.js;
//   • textures stretched without perspective correction ("affine"), so they swim and bend across big faces near the
//     camera: the kits' world-position varyings and the colour map's UVs are made `noperspective`;
//   • textures read with hard nearest pixels; the kits' Low detail models;
//   • 15-bit colour (32 steps per channel) with the console's 4×4 ordered dither, and close fog hiding the draw distance.
import * as THREE from 'three';
import { drawScene, sceneTarget } from './common.js';
import { inject, setNearest } from '../shared-style/patch.js';
import { GLSL_SNAP, GLSL_BAYER } from '../shared-style/maths.js';

const U = { uSnapRes: { value: new THREE.Vector2(320, 240) }, uSnapOn: { value: 1 } };
const FRAG = GLSL_BAYER + /* glsl */`
  uniform vec2 uLow; uniform float uPix; uniform float uDither;
  void main() {
    vec2 cell = floor(gl_FragCoord.xy * uLow / uOut);
    vec2 uv = (min(cell, uLow - 1.0) + 0.5) / uLow;
    vec3 c = grade(safe(texture2D(tColor, uv).rgb));
    float l = lumOf(c); c = clamp(mix(vec3(l), c, 1.1), 0.0, 1.0);
    float t = bsBayer4(cell) * uDither;
    c = vec3(bsDitherQ(c.r, 32.0, t), bsDitherQ(c.g, 32.0, t), bsDitherQ(c.b, 32.0, t));
    gl_FragColor = vec4(c, 1.0);
  }`;

function patch(warp) {
  return {
    key: 'ps1-' + (warp ? 'w' : 'n'), uniforms: U,
    setup(m) { setNearest(m, true); },
    undo(m) { setNearest(m, false); },
    compile(sh) {
      inject.vertPars(sh, GLSL_SNAP + 'uniform vec2 uSnapRes; uniform float uSnapOn;');
      const snap = 'if (uSnapOn > 0.5) gl_Position = bsSnapClip(gl_Position, uSnapRes);';
      if (!warp) { inject.vertEnd(sh, snap); return; }
      // WebGL2 has no 'noperspective', so the old trick: hand the fragment shader value×w and w, and divide there —
      // the perspective correction cancels out and the value is spread straight across the screen, like the PS1 did.
      inject.vertPars(sh, 'varying float vBsAw;');
      inject.fragPars(sh, 'varying float vBsAw;');
      let after = 'vBsAw = gl_Position.w;';
      for (const [n, t] of [['vBkW', 'vec3'], ['vGW', 'vec3']]) {
        if (!sh.vertexShader.includes('varying ' + t + ' ' + n + ';')) continue;
        sh.vertexShader = sh.vertexShader.replace('varying ' + t + ' ' + n + ';', 'varying ' + t + ' ' + n + 'A; ' + t + ' ' + n + ';');
        sh.fragmentShader = sh.fragmentShader.replace('varying ' + t + ' ' + n + ';', `varying ${t} ${n}A;\n#define ${n} (${n}A / vBsAw)\n`);
        after += ' ' + n + 'A = ' + n + ' * gl_Position.w;';
      }
      inject.chunk(sh, 'v', 'uv_pars_vertex', t => t.replace('varying vec2 vMapUv;', 'varying vec2 vMapUvA; vec2 vMapUv;'));
      inject.chunk(sh, 'f', 'uv_pars_fragment', t => t.replace('varying vec2 vMapUv;', 'varying vec2 vMapUvA;\n#define vMapUv (vMapUvA / vBsAw)\n'));
      after += '\n#ifdef USE_MAP\n  vMapUvA = vMapUv * gl_Position.w;\n#endif\n';
      inject.vertEnd(sh, after + snap);
    },
  };
}

let mat = null;
export default {
  id: 'ps1', label: 'Retro PS1', cost: 'light', quality: 'low',
  about: 'A mid-90s console look: a low picture, corners that snap to its pixels and jitter, textures that swim across big faces, crunchy colour with a fixed dither, close fog.',
  suits: 'Horror and mystery, retro adventures, short atmospheric games, anything that wants a strange, nostalgic edge.',
  knobs: [
    { id: 'lines', label: 'Resolution', options: [[224, '224 lines'], [240, '240 lines'], [360, '360 lines']], def: 240 },
    { id: 'snap', label: 'Wobble', options: [[0, 'Off'], [1, 'On']], def: 1 },
    { id: 'warp', label: 'Texture warp', options: [[0, 'Off'], [1, 'On']], def: 1 },
    { id: 'fog', label: 'Fog', options: [['near', 'Close'], ['far', 'Far']], def: 'near' },
  ],
  mood: k => (k.fog === 'near' ? { near: 22, far: 115, clouds: 0.3, skyFog: true } : { near: 60, far: 260, clouds: 0.3, skyFog: true }),
  patch: k => patch(+k.warp === 1),
  frame(ctx) {
    const k = ctx.knobs, size = ctx.P.size();
    const lh = +k.lines, lw = Math.round(lh * size.x / size.y);
    U.uSnapRes.value.set(lw, lh); U.uSnapOn.value = +k.snap;
    // no grass field: at 240 lines its thousands of blades turn into black specks (and the console never had it)
    const g = ctx.W.group?.userData?.grass?.mesh; if (g) g.visible = false;
    const t = sceneTarget(ctx, { samples: 0, nearest: true, w: lw, h: lh });
    drawScene(ctx, t);
    mat ||= ctx.P.pass(FRAG, { uLow: { value: new THREE.Vector2() }, uPix: { value: 1 }, uDither: { value: 1 } });
    mat.uniforms.uLow.value.set(lw, lh);
    ctx.P.U.uOut.value.copy(size);
    ctx.lowSize = [lw, lh];
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
  leave(ctx) { const g = ctx.W.group?.userData?.grass?.mesh; if (g) g.visible = true; },
};

// Low-poly flat — the "clean indie" look: the kits' Low detail models (fewer faces, same outlines), every face shaded
// flat (one normal per triangle), the painted textures flattened to their average colour (leaves keep their cut-out
// shape), and colours posterised into a few steps per channel inside the material — so the sky gradient never bands.
import { drawScene, sceneTarget } from './common.js';
import { inject } from '../shared-style/patch.js';

const U = { uSteps: { value: 6 }, uTexKeep: { value: 0 }, uRefL: { value: 1 } };
const FRAG = /* glsl */`
  uniform float uSat;
  void main() {
    vec3 c = grade(safe(texture2D(tColor, vUv).rgb));
    float l = lumOf(c); c = clamp(mix(vec3(l), c, uSat), 0.0, 1.0);
    gl_FragColor = vec4(c, 1.0);
  }`;

function patch(key) {
  return {
    key: 'lowpoly-' + key, uniforms: U,
    setup(m) { m.flatShading = true; },
    compile(sh, rec) {
      // leaves keep a little of their picture (a flat average would be one colour for every leaf in the atlas)
      // the ranger and the animals keep their painted regions (jerkin / trousers / boots; back / belly), not one average
      const lod = rec.cls === 'leaf' ? '5.0' : rec.cls === 'grass' ? '0.0' : rec.cls === 'actor' ? '4.0' : rec.cls === 'animal' ? '3.0' : '9.0';
      inject.fragPars(sh, /* glsl */`
        uniform float uSteps; uniform float uTexKeep; uniform float uRefL;
        vec4 bsFlatTex(sampler2D s, vec2 c) { vec4 a = texture(s, c); vec3 f = textureLod(s, c, ${lod}).rgb; return vec4(mix(f, a.rgb, uTexKeep), a.a); }`);
      // every picture the kits sample in their own code (rock triplanar, ground blend) and three.js's colour map
      sh.fragmentShader = sh.fragmentShader.replace(/texture2D\(/g, 'bsFlatTex(');
      inject.chunk(sh, 'f', 'map_fragment', t => t.replace(/texture2D\(/g, 'bsFlatTex('));
      inject.chunk(sh, 'f', 'emissivemap_fragment', t => t.replace(/texture2D\(/g, 'bsFlatTex('));
      // posterise in a perceptual curve (relative to full sun), before the filmic curve
      inject.beforeOpaque(sh, /* glsl */`
        {
          // brightness only (per-channel steps shift hues: green shade turns brown, bark turns magenta), and never
          // all the way to black: the darkest step is still a colour
          float bsL0 = max(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
          float p = pow(bsL0 / uRefL, 1.0 / 2.2);
          float q = (floor(p * uSteps) + 0.5) / uSteps;
          outgoingLight *= pow(max(q, 0.5 / uSteps), 2.2) * uRefL / bsL0;
        }`);
    },
  };
}

let mat = null;
export default {
  id: 'lowpoly', label: 'Low-poly flat', cost: 'light', quality: 'low',
  about: 'Clean faceted shapes: the low-detail models with one flat shade per face, plain colours instead of painted textures, a few colour steps.',
  suits: 'Strategy and builder games, mobile adventures, puzzle worlds, anything that must run well on any phone.',
  knobs: [
    { id: 'steps', label: 'Colours', options: [[4, 'Few'], [6, 'Some'], [10, 'Many']], def: 6 },
    { id: 'tex', label: 'Textures', options: [[0, 'Flat'], [0.25, 'Faint']], def: 0 },
    { id: 'grass', label: 'Grass', options: [['off', 'Off'], ['on', 'On']], def: 'off' },
  ],
  patch: () => patch('a'),
  frame(ctx) {
    const k = ctx.knobs;
    U.uSteps.value = +k.steps; U.uTexKeep.value = +k.tex; U.uRefL.value = ctx.W.litRef() * 0.6;
    const g = ctx.W.group?.userData?.grass?.mesh; if (g) g.visible = k.grass === 'on';
    const t = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, t);
    mat ||= ctx.P.pass(FRAG, { uSat: { value: 1.12 } });
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
  leave(ctx) { const g = ctx.W.group?.userData?.grass?.mesh; if (g) g.visible = true; },
};

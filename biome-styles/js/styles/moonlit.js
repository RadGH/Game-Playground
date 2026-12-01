// Moonlit ink — the same land at night: a cool moon low behind the view (so everything wears a silver rim), a dark
// blue sky with stars and the moon's disc, the trees' daytime leaf glow turned down, the biome's own glowing things
// (glowcaps, crystals, lava cracks, spirit plants) turned UP and blooming, fireflies drifting over the ground, close
// dark fog, and soft ink lines that pick shapes out of the dark. Darks shift blue and lose colour the way eyes do at
// night.
import * as THREE from 'three';
import { drawScene, sceneTarget, rimPatch, bloomed } from './common.js';

const U = { uRim: { value: 1.2 }, uRimCol: { value: new THREE.Color(0.55, 0.7, 1.2) }, uLift: { value: new THREE.Color(0.004, 0.006, 0.014) }, uGlowK: { value: 1.25 }, uLeafGlow: { value: 0.08 } };
const FRAG = /* glsl */`
  uniform sampler2D tDepthS; uniform float uInk; uniform float uPx; uniform float uLineW;
  void main() {
    vec3 c = grade(texture2D(tColor, vUv).rgb);
    // night eyes: darks go blue-grey, brights keep their colour
    float l = lumOf(c);
    c = mix(mix(vec3(l) * vec3(0.75, 0.88, 1.2), c, 0.45), c, smoothstep(0.25, 0.6, l));
    // ink lines in a moon-silvered dark blue, picked out of the dark
    float e = uInk > 0.0 ? inkEdge(vUv, uLineW, 0.5, vec2(45.0, 140.0)) : 0.0;
    c = mix(c, vec3(0.02, 0.025, 0.05), e * 0.8);
    vec2 q = vUv - 0.5; c *= 1.0 - smoothstep(0.4, 0.9, length(q)) * 0.45;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

// fireflies: points drifting over the ground, bright enough (HDR) to bloom
const FLY_VERT = /* glsl */`
  attribute vec4 aSeed; uniform float uTime; uniform float uScale; varying float vA;
  void main() {
    vec3 p = position;
    float t = uTime * (0.25 + aSeed.x * 0.3) + aSeed.y * 6.28;
    p += vec3(sin(t) * 1.6, sin(t * 1.7 + aSeed.z * 4.0) * 0.5, cos(t * 0.8) * 1.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = smoothstep(0.2, 1.0, sin(uTime * (0.8 + aSeed.w) + aSeed.y * 20.0) * 0.5 + 0.5);
    gl_PointSize = clamp(uScale * (0.3 / max(0.5, -mv.z)), 2.0, 24.0) * (0.6 + vA * 0.4);
  }`;
const FLY_FRAG = /* glsl */`
  varying float vA;
  void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(3.2, 3.0, 1.1) * a * vA, 0.0); }`;
let flies = null;
function makeFlies(W, n = 420) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const R = W.built?.region ? 90 : 60;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d + 15;
    pos.set([x, W.groundAt(x, z) + 0.4 + r() * 2.2, z], i * 3); seed.set([r(), r(), r(), r()], i * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uScale: { value: 800 } }, vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.name = 'fireflies';
  return p;
}

let mat = null;
export default {
  id: 'moonlit', label: 'Moonlit ink', cost: 'medium', quality: 'medium', phoneScale: 0.8,
  about: 'The same land at night: a low moon edging everything in silver, stars, the biome\'s glowing things blooming, fireflies, dark fog, soft ink lines out of the dark.',
  suits: 'Stealth and horror, night levels and dungeons, magical forests, a day-night cycle\'s night half.',
  knobs: [
    { id: 'moon', label: 'Moon', options: [['dim', 'Crescent'], ['full', 'Full moon']], def: 'full' },
    { id: 'glow', label: 'Glow', options: [[0.3, 'Soft'], [0.6, 'Strong']], def: 0.3 },
    { id: 'flies', label: 'Fireflies', options: [['off', 'Off'], ['on', 'On']], def: 'on' },
    { id: 'ink', label: 'Ink lines', options: [[0, 'Off'], [1, 'On']], def: 1 },
  ],
  mood: k => ({
    top: '#050816', sky: '#1a2848', fog: '#141d34', below: '#0b1020', hemi: k.moon === 'full' ? 0.55 : 0.32, hemiSky: '#5a6ea8', ground: '#0c0f16',
    sun: k.moon === 'full' ? 1.25 : 0.6, sunC: '#a9bdff', sunDir: [-0.25, 0.32, -0.92], clouds: 0.35, cloudC: '#3a4566', stars: 1, moon: k.moon === 'full' ? 1 : 0.55, sunGlow: 0.15,
    near: 45, far: 290, shadow: 0.85,
  }),
  patch: () => rimPatch('moon', U),
  enter(ctx) {
    if (flies) { flies.geometry.dispose(); flies.removeFromParent(); }
    flies = makeFlies(ctx.W); ctx.W.scene.add(flies);
  },
  leave() { if (flies) { flies.geometry.dispose(); flies.material.dispose(); flies.removeFromParent(); flies = null; } },
  frame(ctx) {
    const k = ctx.knobs;
    if (flies) { flies.visible = k.flies === 'on'; flies.material.uniforms.uTime.value = ctx.time; flies.material.uniforms.uScale.value = ctx.P.size().y * 0.9; }
    U.uRim.value = k.moon === 'full' ? 1.3 : 0.8;
    const s = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, s);
    // bloom only on what glows: far above anything the moon lights (lessons rule 75 — the night must stay dark)
    const b = bloomed(ctx, s, { strength: +k.glow, radius: 0.35, threshold: 0.9 });
    mat ||= ctx.P.pass(FRAG, { tDepthS: { value: null }, uInk: { value: 1 }, uPx: { value: 1 }, uLineW: { value: 1 } });
    mat.uniforms.uInk.value = +k.ink; mat.uniforms.uLineW.value = 1.2 * ctx.px;
    ctx.P.from(b); ctx.P.U.tDepth.value = s.depthTexture;   // the bloomed copy has no depth of its own: lines read the scene's
    ctx.P.draw(mat, null);
  },
  exposure: 1.35,
};

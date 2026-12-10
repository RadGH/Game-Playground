// After the picture is drawn (owner 2026-11-24 environment round; "make sure … not washed out. Be careful about too much
// bloom"): one chain per quality, all from three.js's own vendored passes plus one small grade shader of ours.
//   Low     nothing (the renderer tone-maps straight to the screen, as before — phones pay for no extra passes)
//   Medium  scene → bloom (half size, only the brightest things) → tone map → grade + vignette → SMAA edges
//   High    scene (4× MSAA) → ground-contact shade (GTAO) → bloom → tone map → grade + vignette
// The grade is the colour look a LUT would give, written as numbers so it can be tuned (GRADE below, and ?envdebug):
// warm highlights, cool shadows, greens a touch less loud, blacks barely lifted, contrast kept (no milky haze).
//
//   const post = createPost(view, quality)   post.render()   post.setSize(w, h)   post.grade (uniforms)   post.bloom
//   post.setLook(fx)   the Look setting's effects (render/look-presets.js): rays / contact / depth strengths (null = this
//                      quality's own default). A pass this chain does not have yet is built ONCE, the first time a preset
//                      asks for it (→ true, so the caller can cover it with a short fade); after that only numbers move.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { DepthBlurShader, SceneDepthPass } from './look-passes.js';

/** The look, in display colours (after tone mapping). Every number here was checked on screenshots (README). */
export const GRADE = {
  warm: [1.04, 1.0, 0.94],      // multiplies the highlights
  cool: [0.94, 0.99, 1.06],     // multiplies the shadows
  greenCalm: 0.06,              // how much a pure green is pulled toward its own grey (0 = untouched)
  saturation: 1.12,             // overall
  contrast: 1.1,               // around mid grey
  lift: 0,                  // blacks raised by this much (a little air, not fog)
  vignette: 0.18,               // corner darkening
};
// first tune (0.22 / 0.9) washed the horizon into the trees: now only things brighter than the sky glow, and faintly
export const BLOOM = { strength: 0.1, radius: 0.3, threshold: 1.15 };

const GradeShader = {
  name: 'OwGrade',
  uniforms: {
    tDiffuse: { value: null },
    uWarm: { value: new THREE.Vector3(...GRADE.warm) }, uCool: { value: new THREE.Vector3(...GRADE.cool) },
    uGreen: { value: GRADE.greenCalm }, uSat: { value: GRADE.saturation }, uCon: { value: GRADE.contrast }, uLift: { value: GRADE.lift },
    uVig: { value: GRADE.vignette }, uAspect: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec3 uWarm, uCool; uniform float uGreen, uSat, uCon, uLift, uVig, uAspect; varying vec2 vUv;
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // split toning: cool in the shadows, warm in the highlights (smooth, no band)
      c *= mix(uCool, uWarm, smoothstep(0.15, 0.75, l));
      // greens that shout: how much green leads the other two, pulled toward the pixel's own grey
      float g = clamp(c.g - max(c.r, c.b), 0.0, 1.0);
      c = mix(c, vec3(l), uGreen * smoothstep(0.0, 0.25, g));
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
      c = (c - 0.5) * uCon + 0.5;
      c = c * (1.0 - uLift) + uLift;
      vec2 v = (vUv - 0.5) * vec2(uAspect, 1.0);
      c *= 1.0 - uVig * smoothstep(0.35, 0.95, length(v) * 1.25);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), src.a);
    }`,
};

// God rays (High only): bright sky seen through gaps in the leaves is smeared outward from the sun's place on screen, so
// the leaves themselves cut the rays (no extra scene pass). Fades out as you turn from the sun. Kept faint (rule 75).
export const RAYS = { strength: 0.16, threshold: 0.85, decay: 0.955, density: 0.55 };
const RaysShader = {
  name: 'OwRays',
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uFace: { value: 0 }, uCol: { value: new THREE.Color('#ffd6a4') },
    uStrength: { value: RAYS.strength }, uThresh: { value: RAYS.threshold }, uDecay: { value: RAYS.decay }, uDensity: { value: RAYS.density } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uFace, uStrength, uThresh, uDecay, uDensity; uniform vec3 uCol; varying vec2 vUv;
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      if (uFace <= 0.001) { gl_FragColor = src; return; }
      vec2 step = (vUv - uSun) * (uDensity / 32.0);
      vec2 uv = vUv; float illum = 1.0, acc = 0.0;
      for (int i = 0; i < 32; i++) {
        uv -= step;
        vec3 s = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
        acc += max(dot(s, vec3(0.3, 0.59, 0.11)) - uThresh, 0.0) * illum;
        illum *= uDecay;
      }
      gl_FragColor = vec4(src.rgb + uCol * acc * (uStrength / 32.0) * 8.0 * uFace, src.a);
    }`,
};

/**
 * Clean the picture before bloom (reports #159/#160, 2026-11-27: "shooting the druid's starting staff causes some
 * effect to cover the entire screen … everything attacking … Might be a firefox only thing"): one pixel that is not a
 * number (NaN) or infinite — a spell effect's shader on some drivers, a half-float overflow under many additive sparks —
 * is spread by the bloom's blur over the WHOLE frame and the screen goes black. Here every such pixel becomes black and
 * every value is capped at a bright-but-finite HDR level, so one bad pixel stays one pixel.
 * Check: tests/ui/firefox-attack.mjs --quality high (Firefox, xvfb-run).
 */
export const SafeShader = {
  name: 'OathwildSafe',
  uniforms: { tDiffuse: { value: null }, uMax: { value: 64 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uMax; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // (x != x) is true only for NaN; an infinite value fails the < test
      bool bad = c.r != c.r || c.g != c.g || c.b != c.b || c.a != c.a || !(abs(c.r) < 1e30) || !(abs(c.g) < 1e30) || !(abs(c.b) < 1e30);
      gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(clamp(c.rgb, 0.0, uMax), clamp(c.a, 0.0, 1.0));
    }`,
};

export function createPost(view, quality) {
  if (quality === 'low') return null;
  const { renderer, scene, camera } = view;
  const high = quality === 'high';
  const w = Math.max(1, view.size.w), h = Math.max(1, view.size.h);
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
  const composer = new EffectComposer(renderer, target);
  // High: the scene is drawn ONCE into a target that keeps its depth, and the ground-contact shade (GTAO) reads that
  // depth (P1 2026-12-05: GTAO's own normal pass drew the whole scene a second time — every tree, house and person —
  // 1,700 more draw calls and ~10 M more triangles a frame; its stand-in material also saw leaf cards as solid squares).
  const pr0 = renderer.getPixelRatio();
  const sceneDepth = high ? new SceneDepthPass(scene, camera, Math.max(1, w * pr0), Math.max(1, h * pr0), 4) : null;
  composer.addPass(sceneDepth || new RenderPass(scene, camera));
  if (high) composer.addPass(new ShaderPass(SafeShader));   // also before the shade and light-ray passes, which sample and blur too
  let gtao = null;
  if (high) {
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.setGBuffer(sceneDepth.depthTexture);   // normals worked out from the depth (no second scene pass)
    gtao.blendIntensity = 0.35;   // 0.55 left the shade under a wood near black
    gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.6, thickness: 1.2, scale: 1, samples: 12 });
    composer.addPass(gtao);
  }
  let rays = high ? new ShaderPass(RaysShader) : null;
  if (rays) composer.addPass(rays);
  let depth = null;
  const safe = new ShaderPass(SafeShader);   // NaN / infinite pixels out before anything blurs them (reports #159/#160)
  composer.addPass(safe);
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  if (!high) composer.addPass(new SMAAPass());
  const post = {
    composer, bloom, grade: grade.uniforms, get gtao() { return gtao; }, get rays() { return rays; }, get depth() { return depth; },
    /** Where the sun is on screen and how much we face it (rays only when it is ahead of us). */
    sun(dir) {
      if (!rays) return;
      const p = new THREE.Vector3().copy(camera.position).addScaledVector(dir, 500).project(camera);
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      const facing = Math.max(0, fwd.dot(dir) - 0.35) / 0.65;
      rays.uniforms.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      rays.uniforms.uFace.value = p.z < 1 ? facing * facing : 0;
    },
    render() { if (depth) { depth.uniforms.uNear.value = camera.near; depth.uniforms.uFar.value = camera.far; } composer.render(); },
    /**
     * Report #292 (2026-12-10): the chain's own shaders (bloom's blurs, tone map, grade, edges, contact shade) are not in
     * the scene, so a scene warm-up never built them: the first frame on Medium / High built ~25 at once (1.6 s frozen
     * here, longer on the owner's driver). Build them off to the side, each on a one-triangle stand-in, in both forms (into
     * a target and to the screen). → Promise
     */
    warm(opts = {}) {
      // the output pass picks its colour / tone-mapping settings at its first render: set them now, as it would
      const TM = { [THREE.LinearToneMapping]: 'LINEAR', [THREE.ReinhardToneMapping]: 'REINHARD', [THREE.CineonToneMapping]: 'CINEON', [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC', [THREE.AgXToneMapping]: 'AGX', [THREE.NeutralToneMapping]: 'NEUTRAL', [THREE.CustomToneMapping]: 'CUSTOM' };
      for (const pass of composer.passes) {
        if (!pass.isOutputPass || (pass._outputColorSpace === renderer.outputColorSpace && pass._toneMapping === renderer.toneMapping)) continue;
        pass._outputColorSpace = renderer.outputColorSpace; pass._toneMapping = renderer.toneMapping;
        const d = pass.material.defines = {};
        if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) d.SRGB_TRANSFER = '';
        if (TM[renderer.toneMapping]) d[TM[renderer.toneMapping] + '_TONE_MAPPING'] = '';
        pass.material.needsUpdate = true;
      }
      const mats = new Set();
      const take = v => { if (v?.isMaterial) mats.add(v); else if (Array.isArray(v)) v.forEach(take); };
      for (const pass of composer.passes) {
        for (const v of Object.values(pass)) take(v);
        take(pass.fsQuad?.material); take(pass.fsQuad?._mesh?.material);
      }
      const g = new THREE.Group(), tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
      for (const m of mats) { const q = new THREE.Mesh(tri, m); q.frustumCulled = false; g.add(q); }
      // scene: null — a pass draws its quad with no scene, so no lights or fog in its program (with them it was another one)
      return Promise.resolve(view.warm ? view.warm(g, { into: ['target', 'screen'], shadows: false, ...opts, scene: null }) : null).finally(() => tri.dispose());
    },
    setLook(fx = {}) {
      let built = false;
      const before = p => composer.passes.indexOf(p);
      // contact shading (GTAO): High has it at 0.35; another strength, or Medium asking for it, builds / sets it
      if (fx.contact != null && fx.contact > 0 && !gtao) {
        gtao = new GTAOPass(scene, camera, Math.max(1, view.size.w), Math.max(1, view.size.h));
        gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.6, thickness: 1.2, scale: 1, samples: high ? 12 : 8 });
        composer.insertPass(gtao, 1); built = true;
      }
      if (gtao) {
        if (fx.contact == null) { gtao.enabled = high; gtao.blendIntensity = 0.35; }
        else { gtao.enabled = fx.contact > 0; gtao.blendIntensity = 0.35 * Math.min(1.25, fx.contact * 1.15); }
      }
      // light shafts: High has them faint (RAYS.strength); a preset sets 0..1 of a slightly stronger most (still faint: rule 75)
      if (fx.rays != null && fx.rays > 0 && !rays) { rays = new ShaderPass(RaysShader); composer.insertPass(rays, before(depth || safe)); built = true; }
      if (rays) { const k = fx.rays == null ? (high ? 0.8 : 0) : fx.rays; rays.enabled = k > 0; rays.uniforms.uStrength.value = fx.rays == null ? RAYS.strength : RAYS.strength * 1.25 * k; }
      // distance blur: needs the scene's depth, so the scene target gains a depth texture the first time
      if (fx.depth > 0 && !depth) {
        const pr = renderer.getPixelRatio();
        let sd = composer.passes[0];
        if (!(sd instanceof SceneDepthPass)) { sd = new SceneDepthPass(scene, camera, Math.max(1, view.size.w * pr), Math.max(1, view.size.h * pr), high ? 4 : 0); composer.passes[0].dispose?.(); composer.passes[0] = sd; }
        depth = new ShaderPass(DepthBlurShader);
        depth.uniforms.tDepth.value = sd.depthTexture;
        composer.insertPass(depth, before(safe)); built = true;
        post.setSize(view.size.w, view.size.h);
      }
      if (depth) { depth.enabled = fx.depth > 0; depth.uniforms.uStrength.value = fx.depth || 0; }
      return built;
    },
    setSize(W, H) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H); bloom.resolution.set(W / 2, H / 2); grade.uniforms.uAspect.value = W / Math.max(1, H); gtao?.setSize(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()); if (depth) depth.uniforms.uTexel.value.set(1 / Math.max(1, W * renderer.getPixelRatio()), 1 / Math.max(1, H * renderer.getPixelRatio())); },
    dispose() { composer.dispose(); },
  };
  post.setSize(w, h);
  return post;
}

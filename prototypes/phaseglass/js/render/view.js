// Phaseglass picture: three.js draws one full-screen field pass, then trails (frame feedback), bloom and a lens pass.
// The page hands it a "scene" every frame (lights, targets, rails, mirrors — plain numbers); nothing here knows rules.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { QUAD_VERT, FIELD_FRAG, TRAIL_FRAG, COPY_FRAG, LENS_FRAG } from './shaders.js';

export const QUALITY = {
  low: { ratio: 1, trails: false, bloom: false, lens: false, glow: 0.5 },
  medium: { ratio: 1.5, trails: true, bloom: true, lens: true, glow: 0.5 },      // glow: the bloom's size against the picture (it is soft: half is plenty)
  high: { ratio: 2, trails: true, bloom: true, lens: true, glow: 0.6 },
};
// What each strength of effects sets (Settings → Visuals). Nothing here flashes: every value is a steady amount.
export const LOOKS = {
  calm: { fx: 0, trail: 0, decay: 0, zoom: 1, rot: 0, hue: 0, chroma: 0, bloom: 0.22, speed: 0.55, drift: 0.004, grain: 0.012 },
  vivid: { fx: 1, trail: 0.7, decay: 0.9, zoom: 0.992, rot: 0.0012, hue: 0.03, chroma: 0.05, bloom: 0.34, speed: 1.6, drift: 0.012, grain: 0.02 },
  wild: { fx: 2, trail: 0.92, decay: 0.955, zoom: 0.984, rot: 0.004, hue: 0.1, chroma: 0.12, bloom: 0.42, speed: 2.1, drift: 0.035, grain: 0.028 },
};
// The chapters' colours: a phase for the cosine palette.
export const PALETTES = { 'first-light': 0.44, title: 0.2 };                      // where on the hue wheel still water sits

const vec4s = n => Array.from({ length: n }, () => new THREE.Vector4());

/** Trails pass: keeps the last frame it made and blends the new one over a zoomed, turned copy of it. */
class TrailPass extends Pass {
  constructor() {
    super();
    this.uniforms = { tDiffuse: { value: null }, tPrev: { value: null }, uDecay: { value: 0.9 }, uZoom: { value: 0.99 }, uRot: { value: 0.001 }, uMix: { value: 0.7 }, uAspect: { value: 1 }, uHue: { value: 0 } };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ name: 'pg-trail', uniforms: this.uniforms, vertexShader: QUAD_VERT, fragmentShader: TRAIL_FRAG, depthTest: false, depthWrite: false }));
    this.copyU = { tDiffuse: { value: null } };
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({ name: 'pg-copy', uniforms: this.copyU, vertexShader: QUAD_VERT, fragmentShader: COPY_FRAG, depthTest: false, depthWrite: false }));
    const opt = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt);
    this.fresh = true;
  }
  setSize(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); this.uniforms.uAspect.value = w / Math.max(1, h); this.fresh = true; }
  reset() { this.fresh = true; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tPrev.value = this.fresh ? readBuffer.texture : this.a.texture;
    this.fresh = false;
    renderer.setRenderTarget(this.b); this.quad.render(renderer);
    this.copyU.tDiffuse.value = this.b.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.copy.render(renderer);
    const t = this.a; this.a = this.b; this.b = t;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.quad.dispose(); this.copy.dispose(); }
}

/** The field pass: ignores its input and draws the waves and the pieces. */
class FieldPass extends Pass {
  constructor(uniforms) {
    super();
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ name: 'pg-field', uniforms, vertexShader: QUAD_VERT, fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false }));
  }
  render(renderer, writeBuffer) { renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer); }
  dispose() { this.quad.dispose(); }
}

export function createView(canvas, { reserve = () => ({ top: 56, bottom: 64 }) } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;          // the shaders write display colours themselves
  renderer.autoClear = false;
  renderer.debug.checkShaderErrors = true;

  const U = {
    uRes: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector2() }, uScale: { value: 40 }, uTime: { value: 0 }, uClock: { value: 0 },
    uEm: { value: vec4s(16) }, uEmCount: { value: 0 }, uK: { value: new THREE.Vector2(Math.PI, Math.PI) }, uToneN: { value: new THREE.Vector2(1, 0) },
    uSrc: { value: vec4s(6) }, uSrcB: { value: vec4s(6) }, uSrcCount: { value: 0 },
    uTg: { value: vec4s(8) }, uTgI: { value: new Array(8).fill(0) }, uTgCount: { value: 0 },
    uRail: { value: vec4s(4) }, uRailCount: { value: 0 }, uMir: { value: vec4s(2) }, uMirCount: { value: 0 },
    uRip: { value: vec4s(4) }, uHint: { value: new THREE.Vector4() }, uGate: { value: new THREE.Vector2(0.72, 0.12) },
    uSpeed: { value: 1.6 }, uPal: { value: 0 }, uPalD: { value: new THREE.Vector3(0.44, 0.44 + 1 / 3, 0.44 + 2 / 3) }, uFx: { value: 1 }, uSolve: { value: -1 }, uFrame: { value: 1 }, uGain: { value: 1 }, uRings: { value: 1 },
  };
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
  const composer = new EffectComposer(renderer, target);
  const field = new FieldPass(U), trail = new TrailPass();
  let V = null;
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.55, 0.7);
  const lensU = { tDiffuse: { value: null }, uChroma: { value: 0.05 }, uVig: { value: 0.9 }, uGrain: { value: 0.02 }, uTime: { value: 0 }, uDim: { value: 0 } };
  const lens = new ShaderPass(new THREE.ShaderMaterial({ name: 'pg-lens', uniforms: lensU, vertexShader: QUAD_VERT, fragmentShader: LENS_FRAG, depthTest: false, depthWrite: false }));
  // the bloom is the dearest pass (measured: tests/r0-gpu.mjs), and a glow does not need the pixels: it works smaller
  const bloomSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSize(Math.max(8, Math.round(w * QUALITY[V?.quality || 'medium'].glow)), Math.max(8, Math.round(h * QUALITY[V?.quality || 'medium'].glow)));
  composer.addPass(field); composer.addPass(trail); composer.addPass(bloom); composer.addPass(lens);

  V = {
    renderer, uniforms: U, quality: 'medium', look: 'vivid', motion: 1, css: { w: 1, h: 1 }, scale: 40, center: { x: 0, y: 0 }, ratio: 1,
    palShift: 0, waveTime: 0, clock: 0, dim: 0, dimTo: 0,
  };
  const ripples = [];                                                // { x, y, t0, s }

  V.setQuality = q => { V.quality = QUALITY[q] ? q : 'medium'; V.resize(true); };
  V.setLook = (look, motion = 1) => { V.look = LOOKS[look] ? look : 'vivid'; V.motion = motion; trail.reset(); };

  V.resize = (force = false) => {
    const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight);
    const Q = QUALITY[V.quality], ratio = Math.min(window.devicePixelRatio || 1, Q.ratio);
    if (!force && w === V.css.w && h === V.css.h && ratio === V.ratio) return;
    V.css = { w, h }; V.ratio = ratio;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    const r = reserve(), free = Math.max(120, h - r.top - r.bottom);
    V.scale = Math.min(w / 9, free / 13.6);                           // CSS pixels per unit: the field's 9 × 13.6 always fits
    V.center = { x: w / 2, y: r.top + free / 2 };
    U.uRes.value.set(Math.round(w * ratio), Math.round(h * ratio));
    U.uScale.value = V.scale * ratio; U.uCenter.value.set(V.center.x * ratio, V.center.y * ratio);
    trail.reset();
  };
  V.toScreen = (x, y) => [V.center.x + x * V.scale, V.center.y + y * V.scale];
  V.toWorld = (cx, cy) => [(cx - V.center.x) / V.scale, (cy - V.center.y) / V.scale];

  V.ripple = (x, y, s = 1) => { ripples.push({ x, y, t0: V.clock, s }); if (ripples.length > 4) ripples.shift(); };
  V.clearTrails = () => trail.reset();
  V.setDim = d => { V.dimTo = d; };
  V.setPalette = id => { const o = PALETTES[id] ?? PALETTES['first-light']; U.uPalD.value.set(o, o + 1 / 3, o + 2 / 3); };

  /**
   * Draw one frame. scene = { emitters: [{x, y, sign, tone}], k: [k0, k1], toneN: [n0, n1], sources: [{x, y, kind, flip,
   * picked, flips, pulse}], targets: [{x, y, still, fill, I}], rails: [[x1, y1, x2, y2]], mirrors: [{x1, y1, x2, y2}],
   * hint: {x, y, a} | null, solved: seconds | -1, gate: [bright, still], frame: 0..1 }
   */
  V.draw = (scene, dt) => {
    V.resize();
    const L = LOOKS[V.look], Q = QUALITY[V.quality], slow = V.motion;
    V.clock += dt; V.waveTime += dt * slow; V.palShift += dt * L.drift * slow;
    V.dim += (V.dimTo - V.dim) * Math.min(1, dt * 6);
    U.uTime.value = V.waveTime; U.uClock.value = V.clock * (0.25 + 0.75 * slow); U.uSpeed.value = L.speed; U.uPal.value = V.palShift % 1; U.uFx.value = L.fx;
    const em = scene.emitters || [];
    U.uEmCount.value = Math.min(16, em.length);
    for (let i = 0; i < U.uEmCount.value; i++) U.uEm.value[i].set(em[i].x, em[i].y, em[i].sign, em[i].tone || 0);
    U.uK.value.set(scene.k?.[0] || Math.PI, scene.k?.[1] || Math.PI); U.uToneN.value.set(scene.toneN?.[0] || 0, scene.toneN?.[1] || 0);
    const src = scene.sources || [];
    U.uSrcCount.value = Math.min(6, src.length);
    for (let i = 0; i < U.uSrcCount.value; i++) { const s = src[i]; U.uSrc.value[i].set(s.x, s.y, s.kind, s.flip ? 1 : 0); U.uSrcB.value[i].set(s.picked ? 1 : 0, s.flips ? 1 : 0, s.pulse || 0, 0); }
    const tg = scene.targets || [];
    U.uTgCount.value = Math.min(8, tg.length);
    for (let i = 0; i < U.uTgCount.value; i++) { const t = tg[i]; U.uTg.value[i].set(t.x, t.y, t.still ? 1 : 0, t.fill || 0); U.uTgI.value[i] = t.I || 0; }
    const rails = scene.rails || [];
    U.uRailCount.value = Math.min(4, rails.length);
    for (let i = 0; i < U.uRailCount.value; i++) U.uRail.value[i].set(...rails[i]);
    const mir = scene.mirrors || [];
    U.uMirCount.value = Math.min(2, mir.length);
    for (let i = 0; i < U.uMirCount.value; i++) U.uMir.value[i].set(mir[i].x1, mir[i].y1, mir[i].x2, mir[i].y2);
    for (let i = 0; i < 4; i++) { const r = ripples[i]; if (r) U.uRip.value[i].set(r.x, r.y, V.clock - r.t0, r.s); else U.uRip.value[i].set(0, 0, 9, 0); }
    while (ripples.length && V.clock - ripples[0].t0 > 0.95) ripples.shift();
    const h = scene.hint; U.uHint.value.set(h?.x || 0, h?.y || 0, h?.a || 0, 0);
    U.uSolve.value = scene.solved ?? -1; U.uFrame.value = scene.frame ?? 1; U.uGain.value = scene.gain ?? 1;
    if (scene.gate) U.uGate.value.set(scene.gate[0], scene.gate[1]);

    const calmMotion = slow < 0.5;
    U.uRings.value = calmMotion ? 0 : 1;
    trail.enabled = Q.trails && L.trail > 0 && !calmMotion;
    const tu = trail.uniforms; tu.uDecay.value = L.decay; tu.uZoom.value = L.zoom; tu.uRot.value = L.rot; tu.uMix.value = L.trail; tu.uHue.value = L.hue;
    bloom.enabled = Q.bloom; bloom.strength = L.bloom;
    lensU.uChroma.value = Q.lens ? L.chroma : 0; lensU.uGrain.value = Q.lens ? L.grain : 0; lensU.uTime.value = V.clock; lensU.uDim.value = V.dim;
    composer.render(dt);
  };

  /** Compile every shader now (behind the loading card), so the first frame of play does not stall. */
  V.warm = () => { V.resize(true); const keep = [trail.enabled, bloom.enabled]; V.draw({ frame: 0 }, 0.016); trail.enabled = keep[0]; bloom.enabled = keep[1]; };
  V.dispose = () => { field.dispose(); trail.dispose(); bloom.dispose(); lens.dispose(); target.dispose(); renderer.dispose(); };
  V.resize(true);
  return V;
}

// Phaseglass picture: three.js draws one full-screen field pass, then trails (frame feedback), bloom and a lens pass.
// The page hands it a "scene" every frame (lights, targets, rails, mirrors — plain numbers); nothing here knows rules.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { QUAD_VERT, FIELD_FRAG, TRAIL_FRAG, COPY_FRAG, LENS_FRAG } from './shaders.js';
import { MOODS, DEFAULT_MOOD, moodOf } from './moods.js';
import { PITCH_K, TAU } from '../rules/field.js';

export const QUALITY = {
  low: { ratio: 1, trails: false, bloom: false, lens: false, glow: 0.5 },
  medium: { ratio: 1.5, trails: true, bloom: true, lens: true, glow: 0.5 },      // glow: the bloom's size against the picture (it is soft: half is plenty)
  high: { ratio: 2, trails: true, bloom: true, lens: true, glow: 0.6 },
};
// What each strength of effects sets (Settings → Visuals). Nothing here flashes: every value is a steady amount.
export const LOOKS = {
  // sway: how far the colours lean back and forth (they stay the chapter's own); cycle: Wild lets them run right round.
  // burst: how strongly a solve folds the trails into a kaleidoscope (0 = not at all: Calm has no trails).
  calm: { fx: 0, trail: 0, decay: 0, zoom: 1, rot: 0, hue: 0, chroma: 0, bloom: 0.22, speed: 0.55, sway: 0.03, cycle: 0, grain: 0.012, burst: 0 },
  vivid: { fx: 1, trail: 0.7, decay: 0.9, zoom: 0.992, rot: 0.0012, hue: 0.03, chroma: 0.05, bloom: 0.34, speed: 1.6, sway: 0.09, cycle: 0, grain: 0.02, burst: 0.65 },
  wild: { fx: 2, trail: 0.92, decay: 0.955, zoom: 0.984, rot: 0.004, hue: 0.1, chroma: 0.12, bloom: 0.42, speed: 2.1, sway: 0.12, cycle: 0.03, grain: 0.028, burst: 1 },
};

const vec4s = n => Array.from({ length: n }, () => new THREE.Vector4());

/** Trails pass: keeps the last frame it made and blends the new one over a zoomed, turned copy of it. */
class TrailPass extends Pass {
  constructor() {
    super();
    this.uniforms = { tDiffuse: { value: null }, tPrev: { value: null }, uDecay: { value: 0.9 }, uZoom: { value: 0.99 }, uRot: { value: 0.001 }, uMix: { value: 0.7 }, uAspect: { value: 1 }, uHue: { value: 0 }, uSpin: { value: 0 }, uBurst: { value: new THREE.Vector4(0.5, 0.5, 6, 0) } };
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
    uEm: { value: vec4s(16) }, uEmB: { value: Array.from({ length: 16 }, () => new THREE.Vector2(1, 0)) }, uEmCount: { value: 0 }, uK: { value: new THREE.Vector2(Math.PI, Math.PI) }, uToneN: { value: new THREE.Vector2(1, 0) }, uNorm: { value: new THREE.Vector2(1, 1) },
    uSrc: { value: vec4s(6) }, uSrcB: { value: vec4s(6) }, uSrcC: { value: vec4s(6) }, uSrcCount: { value: 0 },
    uTg: { value: vec4s(8) }, uTgI: { value: new Array(8).fill(0) }, uTgCount: { value: 0 },
    uRail: { value: vec4s(4) }, uRailCount: { value: 0 }, uMir: { value: vec4s(2) }, uMirB: { value: vec4s(2) }, uMirCount: { value: 0 }, uShade: { value: 1 }, uKal: { value: new THREE.Vector4() },
    uRip: { value: vec4s(4) }, uHint: { value: new THREE.Vector4() }, uHintB: { value: new THREE.Vector4() }, uGate: { value: new THREE.Vector2(0.72, 0.12) },
    uSpeed: { value: 1.6 }, uPal: { value: 0 }, uRamp: { value: MOODS[DEFAULT_MOOD].ramp.map(c => new THREE.Vector3(...c)) }, uBg: { value: new THREE.Vector3(...MOODS[DEFAULT_MOOD].bg) }, uFacet: { value: 0 }, uSilk: { value: 0 },
    uRampB: { value: MOODS.colours.rampB.map(c => new THREE.Vector3(...c)) }, uDuo: { value: 0 }, uTgB: { value: new Array(8).fill(0) }, uSrcD: { value: vec4s(6) },
    uFold: { value: new THREE.Vector4(0, 0, 6, 0) }, uSolveC: { value: new THREE.Vector3(0, 0, 1) }, uFx: { value: 1 }, uSolve: { value: -1 }, uFrame: { value: 1 }, uGain: { value: 1 }, uRings: { value: 1 },
    uPath: { value: vec4s(4) }, uPathB: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) }, uPathCount: { value: 0 }, uFlow: { value: 0 }, uFoldRot: { value: 0 },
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
    palShift: 0, waveTime: 0, clock: 0, dim: 0, dimTo: 0, mood: DEFAULT_MOOD, burst: 0,
  };
  // the mood in use, eased toward the chapter's (so walking into a new chapter is a slow change of light, never a cut)
  const M = { facet: 0, shade: 1, turn: 1, silk: 0, breathe: 0, duo: 0, hue: 0, chroma: 1, flow: 0, swirl: 1, gain: 1 };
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
    const fit = r.fit || { w: 9, h: 13.6 };                            // (the map on a wide screen asks for a wider box)
    V.scale = Math.min(w / fit.w, free / fit.h);                      // CSS pixels per unit: the field's 9 × 13.6 always fits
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
  /** The chapter whose colours and flavour the picture takes; `now` = at once (the first frame), else over about a second. */
  V.setMood = (id, now = false) => {
    V.mood = MOODS[id] ? id : DEFAULT_MOOD;
    if (now) { const m = moodOf(V.mood); m.ramp.forEach((c, i) => U.uRamp.value[i].set(...c)); U.uBg.value.set(...m.bg); M.facet = m.facet; M.shade = m.shade; M.turn = m.turn; M.silk = m.silk || 0; M.breathe = m.breathe || 0; M.duo = m.duo || 0; M.hue = m.trailHue || 0; M.chroma = m.chroma || 1; M.flow = m.flow || 0; M.swirl = m.swirl || 1; M.gain = m.gain || 1; if (m.rampB) m.rampB.forEach((c, i) => U.uRampB.value[i].set(...c)); }
  };

  /**
   * Draw one frame. scene = { emitters: [{x, y, sign, tone}], k: [k0, k1], toneN: [n0, n1], sources: [{x, y, kind, flip,
   * picked, flips, pulse}], targets: [{x, y, still, fill, I}], rails: [[x1, y1, x2, y2]], mirrors: [{x1, y1, x2, y2}],
   * hint: {x, y, a} | null, solved: seconds | -1, gate: [bright, still], frame: 0..1 }
   */
  V.draw = (scene, dt) => {
    V.resize();
    const L = LOOKS[V.look], Q = QUALITY[V.quality], slow = V.motion;
    V.clock += dt; V.waveTime += dt * slow; V.palShift += dt * slow;
    V.dim += (V.dimTo - V.dim) * Math.min(1, dt * 6);
    U.uTime.value = V.waveTime; U.uClock.value = V.clock * (0.25 + 0.75 * slow); U.uSpeed.value = L.speed; U.uFx.value = L.fx;
    U.uPal.value = L.sway * Math.sin(V.palShift * 0.11) + (L.cycle * V.palShift) % 2;
    const mood = moodOf(V.mood), ease = Math.min(1, dt * 1.6);
    mood.ramp.forEach((c, i) => { const v = U.uRamp.value[i]; v.set(v.x + (c[0] - v.x) * ease, v.y + (c[1] - v.y) * ease, v.z + (c[2] - v.z) * ease); });
    U.uBg.value.set(U.uBg.value.x + (mood.bg[0] - U.uBg.value.x) * ease, U.uBg.value.y + (mood.bg[1] - U.uBg.value.y) * ease, U.uBg.value.z + (mood.bg[2] - U.uBg.value.z) * ease);
    M.facet += (mood.facet - M.facet) * ease; M.shade += (mood.shade - M.shade) * ease; M.turn += (mood.turn - M.turn) * ease; M.silk += ((mood.silk || 0) - M.silk) * ease; M.breathe += ((mood.breathe || 0) - M.breathe) * ease;
    M.duo += ((mood.duo || 0) - M.duo) * ease; M.hue += ((mood.trailHue || 0) - M.hue) * ease; M.chroma += ((mood.chroma || 1) - M.chroma) * ease; M.flow += ((mood.flow || 0) - M.flow) * ease; M.swirl += ((mood.swirl || 1) - M.swirl) * ease; M.gain += ((mood.gain || 1) - M.gain) * ease;
    if (mood.rampB) mood.rampB.forEach((c, i) => { const v = U.uRampB.value[i]; v.set(v.x + (c[0] - v.x) * ease, v.y + (c[1] - v.y) * ease, v.z + (c[2] - v.z) * ease); });
    U.uDuo.value = M.duo; U.uFlow.value = M.flow * (scene.flow ?? 1);
    const paths = scene.paths || [];
    U.uPathCount.value = Math.min(4, paths.length);
    for (let i = 0; i < U.uPathCount.value; i++) { const q = paths[i]; U.uPath.value[i].set(q.x, q.y, q.a, q.b); U.uPathB.value[i].set(q.kind, q.held ? 1 : 0); }
    U.uFacet.value = M.facet * (scene.facet ?? 1); U.uShade.value = M.shade;
    const calmMotion = slow < 0.5;
    U.uSilk.value = M.silk * (scene.silk ?? 1) * (calmMotion ? 0.35 : 1);
    const em = scene.emitters || [];
    U.uEmCount.value = Math.min(16, em.length);
    // a light's pitch (rules/field.js): its ripples sit PITCH_K closer a step, and its arrow drifts a whole turn a beat
    const turn = scene.turn || 0, tf = turn - Math.floor(turn);
    for (let i = 0; i < U.uEmCount.value; i++) { const p = em[i].pitch || 0; U.uEm.value[i].set(em[i].x, em[i].y, em[i].sign, em[i].tone || 0); U.uEmB.value[i].set(1 + PITCH_K * p, em[i].phase ?? -TAU * ((tf * p) % 1)); }
    U.uK.value.set(scene.k?.[0] || Math.PI, scene.k?.[1] || Math.PI); U.uToneN.value.set(scene.toneN?.[0] || 0, scene.toneN?.[1] || 0);
    const nrm = n => (n >= 2 ? 2 * n : 1);                             // (rules/field.js norm; a scene may bring its own)
    U.uNorm.value.set(scene.norm?.[0] || nrm(scene.toneN?.[0] || 0), scene.norm?.[1] || nrm(scene.toneN?.[1] || 0));
    const src = scene.sources || [];
    U.uSrcCount.value = Math.min(6, src.length);
    for (let i = 0; i < U.uSrcCount.value; i++) { const s = src[i]; U.uSrc.value[i].set(s.x, s.y, s.kind, s.flip ? 1 : 0); U.uSrcB.value[i].set(s.picked ? 1 : 0, s.flips ? 1 : 0, s.pulse || 0, s.tone || 0); U.uSrcC.value[i].set(s.pitch || 0, s.hues ? -s.hues.length : s.tunes || 0, s.hues ? s.hues.indexOf(s.tone || 0) : s.tuneAt || 0, Math.sin(TAU * tf * (s.pitch || 0))); if (s.hues) U.uSrcD.value[i].set(s.hues[0] || 0, s.hues[1] || 0, s.hues[2] || 0, 0); }
    const tg = scene.targets || [];
    U.uTgCount.value = Math.min(8, tg.length);
    for (let i = 0; i < U.uTgCount.value; i++) { const t = tg[i]; U.uTg.value[i].set(t.x, t.y, t.still ? 1 : 0, t.fill || 0); U.uTgI.value[i] = t.I || 0; U.uTgB.value[i] = t.tone || 0; }
    const rails = scene.rails || [];
    U.uRailCount.value = Math.min(4, rails.length);
    for (let i = 0; i < U.uRailCount.value; i++) U.uRail.value[i].set(...rails[i]);
    const mir = scene.mirrors || [];
    U.uMirCount.value = Math.min(2, mir.length);
    for (let i = 0; i < U.uMirCount.value; i++) { U.uMir.value[i].set(mir[i].x1, mir[i].y1, mir[i].x2, mir[i].y2); U.uMirB.value[i].set(mir[i].ray || 0, mir[i].soft ? 1 : 0, 0, 0); }
    const kal = scene.kal; U.uKal.value.set(kal?.x || 0, kal?.y || 0, kal?.a0 || 0, kal?.seg || 0);
    const fold = scene.fold; U.uFold.value.set(fold?.x || 0, fold?.y || 0, fold?.n || 6, calmMotion ? 0 : fold?.a || 0); U.uFoldRot.value = fold?.rot || 0;
    for (let i = 0; i < 4; i++) { const r = ripples[i]; if (r) U.uRip.value[i].set(r.x, r.y, V.clock - r.t0, r.s); else U.uRip.value[i].set(0, 0, 9, 0); }
    while (ripples.length && V.clock - ripples[0].t0 > 0.95) ripples.shift();
    const h = scene.hint; U.uHint.value.set(h?.x || 0, h?.y || 0, h?.a || 0, 0); U.uHintB.value.set(h?.fx || 0, h?.fy || 0, h && h.fx != null ? 1 : 0, 0);
    const sat = scene.solveAt || [0, 0]; U.uSolveC.value.set(sat[0], sat[1], 1);
    U.uSolve.value = scene.solved ?? -1; U.uFrame.value = scene.frame ?? 1; U.uGain.value = (scene.gain ?? 1) * M.gain;                         // (a mood may hold its water down a little: Last Chord, where two colours, ten lights and a sheen add up)
    if (scene.gate) U.uGate.value.set(scene.gate[0], scene.gate[1]);

    U.uRings.value = calmMotion ? 0 : 1;
    trail.enabled = Q.trails && L.trail > 0 && !calmMotion;
    // the solve: the trails fold into a kaleidoscope around the buds and run outward, then settle into a slow turning mandala
    const sv = scene.solved ?? -1, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    V.burst = sv < 0 || !trail.enabled ? 0 : L.burst * ss(0, 0.9, sv) * (1 - 0.7 * ss(2.2, 5.5, sv));
    const tu = trail.uniforms, bz = V.burst;
    // (the echo is dimmer than the frame it echoes, every time round: it thins out as it runs, and never piles up to white — lessons rule 75)
    // chapter 3: the trails draw in and out with the beat; chapter 5: with the level's own cycle
    const swing = scene.beats ? tf : scene.cycle ?? V.clock * 0.1;
    tu.uDecay.value = L.decay - 0.05 * bz;
    tu.uZoom.value = L.zoom - 0.02 * bz + M.breathe * 0.011 * Math.sin(TAU * swing) * (1 - bz);
    // R4: the four lines below had been swallowed by a comment since R2 (they sat on one long line after "//"), so the
    // trails never turned the chapter's way, Wild's trails were Vivid's, a solve's fold mixed no stronger, and chapter
    // 4's colours never turned round the wheel. tests/r4.test.mjs reads this file to keep them alive.
    tu.uRot.value = (L.rot + 0.003 * bz) * M.turn * M.swirl;           // (chapter 5: the trails swirl — its mood turns them harder)
    tu.uMix.value = L.trail + (0.9 - L.trail) * bz;
    // (two colours of light: the colours ARE the rule there, so the trails do not drift toward swapped channels — on Wild that greyed rose and blue alike, measured in tests/r4-wash.mjs — and their turn round the wheel is Vivid's on Wild too)
    tu.uHue.value = (L.hue + 0.03 * bz) * (1 - M.duo);
    tu.uSpin.value = M.hue * Math.min(1, L.fx);                                     // (chapter 4: every echo of the trails turns its colours a little further round the wheel)
    V.trailNow = { rot: tu.uRot.value, mix: tu.uMix.value, hue: tu.uHue.value, spin: tu.uSpin.value };      // (read by the browser check)
    const [bx, by] = V.toScreen(sat[0], sat[1]);
    tu.uBurst.value.set(0.5 + (bx / V.css.w - 0.5) * Math.min(1, bz * 2), 0.5 + (1 - by / V.css.h - 0.5) * Math.min(1, bz * 2), scene.burstN || mood.burstN || mood.fold, bz);
    bloom.enabled = Q.bloom; bloom.strength = L.bloom + 0.05 * bz;
    lensU.uChroma.value = Q.lens ? L.chroma * M.chroma : 0; lensU.uGrain.value = Q.lens ? L.grain : 0; lensU.uTime.value = V.clock; lensU.uDim.value = V.dim;
    composer.render(dt);
  };

  /** Compile every shader now (behind the loading card), so the first frame of play does not stall. */
  V.warm = () => { V.resize(true); const keep = [trail.enabled, bloom.enabled]; V.draw({ frame: 0 }, 0.016); trail.enabled = keep[0]; bloom.enabled = keep[1]; };
  /** Draw `scene` again without moving time on, and hand back the canvas: its picture is there to copy until this task ends. */
  V.still = scene => { V.draw(scene, 1e-6); return canvas; };
  V.dispose = () => { field.dispose(); trail.dispose(); bloom.dispose(); lens.dispose(); target.dispose(); renderer.dispose(); };
  V.resize(true);
  return V;
}

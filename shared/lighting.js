// Shared lighting (2026-12-27, the kit-wide lighting round) — ONE place for the things every 3D kit and game lit the same
// way by hand: the tone mapping, the shadow bias, cascaded sun shadows for big worlds, ambient occlusion (GTAO) and a
// cheap height fog. Import it BEFORE the first frame is drawn (it adds a few lines to three.js's shader chunks; a page
// that never calls the parts below looks exactly as before, apart from the tone mapping it opts into).
//
//   import { createLighting } from '../shared/lighting.js';
//   const lit = createLighting({ THREE, renderer, scene, camera, quality: 'high' | 'medium' | 'low', coarse });
//   lit.tone({ exposure, saturation: 1.2, contrast: 1.5, gain: 2.1 })   AgX (Blender's film look) + a "look" on top; the
//                                         defaults were fitted to ACES's mid greys and darks, so a page's own exposure
//                                         (and its day / night exposure changes) carry over as they were
//   lit.fitShadow(light, { k: 1 })        bias + normal bias from the shadow map's texel size (call again after resizing
//                                         the light's box); k > 1 for leaves and grass cards, < 1 for crisp small things
//   lit.cascades({ sun, far: 600, margin: 300 })   cascaded sun shadows (three's CSM): sharp near, reaching far; the sun
//                                         stays the page's own light (its colour, strength and direction are copied each
//                                         frame); count + map size from the quality (phones fewer and smaller); the far
//                                         maps are redrawn every 2nd / 4th frame (stagger: [1, 3, 6] picks the rates,
//                                         false = every frame); farMin: 8 = the far maps draw only things
//                                         at least 8 m across the middle (buildings, hills), not poles, cars or kerbs
//   lit.fog({ density, falloff, base, max, tint })  height fog (tint: its colour × the fog colour, a number or [r,g,b]): thick in the low ground, thin above `base` (cheap: a few lines
//                                         in the fog code every material already runs); lit.fog(null) turns it off
//   lit.setAO(on, { radius, intensity })  GTAO (three's GTAOPass on the frame's own depth: no second scene drawing)
//   lit.render()                          instead of renderer.render(scene, camera) (draws through the AO when it is on)
//   lit.update()                          each frame before render (the cascades follow the camera and the sun)
//   lit.resize(w, h)                      after renderer.setSize
//   lit.unTone(color)                     the linear colour that shows as `color` after the tone mapping (skies painted
//                                         as they should look on screen keep that look whatever the exposure)
//   lit.stats                             { tone, cascades, mapSize, ao, fog, aoMs }
//   lit.defaults                          what this device gets by default: { ao, cascades, mapSize }
//
// The AgX look: three's AgXToneMapping alone reads greyer and dimmer than ACES; the look adds saturation and a
// contrast in AgX's own space (Blender's "Punchy" look is saturation 1.4, contrast 1.35). Fitted (tools/ test in
// tests/lighting.test.js) so darks, mid grey, grass, brick and skin land where ACES put them, while bright lamps,
// windows and sunlit white roll off softly instead of going flat yellow-white.
import { ShaderChunk, ShaderLib, CustomToneMapping, Vector3, Color, WebGLRenderTarget, SRGBColorSpace, DepthTexture, UnsignedIntType } from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { CSMShader } from 'three/addons/csm/CSMShader.js';
import { TONE, agxLook, agxInverse, fitShadow, lightingDefaults } from './lighting-math.js';
export { agxLook, agxInverse, fitShadow, lightingDefaults };

// ---------------------------------------------------------------- shared uniform values (one object, every material)
// three.js copies a material's uniforms from ShaderLib when it compiles it; plain objects and typed arrays are kept by
// reference, so changing these values changes every material at once (no material list, no recompiling).
const FOG = { x: 0, y: 0.02, z: 0, w: 0.85 };         // density at the base, 1 / thickness (m), base height (m), most it hides
const FAR_LAYER = 29;                                   // (lit.cascades farMin: what the far maps draw)
const FOG_TINT = { x: 1, y: 1, z: 1 };                // the mist's colour = the fog colour × this (dusk / night: dimmer)
const CSM_N = { x: 0.25, y: 600 };                    // camera near, shadow far
const CSM_SPLITS = new Float32Array(8);               // (from, to) per cascade, as fractions of the shadow far
for (const id in ShaderLib) {
  const u = ShaderLib[id].uniforms; if (!u) continue;
  u.lookTone = { value: TONE };
  if (u.fogColor) { u.lookFog = { value: FOG }; u.lookFogTint = { value: FOG_TINT }; }
  if (u.directionalLights) { u.CSM_cascades = { value: CSM_SPLITS }; u.lookCsm = { value: CSM_N }; }
}
/** Uniforms for a page's own ShaderMaterial that includes three's fog / tone mapping chunks (merge into its uniforms). */
export const lightingUniforms = () => ({ lookTone: { value: TONE }, lookFog: { value: FOG }, lookFogTint: { value: FOG_TINT } });

// ---------------------------------------------------------------- tone mapping: AgX + look (CustomToneMapping)
const AGX_LOOK = `
uniform vec4 lookTone;
vec3 CustomToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
	const mat3 AgXOutsetMatrix = mat3( vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ), vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ), vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 ) );
	const float AgxMinEv = - 12.47393; const float AgxMaxEv = 4.026069;
	// a page's own ShaderMaterial without the lookTone uniform reads zeros: it gets the default look (same as the rest)
	vec4 lt = lookTone.w > 0.0 ? lookTone : vec4( 1.2, 1.5, 2.1, 1.0 );
	color *= toneMappingExposure * lt.z;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 ); color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = pow( max( color, vec3( 0.0 ) ), vec3( lt.y ) );
	float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = l + lt.x * ( color - l );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	return clamp( color, 0.0, 1.0 );
}`;
if (!ShaderChunk.tonemapping_pars_fragment.includes('lookTone'))
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', AGX_LOOK);

// ---------------------------------------------------------------- height fog (in three's own fog chunks)
if (!ShaderChunk.fog_pars_vertex.includes('vFogWorld')) {
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogWorld;\n#endif';
  // the world position from the view position (the view matrix is a turn + a move: its inverse is cheap)
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogWorld = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );\n#endif';
  ShaderChunk.fog_pars_fragment = ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogWorld;\n\tuniform vec4 lookFog;\n\tuniform vec3 lookFogTint;');
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	if ( lookFog.x > 0.0 ) {
		// fog density a·exp(-b·(y - base)) integrated along the ray from the eye (exact for any slope)
		vec3 fd = vFogWorld - cameraPosition; float fdist = length( fd );
		float fb = lookFog.y, fy = fb * fd.y;
		float fk = abs( fy ) > 1e-4 ? ( 1.0 - exp( - max( fy, - 20.0 ) ) ) / max( fy, - 20.0 ) : 1.0;
		float famount = lookFog.x * exp( - max( fb * ( cameraPosition.y - lookFog.z ), - 10.0 ) ) * fdist * fk;
		float fmist = ( 1.0 - exp( - famount ) ) * lookFog.w;
		// the mist first (in its own, dimmer colour at dusk and night), then the distance haze over it
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * ( lookFogTint.x + lookFogTint.y + lookFogTint.z > 0.0 ? lookFogTint : vec3( 1.0 ) ), fmist );
	}
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
}

// ---------------------------------------------------------------- cascades (three's CSM, made global)
const PLAIN = { pars: ShaderChunk.lights_pars_begin, frag: ShaderChunk.lights_fragment_begin };
const csmText = s => s.replace(/uniform float cameraNear;\s*uniform float shadowFar;/, 'uniform vec2 lookCsm;').replace(/\(shadowFar - cameraNear\)/g, '(lookCsm.y - lookCsm.x)');
function useCascadeChunks(n) {
  if (!n) { ShaderChunk.lights_pars_begin = PLAIN.pars; ShaderChunk.lights_fragment_begin = PLAIN.frag; return; }
  // every lit material of the page takes the cascade path (no per-material setup, nothing drawn N times too bright)
  ShaderChunk.lights_pars_begin = `#ifndef USE_CSM\n#define USE_CSM 1\n#define CSM_CASCADES ${n}\n#endif\n` + csmText(CSMShader.lights_pars_begin);
  ShaderChunk.lights_fragment_begin = csmText(CSMShader.lights_fragment_begin);
}
const refresh = scene => scene.traverse(o => { const m = o.material; if (!m) return; for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });

export function createLighting({ THREE, renderer, scene, camera, quality = 'medium', coarse = matchMedia?.('(pointer: coarse)').matches }) {
  const defaults = lightingDefaults(quality, coarse);
  const stats = { tone: 'agx', cascades: 0, mapSize: 0, ao: false, fog: false, aoMs: 0 };
  let csm = null, sunRef = null, csmOpt = null, ao = null, aoOn = false;
  const lastProj = { fov: 0, aspect: 0, near: 0, far: 0 };
  let frameNo = 0, tagged = new WeakSet();
  // far maps draw only big things (farMin: metres of radius): a city's thousands of poles, kerbs, cars and street trees
  // are too small to see in a shadow 300 m away, and drawing them into every map cost more than the rest together
  function tagFar() {
    const box = new THREE.Sphere(), min = csmOpt.farMin;
    scene.traverse(o => {
      if (!o.isMesh || !o.castShadow || tagged.has(o)) return; tagged.add(o);
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      const r = (g.boundingSphere?.radius || 0) * o.getWorldScale(box.center).x;
      if (r >= min) o.layers.enable(FAR_LAYER); else o.layers.disable(FAR_LAYER);
    });
  }
  const dir = new Vector3(), from = new Vector3();

  function tone({ exposure = renderer.toneMappingExposure, saturation = 1.2, contrast = 1.5, gain = 2.1 } = {}) {
    renderer.toneMapping = CustomToneMapping; renderer.toneMappingExposure = exposure;
    Object.assign(TONE, { x: saturation, y: contrast, z: gain, w: 1 });
  }
  function fog(o) {
    if (!o) { FOG.x = 0; stats.fog = false; return; }
    const { density = 0.002, falloff = 0.02, base = 0, max = 0.85, tint = 1 } = o;
    Object.assign(FOG, { x: density, y: falloff, z: base, w: max }); stats.fog = true;
    if (Array.isArray(tint)) Object.assign(FOG_TINT, { x: tint[0], y: tint[1], z: tint[2] }); else Object.assign(FOG_TINT, { x: tint, y: tint, z: tint });
  }
  function unTone(color, out = new Color()) {
    // the linear colour whose tone-mapped value is `color` (the curve undone step by step: lighting-math.js agxInverse)
    if (renderer.toneMapping !== CustomToneMapping) return out.copy(color);
    const x = agxInverse([color.r, color.g, color.b], renderer.toneMappingExposure);
    return out.setRGB(x[0], x[1], x[2]);
  }

  // ---- cascades
  function cascades(o) {
    if (csm) { csm.remove(); for (const l of csm.lights) l.shadow.dispose(); csm = null; if (sunRef) sunRef.visible = true; }
    const n = o === null || o?.count === 0 ? 0 : o?.count ?? defaults.cascades;
    if (!n || !o?.sun) { useCascadeChunks(0); refresh(scene); Object.assign(stats, { cascades: 0, mapSize: 0 }); sunRef = null; return null; }
    csmOpt = { far: 600, margin: 300, size: defaults.mapSize, k: 1, farMin: 0, ...o };
    sunRef = o.sun;
    csm = new CSM({ camera, parent: scene, cascades: n, maxFar: csmOpt.far, mode: 'practical', shadowMapSize: csmOpt.size,
      lightDirection: new Vector3(0, -1, 0), lightIntensity: sunRef.intensity, lightNear: 1, lightFar: csmOpt.far * 2 + csmOpt.margin * 2, lightMargin: csmOpt.margin });
    csm.lights.forEach((l, i) => { l.name = 'sun cascade'; if (i > 0 && csmOpt.farMin > 0) l.shadow.camera.layers.set(FAR_LAYER); });
    tagged = new WeakSet();
    sunRef.visible = false;                         // the page keeps setting its sun; the cascades carry its light
    useCascadeChunks(n); refresh(scene);
    lastProj.far = -1;
    Object.assign(stats, { cascades: n, mapSize: csmOpt.size });
    return csm;
  }
  function fitCascades() {
    csm.updateFrustums();
    CSM_N.x = camera.near; CSM_N.y = Math.min(camera.far, csm.maxFar);
    for (let i = 0; i < csm.cascades; i++) { const a = csm.breaks[i - 1] || 0, b = csm.breaks[i]; CSM_SPLITS[i * 2] = a; CSM_SPLITS[i * 2 + 1] = b; }
    for (const l of csm.lights) fitShadow(l, { k: csmOpt.k });
  }
  function update() {
    if (!csm) return;
    if (camera.fov !== lastProj.fov || camera.aspect !== lastProj.aspect || camera.near !== lastProj.near || camera.far !== lastProj.far) {
      Object.assign(lastProj, { fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far }); fitCascades();
    }
    sunRef.updateMatrixWorld(); sunRef.target.updateMatrixWorld();
    dir.setFromMatrixPosition(sunRef.target.matrixWorld).sub(from.setFromMatrixPosition(sunRef.matrixWorld)).normalize();
    csm.lightDirection.copy(dir);
    const on = sunRef.intensity > 0.001;
    // the near map every frame, the next every 2nd, the far one every 4th (staggered: never two far ones in one frame).
    // A map not redrawn keeps the matrix it was drawn with (three skips the light entirely), so it stays in place.
    frameNo++;
    csm.lights.forEach((l, i) => {
      l.color.copy(sunRef.color); l.intensity = sunRef.intensity; l.shadow.intensity = sunRef.shadow.intensity;
      const every = csmOpt.stagger === false ? 1 : Array.isArray(csmOpt.stagger) ? csmOpt.stagger[i] ?? 1 : 1 << i;
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = on && (every <= 1 || frameNo % every === (i * 7) % every || !l.shadow.map);
    });
    if (csmOpt.farMin > 0 && frameNo % 30 === 1) tagFar();
    camera.updateMatrixWorld();
    csm.update();
  }

  // ---- ambient occlusion (GTAO on the frame's own depth)
  // The frame is drawn into a target that three.js treats like the screen (tone mapping and the sRGB curve applied per
  // material, exactly as on the direct path: skies, glows and anything not tone mapped look the same), with its depth.
  // GTAO reads that depth (normals from it: no second drawing of the scene, alpha-cut leaves and wind-bent trees shade
  // where they are drawn), and one full-screen pass puts the picture on screen darkened by the AO.
  async function makeAO() {
    const { GTAOPass } = await import('three/addons/postprocessing/GTAOPass.js');
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const depth = new DepthTexture(size.x, size.y); depth.type = UnsignedIntType;
    const sceneRT = new WebGLRenderTarget(size.x, size.y, { samples: renderer.getContext().getContextAttributes().antialias ? 4 : 0, depthTexture: depth, colorSpace: SRGBColorSpace });
    sceneRT.isXRRenderTarget = true;                   // (three: "draw into this like the screen" — tone mapped, sRGB)
    sceneRT.texture.internalFormat = 'RGBA8';          // the sRGB-coded values stored as they are (and the MSAA copy matches)
    const pass = new GTAOPass(scene, camera, size.x, size.y);
    pass.setGBuffer(depth);
    pass.normalRenderTarget.setSize(1, 1); pass.normalRenderTarget.setSize = () => {};
    pass.output = GTAOPass.OUTPUT.Off;                 // the pass only makes the AO picture (pdRenderTarget)
    const mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: sceneRT.texture }, tAO: { value: pass.pdRenderTarget.texture }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tColor; uniform sampler2D tAO; uniform float uK; varying vec2 vUv; void main(){ vec4 c = texture2D(tColor, vUv); float a = texture2D(tAO, vUv).r; gl_FragColor = vec4(c.rgb * mix(1.0, a, uK), 1.0); }',
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
    const qScene = new THREE.Scene(); qScene.add(quad);
    const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    ao = { pass, sceneRT, mat, size, draw() { renderer.render(qScene, qCam); },
      setSize(w, h) { sceneRT.setSize(w, h); pass.setSize(w, h); },
      dispose() { sceneRT.dispose(); pass.dispose(); mat.dispose(); } };
    return ao;
  }
  let aoParams = {};
  async function setAO(on, o = null) {
    if (o) aoParams = o;                               // (no settings: the page's last ones)
    const { radius = 2, intensity = 1, thickness = 1, scale = 1, falloff = 1 } = aoParams;
    aoOn = !!on; stats.ao = aoOn;
    if (!aoOn) return;
    if (!ao) await makeAO();
    ao.pass.updateGtaoMaterial({ radius, distanceExponent: 1, thickness, scale, distanceFallOff: falloff });
    ao.mat.uniforms.uK.value = intensity;
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()); ao.setSize(s.x, s.y);
  }
  function resize() { if (ao) { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); ao.setSize(s.x, s.y); } if (csm) lastProj.far = -1; }
  const t = { a: 0, n: 0 };
  function render(sc = scene, cam = camera) {
    if (!aoOn || !ao) { renderer.render(sc, cam); return; }
    const t0 = performance.now();
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(ao.sceneRT); renderer.render(sc, cam);
    ao.pass.camera = cam; ao.pass.render(renderer, null, null);
    renderer.setRenderTarget(null); ao.draw();
    renderer.setRenderTarget(prev);
    t.a += performance.now() - t0; if (++t.n >= 60) { stats.aoMs = +(t.a / t.n).toFixed(2); t.a = t.n = 0; }
  }

  // a page's own sky dome (tool-stage.js) reads this to show its colours as painted under the tone curve
  renderer.sharedLighting = { unTone, uniforms: lightingUniforms };
  const api = { tone, fog, unTone, fitShadow, cascades, update, setAO, render, resize, stats, defaults, get csm() { return csm; }, get aoOn() { return aoOn; } };
  globalThis.__lighting = api;        // (tests and frame-time probes: the page's lighting)
  return api;
}

/**
 * The ☰ rows for a kit page without its own Graphics menu (tool header): Ambient shade (GTAO) and Low mist, kept on
 * this device per page. ao = GTAO settings for this page's scale; mist = (on) => the page's fog on / off, or null.
 * Returns { ao, mist } as chosen (defaults: AO on desktop High, off on phones — aoDefault for a page's own quality
 * setting, e.g. tool-stage's Picture quality; mist on).
 */
export async function lightingMenu(lit, { id, ao = {}, mist = null, head = null, aoDefault = lit.defaults.ao } = {}) {
  const key = 'lighting.' + id;
  let saved = {}; try { saved = JSON.parse(globalThis.localStorage?.getItem(key) || '{}') || {}; } catch { /* blocked storage */ }
  const state = { ao: saved.ao ?? aoDefault, mist: saved.mist ?? true };
  const save = () => { try { globalThis.localStorage?.setItem(key, JSON.stringify(state)); } catch { /* blocked storage */ } };
  await lit.setAO(state.ao, ao); mist?.(state.mist);
  if (!head) { try { head = (await import('./tool-header.js')).currentHeader(); } catch { head = null; } }
  const rows = [{ seg: true, label: 'Ambient shade', options: [['off', 'Off'], ['on', 'On']], value: () => (state.ao ? 'on' : 'off'),
    pick: v => { state.ao = v === 'on'; save(); lit.setAO(state.ao, ao); }, note: 'Soft shade where things meet (GTAO). About a millisecond a frame on a desktop; off on phones unless you turn it on.' }];
  if (mist) rows.push({ seg: true, label: 'Low mist', options: [['off', 'Off'], ['on', 'On']], value: () => (state.mist ? 'on' : 'off'),
    pick: v => { state.mist = v === 'on'; save(); mist(state.mist); }, note: 'Haze lying in the low ground. Costs next to nothing.' });
  head?.addMenu?.(...rows);
  return state;
}

// Girderfall — the picture. Everything the physics worker reports (pieces, glass, ropes, charges, cranes) is drawn
// here: instanced, physically shaded parts with textures made in code, a real sky with a low sun and soft shadows,
// offices lit behind the glass, girders drawn bent, and (Medium / High) ambient occlusion, bloom and a colour grade.
// The view is driven only by what it is told (spawn / remove / poses / events), so a replay is the same messages again.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { makeTextures, girderGeometry } from './textures.js';
import { arcPoint, slewForScreen } from '../rules/crane.js';
import { VEHICLES } from '../rules/vehicles.js';
import { buildVehicle } from './vehicles.js';
import { createFx, MAT_COLOR } from './fx.js';
import { createBackdrop, metreMaterial, buildCrane, chargeMesh, ropeMesh, winchMesh, goalFrame, keepFrame, siteEdge } from './props.js';

export const LOOKS = {
  golden: { elev: 14, azim: 352, turbidity: 5.5, rayleigh: 2.4, sun: 0xffc794, sunPower: 5.5, sky: 0x9fb6d8, bounce: 0x6a5846, hemi: 0.8, fog: 0xd9b79c, density: 0.0026, exposure: 0.8, cityLit: 1.1, lamps: 1.6, interior: 2.6, env: 0.9 },
  day: { elev: 40, azim: 335, turbidity: 3, rayleigh: 1.1, sun: 0xfff2e0, sunPower: 4.2, sky: 0xa9c8f0, bounce: 0x6e6a60, hemi: 0.9, fog: 0xc9d8e8, density: 0.0019, exposure: 0.8, cityLit: 0.15, lamps: 0.3, interior: 1.2, env: 1 },
  // R5 (Act 2's Night Strip): moonlight for the shadows, the sky's own sun below the horizon, the city and signs lit
  night: { elev: 30, skyElev: 1.2, azim: 150, turbidity: 3, rayleigh: 3, sun: 0xaec4ff, sunPower: 3.2, sky: 0x4660a0, bounce: 0x3a3248, hemi: 1.4, fog: 0x283252, density: 0.0019, exposure: 1.1, cityLit: 1.5, lamps: 4, interior: 3.4, env: 0.8, back: 0.22 },
  dusk: { elev: 5.5, azim: 12, turbidity: 7, rayleigh: 3, sun: 0xff9a66, sunPower: 5, sky: 0x7f92c4, bounce: 0x4a3e52, hemi: 1.1, fog: 0xa88a98, density: 0.0026, exposure: 1.05, cityLit: 2.2, lamps: 3, interior: 4, env: 1.3, back: 1.1 },
};
const NEON = { neonR: [1, 0.16, 0.3], neonB: [0.2, 0.55, 1], neonG: [0.25, 1, 0.5], neonY: [1, 0.78, 0.2], neonP: [0.85, 0.3, 1] };
const QUALITY = {
  low: { ratio: 1, phoneRatio: 1.25, shadow: 1024, post: false, ao: false, bloom: false, msaa: 0 },
  medium: { ratio: 1, phoneRatio: 1.6, shadow: 1536, post: true, ao: false, bloom: true, msaa: 2 },
  high: { ratio: 1.5, phoneRatio: 2, shadow: 2048, post: true, ao: true, bloom: true, msaa: 4 },
};
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amount: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float amount; varying vec2 vUv;
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114));
      // a film look: cool shadows, warm highlights, a little more contrast and colour, a soft vignette, fine grain
      vec3 g = c + amount * (mix(vec3(-0.012, 0.004, 0.022), vec3(0.02, 0.008, -0.018), smoothstep(0.15, 0.85, l)));
      g = mix(vec3(l), g, 1.0 + 0.12 * amount); g = (g - 0.5) * (1.0 + 0.07 * amount) + 0.5;
      vec2 d = vUv - 0.5; g *= 1.0 - amount * 0.32 * smoothstep(0.25, 0.95, dot(d, d) * 2.2);
      float n = fract(sin(dot(vUv * vec2(1920.0, 1080.0) + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453); g += (n - 0.5) * 0.014 * amount;
      gl_FragColor = vec4(g, 1.0); }`,
};

const ALIGN = [new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2), new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)];
const longAxis = size => (size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2);

export function createView(canvas, { reserve = () => ({ top: 0, bottom: 0 }), dustScale: dust0 = () => 1 } = {}) {
  const dustScale = () => (view?.dustOn === false ? 0 : dust0());
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;          // (never PCFSoft: lessons rule 95)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2400);
  renderer.info.autoReset = false;
  const tex = makeTextures();
  const view = { renderer, scene, camera, tex, quality: 'medium', look: 'golden', pieces: new Map(), panes: new Map(), stats: { draws: 0, tris: 0 } };

  // ---- sky, sun, bounce light
  const sunDir = new THREE.Vector3(0.5, 0.3, 0.6).normalize();
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.7); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xffffff, 0.002);
  const sky = new Sky(); sky.scale.setScalar(2000);
  const skyScene = new THREE.Scene(); skyScene.add(sky);
  const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: false }), cubeCam = new THREE.CubeCamera(1, 4000, cubeRT);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const fx = view.fx = createFx({ scene, camera, tex, sunDir, quality: 'medium', dustScale });

  // ---- post chain (Medium / High)
  let composer = null, aoPass = null, bloomPass = null, gradePass = null, Q = QUALITY.medium, W = 1, H = 1, ratio = 1;
  function buildPost() {
    composer?.dispose?.(); composer = null; aoPass = bloomPass = gradePass = null;
    if (!Q.post) return;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, W * ratio), Math.max(1, H * ratio), { type: THREE.HalfFloatType, samples: Q.msaa });
    composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W * ratio, H * ratio);
    composer.addPass(new RenderPass(scene, camera));
    if (Q.ao) { aoPass = new GTAOPass(scene, camera, W * ratio, H * ratio); aoPass.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12 }); aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); aoPass.blendIntensity = 0.9; composer.addPass(aoPass); }
    if (Q.bloom) { bloomPass = new UnrealBloomPass(new THREE.Vector2(W * ratio / 2, H * ratio / 2), 0.32, 0.55, 1.05); composer.addPass(bloomPass); }
    composer.addPass(new OutputPass());
    if (Q.grade !== false) { gradePass = new ShaderPass(GradeShader); composer.addPass(gradePass); }
  }

  // ---- materials + instanced groups of parts
  const partMat = (t, extra = {}, opt = {}) => metreMaterial(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: 0, ...extra }), opt);
  const boxG = new THREE.BoxGeometry(1, 1, 1), girderG = girderGeometry(12);
  const groups = {};
  function makeGroup(key, geo, mat, cap, bend = false) {
    const g = geo.clone(), mesh = new THREE.InstancedMesh(g, mat, cap);
    mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const seed = new Float32Array(cap * 2); for (let i = 0; i < seed.length; i++) seed[i] = Math.random() * 9; g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2));
    const G = { key, mesh, cap, free: [], used: 0, bend, colorDirty: false };
    if (bend) for (const n of ['aBendA', 'aBendB', 'aBow']) { G[n] = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); G[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, G[n]); }
    mesh.setColorAt(0, new THREE.Color(1, 1, 1)); for (let i = 0; i < cap; i++) mesh.instanceColor.setXYZ(i, 1, 1, 1);
    scene.add(mesh); groups[key] = G; return G;
  }
  makeGroup('concrete', boxG, partMat(tex.concrete, { color: 0xd6d2ca }), 1400);
  makeGroup('brick', boxG, partMat(tex.brick, {}, { scale: 0.625 }), 1400);
  makeGroup('wood', boxG, partMat(tex.wood, {}, { scale: 0.625 }), 700);
  makeGroup('steelbox', boxG, partMat(tex.steel, { metalness: 0.75 }, { scale: 0.83 }), 200);
  makeGroup('girder', girderG, partMat(tex.steel, { metalness: 0.75, side: THREE.DoubleSide }, { scale: 0.83, bend: true }), 900, true);
  makeGroup('paint', boxG, partMat({ map: tex.concrete.map, normalMap: tex.steel.normalMap, roughnessMap: null }, { roughness: 0.5, metalness: 0.12 }), 360);     // (R9: painted steel: ship plating, funnels, containers; each part its own colour)
  // glass, what stands behind it, and the office lights
  const glassMat = new THREE.MeshStandardMaterial({ map: tex.glass, transparent: true, depthWrite: false, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.5, color: 0xffffff });
  const PANES = 2600;
  const paneMesh = new THREE.InstancedMesh(boxG, glassMat, PANES); paneMesh.count = 0; paneMesh.frustumCulled = false; paneMesh.renderOrder = 10; paneMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(paneMesh);
  // a high-rise's curtain wall: mirror glass that reflects the sky, mullions drawn in the shader that fade out with
  // distance (no lattice far off), see-through close up and near solid from afar, a few panes lit from inside at dusk
  const CURTAIN = 4200, curtainG = boxG.clone();
  curtainG.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(CURTAIN), 1));
  curtainG.setAttribute('aCols', new THREE.InstancedBufferAttribute(new Float32Array(CURTAIN).fill(2), 1));
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x9ab4c4, metalness: 0.95, roughness: 0.05, envMapIntensity: 5, transparent: true, depthWrite: false });
  curtainMat.userData.night = { value: 0.4 };
  curtainMat.onBeforeCompile = sh => {
    sh.uniforms.uNight = curtainMat.userData.night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; attribute float aCols; varying float vLit; varying float vCols; varying vec2 vPane; varying float vDist;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLit = aLit; vCols = aCols; vPane = uv; vDist = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight; varying float vLit; varying float vCols; varying vec2 vPane; varying float vDist;
// a line of width w (in pane units) that never shimmers: once it is thinner than a pixel it fades to its share of the pane
float gfLine(float x, float w) { float d = abs(fract(x + 0.5) - 0.5), fw = fwidth(x) + 1e-5; float l = 1.0 - smoothstep(w - fw, w + fw, d); return l * clamp(w / fw, 0.0, 1.0); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float mull = max(gfLine(vPane.x * vCols, 0.035), max(gfLine(vPane.y, 0.03), gfLine(vPane.y - 0.78, 0.012)));
float near = 1.0 - smoothstep(70.0, 260.0, vDist);
mull *= near;
float sill = smoothstep(0.1, 0.06, vPane.y) * 0.85;                         // the spandrel at each floor: opaque and dark
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.17, 0.19), max(mull, sill));
diffuseColor.a = max(mix(0.62, 0.97, smoothstep(25.0, 110.0, vDist)), max(mull, sill));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, mull);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.7, 0.4) * vLit * uNight * (1.0 - max(mull, sill)) * 0.22;');
  };
  const curtainMesh = new THREE.InstancedMesh(curtainG, curtainMat, CURTAIN); curtainMesh.count = 0; curtainMesh.frustumCulled = false; curtainMesh.renderOrder = 9; curtainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(curtainMesh);
  const decorMesh = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), 5200);
  // the floors, columns and cores of a high-rise segment (the same concrete as real parts, riding the segment's body)
  const shellMesh = new THREE.InstancedMesh(boxG.clone(), partMat(tex.concrete, { color: 0xd6d2ca }), 1600); shellMesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(3200).fill(1.7), 2)); shellMesh.count = 0; shellMesh.frustumCulled = false; shellMesh.castShadow = shellMesh.receiveShadow = true; scene.add(shellMesh); decorMesh.count = 0; decorMesh.frustumCulled = false; decorMesh.castShadow = false; decorMesh.receiveShadow = true; scene.add(decorMesh);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const lightMesh = new THREE.InstancedMesh(boxG, lightMat, 1800); lightMesh.count = 0; lightMesh.frustumCulled = false; lightMesh.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(lightMesh);
  const ballMat = new THREE.MeshStandardMaterial({ map: tex.steel.map, normalMap: tex.steel.normalMap, roughnessMap: tex.steel.roughnessMap, metalness: 0.85, roughness: 1, color: 0x8a8f96 });
  const ballGeo = new THREE.SphereGeometry(0.5, 28, 18);

  const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), S = new THREE.Vector3(), Qt = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), C = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  let backdrop = null, edge = null, frames = [], cranes = new Map(), ropes = new Map(), charges = new Map(), buildings = new Map(), decor = [], lightsOf = [];
  let animStart = 0, animDur = 1 / 60, moving = new Set(), time = 0;
  const groundAt = new THREE.Vector3(), topAt = new THREE.Vector3();
  const machines = new Map();                                        // the driven machines' models, by their body's piece id

  // R7: only the slots that changed go to the graphics card (it used to be every part, pane and desk there is room for,
  // several times a second for one moving brick), and the shadows are drawn again only when something moves
  const touched = new Set(); let shadeUntil = 0, lastShade = -9, lastStance = 0;
  const touchSlot = (mesh, slot) => { if (!touched.has(mesh)) { touched.add(mesh); mesh._lo = mesh._hi = slot; } else { if (slot < mesh._lo) mesh._lo = slot; if (slot > mesh._hi) mesh._hi = slot; } };
  const flushSlots = () => { for (const m of touched) { m.instanceMatrix.addUpdateRange(m._lo * 16, (m._hi - m._lo + 1) * 16); m.instanceMatrix.needsUpdate = true; } if (touched.size) shadeUntil = time + 0.1; touched.clear(); };
  function writePiece(pc) {
    if (pc.mesh) { pc.mesh.position.set(pc.pos[0], pc.pos[1], pc.pos[2]); pc.mesh.quaternion.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3]); return; }
    const G = pc.group; if (!G) return;
    Qt.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3]);
    if (G.bend) { Qt.multiply(ALIGN[pc.long]); const s = pc.size, l = pc.long; S.set(l === 0 ? s[1] : s[0], s[l], l === 2 ? s[1] : s[2]); if (l === 1) S.set(s[0], s[1], s[2]); }
    else S.set(pc.size[0], pc.size[1], pc.size[2]);
    M4.compose(V.set(pc.pos[0], pc.pos[1], pc.pos[2]), Qt, S); G.mesh.setMatrixAt(pc.slot, M4); touchSlot(G.mesh, pc.slot);
  }
  function addPiece(e) {
    const pc = { id: e.id, m: e.m, size: e.size, kind: e.kind, bid: e.bid, tag: e.tag, shape: e.shape, pos: [...e.at], q: [...e.q], p0: [...e.at], q0: [...e.q], p1: [...e.at], q1: [...e.q], long: longAxis(e.size), panes: null, decor: null, home: [...e.at], soot: 1, speed: 0 };
    view.pieces.set(e.id, pc);
    if (e.kind === 'hook' || e.kind === 'head') return;
    if (e.kind === 'vehicle') { const m = buildVehicle(e.tag, tex, VEHICLES[e.tag], { low: () => view.quality === 'low' }); pc.mesh = m.group; pc.model = m; machines.set(e.id, m); scene.add(m.group); writePiece(pc); return; }
    if (e.shape === 'ball') { pc.mesh = new THREE.Mesh(ballGeo, ballMat); pc.mesh.scale.setScalar(e.size[0]); pc.mesh.castShadow = pc.mesh.receiveShadow = true; scene.add(pc.mesh); writePiece(pc); return; }
    if (e.tag === 'segment') return;                                  // (a high-rise segment is drawn by what rides it: plates, columns, glass)
    const slender = e.m === 'steel' && (e.tag === 'column' || e.tag === 'beam') && Math.max(...e.size) > 2.2 * Math.min(...e.size);
    const G = e.paint ? groups.paint : groups[e.m === 'steel' ? (slender ? 'girder' : 'steelbox') : e.m] || groups.concrete;
    pc.group = G; pc.slot = G.free.length ? G.free.pop() : G.used++;
    if (pc.slot >= G.cap) { pc.group = null; return; }
    G.mesh.count = Math.max(G.mesh.count, pc.slot + 1);
    const k = e.kind === 'chunk' ? 0.86 + Math.random() * 0.2 : 0.94 + Math.random() * 0.12; const pa = e.paint || [1, 1, 1]; G.mesh.instanceColor.setXYZ(pc.slot, k * pa[0], k * pa[1], k * pa[2]); if (e.paint) pc.paint = pa; G.colorDirty = true; pc.tint = k;
    if (G.bend) for (const n of ['aBendA', 'aBendB', 'aBow']) G[n].setXYZ(pc.slot, 0, 0, 0), G[n].needsUpdate = true;
    writePiece(pc);
  }
  function removePiece(id) {
    const pc = view.pieces.get(id); if (!pc) return;
    view.pieces.delete(id); moving.delete(pc);
    if (pc.mesh) { scene.remove(pc.mesh); if (pc.model) { machines.delete(id); pc.model.dispose(); } return; }
    if (pc.group) { pc.group.mesh.setMatrixAt(pc.slot, ZERO); touchSlot(pc.group.mesh, pc.slot); pc.group.free.push(pc.slot); }
    if (pc.decor) for (const d of pc.decor) hideDecor(d, pc);
  }
  function hideDecor(d, pc) {
    if (d.gone) return; d.gone = true;
    d.mesh.setMatrixAt(d.slot, ZERO); touchSlot(d.mesh, d.slot);
    if ((d.kind === 'desk' || d.kind === 'shelf') && pc) { const w = worldOf(pc, d.local); fx.rubble(w, 'wood', d.size, [0, 0, 0], 3); }
  }
  const worldOf = (pc, local) => { V.set(local[0], local[1], local[2]).applyQuaternion(Qt.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3])); return [pc.pos[0] + V.x, pc.pos[1] + V.y, pc.pos[2] + V.z]; };
  function writePane(p) {
    const h = p.host; if (p.broken || !h) return;
    Qt.set(h.q[0], h.q[1], h.q[2], h.q[3]); V.set(p.local[0], p.local[1], p.local[2]).applyQuaternion(Qt).add(S.set(h.pos[0], h.pos[1], h.pos[2]));
    if (p.axis === 0) Qt.multiply(Q2.setFromAxisAngle(S.set(0, 1, 0), Math.PI / 2));
    M4.compose(V, Qt, S.set(p.axis === 2 ? p.size[0] : p.size[2], p.size[1], 0.035)); p.mesh.setMatrixAt(p.slot, M4); touchSlot(p.mesh, p.slot);
  }
  function writeDecor(d, pc) {
    if (d.gone) return;
    Qt.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3]); V.set(d.local[0], d.local[1], d.local[2]).applyQuaternion(Qt).add(S.set(pc.pos[0], pc.pos[1], pc.pos[2]));
    M4.compose(V, Qt, S.set(d.size[0], d.size[1], d.size[2])); d.mesh.setMatrixAt(d.slot, M4); touchSlot(d.mesh, d.slot);
  }

  // ---- what the worker reports
  const handlers = {
    spawn: addPiece,
    remove: e => removePiece(e.id),
    building(e) { buildings.set(e.id, { ...e, hurt: 0 }); },
    pane(e) { const host = view.pieces.get(e.host), mesh = e.curtain ? curtainMesh : paneMesh; if (!host || mesh.count >= mesh.instanceMatrix.count) return; const p = { id: e.id, host, local: e.local, size: e.size, axis: e.axis, face: e.face, mesh, slot: mesh.count++, broken: false, bid: e.bid }; if (e.curtain) { const w = e.axis === 2 ? e.size[0] : e.size[2], h = (e.id * 2654435761 >>> 0) / 4294967296; curtainG.attributes.aCols.setX(p.slot, Math.max(1, Math.round(w / 1.6))); curtainG.attributes.aLit.setX(p.slot, h < 0.07 ? 0.45 + h * 7 : 0); curtainG.attributes.aCols.needsUpdate = curtainG.attributes.aLit.needsUpdate = true; } view.panes.set(e.id, p); (host.panes ||= []).push(p); writePane(p); },
    decor(e) {
      const host = view.pieces.get(e.host); if (!host) return;
      const mesh = e.kind === 'light' || e.kind === 'lamp' || NEON[e.kind] ? lightMesh : e.kind === 'shell' ? shellMesh : decorMesh; if (mesh.count >= mesh.instanceMatrix.count) return;
      const d = { kind: e.kind, local: e.local, size: e.size, mesh, slot: mesh.count++, bid: e.bid, gone: false, seed: Math.random() * 100, host };
      (host.decor ||= []).push(d); decor.push(d); writeDecor(d, host);
      if (e.kind === 'light') { lightsOf.push(d); mesh.setColorAt(d.slot, C.setRGB(1, 0.86, 0.62).multiplyScalar(lookNow.interior)); mesh.instanceColor.needsUpdate = true; }
      else if (e.kind === 'shell') { /* plain concrete */ }
      // (R3: stadium seats in the club's blue with white rows, and floodlight lamps that blaze and fail with the pylon)
      else if (e.kind === 'seat' || e.kind === 'seatAlt') { const k = 0.85 + Math.random() * 0.25; mesh.setColorAt(d.slot, e.kind === 'seat' ? C.setRGB(0.05 * k, 0.16 * k, 0.52 * k) : C.setRGB(0.82 * k, 0.83 * k, 0.86 * k)); mesh.instanceColor.needsUpdate = true; }
      // (R5: neon on the Night Strip's signs: a colour of its own, bright enough to bloom)
      else if (NEON[e.kind]) { d.base = NEON[e.kind]; d.bright = 3.2; lightsOf.push(d); mesh.setColorAt(d.slot, C.setRGB(...d.base).multiplyScalar(3.2)); mesh.instanceColor.needsUpdate = true; }
      else if (e.kind === 'lamp') { d.base = [1, 0.97, 0.88]; d.bright = 2.4; lightsOf.push(d); mesh.setColorAt(d.slot, C.setRGB(1, 0.97, 0.88).multiplyScalar(2.4)); mesh.instanceColor.needsUpdate = true; }
      // (R5: chimneys of the Old Town's terraces: brick, a pot on top)
      else if (e.kind === 'brick') { const k = 0.8 + Math.random() * 0.35; mesh.setColorAt(d.slot, C.setRGB(0.5 * k, 0.21 * k, 0.15 * k)); mesh.instanceColor.needsUpdate = true; }
      else if (e.kind === 'door') { const k = 0.8 + Math.random() * 0.4; mesh.setColorAt(d.slot, C.setRGB(0.16 * k, 0.09 * k, 0.06 * k)); mesh.instanceColor.needsUpdate = true; }
      else if (e.kind === 'pot') { mesh.setColorAt(d.slot, C.setRGB(0.62, 0.3, 0.18)); mesh.instanceColor.needsUpdate = true; }
      else if (e.kind === 'trim') { mesh.setColorAt(d.slot, C.setRGB(0.045, 0.05, 0.058)); mesh.instanceColor.needsUpdate = true; }
      else { const k = 0.6 + Math.random() * 0.7; mesh.setColorAt(d.slot, C.setRGB(k * 0.29, k * 0.92 * 0.25, k * 0.84 * 0.22)); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    },
    // (R5: a pane of a high-rise segment that burst rides on with the plate of its storey until its crack reaches it)
    rehost(e) { const p = view.panes.get(e.id), h = view.pieces.get(e.host); if (!p || !h || p.broken) return; p.host = h; p.local = e.local; (h.panes ||= []).push(p); writePane(p); },
    shatter(e) { const p = view.panes.get(e.id); if (p && !p.broken) { p.broken = true; p.mesh.setMatrixAt(p.slot, ZERO); touchSlot(p.mesh, p.slot); } fx.shatter(e); },
    hurt(e) { const b = buildings.get(e.bid); if (b && !b.hurt) b.hurt = time; },
    break(e) {
      if (e.m === 'steel') { fx.sparks(e.at, e.why === 'tear' ? 14 : 8, [0, 0.4, 0], 7); }
      else { fx.dust(e.at, e.m, 0.5 + e.size, [0, 0, 0], e.size); fx.rubble(e.at, e.m, [e.size, e.size, e.size], [0, 0, 0], 3); }
    },
    yield(e) { fx.sparks(e.at, 3, [0, 0.3, 0], 4); },
    bend(e) {
      for (const [id, local, sign] of [[e.a, e.la, 0.5], [e.b, e.lb, -0.5]]) {
        const pc = view.pieces.get(id); if (!pc || !pc.group?.bend) continue;
        const l = pc.long, end = local[l] / (pc.size[l] / 2); if (Math.abs(end) < 0.5) continue;
        V.set(e.r[0] * sign, e.r[1] * sign, e.r[2] * sign).applyQuaternion(Q2.copy(ALIGN[l]).invert());
        const a = end > 0 ? pc.group.aBendB : pc.group.aBendA; a.setXYZ(pc.slot, V.x, V.y, V.z); a.needsUpdate = true;
      }
    },
    dent(e) { const pc = view.pieces.get(e.id); if (!pc || !pc.group?.bend) { fx.sparks(e.at, 6); return; } V.set(e.dir[0], e.dir[1], e.dir[2]).applyQuaternion(Q2.copy(ALIGN[pc.long]).invert()); V.y = 0; const a = pc.group.aBow, lim = Math.min(0.6, pc.size[pc.long] * 0.09); S.set(a.getX(pc.slot) + V.x * e.amount, 0, a.getZ(pc.slot) + V.z * e.amount); if (S.length() > lim) S.setLength(lim); a.setXYZ(pc.slot, S.x, 0, S.z); a.needsUpdate = true; fx.sparks(e.at, 10, [0, 0.5, 0], 9); },
    burst(e) { fx.dust(e.at, 'concrete', 4, e.vel, Math.max(e.size[0], e.size[2]) * 0.45); fx.dust([e.at[0], e.at[1] - e.size[1] * 0.3, e.at[2]], 'concrete', 4, e.vel, Math.max(e.size[0], e.size[2]) * 0.45); fx.rubble(e.at, 'concrete', e.size, e.vel, 14); view.shake(Math.min(0.6, 30 / (10 + camera.position.distanceTo(V.set(e.at[0], e.at[1], e.at[2]))))); },
    fracture(e) { const vol = e.size[0] * e.size[1] * e.size[2]; fx.dust(e.at, e.m, Math.min(4, 1 + vol * 0.8), e.vel, Math.max(...e.size) * 0.35); fx.rubble(e.at, e.m, e.size, e.vel, Math.min(14, 4 + Math.round(vol * 3))); },
    crumble(e) { fx.dust(e.at, e.m, e.quiet ? 0.4 : 1, e.vel, 0.4); if (!e.quiet) fx.rubble(e.at, e.m, e.size, e.vel, 5); },
    cut(e) { fx.sparks(e.at, 46, [0, 0.2, 0], 14); },
    fire(e) { const v = e.vel, n = Math.hypot(...v) || 1; for (let i = 0; i < 4; i++) fx.puff({ at: [e.at[0] + v[0] / n * i, e.at[1] + v[1] / n * i, e.at[2] + v[2] / n * i], vel: [v[0] / n * (3 + i * 2), v[1] / n * (3 + i * 2) + 0.4, v[2] / n * (3 + i * 2)], size: 0.35 + i * 0.1, grow: 0.9, life: 0.6, alpha: 0.3, color: [0.86, 0.84, 0.8] }); },
    boom(e) {
      const power = e.kind === 'blast' ? 1.6 : e.kind === 'charge' ? 0.7 : 0.35;
      fx.explosion(e.at, power, { fire: e.fire, sparks: e.onSteel || e.kind === 'cutter' ? 1.6 : 0.6 });
      // soot: parts near the blast are blackened
      const r = e.blast * 0.55;
      for (const pc of view.pieces.values()) { if (!pc.group) continue; const d = Math.hypot(pc.pos[0] - e.at[0], pc.pos[1] - e.at[1], pc.pos[2] - e.at[2]); if (d > r) continue; const k = Math.max(0.3, pc.soot * (0.45 + 0.55 * d / r)); if (k < pc.soot) { pc.soot = k; pc.group.mesh.instanceColor.setXYZ(pc.slot, pc.tint * k, pc.tint * k, pc.tint * k); pc.group.colorDirty = true; } }
      view.shake(Math.min(1, power * 22 / (8 + camera.position.distanceTo(V.set(e.at[0], e.at[1], e.at[2])))));
    },
    impact(e) {
      const p = e.power; if (e.m === 'steel' && e.m2 === 'steel') fx.sparks(e.at, 3 + Math.round(p * 14), [0, 0.5, 0], 6 + e.speed);
      else if (p > 0.03) fx.dust(e.at, e.m === 'steel' ? e.m2 : e.m, 0.3 + p * 2.2, [0, 0, 0], 0.5 + p);
      if (e.at[1] < 1.2 && p > 0.12) fx.stain([e.at[0], 0, e.at[2]], 0.8 + p * 3);
      if (p > 0.1) view.shake(Math.min(0.5, p * 9 / (6 + camera.position.distanceTo(V.set(e.at[0], e.at[1], e.at[2])))));
    },
    ropeCut(e) { const r = ropes.get(e.id); if (r) { scene.remove(r.rope.mesh); r.rope.dispose(); if (r.winch) scene.remove(r.winch.group); ropes.delete(e.id); } if (e.why === 'snap') fx.sparks(e.a, 6); for (let i = 0; i < 4; i++) fx.puff({ at: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (e.a[2] + e.b[2]) / 2], vel: [Math.random() - 0.5, 0.5, Math.random() - 0.5], size: 0.5, grow: 1, life: 1, color: [0.8, 0.74, 0.6], alpha: 0.35 }); },
    ropeGone(e) { handlers.ropeCut({ id: e.id, why: 'gone', a: [0, -9, 0], b: [0, -9, 0] }); },
    hammer(e) {
      if (!e.miss) { if (e.m === 'steel') fx.sparks(e.at, e.did === 'cut' ? 30 : 12, [0, 0.4, 0], 9); else { fx.dust(e.at, e.m, 1.2, [0, 0, 0], 0.8); fx.rubble(e.at, e.m, [0.8, 0.8, 0.8], [0, 1, 0], 6); } view.shake(Math.min(0.25, 3 / (4 + camera.position.distanceTo(V.set(e.at[0], e.at[1], e.at[2]))))); }
      if (e.tool !== 'ram') for (const m of machines.values()) m.strike();
    },
    hauled(e) { fx.dust(e.at, e.m, 0.6, [0, 2, 0], 0.5); },
    crane(e) { const c = buildCrane(tex, e); c.group.position.set(e.at[0], 0, e.at[1]); c.jib.rotation.y = -e.angle; scene.add(c.group); cranes.set(e.id, { ...c, def: e }); },
  };
  view.apply = events => { for (const e of events) handlers[e.type]?.(e); };

  /** New poses from the worker: [id, x, y, z, qx, qy, qz, qw]..., to be reached over `dur` seconds. */
  view.setPoses = (arr, dur, now = performance.now()) => {
    // (R4, owner: "sometimes replays don't match what happened"): a piece still on its way to the last pose it was sent
    // starts from where it is drawn now; one that this message does not move is put AT that last pose. It used to stop
    // where it was drawn — and when two messages came before a frame was drawn (every replay at 2x, or a busy page),
    // a piece's resting pose, sent once as it fell asleep, was lost: it stayed in the air or half turned.
    for (const pc of moving) { pc.p0[0] = pc.pos[0]; pc.p0[1] = pc.pos[1]; pc.p0[2] = pc.pos[2]; pc.q0[0] = pc.q[0]; pc.q0[1] = pc.q[1]; pc.q0[2] = pc.q[2]; pc.q0[3] = pc.q[3]; pc.fresh = false; }
    for (let i = 0; i < arr.length; i += 8) {
      const pc = view.pieces.get(arr[i]); if (!pc) continue;
      pc.p1[0] = arr[i + 1]; pc.p1[1] = arr[i + 2]; pc.p1[2] = arr[i + 3]; pc.q1[0] = arr[i + 4]; pc.q1[1] = arr[i + 5]; pc.q1[2] = arr[i + 6]; pc.q1[3] = arr[i + 7];
      pc.speed = Math.hypot(pc.p1[0] - pc.p0[0], pc.p1[1] - pc.p0[1], pc.p1[2] - pc.p0[2]) / Math.max(dur, 1e-3);
      pc.fresh = true; moving.add(pc);
    }
    for (const pc of moving) if (!pc.fresh) { settle(pc); moving.delete(pc); }
    animStart = now; animDur = Math.max(1 / 240, dur);
  };
  /** Jump every piece to given poses at once (the start of a replay). */
  /** Put a piece exactly at the last pose it was sent. */
  function settle(pc) { for (let k = 0; k < 3; k++) pc.pos[k] = pc.p0[k] = pc.p1[k]; for (let k = 0; k < 4; k++) pc.q[k] = pc.q0[k] = pc.q1[k]; writePiece(pc); if (pc.panes) for (const p of pc.panes) writePane(p); if (pc.decor) for (const d of pc.decor) if (!d.gone) writeDecor(d, pc); }
  view.snapPoses = arr => { for (const pc of moving) settle(pc); for (let i = 0; i < arr.length; i += 8) { const pc = view.pieces.get(arr[i]); if (!pc) continue; for (let k = 0; k < 3; k++) pc.pos[k] = pc.p0[k] = pc.p1[k] = arr[i + 1 + k]; for (let k = 0; k < 4; k++) pc.q[k] = pc.q0[k] = pc.q1[k] = arr[i + 4 + k]; writePiece(pc); if (pc.panes) for (const p of pc.panes) writePane(p); if (pc.decor) for (const d of pc.decor) writeDecor(d, pc); } moving.clear(); };
  /** Every piece's pose now (for a replay's first frame). */
  view.allPoses = () => { const out = new Float32Array(view.pieces.size * 8); let i = 0; for (const pc of view.pieces.values()) { out[i++] = pc.id; out[i++] = pc.p1[0]; out[i++] = pc.p1[1]; out[i++] = pc.p1[2]; out[i++] = pc.q1[0]; out[i++] = pc.q1[1]; out[i++] = pc.q1[2]; out[i++] = pc.q1[3]; } return out; };

  view.setExtras = ex => {
    view.extras = ex; ex.vehicles ||= [];
    const seen = new Set();
    for (const r of ex.ropes) {
      seen.add(r.id);
      let R = ropes.get(r.id);
      if (!R) { R = { rope: ropeMesh(tex, { thick: r.crane ? 0.05 : 0.065, cable: !!r.crane }), winch: null }; scene.add(R.rope.mesh); ropes.set(r.id, R); if (!r.crane) { const end = r.a[1] < 0.3 ? r.a : r.b[1] < 0.3 ? r.b : null; if (end) { R.winch = winchMesh(tex); R.winch.group.position.set(end[0], 0, end[2]); const o = end === r.a ? r.b : r.a; R.winch.group.rotation.y = Math.atan2(-(o[2] - end[2]), o[0] - end[0]); scene.add(R.winch.group); } } }
      R.rope.update(r.a, r.b, r.len, Math.min(1, r.tension / 600000)); R.data = r;
      if (R.winch && r.winch) R.winch.drum.rotation.y += r.winch * 0.2;
    }
    for (const [id, R] of ropes) if (!seen.has(id)) { scene.remove(R.rope.mesh); R.rope.dispose(); if (R.winch) scene.remove(R.winch.group); ropes.delete(id); }
    const cs = new Set();
    for (const c of ex.charges) { cs.add(c.id); let m = charges.get(c.id); if (!m) { m = chargeMesh(c.kind, tex); scene.add(m.group); charges.set(c.id, m); } m.group.position.set(c.at[0], c.at[1], c.at[2]); m.data = c; }
    for (const [id, m] of charges) if (!cs.has(id)) { scene.remove(m.group); charges.delete(id); }
    for (const c of ex.cranes) {
      const k = cranes.get(c.id); if (!k) continue;
      k.jib.rotation.y = -c.angle; k.data = c; if (c.radius != null) k.trolley.position.x = c.radius;
      // the drag line that hauls the ball back before a swing (from the foot of the jib)
      const hauling = c.phase === 'wind' && c.ball;
      if (hauling && !k.drag) { k.drag = ropeMesh(tex, { thick: 0.035, cable: true }); scene.add(k.drag.mesh); }
      if (k.drag) { k.drag.mesh.visible = !!hauling; if (hauling) { const a = [k.def.at[0], k.def.height - 0.6, k.def.at[1]]; k.drag.update(a, c.ball, Math.hypot(c.ball[0] - a[0], c.ball[1] - a[1], c.ball[2] - a[2]) * 1.01); } }
    }
  };

  view.eye = () => [camera.position.x, camera.position.y, camera.position.z];
  /** How many screen pixels a metre takes at a point. */
  view.pxPerM = at => H / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.position.distanceTo(V.set(at[0], at[1], at[2]))));
  view.vehicleAt = id => { const v = view.extras.vehicles.find(x => x.id === id); return v ? [v.at[0], v.at[1] + VEHICLES[v.kind].size[1] / 2 + (v.kind === 'truck' ? 1.6 : 1), v.at[2]] : null; };
  /** The camera rides behind a machine that is being driven (drag still looks round it; it swings back while it moves). */
  let chaseOn = null;
  view.chase = id => { if (id === chaseOn) return; chaseOn = id; const v = id && view.extras.vehicles.find(x => x.id === id); if (v) { const D = VEHICLES[v.kind]; const narrow = Math.min(1.7, Math.max(1, Math.pow(camera.aspect, -0.55)));                // (a phone held upright sees less from side to side: stand further back)
    cam.tDist = Math.max(cam.min, narrow * (D.arm ? Math.min(40, (D.size[0] < 3 ? 9 : 15) + v.ext * 1.05) : D.crane ? 34 : D.bed ? 19 : 16)); cam.tPitch = D.crane ? 0.26 : 0.3; cam.tYaw = chaseYaw(v.heading); } };
  // (from behind and a little to the left: a three-quarter view shows the machine's side, its boom and where it is going)
  const CHASE_SIDE = 0.6;
  const chaseYaw = h => { const want = Math.atan2(-Math.cos(h), -Math.sin(h)) + CHASE_SIDE; return cam.tYaw + Math.atan2(Math.sin(want - cam.tYaw), Math.cos(want - cam.tYaw)); };
  // ---- R5 (owner 12-25: "add alternate views to vehicles like the crane so you can orient with the crane arm or ball"):
  // every driven machine and the tower crane have views (VIEWS below): the chase camera, one lined up along the arm or jib
  // looking at the tool, one that follows the tool (the head, the ball, the hook) to aim it, and the cab. A drag still
  // looks round (an offset on top of the view, dropped when the view changes). The camera's boom is shortened when a
  // building is between it and what it looks at (boomClear), so it never sits inside a wall.
  let camSel = null;                                                 // { kind: 'vehicle' | 'crane', id, mode }
  const off = { yaw: 0, pitch: 0 };
  view.camView = sel => { camSel = sel && sel.mode && sel.mode !== 'chase' && sel.mode !== 'site' ? { ...sel } : null; off.yaw = 0; off.pitch = 0; if (!camSel && sel?.kind === 'vehicle') { const id = chaseOn; chaseOn = null; view.chase(sel.id || id); } };
  view.camMode = () => camSel?.mode || null;
  const F = new THREE.Vector3(), T2 = new THREE.Vector3();
  /** Point the camera from `from` at `to` (world arrays), with the drag offset on top. */
  function lookFrom(from, to) {
    const dx = from[0] - to[0], dy = from[1] - to[1], dz = from[2] - to[2], d = Math.max(2.5, Math.hypot(dx, dy, dz));
    cam.tTarget.set(to[0], to[1], to[2]); cam.tDist = d; cam.tYaw = Math.atan2(dx, dz) + off.yaw; cam.tPitch = Math.max(-0.5, Math.min(1.4, Math.asin(Math.max(-1, Math.min(1, dy / d))) + off.pitch));
    // (the angle the camera swings through goes the short way round)
    cam.yaw = cam.tYaw + Math.atan2(Math.sin(cam.yaw - cam.tYaw), Math.cos(cam.yaw - cam.tYaw));
  }
  function viewTick() {
    if (!camSel) return false;
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], up = [0, 1, 0];
    if (camSel.kind === 'vehicle') {
      const v = view.extras.vehicles.find(x => x.id === camSel.id); if (!v) return false;
      const D = VEHICLES[v.kind], fwd = [Math.cos(v.heading), 0, Math.sin(v.heading)], side = [-Math.sin(v.heading), 0, Math.cos(v.heading)];
      const c = v.crane ? view.extras.cranes.find(x => x.id === v.crane) : null, tool = v.head || c?.ball || add(v.at, fwd, D.size[0] / 2 + 3), m = camSel.mode;
      const cab = add(add(add(v.at, up, D.size[1] / 2 + 0.9), fwd, D.arm || D.crane ? -0.2 : D.size[0] * 0.18), side, D.arm || D.crane ? -0.8 : 0);
      if (m === 'cab') { lookFrom(cab, D.arm || D.crane ? tool : add(add(v.at, fwd, 18), up, -0.5)); return true; }
      if (m === 'high') { lookFrom(add(add(v.at, fwd, -7), up, 24), add(v.at, fwd, 7)); return true; }
      if (m === 'arm') {
        // behind the foot of the boom, looking along it at the tool
        const foot = add(add(v.at, up, (D.arm ? D.arm.base[1] : 2) - D.size[1] / 2 + 1.8), fwd, -D.size[0] * 0.45), dir = [tool[0] - foot[0], tool[1] - foot[1], tool[2] - foot[2]], L = Math.hypot(...dir) || 1;
        lookFrom(add(add(foot, dir, -Math.min(8, 3 + L * 0.25) / L), up, 1.6), tool); return true;
      }
      if (m === 'tool') { lookFrom(add(add(add(tool, fwd, -(D.arm ? 6 : 9)), up, D.arm ? 2.6 : 3.5), side, 2.2), tool); return true; }
      return false;
    }
    const k = cranes.get(camSel.id), c = view.extras.cranes.find(x => x.id === camSel.id); if (!k || !c) return false;
    const mast = [k.def.at[0], k.def.height + 1.2, k.def.at[1]], ball = c.ball || c.tip, out = [Math.cos(c.angle), 0, Math.sin(c.angle)];
    if (camSel.mode === 'jib') { lookFrom(add(add(mast, out, -6), up, 3.5), ball); return true; }
    if (camSel.mode === 'hook') { const fl = Math.hypot(ball[0] - mast[0], ball[2] - mast[2]) || 1, back = [(mast[0] - ball[0]) / fl, 0, (mast[2] - ball[2]) / fl]; lookFrom(add(add(ball, back, 10), up, 4.5), ball); return true; }
    return false;
  }
  /** The camera never sits inside a building: the boom from what it looks at to where it would stand is shortened at the
   *  first part it passes through (each part's box, turned with the part). */
  const QI = new THREE.Quaternion(), RO = new THREE.Vector3(), RD = new THREE.Vector3();
  function boomClear() {
    if (!camSel && !chaseOn) return;
    const cp = Math.cos(cam.pitch), dir = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp], tg = cam.target, L = cam.dist;
    let best = 1, out = 0;
    for (const pc of view.pieces.values()) {
      if (pc.kind !== 'part' && pc.kind !== 'chunk') continue;
      const s = pc.size, r = Math.hypot(s[0], s[1], s[2]) / 2, ox = pc.pos[0] - tg.x, oy = pc.pos[1] - tg.y, oz = pc.pos[2] - tg.z;
      const along = ox * dir[0] + oy * dir[1] + oz * dir[2]; if (along < -r || along > L * best + r) continue;
      if (ox * ox + oy * oy + oz * oz - along * along > r * r) continue;
      QI.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3]).invert();
      RO.set(-ox, -oy, -oz).applyQuaternion(QI); RD.set(dir[0], dir[1], dir[2]).applyQuaternion(QI);
      let t0 = 0, t1 = L, hit = true;
      for (const [o, d, h] of [[RO.x, RD.x, s[0] / 2], [RO.y, RD.y, s[1] / 2], [RO.z, RD.z, s[2] / 2]]) {
        if (Math.abs(d) < 1e-6) { if (o < -h || o > h) { hit = false; break; } continue; }
        let a = (-h - o) / d, b = (h - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
      }
      if (!hit) continue;
      if (t0 > 0.3) best = Math.min(best, Math.max(0.1, t0 - 0.35) / L);
      // (what it looks at is inside this part, and so would the camera be: it stands just out of the far side instead)
      else if (t1 > L - 0.3) out = Math.max(out, t1 + 0.6);
    }
    if (best < 1) cam.dist = L * best;
    else if (out) cam.dist = out;
  }
  function chaseTick(dt) {
    if (viewTick()) return;
    const v = chaseOn && view.extras.vehicles.find(x => x.id === chaseOn); if (!v) return;
    const D = VEHICLES[v.kind], up = D.arm && v.head ? Math.max(0, (v.head[1] - v.at[1]) * 0.45) : D.crane ? 5 : 0.8, ahead = D.arm ? Math.min(8, v.ext * 0.3) : D.crane ? 5 : 1.5;
    cam.tTarget.set(v.at[0] + Math.cos(v.heading) * ahead, v.at[1] + up, v.at[2] + Math.sin(v.heading) * ahead);
    // (it swings round behind the machine while it drives AND while it turns on the spot — R3: before, a turn on the spot
    // left the camera where it was, then it lurched round on the first push forward; a steady pull keeps a turn smooth)
    // (and for a moment after the stick is let go, so it comes to rest behind the machine instead of where the turn left it)
    if (Math.abs(v.throttle) > 0.1 || Math.abs(v.steer) > 0.1) chaseDrove = time;
    if (time - chaseDrove < 1.6 && time - lastOrbit > 1.2) { const y = chaseYaw(v.heading); cam.tYaw += (y - cam.tYaw) * (1 - Math.exp(-dt * 3.2)); }
  }
  let lastOrbit = -9, chaseDrove = -9;
  view.ropeMid = id => { const R = ropes.get(id); return R ? [R.rope.mid.x, R.rope.mid.y, R.rope.mid.z] : null; };
  view.craneAt = id => { const c = cranes.get(id); return c ? [c.def.at[0], c.def.height - 1.4, c.def.at[1]] : null; };

  // ---- a site
  let lookNow = LOOKS.golden;
  view.setLook = name => {
    const L = lookNow = LOOKS[name] || LOOKS.golden; view.look = name in LOOKS ? name : 'golden';
    const el = L.elev * Math.PI / 180, az = L.azim * Math.PI / 180, se = (L.skyElev ?? L.elev) * Math.PI / 180;
    sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    const u = sky.material.uniforms; u.turbidity.value = L.turbidity; u.rayleigh.value = L.rayleigh; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.82; u.sunPosition.value.set(Math.cos(se) * Math.cos(az), Math.sin(se), Math.cos(se) * Math.sin(az)).normalize();
    const tm = renderer.toneMapping, ex = renderer.toneMappingExposure; renderer.toneMapping = THREE.NoToneMapping;
    cubeCam.update(renderer, skyScene); renderer.toneMapping = tm; renderer.toneMappingExposure = ex;
    envRT?.dispose(); envRT = pmrem.fromCubemap(cubeRT.texture);
    scene.background = cubeRT.texture; scene.environment = envRT.texture; scene.environmentIntensity = L.env * 0.3; scene.backgroundIntensity = L.back ?? 0.2;
    sun.color.setHex(L.sun); sun.intensity = L.sunPower; hemi.color.setHex(L.sky); hemi.groundColor.setHex(L.bounce); hemi.intensity = L.hemi;
    scene.fog.color.setHex(L.fog); scene.fog.density = L.density * ((view.farLimit ?? 1) < 1 ? 1.7 : 1); renderer.toneMappingExposure = L.exposure;
    fx.setLook({ sun: new THREE.Color(L.sun), sky: new THREE.Color(L.sky), fog: scene.fog.color, density: L.density });
    backdrop?.setLook(L);
    for (const d of lightsOf) lightMesh.setColorAt(d.slot, C.setRGB(...(d.base || [1, 0.86, 0.62])).multiplyScalar(d.bright ?? L.interior)); if (lightMesh.instanceColor) lightMesh.instanceColor.needsUpdate = true;
    curtainMat.userData.night.value = L.cityLit * 0.6;
  };
  /** Clear everything of the last site and set the stage for a new one. */
  view.reset = ({ half = 34, look = 'golden', seed = 7, goals = [], zones = [], tall = 0, buildings: defs = [] } = {}) => {
    view.zones = zones; view.tall = tall; cam.max = Math.max(190, tall * 3.2, half * 3);
    for (const pc of [...view.pieces.values()]) if (pc.mesh) scene.remove(pc.mesh);
    for (const m of machines.values()) m.dispose(); machines.clear(); chaseOn = null; camSel = null;
    view.pieces.clear(); view.panes.clear(); moving.clear(); decor = []; lightsOf = []; buildings = new Map();
    for (const G of Object.values(groups)) { G.used = 0; G.free.length = 0; G.mesh.count = 0; }
    paneMesh.count = 0; curtainMesh.count = 0; decorMesh.count = 0; lightMesh.count = 0; shellMesh.count = 0;
    for (const R of ropes.values()) { scene.remove(R.rope.mesh); R.rope.dispose(); if (R.winch) scene.remove(R.winch.group); } ropes.clear();
    for (const m of charges.values()) scene.remove(m.group); charges.clear();
    for (const c of cranes.values()) { scene.remove(c.group); if (c.drag) { scene.remove(c.drag.mesh); c.drag.dispose(); } } cranes.clear(); view.swingGhost?.(null);
    for (const f of frames) { scene.remove(f.group); f.dispose(); } frames = [];
    if (edge) { scene.remove(edge.group); edge.dispose(); edge = null; }
    fx.clear(); view.preview(null); view.extras = { ropes: [], charges: [], cranes: [], vehicles: [] };
    if (backdrop) { scene.remove(backdrop.group); backdrop.dispose(); }
    backdrop = createBackdrop(tex, { half, seed, tall }); scene.add(backdrop.group);
    view.half = half; view.setLook(look);
    if (tall > 100) scene.fog.density = lookNow.density * 0.55;         // (a high-rise is seen from far off: thinner haze, so its top is not lost)
    const sc = sun.shadow.camera, r = Math.max(half * 1.25, tall * 0.75); sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 400; sc.updateProjectionMatrix();
    sun.position.copy(sunDir).multiplyScalar(180); sun.target.position.set(0, 0, 0);
    view.goalDefs = goals;
  };
  /** Goal lines and keep-outlines, once the buildings are known. */
  // R6 (owner #332): a side of a building that touches another building (a party wall, a church's tower on its nave) has
  // its line just inside the wall, so two neighbours' frames meet at the wall instead of crossing in the street
  const sideMargins = (id, b, out) => {
    const m = [out, out, out, out], A = b.bounds;
    for (const [oid, o] of buildings) {
      if (oid === id) continue; const B = o.bounds, near = 0.9;
      const overZ = A.min[2] < B.max[2] - 0.5 && B.min[2] < A.max[2] - 0.5, overX = A.min[0] < B.max[0] - 0.5 && B.min[0] < A.max[0] - 0.5;
      if (overZ && Math.abs(A.min[0] - B.max[0]) < near) m[0] = -0.35; if (overZ && Math.abs(A.max[0] - B.min[0]) < near) m[1] = -0.35;
      if (overX && Math.abs(A.min[2] - B.max[2]) < near) m[2] = -0.35; if (overX && Math.abs(A.max[2] - B.min[2]) < near) m[3] = -0.35;
    }
    return m;
  };
  view.markGoals = () => {
    for (const g of view.goalDefs || []) {
      const z = g.type === 'clear' && (view.zones || []).find(x => x.id === g.building), b = z ? { bounds: { min: [z.min[0] + 0.8, 0, z.min[1] + 0.8], max: [z.max[0] - 0.8, 0.3, z.max[1] - 0.8] } } : buildings.get(g.building); if (!b) continue;
      const f = g.type === 'below' ? goalFrame(b.bounds, g.line, tex, z ? undefined : sideMargins(g.building, b, 1.2)) : keepFrame(b.bounds, { wreck: g.type === 'wreck' || g.type === 'clear', margins: z ? undefined : sideMargins(g.building, b, 0.8), height: z ? 0 : b.bounds.max[1] });
      f.goal = g; scene.add(f.group); frames.push(f);
    }
    if ((view.goalDefs || []).length && !edge) { edge = siteEdge(view.half || 34); scene.add(edge.group); }
  };
  view.siteEdgeOn = () => !!edge?.group.visible;
  let hiGoal = '';
  view.hiGoal = id => { hiGoal = id || ''; };
  /** Where each goal's label floats (R6): over the middle of its building's top, or a zone's middle; null if unknown. */
  view.tagAnchor = id => { const z = (view.zones || []).find(x => x.id === id); if (z) return [(z.min[0] + z.max[0]) / 2, 2.2, (z.min[1] + z.max[1]) / 2]; const b = buildings.get(id); if (!b) return null; const B = b.bounds; return [(B.min[0] + B.max[0]) / 2, B.max[1] + 1.2, (B.min[2] + B.max[2]) / 2]; };
  view.setGoalStates = states => { frames.forEach(f => { const s = states.find(x => x.building === f.goal.building && x.type === f.goal.type); if (s) f.setMet(f.goal.type === 'protect' ? !s.failed : s.met); }); };
  view.showGoals = on => { for (const f of frames) f.group.visible = on; if (edge) edge.group.visible = on; };
  view.buildingBounds = id => buildings.get(id)?.bounds || null;
  view.siteBounds = () => { const min = [Infinity, 0, Infinity], max = [-Infinity, 1, -Infinity]; for (const b of buildings.values()) for (let d = 0; d < 3; d++) { min[d] = Math.min(min[d], b.bounds.min[d]); max[d] = Math.max(max[d], b.bounds.max[d]); } for (const c of cranes.values()) { max[1] = Math.max(max[1], c.def.height + 3); min[0] = Math.min(min[0], c.def.at[0] - 2); max[0] = Math.max(max[0], c.def.at[0] + 2); min[2] = Math.min(min[2], c.def.at[1] - 2); max[2] = Math.max(max[2], c.def.at[1] + 2); } for (const v of view.extras?.vehicles || []) { const r = VEHICLES[v.kind].size[0] / 2 + 1; min[0] = Math.min(min[0], v.at[0] - r); max[0] = Math.max(max[0], v.at[0] + r); min[2] = Math.min(min[2], v.at[2] - r); max[2] = Math.max(max[2], v.at[2] + r); } return isFinite(min[0]) ? { min, max } : { min: [-10, 0, -10], max: [10, 10, 10] }; };

  // ---- camera: orbit, zoom, pan, shake
  const cam = view.cam = { target: new THREE.Vector3(0, 6, 0), yaw: 0.7, pitch: 0.32, dist: 60, tYaw: 0.7, tPitch: 0.32, tDist: 60, tTarget: new THREE.Vector3(0, 6, 0), trauma: 0, min: 8, max: 190, auto: 0 };
  view.orbit = (dx, dy) => { lastOrbit = time; if (camSel) { off.yaw -= dx * 0.0052; off.pitch = Math.max(-0.6, Math.min(0.8, off.pitch + dy * 0.0042)); return; } cam.tYaw -= dx * 0.0052; cam.tPitch = Math.max(0.05, Math.min(1.42, cam.tPitch + dy * 0.0042)); };
  view.zoom = f => { cam.tDist = Math.max(cam.min, Math.min(cam.max, cam.tDist * f)); };
  view.pan = (dx, dy) => { const k = cam.dist * 0.0014, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); cam.tTarget.x += (-dx * c - dy * s * 0.0) * k; cam.tTarget.z += (dx * s) * k; cam.tTarget.y = Math.max(1, Math.min(Math.max(90, (view.tall || 0) * 0.9), cam.tTarget.y + dy * k)); const lim = (view.half || 34) + 10; cam.tTarget.x = Math.max(-lim, Math.min(lim, cam.tTarget.x)); cam.tTarget.z = Math.max(-lim, Math.min(lim, cam.tTarget.z)); };
  view.frame = (b, { snap = false, yaw = null, pitch = null } = {}) => {
    const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, h = b.max[1], w = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
    const portrait = H > W, fov = camera.fov * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(fov / 2) * (W / H));
    const need = Math.max((h * 0.62 + 3) / Math.tan(fov / 2), (w * 0.6 + 4) / Math.tan(hfov / 2));
    cam.tTarget.set(cx, Math.max(2.5, h * (portrait ? 0.4 : 0.42)), cz); cam.tDist = Math.max(cam.min + 6, Math.min(cam.max, need * 1.12));
    if (yaw != null) cam.tYaw = yaw; if (pitch != null) cam.tPitch = pitch;
    if (snap) { cam.target.copy(cam.tTarget); cam.dist = cam.tDist; cam.yaw = cam.tYaw; cam.pitch = cam.tPitch; }
  };
  view.shake = a => { if (view.shakeOn !== false) cam.trauma = Math.min(1, cam.trauma + a); };
  function placeCamera(dt) {
    const k = 1 - Math.exp(-dt * 9);
    cam.tYaw += cam.auto * dt;
    cam.yaw += (cam.tYaw - cam.yaw) * k; cam.pitch += (cam.tPitch - cam.pitch) * k; cam.dist += (cam.tDist - cam.dist) * k; cam.target.lerp(cam.tTarget, k);
    boomClear();
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, Math.max(0.6, cam.target.y + Math.sin(cam.pitch) * cam.dist), cam.target.z + Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.target);
    // the near plane moves out with the camera (R4, #330): seen from 500 m a 0.5 m near plane leaves the ground's depth too coarse
    camera.near = Math.max(0.5, Math.min(3, cam.dist * 0.004));
    // the view sits between the HUD's top and bottom bars
    const r = reserve(), off = (r.bottom - r.top) / 2;
    camera.setViewOffset(W, H, 0, off * 0.8, W, H);
    if (cam.trauma > 0.001) {
      const s = cam.trauma * cam.trauma * (view.shakeScale ?? 1), t = time * 31;
      camera.position.x += (Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1)) * 0.22 * s; camera.position.y += (Math.sin(t * 1.7 + 2) + Math.sin(t * 3.7)) * 0.2 * s;
      camera.rotation.z += Math.sin(t * 2.3 + 4) * 0.022 * s; camera.rotation.x += Math.sin(t * 1.9) * 0.012 * s;
      cam.trauma = Math.max(0, cam.trauma - dt * 1.5);
    }
    camera.updateMatrixWorld();
  }

  // ---- picking: a ray against every part's box (its real size), the ball, and the ground
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), o = new THREE.Vector3(), d = new THREE.Vector3();
  view.pick = (cx, cy, all = null) => {
    const rect = canvas.getBoundingClientRect(); ndc.set((cx - rect.left) / rect.width * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const gy = ray.ray.direction.y, tGround = gy < -1e-6 ? -ray.ray.origin.y / gy : Infinity;
    let best = null, bt = Infinity;
    for (const pc of view.pieces.values()) {
      if (pc.kind === 'hook') continue;
      Qt.set(pc.q[0], pc.q[1], pc.q[2], pc.q[3]).invert();
      o.copy(ray.ray.origin).sub(V.set(pc.pos[0], pc.pos[1], pc.pos[2])).applyQuaternion(Qt); d.copy(ray.ray.direction).applyQuaternion(Qt);
      let t0 = 0, t1 = Infinity, axis = -1, sgn = 0, hit = true;
      if (pc.shape === 'ball') { const r = pc.size[0] / 2, b = o.dot(d), c = o.dot(o) - r * r, disc = b * b - c; if (disc < 0) continue; t0 = -b - Math.sqrt(disc); if (t0 < 0) continue; axis = 1; sgn = 1; }
      else for (let a = 0; a < 3 && hit; a++) {
        const h = Math.max(pc.size[a] / 2, 0.06), oa = o.getComponent(a), da = d.getComponent(a);
        if (Math.abs(da) < 1e-9) { if (Math.abs(oa) > h) hit = false; continue; }
        let ta = (-h - oa) / da, tb = (h - oa) / da, s = -1; if (ta > tb) { const x = ta; ta = tb; tb = x; s = 1; }
        if (ta > t0) { t0 = ta; axis = a; sgn = s; } if (tb < t1) t1 = tb; if (t0 > t1) hit = false;
      }
      if (!hit || axis < 0) continue;
      // (every part the ray goes through, for a line of cutters: where it enters each)
      if (all && t0 < tGround && pc.kind === 'part') { const w = V.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t0); all.push({ piece: pc.id, m: pc.m, kind: pc.kind, bid: pc.bid, tag: pc.tag, t: t0, at: [w.x, w.y, w.z], size: pc.size }); }
      if (t0 >= bt) continue;
      bt = t0; const n = [0, 0, 0]; n[axis] = sgn;
      V.set(n[0], n[1], n[2]); if (pc.shape === 'ball') V.copy(o).addScaledVector(d, t0).normalize(); V.applyQuaternion(Qt.invert());
      best = { piece: pc.id, m: pc.m, kind: pc.kind, bid: pc.bid, tag: pc.tag, normal: [V.x, V.y, V.z], t: t0 };
    }
    const dy = ray.ray.direction.y, tg = dy < -1e-6 ? -ray.ray.origin.y / dy : Infinity;
    if (best && bt < tg) { V.copy(ray.ray.origin).addScaledVector(ray.ray.direction, bt); best.at = [V.x, V.y, V.z]; return best; }
    if (tg < 600) { V.copy(ray.ray.origin).addScaledVector(ray.ray.direction, tg); const lim = (view.half || 34) - 1.5; if (Math.abs(V.x) > lim || Math.abs(V.z) > lim) return null; return { piece: 0, kind: 'ground', at: [V.x, 0, V.z], normal: [0, 1, 0] }; }
    return null;
  };
  /** Where a world point is on the page (CSS px), and whether it is in front of the camera. */
  view.project = at => { V.set(at[0], at[1], at[2]).project(camera); const rect = canvas.getBoundingClientRect(); return [rect.left + (V.x + 1) / 2 * rect.width, rect.top + (1 - V.y) / 2 * rect.height, V.z < 1 && V.z > -1]; };
  // a ring that shows where a tool would go
  const ghost = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 28), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide, toneMapped: false })); ghost.renderOrder = 40; ghost.visible = false; scene.add(ghost);
  view.ghost = (hit, ok = true) => { if (!hit) { ghost.visible = false; return; } ghost.visible = true; ghost.position.set(hit.at[0] + hit.normal[0] * 0.03, hit.at[1] + hit.normal[1] * 0.03, hit.at[2] + hit.normal[2] * 0.03); ghost.lookAt(ghost.position.x + hit.normal[0], ghost.position.y + hit.normal[1], ghost.position.z + hit.normal[2]); ghost.material.color.setHex(ok ? 0xffd060 : 0xff5a4a); };
  // rings on every part a line of charges would take (drawn over everything, facing the camera)
  const ringPool = [];
  view.preview = spots => {
    const n = spots ? Math.min(60, spots.length) : 0;
    while (ringPool.length < n) { const r = new THREE.Mesh(ghost.geometry, ghost.material.clone()); r.renderOrder = 41; r.visible = false; scene.add(r); ringPool.push(r); }
    ringPool.forEach((r, i) => { r.visible = i < n; if (i < n) { r.position.set(spots[i].at[0], spots[i].at[1], spots[i].at[2]); r.userData.ok = spots[i].ok !== false; r.material.color.setHex(r.userData.ok ? 0xffd060 : 0xff5a4a); } });
  };
  view.faceRings = () => { for (const r of ringPool) if (r.visible) { r.quaternion.copy(camera.quaternion); const s = Math.max(1, camera.position.distanceTo(r.position) / 22); r.scale.setScalar(s * (1 + 0.12 * Math.sin(time * 6))); } };
  // where an aimed swing of the ball will go: beads along the arc from where it is let go, through the target, and a ghost of the ball there
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false });
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), beadMat, 40); beads.count = 0; beads.frustumCulled = false; beads.renderOrder = 42; scene.add(beads);
  const ghostBall = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })); ghostBall.visible = false; ghostBall.renderOrder = 39; scene.add(ghostBall);
  const dropRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); dropRing.rotation.x = -Math.PI / 2; dropRing.visible = false; scene.add(dropRing);
  let swingPlanNow = null;
  view.swingGhost = (plan, { ball = 2, ok = true } = {}) => {
    swingPlanNow = plan && plan.pivot ? plan : null; ghostBall.visible = dropRing.visible = !!swingPlanNow; beads.count = 0; if (!swingPlanNow) return;
    const n = 36; beads.count = n; beadMat.color.setHex(ok ? 0xffd060 : 0xff5a4a); ghostBall.material.color.setHex(ok ? 0xffc040 : 0xff5a4a);
    for (let i = 0; i < n; i++) { const a = plan.theta * (1 - 1.55 * i / (n - 1)), p = arcPoint(plan, a), s = a > 0 ? 1 : 0.55; M4.compose(V.set(p[0], p[1], p[2]), Qt.identity(), S.set(s, s, s)); beads.setMatrixAt(i, M4); }
    beads.instanceMatrix.needsUpdate = true;
    ghostBall.position.set(plan.at[0], plan.at[1], plan.at[2]); ghostBall.scale.setScalar(ball);
    dropRing.position.set(plan.at[0], 0.06, plan.at[2]); dropRing.scale.setScalar(ball * 0.6);
  };
  /** R7: only the spot a ball crane is sent at (it finds its own way there). */
  view.target = (at, ball = 2) => { view.swingGhost(null); if (!at) return; ghostBall.visible = dropRing.visible = true; ghostBall.position.set(at[0], at[1], at[2]); ghostBall.scale.setScalar(ball); dropRing.position.set(at[0], 0.06, at[2]); dropRing.scale.setScalar(ball * 0.6); };
  /** The slew that turns crane `id` to the screen's left (dir -1) or right (1) from where the camera is now. */
  view.craneSlew = (id, dir) => { const c = cranes.get(id); if (!c) return dir; const r = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); return slewForScreen(dir, c.data?.angle ?? (c.def.angle || 0) * Math.PI / 180, [r.x, r.y, r.z]); };
  view.craneDef = id => { const c = cranes.get(id); return c ? { at: c.def.at, height: c.def.height, reach: c.def.reach, near: c.def.near, ball: c.def.ball } : null; };
  // a line from the first end of a rope being tied to the pointer
  const tying = ropeMesh(tex, { thick: 0.05 }); tying.mesh.visible = false; tying.mesh.castShadow = false; scene.add(tying.mesh);
  view.tying = (a, b) => { tying.mesh.visible = !!(a && b); if (a && b) tying.update(a, b, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.03); };

  // ---- size, quality
  view.resize = () => {
    const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, coarse ? Q.phoneRatio : Math.max(1, Q.ratio)) * (Q.scale ?? 1);
    if (w === W && h === H && dpr === ratio) return;
    W = w; H = h; ratio = dpr;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    if (composer) { composer.setSize(W * ratio, H * ratio); aoPass?.setSize(W * ratio, H * ratio); bloomPass?.setSize(W * ratio / 2, H * ratio / 2); }
  };
  view.setQuality = q => view.setGraphics({ base: q });
  /** R5 (owner 12-25, game-standards §16.4): a preset (low / medium / high) with one switch per costly feature on top.
   *  g = { base, shadows: off | sharp | soft, ao, glow, grade, aa (bools), particles: few | normal | many, dust, shards
   *  (bools), distance: near | far, scale (0.5-1, of the preset's pixel ratio) }. A missing switch keeps the preset's. */
  view.setGraphics = (g = {}) => {
    const base = QUALITY[g.base] ? g.base : 'medium', P = QUALITY[base];
    view.quality = base; view.graphics = { ...g, base };
    const shadows = g.shadows ?? (base === 'high' ? 'soft' : 'sharp'), ao = g.ao ?? P.ao, glow = g.glow ?? P.bloom, grade = g.grade ?? P.post, aa = g.aa ?? P.msaa > 0;
    Q = { ...P, ao, bloom: glow, grade, post: ao || glow || grade || aa, msaa: aa ? (P.msaa || 2) : 0, scale: g.scale ?? 1,
      shadow: shadows === 'soft' ? 2048 : shadows === 'sharp' ? Math.min(P.shadow, 1536) : 0 };
    renderer.shadowMap.enabled = !!Q.shadow; sun.castShadow = !!Q.shadow;
    if (Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.radius = shadows === 'soft' ? 2.5 : 1; } sun.shadow.map?.dispose(); sun.shadow.map = null;
    scene.traverse(o => { if (o.material) for (const mm of [].concat(o.material)) mm.needsUpdate = true; });      // (shadow on / off changes the shaders)
    fx.setQuality({ few: 'low', normal: 'medium', many: 'high' }[g.particles] || base); fx.shards = g.shards ?? true; view.dustOn = g.dust ?? true;
    view.farLimit = g.distance === 'near' ? 0.45 : 1; camera.far = 2400 * view.farLimit; camera.updateProjectionMatrix();
    if (scene.fog) scene.fog.density = (lookNow?.density ?? 0.0026) * (view.farLimit < 1 ? 1.7 : 1);
    W = 0; view.resize(); buildPost();
  };
  /** Compile every shader before the first frame of play (no hitch at the first blast). */
  view.warm = () => { try { renderer.compile(scene, camera); } catch { /* a lost context: the first frame compiles instead */ } };

  // ---- a frame
  view.update = (dt, now = performance.now()) => {
    time += dt;
    const a = Math.min(1, Math.max(0, (now - animStart) / 1000 / animDur));
    for (const pc of moving) {
      const p0 = pc.p0, p1 = pc.p1; pc.pos[0] = p0[0] + (p1[0] - p0[0]) * a; pc.pos[1] = p0[1] + (p1[1] - p0[1]) * a; pc.pos[2] = p0[2] + (p1[2] - p0[2]) * a;
      const q0 = pc.q0, q1 = pc.q1, sgn = q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3] < 0 ? -1 : 1;
      let x = q0[0] + (q1[0] * sgn - q0[0]) * a, y = q0[1] + (q1[1] * sgn - q0[1]) * a, z = q0[2] + (q1[2] * sgn - q0[2]) * a, w = q0[3] + (q1[3] * sgn - q0[3]) * a; const l = 1 / Math.hypot(x, y, z, w);
      pc.q[0] = x * l; pc.q[1] = y * l; pc.q[2] = z * l; pc.q[3] = w * l;
      writePiece(pc);
      if (pc.panes) for (const p of pc.panes) writePane(p);
      if (pc.decor) for (const dd of pc.decor) { if (dd.gone) continue; if ((dd.kind === 'desk' || dd.kind === 'shelf') && (pc.speed > 5 || Math.abs(pc.q[3]) < 0.94)) hideDecor(dd, pc); else writeDecor(dd, pc); }
    }
    for (const G of Object.values(groups)) { if (G.colorDirty) { G.mesh.instanceColor.needsUpdate = true; G.colorDirty = false; } }
    // office lights: a hurt building's lights flicker, then fail floor by floor as the floors move
    let lit = false;
    for (const dl of lightsOf) {
      if (dl.gone) continue; const b = buildings.get(dl.bid); if (!b || !b.hurt) continue;
      const age = time - b.hurt, h = dl.host, moved = Math.hypot(h.pos[0] - h.home[0], h.pos[1] - h.home[1], h.pos[2] - h.home[2]);
      let k = 1; if (moved > 0.35) k = 0; else { const f = Math.sin(time * 37 + dl.seed * 7) * Math.sin(time * 13.3 + dl.seed); k = age < 0.25 ? 0.15 : f > 0.25 - Math.min(0.5, age * 0.12) ? 1 : 0.12; }
      if (k !== dl.k) { dl.k = k; lightMesh.setColorAt(dl.slot, C.setRGB(...(dl.base || [1, 0.86, 0.62])).multiplyScalar((dl.bright ?? lookNow.interior) * k)); lit = true; }
    }
    if (lit) lightMesh.instanceColor.needsUpdate = true;
    // charges blink; a lit fuse blinks fast
    for (const m of charges.values()) { const c = m.data, rate = c?.armed ? 14 : 2.2; m.led.visible = Math.sin(time * rate * Math.PI) > 0; }
    for (const c of cranes.values()) c.beacon.visible = Math.sin(time * 3) > 0.2;
    if (swingPlanNow) ghostBall.material.opacity = 0.22 + 0.1 * Math.sin(time * 5);
    for (const f of frames) f.pulse(f.goal.building === hiGoal ? time * 3.2 : time);   // (a lit goal blinks fast)
    edge?.face(camera);
    backdrop?.update(dt);
    for (const v of view.extras.vehicles) machines.get(v.piece)?.update(v, dt, time, fx);
    chaseTick(dt);
    placeCamera(dt);
    // (a tall site's camera stands out among the city: blocks in the way of the site, its foot or its top step aside)
    if (backdrop) { groundAt.set(cam.target.x, 0, cam.target.z); topAt.set(cam.target.x, Math.max(cam.target.y, view.tall || 0), cam.target.z); backdrop.clearView(camera.position, [cam.target, groundAt, topAt]); }
    view.faceRings();
    fx.update(dt, time);
    flushSlots();
    // (machines and cranes, rubble bits and glass in the air cast shadows too; a still site keeps the shadows it has)
    let stance = 0; for (const c of view.extras.cranes) stance += c.angle * 7 + (c.radius || 0) * 3; for (const v of view.extras.vehicles) stance += v.at[0] + v.at[2] * 3 + v.heading * 5 + (v.ext || 0) * 7 + (v.elev || 0) * 11;
    const stirs = Math.abs(stance - lastStance) > 0.002 || view.extras.vehicles.some(v => v.busy) || view.extras.cranes.some(c => c.phase) || view.extras.ropes.some(r => r.winch); lastStance = stance;
    if (moving.size || fx.counts.bits || fx.counts.tris || stirs) shadeUntil = Math.max(shadeUntil, time + 0.05);
    renderer.shadowMap.autoUpdate = false; if (view.shadeAll || time <= shadeUntil || time - lastShade > 0.5) { renderer.shadowMap.needsUpdate = true; lastShade = time; }
    if (composer) { if (gradePass) gradePass.uniforms.time.value = time % 100; composer.render(dt); } else renderer.render(scene, camera);
    view.stats.draws = renderer.info.render.calls; view.stats.tris = renderer.info.render.triangles; renderer.info.reset();
  };
  /** A picture of the scene now (for the result card and bug reports). */
  view.still = (type = 'image/jpeg', q = 0.85) => { view.update(0); return canvas.toDataURL(type, q); };
  /** The bug report's picture (R6: the reports arrived all black — the canvas was read after the browser cleared it):
   *  draw a frame and copy it in the same moment, at most `side` pixels on the long side, as a JPEG. */
  view.shot = (side = 1100, q = 0.62) => {
    view.update(0);
    const k = Math.min(1, side / Math.max(canvas.width, canvas.height)), c = document.createElement('canvas');
    c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  };
  view.counts = () => ({ pieces: view.pieces.size, moving: moving.size, panes: [...view.panes.values()].filter(p => !p.broken).length, ...fx.counts });
  view.setQuality('medium');
  view.reset({});
  return view;
}
export { MAT_COLOR };

// Tower City — the picture. Drawn in 3D (three.js) from the side at a slight angle, so it reads like a 2D game: the tower
// in front, the city behind, a sky that changes as you climb (haze low down, clouds, then the deep blue high up), a
// tower crane whose hook swings over the top, and everything the simulation reports (pieces, sway, breaks, dust).
// The view only reads the simulation; it never changes it.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { makeTextures, rnd } from './textures.js';
import { pieceMaterials, buildPiece, signBoard, DEPTH } from './pieces.js';
import { buildWorld } from './world.js';

// looks: the sun, the sky from the horizon up to high altitude, the haze, how much the windows glow
export const LOOKS = {
  golden: { elev: 22, azim: -38, sun: 0xffd2a0, sunI: 3.1, hemiSky: 0xb8c8e8, hemiGround: 0x6a5a48, hemiI: 1.0, horizon: [0.96, 0.78, 0.6], zenith: [0.33, 0.52, 0.82], high: [0.06, 0.14, 0.38], fog: 0xc9c4c2, density: 0.0011, exposure: 0.95, glow: 0.35 },
  day: { elev: 48, azim: -30, sun: 0xfff4e4, sunI: 2.8, hemiSky: 0xc4d8f2, hemiGround: 0x6e6a60, hemiI: 1.05, horizon: [0.8, 0.87, 0.94], zenith: [0.36, 0.58, 0.9], high: [0.05, 0.16, 0.42], fog: 0xc2d2e2, density: 0.0010, exposure: 0.92, glow: 0.05 },
  dusk: { elev: 7, azim: -20, sun: 0xff9a5c, sunI: 2.6, hemiSky: 0x8a90c8, hemiGround: 0x3a3040, hemiI: 1.15, horizon: [0.98, 0.58, 0.42], zenith: [0.3, 0.34, 0.62], high: [0.05, 0.06, 0.2], fog: 0x9a8a9a, density: 0.0013, exposure: 1.02, glow: 1.25 },
};
const QUALITY = {
  low: { shadows: 'sharp', glow: false, grade: false, aa: false, particles: 'few', clouds: true, distance: 'near', scale: 1, fog: true, maxRatio: 1.25, shadowSize: 1024 }, // really low (2026-12-30): 1.25x sharpness, 1024 shadows
  medium: { shadows: 'sharp', glow: true, grade: true, aa: true, particles: 'normal', clouds: true, distance: 'far', scale: 1, fog: true },
  high: { shadows: 'soft', glow: true, grade: true, aa: true, particles: 'many', clouds: true, distance: 'far', scale: 1, fog: true },
};
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 g = c + amount * mix(vec3(-0.01, 0.0, 0.02), vec3(0.02, 0.008, -0.015), smoothstep(0.2, 0.8, l));
      g = mix(vec3(l), g, 1.0 + 0.1 * amount); vec2 d = vUv - 0.5; g *= 1.0 - amount * 0.22 * smoothstep(0.3, 0.95, dot(d, d) * 2.2);
      gl_FragColor = vec4(g, 1.0); }`,
};
// the sky dome: horizon -> zenith, the zenith deepening toward high-altitude blue as the camera climbs; a sun glow
const SkyShader = {
  uniforms: { uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAlt: { value: 0 } },
  vertexShader: 'varying vec3 vDir; void main() { vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
  fragmentShader: `uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uHigh; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uAlt; varying vec3 vDir;
    void main() { vec3 d = normalize(vDir); float e = clamp(d.y, -1.0, 1.0);
      vec3 zen = mix(uZenith, uHigh, smoothstep(0.0, 1.0, uAlt));
      float h = pow(max(e, 0.0), mix(0.45, 0.3, uAlt));
      vec3 c = mix(uHorizon, zen, h);
      c = mix(c, uHorizon * 0.92, (1.0 - smoothstep(-0.02, 0.08 + 0.1 * (1.0 - uAlt), e)) * (1.0 - 0.5 * uAlt));    // haze at the horizon, thinner high up
      float s = max(dot(d, uSun), 0.0); c += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25 * (1.0 - 0.5 * uAlt));
      if (e < 0.0) c = mix(c, uHorizon * 0.7, smoothstep(0.0, -0.3, e));
      gl_FragColor = vec4(c, 1.0); }`,
};

export function createView(canvas, { reserve = () => ({ top: 0, bottom: 0 }) } = {}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;            // (never PCFSoft: lessons rule 95)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 6000);
  const T = makeTextures(), M = pieceMaterials(T);
  const view = { renderer, scene, camera, quality: 'medium', gfx: { ...QUALITY.medium }, stats: { draws: 0, tris: 0 }, overlay: false, follow: { y: 20, x: 0, off: 0, user: false }, meshes: new Map() };

  // ---- light and sky
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({ ...SkyShader, side: THREE.BackSide, depthWrite: false })); sky.renderOrder = -1; scene.add(sky);
  scene.fog = new THREE.FogExp2(0xffffff, 0.0015);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const sunDir = new THREE.Vector3();
  let look = LOOKS.golden, world = null, level = null;
  function setLook(name) {
    look = LOOKS[name] || LOOKS.golden; view.look = name;
    const e = look.elev * Math.PI / 180, a = look.azim * Math.PI / 180; sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).normalize();
    sun.color.setHex(look.sun); sun.intensity = look.sunI; hemi.color.setHex(look.hemiSky); hemi.groundColor.setHex(look.hemiGround); hemi.intensity = look.hemiI;
    const U = sky.material.uniforms; U.uHorizon.value.setRGB(...look.horizon); U.uZenith.value.setRGB(...look.zenith); U.uHigh.value.setRGB(...look.high); U.uSun.value.copy(sunDir); U.uSunCol.value.setHex(look.sun);
    scene.fog.color.setHex(look.fog); renderer.toneMappingExposure = look.exposure;
    for (const m of M.lit) m.emissiveIntensity = look.glow;
    // the environment light (reflections in glass) from the sky itself
    const envScene = new THREE.Scene(), s2 = sky.clone(); s2.material = sky.material.clone(); s2.material.uniforms = THREE.UniformsUtils.clone(sky.material.uniforms); envScene.add(s2);
    envRT?.dispose(); envRT = pmrem.fromScene(envScene, 0, 1, 5000); scene.environment = envRT.texture; scene.environmentIntensity = 0.55; s2.material.dispose();
  }

  // ---- the crane: a lattice mast beside the site, a jib over it, a trolley, the rope and the hook block
  const lattice = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.strokeStyle = '#e8b020'; g.lineWidth = 9; g.strokeRect(4, 4, 120, 120); g.beginPath(); g.moveTo(4, 4); g.lineTo(124, 124); g.moveTo(124, 4); g.lineTo(4, 124); g.stroke(); g.strokeStyle = 'rgba(70,50,10,.5)'; g.lineWidth = 2; g.strokeRect(9, 9, 110, 110); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
  const latMat = (rx, ry) => { const t = lattice.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }); };
  const crane = new THREE.Group(); scene.add(crane);
  const mastMat = latMat(1, 100), jibMat = latMat(30, 1);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(2.2, 200, 2.2), mastMat); mast.castShadow = true; crane.add(mast);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(70, 1.8, 1.8), jibMat); jib.castShadow = true; crane.add(jib);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 2.6), new THREE.MeshStandardMaterial({ map: T.steelGrey.map, color: 0xe8b020, roughness: 0.5 })); crane.add(cab);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 2.4), M.concreteDark); counter.castShadow = true; crane.add(counter);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 2.2), new THREE.MeshStandardMaterial({ map: T.steelGrey.map, color: 0x444a50, metalness: 0.6, roughness: 0.4 })); crane.add(trolley);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5, metalness: 0.6, map: T.steelGrey.map });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), ropeMat); crane.add(rope);
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.8), new THREE.MeshStandardMaterial({ map: T.steelGrey.map, color: 0xe8b020, roughness: 0.5, metalness: 0.4 })); block.castShadow = true; crane.add(block);
  const slings = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5), ropeMat); crane.add(m); return m; });
  // the plumb line: a faint line straight down from the trolley to the top of the tower — where the swing is centred
  const plumbMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.22, depthWrite: false }), plumb = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1), plumbMat); plumb.renderOrder = 14; crane.add(plumb);
  const JIB = 70; let jibAt = 28, jibLen = JIB;
  const between = (m, a, b) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };

  // ---- effects: dust puffs, flying chips, splashes, wind streaks (pooled; nothing compiled mid-game)
  const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const PUFFS = 90, puffs = [];
  for (let i = 0; i < PUFFS; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, color: 0xc8bba8, opacity: 0 })); s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3(), grow: 1 }); }
  const CHIPS = 220, chipMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.concrete, CHIPS); chipMesh.count = 0; chipMesh.castShadow = true; chipMesh.frustumCulled = false; scene.add(chipMesh);
  const chips = []; const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpE = new THREE.Euler();
  const STREAKS = 60, streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }), streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.06), streakMat, STREAKS); streaks.frustumCulled = false; scene.add(streaks);
  const streakPos = []; { const r = rnd(5); for (let i = 0; i < STREAKS; i++) streakPos.push({ x: r() * 2 - 1, y: r() * 2 - 1, z: (r() - 0.5) * 30 + 12, l: 3 + r() * 6 }); }
  const R = rnd(77);
  function puff(at, { n = 6, color = 0xc8bba8, size = 3, up = 1.5, spread = 3, life = 1.6 } = {}) {
    const many = view.gfx.particles === 'many' ? 1.5 : view.gfx.particles === 'few' ? 0.5 : 1;
    for (let k = 0; k < Math.round(n * many); k++) { const p = puffs.find(q => q.life <= 0); if (!p) return; p.life = p.max = life * (0.7 + R() * 0.6); p.s.visible = true; p.s.material.color.setHex(color); p.s.position.set(at[0] + (R() - 0.5) * spread, at[1] + (R() - 0.3) * 1.5, (R() - 0.5) * DEPTH + 2); p.v.set((R() - 0.5) * 2, up * (0.5 + R()), (R() - 0.5)); p.grow = size; p.s.scale.setScalar(size * 0.4); }
  }
  function chipsAt(at, { n = 10, speed = 6, mat = null } = {}) {
    const many = view.gfx.particles === 'many' ? 1.5 : view.gfx.particles === 'few' ? 0.5 : 1;
    for (let k = 0; k < Math.round(n * many); k++) { if (chips.length >= CHIPS) chips.shift(); chips.push({ p: new THREE.Vector3(at[0] + (R() - 0.5) * 3, at[1] + (R() - 0.5) * 2, (R() - 0.5) * DEPTH), v: new THREE.Vector3((R() - 0.5) * speed, R() * speed * 0.8, (R() - 0.2) * speed), r: new THREE.Vector3(R() * 6, R() * 6, R() * 6), s: 0.25 + R() * 0.6, life: 3 + R() * 2 }); }
  }

  // ---- the stress overlay: a see-through plate over each piece in its colour, and a bar along each joint
  const plateMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, depthTest: true }), plates = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), plateMat, 600); plates.count = 0; plates.frustumCulled = false; plates.renderOrder = 20; scene.add(plates);
  const jointMat = new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), joints = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.3), jointMat, 800); joints.count = 0; joints.frustumCulled = false; joints.renderOrder = 21; scene.add(joints);
  const ledgeMat = new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.18, depthWrite: false }), ledge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ledgeMat); ledge.visible = false; ledge.renderOrder = 15; scene.add(ledge);
  const ledgeEdges = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1), new THREE.MeshBasicMaterial({ color: 0xff5a44, transparent: true, opacity: 0.85 })); m.visible = false; scene.add(m); return m; });
  /** load (0 = none, 1 = at the limit) -> a colour: green, amber, red, deep red past the limit. */
  const ratioColor = view.ratioColor = (r, out = new THREE.Color()) => (r < 0.5 ? out.setRGB(0.25 + r * 0.9, 0.85, 0.35) : r < 0.8 ? out.setRGB(1, 0.85 - (r - 0.5) * 1.3, 0.2) : r < 1 ? out.setRGB(1, 0.3 - (r - 0.8), 0.15) : out.setRGB(0.75, 0.05, 0.12));

  // ---- post (Medium / High)
  let composer = null, bloomPass = null, gradePass = null, W = 1, H = 1, ratio = 1;
  function buildPost() {
    composer?.dispose?.(); composer = null; bloomPass = gradePass = null;
    if (!view.gfx.glow && !view.gfx.grade) return;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, W * ratio), Math.max(1, H * ratio), { type: THREE.HalfFloatType, samples: view.gfx.aa ? 4 : 0 });
    composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W * ratio, H * ratio);
    composer.addPass(new RenderPass(scene, camera));
    if (view.gfx.glow) { bloomPass = new UnrealBloomPass(new THREE.Vector2(W * ratio / 2, H * ratio / 2), 0.14, 0.45, 1.1); composer.addPass(bloomPass); }   // (threshold above the sky: lessons rule 75)
    composer.addPass(new OutputPass());
    if (view.gfx.grade) { gradePass = new ShaderPass(GradeShader); composer.addPass(gradePass); }
  }
  view.setGraphics = (g = {}) => {
    const base = QUALITY[g.base] || QUALITY.medium; view.quality = g.base || 'medium'; view.gfx = { ...base, ...g };
    const sh = view.gfx.shadows; renderer.shadowMap.enabled = sh !== 'off'; const size = sh === 'soft' ? 4096 : (view.gfx.shadowSize || 2048);
    if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    sun.shadow.radius = sh === 'soft' ? 3 : 1;
    scene.fog.density = view.gfx.fog === false ? 0 : look.density;
    for (const c of world?.clouds || []) c.visible = view.gfx.clouds !== false;
    view.resize(); buildPost();
  };

  // ---- the level
  view.setLevel = (lv) => {
    level = lv; world?.dispose(); if (world) scene.remove(world.group);
    world = buildWorld(lv, T, { quality: view.gfx }); scene.add(world.group); setLook(lv.look || 'golden');
    for (const m of M.lit) m.emissiveIntensity = look.glow;
    for (const m of world.lit) m.emissiveIntensity = m.userData.lamp ? look.glow * 2.4 : look.glow * 0.9;
    for (const [id, o] of view.meshes) { scene.remove(o.g); } view.meshes.clear(); signs.forEach(s => scene.remove(s.g)); signs.clear();
    // the mast stands left of the plot; the jib reaches past its far end (the trolley runs the whole plot)
    const reach = lv.crane?.reach || [(lv.crane?.x || 0) - 12, (lv.crane?.x || 0) + 12];
    crane.position.set(reach[0] - 14, 0, -10);
    const j0 = -12, j1 = reach[1] - crane.position.x + 8; jibLen = j1 - j0; jibAt = (j0 + j1) / 2;
    jib.scale.x = jibLen / JIB; jibMat.map.repeat.set(jibLen / 2.33, 1); counter.position.x = -10;
    view.follow = { y: 20, x: lv.crane?.x || 0, off: 0, user: false, w: 36 }; view.zoom = 1;
    for (const c of world.clouds) c.visible = view.gfx.clouds !== false;
    view.resize();
  };

  // ---- pieces: one model per piece, posed from the simulation (drawn between steps: lessons rule 28)
  const signs = new Map();
  function meshFor(p, sim) {
    let o = view.meshes.get(p.id);
    const green = !p.base && sim?.upg?.get(p.id)?.some(u => u.id === 'garden');
    const key = `${p.turns}|${green ? 1 : 0}`;
    if (o && o.key !== key) { scene.remove(o.g); view.meshes.delete(p.id); o = null; }
    if (!o) {
      const g = buildPiece({ kind: p.kind, base: p.base, boxes: p.boxes, w: p.w, h: p.h, variant: p.id * 7 % 11, green }, M);
      scene.add(g); o = { g, key, prev: { ...p.pose }, cur: { ...p.pose }, fade: 1, state: p.state, piece: p }; view.meshes.set(p.id, o);
    }
    return o;
  }
  /** Before a simulation step: what is drawn now becomes "previous". */
  view.capture = () => { for (const o of view.meshes.values()) { o.prev.x = o.cur.x; o.prev.y = o.cur.y; o.prev.a = o.cur.a; } };
  /** After the steps of a frame: make, keep or drop models to match the simulation. */
  view.sync = (sim) => {
    const seen = new Set();
    for (const p of sim.state.pieces.values()) {
      if (p.state === 'queue' || p.state === 'unused') continue;
      const o = meshFor(p, sim); seen.add(p.id);
      if (o.state !== p.state && p.state === 'hook') { o.prev = { ...p.pose }; }
      o.state = p.state; o.cur.x = p.pose.x; o.cur.y = p.pose.y; o.cur.a = p.pose.a;
      if (o.jump) { o.prev = { ...o.cur }; o.jump = false; }
    }
    for (const [id, o] of view.meshes) if (!seen.has(id)) { scene.remove(o.g); view.meshes.delete(id); }
    // merged parts carry a sign across their top
    const want = new Set();
    for (const m of sim.state.merges) {
      want.add(m.id); if (signs.has(m.id)) continue;
      const def = sim.data.merges[m.kind], ps = m.members.map(id => sim.state.pieces.get(id)).filter(Boolean); if (!ps.length) continue;
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of ps) { x0 = Math.min(x0, p.rest.x - p.w / 2); x1 = Math.max(x1, p.rest.x + p.w / 2); y1 = Math.max(y1, p.rest.y + p.h / 2); }
      const host = ps.reduce((a, b) => (b.rest.y > a.rest.y ? b : a)), g = new THREE.Group();
      const colors = { apartments: ['#2a2420', '#ffcf8a'], hq: ['#14202c', '#8fd3ff'], arcade: ['#2c1418', '#ffb0a0'], skygarden: ['#18261a', '#b8f0a0'] }[m.kind] || ['#1d2229', '#ffd27a'];
      const board = signBoard(def.name, { w: Math.min(9, (x1 - x0) * 0.55), h: 1.05, bg: colors[0], fg: colors[1] }); board.position.set((x0 + x1) / 2 - host.rest.x, y1 - host.rest.y - 0.2, DEPTH / 2 + 0.25); g.add(board);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.6, 0.35, DEPTH + 0.6), M.concreteDark); cornice.position.set((x0 + x1) / 2 - host.rest.x, y1 - host.rest.y + 0.1, 0); cornice.castShadow = true; g.add(cornice);
      scene.add(g); signs.set(m.id, { g, host: host.id, born: performance.now() });
    }
    for (const [id, s] of signs) if (!want.has(id)) { scene.remove(s.g); signs.delete(id); }
  };

  // ---- what happened: dust, chips, splashes, a shake
  let shake = 0;
  view.events = (evs, sim) => {
    for (const e of evs) {
      if (e.type === 'land') { puff([e.at[0], e.at[1] - 1.8], { n: 4 + Math.min(8, e.speed), size: 3, spread: 6 }); if (e.speed > 8) shake = Math.max(shake, Math.min(0.5, e.mass / 600)); }
      else if (e.type === 'break') { puff(e.at, { n: 6, size: 2.5, color: 0xb0a898 }); chipsAt(e.at, { n: 10 }); shake = Math.max(shake, 0.25); }
      else if (e.type === 'detach') { chipsAt(e.at, { n: 16 }); puff(e.at, { n: 8, size: 4 }); }
      else if (e.type === 'lost') { if (e.why === 'water') puff([e.at[0], (level.water?.[0]?.y ?? 0) + 0.5], { n: 14, color: 0xe8f2f8, size: 4, up: 4, life: 1.2 }); else { puff([e.at[0], e.at[1] - 1], { n: 10, size: 5, life: 2.4 }); chipsAt(e.at, { n: 12, speed: 4 }); } for (const id of e.pieces) { const o = view.meshes.get(id); if (o) o.gone = true; } }
      else if (e.type === 'toppled') shake = 0.8;
      else if (e.type === 'set') { for (const id of e.pieces) { const o = view.meshes.get(id); if (o) o.flash = 1; } }
    }
  };

  // ---- camera: follows the top; the player can look down (drag / wheel) and come back up
  view.scrollBy = dy => { view.follow.off = Math.min(0, view.follow.off + dy); view.follow.user = view.follow.off < -2; };
  view.snapTop = () => { view.follow.off = 0; view.follow.user = false; };
  let viewH = 80;
  view.resize = () => {
    const r = reserve(); W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, view.gfx.maxRatio || (coarse ? 2 : 1.5)) * (view.gfx.scale || 1); ratio = dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = W / Math.max(1, H);
    camera.updateProjectionMatrix(); composer?.setSize(W * dpr, H * dpr);
    // the play area between the bars: wide enough for the swing, tall enough to see the top and the hook
    const playH = Math.max(1, H - r.top - r.bottom) / H; playFrac = Math.max(0.55, playH);
    viewH = Math.max((view.follow?.w || 36) / camera.aspect, 62) / playFrac * (view.zoom || 1); view.playOffset = (r.bottom - r.top) / 2 / H;
  };
  let playFrac = 1;
  /** The span to keep in view [x0, x1]: what stands, the trolley's reach round where it is now, never less than 36 m. */
  function sceneSpan(sim) {
    const h = sim.hook(), sw = level?.crane?.swing || 3, tx = h.tx ?? h.x ?? 0, pw = h.piece ? h.piece.w / 2 : 2;
    let x0 = tx - sw - pw, x1 = tx + sw + pw;
    for (const p of sim.state.pieces.values()) { if (p.state !== 'set' || p.base) continue; for (const q of p.boxes) { const x = p.pose.x + q.ox; if (x - q.hx < x0) x0 = x - q.hx; if (x + q.hx > x1) x1 = x + q.hx; } }
    const r = level?.crane?.reach; if (r) { x0 = Math.max(x0, r[0] - 8); x1 = Math.min(x1, r[1] + 8); }
    const mid = (x0 + x1) / 2; if (x1 - x0 < 26) { x0 = mid - 13; x1 = mid + 13; }
    return [x0, x1];
  }
  /** The player's zoom: 1 = the framing above; pinch / Ctrl + wheel / + - change it (0.55 close .. 1.8 far). */
  view.zoom = 1;
  view.zoomBy = k => { view.zoom = Math.min(1.8, Math.max(0.55, view.zoom * k)); };
  view.zoomNow = () => view.zoom;
  /** A screen x -> the world x at the crane's depth, on the line through the middle of the view (a sideways drag). */
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hitV = new THREE.Vector3();
  view.worldX = (sx, sy = H / 2) => { ndc.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(zPlane, hitV) ? hitV.x : 0; };

  // ---- picking (the stress overlay's inspect)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();   // (worldX above uses these too: only once the page runs, after this line)
  view.pick = (x, y) => {
    ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, camera);
    const list = [...view.meshes.values()].filter(o => o.state === 'set').map(o => o.g); const hit = ray.intersectObjects(list, true)[0];
    if (!hit) return null; let g = hit.object; while (g.parent && !list.includes(g)) g = g.parent;
    for (const [id, o] of view.meshes) if (o.g === g) return id;
    return null;
  };
  view.project = (x, y, z = DEPTH / 2) => { const v = new THREE.Vector3(x, y, z).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };

  // ---- a frame
  let t = 0;
  view.draw = (alpha, dt, sim) => {
    t += dt;
    const S = sim.state;
    // pieces between steps
    for (const [id, o] of view.meshes) {
      const a = o.state === 'hook' ? 1 : alpha, x = o.prev.x + (o.cur.x - o.prev.x) * a, y = o.prev.y + (o.cur.y - o.prev.y) * a, ang = o.prev.a + (o.cur.a - o.prev.a) * a;
      o.g.position.set(x, y, 0); o.g.rotation.z = ang;
      if (o.gone) { o.fade -= dt * 0.8; o.g.position.y -= (1 - o.fade) * 2; if (o.fade <= 0) o.g.visible = false; }
    }
    for (const s of signs.values()) { const o = view.meshes.get(s.host); if (o) { s.g.position.copy(o.g.position); s.g.rotation.z = o.g.rotation.z; s.g.visible = o.g.visible; } }
    // crane
    const h = sim.hook(), hx = h.x ?? 0, hy = h.hookY || (S.top + 20);
    const jy = hy + 4; mast.position.set(0, jy / 2, 0); mast.scale.y = jy / 200; mastMat.map.repeat.set(1, jy / 2.2);
    jib.position.set(jibAt, jy + 1.1, 0); cab.position.set(2.6, jy - 1.4, 0); counter.position.set(-10, jy + 0.2, 0);
    // the trolley where the player has driven it, the hook block where the swing has carried it (the rope leans)
    const tz = -crane.position.z, trx = (h.tx ?? hx) - crane.position.x, tx = hx - crane.position.x; trolley.position.set(trx, jy, tz);
    const blockY = hy - crane.position.y; block.position.set(tx, blockY + 0.6, tz); block.rotation.z = Math.atan2(tx - trx, jy - blockY) * 0.6;
    between(rope, new THREE.Vector3(trx, jy - 0.3, tz), new THREE.Vector3(tx, blockY + 1.2, tz));
    const pTop = Math.max(0, S.top) - crane.position.y, pLen = Math.max(0.1, blockY - 1 - pTop);
    plumb.visible = sim.hook().phase !== 'none' && view.plumbOn !== false; plumb.position.set(trx, pTop + pLen / 2, DEPTH / 2 + 0.5 + tz); plumb.scale.y = pLen;
    const hp = h.piece ? view.meshes.get(h.piece.id) : null;
    slings.forEach((s, i) => { s.visible = !!hp; if (!hp) return; const p = h.piece, top = hp.g.position.y + p.h - p.shape.cy - crane.position.y; between(s, new THREE.Vector3(tx, blockY, tz), new THREE.Vector3(hp.g.position.x - crane.position.x + (i % 2 ? 1 : -1) * Math.min(3, p.w / 2 - 0.5), top, (i < 2 ? -1 : 1) * 5 + tz)); });
    if (!hp) block.position.y = blockY + 0.6;
    // camera
    // how wide to look: the tower as built and where the trolley can swing the hook (at least 36 m, at most the plot and
    // a margin): the view zooms out as the tower widens, and the player's own zoom (pinch, Ctrl + wheel) on top
    const F = view.follow, ext = sceneSpan(sim), wantW = (ext[1] - ext[0]) + 10, wantX = (ext[0] + ext[1]) / 2;
    F.w += (wantW - F.w) * Math.min(1, dt * 1.5); F.x += (wantX - F.x) * Math.min(1, dt * 1.2);
    viewH = Math.max(F.w / camera.aspect, 62) / playFrac * view.zoom;
    const top = Math.max(6, S.top), focus = Math.max(viewH * 0.24 - (level?.lostBelow ? 10 : 0), top + viewH * 0.1) + F.off;   // (the top a little above the middle; the ground may show below)
    F.y += (focus - F.y) * Math.min(1, dt * (F.user ? 10 : 2.5));
    const dist = viewH / 2 / Math.tan(camera.fov * Math.PI / 360), yaw = 0.17, pitch = 0.05, sh = shake > 0 && view.shakeOn !== false ? shake * 0.6 : 0;
    const cy = F.y - viewH * (view.playOffset || 0);
    camera.position.set(F.x + Math.sin(yaw) * dist + (Math.random() - 0.5) * sh, cy + Math.sin(pitch) * dist + (Math.random() - 0.5) * sh, Math.cos(yaw) * dist);
    camera.lookAt(F.x, cy, 0); shake = Math.max(0, shake - dt * 1.5);
    sky.position.copy(camera.position); sky.material.uniforms.uAlt.value = Math.min(1, Math.max(0, (cy - 60) / 700));
    if (view.gfx.fog !== false) scene.fog.density = look.density * (1 - 0.75 * Math.min(1, cy / 500));
    // sun + shadow box follow the view
    const half = viewH * 0.75; sun.position.set(F.x + sunDir.x * 300, cy + sunDir.y * 300, sunDir.z * 300); sun.target.position.set(F.x, cy, 0);
    const sc = sun.shadow.camera; sc.left = -half * 1.4; sc.right = half * 1.4; sc.top = half; sc.bottom = -half; sc.near = 10; sc.far = 800; sc.updateProjectionMatrix();
    // world, effects
    world?.update(dt, t, S.wind.W);
    for (const p of puffs) { if (p.life <= 0) continue; p.life -= dt; const k = p.life / p.max; p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.grow * (1.6 - k)); p.s.material.opacity = 0.55 * k; if (p.life <= 0) p.s.visible = false; }
    let n = 0;
    for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; c.life -= dt; c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < 0.1 && !level?.lostBelow) { c.p.y = 0.1; c.v.multiplyScalar(0.4); } if (c.life <= 0 || c.p.y < -60) { chips.splice(i, 1); continue; } tmpE.set(c.r.x * c.life, c.r.y * c.life, c.r.z); tmpM.compose(c.p, tmpQ.setFromEuler(tmpE), tmpS.setScalar(c.s)); chipMesh.setMatrixAt(n++, tmpM); }
    chipMesh.count = n; chipMesh.instanceMatrix.needsUpdate = true;
    // wind streaks across the view, faster and more of them as the wind at that height grows
    const wv = S.wind.W, speed = Math.abs(wv) * 9, show = view.gfx.particles === 'few' ? 20 : STREAKS;
    streakMat.opacity = Math.min(0.3, 0.05 + Math.abs(wv) * 0.06);
    for (let i = 0; i < STREAKS; i++) { const s = streakPos[i]; s.x += Math.sign(wv || 1) * dt * (0.25 + speed * 0.02) * (0.6 + (i % 5) * 0.12); if (s.x > 1.1) s.x -= 2.2; if (s.x < -1.1) s.x += 2.2; tmpM.compose(tmpV.set(F.x + s.x * viewH * camera.aspect * 0.6, cy + s.y * viewH * 0.5, s.z), tmpQ.identity(), tmpS.set(i < show ? s.l * (0.5 + Math.abs(wv) * 0.4) : 0, 1, 1)); streaks.setMatrixAt(i, tmpM); }
    streaks.instanceMatrix.needsUpdate = true;
    // the no-build ledge band
    const sit = sim.situation();
    if (sit?.kind === 'ledge') { ledge.visible = true; ledge.position.set(sit.x, cy, DEPTH / 2 + 1); ledge.scale.set(sit.width, viewH * 2, 1); ledgeEdges.forEach((m, i) => { m.visible = true; m.position.set(sit.x + (i ? 1 : -1) * sit.width / 2, cy, DEPTH / 2 + 1.1); m.scale.y = viewH * 2; }); }
    else { ledge.visible = false; ledgeEdges.forEach(m => { m.visible = false; }); }
    // stress overlay
    if (view.overlay) drawOverlay(sim); else { plates.count = 0; joints.count = 0; }
    // render
    renderer.info.reset();
    if (composer) composer.render(); else renderer.render(scene, camera);
    view.stats.draws = renderer.info.render.calls; view.stats.tris = renderer.info.render.triangles;
  };
  const col = new THREE.Color();
  function drawOverlay(sim) {
    const per = new Map();                                        // piece -> the worst joint it is in
    for (const b of sim.bonds()) { for (const id of [b.a, b.b]) if (id) per.set(id, Math.max(per.get(id) || 0, b.ratio)); }
    let n = 0;
    for (const p of sim.structure()) {
      const o = view.meshes.get(p.id); if (!o) continue; const r = per.get(p.id) || 0;
      for (const q of p.boxes) { const c = Math.cos(o.g.rotation.z), s = Math.sin(o.g.rotation.z); tmpM.compose(tmpV.set(o.g.position.x + c * q.ox - s * q.oy, o.g.position.y + s * q.ox + c * q.oy, (p.base ? 9 : DEPTH / 2) + 0.12), tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), o.g.rotation.z), tmpS.set(q.hx * 2 - 0.3, q.hy * 2 - 0.3, 1)); plates.setMatrixAt(n, tmpM); plates.setColorAt(n++, ratioColor(r, col)); }
    }
    plates.count = n; plates.instanceMatrix.needsUpdate = true; if (plates.instanceColor) plates.instanceColor.needsUpdate = true;
    let k = 0;
    for (const b of sim.bonds()) {
      const B = sim.state.pieces.get(b.b), o = view.meshes.get(b.b); if (!B || !o) continue;
      // the joint rides piece b: its rest line moved by b's displacement
      const dx = o.g.position.x - B.rest.x, dy = o.g.position.y - B.rest.y, da = o.g.rotation.z - B.rest.a, c = Math.cos(da), s = Math.sin(da);
      const mx = (b.p1[0] + b.p2[0]) / 2 - B.rest.x, my = (b.p1[1] + b.p2[1]) / 2 - B.rest.y;
      const wx = B.rest.x + dx + c * mx - s * my, wy = B.rest.y + dy + s * mx + c * my, ang = Math.atan2(b.p2[1] - b.p1[1], b.p2[0] - b.p1[0]) + da;
      tmpM.compose(tmpV.set(wx, wy, DEPTH / 2 + 0.3), tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang), tmpS.set(Math.max(0.3, b.len - 0.2), 0.55, 1)); joints.setMatrixAt(k, tmpM); joints.setColorAt(k++, ratioColor(b.ratio, col));
    }
    joints.count = k; joints.instanceMatrix.needsUpdate = true; if (joints.instanceColor) joints.instanceColor.needsUpdate = true;
  }
  view.counts = () => ({ pieces: view.meshes.size, puffs: puffs.filter(p => p.life > 0).length, chips: chips.length });
  view.dispose = () => { world?.dispose(); renderer.dispose(); };
  view.setGraphics({ base: 'medium' });
  return view;
}

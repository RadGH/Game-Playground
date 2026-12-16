// Water Kit — the review page: one small valley with every kind of water in it (a lake, a pond, a river with rocks and
// a ford running down to the sea, a beach, puddles on a track), every style, rain and wind from the Tree Kit's ONE
// weather, flow on / off, quality tiers and a frame-time readout. Tap the water to splash it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createWind, WIND_PRESETS } from '../../treekit/js/wind.js';
import { createWeather } from '../../treekit/js/weather-fx.js';
import { carveRiver } from '../../biomekit/js/rivers.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { createWaterWorld, createWaterView, createWaterSound, waterLevels, waterStyles, waterStyle, KINDS, LOOKS, REFLECTIONS, WAVE_MODES } from './kit.js';
import { adoptStage } from '../../shared/tool-stage.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const phone = () => innerWidth <= 820;
const pick = (v, list, d) => (list.includes(v) ? v : d);
const KIND_LABEL = { river: 'Rivers', lake: 'Lakes', pond: 'Ponds', sea: 'Seas and coasts', puddle: 'Puddles' };
const DEFAULT_STYLE = { river: 'mountain_stream', lake: 'clear_lake', pond: 'garden_pond', sea: 'temperate_sea', puddle: 'rain_puddle' };
const RAIN = { off: ['Off', 0], light: ['Light', 0.35], heavy: ['Heavy', 0.8], storm: ['Storm', 1] };
const WIND = { calm: ['Calm', 'calm', 0.05], breeze: ['Breeze', 'breeze', 0.3], gale: ['Gale', 'gale', 1] };
const QUAL = { low: 'Low', medium: 'Medium', high: 'High' };
const LOOK = { realistic: 'Realistic', cartoon: 'Cartoon', pixel: 'Pixel', clear: 'Clear' };
const LOOK_NOTE = {
  realistic: 'Realistic: colour by depth, the sky at a low angle, a sharp sun, detailed ripples.',
  cartoon: 'Cartoon: flat bands of colour, bold foam with an outline, little white sparkles.',
  pixel: 'Pixel: chunky cells, stepped motion and few colours, to sit with the pixel-art looks.',
  clear: 'Clear: very see-through; the bed and the dancing light on it show (Medium and High).',
};
const REFL = { off: 'Off', sky: 'Sky', mirror: 'Mirror' };
const WAVES = { style: 'As styled', calm: 'Calm', ripples: 'Ripples', rolling: 'Rolling' };
const QUAL_NOTE = {
  low: 'Low: plain lighting, one layer of ripples, one of rain rings, no sun glints. For older phones.',
  medium: 'Medium: sun glints, two layers of ripples and rain rings. The phone default.',
  high: 'High: Medium plus the dancing light on shallow, clear beds. The desktop default.',
};
const state = {
  view: pick(q.get('view'), ['overview', 'lake', 'river', 'ford', 'falls', 'sea', 'pond', 'puddles'], 'overview'),
  quality: pick(q.get('quality'), Object.keys(QUAL), phone() ? 'medium' : 'high'),
  rain: pick(q.get('rain'), Object.keys(RAIN), 'off'), wind: pick(q.get('wind'), Object.keys(WIND), 'breeze'),
  flow: q.get('flow') !== '0', styles: {}, focus: pick(q.get('focus'), KINDS, 'river'),
  look: pick(q.get('look'), LOOKS, 'realistic'), refl: pick(q.get('refl'), REFLECTIONS, 'sky'), waves: pick(q.get('waves'), WAVE_MODES, 'style'), scope: 'all',
  looks: {}, refls: {}, sound: q.get('sound') !== '0',
};
for (const k of KINDS) { const v = q.get(k); state.styles[k] = v && waterStyles(k).some(s => s.id === v) ? v : DEFAULT_STYLE[k]; }

// ---------------------------------------------------------------- the valley (pure numbers; drawn and asked alike)
const hills = (x, z) => 3.6 + 1.5 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.027) + 0.7 * Math.sin(x * 0.063 + z * 0.041) + 0.25 * Math.sin(x * 0.17 - z * 0.13);
const LAKE = { x: -52, z: -36, r: 24 }, POND = { x: 18, z: -44, r: 8 }, SEA_X = 86;
const PUDDLES = [[-14, 6, 0.9], [-9, 8.5, 0.6], [-4, 5.5, 1.2], [2, 8, 0.7], [7, 6.5, 1.0], [12, 9, 0.55], [17, 6, 0.8]];
const rim = (c, k) => { let m = Infinity; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; m = Math.min(m, hills(c.x + Math.cos(a) * c.r * k, c.z + Math.sin(a) * c.r * k)); } return m; };
const LAKE_LEVEL = rim(LAKE, 1.25) - 0.5, POND_LEVEL = rim(POND, 1.3) - 0.35, SEA_LEVEL = 0;
function land(x, z) {
  let h = hills(x, z);
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z), dp = Math.hypot(x - POND.x, z - POND.z);
  h = Math.min(h, Math.max(LAKE_LEVEL - 4.5, LAKE_LEVEL + (dl - LAKE.r) * 0.24));
  h = Math.min(h, Math.max(POND_LEVEL - 1.4, POND_LEVEL + (dp - POND.r) * 0.32));
  h = Math.min(h, Math.max(SEA_LEVEL - 7, SEA_LEVEL + (SEA_X - x) * 0.13 + Math.sin(z * 0.05) * 0.6));
  // a dirt track with dips that hold rain
  if (Math.abs(z - 7) < 3.5 && x > -22 && x < 24) for (const [px, pz, r] of PUDDLES) { const d = Math.hypot(x - px, z - pz); if (d < r * 1.3) h -= 0.13 * (1 - (d / (r * 1.3)) ** 2); }
  return h;
}
// (S7: the head of the river runs straight down the x axis, so the falls cross it square)
const pathZ = x => 44 - 16 * Math.sin(Math.max(x, -92) * 0.024 + 0.4) - Math.max(x, -92) * 0.08;
const PATH = []; for (let x = -130; x <= 96; x += 4) PATH.push([x, pathZ(x)]);
const R = carveRiver(land, PATH, { width: 10, depth: 1.5, bank: 3, blend: 10, drop: 0.7 });
// S7: a rock ledge across the head of the valley — the river pours over it (a 2.4 m fall: the Falls view)
const FALL_X = -108, FALL_H = 2.4;
const ledge = x => { const t = Math.max(0, Math.min(1, (x - FALL_X + 1.3) / 2.6)); return FALL_H * (1 - t * t * (3 - 2 * t)); };
const groundAt = (x, z) => R.groundAt(x, z) + ledge(x);
const riverSurf = (x, z) => R.near(x, z).surf + ledge(x);
const pathAt = s => { const n = Math.round(s * (PATH.length - 1)); return PATH[Math.max(0, Math.min(PATH.length - 1, n))]; };
// rocks standing in the river (white water round them) and a ford of stepping stones
const ROCKS = [], FORD = (() => { const [x, z] = pathAt(0.36); return { x, z, r: 4 }; })();
for (const [s, off, r] of [[0.12, 2.2, 0.9], [0.16, -1.5, 0.6], [0.22, 0.4, 1.1], [0.27, -2.8, 0.7], [0.45, 2.6, 0.8], [0.52, -0.8, 1.2], [0.6, 1.8, 0.6], [0.66, -2.4, 0.9]]) {
  const i = Math.round(s * (PATH.length - 1)), [x0, z0] = PATH[i], [x1, z1] = PATH[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
  ROCKS.push({ x: x0 - (z1 - z0) / l * off, z: z0 + (x1 - x0) / l * off, r });
}
const STONES = []; { const i = Math.round(0.36 * (PATH.length - 1)), [x0, z0] = PATH[i], [x1, z1] = PATH[i + 1], l = Math.hypot(x1 - x0, z1 - z0); for (let k = -2; k <= 2; k++) STONES.push({ x: x0 - (z1 - z0) / l * k * 1.9, z: z0 + (x1 - x0) / l * k * 1.9, r: 0.55 }); }

// ---------------------------------------------------------------- three.js
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: !phone(), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, phone() ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
stage.append(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#b9d3e4', 140, 520);
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 3; controls.maxDistance = 320;
const hemi = new THREE.HemisphereLight('#e2f0ff', '#5a6a3c', 1.25);
const sun = new THREE.DirectionalLight('#fff1d6', 2.7);
sun.position.set(80, 120, 50); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5;
Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 1, far: 400 });
scene.add(hemi, sun, sun.target);
const SKY = { top: new THREE.Color('#5d93c9'), horizon: new THREE.Color('#bcd6e8'), stormTop: new THREE.Color('#5d6670'), stormHor: new THREE.Color('#9aa4ac') };
const skyU = { uTop: { value: SKY.top.clone() }, uHor: { value: SKY.horizon.clone() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 uTop; uniform vec3 uHor; varying vec3 vD; void main(){ float y = max(vD.y, 0.0); gl_FragColor = vec4(mix(uHor, uTop, pow(y, 0.6)), 1.0); }',
}));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
// T3: the shared stage (its own sky kept: the water reflects it) — soft environment light, Reset view, stats pill,
// Picture quality and Full screen in ☰
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: stage, sky: false, env: 0.3, stats: $('readout') });

// the ground: one mesh, coloured by what it is (grass, sand, bank, the beds under each kind of water)
function buildGround(step) {
  const x0 = -150, x1 = 170, z0 = -100, z1 = 100, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const P = g.getAttribute('position'), col = new Float32Array(P.count * 3), c = new THREE.Color();
  const C = { grass: new THREE.Color('#6f8f45'), grass2: new THREE.Color('#8a9a4e'), sand: new THREE.Color('#d2bf93'), wetSand: new THREE.Color('#a8946a'), mud: new THREE.Color('#5a4a34'), pebbles: new THREE.Color('#8d8574'), rock: new THREE.Color('#7f7a70'), track: new THREE.Color('#8f7652'), lakeBed: new THREE.Color('#8b8068'), seaBed: new THREE.Color('#c8b78c') };
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), y = groundAt(x, z); P.setY(i, y);
    const n = Math.sin(x * 0.7) * Math.cos(z * 0.6) * 0.5 + 0.5;
    c.copy(C.grass).lerp(C.grass2, n * 0.3 + (Math.sin(x * 0.05 + z * 0.03) * 0.5 + 0.5) * 0.3);
    if (x > SEA_X - 22 && y < 2.2) c.copy(C.sand).lerp(C.wetSand, 1 - Math.min(1, Math.max(0, y) / 0.8));
    const rn = R.near(x, z);
    if (rn.d < rn.half + 3.5) c.lerp(C.pebbles, 1 - Math.max(0, (rn.d - rn.half) / 3.5));
    if (Math.abs(z - 7) < 3 && x > -22 && x < 24) c.lerp(C.track, 0.85);
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z), dp = Math.hypot(x - POND.x, z - POND.z);
    if (dl < LAKE.r + 3) c.lerp(C.lakeBed, Math.min(1, (LAKE.r + 3 - dl) / 4));
    if (dp < POND.r + 2) c.lerp(C.mud, Math.min(1, (POND.r + 2 - dp) / 3));
    if (y < SEA_LEVEL - 0.2 && x > SEA_X - 25) c.copy(C.seaBed);
    const lf = Math.abs(ledge(x - 0.4) - ledge(x + 0.4)) / 0.8;               // the ledge's face: bare rock
    if (lf > 0.3) c.lerp(C.rock, Math.min(1, (lf - 0.3) * 2.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.receiveShadow = true; m.name = 'ground';
  return m;
}
scene.add(buildGround(phone() ? 2 : 1.2));

// rocks and stepping stones (white water forms round them)
{
  const geo = new THREE.IcosahedronGeometry(1, 1), mat = new THREE.MeshStandardMaterial({ color: '#8a857a', roughness: 0.9, flatShading: true });
  const all = [...ROCKS, ...STONES], im = new THREE.InstancedMesh(geo, mat, all.length), M = new THREE.Matrix4();
  all.forEach((r, i) => { const flat = STONES.includes(r); M.compose(new THREE.Vector3(r.x, groundAt(r.x, r.z) + (flat ? 1.25 : r.r * 0.55), r.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * i, i * 1.7, 0.2)), new THREE.Vector3(r.r * 1.2, flat ? 0.42 : r.r * 1.1, r.r)); im.setMatrixAt(i, M); });
  im.castShadow = true; im.receiveShadow = true; im.name = 'river rocks'; scene.add(im);
}

// ---------------------------------------------------------------- the water
const world = createWaterWorld({ groundAt });
const BODY = {
  lake: () => ({ id: 'lake', kind: 'lake', level: LAKE_LEVEL, shape: { x: LAKE.x, z: LAKE.z, r: LAKE.r + 3.5, wobble: 0.12, seed: 3 }, margin: 3 }),
  pond: () => ({ id: 'pond', kind: 'pond', level: POND_LEVEL, shape: { x: POND.x, z: POND.z, r: POND.r + 1.6, wobble: 0.15, seed: 5 }, margin: 2 }),
  river: () => ({ id: 'river', kind: 'river', path: PATH.filter(p => p[0] < SEA_X + 6), width: 10, surface: riverSurf, obstacles: [...ROCKS, ...STONES], fords: [FORD], margin: 1.6 }),
  sea: () => ({ id: 'sea', kind: 'sea', level: SEA_LEVEL, bounds: [SEA_X - 30, -300, 380, 300], dir: Math.PI + 0.25 }),
};
const bodies = {};
function addBodies(kind) {
  if (kind === 'puddle') { bodies.puddle = PUDDLES.map(([x, z, r], i) => world.add({ id: 'puddle' + i, kind: 'puddle', style: state.styles.puddle, x, z, r, depth: 0.08 })); return; }
  bodies[kind] = world.add({ ...BODY[kind](), style: state.styles[kind] });
}
for (const k of KINDS) addBodies(k);
let view = createWaterView(world, { quality: state.quality, resolution: phone() ? 0.8 : 1, style: state.look, reflections: state.refl });
scene.add(view.group);
view.setFlow(state.flow);
if (state.waves !== 'style') view.setWaves(state.waves);
// the shader style, reflections and waves: all water, or one kind (the one whose style was picked last)
function applyLook(kind = null) {
  const which = state.scope === 'all' ? null : state.focus;
  if (kind && which && kind !== which) return;
  view.setLook(state.look, which); view.setReflections(state.refl, which); view.setWaves(state.waves, which);
}

// floating things: barrels ride the river to the sea, a boat on the lake and one off the beach, lily pads on the pond
const floaters = [];
{
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.85 }), band = new THREE.MeshStandardMaterial({ color: '#3d3a36', roughness: 0.6, metalness: 0.4 });
  const pad = new THREE.MeshStandardMaterial({ color: '#4f7f36', roughness: 0.7, side: THREE.DoubleSide }), hullM = new THREE.MeshStandardMaterial({ color: '#8b5a35', roughness: 0.8 });
  const barrel = () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.85, 14), wood); b.rotation.z = Math.PI / 2; const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 16), band); r1.rotation.y = Math.PI / 2; r1.position.x = 0.25; const r2 = r1.clone(); r2.position.x = -0.25; g.add(b, r1, r2); g.traverse(o => { o.castShadow = true; }); return g; };
  const boat = () => { const g = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 3.4), hullM); hull.position.y = 0.1; const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.35), wood); seat.position.y = 0.36; g.add(hull, seat); g.traverse(o => { o.castShadow = true; }); return g; };
  const lily = () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14, 0.4, Math.PI * 1.8), pad); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); return g; };
  const add = (obj, x, z, opts, tag) => { obj.position.set(x, 0, z); obj.rotation.y = Math.random() * 6.28; scene.add(obj); floaters.push({ obj, tag, h: view.float(obj, opts), opts }); };
  for (let i = 0; i < 4; i++) { const [x, z] = pathAt(0.05 + i * 0.1); add(barrel(), x, z, { size: 0.64, drift: true, sink: 0.45 }, 'barrel'); }
  add(boat(), LAKE.x + 6, LAKE.z - 4, { size: 0.5, drift: false, sink: 0.25 }, 'boat');
  add(boat(), SEA_X + 28, 10, { size: 0.5, drift: false, sink: 0.25 }, 'boat');
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 2 + (i % 4) * 1.3; add(lily(), POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r, { size: 0.05, drift: false, bob: 0.15, sink: 0 }, 'lily'); }
}

// ---------------------------------------------------------------- sound (S7): river murmur, the falls' roar, surf
const snd = createWaterSound({ volume: 0.55 });
const FALLS = [{ x: FALL_X, z: PATH.find(p => p[0] >= FALL_X)[1], strength: 0.7, reach: 90 }];
const _lis = new THREE.Vector3();

// ---------------------------------------------------------------- weather (the Tree Kit's ONE weather and wind)
const wind = createWind({ seed: 3, ...WIND_PRESETS[WIND[state.wind][1]], angle: Math.PI + 0.3 });
let clock = 0;
const wx = createWeather(scene, { quality: state.quality === 'high' ? 'medium' : state.quality, wind, heightAt: groundAt, waterAt: (x, z) => world.waterAt(x, z, clock), sun, darkenGround: false });

// ---------------------------------------------------------------- views
const VIEWS = {
  overview: ['Overview', [-40, 70, 125], [10, 0, 5]],
  lake: ['Lake', [LAKE.x + 30, LAKE_LEVEL + 7, LAKE.z + 26], [LAKE.x - 2, LAKE_LEVEL, LAKE.z - 4]],
  river: ['River', null, null], ford: ['Ford', null, null], falls: ['Falls', null, null],
  sea: ['Sea shore', [SEA_X - 24, 7, -26], [SEA_X + 26, 0, 6]],
  pond: ['Pond', [POND.x - 12, POND_LEVEL + 5.5, POND.z + 11], [POND.x, POND_LEVEL, POND.z]],
  puddles: ['Puddles', [-2, groundAt(-2, 14) + 3.2, 15], [2, groundAt(2, 6), 6]],
};
{ const [x, z] = pathAt(0.2), [x2, z2] = pathAt(0.27); VIEWS.river[1] = [x - 14, riverSurf(x, z) + 6, z + 10]; VIEWS.river[2] = [x2, riverSurf(x2, z2), z2]; }
{ const [x, z] = pathAt(0.36); VIEWS.ford[1] = [x + 9, riverSurf(x, z) + 4.5, z + 9]; VIEWS.ford[2] = [x, riverSurf(x, z), z];
  const zf = PATH.find(p => p[0] >= FALL_X)[1]; VIEWS.falls[1] = [FALL_X + 21, riverSurf(FALL_X + 21, zf) + 4.5, zf + 9]; VIEWS.falls[2] = [FALL_X + 1, riverSurf(FALL_X + 1, zf) + 0.6, zf]; }
const FOCUS_VIEW = { river: 'river', lake: 'lake', pond: 'pond', sea: 'sea', puddle: 'puddles' };
function setView(v) { state.view = v; const [, p, t] = VIEWS[v]; camera.position.set(...p); controls.target.set(...t); controls.update(); toolStage.homeHere(); }

// ---------------------------------------------------------------- panel
const seg = (el, opts, cur, on) => {
  el.textContent = '';
  for (const [id, label] of opts) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(id === cur)); b.onclick = () => on(id); el.append(b); }
};
const pct = v => `${fmt(v * 100, { decimals: 0 })}%`;
function panel() {
  seg($('views'), Object.entries(VIEWS).map(([k, v]) => [k, v[0]]), state.view, v => { setView(v); panel(); url(); });
  $('views').className = 'wk-chips';
  seg($('rain'), Object.entries(RAIN).map(([k, v]) => [k, v[0]]), state.rain, v => { state.rain = v; panel(); url(); });
  seg($('wind'), Object.entries(WIND).map(([k, v]) => [k, v[0]]), state.wind, v => { state.wind = v; wind.set?.(WIND_PRESETS[WIND[v][1]]); panel(); url(); });
  seg($('flow'), [[true, 'Flowing'], [false, 'Still']], state.flow, v => { state.flow = v; view.setFlow(v); panel(); url(); });
  seg($('quality'), Object.entries(QUAL), state.quality, v => setQuality(v));
  seg($('sound'), [[true, 'On'], [false, 'Off']], state.sound, v => { state.sound = v; if (v) snd.start(); else snd.stop(); panel(); url(); });
  $('sound-note').textContent = state.sound ? (snd.on ? 'The river murmurs, the falls roar and the sea breaks on the beach, louder as you come closer.' : 'Starts with your first tap on the water.') : 'Off.';
  const lk = view.lookOf(state.scope === 'all' ? KINDS.find(k => bodies[k]) : state.focus) || { style: state.look, reflections: state.refl };
  seg($('look'), Object.entries(LOOK), lk.style, v => { state.look = v; applyLook(); panel(); url(); });
  seg($('refl'), Object.entries(REFL), state.refl, v => { state.refl = v; applyLook(); panel(); url(); });
  seg($('waves'), Object.entries(WAVES), state.waves, v => { state.waves = v; applyLook(); panel(); url(); });
  seg($('scope'), [['all', 'All water'], ['focus', KIND_LABEL[state.focus]]], state.scope, v => { state.scope = v; panel(); url(); });
  $('look-note').textContent = LOOK_NOTE[lk.style] + (state.refl === 'mirror' && state.quality !== 'high' ? ' The mirror needs High quality (it shows the sky here).' : state.refl === 'mirror' ? ' Mirror: the scene drawn upside down at the level of the water nearest you.' : '');
  $('quality-note').textContent = QUAL_NOTE[state.quality];
  const box = $('styles'); box.textContent = '';
  for (const k of KINDS) {
    const g = document.createElement('div'); g.className = 'wk-group';
    const h = document.createElement('h3'); h.textContent = KIND_LABEL[k]; g.append(h);
    const chips = document.createElement('div'); chips.className = 'wk-chips';
    for (const s of waterStyles(k)) {
      const L = waterStyle(s.id), b = document.createElement('button'); b.type = 'button';
      const dot = document.createElement('span'); dot.className = 'wk-dot'; dot.style.background = `linear-gradient(135deg, ${L.shallow} 0 50%, ${L.deep} 50% 100%)`;
      b.append(dot, document.createTextNode(s.label)); b.dataset.style = s.id; b.dataset.kind = k;
      b.setAttribute('aria-pressed', String(state.styles[k] === s.id));
      b.onclick = () => setStyle(k, s.id);
      chips.append(b);
    }
    g.append(chips); box.append(g);
  }
  // the focused style's own numbers
  const L = waterStyle(state.styles[state.focus]);
  $('look-title').textContent = `${KIND_LABEL[state.focus]} — ${L.label}`;
  $('look-about').textContent = L.about;
  const rows = [
    ['Colour', `<span class="wk-swatch" style="background:${L.shallow}"></span>shallow · <span class="wk-swatch" style="background:${L.deep}"></span>deep`],
    ['Cloudiness', pct(L.murk)], ['See-through to', `${fmt(L.clarity, { decimals: 1 })} m`], ['Glacial milk', pct(L.milk)],
    ['Flow', L.flow ? `${fmt(L.flow, { decimals: 1 })} m/s` : 'still'], ['Waves', L.waves ? `${fmt(L.waves * 2, { decimals: 2 })} m high, ${fmt(L.wavelength, { decimals: 0 })} m apart` : 'none'],
    ['White water', pct(L.foam)], ['Shore foam', pct(L.shoreFoam)], ['Ripples', pct(L.ripple)], ['Scum and weed', pct(L.scum)],
    ['Sky mirrored', pct(L.reflect)], ['Light on the bed', pct(L.caustics)], ...(L.glow ? [['Glow', pct(L.glow)]] : []),
  ];
  $('look-facts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}
function url() {
  const u = new URL(location.href), p = u.searchParams;
  p.set('view', state.view); p.set('look', state.look); p.set('refl', state.refl); p.set('waves', state.waves); p.set('quality', state.quality); p.set('rain', state.rain); p.set('wind', state.wind);
  if (state.flow) p.delete('flow'); else p.set('flow', '0');
  if (state.sound) p.delete('sound'); else p.set('sound', '0');
  for (const k of KINDS) if (state.styles[k] !== DEFAULT_STYLE[k]) p.set(k, state.styles[k]); else p.delete(k);
  history.replaceState(null, '', u);
}
function setStyle(kind, id) {
  state.focus = kind;
  if (state.styles[kind] !== id) {
    state.styles[kind] = id;
    for (const b of [].concat(bodies[kind])) world.remove(b);
    addBodies(kind);
    view.setFlow(state.flow);
    world.setWaves(state.scope === 'all' || state.focus === kind ? state.waves : 'style', kind);
    view.rebuild();          // a style switch is new uniforms on the same program: nothing to build
  }
  setView(FOCUS_VIEW[kind]); panel(); url();
}
async function setQuality(v) {
  if (v === state.quality) return;
  state.quality = v; panel(); url();
  $('loading').textContent = 'Building the water…'; $('loading').classList.remove('gone');
  view.setQuality(v);
  wx.setQuality(v === 'high' ? 'medium' : v);
  await warmAll();
  $('loading').classList.add('gone');
}

// ---------------------------------------------------------------- tap to splash; a fish jumps now and then
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; if (state.sound && !snd.on) { snd.start(); panel(); } });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects([...view.group.children.filter(o => o.isMesh), scene.getObjectByName('ground')], false)[0];
  if (hit) view.splash(hit.point.x, hit.point.z, 1.3);
});
let fishT = 3;

// ---------------------------------------------------------------- frame loop + readout
const frameMs = []; let last = performance.now(), hudT = 0;
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
const skyNow = new THREE.Color(), _c = new THREE.Color();
function frame(now) {
  const raw = now - last; last = now;
  frameMs.push(raw); if (frameMs.length > 120) frameMs.shift();
  const dt = Math.min(0.05, raw / 1000); clock += dt;
  controls.update();
  wind.update(dt);
  const rain = RAIN[state.rain][1];
  wx.update(dt, { camera, weather: null, kind: rain >= 1 ? 'storm' : rain > 0 ? 'rain' : 'clear', rain });
  const gloom = wx.numbers.gloom || 0;
  skyU.uTop.value.copy(SKY.top).lerp(SKY.stormTop, gloom); skyU.uHor.value.copy(SKY.horizon).lerp(SKY.stormHor, gloom);
  scene.fog.color.copy(skyU.uHor.value); sun.intensity = 2.7 * (1 - gloom * 0.7); hemi.intensity = 1.25 * (1 - gloom * 0.3);
  skyNow.copy(skyU.uHor.value).lerp(_c.copy(skyU.uTop.value), 0.3);
  view.update(dt, { t: clock, rain: wx.numbers.rain || 0, wind: WIND[state.wind][2], sky: skyNow, pixelScale: stage.clientHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360)) });
  // barrels that reach the sea start again upstream
  for (const f of floaters) if (f.tag === 'barrel' && (f.obj.position.x > SEA_X - 10 || world.waterAt(f.obj.position.x, f.obj.position.z, clock)?.kind === 'sea')) { const [x, z] = pathAt(0.03); f.obj.position.set(x, 0, z); }
  fishT -= dt; if (fishT < 0) { fishT = 2 + Math.random() * 4; const a = Math.random() * 6.28, r = Math.random() * LAKE.r * 0.7; view.splash(LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r, 0.35); }
  sky.position.copy(camera.position);
  if (snd.on) { _lis.copy(controls.target).lerp(camera.position, 0.35); snd.set(waterLevels(world, _lis.x, _lis.z, { falls: FALLS, t: clock })); }
  view.renderMirror(renderer, scene, camera);
  renderer.render(scene, camera);
  hudT += raw;
  if (hudT > 400) {
    hudT = 0;
    const s = [...frameMs].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)], p95 = s[Math.floor(s.length * 0.95)], st = view.stats(), info = renderer.info;
    const rows = [['Frame time', `${fmt(med, { decimals: 1 })} ms`], ['Slowest 5%', `${fmt(p95, { decimals: 1 })} ms`], ['Frames a second', fmt(1000 / med, { decimals: 0 })],
      ['Draw calls', fmt(info.render.calls, { decimals: 0 })], ['Triangles', fmt(info.render.triangles, { decimals: 0 })],
      ['Water meshes', fmt(st.meshes, { decimals: 0 })], ['Water triangles', fmt(st.triangles, { decimals: 0 })], ['Shaders built', fmt(info.programs.length, { decimals: 0 })]];
    $('readout').innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
    window.__wk.last = { median: med, p95, calls: info.render.calls, triangles: info.render.triangles, water: st, programs: info.programs.length };
  }
  requestAnimationFrame(frame);
}

window.__wk = {
  ready: false, state, world, renderer, get view() { return view; }, floaters,
  async set(o = {}) {
    if (o.view) setView(o.view);
    if (o.rain) state.rain = o.rain;
    if (o.wind) { state.wind = o.wind; wind.set?.(WIND_PRESETS[WIND[o.wind][1]]); }
    if ('flow' in o) { state.flow = !!o.flow; view.setFlow(state.flow); }
    if (o.scope) state.scope = o.scope;
    if (o.look) state.look = o.look; if (o.reflections) state.refl = o.reflections; if (o.waves) state.waves = o.waves;
    if (o.look || o.reflections || o.waves) applyLook();
    if (o.styles) for (const [k, v] of Object.entries(o.styles)) setStyle(k, v);
    if (o.quality) await setQuality(o.quality);
    panel(); url();
  },
  stats: () => ({ ...view.stats(), programs: renderer.info.programs.length }),
  /** Pictures (S7 contact sheets): the kind's own view ('near') or the same water from ~3.5× as far and higher ('far'). */
  frame(kind, how = 'near') {
    const v = FOCUS_VIEW[kind] || kind; setView(v);
    if (how === 'far') { const t = controls.target.clone(), d = camera.position.clone().sub(t); d.multiplyScalar(3.5); d.y = Math.max(d.y, d.length() * 0.42); camera.position.copy(t).add(d); controls.update(); }
  },
  look: (pos, target) => { camera.position.set(...pos); controls.target.set(...target); controls.update(); },
  sound: snd, levels: () => { const p = controls.target.clone().lerp(camera.position, 0.35); return waterLevels(world, p.x, p.z, { falls: FALLS, t: clock }); },
};

/** Build every shader before the page shows (lessons rule 29): a few hidden frames of a storm (the rain, splashes and
 *  wet-ground shaders only exist once it rains) with the mirror on at High (it draws the scene into a picture, which
 *  needs a second form of every shader), then the whole scene in both forms. */
async function warmAll() {
  const shown = renderer.domElement.style.visibility;
  renderer.domElement.style.visibility = 'hidden';
  wx.setWet?.(1);
  if (state.quality === 'high') view.setReflections('mirror');
  for (let i = 0; i < 3; i++) {
    wx.update(0.05, { camera, kind: 'storm', rain: 1 }); view.update(0.05, { rain: 1 });
    view.renderMirror(renderer, scene, camera); renderer.render(scene, camera);
  }
  wx.setWet?.(0); wx.update(0.05, { camera, kind: 'clear', rain: RAIN[state.rain][1] });
  applyLook();
  await warmShaders(renderer, scene, { camera, scene, into: state.quality === 'high' ? ['screen', 'target'] : ['screen'] });
  renderer.domElement.style.visibility = shown;
}
resize(); setView(state.view); panel();
await warmAll();
$('loading').classList.add('gone');
window.__wk.ready = true;
requestAnimationFrame(frame);

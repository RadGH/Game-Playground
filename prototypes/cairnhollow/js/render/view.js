// Cairnhollow — the 3D view: renderer, camera rig, sun / sky / night, the distant mountains, the light pool.
//   const view = createView({ canvas, settings })
//   view.rig { tx, ty, tz, yaw, pitch, dist } · view.place() · view.lighting(dt, day, weather) · view.resize()
//   world units: x = tile x * 2, z = tile z * 2, y = level * 3 (consts TILE, LEVEL)
import * as THREE from 'three';
import { W, D, H, TILE, LEVEL, GROUND } from '../sim/consts.js';

export const QUALITY = {
  low: { ratio: 1, aa: false, shadows: false, lights: 4, bodies: 14 },
  medium: { ratio: 1.5, aa: true, shadows: true, lights: 6, bodies: 28 },
  high: { ratio: 2, aa: true, shadows: true, lights: 8, bodies: 48 },
};
// (the map's size is read live: a settlement may be 40, 52 or 64 tiles a side)
const mw = () => W * TILE, md = () => D * TILE;

export function createView({ canvas, settings }) {
  const Q = { ...(QUALITY[settings.quality] || QUALITY.medium) };
  if (settings.crisp && settings.quality === 'low') { Q.ratio = 1.5; Q.aa = true; } // the phone default: sharper, still no shadows
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.ratio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;      // (lessons rule 95: never PCFSoftShadowMap)
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9fb8c8, 120, 320);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 900);

  // sky dome: a gradient with a sun glow
  const skyU = { uTop: { value: new THREE.Color('#5d8fc9') }, uHorizon: { value: new THREE.Color('#d9e6ee') }, uSun: { value: new THREE.Vector3(0.3, 0.8, 0.2) }, uGlow: { value: new THREE.Color('#ffe2b0') } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uGlow; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(uHorizon, uTop, pow(h, 0.55)); float s = max(dot(normalize(vDir), normalize(uSun)), 0.0); c += uGlow * (pow(s, 24.0) * 0.6 + pow(s, 4.0) * 0.12); if (vDir.y < 0.0) c = mix(uHorizon, uHorizon * 0.7, clamp(-vDir.y * 4.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.position.set(mw() / 2, 0, md() / 2); sky.renderOrder = -10;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x5a4a3a, 1.1);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
  sun.castShadow = Q.shadows;
  sun.shadow.mapSize.set(settings.quality === 'high' ? 2048 : 1024, settings.quality === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 260 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  sun.target.position.set(mw() / 2, GROUND * LEVEL, md() / 2);
  scene.add(hemi, sun, sun.target);

  // a light pool for fires, lava, torches near the view (never added or removed: rule 29)
  const pool = [];
  for (let i = 0; i < Q.lights; i++) { const l = new THREE.PointLight(0xff9a4a, 0, 10, 1.6); l.position.set(0, -50, 0); scene.add(l); pool.push(l); }

  // the far ring of mountains so the valley sits in a landscape, not on a plate
  let ring = mountainsRing(); scene.add(ring);
  const fitSize = () => { sky.position.set(mw() / 2, 0, md() / 2); sun.target.position.set(mw() / 2, GROUND * LEVEL, md() / 2); scene.remove(ring); ring.geometry.dispose(); ring = mountainsRing(); scene.add(ring); const s = Math.max(W, D) / 40; Object.assign(sun.shadow.camera, { left: -60 * s, right: 60 * s, top: 60 * s, bottom: -60 * s }); sun.shadow.camera.updateProjectionMatrix(); scene.fog.near = 120 * s; scene.fog.far = 320 * s; };

  const rig = { tx: mw() / 2, ty: GROUND * LEVEL, tz: md() * 0.55, yaw: 0, pitch: 0.95, dist: 58 };
  const place = () => {
    rig.pitch = Math.max(0.42, Math.min(1.42, rig.pitch));
    rig.dist = Math.max(10, Math.min(150, rig.dist));
    rig.tx = Math.max(-6, Math.min(mw() + 6, rig.tx)); rig.tz = Math.max(-6, Math.min(md() + 6, rig.tz));
    const c = Math.cos(rig.pitch), s = Math.sin(rig.pitch);
    camera.position.set(rig.tx + Math.sin(rig.yaw) * c * rig.dist, rig.ty + s * rig.dist, rig.tz + Math.cos(rig.yaw) * c * rig.dist);
    camera.lookAt(rig.tx, rig.ty, rig.tz);
  };
  const resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w < h ? 52 : 42;       // a phone held upright sees a little wider
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize(); place();

  // time of day → sun, sky, fog, exposure (6:00 dawn, 20:00 dusk); storms grey it all
  const C = (h) => new THREE.Color(h);
  const keys = [
    [0, C('#0e1730'), C('#26304a'), C('#7a8cc8'), 0.25],
    [5.5, C('#2a2f55'), C('#c08a7a'), C('#ffb48a'), 0.45],
    [7.5, C('#5d8fc9'), C('#f0d8b8'), C('#ffe0b0'), 1],
    [12, C('#4f86c6'), C('#d9e6ee'), C('#fff2dc'), 1.1],
    [17.5, C('#5d84b8'), C('#f0d0a0'), C('#ffd090'), 1],
    [19.5, C('#3a3a6a'), C('#e08a60'), C('#ff9a60'), 0.55],
    [21.5, C('#121a36'), C('#2a3050'), C('#7a8cc8'), 0.28],
    [24, C('#0e1730'), C('#26304a'), C('#7a8cc8'), 0.25],
  ];
  const tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  let night = 0;
  function lighting(dt, day, weather = 'clear', season = '') {
    const h = ((day % 1) + 1) % 1 * 24;
    let k = 0; while (k < keys.length - 2 && keys[k + 1][0] <= h) k++;
    const a = keys[k], b = keys[k + 1], f = (h - a[0]) / (b[0] - a[0]);
    tmp[0].copy(a[1]).lerp(b[1], f); tmp[1].copy(a[2]).lerp(b[2], f); tmp[2].copy(a[3]).lerp(b[3], f);
    let lum = a[4] + (b[4] - a[4]) * f;
    if (season === 'Winter') { tmp[0].lerp(C('#9fb4cc'), 0.35); tmp[1].lerp(C('#e8eef4'), 0.4); tmp[2].lerp(C('#eef4ff'), 0.4); }
    if (weather === 'storm') { const grey = new THREE.Color('#5a6470'); tmp[0].lerp(grey, 0.7); tmp[1].lerp(grey, 0.6); lum *= 0.65; }
    skyU.uTop.value.copy(tmp[0]); skyU.uHorizon.value.copy(tmp[1]); skyU.uGlow.value.copy(tmp[2]).multiplyScalar(lum > 0.5 ? 1 : 0.4);
    scene.fog.color.copy(tmp[1]).lerp(tmp[0], 0.25);
    const ang = ((h - 6) / 12) * Math.PI;      // 6:00 → east horizon, 18:00 → west
    const sx = Math.cos(ang), sy = Math.max(0.12, Math.sin(ang));
    const dayUp = h > 5.5 && h < 20.5;
    sun.position.set(mw() / 2 + sx * 90, GROUND * LEVEL + (dayUp ? sy : 0.5) * 110, md() / 2 - 40);
    skyU.uSun.value.set(sx, Math.sin(ang), -0.3);
    sun.color.copy(dayUp ? tmp[2] : C('#8a9ad8'));
    sun.intensity = dayUp ? 2.3 * Math.max(0.45, lum) : 0.85;
    hemi.intensity = 0.95 + 0.4 * lum;
    renderer.toneMappingExposure = 1.25 + (1 - Math.min(1, lum)) * 0.35;
    hemi.color.copy(tmp[0]).lerp(C(lum < 0.5 ? '#aab8e8' : '#ffffff'), lum < 0.5 ? 0.7 : 0.55);
    night = 1 - Math.min(1, lum);
    return { night, lum, hour: h };
  }
  function setLights(list) {
    for (let i = 0; i < pool.length; i++) {
      const l = pool[i], s = list[i];
      if (s) { l.position.set(s.x, s.y, s.z); l.color.set(s.color); l.intensity = s.intensity; l.distance = s.dist; }
      else { l.intensity = 0; l.position.set(0, -50, 0); }
    }
  }
  return { fitSize, renderer, scene, camera, rig, place, resize, lighting, setLights, sky, sun, hemi, Q, get night() { return night; } };
}

/** Low mountains all round the map, painted by height (grass → rock → snow), shaded by facing. */
function mountainsRing() {
  const g = new THREE.BufferGeometry(), pos = [], col = [];
  const cx = mw() / 2, cz = md() / 2, segs = 96, rings = 6, k = Math.max(W, D) / 40;
  const hAt = (a, r) => { const n = Math.sin(a * 5.1) * 0.5 + Math.sin(a * 11.7 + 1.3) * 0.3 + Math.sin(a * 23.3 + 0.7) * 0.2; const north = Math.max(0, -Math.sin(a)) * 1.6 + 0.6; return Math.max(0, (r - 0.15) * (50 + n * 30) * north * (1 - Math.max(0, r - 0.8) * 1.5)); };
  const P = (i, j) => { const a = (i / segs) * Math.PI * 2, r = j / rings, R = 70 * k + r * 230; return [cx + Math.cos(a) * R, GROUND * LEVEL - 4 + hAt(a, r), cz + Math.sin(a) * R, hAt(a, r)]; };
  const colOf = h => h > 52 ? [0.92, 0.93, 0.95] : h > 30 ? [0.46, 0.45, 0.48] : h > 12 ? [0.34, 0.42, 0.3] : [0.36, 0.48, 0.3];
  for (let i = 0; i < segs; i++) for (let j = 0; j < rings; j++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    for (const tri of [[a, b, c], [a, c, d]]) for (const v of tri) { pos.push(v[0], v[1], v[2]); col.push(...colOf(v[3])); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
  m.name = 'far mountains';
  return m;
}
export { mw, md };

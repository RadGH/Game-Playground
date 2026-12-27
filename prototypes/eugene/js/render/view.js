// Eugene Drive — the renderer, the sky, the sun and the time of day. Night is read from shapes (game-standards §16.3):
// a cool low ambient, a moon rim light, the street lamps, headlights and lit windows as the bright spots.
//
//   const view = createView(canvas, { antialias, pixelRatio })
//   view.setTime(t)  t: 0 midnight · 0.25 6 am · 0.5 noon · 0.75 6 pm   → view.env.night (0..1), view.env.dusk
//   view.focus(x, y, z)   where the sun's shadow box and the sky sit (the player)
//   view.setShadows('off' | 'sharp' | 'soft') · view.setDrawDistance(m) · view.render()
import * as THREE from 'three';

export function createView(canvas, { antialias = true, pixelRatio = 1.5 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
  renderer.setPixelRatio(Math.min(pixelRatio, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);
  const hemi = new THREE.HemisphereLight('#d4e4f2', '#5d5a46', 1.1);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 1200 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  const moon = new THREE.DirectionalLight('#8aa4d6', 0);
  scene.add(hemi, sun, sun.target, moon, moon.target);

  // ---------------------------------------------------------------- sky: a gradient dome with the sun, a few clouds, stars
  const skyU = { top: { value: new THREE.Color('#4f86c6') }, mid: { value: new THREE.Color('#a9c9e6') }, low: { value: new THREE.Color('#e3e8e6') }, sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3) }, sunCol: { value: new THREE.Color('#fff2d0') }, stars: { value: 0 }, cloud: { value: new THREE.Color('#ffffff') }, time: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, mid, low, sunDir, sunCol, cloud; uniform float stars, time; varying vec3 vDir;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = fract(sin(dot(i, vec2(127.1,311.7)))*43758.5); float b = fract(sin(dot(i+vec2(1,0), vec2(127.1,311.7)))*43758.5); float c = fract(sin(dot(i+vec2(0,1), vec2(127.1,311.7)))*43758.5); float d = fract(sin(dot(i+vec2(1,1), vec2(127.1,311.7)))*43758.5); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      void main(){ vec3 d = normalize(vDir); float y = d.y; vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y,0.0,1.0), 0.55)) : mix(mid, low, clamp(-y*6.0,0.0,1.0));
        c = mix(low, c, smoothstep(-0.02, 0.2, y));
        float s = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(s, 900.0) * 5.0 + pow(s, 14.0) * 0.28);
        if (y > 0.02) { vec2 q = d.xz / (y + 0.12) * 1.6 + vec2(time * 0.004, 0.0); float cl = n2(q) * 0.55 + n2(q * 2.3) * 0.3 + n2(q * 5.1) * 0.15; cl = smoothstep(0.55, 0.82, cl) * smoothstep(0.02, 0.25, y); c = mix(c, cloud, cl * 0.75); }
        if (stars > 0.0 && y > 0.05) { vec3 q = floor(d * 460.0); float st = step(0.9968, h(q)); c += vec3(st) * stars * 0.9; }
        gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
      }`,
  }));
  sky.name = 'sky'; sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  scene.fog = new THREE.Fog('#c9d6dd', 900, 6500);

  // ---------------------------------------------------------------- time of day
  const env = { t: 0.42, night: 0, dusk: 0, focus: new THREE.Vector3() };
  const C = s => new THREE.Color(s);
  function setTime(t) {
    env.t = ((t % 1) + 1) % 1;
    const a = (env.t - 0.25) * Math.PI * 2;
    const elev = Math.sin(a), az = Math.cos(a);
    const day = Math.max(0, Math.min(1, (elev + 0.08) / 0.32));
    const dusk = Math.max(0, 1 - Math.abs(elev - 0.05) / 0.22) * (elev > -0.2 ? 1 : 0);
    env.night = 1 - day; env.dusk = dusk;
    const sd = new THREE.Vector3(az * 0.8, Math.max(0.05, elev), -0.45).normalize();     // the sun in the south (−z is north)
    skyU.sunDir.value.copy(sd);
    sun.intensity = 2.9 * day; sun.color.set('#fff2da').lerp(C('#ff9a52'), dusk * 0.8);
    hemi.intensity = 0.5 + 0.67 * day; hemi.color.set('#d4e4f2').lerp(C('#46598f'), 1 - day);
    hemi.groundColor.set('#5d5a46').lerp(C('#1d2130'), 1 - day);
    moon.intensity = 0.95 * (1 - day);
    skyU.top.value.set('#4a82c4').lerp(C('#0a1230'), 1 - day);
    skyU.mid.value.set('#a6c6e4').lerp(C('#e7956a'), dusk * 0.7).lerp(C('#1a2448'), (1 - day) * (1 - dusk));
    skyU.low.value.set('#dfe6e6').lerp(C('#f0b080'), dusk * 0.6).lerp(C('#283048'), (1 - day) * (1 - dusk));
    skyU.cloud.value.set('#ffffff').lerp(C('#f2b08a'), dusk * 0.6).lerp(C('#2c3450'), (1 - day) * (1 - dusk));
    skyU.sunCol.value.set('#fff2d0').lerp(C('#ff8a40'), dusk);
    skyU.stars.value = Math.max(0, (1 - day) - 0.3);
    scene.fog.color.copy(skyU.low.value);
    renderer.toneMappingExposure = 1.0 + (1 - day) * 0.2;
    placeSun();
  }
  function placeSun() {
    const f = env.focus, d = skyU.sunDir.value;
    sun.position.set(f.x + d.x * 500, f.y + d.y * 500, f.z + d.z * 500);
    sun.target.position.copy(f);
    moon.position.set(f.x - 300, f.y + 420, f.z + 200); moon.target.position.copy(f);
  }
  function focus(x, y, z) {
    // the shadow box moves in whole texels (no shimmer when driving)
    const tex = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
    env.focus.set(Math.round(x / tex) * tex, y, Math.round(z / tex) * tex);
    placeSun();
  }
  function setShadows(mode) {
    const on = mode !== 'off';
    renderer.shadowMap.enabled = on; sun.castShadow = on;
    const big = mode === 'soft';
    sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
    const r = big ? 130 : 90; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
    sun.shadow.camera.updateProjectionMatrix();
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  function setDrawDistance(m) { scene.fog.near = m * 0.18; scene.fog.far = m; camera.far = m + 2500; camera.updateProjectionMatrix(); }
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize(); setTime(env.t);
  let clock = 0;
  function render(dt = 0) { clock += dt; skyU.time.value = clock; sky.position.copy(camera.position); renderer.render(scene, camera); }
  return { THREE, renderer, scene, camera, sun, moon, hemi, sky, env, setTime, focus, setShadows, setDrawDistance, resize, render };
}

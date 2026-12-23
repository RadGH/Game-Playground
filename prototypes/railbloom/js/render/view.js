// The 3D view: renderer, sky, sun + day/night, the top-down camera rig, picking the ground under a finger, and the
// frame loop (frame cap, render scale, quality tiers — lessons 99). Everything the map draws hangs off `scene`.
import * as THREE from 'three';
import { N } from '../sim/worldgen.js';
import { groundY, YS } from './units.js';

export const QUALITY = {
  low: { dpr: 1, maxDpr: 1, shadows: false, trees: 'low' },
  medium: { dpr: 1.25, maxDpr: 1.5, shadows: false, trees: 'medium' },
  high: { dpr: 2, maxDpr: 2, shadows: true, trees: 'medium' },
};

export function createView({ canvas, mirror, settings }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low', powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = QUALITY[settings.quality].shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;      // never PCFSoft (lessons 95)
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);
  const sky = new THREE.Color('#9cc6e8');
  scene.background = sky.clone();
  scene.fog = new THREE.Fog(sky.clone(), 200, 900);
  const hemi = new THREE.HemisphereLight('#dfeeff', '#5a5040', 1.1);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  // ---- the camera rig: target on the ground, distance, turn (yaw) and tilt (pitch)
  const rig = { tx: N / 2, tz: N / 2, dist: 120, yaw: 0.6, pitch: settings.pitch ?? 55, min: 6, max: 520, vx: 0, vz: 0 };
  function place() {
    rig.dist = Math.max(rig.min, Math.min(rig.max, rig.dist));
    rig.pitch = Math.max(30, Math.min(85, rig.pitch));
    rig.tx = Math.max(-8, Math.min(N + 8, rig.tx)); rig.tz = Math.max(-8, Math.min(N + 8, rig.tz));
    const p = rig.pitch * Math.PI / 180, ty = Math.max(0, groundY(mirror.world, rig.tx, rig.tz));
    camera.position.set(rig.tx + Math.sin(rig.yaw) * Math.cos(p) * rig.dist, ty + Math.sin(p) * rig.dist, rig.tz + Math.cos(rig.yaw) * Math.cos(p) * rig.dist);
    camera.lookAt(rig.tx, ty, rig.tz);
    camera.near = Math.max(0.05, rig.dist * 0.02); camera.far = rig.dist * 12 + 400; camera.updateProjectionMatrix();
    scene.fog.near = rig.dist * 1.6 + 60; scene.fog.far = rig.dist * 7 + 500;
  }
  /** Screen north on the ground (unit x, z) — W pans this way (lessons 26). */
  const north = () => [-Math.sin(rig.yaw), -Math.cos(rig.yaw)];
  const east = () => [Math.cos(rig.yaw), -Math.sin(rig.yaw)];

  // ---- picking: the ground point under a screen pixel (ray marched onto the height field)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(px, py, planeY = null) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.y > -1e-4) return null;
    let h = planeY ?? groundY(mirror.world, rig.tx, rig.tz), x = 0, z = 0;
    for (let k = 0; k < (planeY == null ? 8 : 1); k++) {
      const t = (h - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t;
      if (planeY == null) h = Math.max(0, groundY(mirror.world, x, z));
    }
    return { x, z, y: h, tx: Math.floor(x), tz: Math.floor(z), inside: x >= 0 && z >= 0 && x < N && z < N };
  }
  /** Screen position of a world point (for floating labels and pins). */
  const v3 = new THREE.Vector3();
  function toScreen(x, y, z) {
    v3.set(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v3.x + 1) / 2 * r.width + r.left, y: (1 - v3.y) / 2 * r.height + r.top, behind: v3.z > 1 };
  }

  // ---- day and night on a real-time clock (the sim's days are far too short to be lit one by one)
  const dayLen = 8 * 60;
  let clock = 0.32 * dayLen;
  const C = { day: new THREE.Color('#9cc6e8'), dusk: new THREE.Color('#e7a173'), night: new THREE.Color('#16244a'), sunDay: new THREE.Color('#fff1dc'), sunDusk: new THREE.Color('#ffb070') };
  const night = { value: 0 }, MOON = new THREE.Color('#a9bcff'), NIGHT_SKY = new THREE.Color('#8298d6');
  function lighting(dt) {
    if (settings.daynight === 'day') clock = 0.32 * dayLen; else if (settings.daynight === 'night') clock = 0.9 * dayLen; else clock = (clock + dt) % dayLen;
    const t = clock / dayLen, a = t * Math.PI * 2, elev = Math.sin(a - Math.PI / 2 + Math.PI * 0.62);
    const dayK = THREE.MathUtils.smoothstep(elev, -0.15, 0.25), duskK = 1 - Math.min(1, Math.abs(elev) / 0.28);
    night.value = 1 - THREE.MathUtils.smoothstep(elev, -0.2, 0.12);
    const bg = C.night.clone().lerp(C.day, dayK).lerp(C.dusk, duskK * 0.55);
    scene.background.copy(bg); scene.fog.color.copy(bg);
    sun.color.copy(C.sunDay).lerp(C.sunDusk, duskK * 0.8);
    // R7: a builder's night is a bright moonlit one — you still have to see the land, the roads and the ghost you
    // are drawing (the first night was near black: the playtest could not see its own rail line)
    sun.intensity = 1.25 + 1.4 * dayK;
    if (dayK < 0.3) sun.color.lerp(MOON, 1 - dayK / 0.3);   // moonlight
    hemi.intensity = 1.5 - 0.3 * dayK;
    hemi.color.set('#dfeeff').lerp(NIGHT_SKY, 1 - dayK);
    renderer.toneMappingExposure = 1.12 - 0.02 * dayK;
    // the sun swings across the sky; the shadow box follows the view
    const az = a * 0.5 + 0.6, el = Math.max(0.18, elev);
    sun.position.set(rig.tx + Math.cos(az) * 60, groundY(mirror.world, rig.tx, rig.tz) + 60 * el + 20, rig.tz + Math.sin(az) * 60);
    sun.target.position.set(rig.tx, 0, rig.tz);
    if (sun.castShadow) { const s = Math.min(90, rig.dist * 0.9 + 10), sc = sun.shadow.camera; sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix(); }
    return { night: night.value, sky: bg };
  }

  // ---- size, quality, frame cap
  function resize() {
    const q = QUALITY[settings.quality] || QUALITY.medium;
    const dpr = Math.min(window.devicePixelRatio || 1, q.maxDpr) * (settings.scale || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize(); place();

  return {
    renderer, scene, camera, rig, place, pick, toScreen, north, east, lighting, night, resize,
    setQuality(q) { settings.quality = q; renderer.shadowMap.enabled = QUALITY[q].shadows; sun.castShadow = QUALITY[q].shadows; resize(); },
    /** Fly the camera to a spot (tap a feed post, an advisor's tip…). */
    flyTo(x, z, dist = null) {
      const from = { tx: rig.tx, tz: rig.tz, dist: rig.dist }, to = { tx: x, tz: z, dist: dist ?? Math.min(rig.dist, 45) };
      const t0 = performance.now(), T = 900;
      return new Promise(res => {
        const step = () => { const k = Math.min(1, (performance.now() - t0) / T), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
          rig.tx = from.tx + (to.tx - from.tx) * e; rig.tz = from.tz + (to.tz - from.tz) * e; rig.dist = from.dist + (to.dist - from.dist) * e; place();
          if (k < 1) requestAnimationFrame(step); else res(); };
        step();
      });
    },
  };
}

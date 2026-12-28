// Road Kit review page — the 3D view: renderer, sky + sun + time of day, the demo ground (pressed to the roads) and its
// water, a top-down city-builder camera (zoom, pan, turn, tilt up to straight down) and a chase camera.
import * as THREE from 'three';
import { texture, warmRoadMaterials } from './meshes.js';
import { paintField } from './paint.js';
import { createLighting, lightingUniforms } from '../../shared/lighting.js';

export function createView(el, T, { antialias = true, pixelRatio = 2 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(pixelRatio, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  el.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 5000);
  const hemi = new THREE.HemisphereLight('#cfe2f2', '#5b5a48', 1.1);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 900 });
  const moon = new THREE.DirectionalLight('#7f9cc9', 0);
  scene.add(hemi, sun, sun.target, moon, moon.target);
  // the shared lighting (2026-12-27): AgX + look, bias from the texel size, cascaded sun shadows, GTAO, height mist
  const lit = createLighting({ THREE, renderer, scene, camera, quality: pixelRatio >= 2 ? 'high' : pixelRatio > 1 ? 'medium' : 'low' });
  lit.tone({ exposure: 1.0 });
  lit.fitShadow(sun);

  // ---------------------------------------------------------------- sky: a gradient dome that follows the camera
  const skyU = { ...lightingUniforms(), top: { value: new THREE.Color('#4f86c6') }, mid: { value: new THREE.Color('#a9c9e6') }, low: { value: new THREE.Color('#e3e8e6') }, sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3) }, sunCol: { value: new THREE.Color('#fff2d0') }, stars: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, mid, low, sunDir, sunCol; uniform float stars; varying vec3 vDir;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y,0.0,1.0), 0.6)) : mix(mid, low, clamp(-y*6.0,0.0,1.0));
        c = mix(low, c, smoothstep(-0.02, 0.18, y));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0); c += sunCol * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.25);
        if (stars > 0.0 && y > 0.05) { vec3 q = floor(vDir * 420.0); float st = step(0.9965, h(q)); c += vec3(st) * stars * 0.9; }
        gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`,
  }));
  sky.name = 'sky'; sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  scene.fog = new THREE.Fog('#c9d6dd', 600, 2600);

  // ---------------------------------------------------------------- terrain
  const n = T.n, step = T.res;
  const geo = new THREE.PlaneGeometry(T.size, T.size, n - 1, n - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(T.size / 2, 0, T.size / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / 9, pos.getZ(k) / 9);
  const col = new Float32Array(n * n * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const fieldTex = texture(THREE, 'roadkit-field', 512, 512, paintField);
  const groundMat = new THREE.MeshStandardMaterial({ map: fieldTex, vertexColors: true, roughness: 1 });
  // tunnel mouths: the ground is not drawn inside an opening (a height grid can't have a hole, so the slope it makes
  // between the cutting and the hill is cut away there; the portal's headwall covers the rest)
  const MAXP = 24, portalU = { pA: { value: Array.from({ length: MAXP }, () => new THREE.Vector4()) }, pB: { value: Array.from({ length: MAXP }, () => new THREE.Vector4()) }, pN: { value: 0 } };
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, portalU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRkWorld;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRkWorld;
uniform vec4 pA[${MAXP}]; uniform vec4 pB[${MAXP}]; uniform int pN;`).replace('void main() {', `void main() {
  for (int i = 0; i < ${MAXP}; i++) {
    if (i >= pN) break;
    vec2 d = vRkWorld.xz - pA[i].xy;
    float al = (d.x * pA[i].z + d.y * pA[i].w) * pB[i].w;
    float off = -d.x * pA[i].w + d.y * pA[i].z;
    float yr = vRkWorld.y - pB[i].z;
    if (al > -12.0 && al < 16.0 && off > pB[i].x + 0.1 && off < pB[i].y - 0.1 && yr > -0.05 && yr < 9.2) discard;
  }`);
  };
  groundMat.customProgramCacheKey = () => 'roadkit-ground-portals';
  const ground = new THREE.Mesh(geo, groundMat);
  ground.receiveShadow = true; ground.castShadow = true; ground.name = 'ground';   // hills shade the tunnels under them (R6)
  scene.add(ground);
  const tmp = new THREE.Color();
  const C = { grass: new THREE.Color('#6d8b45'), lush: new THREE.Color('#5a7d3c'), dry: new THREE.Color('#a49a62'), rock: new THREE.Color('#8b8478'), sand: new THREE.Color('#c9b88a'), bank: new THREE.Color('#6b6248'), earth: new THREE.Color('#8b7558'), mow: new THREE.Color('#7f9b52') };
  let shaper = null;
  function refreshGround() {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = i * step, z = j * step, h0 = T.H[k];
      const h = shaper ? shaper.heightAt(x, z, h0) : h0;
      pos.setY(k, h);
      const hx = T.H[j * n + Math.min(n - 1, i + 1)] - T.H[j * n + Math.max(0, i - 1)], hz = T.H[Math.min(n - 1, j + 1) * n + i] - T.H[Math.max(0, j - 1) * n + i];
      const slope = Math.hypot(hx, hz) / (2 * step);
      const wet = !Number.isNaN(T.W[k]);
      const v = ((Math.sin(x * 0.013 + z * 0.007) + Math.sin(x * 0.031 - z * 0.023)) * 0.25 + 0.5);
      if (wet) tmp.copy(C.bank);
      else tmp.copy(C.lush).lerp(C.dry, Math.max(0, Math.min(1, v * 0.7 - 0.15)));
      // farm fields in the country: bands of mown and dry grass
      if (!wet && Math.hypot(x - T.size * 0.56, z - T.size * 0.5) > 520) { const f = Math.floor((x * 0.7 + z * 0.3) / 90 + Math.sin(z / 140) * 0.6) % 3; if (f === 0) tmp.lerp(C.mow, 0.22); else if (f === 1) tmp.lerp(C.dry, 0.16); }
      if (slope > 0.35) tmp.lerp(C.rock, Math.min(1, (slope - 0.35) / 0.6));
      if (Math.abs(h - h0) > 0.4) tmp.lerp(C.earth, Math.min(0.55, Math.abs(h - h0) * 0.12));
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
    pos.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
  }
  refreshGround();
  const drawnAt = (x, z) => { const h = T.heightAt(x, z); return shaper ? shaper.heightAt(x, z, h) : h; };

  // water: the river + lake surface (one mesh over the wet cells)
  const wpos = [], widx = [], wuv = [];
  const vid = new Int32Array(n * n).fill(-1);
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const ks = [j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1];
    const lv = ks.map(k => T.W[k]).filter(v => !Number.isNaN(v));
    if (!lv.length) continue;
    const lvl = Math.max(...lv);
    const ids = ks.map(k => { if (vid[k] >= 0) return vid[k]; vid[k] = wpos.length / 3; const x = (k % n) * step, z = Math.floor(k / n) * step; wpos.push(x, Number.isNaN(T.W[k]) ? lvl : T.W[k], z); wuv.push(x / 20, z / 20); return vid[k]; });
    widx.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
  }
  const wgeo = new THREE.BufferGeometry();
  wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wgeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
  wgeo.setIndex(widx); wgeo.computeVertexNormals();
  const waterTex = texture(THREE, 'roadkit-water', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3d6f83'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 16, 1.5); }
  });
  const water = new THREE.Mesh(wgeo, new THREE.MeshStandardMaterial({ map: waterTex, color: 0x9cc4cf, transparent: true, opacity: 0.88, roughness: 0.12, metalness: 0.25 }));
  water.name = 'water'; water.receiveShadow = true;
  scene.add(water);

  // ---------------------------------------------------------------- time of day
  const env = { t: 0.42, night: 0 };
  let mist = true;
  let lowGround = Infinity; for (let k = 0; k < T.H.length; k++) if (T.H[k] < lowGround) lowGround = T.H[k];
  function setTime(t) {
    env.t = t;
    // t: 0 = midnight, 0.25 = 6 am, 0.5 = noon, 0.75 = 6 pm
    const a = (t - 0.25) * Math.PI * 2;          // sun angle above the horizon (0 at 6 am)
    const elev = Math.sin(a), az = Math.cos(a);
    const day = Math.max(0, Math.min(1, (elev + 0.08) / 0.32));
    const dusk = Math.max(0, 1 - Math.abs(elev - 0.05) / 0.22) * (elev > -0.2 ? 1 : 0);
    env.night = 1 - day; env.dusk = dusk;
    const sd = new THREE.Vector3(az * 0.8, Math.max(0.05, elev), 0.45).normalize();
    skyU.sunDir.value.copy(sd);
    sun.intensity = 2.8 * day; sun.color.set('#fff2da').lerp(new THREE.Color('#ff9a52'), dusk * 0.8);
    hemi.intensity = 0.25 + 0.9 * day; hemi.color.set('#cfe2f2').lerp(new THREE.Color('#40507a'), 1 - day);
    hemi.groundColor.set('#5b5a48').lerp(new THREE.Color('#1c1d22'), 1 - day);
    moon.intensity = 0.55 * (1 - day);
    skyU.top.value.set('#4f86c6').lerp(new THREE.Color('#0b1230'), 1 - day);
    skyU.mid.value.set('#a9c9e6').lerp(new THREE.Color('#e7956a'), dusk * 0.7).lerp(new THREE.Color('#1b2448'), (1 - day) * (1 - dusk));
    skyU.low.value.set('#e3e8e6').lerp(new THREE.Color('#f0b080'), dusk * 0.6).lerp(new THREE.Color('#2a2f45'), (1 - day) * (1 - dusk));
    skyU.sunCol.value.set('#fff2d0').lerp(new THREE.Color('#ff8a40'), dusk);
    skyU.stars.value = Math.max(0, (1 - day) - 0.3);
    renderer.toneMappingExposure = 1.0 + (1 - day) * 0.25;
    // the sky's colours are what should SHOW: turned back through the tone curve so it looks as painted
    for (const k of ['top', 'mid', 'low', 'sunCol']) lit.unTone(skyU[k].value, skyU[k].value);
    scene.fog.color.copy(skyU.low.value);
    // mist in the low ground: thickest at dawn and dusk, a light haze by day (shared height fog)
    if (mist) lit.fog({ density: 0.00022 + dusk * 0.00045 + (1 - day) * 0.0002, falloff: 1 / 20, base: lowGround + 3, max: 0.55, tint: 0.35 + 0.65 * day - dusk * 0.15 }); else lit.fog(null);
    placeSun();
  }
  function placeSun() {
    const c = rig.x, z = rig.z;
    const d = skyU.sunDir.value;
    sun.position.set(c + d.x * 400, drawnAt(c, z) + d.y * 400, z + d.z * 400);
    sun.target.position.set(c, drawnAt(c, z), z);
    moon.position.set(c - 200, 300, z - 120); moon.target.position.set(c, 0, z);
    sun.shadow.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- cameras
  const rig = { x: T.size * 0.56, z: T.size * 0.5, dist: 420, yaw: -Math.PI / 2, tilt: 52 * Math.PI / 180, mode: 'top' };
  const chase = { x: 0, y: 0, z: 0, h: 0, pitch: 0.28, dist: 11, eye: 2.6, cam: null, look: 0 };
  function placeCamera() {
    if (rig.mode === 'chase') {
      const back = chase.dist, h = chase.h + chase.look;
      const tx = chase.x - Math.cos(h) * back, tz = chase.z - Math.sin(h) * back;
      const ty = chase.y + chase.eye + Math.sin(chase.pitch) * back;
      const gT = drawnAt(tx, tz), gy = gT > chase.y + 4 ? chase.y + 1.2 : Math.max(chase.y + 1.2, gT + 1.2);   // under a hill = in a tunnel: stay low
      if (!chase.cam) chase.cam = new THREE.Vector3(tx, Math.max(ty, gy), tz);
      chase.cam.lerp(new THREE.Vector3(tx, Math.max(ty, gy), tz), 0.18);
      camera.position.copy(chase.cam);
      camera.lookAt(chase.x + Math.cos(h) * 6, chase.y + 1.6, chase.z + Math.sin(h) * 6);
      rig.x = chase.x; rig.z = chase.z;
      camera.near = 0.2; camera.far = 4000; camera.updateProjectionMatrix();
      return;
    }
    rig.dist = Math.max(12, Math.min(1600, rig.dist));
    rig.tilt = Math.max(12 * Math.PI / 180, Math.min(89.5 * Math.PI / 180, rig.tilt));
    rig.x = Math.max(-50, Math.min(T.size + 50, rig.x)); rig.z = Math.max(-50, Math.min(T.size + 50, rig.z));
    const gy = drawnAt(Math.max(0, Math.min(T.size, rig.x)), Math.max(0, Math.min(T.size, rig.z)));
    const hd = Math.cos(rig.tilt) * rig.dist;
    camera.position.set(rig.x - Math.cos(rig.yaw) * hd, gy + Math.sin(rig.tilt) * rig.dist, rig.z - Math.sin(rig.yaw) * hd);
    camera.up.set(0, 1, 0);
    if (rig.tilt > 89 * Math.PI / 180) camera.up.set(Math.cos(rig.yaw), 0, Math.sin(rig.yaw));
    camera.lookAt(rig.x, gy, rig.z);
    camera.near = Math.max(0.3, rig.dist / 400); camera.far = 5000; camera.updateProjectionMatrix();
  }
  function panBy(dx, dy) {
    const k = rig.dist * 1.1 / Math.max(300, el.clientHeight);
    const fx = Math.cos(rig.yaw), fz = Math.sin(rig.yaw), rx = -fz, rz = fx;
    rig.x += (-dx * rx + dy * fx) * k; rig.z += (-dx * rz + dy * fz) * k;
    placeCamera();
  }
  const zoomBy = f => { rig.dist *= f; placeCamera(); };
  const turnBy = a => { rig.yaw += a; placeCamera(); };
  const tiltBy = a => { rig.tilt += a; placeCamera(); };
  function frame(x, z, dist, tilt) { rig.x = x; rig.z = z; if (dist) rig.dist = dist; if (tilt != null) rig.tilt = tilt; placeCamera(); }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(cx, cy, surfaceAt = null) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    const h = (x, z) => surfaceAt ? surfaceAt(x, z) : drawnAt(x, z);
    let t = 0, prev = 0;
    const stepT = Math.max(0.5, camera.position.y / 300);
    for (let i = 0; i < 4000; i++) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= h(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= h(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b };
      }
      prev = t; t += stepT * (1 + t / 400);
      if (t > 6000) break;
    }
    return null;
  }
  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, front: v.z < 1 };
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false); lit?.resize();
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize(); placeCamera(); setTime(env.t);

  // warm the shared road materials once (lessons 29: no shader compile in play)
  const warm = new THREE.Group();
  for (const m of warmRoadMaterials(THREE)) warm.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), m));
  warm.position.set(rig.x, -50, rig.z); scene.add(warm); renderer.compile(scene, camera); scene.remove(warm);

  /** Shadows: 'off' | 'sharp' (2 cascades) | 'soft' (3 cascades, reaching further) — shared cascaded shadows. */
  let shadowMode = null;
  function setShadows(mode) {
    if (mode === shadowMode) return; shadowMode = mode;           // (the page calls this after every road edit)
    const on = mode !== 'off';
    renderer.shadowMap.enabled = on; sun.castShadow = false;
    if (!on) { lit.cascades(null); return; }
    const soft = mode === 'soft';
    lit.cascades({ sun, count: soft ? 3 : 2, size: 2048, far: soft ? 1800 : 1100, margin: 260, stagger: soft ? [1, 2, 4] : [1, 2] });
    for (const l of lit.csm.lights) l.shadow.radius = soft ? 2 : 1;
  }
  function setMist(on) { if (on === mist) return; mist = on; setTime(env.t); }
  const setAO = on => { if (on !== lit.aoOn) lit.setAO(on, { radius: 2.5, intensity: 0.9, thickness: 1.5 }); };
  function render() { sky.position.copy(camera.position); placeSun(); lit.update(); lit.render(); }
  return {
    THREE, renderer, scene, camera, sun, hemi, ground, water, rig, chase, env, sky,
    placeCamera, panBy, zoomBy, turnBy, tiltBy, frame, pick, project, render, setTime, setShadows, setMist, setAO, lit,
    setShaper(s) {
      shaper = s; refreshGround();
      const P = (s && s.portals) || [];
      portalU.pN.value = Math.min(MAXP, P.length);
      P.slice(0, MAXP).forEach((p, i) => { portalU.pA.value[i].set(p.x, p.z, Math.cos(p.h), Math.sin(p.h)); portalU.pB.value[i].set(p.L, p.R, p.y, p.dir); });
    }, drawnAt,
  };
}

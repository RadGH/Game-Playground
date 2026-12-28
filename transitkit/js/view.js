// Transit Kit review page — the 3D view: renderer, a top-down camera rig (tilted ~55°, pinch / wheel zoom, drag pan,
// twist / Q E turn, R F tilt), the demo terrain (textured, re-shaped under cuttings and embankments) and its water.
import * as THREE from 'three';
import { paintGround, paintWater } from './paint.js';
import { canvasTexture, warmMaterials } from './meshes.js';
import { createLighting, lightingMenu } from '../../shared/lighting.js';

export function createView(el, T) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  el.append(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = new THREE.Color('#9cc3dc');
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 140, 320);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1200);
  scene.add(new THREE.HemisphereLight('#dfeefa', '#5d5a44', 1.25));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-60, 90, -40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 300 });
  scene.add(sun, sun.target);
  // the shared lighting (2026-12-27): AgX + look, the bias from the shadow texel, GTAO and low mist in ☰
  const lit = createLighting({ THREE, renderer, scene, camera, quality: matchMedia('(pointer: coarse)').matches ? 'medium' : 'high' });
  lit.tone({ exposure: 1.05 });
  lit.fitShadow(sun);
  scene.fog.color.copy(lit.unTone(sky));          // the far haze meets the sky colour as it shows (the background is not tone mapped)
  lightingMenu(lit, { id: 'transitkit', ao: { radius: 1.2, intensity: 0.9, thickness: 1 },
    mist: on => lit.fog(on ? { density: 0.0045, falloff: 1 / 3, base: Math.max(0, T.lake?.level ?? 0) + 0.3, max: 0.55 } : null) });

  // ------------------------------------------------------------------ terrain
  const step = 1 / T.res, n = T.n;
  const geo = new THREE.PlaneGeometry(T.size, T.size, n - 1, n - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(T.size / 2, 0, T.size / 2);
  const pos = geo.attributes.position;
  const base = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) base[j * n + i] = T.H[j * n + i];
  const col = new Float32Array(n * n * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / 3, pos.getZ(k) / 3);
  const groundTex = canvasTexture(THREE, 'tk-ground', 256, 256, paintGround);
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, vertexColors: true, roughness: 0.95 });
  const ground = new THREE.Mesh(geo, groundMat);
  ground.receiveShadow = true;
  ground.name = 'demo-ground';
  scene.add(ground);
  const tmp = new THREE.Color();
  const grass = new THREE.Color('#6f9b4a'), dry = new THREE.Color('#a39a5c'), rock = new THREE.Color('#8b8478'), sand = new THREE.Color('#cdbb8a'), bank = new THREE.Color('#6e6548');
  function paintVertex(k, h, slope, wet, shaped) {
    const lake = T.lake.level;
    if (wet) tmp.copy(bank);
    else if (h < lake + 0.35 && !shaped) tmp.copy(sand).lerp(grass, Math.max(0, (h - lake - 0.1) / 0.25));
    else tmp.copy(grass).lerp(dry, Math.min(1, Math.max(0, (h - 2.2) / 1.6)));
    if (slope > 0.35) tmp.lerp(rock, Math.min(1, (slope - 0.35) / 0.5));
    if (shaped) tmp.lerp(new THREE.Color('#8c7b5c'), 0.45);
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  /** Heights (with the tracks' shaping) and colours, in a box of grid cells (or all). */
  let shaper = null;
  function refreshGround(box = null) {
    const i0 = box ? Math.max(0, Math.floor(box[0] * T.res)) : 0, i1 = box ? Math.min(n - 1, Math.ceil(box[2] * T.res)) : n - 1;
    const j0 = box ? Math.max(0, Math.floor(box[1] * T.res)) : 0, j1 = box ? Math.min(n - 1, Math.ceil(box[3] * T.res)) : n - 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, h0 = base[k], x = i * step, z = j * step;
      const h = shaper ? shaper.heightAt(x, z, h0) : h0;
      pos.setY(k, h);
      const hx = base[j * n + Math.min(n - 1, i + 1)] - base[j * n + Math.max(0, i - 1)], hz = base[Math.min(n - 1, j + 1) * n + i] - base[Math.max(0, j - 1) * n + i];
      paintVertex(k, h, Math.hypot(hx, hz) / (2 * step), !Number.isNaN(T.W[k]) && T.W[k] > h0 - 0.04, Math.abs(h - h0) > 0.02);
    }
    pos.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
  }
  refreshGround();
  /** Shaped ground height at a point (what is drawn). */
  const drawnAt = (x, z) => { const h = T.heightAt(x, z); return shaper ? shaper.heightAt(x, z, h) : h; };

  // ------------------------------------------------------------------ water: one surface over every wet cell
  const wpos = [], wuv = [], widx = [];
  const vid = new Int32Array(n * n).fill(-1);
  const wl = k => Number.isNaN(T.W[k]) ? NaN : T.W[k];
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const ks = [j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1];
    const lv = ks.map(wl).filter(v => !Number.isNaN(v));
    if (!lv.length || ks.every(k => T.H[k] > (Number.isNaN(wl(k)) ? -Infinity : wl(k)) + 0.3)) continue;
    const lvl = Math.max(...lv);
    const ids = ks.map(k => {
      if (vid[k] >= 0) return vid[k];
      vid[k] = wpos.length / 3;
      const x = (k % n) * step, z = Math.floor(k / n) * step;
      wpos.push(x, Number.isNaN(wl(k)) ? lvl : wl(k), z); wuv.push(x / 4, z / 4);
      return vid[k];
    });
    widx.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
  }
  const wgeo = new THREE.BufferGeometry();
  wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
  wgeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
  wgeo.setIndex(widx); wgeo.computeVertexNormals();
  const waterTex = canvasTexture(THREE, 'tk-water', 256, 256, paintWater);
  const water = new THREE.Mesh(wgeo, new THREE.MeshStandardMaterial({ map: waterTex, transparent: true, opacity: 0.86, roughness: 0.18, metalness: 0.1 }));
  water.name = 'demo-water';
  water.renderOrder = 1;
  scene.add(water);

  // ------------------------------------------------------------------ camera rig
  const rig = { x: T.size * 0.45, z: T.size * 0.45, dist: 120, yaw: -Math.PI / 2, tilt: 55 * Math.PI / 180 };
  const minDist = 6, maxDist = 260;
  function placeCamera() {
    rig.dist = Math.max(minDist, Math.min(maxDist, rig.dist));
    rig.tilt = Math.max(35 * Math.PI / 180, Math.min(80 * Math.PI / 180, rig.tilt));
    rig.x = Math.max(-10, Math.min(T.size + 10, rig.x)); rig.z = Math.max(-10, Math.min(T.size + 10, rig.z));
    const gy = T.heightAt(Math.max(0, Math.min(T.size, rig.x)), Math.max(0, Math.min(T.size, rig.z)));
    const hd = Math.cos(rig.tilt) * rig.dist;
    camera.position.set(rig.x - Math.cos(rig.yaw) * hd, gy + Math.sin(rig.tilt) * rig.dist, rig.z - Math.sin(rig.yaw) * hd);
    camera.lookAt(rig.x, gy, rig.z);
  }
  /** Move the look point by a screen drag (pixels). */
  function panBy(dx, dy) {
    const k = rig.dist * 1.25 / Math.max(300, el.clientHeight);
    const fx = Math.cos(rig.yaw), fz = Math.sin(rig.yaw);        // screen up = forward on the ground
    const rx = -fz, rz = fx;                                     // screen right
    // the ground follows the finger: the look point moves against the drag
    rig.x += (-dx * rx + dy * fx) * k; rig.z += (-dx * rz + dy * fz) * k;
    placeCamera();
  }
  function zoomBy(f) { rig.dist *= f; placeCamera(); }
  function turnBy(a) { rig.yaw += a; placeCamera(); }
  function tiltBy(a) { rig.tilt += a; placeCamera(); }
  function frame(x, z, dist) { rig.x = x; rig.z = z; if (dist) rig.dist = dist; placeCamera(); }

  // ------------------------------------------------------------------ picking the ground
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** Ground point under a screen position (march the ray down to the drawn ground). */
  function pick(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let t = 0, prev = null;
    for (let i = 0; i < 600; i++) {
      const p = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
      const g = drawnAt(Math.max(0, Math.min(T.size, p.x)), Math.max(0, Math.min(T.size, p.z)));
      if (p.y <= g) {
        if (!prev) return { x: p.x, z: p.z, y: g };
        let a = prev.t, b = t;
        for (let k = 0; k < 20; k++) { const m = (a + b) / 2, q = { x: o.x + d.x * m, y: o.y + d.y * m, z: o.z + d.z * m }; if (q.y <= drawnAt(q.x, q.z)) b = m; else a = m; }
        return { x: o.x + d.x * b, z: o.z + d.z * b, y: o.y + d.y * b };
      }
      prev = { t }; t += Math.max(0.15, rig.dist / 400);
    }
    return null;
  }
  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, front: v.z < 1 };
  }

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false); lit.resize();
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize(); placeCamera();

  // warm every shared material once (lessons 29)
  const warm = new THREE.Group();
  for (const m of warmMaterials(THREE)) warm.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), m));
  warm.position.set(rig.x, -50, rig.z);
  scene.add(warm);
  renderer.compile(scene, camera);
  scene.remove(warm);

  return {
    THREE, renderer, scene, camera, sun, ground, water, rig, waterTex, lit,
    render() { lit.render(); },
    placeCamera, panBy, zoomBy, turnBy, tiltBy, frame, pick, project,
    setShaper(s, box) { shaper = s; refreshGround(box); }, drawnAt,
  };
}

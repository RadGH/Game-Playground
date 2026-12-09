// Net Kit page — every House Kit bridge kind side by side, each over a channel shaped the way the chooser would use it
// (stepping stones over a shallow brook, a trestle and a viaduct over deep gullies, a drawbridge over a moat, raised and
// lowered), the deck ends on the banks. Pick one to fly to it. 2026-12-08: + the flat-deck and wide-span kinds (flat timber,
// flat stone, long timber, multi-arch, wide road) over the wider water they are picked for.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { describeBridge } from '../../housekit/js/describe.js';

/** The sites: kind, water width, bank height over the water, water depth. */
export const SITES = [
  { kind: 'stepping', w: 4, bank: 0.35, depth: 0.4 }, { kind: 'ford', w: 6, bank: 0.4, depth: 0.5 },
  { kind: 'footbridge', w: 8, bank: 1.1, depth: 1.2 }, { kind: 'culvert', w: 2.2, bank: 1.6, depth: 0.5 },
  { kind: 'flat-timber', w: 6, bank: 1.3, depth: 1.3 }, { kind: 'wood', w: 10, bank: 1.4, depth: 1.4 }, { kind: 'covered', w: 13, bank: 1.6, depth: 1.5 },
  { kind: 'long-trestle', w: 36, bank: 1.6, depth: 1.8 },
  { kind: 'humpback', w: 7, bank: 1.2, depth: 1.2 }, { kind: 'flat-stone', w: 9, bank: 1.8, depth: 1.3 }, { kind: 'stone', w: 12, bank: 1.6, depth: 1.6 },
  { kind: 'multi-arch', w: 28, bank: 1.8, depth: 2 }, { kind: 'wide-road', w: 22, bank: 2, depth: 2, width: 8 },
  { kind: 'trestle', w: 9, bank: 7, depth: 1.4 }, { kind: 'viaduct', w: 16, bank: 9, depth: 2 },
  { kind: 'drawbridge', w: 6, bank: 1.4, depth: 1.6 }, { kind: 'drawbridge', w: 6, bank: 1.4, depth: 1.6, raised: true },
];

export function createGallery(el, { hk }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9c6dc');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 2000);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
  scene.add(new THREE.HemisphereLight('#dfeaf5', '#5a5040', 1.25));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.1); sun.position.set(-60, 120, 80); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 60, bottom: -60, near: 1, far: 400 }); scene.add(sun, sun.target);

  // lay the sites along x; each is a channel across z
  const sites = []; let x = 0;
  for (const s of SITES) { const L = s.w + 2 * (s.kind === 'stepping' || s.kind === 'ford' ? 1.2 : 2.5); x += Math.max(14, L * 0.5 + 9); sites.push({ ...s, x, L }); x += Math.max(14, L * 0.5 + 9); }
  const total = x, top = 0;
  // the sun's shadow box covers the whole row (it grew with the wide-span kinds)
  sun.target.position.set(total / 2, 0, 0); sun.position.set(total / 2 - 60, 120, 80); Object.assign(sun.shadow.camera, { left: -total / 2 - 20, right: total / 2 + 20 }); sun.shadow.camera.updateProjectionMatrix();
  // the ground: y(x, z) — land at `top`, each site's channel cut down to its bed, its land raised by its bank height
  const site = px => sites.reduce((b, s) => (Math.abs(px - s.x) < Math.abs(px - b.x) ? s : b), sites[0]);
  const groundAt = (px, pz) => {
    const s = site(px), half = s.w / 2, land = top + s.bank, d = Math.abs(pz);
    if (d <= half) return -s.depth + (s.depth * 0.3) * (d / half) ** 2;
    const slope = s.bank > 3 ? 2.5 : 1.6;
    return d < half + slope ? -s.depth * 0.7 + (land + s.depth * 0.7) * ((d - half) / slope) ** 1.2 : land;
  };
  // ground mesh, 0.5 m grid; the land between sites blends from one bank height to the next
  const step = 0.5, nx = Math.ceil(total / step) + 1, nz = Math.ceil(180 / step) + 1, pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), c = new THREE.Color();
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const px = i * step, pz = -90 + k * step, o = (k * nx + i) * 3;
    // blend across site borders so neighbouring bank heights meet in a slope, not a step
    const s0 = site(px), j = sites.indexOf(s0), s1 = sites[px > s0.x ? j + 1 : j - 1];
    let y = groundAt(px, pz);
    if (s1) { const mid = (s0.x + s1.x) / 2, t = Math.max(0, 1 - Math.abs(px - mid) / 8) * 0.5; if (t > 0) y = y * (1 - t) + groundAt(s1.x, pz) * t; }
    pos[o] = px; pos[o + 1] = y; pos[o + 2] = pz;
    c.set(y < 0.05 ? '#8a7a5e' : '#7f9d55'); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
  }
  const idx = []; for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) { const a = k * nx + i, b = a + 1, d = a + nx, e = d + 1; idx.push(a, d, b, b, d, e); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); ground.receiveShadow = true; scene.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(total, 40).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#4c8fb4', transparent: true, opacity: 0.82, shininess: 60, depthWrite: false }));
  water.position.set(total / 2, 0, 0); water.renderOrder = 2; scene.add(water);
  // the bridges: each spans its channel along z, its deck ends on the banks
  const sink = hk.kit.sink(), info = [];
  for (const s of sites) {
    const wet = s.kind === 'stepping' || s.kind === 'ford', m = wet ? 1.2 : 2.5, h = s.w / 2 + m;
    const y = wet ? groundAt(s.x, h) : s.bank;
    const spec = { a: [s.x, -h], b: [s.x, h], ya: y, yb: y, kind: s.kind, base: -s.depth - 0.2, water: 0, raised: s.raised, ...(s.width ? { width: s.width } : {}) };
    const d = describeBridge(spec, hk.styles);
    hk.kit.addParts(sink, d.parts);
    info.push({ ...s, label: (d.label || s.kind) + (s.raised ? ' (raised)' : ''), parts: d.parts.length, boxes: d.boxes.length, length: d.length, deck: d.deck });
  }
  const bridges = new THREE.Mesh(sink.geometry(), hk.kit.material); bridges.castShadow = bridges.receiveShadow = true; scene.add(bridges);

  function resize() { const r = el.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(el);
  function focus(i) {
    const s = info[i], D = Math.max(14, s.L * 1.1);
    controls.target.set(s.x, s.bank * 0.5, 0); camera.position.set(s.x + D * 0.95, s.bank + D * 0.45, D * 0.55); controls.update();
  }
  function overview() { controls.target.set(total / 2, 0, 0); camera.position.set(total / 2, total * 0.22, total * 0.62); controls.update(); }
  overview();
  let running = true;
  (function frame() { if (!running) return; requestAnimationFrame(frame); controls.update(); renderer.render(scene, camera); })();
  resize();
  return { sites: info, focus, overview, resize, renderer };
}

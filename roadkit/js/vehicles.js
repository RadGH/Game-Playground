// Road Kit — traffic drawn: eight vehicle kinds made in code (car, SUV, pickup, van, bus, box truck, semi, police car),
// one instanced mesh per kind with its paint as the instance colour; brake lights, indicators and headlights as
// instanced lamps the simulation lights each frame; pedestrians as simple instanced figures.
//   const V = createVehicleLayer(THREE, scene)    V.update(poses, count, { night, time })   V.peds(list)
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { VEHICLE_TYPES, VEHICLES } from './traffic.js';
import { vehicleParts, carMaterials } from './carbody.js';

const PAINT = {
  // weighted like a US car park: white, silver, grey and black lead, then blue and red, a few browns / greens / tans
  car: ['#ecece8', '#ecece8', '#b8bcc0', '#b8bcc0', '#7d8288', '#5c6167', '#1f2124', '#2b4a78', '#1f3550', '#9c1f1f', '#6e1a22', '#c9bfa8', '#3f5a48', '#d8d3c4', '#8a8f94', '#e2e2de'],
  suv: ['#f0f0ec', '#f0f0ec', '#a9adb1', '#6f747a', '#1a1b1d', '#2c4568', '#7b1c1c', '#5e4b38', '#435a4b', '#c8c2b0', '#4c5258', '#dedcd6'],
  pickup: ['#f2f2ee', '#f2f2ee', '#a0a5aa', '#5f646a', '#1a1b1d', '#8b2420', '#284066', '#5b6a45', '#9a856a', '#b9b3a4'],
  van: ['#f4f4f0', '#f4f4f0', '#f4f4f0', '#c6c8ca', '#2b3e5c', '#d8d1bc'],
  bus: ['#f2c21a', '#eef0f2', '#f2c21a'],
  box: ['#f6f6f2', '#f6f6f2', '#e9e6dc', '#c0c3c6'],
  semi: ['#f4f4f0', '#a12720', '#1f3e74', '#2a2b2d', '#e4e2d8', '#3e6a44', '#c9ccd0'],
  police: ['#f4f4f2'],
};

function part(THREE, geo, col, x = 0, y = 0, z = 0) { const g = geo.toNonIndexed(); g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col); for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; }
/** A box with a sloped front and back top edge (a car's cabin). */
function cabin(THREE, len, w, h, rakeF, rakeB) {
  const g = new THREE.BoxGeometry(len, h, w), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0) { const x = p.getX(i); p.setX(i, x > 0 ? x - rakeF : x + rakeB); } }
  g.computeVertexNormals();
  return g;
}

export function vehicleGeometry(THREE, type) {
  const P = VEHICLES[type], L = P.len, W = P.w;
  const parts = [], B = (l, h, w, col, x, y, z = 0) => parts.push(part(THREE, new THREE.BoxGeometry(l, h, w), col, x, y, z));
  const BODY = '#ffffff', GLASS = '#26333d', DARK = '#202224', TRIM = '#8d9195', TYRE = '#151515';
  const wheel = (x, z, r = 0.34, wd = 0.24) => { const g = new THREE.CylinderGeometry(r, r, wd, 14); g.rotateX(Math.PI / 2); parts.push(part(THREE, g, TYRE, x, r, z)); const h = new THREE.CylinderGeometry(r * 0.55, r * 0.55, wd + 0.02, 10); h.rotateX(Math.PI / 2); parts.push(part(THREE, h, '#9a9ea2', x, r, z)); };
  const wheels = (xs, r, wd) => { for (const x of xs) for (const s of [-1, 1]) wheel(x, s * (W / 2 - wd / 2 - 0.02), r, wd); };
  if (type === 'car' || type === 'police' || type === 'suv') {
    const suv = type === 'suv', bh = suv ? 0.62 : 0.46, by = suv ? 0.42 : 0.33;
    // lower body, then a shoulder that slopes down to the hood and the trunk, then the glasshouse and its roof
    B(L, bh, W, BODY, 0, by + bh / 2);
    parts.push(part(THREE, cabin(THREE, L * 0.99, W * 0.99, 0.24, suv ? 0.35 : 0.55, suv ? 0.12 : 0.4), BODY, 0, by + bh + 0.12));
    const gh = suv ? 0.66 : 0.52, gl = L * (suv ? 0.6 : 0.47), gx = suv ? -0.25 : -0.3;
    parts.push(part(THREE, cabin(THREE, gl, W * 0.88, gh, suv ? 0.3 : 0.5, suv ? 0.08 : 0.38), GLASS, gx, by + bh + 0.24 + gh / 2));
    parts.push(part(THREE, cabin(THREE, gl - (suv ? 0.42 : 0.9), W * 0.9, 0.07, 0.05, 0.05), BODY, gx + (suv ? -0.11 : -0.06), by + bh + 0.24 + gh + 0.03));
    B(0.12, 0.26, W * 0.96, TRIM, L / 2 - 0.02, by + 0.16); B(0.12, 0.26, W * 0.96, TRIM, -L / 2 + 0.02, by + 0.16);
    wheels([L * 0.32, -L * 0.3], suv ? 0.38 : 0.33, 0.24);
    if (type === 'police') { B(0.35, 0.12, W * 0.7, '#202020', -0.2, by + bh + 0.72); B(0.3, 0.1, W * 0.32, '#d21f1f', -0.2, by + bh + 0.82, -W * 0.18); B(0.3, 0.1, W * 0.32, '#1f4fd2', -0.2, by + bh + 0.82, W * 0.18); B(L * 0.42, bh * 0.55, W + 0.01, '#151515', 0.1, by + bh * 0.45); }
  } else if (type === 'pickup') {
    B(L, 0.75, W, BODY, 0, 0.42 + 0.375);
    parts.push(part(THREE, cabin(THREE, L * 0.34, W * 0.92, 0.68, 0.3, 0.05), GLASS, L * 0.08, 1.17 + 0.34));
    B(L * 0.38, 0.5, 0.06, BODY, -L * 0.29, 1.42, W / 2 - 0.03); B(L * 0.38, 0.5, 0.06, BODY, -L * 0.29, 1.42, -W / 2 + 0.03); B(0.06, 0.5, W, BODY, -L / 2 + 0.03, 1.42);
    wheels([L * 0.32, -L * 0.3], 0.4, 0.28);
  } else if (type === 'van') {
    B(L, 1.75, W, BODY, 0, 0.4 + 0.875);
    B(0.05, 0.75, W * 0.88, GLASS, L / 2 + 0.01, 1.55); B(L * 0.25, 0.6, 0.02, GLASS, L * 0.3, 1.55, W / 2 + 0.005); B(L * 0.25, 0.6, 0.02, GLASS, L * 0.3, 1.55, -W / 2 - 0.005);
    wheels([L * 0.33, -L * 0.32], 0.36, 0.25);
  } else if (type === 'bus') {
    B(L, 2.6, W, BODY, 0, 0.35 + 1.3);
    B(L * 0.92, 0.95, W + 0.02, GLASS, -0.1, 2.0); B(0.05, 1.4, W * 0.9, GLASS, L / 2 + 0.01, 1.9);
    B(L, 0.35, W + 0.03, '#2b2b2b', 0, 0.55);
    wheels([L * 0.32, -L * 0.28], 0.5, 0.32);
  } else if (type === 'box') {
    B(L * 0.26, 1.7, W * 0.96, '#e6e6e2', L / 2 - L * 0.13, 0.5 + 0.85);
    B(0.05, 0.7, W * 0.86, GLASS, L / 2 + 0.01, 1.7);
    B(L * 0.72, 2.7, W, BODY, -L * 0.13, 0.6 + 1.35);
    wheels([L * 0.36, -L * 0.3], 0.45, 0.3);
  } else if (type === 'semi') {
    const T = 6.0;
    B(T * 0.45, 2.4, W * 0.95, '#ffffff', L / 2 - T * 0.225, 0.55 + 1.2);
    B(0.05, 0.85, W * 0.85, GLASS, L / 2 + 0.01, 2.2);
    B(T * 0.55, 0.9, W * 0.9, DARK, L / 2 - T * 0.65, 0.95);
    B(L - T + 0.6, 2.9, W, '#e9e9e4', -(T - 0.6) / 2, 1.2 + 1.45);
    wheels([L / 2 - 1.0, L / 2 - T * 0.75, L / 2 - T * 0.95, -L / 2 + 1.6, -L / 2 + 2.9], 0.5, 0.3);
  }
  // little lamp housings front and back (the lamps themselves are lit by the layer)
  return mergeGeometries(parts, false);
}

export function createVehicleLayer(THREE, scene, { max = 600 } = {}) {
  const group = new THREE.Group(); group.name = 'traffic';
  scene.add(group);
  const meshes = {}, counts = {};
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 });
  const CM = carMaterials(THREE), extra = {};
  for (const t of VEHICLE_TYPES) {
    const P = vehicleParts(THREE, t);
    const m = new THREE.InstancedMesh(P.paint, CM.paint, max);
    m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.name = 'veh-' + t;
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    group.add(m); meshes[t] = m;
    extra[t] = [[P.detail, CM.detail, true], [P.glass, CM.glass, false]].map(([geo, mt, sh]) => { const x = new THREE.InstancedMesh(geo, mt, max); x.count = 0; x.castShadow = sh; x.receiveShadow = true; x.frustumCulled = false; x.instanceMatrix = m.instanceMatrix; group.add(x); return x; });
  }
  // lamps: four per vehicle (rear left / right, front left / right)
  const lampGeo = new THREE.PlaneGeometry(1, 1);
  const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), max * 4);
  lamps.count = 0; lamps.frustumCulled = false; lamps.name = 'veh-lamps';
  lamps.setColorAt(0, new THREE.Color(0, 0, 0));
  group.add(lamps);
  // headlight pools on the road at night
  const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,210,0.9)'); g.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), max);
  pools.count = 0; pools.frustumCulled = false; pools.renderOrder = 3; group.add(pools);
  // pedestrians
  const pedGeo = mergeGeometries([part(THREE, new THREE.CylinderGeometry(0.17, 0.2, 0.85, 8), '#3b4a5e', 0, 0.45 + 0.43, 0), part(THREE, new THREE.CylinderGeometry(0.21, 0.19, 0.62, 8), '#ffffff', 0, 1.2, 0), part(THREE, new THREE.SphereGeometry(0.12, 10, 8), '#c79a7a', 0, 1.62, 0)], false);
  const peds = new THREE.InstancedMesh(pedGeo, mat, 300);
  peds.count = 0; peds.castShadow = true; peds.frustumCulled = false; peds.name = 'pedestrians'; peds.setColorAt(0, new THREE.Color(1, 1, 1));
  group.add(peds);
  const O = new THREE.Object3D(), C = new THREE.Color(), PC = {};
  for (const t of VEHICLE_TYPES) PC[t] = PAINT[t].map(c => new THREE.Color(c));
  const SHIRTS = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#ecf0f1', '#8e44ad', '#d35400'].map(c => new THREE.Color(c));
  function update(data, count, { night = 0, time = 0 } = {}) {
    for (const t of VEHICLE_TYPES) counts[t] = 0;
    let li = 0, pi = 0;
    const blink = Math.floor(time * 1.6) % 2 === 0;
    for (let i = 0; i < count; i++) {
      const o = i * 12, t = VEHICLE_TYPES[data[o + 5]] || 'car', m = meshes[t], P = VEHICLES[t];
      const x = data[o], y = data[o + 1], z = data[o + 2], h = data[o + 3], pitch = data[o + 4];
      O.position.set(x, y, z); O.rotation.set(0, -h, pitch, 'YZX'); O.scale.set(1, 1, 1); O.updateMatrix();
      const k = counts[t]++;
      m.setMatrixAt(k, O.matrix);
      m.setColorAt(k, PC[t][data[o + 6] % PC[t].length]);
      // lamps: in the vehicle's frame
      const brake = data[o + 7] > 0, turn = data[o + 8];
      const ch = Math.cos(h), sh = Math.sin(h);
      const put = (lx, ly, lz, w, hh, col, face) => {
        O.position.set(x + ch * lx - sh * lz, y + ly + Math.sin(pitch) * lx, z + sh * lx + ch * lz);
        O.rotation.set(0, -h + (face > 0 ? Math.PI / 2 : -Math.PI / 2), 0); O.scale.set(w, hh, 1); O.updateMatrix();
        lamps.setMatrixAt(li, O.matrix); lamps.setColorAt(li, col); li++;
      };
      const rearY = t === 'semi' || t === 'box' || t === 'bus' ? 1.0 : 0.85, frontY = t === 'semi' || t === 'box' || t === 'bus' ? 0.95 : 0.75;
      for (const s of [-1, 1]) {
        const ind = turn !== 0 && Math.sign(turn) === s && blink;
        C.setRGB(0.35, 0.03, 0.02);
        if (night > 0.3) C.setRGB(1.6, 0.1, 0.06);
        if (brake) C.setRGB(2.4, 0.15, 0.08);
        if (ind) C.setRGB(2.2, 1.1, 0.05);
        put(-P.len / 2 - 0.03, rearY, s * (P.w / 2 - 0.25), 0.38, 0.18, C, -1);
        C.setRGB(0.55, 0.55, 0.5);
        if (night > 0.3) C.setRGB(4, 3.8, 3.3);
        if (ind) C.setRGB(2.2, 1.1, 0.05);
        put(P.len / 2 + 0.03, frontY, s * (P.w / 2 - 0.3), 0.3, 0.14, C, 1);
      }
      if (night > 0.3 && pi < max) { O.position.set(x + ch * (P.len / 2 + 9), y + 0.08, z + sh * (P.len / 2 + 9)); O.rotation.set(0, -h, 0); O.scale.set(20, 1, 8); O.updateMatrix(); pools.setMatrixAt(pi++, O.matrix); }
    }
    for (const t of VEHICLE_TYPES) { const m = meshes[t]; m.count = counts[t]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; for (const x of extra[t]) x.count = counts[t]; }
    lamps.count = li; lamps.instanceMatrix.needsUpdate = true; if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    pools.count = pi; pools.instanceMatrix.needsUpdate = true; pools.material.opacity = 0.7 * night;
  }
  function setPeds(list, time = 0) {
    const n = Math.min(300, list.length);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const bob = Math.abs(Math.sin(time * 6 + i)) * 0.05;
      O.position.set(p.x, p.y + bob, p.z); O.rotation.set(0, -p.h + Math.PI / 2, 0); O.scale.set(1, 1, 1); O.updateMatrix();
      peds.setMatrixAt(i, O.matrix); peds.setColorAt(i, SHIRTS[i % SHIRTS.length]);
    }
    peds.count = n; peds.instanceMatrix.needsUpdate = true; if (peds.instanceColor) peds.instanceColor.needsUpdate = true;
  }
  return { group, update, peds: setPeds, meshes };
}

/** A person (1.8 m) for walking the sidewalks: legs, coat, head, arms. */
export function walkerGeometry(THREE) {
  return mergeGeometries([
    part(THREE, new THREE.CylinderGeometry(0.09, 0.08, 0.86, 8), '#2e3440', -0.1, 0.43, 0), part(THREE, new THREE.CylinderGeometry(0.09, 0.08, 0.86, 8), '#2e3440', 0.1, 0.43, 0),
    part(THREE, new THREE.CylinderGeometry(0.2, 0.17, 0.66, 10), '#8c3b2f', 0, 1.2, 0),
    part(THREE, new THREE.CylinderGeometry(0.055, 0.05, 0.62, 6), '#8c3b2f', -0.26, 1.18, 0), part(THREE, new THREE.CylinderGeometry(0.055, 0.05, 0.62, 6), '#8c3b2f', 0.26, 1.18, 0),
    part(THREE, new THREE.SphereGeometry(0.12, 12, 10), '#c9987a', 0, 1.67, 0), part(THREE, new THREE.SphereGeometry(0.125, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#3b2a20', 0, 1.7, 0),
  ], false);
}

// Cairnhollow — the valley's small things: tufts of grass that move in the wind, wild flowers, loose rocks on bare
// stone, glowing fungus in the caverns. All instanced (a few draws), placed by a fixed hash per tile, rebuilt when the
// ground changes (a tile dug, burnt or built on), hidden above the level looked at.
//   const dr = createDressing({ scene, mirror, quality, cut }) · dr.update(dt, view)
import * as THREE from 'three';
import { W, D, H, TILE, LEVEL, FL, M, idx } from '../sim/consts.js';

function hash(a, b, c) { let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 6 + Math.random() * 52, h = 30 + Math.random() * 32, lean = (Math.random() - 0.5) * 16, w = 2.4 + Math.random() * 2;
    const grad = g.createLinearGradient(0, 64, 0, 64 - h); grad.addColorStop(0, '#3a5a22'); grad.addColorStop(1, '#a8d060');
    g.fillStyle = grad; g.beginPath(); g.moveTo(x - w, 64); g.quadraticCurveTo(x + lean * 0.4, 64 - h * 0.6, x + lean, 64 - h); g.quadraticCurveTo(x + lean * 0.4 + 1, 64 - h * 0.6, x + w, 64); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const SWAY = `
attribute float iPhase; uniform float uTime; uniform float uCut;
`;
export function createDressing({ scene, mirror, quality = 'medium', cut }) {
  const U = { uTime: { value: 0 }, uCut: cut };
  const group = new THREE.Group(); group.name = 'dressing'; scene.add(group);
  // tufts: two crossed quads
  const tuftGeo = (() => { const a = new THREE.PlaneGeometry(1.1, 0.7); a.translate(0, 0.35, 0); const b = a.clone(); b.rotateY(Math.PI / 2); const g = new THREE.BufferGeometry(); const P = [...a.toNonIndexed().attributes.position.array, ...b.toNonIndexed().attributes.position.array], UV = [...a.toNonIndexed().attributes.uv.array, ...b.toNonIndexed().attributes.uv.array]; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g; })();
  const tuftMat = new THREE.MeshLambertMaterial({ map: bladeTexture(), alphaTest: 0.45, side: THREE.DoubleSide });
  const patchSway = (mat, amount) => {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.21) * ${amount.toFixed(2)} * position.y;
          transformed.x += sway; transformed.z += sway * 0.5;
          if (wp.y > uCut - 0.2) transformed *= 0.0;`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
      if (mat.side === THREE.DoubleSide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => 'ch-sway-' + amount;
  };
  patchSway(tuftMat, 0.22);
  const flowerGeo = new THREE.IcosahedronGeometry(0.09, 0); flowerGeo.translate(0, 0.42, 0);
  const stemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.42, 4); stemGeo.translate(0, 0.21, 0);
  const flowerMat = new THREE.MeshLambertMaterial({ color: 0xffffff }); patchSway(flowerMat, 0.15);
  const stemMat = new THREE.MeshLambertMaterial({ color: 0x4a7a2a }); patchSway(stemMat, 0.15);
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(0.5, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + hash(i, 3, 7) * 0.45; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.6, p.getZ(i) * k); } g.computeVertexNormals(); g.translate(0, 0.12, 0); return g; })();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a948c, roughness: 0.95, flatShading: true }); patchSway(rockMat, 0);
  const fungusGeo = (() => { const cap = new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.translate(0, 0.5, 0); const st = new THREE.CylinderGeometry(0.06, 0.09, 0.5, 6); st.translate(0, 0.25, 0); const g = new THREE.BufferGeometry(); const a = cap.toNonIndexed(), b = st.toNonIndexed(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...a.attributes.normal.array, ...b.attributes.normal.array], 3)); return g; })();
  const fungusMat = new THREE.MeshStandardMaterial({ color: 0x7ad8ff, emissive: 0x2a9ad8, emissiveIntensity: 1.1, roughness: 0.5 }); patchSway(fungusMat, 0);
  const meshes = [];
  let wait = 0, sig = -1;
  const per = quality === 'low' ? 2 : quality === 'high' ? 6 : 4;

  function build() {
    for (const m of meshes) { group.remove(m); m.dispose?.(); } meshes.length = 0;
    const g = mirror.g, tufts = [], flowers = [], rocks = [], fungi = [];
    const trees = mirror.treeAt || new Map();
    for (let y = 1; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const c = idx(x, y, z); if (g.mat[c] || !g.mat[c - W * D]) continue;
      const fl = g.flags[c];
      if (g.room[c] || g.top[z * W + x] > y || g.fluid[c] || g.struct[c] || (mirror.itemAt && mirror.itemAt.has(c)) || g.mat[c - W * D] >= 11) continue;
      const bx = x * TILE, bz = z * TILE, by = y * LEVEL;
      if (fl & FL.GRASS && !(fl & FL.ROAD)) {
        const n = mirror.season === 'Winter' ? 0 : trees.has(c) ? 1 : per;
        for (let k = 0; k < n; k++) { const r1 = hash(x, z, k * 3 + 1), r2 = hash(z, x, k * 7 + 2); tufts.push([bx + 0.2 + r1 * 1.6, by, bz + 0.2 + r2 * 1.6, 0.7 + hash(x, k, z) * 0.7, hash(k, x, z) * 6.28]); }
        if (mirror.season !== 'Winter' && hash(x, z, 99) < 0.22) { const k = Math.floor(hash(z, x, 5) * 4); flowers.push([bx + 0.4 + hash(x, 1, z) * 1.2, by, bz + 0.4 + hash(z, 2, x) * 1.2, k]); flowers.push([bx + 0.4 + hash(x, 3, z) * 1.2, by, bz + 0.4 + hash(z, 4, x) * 1.2, k]); }
        if (hash(x, z, 51) < 0.05) rocks.push([bx + 1, by, bz + 1, 0.5 + hash(x, z, 52) * 0.9]);
      } else if (!(fl & FL.ROAD) && !(fl & FL.ASH) && g.mat[c - W * D] !== M.SOIL && y >= 6 && hash(x, z, 61) < 0.18) rocks.push([bx + 0.4 + hash(x, 7, z) * 1.2, by, bz + 0.4 + hash(z, 7, x) * 1.2, 0.35 + hash(x, z, 62) * 0.6]);
      if (fl & FL.CAVERN && hash(x, z, y + 80) < 0.45) for (let k = 0; k < 2; k++) fungi.push([bx + 0.3 + hash(x, k, y) * 1.4, by, bz + 0.3 + hash(z, k, y) * 1.4, 0.6 + hash(y, x, k) * 1.4]);
    }
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const add = (geo, mat, list, f) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { f(e, i, im); }); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.receiveShadow = true; im.frustumCulled = false; group.add(im); meshes.push(im); return im; };
    add(tuftGeo, tuftMat, tufts, ([x, y, z, s, r], i, im) => { im.setMatrixAt(i, mx.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r), new THREE.Vector3(s, s * (0.8 + (s - 0.7)), s))); im.setColorAt(i, col.setHSL(0.24 + (s - 1) * 0.05, 0.45, 0.55 + (s - 1) * 0.1)); });
    const PET = ['#f2e86a', '#f0f0ff', '#e88ac8', '#8ab8ff'];
    add(stemGeo, stemMat, flowers, ([x, y, z], i, im) => im.setMatrixAt(i, mx.makeTranslation(x, y, z)));
    add(flowerGeo, flowerMat, flowers, ([x, y, z, k], i, im) => { im.setMatrixAt(i, mx.makeTranslation(x, y, z)); im.setColorAt(i, col.set(PET[k])); });
    const rk = add(rockGeo, rockMat, rocks, ([x, y, z, s], i, im) => { im.setMatrixAt(i, mx.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, s * 9), new THREE.Vector3(s, s, s))); im.setColorAt(i, col.setHSL(0.08, 0.06, 0.48 + (s - 0.8) * 0.12)); });
    if (rk) rk.castShadow = quality !== 'low';
    add(fungusGeo, fungusMat, fungi, ([x, y, z, s], i, im) => { im.setMatrixAt(i, mx.compose(new THREE.Vector3(x, y, z), q.identity(), new THREE.Vector3(s, s, s))); im.setColorAt(i, col.setHSL(0.5 + (s - 1) * 0.15, 0.7, 0.62)); });
  }
  return {
    group,
    update(dt) {
      U.uTime.value += dt;
      wait -= dt;
      if (!mirror.g) return;
      // rebuild after the ground changes (a dig, fire, a new room), at most once a second
      const s = (mirror.season === 'Winter' ? 1e6 : 0) + (mirror.cellsVersion || 0) + (mirror.roomsVersion || 0) * 7 + (mirror.items?.length || 0) * 13 + (mirror.trees?.length || 0) * 31;
      if (s !== sig && wait <= 0) { sig = s; wait = 1; build(); }
    },
  };
}

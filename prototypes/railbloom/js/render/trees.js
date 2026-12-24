// Trees: big (18–27 m, 1.1–1.7 tiles) with a few big leaf clumps (lessons 74 / 77: textured, never tiny leaves), from
// the trees layer (1–3 per tile; roads and buildings clear their tile). Instanced per chunk — a trunk mesh and a crown
// mesh each — and only chunks near the view are drawn; from far away the ground's forest colour carries the woods.
import * as THREE from 'three';
import { N, LAND } from '../sim/worldgen.js';
import { CHUNK, CN, groundY } from './units.js';
import { hash01 } from '../sim/rng.js';
import { makeCanvas } from './canvas.js';

function leafTexture() {
  const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#3e6630'; g.fillRect(0, 0, S, S);
  let s = 3; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let k = 0; k < 520; k++) {        // overlapping broad leaves, light on top
    const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * 7, l = 30 + rnd() * 50;
    g.fillStyle = `hsl(${90 + rnd() * 34}, ${30 + rnd() * 18}%, ${l * 0.62}%)`;
    g.beginPath(); g.ellipse(x, y, r, r * 0.75, rnd() * 3.14, 0, 7); g.fill();
    if (rnd() < 0.35) { g.fillStyle = 'rgba(200,230,150,0.18)'; g.beginPath(); g.ellipse(x - r * 0.2, y - r * 0.25, r * 0.45, r * 0.3, 0, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function barkTexture() {
  const c = makeCanvas(32, 64), g = c.getContext('2d');
  g.fillStyle = '#5a4434'; g.fillRect(0, 0, 32, 64);
  for (let x = 0; x < 32; x += 4) { g.fillStyle = `rgba(30,20,14,${0.3 + (x % 8) / 20})`; g.fillRect(x, 0, 2, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createTrees({ scene, mirror, quality = 'medium' }) {
  const W = mirror.world, group = new THREE.Group(); group.name = 'trees';
  scene.add(group);
  // a crown = two big lumpy clumps merged (an icosahedron each, pushed about so it isn't a ball)
  const crown = (() => {
    const parts = [];
    for (const [ox, oy, oz, r] of [[0, 0, 0, 0.42], [0.16, 0.26, -0.08, 0.3], [-0.14, 0.18, 0.12, 0.28]]) {
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const w = 1 + 0.16 * Math.sin(x * 9 + z * 7) * Math.cos(y * 8); p.setXYZ(k, x * w + ox, y * w * 0.82 + oy, z * w + oz); }
      parts.push(g.toNonIndexed());
    }
    const pos = [], nor = [], uv = [];
    for (const g of parts) { g.computeVertexNormals(); pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); const p = g.getAttribute('position'); for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); uv.push((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * 3, y * 2.2 + Math.hypot(x, z) * 0.8); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  })();
  const trunk = new THREE.CylinderGeometry(0.035, 0.065, 1, 6, 1, true); trunk.translate(0, 0.5, 0);
  const crownMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
  // R8 — a window through the trees to the vehicle you drive: every bit of crown or trunk within a short reach of the
  // line from the camera to the car is cut away (a few dots of it stay, so you still see a wood is there — it is solid
  // to a car). One uniform shared by both materials, set once a frame: nothing is made or sorted while driving.
  const clear = { value: new THREE.Vector4(0, 0, 0, 0) };      // x, y, z of the vehicle; w = the reach (0 = off)
  for (const m of [crownMat, trunkMat]) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uClear = clear;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vClearW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\nvClearW = (modelMatrix * cw).xyz; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uClear;\nvarying vec3 vClearW;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uClear.w > 0.0) {
          vec3 ab = uClear.xyz - cameraPosition;
          float t = clamp(dot(vClearW - cameraPosition, ab) / dot(ab, ab), 0.0, 1.15);
          float d = length(vClearW - (cameraPosition + ab * t));
          float reach = uClear.w * (0.5 + 0.5 * t);          // a cone: narrow at the camera, full width at the vehicle
          float keep = max(0.14, smoothstep(reach * 0.6, reach, d));
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (keep < n) discard;
        }`);
    };
    m.customProgramCacheKey = () => 'rb-tree-clear';
  }

  const chunks = new Array(CN * CN).fill(null);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const per = quality === 'low' ? [0, 1, 1, 2] : [0, 1, 2, 3];

  function build(c) {
    const cx = c % CN, cz = (c - cx) / CN;
    const list = [];
    for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      const i = z * N + x, n = per[mirror.trees[i]] || 0;
      if (!n || mirror.road[i] || mirror.bld[i] >= 0) continue;
      for (let k = 0; k < n; k++) {
        const px = x + 0.18 + hash01(x, z, k, 1) * 0.64, pz = z + 0.18 + hash01(x, z, k, 2) * 0.64;
        const h = 1.1 + hash01(x, z, k, 3) * 0.6 + (W.land[i] === LAND.FOREST && hash01(x, z, k, 4) < 0.05 ? 0.8 : 0);   // a few giants in the woods
        list.push([px, groundY(W, px, pz), pz, h, hash01(x, z, k, 5)]);
      }
    }
    const old = chunks[c];
    if (old) { group.remove(old.crowns, old.trunks); old.crowns.dispose(); old.trunks.dispose(); chunks[c] = null; }
    if (!list.length) return;
    const crowns = new THREE.InstancedMesh(crown, crownMat, list.length), trunks = new THREE.InstancedMesh(trunk, trunkMat, list.length);
    list.forEach(([x, y, z, h, r], k) => {
      q.setFromAxisAngle(v.set(0, 1, 0), r * 6.28);
      m4.compose(v.set(x, y, z), q, sc.set(1, h * 0.62, 1)); trunks.setMatrixAt(k, m4);
      const s = h * 0.95;
      m4.compose(v.set(x, y + h * 0.62, z), q, sc.set(s, s, s)); crowns.setMatrixAt(k, m4);
      col.setRGB(0.62 + r * 0.22, 0.7 + r * 0.2, 0.52 + r * 0.14); crowns.setColorAt(k, col);
    });
    for (const im of [crowns, trunks]) { im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = false; }
    group.add(crowns, trunks);
    chunks[c] = { crowns, trunks, cx: (cx + 0.5) * CHUNK, cz: (cz + 0.5) * CHUNK };
  }
  for (let c = 0; c < CN * CN; c++) build(c);

  return {
    group, build,
    /** R8: keep the line of sight to a vehicle at (x, y, z) clear of crowns and trunks, `reach` tiles wide; 0 = off. */
    setClear(x = 0, y = 0, z = 0, reach = 0) { clear.value.set(x, y, z, reach); },
    get clearing() { return clear.value.w; },
    /** Show only the chunks near what the camera looks at, and none from very far. */
    cull(tx, tz, dist) {
      const far = dist > 170, r = Math.max(60, dist * 1.35);
      for (const ch of chunks) if (ch) { const vis = !far && Math.hypot(ch.cx - tx, ch.cz - tz) < r; ch.crowns.visible = ch.trunks.visible = vis; }
    },
  };
}

// The veil along a closed chapter's edge (owner 2026-11-30: "one clear way forward, and everything else off limits").
// The land of a closed chapter (data/chapters.json, js/world/chapters.js) is ringed by a soft wall of drifting mist: you
// see where the way is closed before you reach it, and the server turns you back there. One mesh, one draw call; it is
// rebuilt only when a chapter opens.
//
//   const veil = createChapterVeil(view, { T, locks })   veil.update(ws, dt)   veil.dispose()
//
// How: the region is sampled on a CELL-metre grid; every edge between an open cell and a closed one is a vertical
// quad standing on the ground. The shader makes it mist — thick at the foot, gone by the top, slowly rolling, fading
// with distance and close to the camera (you never stand inside a white wall).
import * as THREE from 'three';

const CELL = 5, HEIGHT = 18;

const VERT = /* glsl */`
  attribute float aV;
  varying float vV; varying vec3 vW; varying float vD;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vV = aV;
    vec4 mv = viewMatrix * w; vD = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  uniform float uTime; uniform vec3 uColor; uniform float uAmount;
  varying float vV; varying vec3 vW; varying float vD;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    float along = (vW.x + vW.z) * 0.08;
    float roll = n(vec2(along + uTime * 0.12, vV * 2.2 - uTime * 0.07)) * 0.6 + n(vec2(along * 2.3 - uTime * 0.2, vV * 4.0)) * 0.4;
    float a = pow(1.0 - vV, 1.6) * (0.35 + 0.75 * roll);
    a *= smoothstep(2.0, 9.0, vD) * (1.0 - smoothstep(110.0, 190.0, vD));
    a *= uAmount;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor * (0.9 + 0.2 * roll), a * 0.62);
    #include <colorspace_fragment>
  }`;

export function createChapterVeil(view, { T, locks }) {
  if (!locks?.has || !T?.bounds) return { update() {}, dispose() {}, mesh: null };
  const B = T.bounds;
  const uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color('#dfe8f0') }, uAmount: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.name = 'chapter veil'; mesh.frustumCulled = false; mesh.renderOrder = 5;
  view.scene.add(mesh);
  let key = '';
  function build(open) {
    const nx = Math.ceil((B.maxX - B.minX) / CELL), nz = Math.ceil((B.maxZ - B.minZ) / CELL);
    const shut = new Uint8Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) shut[k * nx + i] = locks.lockedAt(open, B.minX + (i + 0.5) * CELL, B.minZ + (k + 0.5) * CELL) ? 1 : 0;
    const pos = [], vv = [], idx = [];
    // no mist hugging land that is always open (the Grand Arena, #224): its own walls are the edge there
    const nearAlways = (x, z) => (locks.alwaysOpen || []).some(a => Math.hypot(x - a.at[0], z - a.at[1]) < a.radius + CELL * 1.5);
    const quad = (x0, z0, x1, z1) => {
      if (nearAlways((x0 + x1) / 2, (z0 + z1) / 2)) return;
      const y0 = T.heightAt(x0, z0) - 1.5, y1 = T.heightAt(x1, z1) - 1.5, b = pos.length / 3;
      pos.push(x0, y0, z0, x1, y1, z1, x1, y1 + HEIGHT, z1, x0, y0 + HEIGHT, z0); vv.push(0, 0, 1, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const s = shut[k * nx + i];
      const x = B.minX + i * CELL, z = B.minZ + k * CELL;
      if (i + 1 < nx && shut[k * nx + i + 1] !== s) quad(x + CELL, z, x + CELL, z + CELL);
      if (k + 1 < nz && shut[(k + 1) * nx + i] !== s) quad(x, z + CELL, x + CELL, z + CELL);
    }
    mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aV', new THREE.Float32BufferAttribute(vv, 1));
    g.setIndex(idx);
    mesh.geometry = g;
    mesh.visible = idx.length > 0;
  }
  return {
    mesh,
    update(ws, dt = 0) {
      uniforms.uTime.value += dt;
      const open = locks.openSet(ws);
      const k = [...open].sort().join(',');
      if (k !== key) { key = k; build(open); }
    },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); },
  };
}

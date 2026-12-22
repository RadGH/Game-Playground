// Fires burn where you can see them: flames and a smoke column over every building the sim has set on fire (b.s === FIRE),
// whether or not you are driving. Plus the pooled particle system the drive mini game uses for its water drop, steam
// and rotor spray. Everything is made once at start: fixed buffers, two materials compiled at load, no lights, nothing
// disposed in play (lessons 29). Particles are camera-facing points sized in world units.
//
//   const fires = createFires({ scene, mirror, renderer })     one per page (it reads the mirror every update)
//   fires.update(dt)                                           every frame, driving or not
//   fires.burning() → [building]                               what is on fire now
//   fires.fx.smoke / fires.fx.glow                             the two pools, for other effects (drive: water, steam)
//   const p = createParticles({ scene, max, additive, renderer }); p.emit({ x, y, z, vx, vy, vz, life, size, size1, color, color1, drag, rise }); p.update(dt)
import * as THREE from 'three';
import { BST } from '../sim/consts.js';
import { YS } from './units.js';
import { buildingTop } from './heights.js';
import { makeCanvas } from './canvas.js';

function blobTexture(soft) {
  const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(soft ? 0.35 : 0.2, `rgba(255,255,255,${soft ? 0.75 : 0.9})`); grd.addColorStop(soft ? 0.7 : 0.55, `rgba(255,255,255,${soft ? 0.3 : 0.25})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  if (soft) {   // a little cloud texture so smoke is not a row of balls
    let s = 7; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.18})`; g.beginPath(); g.arc(r() * S, r() * S, 3 + r() * 8, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = `
attribute vec4 aColor; attribute float aSize;
uniform float uH;
varying vec4 vColor;
#include <fog_pars_vertex>
void main() {
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = aSize * projectionMatrix[1][1] * uH * 0.5 / max(0.05, -mvPosition.z);
  #include <fog_vertex>
}`;
const FRAG = `
uniform sampler2D map;
varying vec4 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
  if (gl_FragColor.a < 0.004) discard;
  #include <fog_fragment>
}`;

/** A pool of particles: emit() reuses the oldest slot when full; dead ones are drawn at size 0. */
export function createParticles({ scene, max = 600, additive = false, renderer = null, name = 'particles' }) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const P = { vx: new Float32Array(max), vy: new Float32Array(max), vz: new Float32Array(max), age: new Float32Array(max), life: new Float32Array(max),
    s0: new Float32Array(max), s1: new Float32Array(max), c0: new Float32Array(max * 4), c1: new Float32Array(max * 4), drag: new Float32Array(max), rise: new Float32Array(max) };
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3), aCol = new THREE.BufferAttribute(col, 4), aSize = new THREE.BufferAttribute(size, 1);
  for (const a of [aPos, aCol, aSize]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aColor', aCol); geo.setAttribute('aSize', aSize);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uH: { value: 800 } }]),
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.uniforms.map.value = blobTexture(!additive);
  const pts = new THREE.Points(geo, mat);
  pts.name = name; pts.frustumCulled = false; pts.renderOrder = additive ? 9 : 8;
  scene.add(pts);
  let next = 0, live = 0;
  const c3 = new THREE.Color();
  const rgba = (c, out, o) => { if (Array.isArray(c)) { out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = c[3] ?? 1; } else { c3.set(c); out[o] = c3.r; out[o + 1] = c3.g; out[o + 2] = c3.b; out[o + 3] = 1; } };
  return {
    points: pts, material: mat,
    emit({ x, y, z, vx = 0, vy = 0, vz = 0, life = 1, size: s = 0.3, size1 = null, color = '#ffffff', color1 = null, alpha = 1, alpha1 = 0, drag = 0.6, rise = 0 }) {
      const i = next; next = (next + 1) % max;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.age[i] = 0; P.life[i] = life; P.s0[i] = s; P.s1[i] = size1 ?? s;
      rgba(color, P.c0, i * 4); rgba(color1 ?? color, P.c1, i * 4); P.c0[i * 4 + 3] = alpha; P.c1[i * 4 + 3] = alpha1;
      P.drag[i] = drag; P.rise[i] = rise;
    },
    update(dt) {
      if (renderer) { const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); mat.uniforms.uH.value = v.y; }
      else mat.uniforms.uH.value = (globalThis.innerHeight || 800) * (globalThis.devicePixelRatio || 1);
      live = 0;
      for (let i = 0; i < max; i++) {
        if (P.age[i] >= P.life[i]) { size[i] = 0; col[i * 4 + 3] = 0; continue; }
        live++;
        const a = (P.age[i] += dt), k = Math.min(1, a / P.life[i]), d = Math.exp(-P.drag[i] * dt);
        P.vx[i] *= d; P.vz[i] *= d; P.vy[i] = P.vy[i] * d + P.rise[i] * dt;
        pos[i * 3] += P.vx[i] * dt; pos[i * 3 + 1] += P.vy[i] * dt; pos[i * 3 + 2] += P.vz[i] * dt;
        size[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * k;
        for (let c = 0; c < 4; c++) col[i * 4 + c] = P.c0[i * 4 + c] + (P.c1[i * 4 + c] - P.c0[i * 4 + c]) * k;
        if (a >= P.life[i]) { size[i] = 0; col[i * 4 + 3] = 0; }
      }
      aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = true;
    },
    get live() { return live; },
    clear() { P.age.fill(0); P.life.fill(0); size.fill(0); aSize.needsUpdate = true; },
  };
}

export function createFires({ scene, mirror, renderer = null }) {
  const smoke = createParticles({ scene, max: 900, renderer, name: 'smoke' });
  const glow = createParticles({ scene, max: 700, additive: true, renderer, name: 'flames' });
  // one far-below particle each so both programs compile now, behind the loading, not at the first fire
  smoke.emit({ x: 0, y: -999, z: 0, life: 0.05 }); glow.emit({ x: 0, y: -999, z: 0, life: 0.05 });
  let list = [], scan = 0, s = 1;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const acc = new Map();          // building id → particles owed
  function rescan() {
    list = [];
    for (const b of Object.values(mirror.buildings || {})) if (b.s === BST.FIRE) list.push(b);
    for (const id of acc.keys()) if (!list.some(b => b.id === id)) acc.delete(id);
  }
  return {
    fx: { smoke, glow },
    burning: () => list,
    update(dt) {
      if ((scan -= dt) <= 0) { scan = 0.5; rescan(); }
      // the busier the sky, the fewer particles each fire gets (bounded cost)
      const share = list.length ? Math.min(1, 6 / list.length) : 0;
      for (const b of list) {
        const top = b.y * YS - 0.04 + buildingTop(b), w = b.w - 0.2, d = b.d - 0.2, x0 = b.x + 0.1, z0 = b.z + 0.1;
        const big = Math.min(2, Math.sqrt(b.w * b.d));
        let owe = (acc.get(b.id) || 0) + dt * 70 * share * big;
        while (owe >= 1) {
          owe -= 1;
          const x = x0 + rnd() * w, z = z0 + rnd() * d;
          if (rnd() < 0.62) glow.emit({ x, y: top + rnd() * 0.08, z, vx: (rnd() - 0.5) * 0.15, vy: 0.5 + rnd() * 0.6, vz: (rnd() - 0.5) * 0.15, life: 0.45 + rnd() * 0.45, size: 0.26 + rnd() * 0.2, size1: 0.06, color: rnd() < 0.3 ? '#ffd36a' : '#ff7a24', color1: '#c02a08', alpha: 0.95, alpha1: 0, drag: 1.2, rise: 0.4 });
          else smoke.emit({ x, y: top + 0.15, z, vx: 0.12 + (rnd() - 0.5) * 0.1, vy: 0.45 + rnd() * 0.3, vz: 0.05 + (rnd() - 0.5) * 0.1, life: 3.2 + rnd() * 2.2, size: 0.3, size1: 1.0 + rnd() * 0.6, color: '#4a4440', color1: '#a8a49e', alpha: 0.55, alpha1: 0, drag: 0.25, rise: 0.05 });
        }
        acc.set(b.id, owe);
      }
      smoke.update(dt); glow.update(dt);
    },
  };
}

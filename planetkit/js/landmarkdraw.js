// Planet Kit — the landmarks that are not plain ground (M7): the great arch (a rock mesh — a height field cannot hold
// an opening under it) and the waterfall off a plateau (a falling sheet of water with spray at its foot). The spires
// and sea stacks are in the ground itself (js/worldplan.js spikes), the crater lake is a Water Kit lake (js/lakes.js).
// Drawn at every distance: one small mesh each, placed relative to the camera every frame (seen from orbit as a speck,
// standing over you up close).
//
//   const lm = createLandmarkDraw({ THREE, scene, gen })     (gen.plan.landmarks, after the planet pass)
//   lm.update(cam, sunDir, t, lights)    every frame
import { makeFrame } from './frame.js';
import { makeNoise3 } from './noise.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createLandmarkDraw({ THREE, scene, gen }) {
  const group = new THREE.Group(); group.name = 'landmarks'; scene.add(group);
  const items = [];
  const lms = gen.plan?.landmarks || [];
  const R = gen.R;
  // rock: the same layered stone as the ground's cliffs (vertex colours in bands by height), lit by the scene's lights
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, flatShading: true });   // (chiselled faces)
  for (const l of lms) {
    if (l.kind === 'arch') items.push(buildArch(l));
    else if (l.kind === 'waterfall') items.push(buildFall(l));
  }
  function buildArch(l) {
    const F = makeFrame(gen, l.dir, { spacing: 2 });
    const [a, b] = l.feet.map(f => { const r = R + gen.heightAt(f, 2); return F.toLocal([f[0] * r, f[1] * r, f[2] * r]); });
    const top = l.top - (F.O ? Math.hypot(...F.O) - R : 0);
    const nz = makeNoise3((gen.plan.seed ^ 0xa5c1) >>> 0);
    const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
    // (M7b) a solid bow of rock ROOTED in the shore rock and in its sea stack: the spine starts and ends well under the
    // ground / sea floor, the feet are massive (a third of the span) and taper to a thick lintel; lumps and ledges from
    // noise in the rock's own space; layered colour by height (the same strata as the ground's cliffs)
    const pts = [];
    for (let k = 0; k <= 32; k++) {
      const t = k / 32, s = Math.sin(Math.PI * t), sink = (1 - s) * 40;
      pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sink + (top - Math.max(a[1], b[1]) * 0.25) * Math.pow(s, 0.6), a[2] + (b[2] - a[2]) * t));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const RS = 24, TS = 160, geo = new THREE.TubeGeometry(curve, TS, 1, RS, false);
    const p = geo.attributes.position, nrm = geo.attributes.normal, col = [];
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const ring = Math.floor(i / (RS + 1)), t = ring / TS, c = curve.getPointAt(Math.min(1, t));
      const n = new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      const e = Math.abs(t - 0.5) * 2;
      let thick = span * (0.11 + 0.26 * e * e * e);
      // taller than wide in the span (a lintel), wider at the feet
      const vert = Math.abs(n.dot(up));
      thick *= 1 + 0.35 * vert * (1 - e);
      tmp.copy(c).addScaledVector(n, thick);
      const lump = nz(tmp.x / 28, tmp.y / 28, tmp.z / 28) * 0.22 + nz(tmp.x / 9 + 7, tmp.y / 9, tmp.z / 9) * 0.08;
      const v = c.clone().addScaledVector(n, thick * (1 + lump));
      p.setXYZ(i, v.x, v.y, v.z);
      const layer = (v.y / 11 + nz(v.x / 40, v.y / 60, v.z / 40) * 0.8) % 1, band = layer < 0 ? layer + 1 : layer;
      const lit = band > 0.2 && band < 0.75 ? 1 : 0.7, dk = 0.85 + 0.3 * (nz(v.x / 6, v.y / 6, v.z / 6) * 0.5 + 0.5);
      col.push((0.5 * lit + 0.08) * dk, (0.4 * lit + 0.05) * dk, (0.31 * lit + 0.04) * dk);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, rockMat); mesh.name = 'arch'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    group.add(mesh);
    return { l, F, mesh };
  }
  function buildFall(l) {
    // a sheet from the lip to the foot, the river's width, a little curved outwards, with spray at the bottom
    const F = makeFrame(gen, l.dir, { spacing: 2, origin: l.top });
    const r = R + l.bottom, to = F.toLocal([l.to[0] * r, l.to[1] * r, l.to[2] * r]);
    const w = Math.max(8, l.width * 0.9), drop = l.top - l.bottom;
    const dx = to[0], dz = to[2], dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl, sx = -uz, sz = ux;
    const pos = [], uv = [], idx = [];
    const NY = 16;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= 4; i++) {
      const t = j / NY, s = i / 4 - 0.5, out = Math.min(dl * 0.35, 30) * Math.sqrt(t);
      pos.push(ux * out + sx * s * w, -t * drop, uz * out + sz * s * w); uv.push(i / 4, t * drop / 12);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uLight: { value: 1 } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uT, uLight; varying vec2 vUv;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          #include <logdepthbuf_fragment>
          // streaks falling (the water runs down the sheet), thinner at the edges, white at the foot
          float s = n(vec2(vUv.x * 18.0, vUv.y * 1.2 - uT * 2.6)) * 0.6 + n(vec2(vUv.x * 41.0, vUv.y * 2.7 - uT * 4.1)) * 0.4;
          float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          vec3 c = mix(vec3(0.42, 0.6, 0.66), vec3(0.93, 0.96, 0.97), smoothstep(0.35, 0.8, s));
          gl_FragColor = vec4(c * uLight, (0.55 + 0.4 * s) * edge);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'waterfall'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 2;
    // spray: a soft white cloud of points at the foot
    const sp = [], rr = rng(gen.plan.seed ^ 0x51f);
    for (let k = 0; k < 220; k++) sp.push(ux * 25 + (rr() - 0.5) * w * 1.6, -drop + rr() * Math.min(60, drop * 0.4), uz * 25 + (rr() - 0.5) * w * 1.6);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const pm = new THREE.PointsMaterial({ color: 0xffffff, size: 9, transparent: true, opacity: 0.35, depthWrite: false });
    const spray = new THREE.Points(pg, pm); spray.matrixAutoUpdate = false; spray.frustumCulled = false;
    group.add(mesh, spray);
    return { l, F, mesh, spray, mat };
  }
  const M = new THREE.Matrix4();
  function update(cam, sunDir, t = 0, day = 1) {
    for (const it of items) {
      const F = it.F, d = Math.hypot(F.O[0] - cam[0], F.O[1] - cam[1], F.O[2] - cam[2]);
      const show = d < 400000 && !api.hidden;
      for (const m of [it.mesh, it.spray]) if (m) m.visible = show;
      if (!show) continue;
      M.fromArray(F.matrixElements(cam));
      for (const m of [it.mesh, it.spray]) if (m) { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; }
      if (it.mat) { it.mat.uniforms.uT.value = t; it.mat.uniforms.uLight.value = 0.25 + 0.95 * day; }
    }
  }
  const api = { group, update, items, hidden: false };
  return api;
}

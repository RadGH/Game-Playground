// Larkfield — small effects (PLAN §4.9 "tile marker, ripe sparkle, harvest pop, soil puff, water arc"; Lead L2). ONE
// pooled particle system (one Points draw, a fixed pool — nothing is created during play) for the soil puff, the water
// arc and its splash, and the ripe sparkle; and the harvest pop (the crop hops out of the ground, shows, shrinks).
//
//   const fx = createFx(scene)
//   fx.soil(x, y, z) · fx.water(from [x, y, z], to [x, y, z]) · fx.pop(x, y, z, geometry?, material?)
//   fx.update(dt, { ripe: [[x, y, z] …] })      ripe sparkles: a one-cell twinkle over each ripe crop
import * as THREE from 'three';

const N = 384;

export function createFx(scene) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), kind = new Uint8Array(N), grav = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */`attribute float size; attribute vec3 color; varying vec3 vC;
      void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size; }`,
    fragmentShader: /* glsl */`varying vec3 vC; void main() { if (dot(vC, vC) < 1e-6) discard; gl_FragColor = vec4(vC, 0.0); }`,
  });
  mat.userData.bsSkip = true;
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.name = 'fx'; pts.renderOrder = 8;
  scene.add(pts);
  let next = 0;
  function spawn(k, p, v, c, s, l, gr = 9.8) {
    const i = next; next = (next + 1) % N;
    pos.set(p, i * 3); vel.set(v, i * 3); col.set(c, i * 3); size[i] = s; life[i] = l; max[i] = l; kind[i] = k; grav[i] = gr;
  }
  const r = () => Math.random() - 0.5;    // lint-ok: client-side looks only, never the sim
  // the harvest pop: a few pooled meshes that hop and shrink
  const pops = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshLambertMaterial({ color: '#c8344a' })); m.visible = false; m.name = 'harvest pop'; scene.add(m); pops.push({ m, t: 0, y0: 0 }); }
  let popNext = 0, twinkle = 0;
  return {
    soil(x, y, z) {
      for (let i = 0; i < 10; i++) spawn(1, [x + r() * 0.5, y + 0.05, z + r() * 0.5], [r() * 1.4, 1 + Math.random() * 1.4, r() * 1.4], [0.33, 0.24, 0.15], 2, 0.45);   // lint-ok: looks
    },
    water(from, to) {
      // an arc of drops from the can to the tile, then a few splashes
      for (let i = 0; i < 24; i++) {
        const t = i / 24, d = 0.35 + t * 0.25;
        const v = [(to[0] - from[0]) / d + r() * 0.3, ((to[1] - from[1]) + 0.5 * 9.8 * d * d) / d, (to[2] - from[2]) / d + r() * 0.3];
        spawn(2, [from[0], from[1], from[2]], v, [0.45, 0.68, 0.9], 2, d);
      }
      for (let i = 0; i < 8; i++) spawn(2, [to[0] + r() * 0.6, to[1] + 0.04, to[2] + r() * 0.6], [r(), 0.9, r()], [0.7, 0.85, 1.0], 1, 0.3 + 0.3 * Math.random());   // lint-ok: looks
    },
    pop(x, y, z, colour = '#c8344a') {
      const p = pops[popNext]; popNext = (popNext + 1) % pops.length;
      p.m.material.color.set(colour); p.m.position.set(x, y, z); p.y0 = y; p.t = 0; p.m.visible = true;
    },
    update(dt, { ripe = [] } = {}) {
      twinkle += dt;
      // a sparkle over a ripe crop now and then (each crop its own beat)
      if (twinkle > 0.09) {
        twinkle = 0;
        for (const s of ripe) if (Math.random() < 0.12) spawn(3, [s[0] + r() * 0.3, s[1] + 0.1, s[2] + r() * 0.3], [0, 0.35, 0], [1.7, 1.5, 0.7], 2, 0.5, 0);   // lint-ok: looks
      }
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        life[i] -= dt;
        vel[i * 3 + 1] -= grav[i] * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (kind[i] === 3 && life[i] < max[i] * 0.4) size[i] = 1;
        if (life[i] <= 0) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0;
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true;
      for (const p of pops) {
        if (!p.m.visible) continue;
        p.t += dt;
        const k = p.t / 0.6;                                      // 0.6 s: hop up, hold, shrink away
        p.m.position.y = p.y0 + Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * 0.9;
        p.m.scale.setScalar(k < 0.7 ? 1 + 0.25 * Math.sin(k * 9) * (1 - k) : Math.max(0.01, (1 - k) / 0.3));
        if (k >= 1) p.m.visible = false;
      }
    },
  };
}

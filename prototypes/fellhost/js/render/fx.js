// Fellhost — battle effects drawn from sim events: forking lightning arcs, a dragon's telegraphed fire cone and its
// flames, arrows in flight. Everything is pooled and drawn in a handful of draw calls (no lights added or toggled,
// no materials made mid-battle — lessons rule 29).
import * as THREE from 'three';

const MAX_SEG = 4096, MAX_FLAME = 4000, MAX_ARROW = 600;

function glowSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createFx(scene, camera) {
  const root = new THREE.Group(); root.name = 'fx'; scene.add(root);
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---- lightning: jagged line segments, two layers (white core, blue halo as wider points)
  const segPos = new Float32Array(MAX_SEG * 6), segCol = new Float32Array(MAX_SEG * 6);
  const segGeo = new THREE.BufferGeometry();
  segGeo.setAttribute('position', new THREE.BufferAttribute(segPos, 3).setUsage(THREE.DynamicDrawUsage));
  segGeo.setAttribute('color', new THREE.BufferAttribute(segCol, 3).setUsage(THREE.DynamicDrawUsage));
  const segs = new THREE.LineSegments(segGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  segs.frustumCulled = false; root.add(segs);
  const bolts = [];   // { pts: [[x,y,z]...], born, life, delay }

  // ---- glow points: flames, sparks, lightning flashes
  const ptPos = new Float32Array(MAX_FLAME * 3), ptCol = new Float32Array(MAX_FLAME * 3), ptSize = new Float32Array(MAX_FLAME);
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3).setUsage(THREE.DynamicDrawUsage));
  ptGeo.setAttribute('color', new THREE.BufferAttribute(ptCol, 3).setUsage(THREE.DynamicDrawUsage));
  ptGeo.setAttribute('size', new THREE.BufferAttribute(ptSize, 1).setUsage(THREE.DynamicDrawUsage));
  const ptMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: glowSprite() }, uScale: { value: 600 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC;
      void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 600.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uTex; varying vec3 vC; void main() { vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC * t.a, t.a); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const points = new THREE.Points(ptGeo, ptMat); points.frustumCulled = false; root.add(points);
  const parts = [];   // { x,y,z, vx,vy,vz, life, age, size, c:[r,g,b], grow }

  // ---- the warning cone on the ground (one mesh, reshaped per breath)
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const warn = new THREE.Mesh(new THREE.BufferGeometry(), warnMat); warn.renderOrder = 2; root.add(warn);
  let warnT = 0, warnLife = 0;
  // ---- a ring warning (a dragon's tail swipe), filling to the moment it lands
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.CircleGeometry(1, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.09; ring.renderOrder = 2; root.add(ring);
  let ringT = 0, ringLife = 0;

  // ---- arrows: short streaks
  const arrows = [];
  const arPos = new Float32Array(MAX_ARROW * 6), arGeo = new THREE.BufferGeometry();
  arGeo.setAttribute('position', new THREE.BufferAttribute(arPos, 3).setUsage(THREE.DynamicDrawUsage));
  const arLines = new THREE.LineSegments(arGeo, new THREE.LineBasicMaterial({ color: 0x3a2c1c })); arLines.frustumCulled = false; root.add(arLines);

  function jag(a, b, out, rough) {
    const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.9));
    out.push(a);
    for (let k = 1; k < n; k++) { const t = k / n; out.push([a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * rough, a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * rough + Math.sin(t * Math.PI) * 0.8, a[2] + (b[2] - a[2]) * t + (rnd() - 0.5) * rough]); }
    out.push(b);
    return out;
  }
  function spark(x, y, z, n, c, size = 0.9, speed = 4, life = 0.4) {
    for (let k = 0; k < n && parts.length < MAX_FLAME; k++) parts.push({ x, y, z, vx: (rnd() - 0.5) * speed, vy: rnd() * speed * 0.8, vz: (rnd() - 0.5) * speed, life: life * (0.6 + rnd() * 0.8), age: 0, size: size * (0.6 + rnd() * 0.8), c, grow: 0 });
  }

  return {
    root,
    /** arcs from battle.chain(): generation by generation, `stagger` s apart, flash + sparks at every soldier hit */
    chain(from, arcs, stagger = 0.05) {
      // jump by jump at the sim's own pace (each generation lands `stagger` s after the one before: F1.2)
      for (const a of arcs) {
        const pts = jag([a.a[0], a.gen ? 1.2 : 2.2, a.a[1]], [a.b[0], a.h ?? 1.1, a.b[1]], [], 0.7);
        bolts.push({ pts, age: -a.gen * stagger, life: 0.42 });
        bolts.push({ pts: jag([a.a[0], a.gen ? 1.2 : 2.2, a.a[1]], [a.b[0], a.h ?? 1.1, a.b[1]], [], 1.1), age: -a.gen * stagger - 0.04, life: 0.3, dim: true });
      }
      if (arcs[0]) spark(from.x, 2.2, from.z, 26, [0.6, 0.8, 1.6], 1.4, 5);
    },
    breathWarn(x, z, dir, angle, length, seconds) {
      const g = new THREE.BufferGeometry(), N = 24, P = [0.05, x, z];
      const verts = [x, 0.08, z];
      for (let k = 0; k <= N; k++) { const a = dir - angle + 2 * angle * k / N; verts.push(x + Math.sin(a) * length, 0.08, z + Math.cos(a) * length); }
      const idx = []; for (let k = 1; k <= N; k++) idx.push(0, k, k + 1);
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(idx);
      warn.geometry.dispose(); warn.geometry = g; warnT = 0; warnLife = seconds; void P;
    },
    /** #272: a volley at the dragon (js/sim/dragon.js 'volley'): a dozen arrows from archers in reach up to its body */
    volley(battle, e, side) {
      let n = 0;
      for (const s of battle.soldiers) {
        if (n >= 14 || arrows.length >= MAX_ARROW) break;
        if (!s.alive || s.fled || s.side !== side || !s.def.range || (s.i + battle.tick) % 3) continue;
        if (Math.hypot(s.x - e.x, s.z - e.z) > s.def.range + 6) continue;
        arrows.push({ a: [s.x, 1.5, s.z], b: [e.x + (rnd() - 0.5) * 4, e.y + 2.5 + rnd() * 2, e.z + (rnd() - 0.5) * 4], age: -rnd() * 0.3, life: 0.55 }); n++;
      }
    },
    ringWarn(x, z, r, seconds) { ring.position.x = x; ring.position.z = z; ring.scale.set(r, r, 1); ringT = 0; ringLife = seconds; },
    dust(x, z, r) { for (let k = 0; k < 60; k++) { const a = rnd() * 6.283, q = rnd() * r; spark(x + Math.cos(a) * q, 0.4, z + Math.sin(a) * q, 1, [0.5, 0.42, 0.3], 2.6, 3, 1.2); } },
    breath(x, z, dir, angle, length) {
      // a sheet of flame that sweeps down the cone at ~45 m/s: each flame starts where the sweep reaches it, licks up
      // and fades, so the whole marked area burns once, front to back
      for (let k = 0; k < 1600 && parts.length < MAX_FLAME; k++) {
        const t = Math.sqrt(rnd()), d = t * length, a = dir + (rnd() * 2 - 1) * angle * 0.95;
        const hot = rnd();
        parts.push({ x: x + Math.sin(a) * d, y: 0.4 + rnd() * 1.6, z: z + Math.cos(a) * d, vx: Math.sin(dir) * 3 + (rnd() - 0.5) * 2, vy: 2 + rnd() * 3.5, vz: Math.cos(dir) * 3 + (rnd() - 0.5) * 2,
          life: 1.1 + rnd() * 1.1, age: -d / 45 - rnd() * 0.15, size: 2.6 + rnd() * 3.6 * (0.5 + t), c: hot < 0.2 ? [0.9, 0.75, 0.35] : [0.85, 0.32 + hot * 0.12, 0.06], grow: 1.2 });
      }
    },
    /** sim events → small effects */
    event(e, battle) {
      if (e.k === 'shot') { const a = battle.soldiers[e.from], b = battle.soldiers[e.to]; if (arrows.length < MAX_ARROW) arrows.push({ a: [a.x, 1.5, a.z], b: [b.x, 1.2, b.z], age: 0, life: e.flight }); }
      else if (e.k === 'burn') { const s = battle.soldiers[e.i]; spark(s.x, 1, s.z, 2, [1.5, 0.55, 0.1], 1.2, 1.5, 0.8); }
      else if (e.k === 'hit' && e.kind === 'lightning') { const s = battle.soldiers[e.i]; spark(s.x, 1.2, s.z, 5, [0.7, 0.9, 1.7], 1.0, 4); }
    },
    update(dt) {
      // lightning
      let n = 0;
      for (let k = bolts.length - 1; k >= 0; k--) { const b = bolts[k]; b.age += dt; if (b.age > b.life) bolts.splice(k, 1); }
      for (const b of bolts) {
        if (b.age < 0) continue;
        const f = 1 - b.age / b.life, flick = 0.6 + 0.4 * Math.sin(b.age * 90);
        const c = b.dim ? [0.25 * f, 0.45 * f, 1.2 * f * flick] : [0.9 * f * flick, 0.95 * f * flick, 1.6 * f];
        for (let q = 0; q + 1 < b.pts.length && n < MAX_SEG; q++, n++) {
          const o = n * 6; segPos.set(b.pts[q], o); segPos.set(b.pts[q + 1], o + 3);
          segCol[o] = segCol[o + 3] = c[0]; segCol[o + 1] = segCol[o + 4] = c[1]; segCol[o + 2] = segCol[o + 5] = c[2];
        }
      }
      segGeo.setDrawRange(0, n * 2); segGeo.attributes.position.needsUpdate = true; segGeo.attributes.color.needsUpdate = true;
      // glow points
      let m = 0;
      for (let k = parts.length - 1; k >= 0; k--) { const p = parts[k]; p.age += dt; if (p.age > p.life) { parts[k] = parts[parts.length - 1]; parts.pop(); } }
      for (const p of parts) {
        if (p.age < 0) continue;
        p.x += p.vx * dt; p.y = Math.max(0.2, p.y + p.vy * dt); p.z += p.vz * dt; p.vy -= 1.5 * dt;
        const f = 1 - p.age / p.life, o = m * 3;
        ptPos[o] = p.x; ptPos[o + 1] = p.y; ptPos[o + 2] = p.z;
        ptCol[o] = p.c[0] * f; ptCol[o + 1] = p.c[1] * f; ptCol[o + 2] = p.c[2] * f;
        ptSize[m] = p.size * (1 + p.grow * (1 - f)); m++;
      }
      ptGeo.setDrawRange(0, m); for (const k of ['position', 'color', 'size']) ptGeo.attributes[k].needsUpdate = true;
      // warning cone: pulses brighter as the moment comes (lessons rule 92: fills to the moment it lands)
      if (warnLife > 0) { warnT += dt; const f = Math.min(1, warnT / warnLife); warnMat.opacity = warnT > warnLife + 0.25 ? 0 : 0.15 + 0.35 * f + 0.1 * Math.sin(warnT * 20); if (warnT > warnLife + 0.25) warnLife = 0; }
      if (ringLife > 0) { ringT += dt; const f = Math.min(1, ringT / ringLife); ringMat.opacity = ringT > ringLife + 0.2 ? 0 : 0.18 + 0.4 * f; if (ringT > ringLife + 0.2) ringLife = 0; }
      // arrows: a short dark streak flying an arc
      let a = 0;
      for (let k = arrows.length - 1; k >= 0; k--) { arrows[k].age += dt; if (arrows[k].age > arrows[k].life) { arrows[k] = arrows[arrows.length - 1]; arrows.pop(); } }
      for (const r of arrows) {
        if (r.age < 0) continue;            // a volley looses over a moment
        const t = r.age / r.life, t2 = Math.min(1, t + 0.04);
        const at = u => [r.a[0] + (r.b[0] - r.a[0]) * u, r.a[1] + (r.b[1] - r.a[1]) * u + Math.sin(u * Math.PI) * 6, r.a[2] + (r.b[2] - r.a[2]) * u];
        arPos.set(at(t), a * 6); arPos.set(at(t2), a * 6 + 3); a++;
      }
      arGeo.setDrawRange(0, a * 2); arGeo.attributes.position.needsUpdate = true;
    },
  };
}

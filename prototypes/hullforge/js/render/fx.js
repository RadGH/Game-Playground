// Effects. Everything is pooled and drawn with a handful of shared materials (no new shaders mid-fight):
//   - glow particles (one Points cloud, additive): sparks, embers, muzzle flashes, explosion fire, engine trails
//   - smoke/debris particles (one Points cloud, normal blending)
//   - tracers: shells drawn as short bright streaks (one LineSegments, rebuilt each frame from the sim's shots)
//   - beams: pulse and mining lasers as glowing cylinders (a pool)
//   - rail lines: the railgun's slug leaves a line that fades
//   - shock rings and flash sprites for explosions
//   - missiles as small meshes; loot pickups as glowing gems / ore crystals / credit chips with a light pillar

import * as THREE from 'three';
import { softGlow } from './sky.js';
import { RARITY, ORES } from '../data/blocks.js';

const MAXP = 6000;

function cloud(additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAXP * 3), col = new Float32Array(MAXP * 4), size = new Float32Array(MAXP);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('pcol', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('psize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive,
    uniforms: { scale: { value: 600 } },
    vertexShader: 'attribute vec4 pcol; attribute float psize; varying vec4 vC; uniform float scale; void main(){ vC = pcol; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = clamp(psize*scale/max(1.0,-mv.z), 1.0, 220.0); gl_Position = projectionMatrix*mv; }',
    fragmentShader: additive
      ? 'varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); a*=a; gl_FragColor = vec4(vC.rgb*a*vC.a, 1.0); }'
      : 'varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.15,d)*vC.a; gl_FragColor = vec4(vC.rgb, a); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return { pts, geo, pos, col, size, list: [] };
}

export function createFx(scene) {
  const glow = cloud(true), smoke = cloud(false);
  scene.add(glow.pts); scene.add(smoke.pts);
  // tracers
  const TR = 3000;
  const trGeo = new THREE.BufferGeometry(); const trPos = new Float32Array(TR * 6), trCol = new Float32Array(TR * 6);
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage));
  trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3).setUsage(THREE.DynamicDrawUsage));
  const tracers = new THREE.LineSegments(trGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  tracers.frustumCulled = false; scene.add(tracers);
  // beams
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); beamGeo.translate(0, 0.5, 0); beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vZ; void main(){ vZ = position.z; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 c; uniform float t; varying vec3 vN; varying vec3 vV; varying float vZ; void main(){ float f = abs(dot(vN, vV)); float core = pow(f, 3.0); float w = 0.85 + 0.15*sin(vZ*0.6 - t*50.0); gl_FragColor = vec4((c*1.6 + vec3(1.2)*core)*f*w, f); }',
  });
  const beams = [];
  const beamPool = () => { const m = new THREE.Mesh(beamGeo, beamMat.clone()); m.frustumCulled = false; scene.add(m); return m; };
  // rail lines
  const rails = [];
  const railMat = new THREE.LineBasicMaterial({ color: 0x9fd0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  // flash sprites + shock rings
  const flashes = [];
  const flashMat = new THREE.SpriteMaterial({ map: softGlow(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc890, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  // missiles
  const misGeo = new THREE.ConeGeometry(0.18, 1.1, 8); misGeo.rotateX(Math.PI / 2);
  const misMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.5, roughness: 0.4, emissive: 0x331100 });
  const misMeshes = [];
  // pickups
  const gemGeo = new THREE.OctahedronGeometry(0.9);
  const oreGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
  const chipGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.2, 16);
  const pillarGeo = new THREE.CylinderGeometry(0.15, 0.6, 30, 10, 1, true); pillarGeo.translate(0, 15, 0);
  const pickMeshes = new Map();
  const pickMat = new Map();
  const matFor = hex => { if (!pickMat.has(hex)) pickMat.set(hex, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.6), toneMapped: false })); return pickMat.get(hex); };
  const pillarMats = new Map();
  const pillarFor = hex => { if (!pillarMats.has(hex)) pillarMats.set(hex, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); return pillarMats.get(hex); };

  const C = new THREE.Color();
  let quality = 1;

  function particle(cl, p) { if (cl.list.length >= MAXP) cl.list.shift(); cl.list.push(p); }
  function spark(pos, hex, n = 6, speed = 18, life = 0.45, size = 0.5) {
    C.set(hex);
    for (let i = 0; i < n * quality; i++) {
      const v = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: (Math.random() - 0.5) * 2 };
      const s = speed * (0.4 + Math.random());
      particle(glow, { x: pos.x, y: pos.y, z: pos.z, vx: v.x * s, vy: v.y * s, vz: v.z * s, life: life * (0.6 + Math.random() * 0.8), max: life, r: C.r, g: C.g, b: C.b, size: size * (0.6 + Math.random() * 0.8), drag: 0.92 });
    }
  }
  // pooled: materials are made once at load and reused, never disposed mid-fight (no shader rebuild stutter)
  const spritePool = [], ringPool = [], railPool = [];
  for (let i = 0; i < 96; i++) { const s = new THREE.Sprite(flashMat.clone()); s.visible = false; scene.add(s); spritePool.push(s); }
  for (let i = 0; i < 32; i++) { const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.visible = false; m.frustumCulled = false; scene.add(m); ringPool.push(m); }
  for (let i = 0; i < 24; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const l = new THREE.Line(g, railMat.clone()); l.visible = false; l.frustumCulled = false; scene.add(l); railPool.push(l); }
  const take = pool => { const o = pool.find(x => !x.visible) || pool[0]; const i = flashes.findIndex(f => f.obj === o); if (i >= 0) flashes.splice(i, 1); const j = rails.findIndex(f => f.obj === o); if (j >= 0) rails.splice(j, 1); o.visible = true; return o; };
  function flash(pos, hex, size, life = 0.18) {
    const s = take(spritePool); s.material.color.set(hex).multiplyScalar(2.2); s.material.opacity = 1; s.position.set(pos.x, pos.y, pos.z); s.scale.setScalar(size);
    flashes.push({ obj: s, life, max: life, size, grow: 1.3 });
  }
  function ring(pos, size, hex = '#ffc890', life = 0.5, camera) {
    const m = take(ringPool); m.material.color.set(hex); m.position.set(pos.x, pos.y, pos.z); if (camera) m.quaternion.copy(camera.quaternion);
    flashes.push({ obj: m, life, max: life, size: size * 0.2, grow: size * 3.2, ring: true });
  }
  function explosion(pos, size, hex = '#ffb35a', camera, big = false) {
    flash(pos, hex, size * 3.2, 0.25 + size * 0.02);
    flash(pos, '#ffffff', size * 1.4, 0.12);
    ring(pos, size, hex, 0.45 + size * 0.03, camera);
    spark(pos, hex, Math.min(60, 10 + size * 5), 10 + size * 6, 0.6 + size * 0.05, 0.6 + size * 0.12);
    spark(pos, '#ffe9b0', Math.min(30, 6 + size * 2), 20 + size * 8, 0.35, 0.35);
    for (let i = 0; i < Math.min(30, 4 + size * 2) * quality; i++) {
      const v = { x: Math.random() - 0.5, y: Math.random() - 0.5, z: Math.random() - 0.5 }; const s = 2 + Math.random() * size * 1.5;
      const g = 0.12 + Math.random() * 0.1;
      particle(smoke, { x: pos.x, y: pos.y, z: pos.z, vx: v.x * s, vy: v.y * s, vz: v.z * s, life: 1.6 + Math.random() * 1.6, max: 3, r: g, g, b: g * 1.1, a: 0.45, size: 1 + size * 0.5, grow: 1.6, drag: 0.97 });
    }
    if (big) for (let i = 0; i < 3; i++) setTimeout(() => flash({ x: pos.x + (Math.random() - 0.5) * size * 2, y: pos.y + (Math.random() - 0.5) * size, z: pos.z + (Math.random() - 0.5) * size * 2 }, hex, size * 2, 0.3), 80 + i * 120);
  }
  function debris(pos, hex = '#888888', n = 4) {
    C.set(hex || '#888');
    for (let i = 0; i < n * quality; i++) {
      const v = { x: Math.random() - 0.5, y: Math.random() - 0.5, z: Math.random() - 0.5 }; const s = 4 + Math.random() * 10;
      particle(smoke, { x: pos.x, y: pos.y, z: pos.z, vx: v.x * s, vy: v.y * s, vz: v.z * s, life: 1.5 + Math.random(), max: 2.5, r: C.r * 0.5, g: C.g * 0.5, b: C.b * 0.5, a: 1, size: 0.35 + Math.random() * 0.3, drag: 0.995 });
      particle(glow, { x: pos.x, y: pos.y, z: pos.z, vx: v.x * s, vy: v.y * s, vz: v.z * s, life: 0.8, max: 0.8, r: 1, g: 0.5, b: 0.2, size: 0.4, drag: 0.99 });
    }
  }
  function rail(from, to) {
    const l = take(railPool); const a = l.geometry.attributes.position; a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, to.x, to.y, to.z); a.needsUpdate = true;
    l.material.opacity = 1; rails.push({ obj: l, life: 0.6, max: 0.6 });
  }

  function update(w, dt, camera, now) {
    // particles
    for (const cl of [glow, smoke]) {
      let n = 0; const keep = [];
      for (const p of cl.list) {
        p.life -= dt; if (p.life <= 0) continue;
        const k = Math.pow(p.drag || 0.95, dt * 60);
        p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.grow) p.size += p.grow * dt;
        const f = p.life / p.max;
        cl.pos[n * 3] = p.x; cl.pos[n * 3 + 1] = p.y; cl.pos[n * 3 + 2] = p.z;
        cl.col[n * 4] = p.r; cl.col[n * 4 + 1] = p.g; cl.col[n * 4 + 2] = p.b; cl.col[n * 4 + 3] = cl === glow ? f * 1.6 : (p.a ?? 1) * Math.min(1, f * 1.5);
        cl.size[n] = p.size; n++; keep.push(p);
      }
      cl.list = keep;
      cl.geo.setDrawRange(0, n);
      for (const a of ['position', 'pcol', 'psize']) cl.geo.attributes[a].needsUpdate = true;
      cl.pts.material.uniforms.scale.value = window.innerHeight * 0.9;
    }
    // tracers from the sim's shots
    let t = 0;
    for (const s of w.shots) {
      if (s.kind === 'missile' || t >= TR) continue;
      const len = s.kind === 'rail' ? 0.05 : s.kind === 'plasma' ? 0.012 : 0.03;
      C.set(s.color || '#ffcf7a').multiplyScalar(s.kind === 'plasma' ? 3 : 2.2);
      const tail = { x: s.pos.x - s.vel.x * len, y: s.pos.y - s.vel.y * len, z: s.pos.z - s.vel.z * len };
      trPos.set([s.pos.x, s.pos.y, s.pos.z, tail.x, tail.y, tail.z], t * 6);
      trCol.set([C.r, C.g, C.b, C.r * 0.2, C.g * 0.2, C.b * 0.2], t * 6); t++;
      if (s.kind === 'plasma' && Math.random() < 0.6) particle(glow, { x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: 0, vy: 0, vz: 0, life: 0.25, max: 0.25, r: C.r * 0.4, g: C.g * 0.4, b: C.b * 0.4, size: 1.6 });
      if (s.kind === 'flak' && Math.random() < 0.3) particle(glow, { x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: 0, vy: 0, vz: 0, life: 0.15, max: 0.15, r: 1, g: 0.6, b: 0.3, size: 0.6 });
    }
    trGeo.setDrawRange(0, t * 2); trGeo.attributes.position.needsUpdate = true; trGeo.attributes.color.needsUpdate = true;
    // missiles
    const ms = w.shots.filter(s => s.kind === 'missile');
    while (misMeshes.length < ms.length) { const m = new THREE.Mesh(misGeo, misMat); scene.add(m); misMeshes.push(m); }
    misMeshes.forEach((m, i) => {
      const s = ms[i]; m.visible = !!s; if (!s) return;
      m.position.set(s.pos.x, s.pos.y, s.pos.z); m.lookAt(s.pos.x + s.vel.x, s.pos.y + s.vel.y, s.pos.z + s.vel.z);
      C.set(s.color || '#ff6a4a');
      particle(glow, { x: s.pos.x - s.vel.x * 0.01, y: s.pos.y - s.vel.y * 0.01, z: s.pos.z - s.vel.z * 0.01, vx: 0, vy: 0, vz: 0, life: 0.35, max: 0.35, r: C.r * 1.5, g: C.g * 1.2, b: C.b, size: 0.9 });
      if (Math.random() < 0.5) particle(smoke, { x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, life: 1.2, max: 1.2, r: 0.5, g: 0.5, b: 0.52, a: 0.35, size: 0.7, grow: 1.2 });
    });
    // beams
    while (beams.length < w.beams.length) beams.push(beamPool());
    beams.forEach((m, i) => {
      const bm = w.beams[i]; m.visible = !!bm; if (!bm) return;
      const dx = bm.to.x - bm.from.x, dy = bm.to.y - bm.from.y, dz = bm.to.z - bm.from.z; const L = Math.hypot(dx, dy, dz) || 0.01;
      m.position.set(bm.from.x, bm.from.y, bm.from.z); m.lookAt(bm.to.x, bm.to.y, bm.to.z);
      const wdt = bm.kind === 'mining' ? 0.13 : 0.18;
      m.scale.set(wdt * (0.85 + Math.random() * 0.3), wdt * (0.85 + Math.random() * 0.3), L);
      m.material.uniforms.c.value.set(bm.color); m.material.uniforms.t.value = now;
      if (bm.hit && Math.random() < 0.5) spark(bm.to, bm.color, 2, 10, 0.3, 0.4);
    });
    // flashes / rings / rails
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.life -= dt; const k = f.life / f.max;
      if (f.life <= 0) { f.obj.visible = false; flashes.splice(i, 1); continue; }
      if (f.ring) { const s = f.size + f.grow * (1 - k); f.obj.scale.setScalar(s); f.obj.material.opacity = k * 0.9; if (camera) f.obj.quaternion.copy(camera.quaternion); }
      else { f.obj.scale.setScalar(f.size * (1 + (1 - k) * f.grow)); f.obj.material.opacity = k; }
    }
    for (let i = rails.length - 1; i >= 0; i--) { const r = rails[i]; r.life -= dt; if (r.life <= 0) { r.obj.visible = false; rails.splice(i, 1); continue; } r.obj.material.opacity = r.life / r.max; }
    // pickups
    const seen = new Set();
    for (const k of w.pickups) {
      seen.add(k);
      let m = pickMeshes.get(k);
      if (!m) {
        const hex = k.kind === 'item' ? RARITY[k.item.rarity].color : k.kind === 'ore' ? ORES[k.ore].color : '#ffd34a';
        m = new THREE.Group();
        const core = new THREE.Mesh(k.kind === 'item' ? gemGeo : k.kind === 'ore' ? oreGeo : chipGeo, matFor(hex)); m.add(core); m.userData.core = core;
        if (k.kind === 'item') { const pil = new THREE.Mesh(pillarGeo, pillarFor(hex)); pil.scale.setScalar(k.item.rarity >= 2 ? 1 : 0.5); m.add(pil); }
        if (k.kind === 'ore') core.scale.setScalar(0.6 + Math.min(1, k.qty * 0.2));
        scene.add(m); pickMeshes.set(k, m);
      }
      m.position.set(k.pos.x, k.pos.y, k.pos.z);
      m.userData.core.rotation.y = now * 1.8; m.userData.core.rotation.x = now * 0.7;
      if (camera) { const p = m.children[1]; if (p) p.quaternion.identity(); }
    }
    for (const [k, m] of pickMeshes) if (!seen.has(k)) { scene.remove(m); pickMeshes.delete(k); }
  }
  function clear() {
    glow.list = []; smoke.list = [];
    for (const f of flashes) f.obj.visible = false; flashes.length = 0;
    for (const r of rails) r.obj.visible = false; rails.length = 0;
    for (const m of pickMeshes.values()) scene.remove(m); pickMeshes.clear();
    for (const m of misMeshes) m.visible = false;
    for (const b of beams) b.visible = false;
  }
  return { spark, flash, ring, explosion, debris, rail, update, clear, setQuality(q) { quality = q; }, particle: (...a) => particle(glow, ...a), glowCloud: glow };
}

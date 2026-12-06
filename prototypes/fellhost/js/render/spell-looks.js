// Fellhost — the hero's spell looks (game-standards §14): a wind-up glow at the hands on the key press, a big glowing
// missile (≥ 1 m of core + halo), impacts drawn over the TRUE shape (a ring at the real radius + a filled disc, a swing's
// arc, a beam's whole line), a ground mark that fills to the moment it lands (lessons 92), lingering scorch / frost /
// glyph ≥ 1.3 s, sparks, and two pooled lights that are never switched off (lessons 29: only their intensity moves).
//
//   const S = createSpellLooks(scene, camera, { quality })
//   S.cast(look, hero) · S.shot(look) · S.impact(look) · S.mark(look) · S.chain(look) · S.heal(look) · S.update(dt)
import * as THREE from 'three';

const COLORS = {
  fire: ['#ff7a2a', '#ffd66b'], lightning: ['#8fc8ff', '#f2e9ff'], ice: ['#7fdcff', '#ffffff'], holy: ['#ffe08a', '#fffbe8'],
  physical: ['#f0e3c8', '#ff9b3d'], arcane: ['#c08aff', '#7fe8ff'], nature: ['#8fe36b', '#f6ffb0'], shadow: ['#9a6bff', '#ffb0f0'],
};
const col = el => COLORS[el] || COLORS.arcane;

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function runeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.translate(128, 128); g.strokeStyle = '#fff'; g.lineCap = 'round';
  g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); g.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); g.stroke(); }
  g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3; const x = Math.cos(a) * 70, y = Math.sin(a) * 70; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c); return t;
}

export function createSpellLooks(scene, camera, { quality = 'desktop' } = {}) {
  const root = new THREE.Group(); root.name = 'spell looks'; scene.add(root);
  const glow = glowTexture(), rune = runeTexture();
  const add = THREE.AdditiveBlending;
  // pools of simple meshes; each live effect is { mesh, age, life, kind, ... }
  const discGeo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2);
  const planeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const live = [];
  const matOf = (color, map = null, opacity = 1) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, blending: add, side: THREE.DoubleSide });
  function put(geo, color, { map = null, x = 0, y = 0.08, z = 0, s = 1, sx = null, sz = null, yaw = 0, life = 1, grow = 0, fade = true, opacity = 1, kind = 'flat', spin = 0, fill = false } = {}) {
    const m = new THREE.Mesh(geo, matOf(color, map, opacity));
    m.position.set(x, y, z); m.rotation.y = yaw; m.scale.set(sx ?? s, 1, sz ?? s);
    root.add(m); const e = { m, age: 0, life, grow, fade, s, sx: sx ?? s, sz: sz ?? s, opacity, kind, spin, fill };
    live.push(e); return e;
  }
  // a missile: core + halo sprites
  const sprites = [];
  function sprite(color, size, x, y, z, life, vel = null, follow = null) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, blending: add }));
    sp.position.set(x, y, z); sp.scale.setScalar(size); root.add(sp);
    const e = { sp, age: 0, life, vel, size, follow }; sprites.push(e); return e;
  }
  // sparks: one Points cloud
  const MAXP = 2400, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), parts = [];
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({ size: 0.45, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: add, sizeAttenuation: true });
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; root.add(points);
  const cA = new THREE.Color(), cB = new THREE.Color();
  function sparks(x, y, z, n, el, speed = 6, life = 0.6, up = 1) {
    const [a, b] = col(el); cA.set(a); cB.set(b);
    for (let k = 0; k < n && parts.length < MAXP; k++) {
      const t = Math.random(), c = cA.clone().lerp(cB, t);   // lint-ok: sparks are looks only
      const ang = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.9);   // lint-ok: looks only
      parts.push({ x, y, z, vx: Math.cos(ang) * sp, vy: up * (1 + Math.random() * speed * 0.6), vz: Math.sin(ang) * sp, life: life * (0.6 + Math.random() * 0.7), age: 0, c });   // lint-ok: looks only
    }
  }
  // two pooled lights, always in the scene; only their intensity moves
  const lights = [new THREE.PointLight(0xffffff, 0, 30, 1.6), new THREE.PointLight(0xffffff, 0, 30, 1.6)];
  for (const l of lights) { l.position.set(0, -50, 0); root.add(l); }
  let li = 0;
  const lightUp = (x, z, el, power = 40) => { const l = lights[li++ % 2]; l.position.set(x, 2.5, z); l.color.set(col(el)[0]); l.intensity = power; l.userData.t = 0.45; };

  return {
    root,
    /** the wind-up at the hands: a bright ball growing on the hero for 0.3 s, then a release flash */
    cast(l, me) {
      const [a, b] = col(l.element);
      const hx = me.x + Math.sin(me.yaw) * 0.5, hz = me.z + Math.cos(me.yaw) * 0.5;
      sprite(a, 1.6, hx, 1.6, hz, 0.35).grow = 2.2;
      sprite(b, 0.8, hx, 1.6, hz, 0.35).grow = 2.6;
      put(discGeo, b, { map: rune, x: me.x, z: me.z, s: 1.6, life: 0.6, grow: 0.6, opacity: 0.8, spin: 2 });
      sparks(hx, 1.5, hz, 26, l.element, 3, 0.5);
    },
    /** a missile from the hands to `to` over `flight` seconds: core + halo + a trail of sparks */
    shot(l) {
      const [a, b] = col(l.element), big = !l.basic;
      const from = new THREE.Vector3(l.from.x, 1.6, l.from.z), to = new THREE.Vector3(l.to.x, l.to.y ?? 1.0, l.to.z);   // to.y: a shot at the dragon in the air
      const vel = to.clone().sub(from).divideScalar(Math.max(0.05, l.flight));
      sprite(a, big ? 2.4 : 1.1, from.x, from.y, from.z, l.flight, vel).trail = l.element;
      sprite(b, big ? 1.1 : 0.55, from.x, from.y, from.z, l.flight, vel);
      sparks(from.x, from.y, from.z, big ? 14 : 6, l.element, 2.5, 0.4);
    },
    /** the hit over its true shape */
    impact(l) {
      const [a, b] = col(l.element);
      if (l.shape === 'ring') {
        const r = l.radius;
        put(discGeo, a, { x: l.x, z: l.z, s: r, life: 0.55, opacity: 0.55 });                      // filled disc
        put(ringGeo, b, { x: l.x, z: l.z, s: r * 0.6, life: 0.6, grow: 0.7, opacity: 1 });           // shockwave ring to the real radius
        put(ringGeo, a, { x: l.x, y: 0.5, z: l.z, s: r, life: 0.7, grow: 0.15, opacity: 0.8, kind: 'rise' });   // a ring rising off the rim
        put(discGeo, l.element === 'fire' ? '#3a1a0a' : b, { map: rune, x: l.x, y: 0.06, z: l.z, s: r * 1.1, life: l.linger ? 1.4 : 1.6, opacity: l.element === 'fire' ? 0.5 : 0.45, spin: 0.4 });   // linger ≥ 1.3 s
        for (let k = 0; k < 12; k++) { const ang = k / 12 * Math.PI * 2; sparks(l.x + Math.cos(ang) * r, 0.4, l.z + Math.sin(ang) * r, 4, l.element, 3, 0.6); }
        sparks(l.x, 0.8, l.z, l.explode ? 90 : 40, l.element, l.explode ? 9 : 6, 0.8, 1.4);
        if (l.explode) sprite(b, r * 2.2, l.x, 1.4, l.z, 0.35).grow = 0.6;
        lightUp(l.x, l.z, l.element, l.explode ? 70 : 45);
      } else if (l.shape === 'arc') {
        const r = l.reach, arc = l.arc || 2;
        const g = new THREE.RingGeometry(r * 0.25, r, 32, 1, -arc / 2, arc).rotateX(-Math.PI / 2);
        const e = put(g, b, { x: l.x, z: l.z, s: 1, yaw: l.yaw + Math.PI / 2, life: 0.4, opacity: 0.75 }); e.ownGeo = g;
        for (let k = 0; k < 7; k++) { const ang = l.yaw - arc / 2 + arc * k / 6; sparks(l.x + Math.sin(ang) * r * 0.8, 1.1, l.z + Math.cos(ang) * r * 0.8, 6, l.element, 4, 0.45); }
        lightUp(l.x + Math.sin(l.yaw) * r * 0.6, l.z + Math.cos(l.yaw) * r * 0.6, l.element, 30);
      } else if (l.shape === 'line') {
        put(planeGeo, a, { x: l.x, y: 1.0, z: l.z, sx: l.width, sz: l.length, yaw: l.yaw, life: 0.45, opacity: 0.7 });
        put(planeGeo, b, { x: l.x, y: 1.02, z: l.z, sx: l.width * 0.35, sz: l.length, yaw: l.yaw, life: 0.5, opacity: 1 });
        put(planeGeo, a, { x: l.x, y: 0.06, z: l.z, sx: l.width * 1.1, sz: l.length, yaw: l.yaw, life: 1.4, opacity: 0.3 });   // scorch along the line
        for (let k = 0; k < 9; k++) { const d = l.length * (k + 0.5) / 9; sparks(l.x + Math.sin(l.yaw) * d, 1, l.z + Math.cos(l.yaw) * d, 6, l.element, 4, 0.5); }
        lightUp(l.x + Math.sin(l.yaw) * l.length / 2, l.z + Math.cos(l.yaw) * l.length / 2, l.element, 40);
      }
    },
    /** a ground mark that fills to the moment it lands */
    mark(l) {
      const [a] = col(l.element);
      put(ringGeo, a, { x: l.x, z: l.z, s: l.radius, life: l.seconds, opacity: 0.9, fade: false });
      put(discGeo, a, { x: l.x, z: l.z, s: 0.01, life: l.seconds, opacity: 0.4, fade: false, fill: l.radius });
    },
    chain(l) {
      for (const arc of l.arcs) sparks(arc.b[0], arc.h ?? 1.2, arc.b[1], 5, 'lightning', 4, 0.5);
      sprite(col('lightning')[1], 3, l.from.x, 2, l.from.z, 0.3).grow = 0.8;
      if (l.arcs[0]) lightUp(l.arcs[0].b[0], l.arcs[0].b[1], 'lightning', 80);
    },
    heal(l) { put(ringGeo, '#9be29b', { x: l.x, z: l.z, s: 1.5, life: 0.8, grow: 1.2, opacity: 0.9 }); sparks(l.x, 0.5, l.z, 30, 'nature', 2, 0.9, 2); },
    update(dt) {
      for (let k = live.length - 1; k >= 0; k--) {
        const e = live[k]; e.age += dt; const f = Math.min(1, e.age / e.life);
        const g = 1 + e.grow * f;
        if (e.fill) e.m.scale.set(e.fill * f, 1, e.fill * f);
        else e.m.scale.set(e.sx * g, 1, e.sz * g);
        if (e.kind === 'rise') e.m.position.y = 0.3 + f * 2.2;
        if (e.spin) e.m.rotation.y += e.spin * dt;
        e.m.material.opacity = e.fade ? e.opacity * (1 - f) * (1 - f * 0.2) : e.opacity * (0.5 + 0.5 * f);
        if (f >= 1) { root.remove(e.m); e.m.material.dispose(); e.ownGeo?.dispose(); live.splice(k, 1); }
      }
      for (let k = sprites.length - 1; k >= 0; k--) {
        const e = sprites[k]; e.age += dt; const f = Math.min(1, e.age / e.life);
        if (e.vel) e.sp.position.addScaledVector(e.vel, dt);
        if (e.trail) sparks(e.sp.position.x, e.sp.position.y, e.sp.position.z, 2, e.trail, 1, 0.3, 0.2);
        e.sp.scale.setScalar(e.size * (1 + (e.grow || 0) * f));
        e.sp.material.opacity = e.vel ? 1 : 1 - f;
        if (f >= 1) { root.remove(e.sp); e.sp.material.dispose(); sprites.splice(k, 1); }
      }
      let n = 0;
      for (let k = parts.length - 1; k >= 0; k--) { const p = parts[k]; p.age += dt; if (p.age > p.life) { parts[k] = parts[parts.length - 1]; parts.pop(); } }
      for (const p of parts) {
        p.x += p.vx * dt; p.y = Math.max(0.1, p.y + p.vy * dt); p.z += p.vz * dt; p.vy -= 9 * dt; p.vx *= 0.97; p.vz *= 0.97;
        const f = 1 - p.age / p.life, o = n * 3;
        pPos[o] = p.x; pPos[o + 1] = p.y; pPos[o + 2] = p.z; pCol[o] = p.c.r * f * 1.6; pCol[o + 1] = p.c.g * f * 1.6; pCol[o + 2] = p.c.b * f * 1.6; n++;
      }
      pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
      for (const l of lights) { if (l.userData.t > 0) { l.userData.t -= dt; l.intensity *= Math.pow(0.02, dt); } else l.intensity = 0; }
    },
  };
}

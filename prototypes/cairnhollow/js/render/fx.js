// Cairnhollow — small moving things: flames on burning tiles and on torches, braziers and hearths, steam where lava
// meets water, dust from picks, chips from axes, sparks from blows, notes from the bard, rain in a storm; plus the
// light pool (the nearest fires, torches and lava get the few real lights).
//   const fx = createFx({ scene, view, mirror, data }) · fx.burst(kind, cell) · fx.update(dt, viewLevel, focus, night)
import * as THREE from 'three';
import { W, D, TILE, LEVEL, GROUND, F, xOf, yOf, zOf } from '../sim/consts.js';

function sprite(draw) { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const TEX = {
  puff: () => sprite(g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
  flame: () => sprite(g => { const r = g.createRadialGradient(32, 40, 1, 32, 36, 28); r.addColorStop(0, 'rgba(255,250,210,1)'); r.addColorStop(0.35, 'rgba(255,190,70,0.95)'); r.addColorStop(0.7, 'rgba(240,80,20,0.5)'); r.addColorStop(1, 'rgba(200,40,10,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(52, 26, 60, 46, 32, 62); g.bezierCurveTo(4, 46, 12, 26, 32, 2); g.fill(); }),
  note: () => sprite(g => { g.fillStyle = '#fff4c8'; g.strokeStyle = '#fff4c8'; g.lineWidth = 6; g.beginPath(); g.ellipse(22, 46, 11, 8, -0.4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(32, 44); g.lineTo(32, 10); g.lineTo(48, 18); g.stroke(); }),
  streak: () => sprite(g => { const r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, 'rgba(200,220,255,0)'); r.addColorStop(1, 'rgba(200,220,255,0.9)'); g.fillStyle = r; g.fillRect(29, 0, 6, 64); }),
};

function pointsLayer(scene, tex, max, blending = THREE.NormalBlending) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, scale: { value: 600 } }, transparent: true, depthWrite: false, blending,
    vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); if (gl_FragColor.a < 0.01) discard; }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts);
  const P = [];      // { x, y, z, vx, vy, vz, life, max, r, g, b, a, s, grow, drag, rise }
  return {
    mat,
    add(p) { if (P.length >= max) P.shift(); P.push(p); },
    update(dt) {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.life += dt; if (p.life >= p.max) { P.splice(i, 1); continue; } }
      for (const p of P) {
        p.vy += (p.rise ?? 0) * dt; const k = Math.exp(-(p.drag ?? 1) * dt); p.vx *= k; p.vz *= k; p.vy *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const f = p.life / p.max;
        pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
        col[n * 4] = p.r; col[n * 4 + 1] = p.g; col[n * 4 + 2] = p.b; col[n * 4 + 3] = p.a * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85);
        size[n] = p.s * (1 + (p.grow ?? 0) * f); n++;
      }
      geo.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size']) geo.attributes[k].needsUpdate = true;
    },
  };
}

export function createFx({ scene, view, mirror, data }) {
  const blend = THREE.AdditiveBlending;
  const L = { puff: pointsLayer(scene, TEX.puff(), 700), flame: pointsLayer(scene, TEX.flame(), 600, blend), note: pointsLayer(scene, TEX.note(), 80), rain: pointsLayer(scene, TEX.streak(), 900) };
  const R = Math.random;
  const c3 = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];
  let fires = [], flames = [], lavaSpots = [], acc = 0, hidden = 0, scanT = 0;
  // flying things (R4a): catapult stones on an arc, ballista bolts straight and fast; a burst where they land
  const shots = [], stoneGeo = new THREE.DodecahedronGeometry(0.32, 0), stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.9 });
  const boltGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6).rotateX(Math.PI / 2), boltMat = new THREE.MeshStandardMaterial({ color: 0xc8b48a, roughness: 0.7 });
  function fly(kind, from, to) {
    const a = c3(from), b = c3(to), stone = kind === 'stone';
    const m = new THREE.Mesh(stone ? stoneGeo : boltGeo, stone ? stoneMat : boltMat); m.castShadow = true; scene.add(m);
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
    shots.push({ m, a: [a[0], a[1] + (stone ? 5.5 : 1.4), a[2]], b: [b[0], b[1] + (stone ? 0.3 : 1.0), b[2]], t: 0, T: stone ? 1.1 + d * 0.02 : 0.12 + d * 0.012, h: stone ? 4 + d * 0.35 : 0.4, stone, cell: to });
  }
  function rescan() {
    const g = mirror.g; fires = []; lavaSpots = [];
    for (let i = 0; i < g.fire.length; i++) { if (g.fire[i]) fires.push(i); else if (g.fkind[i] === F.LAVA && g.fluid[i] >= 4 && (i * 7) % 5 === 0 && !(i + W * D < g.fluid.length && g.fkind[i + W * D] === F.LAVA)) lavaSpots.push(i); }
    flames = (mirror.items || []).filter(it => it.built && ['torch', 'brazier', 'hearth', 'candles'].includes(it.kind));
    if (mirror.g.spots.wagon >= 0) flames.push({ kind: 'campfire', cell: mirror.g.spots.wagon, camp: true });
  }
  const api = {
    burst(kind, cell, extra = {}) {
      if ((kind === 'stone' || kind === 'bolt') && extra.from >= 0 && cell >= 0) { fly(kind, extra.from, cell); return; }
      if (cell < 0 || yOf(cell) > hidden) return;
      const [x, y, z] = c3(cell);
      const n = { dug: 14, dig: 4, chop: 5, build: 3, built: 10, steam: 6, collapse: 30, fall: 8, hit: 5, scuffle: 6, fell: 18, train: 2, work: 2, joy: 22, ramhit: 12 }[kind] || 0;
      for (let i = 0; i < n; i++) {
        if (kind === 'steam') L.puff.add({ x: x + (R() - 0.5) * 1.5, y: y + 0.6, z: z + (R() - 0.5) * 1.5, vx: (R() - 0.5) * 0.6, vy: 1.5 + R(), vz: (R() - 0.5) * 0.6, life: 0, max: 1.8 + R(), r: 0.95, g: 0.97, b: 1, a: 0.55, s: 1.4, grow: 2.2, drag: 0.8 });
        else if (kind === 'hit' || kind === 'scuffle') L.flame.add({ x: x + (R() - 0.5) * 0.6, y: y + 1.1, z: z + (R() - 0.5) * 0.6, vx: (R() - 0.5) * 4, vy: R() * 3, vz: (R() - 0.5) * 4, life: 0, max: 0.3, r: 1, g: 0.85, b: 0.5, a: 1, s: 0.25, drag: 2 });
        // joy: warm motes rising in a ring (a birth, a coming of age, a gift, a monument raised)
        else if (kind === 'joy') { const a = (i / 22) * 6.283, rr = 0.5 + R() * 0.6; L.flame.add({ x: x + Math.cos(a) * rr, y: y + 0.4 + R() * 0.8, z: z + Math.sin(a) * rr, vx: Math.cos(a) * 0.25, vy: 0.9 + R() * 0.7, vz: Math.sin(a) * 0.25, life: 0, max: 1.4 + R() * 0.8, r: 1, g: 0.82 + R() * 0.12, b: 0.45 + R() * 0.25, a: 0.95, s: 0.22 + R() * 0.12, drag: 0.6 }); }
        else if (kind === 'built') L.flame.add({ x: x + (R() - 0.5) * 1.6, y: y + R() * 1.5, z: z + (R() - 0.5) * 1.6, vx: 0, vy: 0.8, vz: 0, life: 0, max: 0.9, r: 1, g: 0.9, b: 0.5, a: 0.9, s: 0.25 });
        else {
          const col = kind === 'chop' || kind === 'fell' || kind === 'ramhit' ? [0.75, 0.55, 0.32] : kind === 'dug' || kind === 'dig' || kind === 'collapse' ? [0.62, 0.56, 0.5] : [0.8, 0.75, 0.68];
          L.puff.add({ x: x + (R() - 0.5) * 2, y: y + (kind === 'dig' ? 1 : 0.4) + R(), z: z + (R() - 0.5) * 2, vx: (R() - 0.5) * 1.5, vy: 0.4 + R(), vz: (R() - 0.5) * 1.5, life: 0, max: 1 + R() * 1.2, r: col[0], g: col[1], b: col[2], a: kind === 'collapse' ? 0.75 : 0.5, s: kind === 'collapse' ? 2.4 : 1, grow: 1.5, drag: 1.4 });
        }
      }
      if (kind === 'music') L.note.add({ x: x + (R() - 0.5), y: y + 2, z: z + (R() - 0.5), vx: (R() - 0.5) * 0.4, vy: 0.7, vz: (R() - 0.5) * 0.4, life: 0, max: 2.2, r: 1, g: 0.95, b: 0.7, a: 0.95, s: 0.45 });
      void extra;
    },
    update(dt, viewLevel, focus, night) {
      hidden = viewLevel;
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.t += dt; const f = Math.min(1, s.t / s.T);
        const x = s.a[0] + (s.b[0] - s.a[0]) * f, z = s.a[2] + (s.b[2] - s.a[2]) * f, y = s.a[1] + (s.b[1] - s.a[1]) * f + Math.sin(f * Math.PI) * s.h;
        s.m.lookAt(x + (s.b[0] - s.a[0]) * 0.01, y + (s.b[1] - s.a[1]) * 0.01 + Math.cos(f * Math.PI) * s.h * 0.03, z + (s.b[2] - s.a[2]) * 0.01); s.m.position.set(x, y, z);
        if (s.stone) s.m.rotation.x += dt * 6;
        s.m.visible = yOf(s.cell) <= viewLevel + 1;
        if (f >= 1) { scene.remove(s.m); shots.splice(i, 1); api.burst(s.stone ? 'collapse' : 'hit', s.cell); }
      }
      scanT -= dt; if (scanT <= 0) { rescan(); scanT = 0.5; }
      acc += dt;
      // burning tiles
      for (const c of fires) { if (yOf(c) > viewLevel || R() > dt * 18) continue; const [x, y, z] = c3(c); L.flame.add({ x: x + (R() - 0.5) * 1.4, y: y + 0.2, z: z + (R() - 0.5) * 1.4, vx: (R() - 0.5) * 0.3, vy: 1.6 + R() * 1.2, vz: (R() - 0.5) * 0.3, life: 0, max: 0.7 + R() * 0.5, r: 1, g: 0.75, b: 0.4, a: 0.95, s: 1.3, grow: -0.6 }); if (R() < 0.3) L.puff.add({ x, y: y + 2.2, z, vx: 0, vy: 1.2, vz: 0, life: 0, max: 2.5, r: 0.25, g: 0.22, b: 0.22, a: 0.5, s: 1.6, grow: 2 }); }
      // torches, braziers, hearths: small steady flames
      for (const it of flames) {
        const c = it.cell; if (yOf(c) > viewLevel || R() > dt * (it.kind === 'candles' ? 4 : 10)) continue;
        const [x, y, z] = c3(c);
        const h = { torch: 1.95, brazier: 1.15, hearth: 0.5, candles: 0.9, campfire: 0.35 }[it.kind] ?? 1;
        L.flame.add({ x: x + (R() - 0.5) * 0.2, y: y + h, z: z + (R() - 0.5) * 0.2, vx: 0, vy: 0.7 + R() * 0.4, vz: 0, life: 0, max: 0.45 + R() * 0.3, r: 1, g: 0.78, b: 0.45, a: 0.9, s: it.kind === 'candles' ? 0.18 : it.kind === 'hearth' || it.kind === 'campfire' ? 0.7 : 0.4, grow: -0.5 });
      }
      for (const c of lavaSpots) { if (yOf(c) > viewLevel || R() > dt * 0.8) continue; const [x, y, z] = c3(c); L.flame.add({ x: x + (R() - 0.5) * 1.6, y: y + 2.7, z: z + (R() - 0.5) * 1.6, vx: (R() - 0.5), vy: 2.4, vz: (R() - 0.5), rise: -5, life: 0, max: 0.9, r: 1, g: 0.55, b: 0.15, a: 1, s: 0.22 }); }
      // snow drifting down over the surface in winter
      if (mirror.season === 'Winter' && viewLevel >= GROUND) for (let i = 0; i < 8; i++) { const x = focus[0] + (R() - 0.5) * 80, z = focus[2] + (R() - 0.5) * 80; L.puff.add({ x, y: focus[1] + 26, z, vx: 0.6 + R(), vy: -2.2 - R(), vz: 0.3, life: 0, max: 9, r: 1, g: 1, b: 1, a: 0.85, s: 0.18, drag: 0 }); }
      // rain over the surface in a storm
      if (mirror.weather === 'storm' && viewLevel >= GROUND) for (let i = 0; i < 18; i++) { const x = focus[0] + (R() - 0.5) * 70, z = focus[2] + (R() - 0.5) * 70; L.rain.add({ x, y: focus[1] + 30, z, vx: 2, vy: -26, vz: 1, life: 0, max: 1.3, r: 0.8, g: 0.85, b: 0.95, a: 0.5, s: 0.9, drag: 0 }); }
      for (const l of Object.values(L)) l.update(dt);
      // the real lights: fires first, then lights nearest the view
      const cand = [];
      const d2 = c => { const [x, , z] = c3(c); return (x - focus[0]) ** 2 + (z - focus[2]) ** 2; };
      for (const c of fires) if (yOf(c) <= viewLevel) cand.push([d2(c) * 0.3, c, '#ff8a3a', 3.2, 12]);
      for (const it of flames) if (yOf(it.cell) <= viewLevel) cand.push([d2(it.cell), it.cell, it.kind === 'candles' ? '#ffd08a' : '#ffa050', it.kind === 'candles' ? 0.9 : 1.8 + night, it.kind === 'brazier' || it.kind === 'hearth' || it.kind === 'campfire' ? 11 : 8]);
      for (const c of lavaSpots) if (yOf(c) <= viewLevel) cand.push([d2(c) * 0.8, c, '#ff6020', 3, 14]);
      cand.sort((a, b) => a[0] - b[0]);
      const t = performance.now() / 1000;
      view.setLights(cand.slice(0, 8).map(([, c, color, k, dist], i) => { const [x, y, z] = c3(c); return { x, y: y + 1.6, z, color, intensity: k * (0.85 + 0.15 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i)), dist }; }));
    },
  };
  return api;
}
export const _D = D;
